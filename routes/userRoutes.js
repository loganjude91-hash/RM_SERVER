import express from 'express';
import mongoose from 'mongoose';
import User from '../models/User.js';
import Member from '../models/Member.js';
import UserInvitationCode from '../models/UserInvitationCode.js';
import { applyPassword } from '../utils/password.js';
import { getCompleteIPInfo } from '../utils/ipUtils.js';

const router = express.Router();

// User Registration endpoint
router.post('/register', async (req, res) => {
  try {
    console.log('📥 Registration request received:', {
      body: req.body,
      bodyKeys: req.body ? Object.keys(req.body) : [],
    });

    // Check MongoDB connection
    if (mongoose.connection.readyState !== 1) {
      console.error('❌ MongoDB not connected. Connection state:', mongoose.connection.readyState);
      return res.status(503).json({ 
        success: false,
        message: 'Database connection unavailable. Please try again later.',
      });
    }

    const { 
      name,
      phoneNumber, 
      password, 
      confirmPassword, 
      withdrawalPassword, 
      invitationCode 
    } = req.body;

    // ===== STEP 1: Validation =====
    // Name validation
    if (!name || name.trim() === '') {
      return res.status(400).json({ 
        success: false,
        message: 'Name is required' 
      });
    }

    // Phone number validation
    if (!phoneNumber || phoneNumber.trim() === '') {
      return res.status(400).json({ 
        success: false,
        message: 'Phone number is required' 
      });
    }

    // Password validation
    if (!password || password.trim() === '') {
      return res.status(400).json({ 
        success: false,
        message: 'Password is required' 
      });
    }

    if (password.length < 6) {
      return res.status(400).json({ 
        success: false,
        message: 'Password must be at least 6 characters' 
      });
    }

    // Confirm password validation
    if (password !== confirmPassword) {
      return res.status(400).json({ 
        success: false,
        message: 'Passwords do not match' 
      });
    }

    // Withdrawal password validation
    if (!withdrawalPassword || withdrawalPassword.trim() === '') {
      return res.status(400).json({ 
        success: false,
        message: 'Withdrawal password is required' 
      });
    }

    if (withdrawalPassword.length < 6) {
      return res.status(400).json({ 
        success: false,
        message: 'Withdrawal password must be at least 6 characters' 
      });
    }

    // Check if phone number already exists
    const existingUser = await User.findOne({ mobile_number: phoneNumber.trim() });
    if (existingUser) {
      return res.status(400).json({ 
        success: false,
        message: 'Phone number already registered' 
      });
    }

    // ===== STEP 2: Check invitation code if provided =====
    let agentData = null;
    
    if (invitationCode && invitationCode.trim() !== '') {
      console.log('📝 Checking invitation code:', invitationCode);
      
      // Find invitation code in UserInvitationCode table
      const invitationCodeRecord = await UserInvitationCode.findOne({ 
        invitation_code: invitationCode.trim() 
      });

      if (!invitationCodeRecord) {
        console.log('❌ Invitation code not found:', invitationCode);
        return res.status(400).json({ 
          success: false,
          message: 'Invalid invitation code. Please check and try again.' 
        });
      }

      console.log('✅ Invitation code found:', invitationCodeRecord);

      // Get user_id from invitation code record
      const inviterUserId = invitationCodeRecord.user_id;
      console.log('📝 Inviter user_id:', inviterUserId);

      // Check if the inviter exists in members table
      // user_id can be string or number, so check both formats
      // Note: member_id in the database might be stored as number or string
      // Use native MongoDB driver to avoid Mongoose type casting issues
      const db = mongoose.connection.db;
      const inviterMember = await db.collection('members').findOne({ 
        $or: [
          { member_id: inviterUserId },
          { member_id: parseInt(inviterUserId) },
          { member_id: String(inviterUserId) },
          { account_number: inviterUserId }
        ]
      });

      if (inviterMember) {
        console.log('✅ Inviter member found:', {
          account_number: inviterMember.account_number,
          name: inviterMember.name
        });
        
        agentData = {
          agent_account: inviterMember.account_number || '',
          agent_name: inviterMember.name || ''
        };
      } else {
        console.log('⚠️ Inviter member not found in members table for user_id:', inviterUserId);
        console.log('   Tried searching with member_id, _id, and account_number');
      }
    }

    // ===== STEP 3: Insert to Users table =====
    console.log('📝 Creating new user...');
    
    let newUser = null;
    let newMember = null;
    
    try {
      newUser = new User({
        name: name.trim(),
        mobile_number: phoneNumber.trim(),
        invitation_code: invitationCode ? invitationCode.trim() : '',
        role: 'User',
        status: 'InActive',
      });

      // Apply password encryption
      applyPassword(newUser, password.trim());
      
      // Apply withdrawal password encryption (using same method)
      const crypto = await import('crypto');
      const ALGORITHM = 'aes-256-ctr';
      const PASSWORD_SECRET = process.env.PASSWORD_SECRET || 'default_password_secret_key_123456';
      const KEY = crypto.createHash('sha256').update(PASSWORD_SECRET).digest();
      const IV_LENGTH = 16;
      
      // Hash withdrawal password
      newUser.withdrawal_password_hash = crypto.createHash('sha256').update(withdrawalPassword.trim()).digest('hex');
      
      // Encrypt withdrawal password
      const iv = crypto.randomBytes(IV_LENGTH);
      const cipher = crypto.createCipheriv(ALGORITHM, KEY, iv);
      const encrypted = Buffer.concat([cipher.update(withdrawalPassword.trim(), 'utf8'), cipher.final()]);
      newUser.withdrawal_password_encrypted = `${iv.toString('hex')}:${encrypted.toString('hex')}`;

      // Save the user
      await newUser.save();
      console.log('✅ User created successfully:', {
        id: newUser.id,
        _id: newUser._id,
        name: newUser.name,
        mobile_number: newUser.mobile_number
      });
    } catch (userError) {
      console.error('❌ Error creating user:', userError.message);
      
      // Handle duplicate key error for mobile_number
      if (userError.code === 11000) {
        const keyPattern = userError.keyPattern || {};
        if (keyPattern.mobile_number) {
          return res.status(400).json({ 
            success: false,
            message: 'Phone number already registered' 
          });
        }
        // Generic duplicate key error
        return res.status(400).json({ 
          success: false,
          message: 'Registration failed: Duplicate entry found' 
        });
      }
      throw userError;
    }

    // ===== STEP 4: Insert to Members table =====
    console.log('📝 Creating member record...');

    try {
      // Get IP info for registration
      let registerIp = '';
      try {
        const ipInfo = await getCompleteIPInfo(req);
        registerIp = ipInfo?.ipAddress || '';
      } catch (err) {
        console.log('⚠️ Could not get IP info:', err.message);
      }

      newMember = new Member({
        account_number: phoneNumber.trim(),
        name: name.trim(),
        agent_account: agentData?.agent_account || '',
        agent_name: agentData?.agent_name || '',
        invitation_code: invitationCode ? invitationCode.trim() : '',
        register_ip: registerIp,
        registration_time: new Date(),
        state: 'normal',
        wallet_balance: 0,
        withdraw_frozen_balance: 0,
        explosive_order_freeze_balance: 0,
        profit: 0,
        total_recharge: 0,
        total_withdrawal: 0,
        online_status: 'Offline',
        membership_level: 'lv0',
        number_of_orders: 0,
        max_orders: 30,
        reset_task_attempts: 0,
      });

      await newMember.save();
      console.log('✅ Member created successfully:', {
        member_id: newMember.member_id,
        name: newMember.name,
        account_number: newMember.account_number
      });
    } catch (memberError) {
      console.error('❌ Error creating member:', memberError.message);
      
      // ROLLBACK: Delete the user that was created
      if (newUser && newUser._id) {
        console.log('🔄 Rolling back: Deleting user due to member creation failure...');
        try {
          await User.deleteOne({ _id: newUser._id });
          console.log('✅ Rollback successful: User deleted');
        } catch (rollbackError) {
          console.error('❌ Rollback failed:', rollbackError.message);
        }
      }
      
      // Handle duplicate key error for account_number
      if (memberError.code === 11000) {
        return res.status(400).json({ 
          success: false,
          message: 'Account already exists in member records' 
        });
      }
      
      return res.status(500).json({ 
        success: false,
        message: 'Registration failed: Could not create member record. Please try again.' 
      });
    }

    // Return success response
    res.status(201).json({
      success: true,
      message: 'Registration successful! Please login to continue.',
      data: {
        user_id: newUser.id,
        member_id: newMember.member_id,
        mobile_number: newUser.mobile_number
      }
    });

  } catch (error) {
    console.error('❌ Registration error:', error);
    console.error('Error stack:', error.stack);

    // Handle duplicate key error
    if (error.code === 11000) {
      const field = Object.keys(error.keyPattern || {})[0];
      return res.status(400).json({ 
        success: false,
        message: `${field === 'mobile_number' ? 'Phone number' : field} already exists` 
      });
    }

    res.status(500).json({ 
      success: false,
      message: 'Registration failed. Please try again later.',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

// Check if invitation code is valid
router.get('/check-invitation-code/:code', async (req, res) => {
  try {
    const { code } = req.params;
    
    if (!code) {
      return res.status(400).json({ 
        success: false,
        valid: false,
        message: 'Invitation code is required' 
      });
    }

    const invitationCodeRecord = await UserInvitationCode.findOne({ 
      invitation_code: code.trim() 
    });

    if (!invitationCodeRecord) {
      return res.json({ 
        success: true,
        valid: false,
        message: 'Invalid invitation code' 
      });
    }

    res.json({ 
      success: true,
      valid: true,
      message: 'Valid invitation code' 
    });
  } catch (error) {
    console.error('Error checking invitation code:', error);
    res.status(500).json({ 
      success: false,
      valid: false,
      message: 'Error checking invitation code' 
    });
  }
});

export default router;

