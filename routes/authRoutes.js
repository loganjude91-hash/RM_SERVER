import express from 'express';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import Administrator from '../models/Administrator.js';
import { recordLoginActivity } from '../services/loginActivityService.js';
import { getCompleteIPInfo } from '../utils/ipUtils.js';
import { applyPassword } from '../utils/password.js';

const router = express.Router();

// Get default users (for frontend display)
router.get('/users', async (req, res) => {
  try {
    const users = await Administrator.find({ status: 'Enable' })
      .select('username status')
      .lean();
    res.json(users || []);
  } catch (error) {
    console.error('Error fetching users:', error);
    res.status(500).json({ message: 'Error fetching users' });
  }
});

// Login endpoint
router.post('/login', async (req, res) => {
  try {
    console.log('Login request received:', {
      body: req.body,
      bodyType: typeof req.body,
      bodyKeys: req.body ? Object.keys(req.body) : [],
      headers: req.headers['content-type'],
      method: req.method
    });

    // Check MongoDB connection
    if (mongoose.connection.readyState !== 1) {
      console.error('❌ MongoDB not connected. Connection state:', mongoose.connection.readyState);
      return res.status(503).json({ 
        message: 'Database connection unavailable. Please check MongoDB connection.',
        error: 'MongoDB not connected'
      });
    }

    // Check if body is empty or not parsed
    if (!req.body || Object.keys(req.body).length === 0) {
      console.error('Request body is empty or not parsed');
      return res.status(400).json({ message: 'Request body is required' });
    }

    const { username, password } = req.body;

    if (!username || !password) {
      console.log('Validation failed:', { 
        username: username || 'missing', 
        password: password ? '***' : 'missing',
        usernameType: typeof username,
        passwordType: typeof password
      });
      return res.status(400).json({ message: 'Username and password are required' });
    }

    // Find administrator
    const admin = await Administrator.findOne({ username: username.trim() });

    if (!admin) {
      console.log(`❌ Administrator not found: ${username.trim()}`);
      return res.status(401).json({ message: 'Invalid username or password' });
    }

    console.log(`✅ Administrator found: ${admin.username}, Status: ${admin.status}`);
    console.log(`Password fields - encrypted: ${!!admin.password_encrypted}, hash: ${!!admin.password_hash}`);

    // Check if administrator is enabled
    if (admin.status !== 'Enable') {
      console.log(`❌ Account is disabled: ${admin.username}`);
      return res.status(401).json({ message: 'Account is disabled' });
    }

    // Verify password using comparePassword method
    const passwordMatch = admin.comparePassword(password.trim());
    
    if (!passwordMatch) {
      console.log(`❌ Password mismatch for user: ${admin.username}`);
      
      // If password doesn't match but no password is set, set it now (development convenience)
      const hasNoPassword = (!admin.password_encrypted || admin.password_encrypted.trim() === '') && 
                           (!admin.password_hash || admin.password_hash.trim() === '');
      
      if (hasNoPassword && password.trim().toLowerCase() === 'any') {
        console.log(`⚠️  Setting password for ${admin.username}`);
        applyPassword(admin, 'any');
        admin.last_modified = new Date();
        await admin.save();
        console.log(`✅ Password set for ${admin.username}, login should succeed on retry`);
      }
      
      return res.status(401).json({ message: 'Invalid username or password' });
    }
    
    console.log(`✅ Password verified for ${admin.username}`);

    // Update last login time
    admin.last_login_time = new Date();
    admin.last_modified = new Date();
    await admin.save();

    // Generate JWT token immediately (don't wait for IP info)
    const token = jwt.sign(
      { userId: String(admin._id), username: admin.username },
      process.env.JWT_SECRET || 'your-secret-key',
      { expiresIn: '24h' }
    );

    // Prepare response data
    const responseData = {
      token,
      user: {
        id: String(admin._id),
        username: admin.username,
        role: admin.role || admin.uRole || 'Administrator',
        status: admin.status,
        last_login_time: admin.last_login_time?.getTime() || Date.now(),
      }
    };

    console.log(`✅ Login successful for ${admin.username}`);
    
    // Send response immediately - don't wait for IP info
    res.json(responseData);

    // Get IP info and record login activity asynchronously (non-blocking, in background)
    // This runs after the response is sent - errors here won't affect login
    setImmediate(async () => {
      try {
        const ipInfo = await Promise.race([
          getCompleteIPInfo(req),
          new Promise((resolve) => setTimeout(() => resolve(null), 2000)) // 2 second timeout
        ]).catch(() => null);

        // Record login activity (non-blocking)
        try {
          await recordLoginActivity({
            loginIdentifier: username.trim(),
            memberAccount: admin.username,
            ipAddress: ipInfo?.ipAddress || '',
            phoneNumber: req.body.mobile_number || '',
            loginTime: new Date(),
            locationData: ipInfo ? {
              nation: ipInfo.nation || '',
              area: ipInfo.area || '',
              city: ipInfo.city || '',
            } : null,
          });
          console.log('✅ Login record saved successfully');
        } catch (recordError) {
          console.error('Error saving login record (non-fatal):', recordError.message);
        }
      } catch (ipError) {
        console.error('Error getting IP info (non-fatal):', ipError.message);
      }
    });
  } catch (error) {
    console.error('Login error:', error);
    console.error('Error stack:', error.stack);
    
    // Check if it's a MongoDB connection error
    if (error.name === 'MongoServerError' || error.message?.includes('MongoServerError') || error.message?.includes('connection')) {
      return res.status(503).json({ 
        message: 'Database connection error. Please check MongoDB connection.',
        error: 'Database unavailable'
      });
    }
    
    res.status(500).json({ 
      message: 'Internal server error', 
      error: error.message,
      details: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  }
});

// Get current user (protected route)
router.get('/me', async (req, res) => {
  try {
    const token = req.headers.authorization?.split(' ')[1] || req.headers['x-auth-token'];
    
    if (!token) {
      return res.status(401).json({ message: 'No token provided' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'your-secret-key');
    // _id is now Int32 (Number), findById accepts number or string
    const admin = await Administrator.findById(Number(decoded.userId) || decoded.userId);

    if (!admin || admin.status !== 'Enable') {
      return res.status(401).json({ message: 'Invalid token' });
    }

    res.json({
      id: String(admin._id),
      username: admin.username,
      role: admin.role || admin.uRole || 'Administrator',
      status: admin.status,
      last_login_time: admin.last_login_time?.getTime() || null,
    });
  } catch (error) {
    res.status(401).json({ message: 'Invalid token' });
  }
});

export default router;
