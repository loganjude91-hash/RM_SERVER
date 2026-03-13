import express from 'express';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import Member from '../models/Member.js';
import MemberBankCard from '../models/MemberBankCard.js';
import UserInvitationCode from '../models/UserInvitationCode.js';
import WithdrawalManagement from '../models/WithdrawalManagement.js';
import CommodityOrder from '../models/CommodityOrder.js';
import Product from '../models/Product.js';
import MembershipLevel from '../models/MembershipLevel.js';
import SystemSettings from '../models/SystemSettings.js';
import RechargeManagement from '../models/RechargeManagement.js';
import ExclusiveOrder from '../models/ExclusiveOrder.js';
import { applyPassword, decryptPassword, hashPassword } from '../utils/password.js';
import { getCompleteIPInfo, getClientIP, getPrivateIP } from '../utils/ipUtils.js';
import { authenticateUser } from '../middleware/auth.js';
import { generateOrderNumber } from '../utils/orderNumberGenerator.js';
import { recordLoginActivity } from '../services/loginActivityService.js';
import LoginRecord from '../models/LoginRecord.js';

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
      countryCode,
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

    // Withdrawal password validation (optional for UserPlatform)
    // Only validate if provided, otherwise use password as withdrawal password
    let finalWithdrawalPassword = withdrawalPassword || password;
    
    if (finalWithdrawalPassword && finalWithdrawalPassword.trim() !== '' && finalWithdrawalPassword.length < 6) {
      return res.status(400).json({ 
        success: false,
        message: 'Withdrawal password must be at least 6 characters' 
      });
    }

    // Normalize phone number (remove any + prefix and country code if included)
    let normalizedPhoneNumber = phoneNumber.trim();
    let finalCountryCode = (countryCode || '').trim().replace(/^\+/, ''); // Remove + if present
    
    // If phone number starts with country code, extract it
    if (normalizedPhoneNumber.startsWith('+')) {
      // Extract country code from phone number if present
      const match = normalizedPhoneNumber.match(/^\+(\d{1,4})(.+)$/);
      if (match) {
        finalCountryCode = match[1];
        normalizedPhoneNumber = match[2];
      }
    }
    
    // Ensure we have a country code
    if (!finalCountryCode) {
      finalCountryCode = ''; // Default to empty if not provided
    }

    // Check if phone number already exists (with or without country code)
    const existingUser = await User.findOne({ mobile_number: normalizedPhoneNumber });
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
          message: 'Invitation code not available. Please check and try again.' 
        });
      }

      console.log('✅ Invitation code found:', invitationCodeRecord);

      // Get user_id from invitation code record
      const inviterUserId = invitationCodeRecord.user_id;
      console.log('📝 Inviter user_id:', inviterUserId);

      // Get user details from Users table using user_id
      const inviterUser = await User.findOne({ 
        $or: [
          { _id: parseInt(inviterUserId) },
          { _id: inviterUserId },
          { id: parseInt(inviterUserId) },
          { id: inviterUserId }
        ]
      });

      if (!inviterUser) {
        console.log('❌ User not found for invitation code user_id:', inviterUserId);
        return res.status(400).json({ 
          success: false,
          message: 'User data not found for the provided invitation code. Please contact support.' 
        });
      }

      console.log('✅ Inviter user found:', {
        account_number: inviterUser.mobile_number,
        name: inviterUser.name
      });
      
      agentData = {
        agent_account: inviterUser.mobile_number || '',
        agent_name: inviterUser.name || ''
      };
    }

    // ===== STEP 3: Insert to Users table =====
    console.log('📝 Creating new user...');
    
    let newUser = null;
    let newMember = null;
    
    try {
      newUser = new User({
        name: name.trim(),
        country_code: finalCountryCode ? `+${finalCountryCode}` : '',
        mobile_number: normalizedPhoneNumber,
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
      newUser.withdrawal_password_hash = crypto.createHash('sha256').update(finalWithdrawalPassword.trim()).digest('hex');
      
      // Encrypt withdrawal password
      const iv = crypto.randomBytes(IV_LENGTH);
      const cipher = crypto.createCipheriv(ALGORITHM, KEY, iv);
      const encrypted = Buffer.concat([cipher.update(finalWithdrawalPassword.trim(), 'utf8'), cipher.final()]);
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

      // Set member_id to user._id value (as string)
      const memberIdValue = String(newUser._id);

      // Get order limit from lv0 membership level for max_orders
      const baseMembershipLevel = await MembershipLevel.findOne({ name: 'lv0' }).lean();
      const baseOrderLimit = baseMembershipLevel?.order_limit || 30;

      newMember = new Member({
        member_id: memberIdValue, // Set member_id to user._id value
        account_number: normalizedPhoneNumber,
        name: name.trim(),
        agent_account: agentData?.agent_account || '',
        agent_name: agentData?.agent_name || '',
        invitation_code: invitationCode ? invitationCode.trim() : '',
        register_ip: registerIp,
        registration_time: new Date(),
        state: 'disable', // InActive status for user registration
        wallet_balance: 0,
        withdraw_frozen_balance: 0,
        explosive_order_freeze_balance: 0,
        profit: 0,
        total_recharge: 0,
        total_withdrawal: 0,
        online_status: 'Offline',
        membership_level: 'lv0',
        number_of_orders: 0,
        max_orders: baseOrderLimit,
        reset_task_attempts: -1, // InActive users cannot generate bookings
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

// User Login endpoint
router.post('/login', async (req, res) => {
  try {
    console.log('📥 User login request received:', {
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

    const { phoneNumber, password, countryCode } = req.body;

    // Validation
    if (!phoneNumber || phoneNumber.trim() === '') {
      return res.status(400).json({ 
        success: false,
        message: 'Phone number is required' 
      });
    }

    if (!password || password.trim() === '') {
      return res.status(400).json({ 
        success: false,
        message: 'Password is required' 
      });
    }

    // Normalize phone number (remove country code if included)
    let normalizedPhoneNumber = phoneNumber.trim();
    if (normalizedPhoneNumber.startsWith('+')) {
      // Extract just the number part after country code
      const match = normalizedPhoneNumber.match(/^\+?\d{1,4}(.+)$/);
      if (match) {
        normalizedPhoneNumber = match[1];
      }
    }

    // Find user by mobile number
    const user = await User.findOne({ mobile_number: normalizedPhoneNumber });

    if (!user) {
      console.log(`❌ User not found: ${phoneNumber.trim()}`);
      return res.status(401).json({ 
        success: false,
        message: 'Invalid phone number or password' 
      });
    }

    console.log(`✅ User found: ${user.name}, Status: ${user.status}`);

    // Check if user is active
    if (user.status === 'InActive' || user.status === 'inactive') {
      console.log(`❌ Account is inactive: ${user.mobile_number}`);
      return res.status(401).json({ 
        success: false,
        message: 'Account is inactive. Please contact support.' 
      });
    }

    // Verify password using comparePassword method
    const passwordMatch = user.comparePassword(password.trim());
    
    if (!passwordMatch) {
      console.log(`❌ Password mismatch for user: ${user.mobile_number}`);
      return res.status(401).json({ 
        success: false,
        message: 'Invalid phone number or password' 
      });
    }
    
    console.log(`✅ Password verified for user: ${user.mobile_number}`);

    // Generate JWT token (use JWT_EXPIRES_IN from env to avoid short session timeout)
    const expiresIn = process.env.JWT_EXPIRES_IN || '24h';
    const token = jwt.sign(
      { userId: String(user._id), mobileNumber: user.mobile_number },
      process.env.JWT_SECRET || 'your-secret-key',
      { expiresIn }
    );

    // Prepare response data
    const responseData = {
      success: true,
      message: 'Login successful',
      token,
      user: {
        id: String(user._id),
        userId: user.id,
        name: user.name,
        mobile_number: user.mobile_number,
        country_code: user.country_code,
        role: user.role || 'User',
        status: user.status,
      }
    };

    console.log(`✅ Login successful for user: ${user.mobile_number}`);

    // Send response immediately so login succeeds even if login record creation fails (same as admin login)
    res.json(responseData);

    // Create login record in background (non-blocking) - errors here won't affect login
    setImmediate(async () => {
      try {
        if (!LoginRecord) {
          console.error('❌ [UP LOGIN] LoginRecord model is not imported - skipping record creation');
          return;
        }
        let loginRecordCreated = false;
        let recordCreationError = null;
        try {
          console.log('🔍 [UP LOGIN] Entering try block for record creation...');
      // Get IP info with timeout - need longer timeout to get public IP when connected
      // CP login runs this asynchronously after response, so it has more time
      // For UP, we wait synchronously, so we need a longer timeout to get both public and private IPs
      let ipInfo = null;
      try {
        ipInfo = await Promise.race([
          getCompleteIPInfo(req),
          new Promise((resolve) => setTimeout(() => resolve(null), 5000)) // 5 second timeout to allow public IP lookup
        ]).catch(() => null);
        
        console.log('📡 [UP LOGIN] IP Info retrieved:', {
          ipAddress: ipInfo?.ipAddress,
          publicIP: ipInfo?.publicIP,
          privateIP: ipInfo?.privateIP,
          isConnected: ipInfo?.isConnected,
          nation: ipInfo?.nation,
          area: ipInfo?.area,
          city: ipInfo?.city
        });
      } catch (ipError) {
        console.error('❌ [UP LOGIN] Error getting IP info (non-fatal):', ipError.message);
      }
      
      // Get client IP as fallback (same as CP login uses)
      const clientIP = getClientIP(req);
      console.log('📡 [UP LOGIN] Client IP from request:', clientIP);

      // Find member by user_id to get member_id if exists
      let member = null;
      let memberId = String(user._id);
      
      try {
        // Try finding by member_id matching user._id
        member = await Member.findOne({ member_id: String(user._id) })
          .select('member_id account_number virtual_number')
          .lean();
        
        // If not found, try finding by account_number matching mobile_number
        if (!member) {
          member = await Member.findOne({ account_number: user.mobile_number })
            .select('member_id account_number virtual_number')
            .lean();
        }
        
        // Use member_id if member found
        if (member && member.member_id) {
          memberId = String(member.member_id);
        }
      } catch (memberError) {
        console.error('Error finding member (non-fatal):', memberError.message);
      }
      
      // For UP login: member_account = "User", member_id = phone number
      const memberAccount = "User";
      const memberIdForRecord = user.mobile_number; // Use phone number as member_id

      // Create record directly to ensure it's saved with correct data
      console.log('📝 [UP LOGIN] Starting record creation...');
      console.log('   User ID:', user._id);
      console.log('   Member ID (Phone Number):', memberIdForRecord);
      console.log('   Member Account:', memberAccount, '(should be "User")');
      console.log('   Phone Number:', user.mobile_number);
      
      // Prepare record data for UP login
      // member_id = phone number, member_account = "User"
      // Use same IP capture method as CP login: ipInfo?.ipAddress || getClientIP(req) || ''
      // getCompleteIPInfo returns privateIP (LAN IP) when not connected to internet
      // Format: "publicIP/privateIP" if connected, or just "privateIP" if not connected
      let finalIP = ipInfo?.ipAddress || clientIP || '';
      
      // If IP is still localhost (127.0.0.1 or ::1), try to get LAN IP from network interfaces
      if (!finalIP || finalIP === '127.0.0.1' || finalIP === '::1' || finalIP.includes('127.0.0.1')) {
        const lanIP = getPrivateIP();
        if (lanIP && lanIP !== '127.0.0.1') {
          finalIP = lanIP;
          console.log('📡 [UP LOGIN] Using LAN IP from network interfaces:', lanIP);
        }
      }
      
      const recordData = {
        member_id: String(memberIdForRecord), // Phone number
        member_account: "User", // Always "User" for UP login
        ip_address: String(finalIP),
        nation: String(ipInfo?.nation || ''),
        area: String(ipInfo?.area || ''),
        city: String(ipInfo?.city || ''),
        login_time: new Date(),
        state: 'Online', // Explicitly set to Online for new logins
      };
      
      console.log('📝 [UP LOGIN] Final IP address to be saved:', finalIP);
      console.log('📝 [UP LOGIN] IP Info details:', {
        ipInfo_ipAddress: ipInfo?.ipAddress,
        ipInfo_privateIP: ipInfo?.privateIP,
        ipInfo_publicIP: ipInfo?.publicIP,
        ipInfo_isConnected: ipInfo?.isConnected,
        clientIP: clientIP,
        finalIP: finalIP
      });
      
      console.log('📝 [UP LOGIN] Record data prepared:', {
        member_id: recordData.member_id,
        member_account: recordData.member_account,
        state: recordData.state,
        ip_address: recordData.ip_address,
        has_ip: !!recordData.ip_address,
        nation: recordData.nation,
        area: recordData.area,
        city: recordData.city
      });
      
      // Create the record with error handling - try multiple methods
      let loginRecord = null;
      let createMethod = 'unknown';
      
      // Method 1: Try LoginRecord.create()
      try {
        console.log('📝 [UP LOGIN] Method 1: Calling LoginRecord.create()...');
        console.log('📝 [UP LOGIN] Record data being sent:', JSON.stringify(recordData, null, 2));
        
        loginRecord = await LoginRecord.create(recordData);
        createMethod = 'create';
        
        console.log('✅ [UP LOGIN] LoginRecord.create() completed');
        console.log('📝 [UP LOGIN] Record.create() returned:', {
          _id: loginRecord?._id,
          id: loginRecord?.id,
          member_account: loginRecord?.member_account,
          state: loginRecord?.state,
          has_id: !!loginRecord?._id,
          has_id_field: !!loginRecord?.id
        });
        
        if (!loginRecord) {
          throw new Error('LoginRecord.create() returned null/undefined');
        }
        if (!loginRecord._id) {
          throw new Error('LoginRecord.create() returned record without _id');
        }
        
      } catch (createError) {
        console.error('❌ [UP LOGIN] Method 1 (create) FAILED:', createError.message);
        console.error('   Error name:', createError.name);
        console.error('   Error code:', createError.code);
        if (createError.errors) {
          console.error('   Validation errors:', JSON.stringify(createError.errors, null, 2));
        }
        
        // Method 2: Try new + save
        try {
          console.log('🔄 [UP LOGIN] Method 2: Trying new LoginRecord() + save()...');
          const altRecord = new LoginRecord(recordData);
          await altRecord.save();
          loginRecord = altRecord;
          createMethod = 'new+save';
          console.log('✅ [UP LOGIN] Method 2 worked! ID:', altRecord._id);
        } catch (altError) {
          console.error('❌ [UP LOGIN] Method 2 (new+save) also failed:', altError.message);
          console.error('   Error name:', altError.name);
          console.error('   Error code:', altError.code);
          if (altError.errors) {
            console.error('   Validation errors:', JSON.stringify(altError.errors, null, 2));
          }
          
          // Method 3: Try with explicit _id (let auto-increment handle it)
          try {
            console.log('🔄 [UP LOGIN] Method 3: Trying with minimal required fields only...');
            const minimalRecord = new LoginRecord({
              member_id: String(memberIdForRecord),
              member_account: "User",
              state: 'Online',
              login_time: new Date(),
            });
            await minimalRecord.save();
            loginRecord = minimalRecord;
            createMethod = 'minimal';
            console.log('✅ [UP LOGIN] Method 3 (minimal) worked! ID:', minimalRecord._id);
            
            // Now update with additional fields
            if (recordData.ip_address) minimalRecord.ip_address = recordData.ip_address;
            if (recordData.nation) minimalRecord.nation = recordData.nation;
            if (recordData.area) minimalRecord.area = recordData.area;
            if (recordData.city) minimalRecord.city = recordData.city;
            await minimalRecord.save();
            console.log('✅ [UP LOGIN] Updated minimal record with additional fields');
          } catch (minError) {
            console.error('❌ [UP LOGIN] Method 3 (minimal) also failed:', minError.message);
            console.error('   Error name:', minError.name);
            console.error('   Error code:', minError.code);
            if (minError.errors) {
              console.error('   Validation errors:', JSON.stringify(minError.errors, null, 2));
            }
            throw createError; // Throw original error to trigger fallback
          }
        }
      }
      
      console.log(`✅ [UP LOGIN] Record created using method: ${createMethod}`);
      
      // Verify record was created
      if (!loginRecord) {
        throw new Error('LoginRecord.create() returned null/undefined');
      }
      if (!loginRecord._id) {
        throw new Error('Login record was created but has no _id');
      }
      
      console.log('✅ [UP LOGIN] Record created with ID:', loginRecord._id);
      
      // Wait a moment for database to sync
      await new Promise(resolve => setTimeout(resolve, 100));
      
      // Verify the record exists in database by _id
      const verifyById = await LoginRecord.findById(loginRecord._id);
      if (!verifyById) {
        throw new Error(`Record with _id ${loginRecord._id} not found in database`);
      }
      console.log('✅ [UP LOGIN] Verified by _id:', verifyById._id);
      
      // Verify by member_account (phone number)
      const verifyByAccount = await LoginRecord.findOne({ 
        member_account: memberAccount 
      }).sort({ login_time: -1 });
      if (!verifyByAccount) {
        throw new Error(`Record with member_account ${memberAccount} not found in database`);
      }
      console.log('✅ [UP LOGIN] Verified by member_account:', verifyByAccount.member_account);
      
      // Ensure state is Online
      if (verifyById.state !== 'Online') {
        console.warn('⚠️ [UP LOGIN] State is not Online, fixing...');
        verifyById.state = 'Online';
        await verifyById.save();
        console.log('✅ [UP LOGIN] State fixed to Online');
      }
      
      loginRecordCreated = true;
      console.log('✅ [UP LOGIN] Record saved successfully with state=Online');
      console.log('   Record ID:', verifyById._id);
      console.log('   Record ID (id field):', verifyById.id);
      console.log('   State:', verifyById.state);
      console.log('   Member ID (Phone):', verifyById.member_id);
      console.log('   Member Account:', verifyById.member_account, '(should be "User")');
      console.log('   IP Address:', verifyById.ip_address || 'N/A');
      console.log('   Nation:', verifyById.nation || 'N/A');
      console.log('   Area:', verifyById.area || 'N/A');
      console.log('   City:', verifyById.city || 'N/A');
      console.log('   Login Time:', verifyById.login_time);
      
      // Final count verification
      const totalRecords = await LoginRecord.countDocuments({ 
        member_id: memberIdForRecord,
        member_account: "User"
      });
      console.log('✅ [UP LOGIN] Total records with this phone number (member_id):', totalRecords);
      
      // Verify it's the most recent
      const latestRecord = await LoginRecord.findOne({ 
        member_id: memberIdForRecord,
        member_account: "User"
      }).sort({ login_time: -1 });
      if (latestRecord && latestRecord._id.toString() === verifyById._id.toString()) {
        console.log('✅ [UP LOGIN] Confirmed: This is the most recent record');
      } else {
        console.warn('⚠️ [UP LOGIN] Warning: This is not the most recent record');
      }
      
    } catch (recordError) {
      recordCreationError = recordError;
      console.error('❌❌❌ [UP LOGIN] CRITICAL ERROR saving login record:', recordError.message);
      console.error('   Error name:', recordError.name);
      console.error('   Error code:', recordError.code);
      console.error('   Error stack:', recordError.stack);
      console.error('   User ID:', user._id);
      console.error('   Phone Number:', user.mobile_number);
      console.error('   Full error object:', JSON.stringify(recordError, Object.getOwnPropertyNames(recordError), 2));
      
      // Try to create a basic record as last resort
      try {
        console.log('🔄 [UP LOGIN] Attempting emergency fallback record creation...');
        // Use same IP format as main record (ipInfo?.ipAddress or clientIP)
        const fallbackIP = ipInfo?.ipAddress || getClientIP(req) || '';
        
        const fallbackData = {
          member_id: String(user.mobile_number), // Phone number as member_id
          member_account: "User", // Always "User" for UP login
          ip_address: String(fallbackIP),
          state: 'Online',
          login_time: new Date(),
        };
        console.log('🔄 [UP LOGIN] Fallback data:', fallbackData);
        
        const fallbackRecord = await LoginRecord.create(fallbackData);
        console.log('🔄 [UP LOGIN] Fallback record created, ID:', fallbackRecord._id);
        
        // Wait and verify
        await new Promise(resolve => setTimeout(resolve, 100));
        const verifyFallback = await LoginRecord.findById(fallbackRecord._id);
        if (verifyFallback) {
          loginRecordCreated = true;
          console.log('✅ [UP LOGIN] Emergency fallback record verified, ID:', fallbackRecord._id);
          console.log('   State:', verifyFallback.state);
          console.log('   Member Account:', verifyFallback.member_account);
          
          // Final verification - check by member_id and member_account
          const finalCheck = await LoginRecord.findOne({ 
            member_id: user.mobile_number,
            member_account: "User"
          }).sort({ login_time: -1 });
          if (finalCheck) {
            console.log('✅ [UP LOGIN] Fallback record is queryable');
            console.log('   Member ID:', finalCheck.member_id);
            console.log('   Member Account:', finalCheck.member_account);
          }
        } else {
          console.error('❌ [UP LOGIN] Fallback record created but not found in database');
        }
      } catch (fallbackError) {
        console.error('❌ [UP LOGIN] Emergency fallback also failed:', fallbackError.message);
        console.error('   Error name:', fallbackError.name);
        console.error('   Error code:', fallbackError.code);
        console.error('Fallback error stack:', fallbackError.stack);
      }
    }
    
    // Log final status BEFORE sending response
    if (!loginRecordCreated) {
      console.error('❌❌❌ CRITICAL: UP login record was NOT created for user:', user.mobile_number);
      console.error('   User ID:', user._id);
      console.error('   Phone Number:', user.mobile_number);
      if (recordCreationError) {
        console.error('   Previous error:', recordCreationError.message);
      }
      console.error('   This is a serious issue - login record insertion failed completely');
      
      // One more desperate attempt - try without any validation
      try {
        console.log('🆘 [UP LOGIN] Last resort attempt - creating minimal record...');
        console.log('🆘 [UP LOGIN] Attempting direct save with minimal data...');
        
        // Try using new + save instead of create
        const minimalRecord = new LoginRecord({
          member_id: String(user.mobile_number), // Phone number as member_id
          member_account: "User", // Always "User" for UP login
          state: 'Online',
          login_time: new Date(),
        });
        
        console.log('🆘 [UP LOGIN] Minimal record object created, attempting save...');
        await minimalRecord.save();
        console.log('🆘 [UP LOGIN] Minimal record saved successfully, ID:', minimalRecord._id);
        
        // Verify it was saved
        const verifyMinimal = await LoginRecord.findById(minimalRecord._id);
        if (verifyMinimal) {
          console.log('🆘 [UP LOGIN] Minimal record verified in database');
          loginRecordCreated = true;
        } else {
          console.error('🆘 [UP LOGIN] Minimal record saved but not found in database');
        }
      } catch (lastError) {
        console.error('🆘 [UP LOGIN] Even last resort failed:', lastError.message);
        console.error('   Last error name:', lastError.name);
        console.error('   Last error code:', lastError.code);
        console.error('   Last error stack:', lastError.stack);
      }
    } else {
      console.log('✅✅✅ [UP LOGIN] SUCCESS: Record creation completed for user:', user.mobile_number);
    }
    
    // Final database check
    try {
      const finalCheck = await LoginRecord.findOne({ 
        member_id: user.mobile_number,
        member_account: "User"
      }).sort({ login_time: -1 });
      
      if (finalCheck) {
        console.log('✅ [UP LOGIN] Final check: Latest record found in DB');
        console.log('   Record ID:', finalCheck._id);
        console.log('   Member ID (Phone):', finalCheck.member_id);
        console.log('   Member Account:', finalCheck.member_account);
        console.log('   State:', finalCheck.state);
        console.log('   Login Time:', finalCheck.login_time);
        console.log('   IP Address:', finalCheck.ip_address || 'N/A');
      } else {
        console.error('❌ [UP LOGIN] Final check: NO RECORDS FOUND in database for:', user.mobile_number);
        console.error('   Searched for: member_id =', user.mobile_number, ', member_account = "User"');
        
        // One final attempt - direct MongoDB collection insert
        try {
          console.log('🆘🆘🆘 [UP LOGIN] FINAL FINAL ATTEMPT: Direct collection insert...');
          // Use same IP format as main record (ipInfo?.ipAddress or clientIP)
          const directInsertIP = ipInfo?.ipAddress || getClientIP(req) || '';
          
          const directInsert = {
            member_id: String(user.mobile_number),
            member_account: "User",
            state: 'Online',
            login_time: new Date(),
            ip_address: String(directInsertIP),
            created_at: new Date()
          };
          
          const LoginRecordCollection = mongoose.connection.collection('loginrecords');
          const insertResult = await LoginRecordCollection.insertOne(directInsert);
          console.log('🆘🆘🆘 [UP LOGIN] Direct insert result:', insertResult.insertedId);
          
          // Verify
          await new Promise(resolve => setTimeout(resolve, 200));
          const verifyDirect = await LoginRecord.findById(insertResult.insertedId);
          if (verifyDirect) {
            console.log('✅✅✅ [UP LOGIN] Direct insert verified!');
            loginRecordCreated = true;
          } else {
            console.error('❌ [UP LOGIN] Direct insert not found after creation');
          }
        } catch (directError) {
          console.error('🆘🆘🆘 [UP LOGIN] Even direct insert failed:', directError.message);
          console.error('   Direct error stack:', directError.stack);
        }
      }
    } catch (checkError) {
      console.error('❌ [UP LOGIN] Final check failed:', checkError.message);
      console.error('   Check error stack:', checkError.stack);
    }
    
    // Log final status
    if (loginRecordCreated) {
      console.log('✅✅✅ [UP LOGIN] FINAL STATUS: Record creation SUCCESS for user:', user.mobile_number);
    } else {
      console.error('❌❌❌ [UP LOGIN] FINAL STATUS: Record creation FAILED for user:', user.mobile_number);
      console.error('   All record creation attempts failed. This is a critical issue.');
    }
      } catch (err) {
        console.error('❌ [UP LOGIN] Error in background login record creation (non-fatal):', err.message);
        console.error('   Stack:', err.stack);
      }
    }); // end setImmediate (login record creation)

    // Update IP info asynchronously (non-blocking, after response sent)
    // This allows public IP lookup to complete even if it takes longer
    // Same approach as CP login - update record with full IP info in background
    setImmediate(async () => {
      try {
        // Get complete IP info (may take longer for public IP)
        const fullIPInfo = await Promise.race([
          getCompleteIPInfo(req),
          new Promise((resolve) => setTimeout(() => resolve(null), 5000))
        ]).catch(() => null);
        
        if (fullIPInfo && fullIPInfo.ipAddress) {
          // Find the most recent login record for this user and update IP if needed
          const latestRecord = await LoginRecord.findOne({
            member_id: String(user.mobile_number),
            member_account: "User"
          }).sort({ login_time: -1 }).limit(1);
          
          if (latestRecord && latestRecord.ip_address !== fullIPInfo.ipAddress) {
            // Only update if IP format is better (has public IP)
            if (fullIPInfo.ipAddress.includes('/') && !latestRecord.ip_address.includes('/')) {
              latestRecord.ip_address = fullIPInfo.ipAddress;
              latestRecord.nation = fullIPInfo.nation || '';
              latestRecord.area = fullIPInfo.area || '';
              latestRecord.city = fullIPInfo.city || '';
              await latestRecord.save();
              console.log(`✅ [UP LOGIN] Updated login record ${latestRecord._id} with full IP info: ${fullIPInfo.ipAddress}`);
            }
          }
        }
      } catch (updateError) {
        console.error('❌ [UP LOGIN] Error updating IP info asynchronously (non-fatal):', updateError.message);
      }
    });

  } catch (error) {
    console.error('❌ Login error:', error);
    console.error('Error stack:', error.stack);
    
    // Even if there's an error, try to create the login record as a last resort
    try {
      const user = await User.findOne({ mobile_number: req.body.phoneNumber?.trim() });
      if (user) {
        console.log('🆘 [UP LOGIN] Error occurred, attempting emergency record creation...');
        // Try to get IP info even in emergency case
        let emergencyIP = '';
        try {
          const emergencyIPInfo = await Promise.race([
            getCompleteIPInfo(req),
            new Promise((resolve) => setTimeout(() => resolve(null), 1000))
          ]).catch(() => null);
          emergencyIP = emergencyIPInfo?.ipAddress || getClientIP(req) || '';
        } catch (ipErr) {
          emergencyIP = getClientIP(req) || '';
        }
        
        const emergencyRecord = new LoginRecord({
          member_id: String(user.mobile_number),
          member_account: "User",
          state: 'Online',
          login_time: new Date(),
          ip_address: String(emergencyIP),
        });
        await emergencyRecord.save();
        console.log('✅ [UP LOGIN] Emergency record created:', emergencyRecord._id);
      }
    } catch (emergencyError) {
      console.error('❌ [UP LOGIN] Emergency record creation also failed:', emergencyError.message);
    }
    
    // Check if it's a MongoDB connection error
    if (error.name === 'MongoServerError' || error.message?.includes('MongoServerError') || error.message?.includes('connection')) {
      return res.status(503).json({ 
        success: false,
        message: 'Database connection error. Please try again later.',
      });
    }
    
    res.status(500).json({ 
      success: false,
      message: 'Login failed. Please try again later.',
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

// Verify login password endpoint
router.post('/verify-login-password', authenticateUser, async (req, res) => {
  try {
    const { password } = req.body;

    if (!password || password.trim() === '') {
      return res.status(400).json({
        success: false,
        message: 'Password is required'
      });
    }

    const user = req.user;
    const passwordMatch = user.comparePassword(password.trim());

    if (!passwordMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid login password'
      });
    }

    res.json({
      success: true,
      message: 'Password verified successfully'
    });
  } catch (error) {
    console.error('Error verifying login password:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to verify password. Please try again.'
    });
  }
});

// Check if withdrawal password is set
router.get('/check-withdrawal-password', authenticateUser, async (req, res) => {
  try {
    const user = req.user;
    const isSet = !!(user.withdrawal_password_hash || user.withdrawal_password_encrypted);

    res.json({
      success: true,
      isSet: isSet
    });
  } catch (error) {
    console.error('Error checking withdrawal password:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to check withdrawal password status'
    });
  }
});

// Verify withdrawal password endpoint
router.post('/verify-withdrawal-password', authenticateUser, async (req, res) => {
  try {
    const { withdrawalPassword } = req.body;

    if (!withdrawalPassword || withdrawalPassword.trim() === '') {
      return res.status(400).json({
        success: false,
        message: 'Withdrawal password is required'
      });
    }

    const user = req.user;

    // Reload user from database to ensure we have the latest data
    const freshUser = await User.findById(user._id);
    if (!freshUser) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    // Check if withdrawal password is set
    if (!freshUser.withdrawal_password_hash && !freshUser.withdrawal_password_encrypted) {
      return res.status(404).json({
        success: false,
        message: 'Withdrawal password is not set'
      });
    }

    const passwordMatch = freshUser.compareWithdrawalPassword(withdrawalPassword.trim());

    if (!passwordMatch) {
      console.log('Withdrawal password mismatch for user:', user._id);
      return res.status(400).json({
        success: false,
        message: 'Invalid withdrawal password'
      });
    }

    res.json({
      success: true,
      message: 'Withdrawal password verified successfully'
    });
  } catch (error) {
    console.error('Error verifying withdrawal password:', error);
    console.error('Error stack:', error.stack);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to verify withdrawal password. Please try again.'
    });
  }
});

// Set withdrawal password endpoint
router.post('/set-withdrawal-password', authenticateUser, async (req, res) => {
  try {
    const { loginPassword, withdrawalPassword } = req.body;

    if (!loginPassword || loginPassword.trim() === '') {
      return res.status(400).json({
        success: false,
        message: 'Login password is required'
      });
    }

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

    const user = req.user;

    // Verify login password first
    const loginPasswordMatch = user.comparePassword(loginPassword.trim());
    if (!loginPasswordMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid login password'
      });
    }

    // Apply withdrawal password encryption (using same method as registration)
    const crypto = await import('crypto');
    const ALGORITHM = 'aes-256-ctr';
    const PASSWORD_SECRET = process.env.PASSWORD_SECRET || 'default_password_secret_key_123456';
    const KEY = crypto.createHash('sha256').update(PASSWORD_SECRET).digest();
    const IV_LENGTH = 16;

    // Hash withdrawal password
    user.withdrawal_password_hash = crypto.createHash('sha256').update(withdrawalPassword.trim()).digest('hex');

    // Encrypt withdrawal password
    const iv = crypto.randomBytes(IV_LENGTH);
    const cipher = crypto.createCipheriv(ALGORITHM, KEY, iv);
    const encrypted = Buffer.concat([cipher.update(withdrawalPassword.trim(), 'utf8'), cipher.final()]);
    user.withdrawal_password_encrypted = `${iv.toString('hex')}:${encrypted.toString('hex')}`;

    await user.save();

    res.json({
      success: true,
      message: 'Withdrawal password set successfully'
    });
  } catch (error) {
    console.error('Error setting withdrawal password:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to set withdrawal password. Please try again.'
    });
  }
});

// Change login password endpoint
router.post('/change-login-password', authenticateUser, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || currentPassword.trim() === '') {
      return res.status(400).json({
        success: false,
        message: 'Current password is required'
      });
    }

    if (!newPassword || newPassword.trim() === '') {
      return res.status(400).json({
        success: false,
        message: 'New password is required'
      });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'New password must be at least 6 characters'
      });
    }

    // Get fresh user from database
    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    // Verify current password
    const passwordMatch = user.comparePassword(currentPassword.trim());
    if (!passwordMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid current password'
      });
    }

    // Apply new password using the same method as registration
    applyPassword(user, newPassword.trim());
    await user.save();

    res.json({
      success: true,
      message: 'Login password changed successfully'
    });
  } catch (error) {
    console.error('Error changing login password:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to change login password. Please try again.'
    });
  }
});

// Change withdrawal password endpoint
router.post('/change-withdrawal-password', authenticateUser, async (req, res) => {
  try {
    const { currentLoginPassword, newWithdrawalPassword } = req.body;

    if (!currentLoginPassword || currentLoginPassword.trim() === '') {
      return res.status(400).json({
        success: false,
        message: 'Current login password is required'
      });
    }

    if (!newWithdrawalPassword || newWithdrawalPassword.trim() === '') {
      return res.status(400).json({
        success: false,
        message: 'New withdrawal password is required'
      });
    }

    if (newWithdrawalPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'New withdrawal password must be at least 6 characters'
      });
    }

    // Get fresh user from database
    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    // Verify current login password first
    const loginPasswordMatch = user.comparePassword(currentLoginPassword.trim());
    if (!loginPasswordMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid login password'
      });
    }

    // Apply withdrawal password encryption (using same method as registration and set-withdrawal-password)
    const crypto = await import('crypto');
    const ALGORITHM = 'aes-256-ctr';
    const PASSWORD_SECRET = process.env.PASSWORD_SECRET || 'default_password_secret_key_123456';
    const KEY = crypto.createHash('sha256').update(PASSWORD_SECRET).digest();
    const IV_LENGTH = 16;

    // Hash withdrawal password
    user.withdrawal_password_hash = crypto.createHash('sha256').update(newWithdrawalPassword.trim()).digest('hex');

    // Encrypt withdrawal password
    const iv = crypto.randomBytes(IV_LENGTH);
    const cipher = crypto.createCipheriv(ALGORITHM, KEY, iv);
    const encrypted = Buffer.concat([cipher.update(newWithdrawalPassword.trim(), 'utf8'), cipher.final()]);
    user.withdrawal_password_encrypted = `${iv.toString('hex')}:${encrypted.toString('hex')}`;

    await user.save();

    res.json({
      success: true,
      message: 'Withdrawal password changed successfully'
    });
  } catch (error) {
    console.error('Error changing withdrawal password:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to change withdrawal password. Please try again.'
    });
  }
});

// Check if bank details are added
router.get('/check-bank-details', authenticateUser, async (req, res) => {
  try {
    const user = req.user;
    
    // Find member record using multiple strategies
    let member = await Member.findOne({ member_id: String(user._id) });
    
    if (!member) {
      member = await Member.findOne({ account_number: user.mobile_number });
    }
    
    if (!member) {
      member = await Member.findOne({ _id: parseInt(user._id) });
    }
    
    if (!member) {
      return res.json({
        success: true,
        hasBankDetails: false
      });
    }
    
    // Use member.member_id (not user._id) for consistency
    const memberIdToUse = member.member_id || String(member._id);
    
    // Check if bank card exists for this member
    const bankCard = await MemberBankCard.findOne({ 
      member_id: memberIdToUse,
      member_account: member.account_number
    });
    
    const hasBankDetails = !!(bankCard && bankCard.bank_name && (bankCard.bank_card_number || bankCard.usdt_address));

    res.json({
      success: true,
      hasBankDetails: hasBankDetails
    });
  } catch (error) {
    console.error('Error checking bank details:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to check bank details'
    });
  }
});

// Get user's bank account (from memberbankcards)
router.get('/bank-account', authenticateUser, async (req, res) => {
  try {
    const user = req.user;
    
    // Find member record using multiple strategies
    let member = await Member.findOne({ member_id: String(user._id) });
    
    if (!member) {
      member = await Member.findOne({ account_number: user.mobile_number });
    }
    
    if (!member) {
      member = await Member.findOne({ _id: parseInt(user._id) });
    }
    
    if (!member) {
      return res.json({
        success: true,
        bankAccount: null
      });
    }
    
    // Use member.member_id (not user._id) for consistency
    const memberIdToUse = member.member_id || String(member._id);
    
    // Find bank card for this member
    const bankCard = await MemberBankCard.findOne({ 
      member_id: memberIdToUse,
      member_account: member.account_number
    });
    
    if (!bankCard) {
      return res.json({
        success: true,
        bankAccount: null
      });
    }

    res.json({
      success: true,
      bankAccount: {
        id: bankCard.id,
        bankName: bankCard.bank_name || '',
        accountNumber: bankCard.bank_card_number || bankCard.usdt_address || '',
        card_type: bankCard.card_type || '',
        upi: bankCard.upi || '',
        ifsc: bankCard.ifsc || '',
        usdt_address: bankCard.usdt_address || '',
      }
    });
  } catch (error) {
    console.error('Error getting bank account:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get bank account'
    });
  }
});

// Create bank card
router.post('/bank-card', authenticateUser, async (req, res) => {
  try {
    const user = req.user;
    
    // Find member record using multiple strategies
    // Strategy 1: Find by member_id matching user._id (as set during registration)
    let member = await Member.findOne({ member_id: String(user._id) });
    
    // Strategy 2: If not found, try finding by account_number matching user's mobile_number
    if (!member) {
      member = await Member.findOne({ account_number: user.mobile_number });
    }
    
    // Strategy 3: If still not found, try finding by _id matching user._id
    if (!member) {
      member = await Member.findOne({ _id: parseInt(user._id) });
    }
    
    if (!member) {
      console.error('Member not found for user:', {
        user_id: user._id,
        user_id_string: String(user._id),
        mobile_number: user.mobile_number
      });
      return res.status(404).json({
        success: false,
        message: 'Member record not found. Please contact support.'
      });
    }

    console.log('Member found:', {
      member_id: member.member_id,
      account_number: member.account_number,
      name: member.name
    });

    const { card_type, bank_name, upi, ifsc, bank_card_number, usdt_address } = req.body;

    // Validation
    if (!bank_name || !bank_name.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Bank name is required'
      });
    }

    if (!bank_card_number && !usdt_address) {
      return res.status(400).json({
        success: false,
        message: 'Either bank card number or USDT address is required'
      });
    }

    // Use member.member_id (not user._id) for consistency
    const memberIdToUse = member.member_id || String(member._id);

    // Check if bank card already exists
    const existingCard = await MemberBankCard.findOne({
      member_id: memberIdToUse,
      member_account: member.account_number
    });

    if (existingCard) {
      return res.status(400).json({
        success: false,
        message: 'Bank card already exists. Please use edit to update.'
      });
    }

    // Create new bank card
    const bankCard = new MemberBankCard({
      member_id: memberIdToUse,
      member_account: member.account_number,
      card_type: card_type || '',
      bank_name: bank_name.trim(),
      upi: upi || '',
      ifsc: (ifsc || '').toUpperCase(),
      bank_card_number: bank_card_number || '',
      usdt_address: usdt_address || '',
    });

    await bankCard.save();

    console.log('Bank card created successfully:', {
      id: bankCard.id,
      member_id: bankCard.member_id,
      bank_name: bankCard.bank_name
    });

    res.json({
      success: true,
      message: 'Bank card added successfully',
      bankCard: {
        id: bankCard.id,
        bankName: bankCard.bank_name,
        accountNumber: bankCard.bank_card_number || bankCard.usdt_address,
      }
    });
  } catch (error) {
    console.error('Error creating bank card:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to create bank card. Please try again.'
    });
  }
});

// Update bank card
router.put('/bank-card/:id', authenticateUser, async (req, res) => {
  try {
    const user = req.user;
    const { id } = req.params;
    
    // Find member record using multiple strategies
    let member = await Member.findOne({ member_id: String(user._id) });
    
    if (!member) {
      member = await Member.findOne({ account_number: user.mobile_number });
    }
    
    if (!member) {
      member = await Member.findOne({ _id: parseInt(user._id) });
    }
    
    if (!member) {
      return res.status(404).json({
        success: false,
        message: 'Member record not found. Please contact support.'
      });
    }

    // Use member.member_id (not user._id) for consistency
    const memberIdToUse = member.member_id || String(member._id);

    // Find bank card
    const bankCard = await MemberBankCard.findOne({
      id: parseInt(id),
      member_id: memberIdToUse,
      member_account: member.account_number
    });

    if (!bankCard) {
      return res.status(404).json({
        success: false,
        message: 'Bank card not found'
      });
    }

    const { card_type, bank_name, upi, ifsc, bank_card_number, usdt_address } = req.body;

    // Validation
    if (!bank_name || !bank_name.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Bank name is required'
      });
    }

    if (!bank_card_number && !usdt_address) {
      return res.status(400).json({
        success: false,
        message: 'Either bank card number or USDT address is required'
      });
    }

    // Update bank card
    bankCard.card_type = card_type || '';
    bankCard.bank_name = bank_name.trim();
    bankCard.upi = upi || '';
    bankCard.ifsc = (ifsc || '').toUpperCase();
    bankCard.bank_card_number = bank_card_number || '';
    bankCard.usdt_address = usdt_address || '';
    bankCard.last_modified = new Date();

    await bankCard.save();

    res.json({
      success: true,
      message: 'Bank card updated successfully',
      bankCard: {
        id: bankCard.id,
        bankName: bankCard.bank_name,
        accountNumber: bankCard.bank_card_number || bankCard.usdt_address,
      }
    });
  } catch (error) {
    console.error('Error updating bank card:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to update bank card'
    });
  }
});

// Get current user's member data (including credit score)
router.get('/me/member', authenticateUser, async (req, res) => {
  try {
    const user = req.user;
    
    // Get mobile number directly (no country code normalization needed)
    const phoneNumber = user.mobile_number ? user.mobile_number.trim() : '';
    
    // Find member record using account_number (which matches mobile_number)
    let member = await Member.findOne({ account_number: phoneNumber });
    
    // Fallback: try finding by member_id
    if (!member) {
      member = await Member.findOne({ member_id: String(user._id) });
    }
    
    // Fallback: try finding by _id
    if (!member) {
      member = await Member.findOne({ _id: parseInt(user._id) });
    }
    
    if (!member) {
      return res.json({
        success: true,
        member: null
      });
    }
    
    // Get invitation code from UserInvitationCode table by user_id
    // Check both user._id and user.id formats to ensure we find the record
    let invitationCode = null;
    try {
      // Try finding by user._id (as string)
      let invitationCodeRecord = await UserInvitationCode.findOne({
        user_id: String(user._id)
      });
      
      // If not found, try user.id (as string)
      if (!invitationCodeRecord && user.id) {
        invitationCodeRecord = await UserInvitationCode.findOne({
          user_id: String(user.id)
        });
      }
      
      // If still not found, try numeric user._id
      if (!invitationCodeRecord) {
        invitationCodeRecord = await UserInvitationCode.findOne({
          user_id: user._id
        });
      }
      
      if (invitationCodeRecord) {
        invitationCode = invitationCodeRecord.invitation_code;
      }
    } catch (err) {
      console.error('Error fetching invitation code from UserInvitationCode table:', err);
      // Do not fallback to member's invitation_code - only use UserInvitationCode table
      invitationCode = null;
    }
    
    // Get membership level icon from MembershipLevel table
    let membershipLevelIcon = null;
    let membershipLevelName = member.membership_level || 'lv0';
    try {
      const membershipLevel = await MembershipLevel.findOne({
        name: membershipLevelName
      });
      if (membershipLevel && membershipLevel.icon) {
        membershipLevelIcon = membershipLevel.icon;
      }
      console.log('📊 Membership Level Lookup:', {
        memberLevel: membershipLevelName,
        found: !!membershipLevel,
        icon: membershipLevelIcon
      });
    } catch (err) {
      console.error('Error fetching membership level:', err);
      // Continue without icon - not critical
    }
    
    const responseData = {
      success: true,
      member: {
        id: member._id,
        member_id: member.member_id,
        account_number: member.account_number,
        name: member.name,
        creditscore: member.creditscore || 100,
        wallet_balance: member.wallet_balance || 0,
        membership_level: member.membership_level || 'lv0',
        membership_level_icon: membershipLevelIcon,
        online_status: member.online_status || 'Offline',
        invitation_code: invitationCode || null, // Only from UserInvitationCode table, not from member table
        country_code: user.country_code || null, // Include country code for currency mapping
        user_id: user.id ? String(user.id) : (user._id ? String(user._id) : null) // Include user ID for display when invitation code is not available
      }
    };
    
    console.log('📤 /users/me/member Response Data:', JSON.stringify(responseData, null, 2));
    
    res.json(responseData);
  } catch (error) {
    console.error('Error getting member data:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get member data'
    });
  }
});

// Get user profile data (for booking page and modal checks)
router.get('/profile', authenticateUser, async (req, res) => {
  try {
    const loggedInUser = req.user;
    const phoneNumber = loggedInUser?.mobile_number || '';

    if (!phoneNumber) {
      return res.status(400).json({
        success: false,
        message: 'Phone number not found'
      });
    }

    // Find member by account_number (phone number)
    const member = await Member.findOne({ account_number: phoneNumber });
    
    if (!member) {
      return res.status(404).json({
        success: false,
        message: 'Member not found'
      });
    }

    // Check if member is InActive - if so, should be logged out
    if (member.status === 'InActive') {
      return res.status(401).json({
        success: false,
        message: 'Account is inactive. Please contact support.',
        logout: true,
        forceLogout: true
      });
    }

    // Get membership level details
    const MembershipLevel = (await import('../models/MembershipLevel.js')).default;
    const membershipLevel = await MembershipLevel.findOne({
      name: member.membership_level || 'lv0'
    });

    // Return comprehensive member profile
    res.json({
      success: true,
      member: {
        id: member._id,
        member_id: member.member_id,
        account_number: member.account_number,
        name: member.name,
        usermode: member.usermode || 'Trial',
        status: member.status || 'Active',
        wallet_balance: member.wallet_balance || 0,
        trial_bonus: member.trial_bonus || 0,
        withdraw_frozen_balance: member.withdraw_frozen_balance || 0,
        explosive_order_freeze_balance: member.explosive_order_freeze_balance || 0,
        creditscore: member.creditscore || 100,
        membership_level: member.membership_level || 'lv0',
        max_orders: member.max_orders || (membershipLevel?.order_limit || 30),
        number_of_orders: member.number_of_orders || 0,
        reset_task_attempts: member.reset_task_attempts || -1,
        reset_task_count: member.reset_task_count || -1,
        country_code: loggedInUser.country_code || 'LK'
      }
    });
  } catch (error) {
    console.error('Error getting profile:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get profile data'
    });
  }
});

// Get account data for Account Modal
router.get('/account-data', authenticateUser, async (req, res) => {
  try {
    const loggedInUser = req.user;
    const phoneNumber = loggedInUser?.mobile_number || '';

    if (!phoneNumber) {
      return res.status(400).json({
        success: false,
        message: 'Phone number not found'
      });
    }

    // Find member by account_number (phone number)
    const member = await Member.findOne({ account_number: phoneNumber });
    
    if (!member) {
      return res.status(404).json({
        success: false,
        message: 'Member not found'
      });
    }

    // Get today's start and end dates
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    // Check if there's a current booking with is_it_a_hit=yes
    const hitBooking = await CommodityOrder.findOne({
      member_account: phoneNumber,
      state: 'Pending',
      is_it_a_hit: 'yes'
    }).sort({ created_at: 1 }).lean();
    
    // Get all of today's bookings
    const todayBookings = await CommodityOrder.find({
      member_account: phoneNumber,
      purchase_time: {
        $gte: startOfToday,
        $lte: endOfToday
      }
    }).sort({ purchase_time: 1 }).lean();

    // Calculate current set's Settled bookings count using membership level order_limit
    const membershipLevel = await MembershipLevel.findOne({ name: member.membership_level || 'lv0' }).lean();
    const orderLimit = membershipLevel?.order_limit || member.max_orders || 30;
    const currentSetSettledCount = todayBookings.filter(b => b.state === 'Settled').length;

    // Divide bookings into sets
    const bookingSets = [];
    for (let i = 0; i < todayBookings.length; i += orderLimit) {
      bookingSets.push(todayBookings.slice(i, i + orderLimit));
    }

    // Calculate commission based on pending bookings status
    let totalCommission = 0;
    const hasPendingBookings = todayBookings.some(b => b.state === 'Pending');
    
    if (hasPendingBookings) {
      // Find the set that contains pending bookings
      const setWithPending = bookingSets.find(set => 
        set.some(b => b.state === 'Pending')
      );
      
      if (setWithPending) {
        // Calculate commission from settled bookings in this set
        totalCommission = setWithPending
          .filter(b => b.state === 'Settled')
          .reduce((sum, booking) => sum + (booking.award || 0), 0);
      }
    } else {
      // No pending bookings - get commission from last completed set
      if (bookingSets.length > 0) {
        const lastSet = bookingSets[bookingSets.length - 1];
        totalCommission = lastSet
          .filter(b => b.state === 'Settled')
          .reduce((sum, booking) => sum + (booking.award || 0), 0);
      }
    }

    // Get next pending booking commission
    const nextPendingBooking = todayBookings.find(b => b.state === 'Pending');
    const nextPendingCommission = nextPendingBooking ? (nextPendingBooking.award || 0) : 0;

    // If there's a hit booking (is_it_a_hit=yes), use explosive_order_freeze_balance for onHold
    // and wallet_balance for balance
    let displayBalance = member.wallet_balance || 0;
    let displayOnHold = nextPendingCommission;
    
    if (hitBooking) {
      console.log('🎯 Hit booking found, using explosive_order_freeze_balance for onHold');
      displayOnHold = member.explosive_order_freeze_balance || 0;
      displayBalance = member.wallet_balance || 0; // Already set, but explicit
    }

    const responseData = {
      success: true,
      data: {
        trialBonus: member.trialbonusamount || 0, // Get actual trial bonus from database
        balance: displayBalance,
        orderRecord: currentSetSettledCount,
        commissions: totalCommission,
        onHold: displayOnHold,
        hasHitBooking: !!hitBooking // Flag to indicate if there's a hit booking
      }
    };

    res.json(responseData);
  } catch (error) {
    console.error('Error getting account data:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get account data'
    });
  }
});

// Get random product with category name for Digital Package modal
router.get('/random-product', authenticateUser, async (req, res) => {
  try {
    const Product = (await import('../models/Product.js')).default;
    const ProductType = (await import('../models/ProductType.js')).default;

    // Get all active products
    const products = await Product.find({ status: 'on' }).lean();
    
    if (!products || products.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'No products found'
      });
    }

    // Shuffle products array
    const shuffled = products.sort(() => 0.5 - Math.random());
    const randomProduct = shuffled[0];

    // Get category name if category exists
    let categoryName = 'Digital Package';
    if (randomProduct.category) {
      const productType = await ProductType.findById(randomProduct.category).lean();
      if (productType) {
        categoryName = productType.name;
      }
    }

    // Generate order number (random for display)
    const orderNumber = `011488920251213${Math.floor(Math.random() * 1000000)}`;
    
    // Calculate commission (5% of price as example)
    const commission = (randomProduct.price * 0.05).toFixed(2);

    // Format response
    const response = {
      success: true,
      product: {
        id: randomProduct.id || randomProduct._id,
        name: randomProduct.name || '',
        price: randomProduct.price || 0,
        picture_url: randomProduct.picture_url || '',
        sales_volume: randomProduct.sales_volume || 0,
        category_id: randomProduct.category || null,
        category_name: categoryName,
      },
      order: {
        order_number: orderNumber,
        quantity: 1,
        total_price: randomProduct.price || 0,
        commission: parseFloat(commission),
      }
    };

    res.json(response);
  } catch (error) {
    console.error('Error fetching random product:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to fetch random product'
    });
  }
});

// Submit withdrawal request endpoint
router.post('/withdraw', authenticateUser, async (req, res) => {
  try {
    const user = req.user;
    const { withdrawalAmount, paymentMethod, withdrawalPassword } = req.body;

    // Validation - convert to string first to handle both string and number inputs
    const withdrawalAmountStr = String(withdrawalAmount || '').trim();
    if (!withdrawalAmountStr || withdrawalAmountStr === '') {
      return res.status(400).json({
        success: false,
        message: 'Withdrawal amount is required'
      });
    }

    const amount = parseFloat(withdrawalAmountStr);
    if (isNaN(amount) || amount <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Invalid withdrawal amount'
      });
    }

    if (!withdrawalPassword || withdrawalPassword.trim() === '') {
      return res.status(400).json({
        success: false,
        message: 'Withdrawal password is required'
      });
    }

    // Verify withdrawal password
    const freshUser = await User.findById(user._id);
    if (!freshUser) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    if (!freshUser.withdrawal_password_hash && !freshUser.withdrawal_password_encrypted) {
      return res.status(404).json({
        success: false,
        message: 'Withdrawal password is not set'
      });
    }

    const passwordMatch = freshUser.compareWithdrawalPassword(withdrawalPassword.trim());
    if (!passwordMatch) {
      return res.status(400).json({
        success: false,
        message: 'Invalid withdrawal password'
      });
    }

    // Find member record using multiple strategies (same as other endpoints)
    let member = await Member.findOne({ member_id: String(user._id) });
    
    if (!member) {
      member = await Member.findOne({ account_number: user.mobile_number });
    }
    
    if (!member) {
      member = await Member.findOne({ _id: parseInt(user._id) });
    }
    
    if (!member) {
      return res.status(404).json({
        success: false,
        message: 'Member record not found. Please contact support.'
      });
    }

    // Get user mode and check withdrawal eligibility
    const resolvedUserId = String(member.member_id || member._id);
    const userMode = member.usermode || 'Trial';
    const resetTaskAttempts = member.reset_task_attempts || 0;
    const resetTaskCount = member.reset_task_count || -1;
    
    // Get membership level
    const membershipLevel = await MembershipLevel.findOne({ name: member.membership_level || 'lv0' }).lean();
    const orderLimit = membershipLevel?.order_limit || 30;
    console.log('🔍 Booking generation - membership level and order limit:', {
      memberId: member.member_id || String(member._id),
      membershipLevel: member.membership_level || 'lv0',
      dbOrderLimit: membershipLevel?.order_limit,
      effectiveOrderLimit: orderLimit,
    });
    const requiredSets = userMode === 'Trial' ? 1 : 3;
    
    // BYPASS ALL VALIDATIONS: If reset_task_attempts = 10 OR reset_task_count = 10, skip ALL validations
    // Handle both number and string types for resetTaskAttempts (10 or "10")
    const resetTaskAttemptsNum = Number(resetTaskAttempts);
    const resetTaskCountNum = Number(resetTaskCount);
    const shouldBypassValidation = (resetTaskAttemptsNum === 10) || (resetTaskCountNum === 10);
    
    // Debug logging
    console.log('🔍 Withdrawal Validation Check:', {
      userId: resolvedUserId,
      user_id: user ? String(user._id) : 'N/A',
      resetTaskAttempts,
      resetTaskAttemptsNum,
      resetTaskCount,
      resetTaskCountNum,
      shouldBypassValidation,
      memberResetTaskAttempts: member.reset_task_attempts,
      memberResetTaskCount: member.reset_task_count
    });
    
    // If bypass is true, log it clearly and skip all validations
    if (shouldBypassValidation) {
      if (resetTaskCountNum === 10) {
        console.log('✅ BYPASS ACTIVATED: Skipping all withdrawal validations for user with reset_task_count = 10:', resolvedUserId);
      } else if (resetTaskAttemptsNum === 10) {
        console.log('✅ BYPASS ACTIVATED: Skipping all withdrawal validations for user with reset_task_attempts = 10:', resolvedUserId);
      }
      // Skip directly to withdrawal processing - no validations needed
    }
    
    // Only perform validations if bypass condition is NOT met
    if (!shouldBypassValidation) {
      // Get today's date range
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const tomorrow = new Date(today);
      tomorrow.setDate(tomorrow.getDate() + 1);
      
      // Get all bookings for today (both Settled and Pending), sorted by ordernumber
      const todayBookings = await CommodityOrder.find({
        user_id: resolvedUserId,
        created_at: { $gte: today, $lt: tomorrow }
      }).sort({ ordernumber: 1 }).lean(); // Sort by ordernumber ascending
      
      // Get pending and settled counts
      const pendingCount = todayBookings.filter(b => b.state === 'Pending').length;
      const settledCount = todayBookings.filter(b => b.state === 'Settled').length;
      const completedSets = Math.floor(settledCount / orderLimit);
      
      // Special validation for Active users with reset_task_attempts != 10
      // Check if all bookings in the current set are completed (no pending bookings in current set)
      if (userMode === 'Active' && resetTaskAttemptsNum !== 10) {
        // Determine which set the user is currently working on
        // The current set is the set that contains bookings beyond completed sets
        const totalBookings = todayBookings.length;
        const bookingsInCompletedSets = completedSets * orderLimit;
        const bookingsBeyondCompletedSets = totalBookings - bookingsInCompletedSets;
        
        // Only check current set if there are bookings beyond completed sets
        if (bookingsBeyondCompletedSets > 0) {
          // Current set starts after completed sets
          const currentSetStartIndex = bookingsInCompletedSets;
          const currentSetEndIndex = totalBookings;
          
          // Get bookings in the current set (the set being worked on)
          const currentSetBookings = todayBookings.slice(currentSetStartIndex, currentSetEndIndex);
          const pendingInCurrentSet = currentSetBookings.filter(b => b.state === 'Pending').length;
          const settledInCurrentSet = currentSetBookings.filter(b => b.state === 'Settled').length;
          const currentSetNumber = completedSets + 1; // 1-indexed set number
          
          console.log('🔍 Active User Withdrawal Check (reset_task_attempts != 10):', {
            userId: resolvedUserId,
            userMode: userMode,
            resetTaskAttempts: resetTaskAttemptsNum,
            totalBookings: totalBookings,
            completedSets: completedSets,
            bookingsInCompletedSets: bookingsInCompletedSets,
            bookingsBeyondCompletedSets: bookingsBeyondCompletedSets,
            currentSetNumber: currentSetNumber,
            currentSetStartIndex: currentSetStartIndex,
            currentSetEndIndex: currentSetEndIndex,
            currentSetBookingsCount: currentSetBookings.length,
            pendingInCurrentSet: pendingInCurrentSet,
            settledInCurrentSet: settledInCurrentSet
          });
          
          // If there are pending bookings in the current set, block withdrawal
          if (pendingInCurrentSet > 0) {
            const remainingInCurrentSet = orderLimit - settledInCurrentSet;
            return res.status(400).json({
              success: false,
              message: `Withdrawal not allowed. You have ${pendingInCurrentSet} pending booking${pendingInCurrentSet > 1 ? 's' : ''} in your current set (Set ${currentSetNumber}). Please wait for all bookings in the current set to be completed before withdrawing. ${remainingInCurrentSet > 0 ? `You need to complete ${remainingInCurrentSet} more booking${remainingInCurrentSet > 1 ? 's' : ''} in this set.` : ''}`,
              pendingInCurrentSet: pendingInCurrentSet,
              settledInCurrentSet: settledInCurrentSet,
              currentSetNumber: currentSetNumber,
              orderLimit: orderLimit,
              userMode: userMode,
              resetTaskAttempts: resetTaskAttemptsNum
            });
          }
          
          // If current set is not fully completed (not all bookings are settled), block withdrawal
          if (currentSetBookings.length > 0 && settledInCurrentSet < currentSetBookings.length) {
            const remainingInCurrentSet = currentSetBookings.length - settledInCurrentSet;
            return res.status(400).json({
              success: false,
              message: `Withdrawal not allowed. Your current set (Set ${currentSetNumber}) is not fully completed. You have ${remainingInCurrentSet} booking${remainingInCurrentSet > 1 ? 's' : ''} remaining in this set. Please complete all bookings in the current set before withdrawing.`,
              pendingInCurrentSet: pendingInCurrentSet,
              settledInCurrentSet: settledInCurrentSet,
              remainingInCurrentSet: remainingInCurrentSet,
              currentSetNumber: currentSetNumber,
              orderLimit: orderLimit,
              userMode: userMode,
              resetTaskAttempts: resetTaskAttemptsNum
            });
          }
        }
      }
      
      // Check if user can withdraw based on completed sets
      // User can withdraw after:
      // 1. Completing 1 set (last ordernumber booking record state = Settled, no pending bookings)
      // 2. Completing 2 sets (2 sets completed, no pending bookings on 2nd set)
      // 3. Completing 3 sets (3 sets completed, no pending bookings)
      
      let canWithdraw = false;
      
      if (pendingCount === 0 && settledCount >= orderLimit) {
        // No pending bookings - check if last booking (by ordernumber) is Settled
        const lastBooking = todayBookings.length > 0 ? todayBookings[todayBookings.length - 1] : null;
        if (lastBooking && lastBooking.state === 'Settled') {
          // At least 1 set is completed (last booking is Settled)
          canWithdraw = true;
        }
      } else if (pendingCount > 0 && completedSets >= 1) {
        // Has pending bookings - check if completed sets have no pending bookings
        // Get bookings in completed sets (first N sets where N = completedSets)
        const bookingsInCompletedSets = todayBookings.slice(0, completedSets * orderLimit);
        const hasPendingInCompletedSets = bookingsInCompletedSets.some(b => b.state === 'Pending');
        
        if (!hasPendingInCompletedSets) {
          // All bookings in completed sets are Settled - can withdraw
          canWithdraw = true;
        }
      }
      
      if (!canWithdraw) {
        const remainingInSet = pendingCount % orderLimit;
        
        let message = `Withdrawal not allowed. Active users must complete ${requiredSets} set${requiredSets > 1 ? 's' : ''} (${requiredSets * orderLimit} bookings) before withdrawal. You have completed ${completedSets} set${completedSets > 1 ? 's' : ''} (${settledCount} bookings) today.`;
        
        if (pendingCount > 0) {
          message = `Withdrawal not allowed. You have ${pendingCount} pending booking${pendingCount > 1 ? 's' : ''}. `;
          if (completedSets > 0 && remainingInSet > 0) {
            message += `You have completed ${completedSets} set${completedSets > 1 ? 's' : ''} and ${remainingInSet} booking${remainingInSet > 1 ? 's' : ''} remaining. `;
          }
          message += `Please complete all ${requiredSets} set${requiredSets > 1 ? 's' : ''} before withdrawing.`;
        }

        return res.status(400).json({
          success: false,
          message: message,
          pendingCount: pendingCount,
          orderLimit: orderLimit,
          requiredSets: requiredSets,
          userMode: userMode,
          completedSets: completedSets,
          settledCount: settledCount
        });
      }
    }
    
    // Only check other validations if bypass condition is NOT met
    if (!shouldBypassValidation) {
      // Check for frozen balance
      if (member.withdraw_frozen_balance > 0) {
        return res.status(400).json({
          success: false,
          message: `Withdrawal not allowed. Your account has a frozen balance of ${member.withdraw_frozen_balance}. Please contact support.`,
          frozenBalance: member.withdraw_frozen_balance
        });
      }
      
      // Check for pending withdrawal
      const pendingWithdrawal = await WithdrawalManagement.findOne({
        user_id: String(user._id),
        processing_status: { $in: ['Not processed', 'Processing'] }
      });
      
      if (pendingWithdrawal) {
        return res.status(400).json({
          success: false,
          message: 'You already have a pending withdrawal request. Please wait for it to be processed.',
          pendingWithdrawalId: pendingWithdrawal.id
      });
    }

    // Validate creditscore === 100
    if (member.creditscore !== 100) {
      return res.status(400).json({
        success: false,
        message: `Withdrawal not allowed. Credit score must be 100. Current credit score: ${member.creditscore || 0}`
      });
    }

    // Validate reset_task_attempts === 3
    if (member.reset_task_attempts !== 3) {
      return res.status(400).json({
        success: false,
        message: `Withdrawal not allowed. Default task count must be completed 3 times. Current reset task attempts: ${member.reset_task_attempts || 0}`
      });
      }
    }

    // Get bank card details
    const memberIdToUse = member.member_id || String(member._id);
    const bankCard = await MemberBankCard.findOne({ 
      member_id: memberIdToUse,
      member_account: member.account_number
    });

    if (!bankCard) {
      return res.status(400).json({
        success: false,
        message: 'Bank account details not found. Please add bank account first.'
      });
    }

    // Check wallet balance
    if (member.wallet_balance < amount) {
      return res.status(400).json({
        success: false,
        message: 'Insufficient wallet balance'
      });
    }

    // Generate order number (timestamp-based for uniqueness)
    const orderNumber = `WD${Date.now()}${Math.floor(Math.random() * 1000)}`;

    // Capture current wallet balance BEFORE withdrawal
    const walletBalanceBeforeWithdrawal = member.wallet_balance;

    // Create withdrawal record with wallet balance snapshot
    const withdrawalRecord = new WithdrawalManagement({
      user_id: String(user._id),
      member_account: member.account_number,
      order_number: orderNumber,
      withdrawal_amount: amount,
      wallet_balance: walletBalanceBeforeWithdrawal, // Snapshot of balance before withdrawal
      agent_name: member.agent_name || '',
      card_type: bankCard.card_type || paymentMethod || '',
      name: member.name || '',
      bank_number: bankCard.bank_card_number || bankCard.usdt_address || '',
      ifsc: bankCard.ifsc || '',
      wallet_number: bankCard.usdt_address || '',
      application_time: new Date(),
      processing_status: 'Not processed'
    });

    await withdrawalRecord.save();

    // Update member wallet: reduce withdrawal amount and add to frozen balance
    const resetTaskAttemptsBefore = member.reset_task_attempts;
    member.wallet_balance = member.wallet_balance - amount;
    member.withdraw_frozen_balance = (member.withdraw_frozen_balance || 0) + amount;
    
    // After withdrawal, update reset_task_attempts to -1
    member.reset_task_attempts = -1;
    
    await member.save();

    console.log('✅ Withdrawal request created successfully:', {
      id: withdrawalRecord.id,
      order_number: withdrawalRecord.order_number,
      member_account: withdrawalRecord.member_account,
      amount: withdrawalRecord.withdrawal_amount,
      wallet_balance_before: walletBalanceBeforeWithdrawal,
      wallet_balance_after: member.wallet_balance,
      frozen_balance: member.withdraw_frozen_balance,
      reset_task_attempts_before: resetTaskAttemptsBefore,
      reset_task_attempts_after: member.reset_task_attempts
    });

    res.json({
      success: true,
      message: 'Withdrawal request submitted successfully',
      data: {
        id: withdrawalRecord.id,
        orderNumber: withdrawalRecord.order_number,
        withdrawalAmount: withdrawalRecord.withdrawal_amount,
        processingStatus: withdrawalRecord.processing_status
      }
    });
  } catch (error) {
    console.error('❌ Error submitting withdrawal request:', error);
    console.error('❌ Error stack:', error.stack);
    console.error('❌ Error details:', {
      message: error.message,
      name: error.name,
      code: error.code
    });
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to submit withdrawal request. Please try again.',
      error: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  }
});

// Submit recharge request endpoint
router.post('/recharge', authenticateUser, async (req, res) => {
  try {
    const user = req.user;
    const { rechargeAmount, paymentMethod } = req.body;

    // Validation - convert to string first to handle both string and number inputs
    const rechargeAmountStr = String(rechargeAmount || '').trim();
    if (!rechargeAmountStr || rechargeAmountStr === '') {
      return res.status(400).json({
        success: false,
        message: 'Recharge amount is required'
      });
    }

    const amount = parseFloat(rechargeAmountStr);
    if (isNaN(amount) || amount <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Invalid recharge amount'
      });
    }

    // Find member record using multiple strategies (same as withdrawal endpoint)
    let member = await Member.findOne({ member_id: String(user._id) });
    
    if (!member) {
      member = await Member.findOne({ account_number: user.mobile_number });
    }
    
    if (!member) {
      member = await Member.findOne({ _id: parseInt(user._id) });
    }
    
    if (!member) {
      return res.status(404).json({
        success: false,
        message: 'Member record not found. Please contact support.'
      });
    }

    // Check if this is the first charge
    const existingRechargeCount = await RechargeManagement.countDocuments({
      user_id: String(user._id),
      state: 'success'
    });
    const isFirstCharge = existingRechargeCount === 0;

    // Generate order number (timestamp-based for uniqueness)
    const orderNumber = `RC${Date.now()}${Math.floor(Math.random() * 1000)}`;

    // Create recharge record
    const rechargeRecord = new RechargeManagement({
      user_id: String(user._id),
      member_account: member.account_number,
      superior: member.recommender || '',
      agent_name: member.agent_name || '',
      recharge_amount: amount,
      order_number: orderNumber,
      recharge_type: 'Bonus gift', // Default recharge type
      state: 'pending', // Initial state is pending
      is_first_charge: isFirstCharge,
      creation_time: new Date(),
      processing_time: new Date()
    });

    await rechargeRecord.save();

    console.log('✅ Recharge request created successfully:', {
      id: rechargeRecord.id,
      order_number: rechargeRecord.order_number,
      member_account: rechargeRecord.member_account,
      amount: rechargeRecord.recharge_amount,
      is_first_charge: rechargeRecord.is_first_charge,
      state: rechargeRecord.state
    });

    res.json({
      success: true,
      message: 'Recharge request submitted successfully',
      data: {
        id: rechargeRecord.id,
        orderNumber: rechargeRecord.order_number,
        rechargeAmount: rechargeRecord.recharge_amount,
        state: rechargeRecord.state,
        isFirstCharge: rechargeRecord.is_first_charge
      }
    });
  } catch (error) {
    console.error('❌ Error submitting recharge request:', error);
    console.error('❌ Error stack:', error.stack);
    console.error('❌ Error details:', {
      message: error.message,
      name: error.name,
      code: error.code
    });
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to submit recharge request. Please try again.',
      error: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  }
});

// Get user by mobile number (for getting user_id from mobile_number)
// This endpoint allows users to get their own user_id by mobile number
router.get('/get-user-by-mobile/:mobileNumber', authenticateUser, async (req, res) => {
  try {
    const { mobileNumber } = req.params;
    
    if (!mobileNumber || mobileNumber.trim() === '') {
      return res.status(400).json({
        success: false,
        message: 'Mobile number is required'
      });
    }

    // Normalize phone number (remove country code if included)
    let normalizedPhoneNumber = mobileNumber.trim();
    if (normalizedPhoneNumber.startsWith('+')) {
      const match = normalizedPhoneNumber.match(/^\+?\d{1,4}(.+)$/);
      if (match) {
        normalizedPhoneNumber = match[1];
      }
    }

    // Find user by mobile number
    const user = await User.findOne({ mobile_number: normalizedPhoneNumber });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    // Verify that the mobile number matches the authenticated user (security check)
    const authenticatedUser = req.user;
    if (authenticatedUser) {
      // Normalize authenticated user's mobile number for comparison
      let authUserMobile = String(authenticatedUser.mobile_number || '').trim();
      if (authUserMobile.startsWith('+')) {
        const match = authUserMobile.match(/^\+?\d{1,4}(.+)$/);
        if (match) {
          authUserMobile = match[1];
        }
      }
      
      if (authUserMobile !== normalizedPhoneNumber) {
        return res.status(403).json({
          success: false,
          message: 'You can only access your own user information'
        });
      }
    }

    // Also resolve the corresponding member record so we can use the same user_id
    // that is stored in the CommodityOrder collection (member.member_id like "0001")
    let member = await Member.findOne({ member_id: String(user._id) });
    if (!member) {
      member = await Member.findOne({ account_number: user.mobile_number });
    }
    if (!member && !Number.isNaN(Number(user._id))) {
      member = await Member.findOne({ _id: Number(user._id) });
    }

    // Prefer member.member_id (e.g. "0001") as the user_id used in commodityorders
    const resolvedUserId = member
      ? String(member.member_id || member._id)
      : String(user.id || user._id);

    res.json({
      success: true,
      data: {
        user_id: resolvedUserId,
        id: String(user._id),
        userId: user.id,
        mobile_number: user.mobile_number,
        name: user.name,
        member_id: member ? String(member.member_id || member._id) : null,
        member_account: member ? member.account_number : null
      }
    });
  } catch (error) {
    console.error('Error getting user by mobile number:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get user. Please try again.'
    });
  }
});

// GET /api/users/booking/pending - Get pending bookings for logged user
router.get('/booking/pending', authenticateUser, async (req, res) => {
  try {
    // Get logged-in user's phone number from session
    const loggedInUser = req.user;
    if (!loggedInUser) {
      return res.status(401).json({ success: false, message: 'User not authenticated' });
    }

    const phoneNumber = loggedInUser.mobile_number || '';
    if (!phoneNumber) {
      return res.status(400).json({ success: false, message: 'Phone number not found in user profile' });
    }

    // Find member by account_number (phone number) to get member_id for user_id
    const member = await Member.findOne({ account_number: phoneNumber });
    const resolvedUserId = member ? String(member.member_id || member._id) : String(loggedInUser.id || loggedInUser._id);

    // Get pending orders (sort by ordernumber in DB when possible)
    const pendingOrders = await CommodityOrder.find({
      user_id: resolvedUserId,
      state: 'Pending'
    })
      .sort({ ordernumber: 1 })
      .lean();

    // Sort in memory by date then last 4 digits (in case ordernumber format varies)
    const sortedOrders = pendingOrders.sort((a, b) => {
      if (!a.ordernumber || !b.ordernumber) {
        const aDate = a.created_at ? new Date(a.created_at).getTime() : 0;
        const bDate = b.created_at ? new Date(b.created_at).getTime() : 0;
        return aDate - bDate;
      }
      const aDate = a.ordernumber.substring(0, 8);
      const bDate = b.ordernumber.substring(0, 8);
      const aSeq = parseInt(a.ordernumber.substring(a.ordernumber.length - 4)) || 0;
      const bSeq = parseInt(b.ordernumber.substring(b.ordernumber.length - 4)) || 0;
      if (aDate !== bDate) return aDate.localeCompare(bDate);
      return aSeq - bSeq;
    });

    // Batch fetch products (one query instead of N)
    const productIds = [...new Set(sortedOrders.map(o => o.productid).filter(Boolean))];
    const productsList = productIds.length > 0
      ? await Product.find({ $or: [{ id: { $in: productIds } }, { _id: { $in: productIds } }] }).lean()
      : [];
    const productMap = new Map();
    productsList.forEach(p => {
      const key = p.id ?? p._id;
      if (key != null) productMap.set(key, p);
    });

    const ordersWithProducts = sortedOrders.map(order => ({
      ...order,
      product: order.productid ? productMap.get(order.productid) ?? null : null
    }));

    res.json({
      success: true,
      data: ordersWithProducts,
      total: ordersWithProducts.length
    });
  } catch (error) {
    console.error('Error fetching pending bookings:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch pending bookings',
      error: error.message
    });
  }
});

// GET /api/users/booking/next - Get next booking to show in modal
router.get('/booking/next', authenticateUser, async (req, res) => {
  try {
    const userId = req.user?.id || req.user?._id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'User not authenticated' });
    }

    // Get member to find user_id used in commodityorders
    const member = await Member.findOne({ _id: Number(userId) });
    const resolvedUserId = member ? String(member.member_id || member._id) : String(userId);

    // Fetch only the first pending order by ordernumber (one doc, no full list)
    const nextOrder = await CommodityOrder.findOne({
      user_id: resolvedUserId,
      state: 'Pending'
    })
      .sort({ ordernumber: 1 })
      .lean();

    if (!nextOrder) {
      return res.json({
        success: true,
        data: null,
        message: 'No pending bookings'
      });
    }

    const product = nextOrder.productid
      ? await Product.findOne({ $or: [{ id: nextOrder.productid }, { _id: nextOrder.productid }] }).lean()
      : null;

    res.json({
      success: true,
      data: {
        ...nextOrder,
        product: product
      }
    });
  } catch (error) {
    console.error('Error fetching next booking:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch next booking',
      error: error.message
    });
  }
});

// GET /api/users/booking/info - Get pending bookings info (sets count, remaining)
router.get('/booking/info', authenticateUser, async (req, res) => {
  try {
    const loggedInUser = req.user;
    if (!loggedInUser) {
      return res.status(401).json({ success: false, message: 'User not authenticated' });
    }

    const phoneNumber = loggedInUser.mobile_number || '';
    if (!phoneNumber) {
      return res.status(400).json({ success: false, message: 'Phone number not found in user profile' });
    }

    const member = await Member.findOne({ account_number: phoneNumber });
    if (!member) {
      return res.status(404).json({ success: false, message: 'Member not found for this phone number' });
    }

    const resolvedUserId = String(member.member_id || member._id);
    const levelName = member.membership_level || 'lv0';

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const todayDateStr = `${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}${String(today.getDate()).padStart(2, '0')}`;

    // Parallel: membership level + pending orders + today counts (4 queries at once)
    const [membershipLevel, pendingOrders, todaySettledCount, todayTotalCount, todayPendingCount] = await Promise.all([
      MembershipLevel.findOne({ name: levelName }).lean(),
      CommodityOrder.find({ user_id: resolvedUserId, state: 'Pending' }).lean(),
      CommodityOrder.countDocuments({
        user_id: resolvedUserId,
        state: 'Settled',
        created_at: { $gte: today, $lt: tomorrow }
      }),
      CommodityOrder.countDocuments({
        user_id: resolvedUserId,
        created_at: { $gte: today, $lt: tomorrow }
      }),
      CommodityOrder.countDocuments({
        user_id: resolvedUserId,
        state: 'Pending',
        created_at: { $gte: today, $lt: tomorrow }
      })
    ]);

    const orderLimit = membershipLevel?.order_limit || 30;
    const requiredPerDay = orderLimit * 3;

    // Group pending by date (from ordernumber)
    const pendingByDate = {};
    pendingOrders.forEach(order => {
      if (order.ordernumber && order.ordernumber.length >= 8) {
        const dateStr = order.ordernumber.substring(0, 8);
        if (!pendingByDate[dateStr]) pendingByDate[dateStr] = [];
        pendingByDate[dateStr].push(order);
      }
    });

    const setsInfo = Object.keys(pendingByDate).map(dateStr => {
      const count = pendingByDate[dateStr].length;
      const completeSets = Math.floor(count / orderLimit);
      const remainingInSet = count % orderLimit;
      return {
        date: dateStr,
        totalPending: count,
        completeSets: completeSets,
        remainingInSet: remainingInSet,
        setsInProgress: completeSets + (remainingInSet > 0 ? 1 : 0)
      };
    });

    // Check if any pending order has a date before today in ordernumber (reuse pendingOrders)
    const hasPreviousDatePending = pendingOrders.some(order => {
      if (order.ordernumber && order.ordernumber.length >= 8) {
        const orderDateStr = order.ordernumber.substring(0, 8);
        return orderDateStr < todayDateStr;
      }
      return false;
    });
    
    const canStartToday = !hasPreviousDatePending && pendingOrders.length === 0;
    
    // Check if trial round is completed (reset_task_attempts = 10)
    const resetTaskAttempts = member.reset_task_attempts ?? -1;
    const trialCompleted = resetTaskAttempts === 10;
    
    // If trial is completed, don't try to generate bookings
    const needsToGenerate = !trialCompleted && todayTotalCount < requiredPerDay && canStartToday && pendingOrders.length === 0;

    res.json({
        success: true,
      data: {
        orderLimit: orderLimit,
        requiredPerDay: requiredPerDay,
        pendingCount: pendingOrders.length,
        pendingByDate: setsInfo,
        todaySettledCount: todaySettledCount,
        todayPendingCount: todayPendingCount,
        todayTotalCount: todayTotalCount,
        hasPreviousDatePending: hasPreviousDatePending,
        canStartToday: canStartToday,
        needsToGenerate: needsToGenerate,
        remainingToGenerate: needsToGenerate ? (requiredPerDay - todayTotalCount) : 0,
        completedSetsToday: Math.floor(todaySettledCount / orderLimit),
        totalSetsRequired: 3,
        trial_completed: trialCompleted,
        reset_task_attempts: resetTaskAttempts
      }
    });
  } catch (error) {
    console.error('Error getting booking info:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get booking info',
      error: error.message
    });
  }
});

// POST /api/users/booking/generate - Generate bookings for 3 sets if needed
router.post('/booking/generate', authenticateUser, async (req, res) => {
  try {
    const loggedInUser = req.user;
    if (!loggedInUser) {
      return res.status(401).json({ success: false, message: 'User not authenticated' });
    }

    const phoneNumber = loggedInUser.mobile_number || '';
    if (!phoneNumber) {
      return res.status(400).json({ success: false, message: 'Phone number not found in user profile' });
    }

    const member = await Member.findOne({ account_number: phoneNumber });
    if (!member) {
      return res.status(404).json({ success: false, message: 'Member not found for this phone number' });
    }
    const resolvedUserId = String(member.member_id || member._id);
    const levelName = member.membership_level || 'lv0';

    // Parallel: membership level + last completed order (both only need resolvedUserId / levelName)
    const [membershipLevel, lastCompletedOrder] = await Promise.all([
      MembershipLevel.findOne({ name: levelName }).lean(),
      CommodityOrder.findOne({ user_id: resolvedUserId, state: 'Settled' }).sort({ created_at: -1 }).lean()
    ]);
    const orderLimit = membershipLevel?.order_limit || 30;
    const commissionRate = membershipLevel?.commission_rate || 0;
    
    // Check if member is Active - Member model uses 'state' field, not 'status'
    // 'normal' state means Active, 'disable' means InActive
    const memberStatus = member.state === 'normal' ? 'Active' : 'InActive';
    if (memberStatus !== 'Active') {
      return res.json({
        success: false,
        message: 'Your account is not active. Please contact support.',
        status: memberStatus,
        state: member.state
      });
    }

    // Get user mode first
    const userMode = member.usermode || 'Trial';
    
    // **CRITICAL CHECK**: Validate reset_task_attempts FIRST
    const resetTaskAttempts = member.reset_task_attempts ?? -1;
    
    // Special case: reset_task_attempts = 10 means trial round is completed
    // Show friendly message instead of blocking
    if (resetTaskAttempts === 10) {
      return res.json({
        success: false,
        message: '✅ Trial bookings already completed! You have successfully completed all 30 trial bookings. Please contact support to activate your account for Active user mode.',
        reset_task_attempts: resetTaskAttempts,
        reason: 'Trial round completed',
        trial_completed: true
      });
    }
    
    // STRICT VALIDATION: Only allow reset_task_attempts = 0, 1, or 2 for booking generation
    // If reset_task_attempts is -1 or any other value (except 10), block generation
    if (resetTaskAttempts !== 0 && resetTaskAttempts !== 1 && resetTaskAttempts !== 2) {
      return res.json({
        success: false,
        message: 'Bookings cannot be generated at this time. Please contact support to reset task attempts.',
        reset_task_attempts: resetTaskAttempts,
        reason: 'Invalid reset_task_attempts value. Only 0, 1, or 2 are allowed for booking generation.'
      });
    }
    
    let requiredResetTaskAttempts = 0; // Default: can generate first set (reset_task_attempts = 0)
    
    if (lastCompletedOrder && lastCompletedOrder.ordernumber && lastCompletedOrder.ordernumber.length >= 12) {
      const last4Digits = parseInt(lastCompletedOrder.ordernumber.substring(lastCompletedOrder.ordernumber.length - 4)) || 0;

      // Check which set was completed based on last 4 digits and dynamic orderLimit
      // Boundaries (with daily sequence starting at 1001): 
      // 1st set: 1000 + orderLimit, 2nd set: 1000 + 2*orderLimit, 3rd set: 1000 + 3*orderLimit
      const firstBoundary = 1000 + orderLimit;
      const secondBoundary = 1000 + 2 * orderLimit;
      const thirdBoundary = 1000 + 3 * orderLimit;

      if (last4Digits === firstBoundary) {
        requiredResetTaskAttempts = 1;
      } else if (last4Digits === secondBoundary) {
        requiredResetTaskAttempts = 2;
      } else if (last4Digits === thirdBoundary) {
        requiredResetTaskAttempts = 3;
      }
      // If last booking is not at set boundary, can continue with current reset_task_attempts
    }
    
    // For Trial users: after completing 1 set, reset_task_attempts = 10 (trial completed)
    // This is already handled above, but keep for clarity
    if (userMode === 'Trial' && resetTaskAttempts === 10) {
      return res.json({
        success: false,
        message: '✅ Trial bookings already completed! You have successfully completed all 30 trial bookings. Please contact support to activate your account for Active user mode.',
        reset_task_attempts: resetTaskAttempts,
        reason: 'Trial round completed',
        trial_completed: true
      });
    }
    
    // **CHECK SETTLED BOOKINGS COUNT BEFORE GENERATING NEXT SET**
    // For reset_task_attempts = 1: Need 30 (orderLimit) settled bookings before generating 2nd set
    // For reset_task_attempts = 2: Need 60 (orderLimit * 2) settled bookings before generating 3rd set
    if (userMode === 'Active' && resetTaskAttempts > 0) {
      const totalSettledCount = await CommodityOrder.countDocuments({
        user_id: resolvedUserId,
        state: 'Settled'
      });
      
      const requiredSettledCount = resetTaskAttempts * orderLimit;
      
      if (totalSettledCount < requiredSettledCount) {
        return res.json({
          success: false,
          message: `Cannot generate bookings for ${resetTaskAttempts === 1 ? '2nd' : '3rd'} set. You need to complete ${requiredSettledCount} bookings (${resetTaskAttempts} set${resetTaskAttempts > 1 ? 's' : ''}) first. Currently completed: ${totalSettledCount} bookings.`,
          reset_task_attempts: resetTaskAttempts,
          totalSettledCount,
          requiredSettledCount,
          reason: `Insufficient settled bookings for set ${resetTaskAttempts + 1}`
        });
      }
    }
    
    // For Active users: check if reset_task_attempts matches required value for next set
    if (userMode === 'Active' && requiredResetTaskAttempts > 0) {
      if (resetTaskAttempts !== requiredResetTaskAttempts) {
        return res.json({
          success: false,
          message: `Cannot generate bookings for next set. Please contact support to reset task attempts. Required: ${requiredResetTaskAttempts}, Current: ${resetTaskAttempts}`,
          reset_task_attempts: resetTaskAttempts,
          required_reset_task_attempts: requiredResetTaskAttempts,
          last_completed_booking: lastCompletedOrder?.ordernumber,
          reason: 'Set completion requires admin task reset'
        });
      }
    }

    // Check user mode to determine required sets
    const requiredSets = userMode === 'Trial' ? 1 : 3;
    const requiredPerDay = orderLimit * requiredSets;

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const todayDateStr = `${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}${String(today.getDate()).padStart(2, '0')}`;

    // Get all pending orders and check their ordernumber dates
    const allPendingOrders = await CommodityOrder.find({
      user_id: resolvedUserId,
      state: 'Pending'
    }).lean();
    
    const pendingCount = allPendingOrders.length;

    // If there are pending orders, check if they're from previous dates
    if (pendingCount > 0) {
      // Group by date from ordernumber
      const pendingByDate = {};
      allPendingOrders.forEach(order => {
        if (order.ordernumber && order.ordernumber.length >= 8) {
          const orderDateStr = order.ordernumber.substring(0, 8);
          if (!pendingByDate[orderDateStr]) {
            pendingByDate[orderDateStr] = [];
          }
          pendingByDate[orderDateStr].push(order);
        }
      });
      
      // Check if any pending order has a date before today
      const previousDatePending = Object.keys(pendingByDate).filter(dateStr => dateStr < todayDateStr);
      
      if (previousDatePending.length > 0) {
        // **CHECK IF ALL SETS FROM PAST DAYS ARE COMPLETED**
        // For each past day with pending bookings, check if all sets are completed
        // Only allow generation for current day if all sets from past days are completed
        const requiredSetsForDay = userMode === 'Trial' ? 1 : 3;
        const requiredBookingsForDay = orderLimit * requiredSetsForDay;
        
        for (const pastDateStr of previousDatePending.sort()) {
          const year = parseInt(pastDateStr.substring(0, 4));
          const month = parseInt(pastDateStr.substring(4, 6)) - 1;
          const day = parseInt(pastDateStr.substring(6, 8));
          const pastDate = new Date(year, month, day);
          pastDate.setHours(0, 0, 0, 0);
          const pastDateEnd = new Date(pastDate);
          pastDateEnd.setDate(pastDateEnd.getDate() + 1);
          
          // Count settled bookings for this past date
          const pastDateSettledCount = await CommodityOrder.countDocuments({
            user_id: resolvedUserId,
            state: 'Settled',
            created_at: { $gte: pastDate, $lt: pastDateEnd }
          });
          
          const formattedDate = `${pastDateStr.substring(0, 4)}-${pastDateStr.substring(4, 6)}-${pastDateStr.substring(6, 8)}`;
          const pendingCountForDate = pendingByDate[pastDateStr].length;
          
          console.log(`🔍 Checking past date ${formattedDate} completion:`, {
            pastDateSettledCount,
            pendingCountForDate,
            requiredBookingsForDay,
            requiredSetsForDay,
            allSetsCompleted: pastDateSettledCount >= requiredBookingsForDay
          });
          
          // If not all sets are completed for this past day, block generation
          if (pastDateSettledCount < requiredBookingsForDay) {
        return res.json({
          success: false,
              message: `You have ${pendingCountForDate} pending booking${pendingCountForDate > 1 ? 's' : ''} from ${formattedDate}. Please complete all ${requiredSetsForDay} set${requiredSetsForDay > 1 ? 's' : ''} (${requiredBookingsForDay} bookings) from that day before starting today's bookings. Currently completed: ${pastDateSettledCount}/${requiredBookingsForDay} bookings.`,
              previousDatePendingCount: pendingCountForDate,
              oldestPendingDate: formattedDate,
              pastDateSettledCount,
              requiredBookingsForDay,
              requiredSetsForDay,
              reason: 'Past day sets not fully completed'
            });
          }
        }
        
        // If we reach here, all past days have all sets completed
        // Allow generation for current day (pending bookings from past days are likely edge cases or from today)
        console.log(`✅ All sets from past days are completed. Allowing generation for current day.`);
      }
      
      // If pending orders exist but all are from today, don't generate
      return res.json({
        success: true,
        message: 'Pending bookings already exist. Please complete them first.',
        count: pendingCount
      });
    }

    // Check today's orders count
    const todayOrders = await CommodityOrder.countDocuments({
      user_id: resolvedUserId,
      created_at: { $gte: today, $lt: tomorrow }
    });

    // If already have required count, don't generate
    if (todayOrders >= requiredPerDay) {
      return res.json({
        success: true,
        message: `All ${requiredSets} set${requiredSets > 1 ? 's' : ''} (${requiredPerDay} bookings) already completed for today`,
        count: todayOrders,
        required: requiredPerDay,
        userMode: userMode
      });
    }

    // For Trial users, if they have any completed bookings today, they can't generate more
    if (userMode === 'Trial' && todayOrders > 0) {
      return res.json({
        success: false,
        message: 'Trial users can only complete 1 set per day. You have already completed your trial bookings for today.',
        userMode: 'Trial',
        todayOrders: todayOrders
      });
    }

    // Parallel: system settings for trial bonus and wallet balance
    const [defaultTrialBonusSetting, defaultWalletBalanceSetting] = await Promise.all([
      SystemSettings.findOne({ setting_key: 'default_trial_bonus' }).lean(),
      SystemSettings.findOne({ setting_key: 'default_wallet_balance' }).lean()
    ]);
    const defaultTrialBonus = defaultTrialBonusSetting ? parseFloat(defaultTrialBonusSetting.setting_value) : 100;
    const defaultWalletBalance = defaultWalletBalanceSetting ? parseFloat(defaultWalletBalanceSetting.setting_value) : defaultTrialBonus;

    // Check balance/bonus before generating
    // For Trial users: check trialbonusamount (not wallet_balance)
    // For Active users: check wallet_balance
    if (userMode === 'Trial') {
      // Trial users: check if they have trial bonus amount available
      const trialBonusAmount = member.trialbonusamount || 0;
      if (trialBonusAmount < defaultTrialBonus) {
      return res.json({
        success: false,
          message: `Insufficient trial bonus. Minimum trial bonus of ${defaultTrialBonus} required to generate bookings.`,
          currentTrialBonus: trialBonusAmount,
          requiredTrialBonus: defaultTrialBonus,
          userMode: 'Trial'
        });
      }
    } else {
      // Active users: check wallet balance - must have >= defaultWalletBalance
      const walletBalance = member.wallet_balance || 0;
      if (walletBalance < defaultWalletBalance) {
        return res.json({
          success: false,
          message: `Insufficient wallet balance. Minimum balance of ${defaultWalletBalance} required to generate bookings. Current balance: ${walletBalance}`,
          currentBalance: walletBalance,
          requiredBalance: defaultWalletBalance,
          userMode: 'Active'
        });
      }
    }

    // Calculate how many to generate
    // IMPORTANT: Always generate AT MOST one full set (orderLimit) per request.
    // This ensures each booking generation call only creates a single set,
    // even if there is remaining daily capacity for multiple sets.
    const remainingTodayCapacity = requiredPerDay - todayOrders;
    const ordersToGenerate = Math.min(orderLimit, remainingTodayCapacity);

    // Reuse lastCompletedOrder (already fetched in parallel with membership level) for target date
    let targetDate = today;
    let targetUserId = resolvedUserId;
    if (lastCompletedOrder && lastCompletedOrder.ordernumber && lastCompletedOrder.ordernumber.length >= 12) {
      const lastOrderDateStr = lastCompletedOrder.ordernumber.substring(0, 8);
      targetDate = new Date(
        parseInt(lastOrderDateStr.substring(0, 4)),
        parseInt(lastOrderDateStr.substring(4, 6)) - 1,
        parseInt(lastOrderDateStr.substring(6, 8))
      );
      targetDate.setHours(0, 0, 0, 0);
      targetUserId = lastCompletedOrder.user_id || resolvedUserId;
    }
    const targetDateStr = `${targetDate.getFullYear()}${String(targetDate.getMonth() + 1).padStart(2, '0')}${String(targetDate.getDate()).padStart(2, '0')}`;
    const memberId = String(member.member_id || member._id || resolvedUserId);

    // Parallel: products, pending exclusive orders, existing count for date
    const [products, pendingExclusiveOrders, existingCountForDate] = await Promise.all([
      Product.find({ status: 'on' }).lean(),
      ExclusiveOrder.find({ member_id: memberId, status: 'Pending' }).lean(),
      CommodityOrder.countDocuments({
        user_id: targetUserId,
        ordernumber: { $regex: `^${targetDateStr}` }
      })
    ]);

    if (products.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No products available'
      });
    }

    const memberWalletBalance = member.wallet_balance || 0;
    
    // Create a map of exclusive orders by start_singular (booking position)
    const exclusiveOrderMap = {};
    pendingExclusiveOrders.forEach(eo => {
      exclusiveOrderMap[eo.start_singular] = eo;
    });
    
    // Generate orders (collect exclusive order ids for single batch update)
    const orders = [];
    const exclusiveOrderIdsToActivate = [];
    const now = new Date();
    let currentWalletBalance = memberWalletBalance;

    for (let i = 0; i < ordersToGenerate; i++) {
      const bookingPosition = existingCountForDate + i + 1;
      const exclusiveOrder = exclusiveOrderMap[bookingPosition];
      let selectedProduct = null;
      let price = 0;

      if (exclusiveOrder) {
        selectedProduct = products.find(p =>
          (p.id && p.id === exclusiveOrder.special_product_id) ||
          (p._id && p._id === exclusiveOrder.special_product_id)
        );
        if (selectedProduct) {
          price = exclusiveOrder.commodity_price || selectedProduct.price || 0;
        } else {
          selectedProduct = products[Math.floor(Math.random() * products.length)];
          price = exclusiveOrder.commodity_price || selectedProduct.price || 0;
        }
        exclusiveOrderIdsToActivate.push(exclusiveOrder._id);
      } else {
        selectedProduct = products[Math.floor(Math.random() * products.length)];
        price = selectedProduct.price || 0;
      }

      const award = price * (commissionRate / 100);
      currentWalletBalance = currentWalletBalance + award;

      const dailySequence = 1001 + existingCountForDate + i;
      const orderNumber = generateOrderNumber(targetDate, targetUserId, dailySequence);

      orders.push({
        user_id: targetUserId,
        member_account: phoneNumber,
        productid: selectedProduct.id || selectedProduct._id,
        price: price,
        award: award,
        extra_bonus_big_orders: 0,
        is_it_a_hit: exclusiveOrder ? 'yes' : 'no',
        state: 'Pending',
        wallet_balance: currentWalletBalance,
        ordernumber: orderNumber,
        order_no: orderNumber,
        purchase_time: now,
        created_at: now,
        updated_at: now
      });
    }

    // Batch update: mark all used exclusive orders as Active in one call
    if (exclusiveOrderIdsToActivate.length > 0) {
      await ExclusiveOrder.updateMany(
        { _id: { $in: exclusiveOrderIdsToActivate } },
        { $set: { status: 'Active', updated_at: now } }
      );
    }

    // Sort orders by ordernumber (date oldest, last 4 digits low to high)
    orders.sort((a, b) => {
      const aDate = a.ordernumber.substring(0, 8);
      const bDate = b.ordernumber.substring(0, 8);
      const aSeq = parseInt(a.ordernumber.substring(a.ordernumber.length - 4)) || 0;
      const bSeq = parseInt(b.ordernumber.substring(b.ordernumber.length - 4)) || 0;
      
      if (aDate !== bDate) {
        return aDate.localeCompare(bDate);
      }
      return aSeq - bSeq;
    });

    // Insert orders one by one (required for auto-increment _id/id hooks)
    const insertedOrders = [];
    for (const orderData of orders) {
      const order = new CommodityOrder(orderData);
      await order.save();
      insertedOrders.push(order);
    }

    res.json({
      success: true,
      message: `${ordersToGenerate} bookings generated successfully (${Math.ceil(ordersToGenerate / orderLimit)} set(s))`,
      count: orders.length,
      inserted: insertedOrders.length,
      verified: insertedOrders.length,
      orderLimit: orderLimit,
      setsGenerated: Math.ceil(ordersToGenerate / orderLimit),
      totalToday: todayOrders + ordersToGenerate,
      requiredPerDay: requiredPerDay
    });
  } catch (error) {
    console.error('❌ Error generating bookings:', error);
    console.error('Error stack:', error.stack);
    res.status(500).json({
      success: false,
      message: 'Failed to generate bookings',
      error: error.message,
      details: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  }
});

// PUT /api/users/booking/:id - Update booking (for is_it_a_hit changes)
router.put('/booking/:id', authenticateUser, async (req, res) => {
  try {
    const orderId = parseInt(req.params.id);
    const { is_it_a_hit, state } = req.body;

    // Get the order first to check current state and get details
    const order = await CommodityOrder.findOne({ id: orderId });

    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found'
      });
    }

    const updateData = { updated_at: new Date() };
    if (is_it_a_hit !== undefined) updateData.is_it_a_hit = is_it_a_hit;
    if (state !== undefined) updateData.state = state;

    // If state is being changed to 'Settled', check funds and process refund + commission
    if (state === 'Settled' && order.state !== 'Settled') {
      const loggedInUser = req.user;
      const phoneNumber = loggedInUser?.mobile_number || '';
      
      if (phoneNumber) {
        // Find member by account_number (phone number)
        const member = await Member.findOne({ account_number: phoneNumber });
        
        if (member) {
          const price = order.price || 0;
          const commission = order.award || 0;
          const userMode = member.usermode || 'Trial';
          
          // When booking is SETTLED: Check funds, then immediately return deducted amount + add commission
          // For Trial users: Check trialbonusamount, return deducted amount to trialbonusamount, add commission to wallet
          // For Active users: Check wallet_balance, return deducted amount to wallet_balance, add commission to wallet
          
          if (userMode === 'Trial') {
            const currentTrialBonus = member.trialbonusamount || 0;
            
            // Check if trial bonus is sufficient
            if (currentTrialBonus < price) {
              return res.status(400).json({
                success: false,
                message: `Insufficient trial bonus. Required: ${price}, Available: ${currentTrialBonus}`,
                currentTrialBonus,
                required: price
              });
            }
            
            // Deduct price from trialbonusamount (to check availability)
            member.trialbonusamount = currentTrialBonus - price;
            
            // Immediately return the deducted price back to trialbonusamount
            member.trialbonusamount = member.trialbonusamount + price;
            
            // Add commission to wallet_balance
            const currentWalletBalance = member.wallet_balance || 0;
            member.wallet_balance = currentWalletBalance + commission;
            
            console.log(`💰 Trial user - Booking ${orderId} SETTLED (check + return + commission):`, {
              trialBonusBefore: currentTrialBonus,
              priceChecked: price,
              priceReturned: price,
              trialBonusAfter: member.trialbonusamount, // Should be same as before
              walletBalanceBefore: currentWalletBalance,
              commissionAdded: commission,
              walletBalanceAfter: member.wallet_balance
            });
            
            // **CHECK IF TRIAL USER COMPLETED THEIR SET (last booking of the set)**
            // Check if this is the last booking of the 1st set (based on dynamic orderLimit)
            const today = new Date();
            today.setHours(0, 0, 0, 0);
            const tomorrow = new Date(today);
            tomorrow.setDate(tomorrow.getDate() + 1);
            
            // Get order limit from membership level
            const MembershipLevel = (await import('../models/MembershipLevel.js')).default;
            const membershipLevel = await MembershipLevel.findOne({ name: member.membership_level || 'lv0' }).lean();
            const orderLimit = membershipLevel?.order_limit || 30;
            
            // Check by order number pattern (more reliable than counting)
            // With daily sequence starting at 1001, the last booking of a set has last4Digits = 1000 + orderLimit
            let isLastBookingOfSet = false;
            if (order.ordernumber && order.ordernumber.length >= 4) {
              const last4Digits = parseInt(order.ordernumber.substring(order.ordernumber.length - 4)) || 0;
              const setBoundary = 1000 + orderLimit;
              if (last4Digits === setBoundary) {
                isLastBookingOfSet = true;
                console.log(`🎯 Order number pattern check: ${order.ordernumber}, last 4 digits: ${last4Digits} = last booking of set (boundary ${setBoundary})`);
              }
            }
            
            // Also check by count (backup method)
            const todaySettledCountBefore = await CommodityOrder.countDocuments({
              user_id: member.member_id || String(member._id),
              state: 'Settled',
              created_at: { $gte: today, $lt: tomorrow }
            });
            
            // After this booking is saved, the count will be todaySettledCountBefore + 1
            const todaySettledCountAfter = todaySettledCountBefore + 1;
            const isLastBookingByCount = todaySettledCountAfter >= orderLimit;
            
            console.log(`🎯 Trial user progress for booking ${orderId}:`, {
              orderNumber: order.ordernumber,
              todaySettledCountBefore,
              todaySettledCountAfter,
              orderLimit,
              isLastBookingByCount,
              isLastBookingByPattern: isLastBookingOfSet,
              willComplete: isLastBookingOfSet || isLastBookingByCount,
              currentTrialBonus: member.trialbonusamount,
              price: price
            });
            
            // If Trial user will complete their set after this booking (orderLimit bookings)
            if (isLastBookingOfSet || isLastBookingByCount) {
              console.log(`🎉 Trial user will complete their set with this booking (${todaySettledCountAfter}th booking)!`);
              
              // Update Trial user: set trialbonusamount to 0, reset_task_attempts to 10, and usermode to 'Active'
              // reset_task_attempts = 10 means trial round is completed (special marker)
              // Trial user has completed their trial round and is now converted to Active user
              member.trialbonusamount = 0;
              member.reset_task_attempts = 10; // Special value: 10 = trial round completed
              member.usermode = 'Active';
              
              console.log(`✅ Trial user completed set - Converted to Active user:`, {
                member_id: member.member_id,
                account_number: member.account_number,
                trialbonusamount: member.trialbonusamount,
                reset_task_attempts: member.reset_task_attempts,
                usermode: member.usermode,
                usermode_before: 'Trial',
                usermode_after: 'Active',
                note: 'Trial user converted to Active after completing 1st set. reset_task_attempts = 10 indicates trial round completed.'
              });
            }
          } else {
            // Active users: Check wallet_balance, return deducted amount, add commission
            const currentBalance = member.wallet_balance || 0;
            
            // Check if balance is sufficient
            if (currentBalance < price) {
              // Insufficient funds - handle negative balance scenario
              // Still allow the booking but mark the shortfall
              const shortfall = price - currentBalance;
              member.withdraw_frozen_balance = (member.withdraw_frozen_balance || 0) + currentBalance;
              member.wallet_balance = -shortfall; // Negative balance
              member.explosive_order_freeze_balance = member.wallet_balance;
              
              // Return the deducted amount (which was negative) + add commission
              // Since we deducted more than available, we return what we can
              member.wallet_balance = member.wallet_balance + price + commission;
              
              // If balance becomes positive after refund, clear frozen balances
              if (member.wallet_balance >= 0) {
                member.explosive_order_freeze_balance = 0;
              }
              
              console.log(`💰 Active user - Booking ${orderId} SETTLED (insufficient funds, refund + commission):`, {
                walletBalanceBefore: currentBalance,
                price,
                shortfall,
                walletBalanceAfterRefund: member.wallet_balance,
                commissionAdded: commission
              });
            } else {
              // Sufficient balance - deduct to check, then return + add commission
              member.wallet_balance = currentBalance - price;
              // Return the deducted price + add commission
              member.wallet_balance = member.wallet_balance + price + commission;
              
              console.log(`💰 Active user - Booking ${orderId} SETTLED (check + return + commission):`, {
                walletBalanceBefore: currentBalance,
                priceChecked: price,
                priceReturned: price,
                commissionAdded: commission,
                walletBalanceAfter: member.wallet_balance
              });
            }
            
            // **CHECK IF ACTIVE USER COMPLETED A SET**
            // When Active user completes a set (30th, 60th, or 90th booking), increment reset_task_attempts by 1
            const today = new Date();
            today.setHours(0, 0, 0, 0);
            const tomorrow = new Date(today);
            tomorrow.setDate(tomorrow.getDate() + 1);
            
            // Get order limit from membership level
            const MembershipLevel = (await import('../models/MembershipLevel.js')).default;
            const membershipLevel = await MembershipLevel.findOne({ name: member.membership_level || 'lv0' }).lean();
            const orderLimit = membershipLevel?.order_limit || 30;
            
            // Check by order number pattern (more reliable)
            // With daily sequence starting at 1001, set boundaries have last4Digits:
            // 1st set: 1000 + orderLimit, 2nd set: 1000 + 2*orderLimit, 3rd set: 1000 + 3*orderLimit
            let isSetBoundary = false;
            let completedSetNumber = 0;
            if (order.ordernumber && order.ordernumber.length >= 4) {
              const last4Digits = parseInt(order.ordernumber.substring(order.ordernumber.length - 4)) || 0;
              const firstBoundary = 1000 + orderLimit;
              const secondBoundary = 1000 + 2 * orderLimit;
              const thirdBoundary = 1000 + 3 * orderLimit;

              if (last4Digits === firstBoundary) {
                isSetBoundary = true;
                completedSetNumber = 1; // 1st set completed
              } else if (last4Digits === secondBoundary) {
                isSetBoundary = true;
                completedSetNumber = 2; // 2nd set completed
              } else if (last4Digits === thirdBoundary) {
                isSetBoundary = true;
                completedSetNumber = 3; // 3rd set completed
              }
            }
            
            // Also check by count (backup method)
            const todaySettledCountBefore = await CommodityOrder.countDocuments({
              user_id: member.member_id || String(member._id),
              state: 'Settled',
              created_at: { $gte: today, $lt: tomorrow }
            });
            const todaySettledCountAfter = todaySettledCountBefore + 1;
            
            // Check if completed a set boundary (orderLimit, 2*orderLimit, or 3*orderLimit bookings)
            const isSetBoundaryByCount = todaySettledCountAfter % orderLimit === 0;
            
            if (isSetBoundary || isSetBoundaryByCount) {
              const currentResetTaskAttempts = member.reset_task_attempts || 0;
              const newResetTaskAttempts = currentResetTaskAttempts + 1;
              
              // Only increment if current value is 0, 1, or 2 (don't increment if already -1 or > 2)
              if (currentResetTaskAttempts >= 0 && currentResetTaskAttempts <= 2) {
                member.reset_task_attempts = newResetTaskAttempts;
                
                console.log(`🎉 Active user completed set ${completedSetNumber || (todaySettledCountAfter / orderLimit)} - Incrementing reset_task_attempts:`, {
                  member_id: member.member_id,
                  account_number: member.account_number,
                  orderNumber: order.ordernumber,
                  todaySettledCountAfter,
                  orderLimit,
                  reset_task_attempts_before: currentResetTaskAttempts,
                  reset_task_attempts_after: newResetTaskAttempts,
                  note: 'After completing a set, cannot generate bookings until admin resets task'
                });
              } else {
                console.log(`⚠️ Active user completed set but reset_task_attempts is invalid (${currentResetTaskAttempts}), not incrementing`);
              }
            }
          }
          
          // Save member with updated balances, trialbonusamount, reset_task_attempts, and usermode (if changed)
          // This will save trialbonusamount = 0, reset_task_attempts = 10, and usermode = 'Active' if Trial user completed set
          // reset_task_attempts = 10 is a special marker indicating trial round is completed
          // For Active users: reset_task_attempts will be incremented by 1 when completing a set
          try {
          await member.save();
            console.log(`💾 Member saved successfully:`, {
              member_id: member.member_id,
              account_number: member.account_number,
              trialbonusamount: member.trialbonusamount,
              reset_task_attempts: member.reset_task_attempts,
              usermode: member.usermode,
              wallet_balance: member.wallet_balance
            });
          } catch (saveError) {
            console.error(`❌ Error saving member to database:`, {
              error: saveError.message,
              stack: saveError.stack,
              member_id: member.member_id,
              account_number: member.account_number
            });
            // Don't fail the request, but log the error
          }
          
          // Verify the save was successful by checking the database
          const savedMember = await Member.findOne({ account_number: phoneNumber });
          if (savedMember) {
            console.log(`💾 Member saved to database - Verified:`, {
              member_id: savedMember.member_id,
              account_number: savedMember.account_number,
              trialbonusamount: savedMember.trialbonusamount,
              reset_task_attempts: savedMember.reset_task_attempts,
              usermode: savedMember.usermode,
              wallet_balance: savedMember.wallet_balance
            });
            
            // If verification shows different values, log a warning
            if (member.trialbonusamount !== savedMember.trialbonusamount ||
                member.reset_task_attempts !== savedMember.reset_task_attempts ||
                member.usermode !== savedMember.usermode) {
              console.warn(`⚠️ Member save verification mismatch:`, {
                expected: {
                  trialbonusamount: member.trialbonusamount,
                  reset_task_attempts: member.reset_task_attempts,
                  usermode: member.usermode
                },
                actual: {
                  trialbonusamount: savedMember.trialbonusamount,
                  reset_task_attempts: savedMember.reset_task_attempts,
                  usermode: savedMember.usermode
                }
              });
            }
          } else {
            console.error(`❌ Member not found in database after save - account_number: ${phoneNumber}`);
          }
          
          // Set wallet_balance on the order to the new member wallet balance
          updateData.wallet_balance = member.wallet_balance;
          
          console.log(`💾 Member wallet updated after SETTLED:`, {
            wallet_balance: member.wallet_balance,
            withdraw_frozen_balance: member.withdraw_frozen_balance,
            explosive_order_freeze_balance: member.explosive_order_freeze_balance,
            usermode: member.usermode,
            trialbonusamount: member.trialbonusamount,
            reset_task_attempts: member.reset_task_attempts
          });
        }
      }
      
      // Set complete_time when settling
      updateData.complete_time = new Date();
    }

    // Update the order
    const updatedOrder = await CommodityOrder.findOneAndUpdate(
      { id: orderId },
      { $set: updateData },
      { new: true }
    );

    if (!updatedOrder) {
      console.error(`❌ Failed to update order ${orderId} - order not found after update`);
      return res.status(404).json({
        success: false,
        message: 'Order not found after update attempt'
      });
    }

    console.log(`✅ Order ${orderId} updated successfully to state: ${updateData.state || order.state}`);

    res.json({
      success: true,
      message: 'Booking updated successfully',
      data: updatedOrder
    });
  } catch (error) {
    console.error('❌ Error updating booking:', error);
    console.error('Error details:', {
      orderId: req.params.id,
      state: req.body.state,
      errorMessage: error.message,
      errorStack: error.stack
    });
    res.status(500).json({
      success: false,
      message: 'Failed to update booking',
      error: error.message
    });
  }
});

// POST /api/users/increment-order-count - Increment number_of_orders for logged-in user
router.post('/increment-order-count', authenticateUser, async (req, res) => {
  try {
    const loggedInUser = req.user;
    if (!loggedInUser) {
      return res.status(401).json({ success: false, message: 'User not authenticated' });
    }

    const phoneNumber = loggedInUser.mobile_number || '';
    if (!phoneNumber) {
      return res.status(400).json({ success: false, message: 'Phone number not found in user profile' });
    }

    // Find member by account_number (phone number)
    const member = await Member.findOne({ account_number: phoneNumber });
    if (!member) {
      return res.status(404).json({ success: false, message: 'Member not found' });
    }

    // Increment number_of_orders by 1
    member.number_of_orders = (member.number_of_orders || 0) + 1;
    await member.save();

    res.json({
      success: true,
      message: 'Order count incremented successfully',
      data: {
        number_of_orders: member.number_of_orders,
        max_orders: member.max_orders
      }
    });
  } catch (error) {
    console.error('Error incrementing order count:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to increment order count',
      error: error.message
    });
  }
});

// Get recharge transaction records for Account Details page
// Filters by logged user id and state=success
router.get('/account-details-transactions', authenticateUser, async (req, res) => {
  try {
    const user = req.user; // User object from authenticateUser middleware
    const { flowType } = req.query; // 'all', 'deposit', 'withdrawal', or 'commission'
    
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'User not authenticated'
      });
    }

    // Get phone number directly from authenticated user (same as /me/member endpoint)
    const phoneNumber = user.mobile_number ? user.mobile_number.trim() : '';
    
    if (!phoneNumber) {
      return res.status(400).json({
        success: false,
        message: 'Phone number not found for user'
      });
    }

    console.log('📊 Fetching account details transactions:', { phoneNumber, flowType });
    let transactions = [];

    // Helper function to format date/time
    const formatDateTime = (date) => {
      const d = new Date(date);
      return {
        date: d.toISOString().split('T')[0], // YYYY-MM-DD
        time: d.toTimeString().split(' ')[0], // HH:MM:SS
        timestamp: d.getTime() // For sorting
      };
    };

    // Load transactions based on flowType
    if (flowType === 'all' || flowType === 'deposit') {
      // Get successful recharge records (deposits)
      const rechargeRecords = await RechargeManagement.find({
        member_account: phoneNumber,
        state: 'success'
      }).lean();

      const depositTransactions = rechargeRecords.map(record => {
        const dt = formatDateTime(record.updatedAt || record.processing_time);
        return {
          id: record._id.toString(),
          type: 'deposit',
          source: 'rechargemanagements',
          heading: 'Recharge The Account:',
          date: dt.date,
          time: dt.time,
          timestamp: dt.timestamp,
          amount: record.recharge_amount,
          previousBalance: 0, // Hidden for recharge
          showPreviousBalance: false
        };
      });

      transactions = transactions.concat(depositTransactions);
    }

    if (flowType === 'all' || flowType === 'withdrawal') {
      // Get successful withdrawal records
      const withdrawalRecords = await WithdrawalManagement.find({
        member_account: phoneNumber,
        processing_status: 'Success'
      }).lean();

      const withdrawalTransactions = withdrawalRecords.map(record => {
        const dt = formatDateTime(record.updatedAt);
        return {
          id: record._id.toString(),
          type: 'withdrawal',
          source: 'withdrawmanagements',
          heading: 'Withdrawal From Account:',
          date: dt.date,
          time: dt.time,
          timestamp: dt.timestamp,
          amount: record.withdrawal_amount,
          previousBalance: 0, // Hidden for withdrawal
          showPreviousBalance: false
        };
      });

      transactions = transactions.concat(withdrawalTransactions);
    }

    if (flowType === 'all' || flowType === 'commission') {
      // Get settled commodity orders (commissions)
      const commissionRecords = await CommodityOrder.find({
        member_account: phoneNumber,
        state: 'Settled'
      }).lean();

      const commissionTransactions = commissionRecords.map(record => {
        const dt = formatDateTime(record.updatedAt || record.purchase_time);
        return {
          id: record._id.toString(),
          type: 'commission',
          source: 'comodityorders',
          heading: 'Receive a commission:',
          date: dt.date,
          time: dt.time,
          timestamp: dt.timestamp,
          amount: record.award || 0,
          previousBalance: record.wallet_balance || 0,
          showPreviousBalance: true // Show for commission
        };
      });

      transactions = transactions.concat(commissionTransactions);
    }

    // Sort by timestamp (newest first)
    transactions.sort((a, b) => b.timestamp - a.timestamp);

    console.log(`✅ Found ${transactions.length} transactions for ${flowType}`);

    res.json({
      success: true,
      data: transactions
    });

  } catch (error) {
    console.error('❌ Error fetching account details transactions:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch transaction records',
      error: error.message
    });
  }
});

// User Logout endpoint - Update last Online record to Offline
router.post('/logout', authenticateUser, async (req, res) => {
  try {
    const userId = req.user?.userId || req.user?.id;
    
    if (!userId) {
      return res.status(401).json({ 
        success: false,
        message: 'User not authenticated' 
      });
    }

    // Find user to get mobile_number
    const user = await User.findById(Number(userId) || userId)
      .select('mobile_number')
      .lean();

    if (!user) {
      return res.status(404).json({ 
        success: false,
        message: 'User not found' 
      });
    }

    // For UP logout: Find record by member_id (phone number) and member_account = "User"
    // This matches how UP login records are created
    const lastOnlineRecord = await LoginRecord.findOne({
      member_id: String(user.mobile_number), // Phone number (same as login record)
      member_account: "User", // Always "User" for UP login
      state: 'Online'
    })
      .sort({ login_time: -1 })
      .limit(1);

    if (lastOnlineRecord) {
      lastOnlineRecord.state = 'Offline';
      await lastOnlineRecord.save();
      console.log(`✅ Updated user login record ${lastOnlineRecord._id} to Offline for ${user.mobile_number}`);
    }

    res.json({ 
      success: true, 
      message: 'Logout successful' 
    });
  } catch (error) {
    console.error('User logout error:', error);
    // Even if updating record fails, still allow logout
    res.json({ 
      success: true, 
      message: 'Logout successful' 
    });
  }
});

// POST /api/users/booking/:id/process-hit - Process exclusive booking (is_it_a_hit=yes)
router.post('/booking/:id/process-hit', authenticateUser, async (req, res) => {
  try {
    const orderId = parseInt(req.params.id);
    const userId = req.user.id || req.user._id;

    // Get the order
    const order = await CommodityOrder.findOne({ id: orderId });
    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found'
      });
    }

    // Verify order belongs to user
    const userMemberId = String(userId);
    if (order.user_id !== userMemberId && String(order.user_id) !== userMemberId) {
      return res.status(403).json({
        success: false,
        message: 'Unauthorized: This booking does not belong to you'
      });
    }

    // Check if is_it_a_hit is yes (ready for processing)
    if (order.is_it_a_hit !== 'yes') {
      return res.status(400).json({
        success: false,
        message: 'This booking is not an exclusive booking (is_it_a_hit is not yes)'
      });
    }

    // Update is_it_a_hit to 'Opened' to mark as processed
    order.is_it_a_hit = 'Opened';
    await order.save();

    // Get member data
    const Member = (await import('../models/Member.js')).default;
    const member = await Member.findOne({ member_id: userMemberId });
    if (!member) {
      return res.status(404).json({
        success: false,
        message: 'Member not found'
      });
    }

    const price = order.price || 0;
    const commission = order.award || 0;
    const currentWalletBalance = member.wallet_balance || 0;
    const currentExplosiveFreeze = member.explosive_order_freeze_balance || 0;

    // Calculate new values
    // Add current wallet_balance + commission to explosive_order_freeze_balance
    const newExplosiveFreeze = currentWalletBalance + commission;
    
    // Reduce wallet_balance by booking price (current wallet balance - booking price)
    const newWalletBalance = currentWalletBalance - price;

    // Update member
    member.explosive_order_freeze_balance = newExplosiveFreeze;
    member.wallet_balance = newWalletBalance;

    await member.save();

    console.log(`🎯 Exclusive booking processed for order ${orderId}:`, {
      orderId,
      price,
      commission,
      walletBalanceBefore: currentWalletBalance,
      walletBalanceAfter: newWalletBalance,
      explosiveFreezeBefore: currentExplosiveFreeze,
      explosiveFreezeAfter: newExplosiveFreeze,
      isNegativeBalance: newWalletBalance < 0
    });

    res.json({
      success: true,
      message: 'Exclusive booking processed successfully',
      data: {
        orderId,
        walletBalance: newWalletBalance,
        explosiveOrderFreezeBalance: newExplosiveFreeze,
        isNegativeBalance: newWalletBalance < 0,
        price,
        commission
      }
    });
  } catch (error) {
    console.error('Error processing exclusive booking:', error);
    res.status(500).json({
      success: false,
      message: 'Error processing exclusive booking',
      error: error.message
    });
  }
});

export default router;

