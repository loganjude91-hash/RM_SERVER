import express from 'express';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import Administrator from '../models/Administrator.js';
import { recordLoginActivity } from '../services/loginActivityService.js';
import { getCompleteIPInfo } from '../utils/ipUtils.js';
import { applyPassword } from '../utils/password.js';
import LoginRecord from '../models/LoginRecord.js';

const router = express.Router();

// Health check for auth (always 200; use to confirm backend is reachable)
router.get('/health', (req, res) => {
  res.json({
    ok: true,
    mongo: mongoose.connection.readyState === 1,
    message: mongoose.connection.readyState === 1 ? 'MongoDB connected' : 'MongoDB not connected'
  });
});

// Get default users (for frontend display)
router.get('/users', async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      console.error('GET /auth/users: MongoDB not connected');
      return res.status(503).json({ message: 'Database unavailable', users: [] });
    }
    const users = await Administrator.find({ status: 'Enable' })
      .select('username status')
      .lean();
    return res.json(users || []);
  } catch (error) {
    console.error('Error fetching users:', error.message || error);
    return res.status(503).json({ message: 'Database error. Please ensure MongoDB is running and MONGODB_URI in server/.env is correct.', users: [] });
  }
});

// Login endpoint
router.post('/login', async (req, res) => {
  try {
    const body = req && req.body != null ? req.body : {};
    const bodyKeys = Object.keys(body);
    console.log('Login request received:', {
      bodyKeys,
      contentType: req.headers['content-type'],
      method: req.method
    });

    if (bodyKeys.length === 0) {
      console.error('Request body is empty or not parsed');
      return res.status(400).json({ message: 'Request body is required' });
    }

    const username = body.username;
    const password = body.password;

    const trimmedUsername = (username != null && typeof username === 'string') ? username.trim() : '';
    const trimmedPassword = (password != null && typeof password === 'string') ? String(password).trim() : '';
    if (!trimmedUsername || !trimmedPassword) {
      console.log('Validation failed: username or password missing');
      return res.status(400).json({ message: 'Username and password are required' });
    }

    // When MongoDB is down: allow dev bypass so admin login still works (optional, for local dev only)
    const allowDevLoginWithoutDb = process.env.ALLOW_DEV_LOGIN_WITHOUT_DB === 'true' || process.env.ALLOW_DEV_LOGIN_WITHOUT_DB === '1';
    const devBypassPassword = process.env.DEV_BYPASS_PASSWORD || 'any';
    const isDevBypassCreds = trimmedUsername.toLowerCase() === 'admin' && trimmedPassword === devBypassPassword;

    if (mongoose.connection.readyState !== 1) {
      console.error('❌ MongoDB not connected. Connection state:', mongoose.connection.readyState);
      if (allowDevLoginWithoutDb && process.env.NODE_ENV !== 'production' && isDevBypassCreds) {
        console.log('⚠️ [DEV] Allowing login without DB (admin / dev bypass password). Set ALLOW_DEV_LOGIN_WITHOUT_DB=true in server/.env');
        const token = jwt.sign(
          { userId: 1, username: 'admin' },
          process.env.JWT_SECRET || 'your-secret-key',
          { expiresIn: '24h' }
        );
        return res.json({
          token,
          user: {
            id: '1',
            username: 'admin',
            role: 'Super Administrator',
            status: 'Enable',
            last_login_time: Date.now(),
          }
        });
      }
      return res.status(503).json({
        message: 'Database connection unavailable. Please check MongoDB connection and server/.env MONGODB_URI.',
        error: 'MongoDB not connected'
      });
    }

    // Find administrator (wrap in try so connection loss during request returns 503)
    let admin;
    try {
      admin = await Administrator.findOne({ username: trimmedUsername });
    } catch (dbErr) {
      console.error('Login DB findOne error:', dbErr.message || dbErr);
      return res.status(503).json({
        message: 'Database error. Please ensure MongoDB is running.',
        error: 'Database unavailable'
      });
    }

    // If no admin yet (e.g. ensureDefaultAdministrators failed at startup), create default admin/any once
    if (!admin && trimmedUsername.toLowerCase() === 'admin' && trimmedPassword.toLowerCase() === 'any') {
      try {
        const newAdmin = new Administrator({
          username: 'admin',
          uRole: 'Super Administrator',
          status: 'Enable',
          add_time: new Date(),
          last_modified: new Date()
        });
        applyPassword(newAdmin, 'any');
        await newAdmin.save();
        admin = newAdmin;
        console.log('✅ Created default administrator "admin" (first login)');
      } catch (createErr) {
        console.error('❌ Could not create default admin:', createErr.message);
      }
    }

    if (!admin) {
      console.log(`❌ Administrator not found: ${trimmedUsername}`);
      return res.status(401).json({ message: 'Invalid username or password' });
    }

    console.log(`✅ Administrator found: ${admin.username}, Status: ${admin.status}`);
    console.log(`Password fields - encrypted: ${!!admin.password_encrypted}, hash: ${!!admin.password_hash}`);

    // Check if administrator is enabled
    if (admin.status !== 'Enable') {
      console.log(`❌ Account is disabled: ${admin.username}`);
      return res.status(401).json({ message: 'Account is disabled' });
    }

    // Verify password using comparePassword method (wrap so decrypt errors don't cause 500)
    let passwordMatch = false;
    try {
      passwordMatch = admin.comparePassword(trimmedPassword);
    } catch (compareErr) {
      console.error('Password check error (non-fatal):', compareErr.message);
    }

    // If no password set yet and user entered default dev password, set it and allow login (no retry needed)
    if (!passwordMatch) {
      const hasNoPassword = (!admin.password_encrypted || admin.password_encrypted.trim() === '') &&
                           (!admin.password_hash || admin.password_hash.trim() === '');
      const isDefaultDevPassword = trimmedPassword.toLowerCase() === 'any';

      if (hasNoPassword && isDefaultDevPassword) {
        console.log(`⚠️  Setting password for ${admin.username} (first login)`);
        try {
          applyPassword(admin, 'any');
          admin.last_modified = new Date();
          await admin.save();
        } catch (saveErr) {
          console.error('Error setting password:', saveErr.message);
          return res.status(503).json({ message: 'Database error while saving.' });
        }
        passwordMatch = true;
        console.log(`✅ Password set for ${admin.username}, proceeding with login`);
      }
    }

    if (!passwordMatch) {
      console.log(`❌ Password mismatch for user: ${admin.username}`);
      return res.status(401).json({ message: 'Invalid username or password' });
    }

    console.log(`✅ Password verified for ${admin.username}`);

    try {
      admin.last_login_time = new Date();
      admin.last_modified = new Date();
      await admin.save();
    } catch (saveErr) {
      console.error('Error saving last login time:', saveErr.message);
      return res.status(503).json({ message: 'Database error. Please try again.' });
    }

    let token;
    try {
      token = jwt.sign(
        { userId: String(admin._id), username: admin.username },
        process.env.JWT_SECRET || 'your-secret-key',
        { expiresIn: '24h' }
      );
    } catch (jwtErr) {
      console.error('JWT sign error:', jwtErr.message);
      return res.status(500).json({ message: 'Server configuration error.' });
    }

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
    return res.json(responseData);

    // Get IP info and record login activity asynchronously (non-blocking, in background)
    // This runs after the response is sent - errors here won't affect login
    setImmediate(async () => {
      let ipInfo = null;
      try {
        ipInfo = await Promise.race([
          getCompleteIPInfo(req),
          new Promise((resolve) => setTimeout(() => resolve(null), 2000)) // 2 second timeout
        ]).catch(() => null);
      } catch (ipError) {
        console.error('Error getting IP info (non-fatal):', ipError.message);
      }

      // Record login activity (non-blocking) - always create record even if IP lookup fails
      try {
        const loginRecord = await recordLoginActivity({
          loginIdentifier: trimmedUsername,
          memberAccount: admin.username,
          ipAddress: ipInfo?.ipAddress || req.ip || '',
          phoneNumber: req.body.mobile_number || '',
          loginTime: new Date(),
          locationData: ipInfo ? {
            nation: ipInfo.nation || '',
            area: ipInfo.area || '',
            city: ipInfo.city || '',
          } : null,
        });
        console.log('✅ CP Login record saved successfully with state=Online, ID:', loginRecord._id, 'State:', loginRecord.state);
      } catch (recordError) {
        console.error('❌ Error saving CP login record (non-fatal):', recordError.message);
        console.error('Error stack:', recordError.stack);
      }
    });
  } catch (error) {
    console.error('Login error:', error.message || error);
    if (process.env.NODE_ENV === 'development') console.error('Error stack:', error.stack);

    const isDbError = error.name === 'MongoServerError' ||
      error.message?.includes('MongoServerError') ||
      error.message?.includes('connection') ||
      error.message?.includes('MongoDB');
    if (isDbError) {
      return res.status(503).json({
        message: 'Database error. Please ensure MongoDB is running and server/.env MONGODB_URI is correct.',
        error: 'Database unavailable'
      });
    }
    return res.status(503).json({
      message: 'Login failed. Please try again or check server logs.',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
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

// Logout endpoint - Update last Online record to Offline
router.post('/logout', async (req, res) => {
  try {
    const token = req.headers.authorization?.split(' ')[1] || req.headers['x-auth-token'];
    
    if (!token) {
      return res.status(401).json({ message: 'No token provided' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'your-secret-key');
    const admin = await Administrator.findById(Number(decoded.userId) || decoded.userId);

    if (!admin) {
      return res.status(401).json({ message: 'Invalid token' });
    }

    // Find the last Online login record for this admin and update it to Offline
    const lastOnlineRecord = await LoginRecord.findOne({
      member_account: admin.username,
      state: 'Online'
    })
      .sort({ login_time: -1 })
      .limit(1);

    if (lastOnlineRecord) {
      lastOnlineRecord.state = 'Offline';
      await lastOnlineRecord.save();
      console.log(`✅ Updated login record ${lastOnlineRecord._id} to Offline for ${admin.username}`);
    }

    res.json({ success: true, message: 'Logout successful' });
  } catch (error) {
    console.error('Logout error:', error);
    // Even if updating record fails, still allow logout
    res.json({ success: true, message: 'Logout successful' });
  }
});

export default router;
