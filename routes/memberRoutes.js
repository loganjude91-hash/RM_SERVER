import express from 'express';
import mongoose from 'mongoose';
import multer from 'multer';
import { authenticate } from '../middleware/auth.js';
import Member from '../models/Member.js';
import User from '../models/User.js';
import LoginRecord from '../models/LoginRecord.js';
import MembershipLevel from '../models/MembershipLevel.js';
import MemberBankCard from '../models/MemberBankCard.js';
import MemberMessage from '../models/MemberMessage.js';
import UserInquiry from '../models/UserInquiry.js';
import UserInvitationCode from '../models/UserInvitationCode.js';
import Administrator from '../models/Administrator.js';
import ExclusiveOrder from '../models/ExclusiveOrder.js';
import CommodityOrder from '../models/CommodityOrder.js';
import Product from '../models/Product.js';
import { applyAutoIdFilter } from '../utils/autoId.js';
import { uploadToGridFS, getFileFromGridFS } from '../utils/gridfs.js';

const router = express.Router();

/**
 * Update existing booking for exclusive order
 * This function is called when an exclusive order is created/updated in CP
 * and bookings already exist for the member
 */
const updateBookingForExclusiveOrder = async (memberId, bookingPosition, exclusiveOrder) => {
  try {
    console.log(`🔄 Checking for existing bookings to update for member_id: ${memberId}, booking position: ${bookingPosition}`);
    
    // Find member to get user_id
    const member = await Member.findOne({ 
      $or: [
        { member_id: memberId },
        { _id: parseInt(memberId) }
      ]
    });
    
    if (!member) {
      console.log(`⚠️ Member not found for member_id: ${memberId}`);
      return;
    }
    
    const resolvedUserId = String(member.member_id || member._id);
    
    // Get today's date for filtering bookings
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    
    // Get all pending bookings for this user for today, sorted by ordernumber
    const pendingBookings = await CommodityOrder.find({
      user_id: resolvedUserId,
      state: 'Pending',
      created_at: { $gte: today, $lt: tomorrow }
    }).sort({ ordernumber: 1 }).lean();
    
    if (pendingBookings.length === 0) {
      console.log(`ℹ️ No pending bookings found for today for member_id: ${memberId}. Booking will use exclusive order when generated.`);
      return;
    }
    
    // Find the booking at the specified position (1-based)
    // bookingPosition is 1-based, so we need booking at index (bookingPosition - 1)
    const bookingIndex = bookingPosition - 1;
    
    if (bookingIndex < 0 || bookingIndex >= pendingBookings.length) {
      console.log(`⚠️ Booking position ${bookingPosition} is out of range. Total pending bookings for today: ${pendingBookings.length}`);
      return;
    }
    
    const bookingToUpdate = pendingBookings[bookingIndex];
    
    console.log(`✅ Found booking at position ${bookingPosition}: ${bookingToUpdate.ordernumber}`);
    
    // Get product details
    const product = await Product.findOne({
      $or: [
        { id: exclusiveOrder.special_product_id },
        { _id: exclusiveOrder.special_product_id }
      ]
    }).lean();
    
    if (!product) {
      console.log(`⚠️ Product not found for special_product_id: ${exclusiveOrder.special_product_id}`);
      return;
    }
    
    // Get membership level for commission calculation
    const membershipLevel = await MembershipLevel.findOne({ 
      name: member.membership_level || 'lv0' 
    }).lean();
    const commissionRate = membershipLevel?.commission_rate || 0;
    
    // Calculate new commission based on exclusive order price
    const newPrice = exclusiveOrder.commodity_price || product.price || 0;
    const newAward = newPrice * (commissionRate / 100);
    
    // Update the booking
    await CommodityOrder.findOneAndUpdate(
      { _id: bookingToUpdate._id },
      {
        productid: product.id || product._id,
        price: newPrice,
        award: newAward,
        is_it_a_hit: 'yes', // Mark as hit booking
        updated_at: new Date()
      }
    );
    
    console.log(`✅ Updated booking ${bookingToUpdate.ordernumber} with exclusive order details:`, {
      product_id: product.id || product._id,
      price: newPrice,
      award: newAward,
      is_it_a_hit: 'yes'
    });
    
    // Mark exclusive order as Active
    await ExclusiveOrder.findOneAndUpdate(
      { _id: exclusiveOrder._id },
      { 
        status: 'Active',
        updated_at: new Date()
      }
    );
    
    console.log(`✅ Exclusive order ${exclusiveOrder.id} marked as Active`);
    
  } catch (error) {
    console.error('❌ Error updating booking for exclusive order:', error);
    // Don't throw - this is a background update, shouldn't fail the main request
  }
};

const getDefaultMemberContext = async () => {
  const fallbackMember = await Member.findOne().sort({ created_at: 1 }).lean();
  return {
    memberId: fallbackMember?.member_id || '1001',
    memberAccount:
      fallbackMember?.account_number ||
      fallbackMember?.member_account ||
      'demo_member',
  };
};

const ensureSampleBankCards = async () => {
  const existingCount = await MemberBankCard.estimatedDocumentCount();
  if (existingCount > 0) return;

  const { memberId, memberAccount } = await getDefaultMemberContext();
  const now = new Date();

  const sampleCards = [
    {
      member_id: memberId,
      member_account: memberAccount,
      card_type: 'Savings',
      bank_name: 'Sample National Bank',
      upi: `${memberAccount}@upi`,
      ifsc: 'SAMP0001',
      bank_card_number: '4111111111111111',
      add_time: now,
      last_modified: now,
    },
    {
      member_id: memberId,
      member_account: memberAccount,
      card_type: 'USDT',
      bank_name: 'Sample Digital Wallet',
      usdt_address: '0x1234567890abcdef1234567890abcdef12345678',
      add_time: now,
      last_modified: now,
    },
  ];

  await MemberBankCard.insertMany(sampleCards);
};

const ensureSampleMemberMessages = async () => {
  const existingCount = await MemberMessage.estimatedDocumentCount();
  if (existingCount > 0) return;

  const { memberId, memberAccount } = await getDefaultMemberContext();
  const now = new Date();

  const sampleMessages = [
    {
      member_id: memberId,
      member_account: memberAccount,
      title: 'Welcome to the platform',
      content: 'Thanks for joining us! Explore the dashboard to manage your activities.',
      reception_time: now,
      add_time: now,
    },
    {
      member_id: memberId,
      member_account: memberAccount,
      title: 'Security reminder',
      content: 'Always enable two-factor authentication to keep your account safe.',
      reception_time: new Date(now.getTime() - 3600 * 1000),
      add_time: new Date(now.getTime() - 3600 * 1000),
    },
  ];

  await MemberMessage.insertMany(sampleMessages);
};

const ensureSampleUserInquiries = async () => {
  const existingCount = await UserInquiry.estimatedDocumentCount();
  if (existingCount > 0) return;

  const { memberId, memberAccount } = await getDefaultMemberContext();
  const now = new Date();

  const inquiries = [
    {
      user_id: memberId,
      member_account: memberAccount,
      content: 'How can I increase my commission rate?',
      reply: 'Reach lv1 membership to unlock higher commissions.',
      add_time: new Date(now.getTime() - 2 * 3600 * 1000),
      reply_time: new Date(now.getTime() - 3600 * 1000),
    },
    {
      user_id: memberId,
      member_account: memberAccount,
      content: 'I would like to change my registered phone number.',
      reply: '',
      add_time: now,
    },
  ];

  await UserInquiry.insertMany(inquiries);
};

const ensureSampleInvitationCodes = async () => {
  const existingCount = await UserInvitationCode.estimatedDocumentCount();
  if (existingCount > 0) return;

  const { memberId } = await getDefaultMemberContext();
  const now = new Date();

  const sampleCodes = [
    {
      user_id: memberId,
      invitation_code: generateInvitationCode(),
      use_id: '0',
      usage_status: 'unused',
      add_time: now,
    },
    {
      user_id: memberId,
      invitation_code: generateInvitationCode(),
      use_id: 'friend001',
      usage_status: 'used',
      add_time: new Date(now.getTime() - 86400000),
      usage_time: now,
    },
  ];

  await UserInvitationCode.insertMany(sampleCodes);
};

// Apply authentication to all routes except icon serving
router.use((req, res, next) => {
  // Skip authentication for icon serving routes
  if (req.path.startsWith('/icon/')) {
    return next();
  }
  // Apply authentication for all other routes
  authenticate(req, res, next);
});

// Member List Routes
router.get('/list', async (req, res) => {
  try {
    const { page = 1, limit = 10, ...filters } = req.query;
    const query = {};
    
    // Handle ID filter: treat as partial match on member_id (like SQL LIKE '%text%')
    // Support both 'id' and 'member_id' query params - they both search member_id field
    // Since member_id is now String, we can use regex directly
    const idFilter = filters.member_id || filters.id;
    if (idFilter) {
      const filterValue = String(idFilter).trim();
      if (filterValue) {
        // For partial matching on member_id (which is a string)
        query.member_id = new RegExp(filterValue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      }
    }
    if (filters.account_number) query.account_number = new RegExp(filters.account_number, 'i');
    if (filters.name) query.name = new RegExp(filters.name, 'i');
    if (filters.recommender) query.recommender = new RegExp(filters.recommender, 'i');
    if (filters.login_ip) query.login_ip = new RegExp(filters.login_ip, 'i');
    if (filters.register_ip) query.register_ip = new RegExp(filters.register_ip, 'i');
    if (filters.membership_level) query.membership_level = filters.membership_level;
    if (filters.online) query.online_status = filters.online === 'online' ? 'Online' : 'Offline';
    if (filters.virtual) query.is_virtual = filters.virtual === 'yes';
    if (filters.state) query.state = filters.state;
    
    // Date filtering for registration_time
    if (filters.start_date || filters.end_date) {
      query.registration_time = {};
      if (filters.start_date) {
        query.registration_time.$gte = new Date(filters.start_date);
      }
      if (filters.end_date) {
        const endDate = new Date(filters.end_date);
        endDate.setHours(23, 59, 59, 999);
        query.registration_time.$lte = endDate;
      }
    }

    // Fetch members with manual population for Number IDs
    const members = await Member.find(query)
      .limit(parseInt(limit))
      .skip((parseInt(page) - 1) * parseInt(limit))
      .sort({ created_at: -1 })
      .lean();

    const total = await Member.countDocuments(query);

    // Early return if no members found
    if (!members || members.length === 0) {
      return res.json({
        data: [],
        totalPages: 0,
        currentPage: parseInt(page),
        total: 0
      });
    }

    // Collect unique agent and membershipLevel IDs for batch fetching
    const agentIds = [...new Set(members.filter(m => m && m.agent).map(m => Number(m.agent)))].filter(id => !isNaN(id));
    const membershipLevelIds = [...new Set(members.filter(m => m && m.membershipLevel).map(m => Number(m.membershipLevel)))].filter(id => !isNaN(id));

    // Fetch related data in parallel (only if we have IDs)
    const [agents, membershipLevels] = await Promise.all([
      agentIds.length > 0 ? Administrator.find({ _id: { $in: agentIds } }).select('_id username uRole').lean().catch(() => []) : [],
      membershipLevelIds.length > 0 ? MembershipLevel.find({ _id: { $in: membershipLevelIds } }).lean().catch(() => []) : []
    ]);

    // Create lookup maps
    const agentMap = new Map();
    if (agents && Array.isArray(agents)) {
      agents.forEach(a => {
        if (a && a._id !== undefined) {
          agentMap.set(Number(a._id), a);
        }
      });
    }

    const membershipLevelMap = new Map();
    if (membershipLevels && Array.isArray(membershipLevels)) {
      membershipLevels.forEach(m => {
        if (m && m._id !== undefined) {
          membershipLevelMap.set(Number(m._id), m);
        }
      });
    }

    // Lookup invitation codes and update members with account_number and agent_name
    const invitationCodes = members
      .filter(m => m && m.invitation_code && m.invitation_code.trim())
      .map(m => m.invitation_code.trim());
    
    const invitationCodeMap = new Map();
    if (invitationCodes.length > 0) {
      try {
        // Find all invitation codes in UserInvitationCode table
        const invitationCodeRecords = await UserInvitationCode.find({
          invitation_code: { $in: invitationCodes }
        }).lean();
        
        // Collect unique user_ids from invitation codes
        const userIds = [...new Set(invitationCodeRecords.map(ic => ic.user_id).filter(Boolean))];
        
        if (userIds.length > 0) {
          // Get user details from Users table using user_ids from invitation codes
          // This is the correct approach: get agent data from Users table, not Members table
          const userIdsAsNumbers = userIds.map(id => {
            const num = parseInt(id);
            return isNaN(num) ? id : num;
          });
          
          const referrerUsers = await User.find({
            $or: [
              { _id: { $in: userIdsAsNumbers } },
              { id: { $in: userIdsAsNumbers } }
            ]
          }).select('_id id mobile_number name').lean();
          
          // Create map: invitation_code -> {account_number, agent_name}
          invitationCodeRecords.forEach(ic => {
            const user_id = ic.user_id;
            const user_id_num = parseInt(user_id);
            const referrerUser = referrerUsers.find(ru => 
              ru._id === user_id_num || ru._id === user_id || 
              ru.id === user_id_num || ru.id === user_id
            );
            if (referrerUser) {
              invitationCodeMap.set(ic.invitation_code, {
                account_number: referrerUser.mobile_number || '',
                agent_name: referrerUser.name || ''
              });
            }
          });
        }
      } catch (err) {
        console.warn('Error looking up invitation codes:', err);
      }
    }

    // Normalize members with populated data and update invitation code data
    const normalizedMembers = await Promise.all(members.map(async (member) => {
      if (!member) return null;
      
      // Handle _id - Member uses Number _id, convert to string for frontend
      const memberId = member._id ? String(member._id) : '';
      
      const doc = { 
        ...member,
        // Ensure id field exists for frontend compatibility - use member_id (user._id) as primary identifier
        id: member.member_id || memberId || member.id || '',
        // Ensure _id is also available as string
        _id: memberId,
        // Ensure member_id is available
        member_id: member.member_id || ''
      };

      // Update account_number and agent_name from invitation code lookup (one-time update)
      if (member.invitation_code && invitationCodeMap.has(member.invitation_code.trim())) {
        const referrerData = invitationCodeMap.get(member.invitation_code.trim());
        const needsAccountUpdate = referrerData.account_number && 
                                  doc.account_number !== referrerData.account_number;
        const needsAgentUpdate = referrerData.agent_name && 
                                doc.agent_name !== referrerData.agent_name;
        
        if (needsAccountUpdate || needsAgentUpdate) {
          // Update in database (one-time)
          try {
            const updateFields = {};
            if (needsAccountUpdate) {
              updateFields.account_number = referrerData.account_number;
            }
            if (needsAgentUpdate) {
              updateFields.agent_name = referrerData.agent_name;
            }
            
            const updateResult = await Member.updateOne(
              { _id: member._id },
              { $set: updateFields }
            );
            
            if (updateResult.modifiedCount > 0) {
              // Update doc for response
              if (needsAccountUpdate) {
                doc.account_number = referrerData.account_number;
              }
              if (needsAgentUpdate) {
                doc.agent_name = referrerData.agent_name;
              }
            }
          } catch (err) {
            // Handle uniqueness constraint violations gracefully
            if (err.code === 11000) {
              console.warn(`Skipping account_number update for member ${member._id} due to uniqueness constraint`);
              // Still update agent_name if possible
              if (needsAgentUpdate && referrerData.agent_name) {
                try {
                  await Member.updateOne(
                    { _id: member._id },
                    { $set: { agent_name: referrerData.agent_name } }
                  );
                  doc.agent_name = referrerData.agent_name;
                } catch (agentErr) {
                  console.warn(`Error updating agent_name for member ${member._id}:`, agentErr);
                }
              }
            } else {
              console.warn(`Error updating member ${member._id} with invitation code data:`, err);
            }
          }
        } else if (referrerData.account_number || referrerData.agent_name) {
          // Just update doc for response if already updated in DB
          if (referrerData.account_number) {
            doc.account_number = referrerData.account_number;
          }
          if (referrerData.agent_name) {
            doc.agent_name = referrerData.agent_name;
          }
        }
      }

      // Populate agent data
      if (member.agent) {
        try {
          const agentId = Number(member.agent);
          if (!isNaN(agentId)) {
            const agent = agentMap.get(agentId);
            if (agent) {
              doc.agent_account = doc.agent_account || agent.username || '';
              doc.agent_name = doc.agent_name || agent.username || '';
              doc.agent = agent;
            }
          }
        } catch (err) {
          console.warn('Error populating agent:', err);
        }
      }

      // Populate membership level data - include all membership level details
      if (member.membershipLevel) {
        try {
          const membershipLevelId = Number(member.membershipLevel);
          if (!isNaN(membershipLevelId)) {
            const membershipLevel = membershipLevelMap.get(membershipLevelId);
            if (membershipLevel) {
              doc.membership_level = doc.membership_level || membershipLevel.name || 'lv0';
              doc.max_orders = doc.max_orders || membershipLevel.order_limit || 30;
              // Include all membership level details for frontend use
              doc.membershipLevel = {
                _id: membershipLevel._id,
                id: membershipLevel.id,
                name: membershipLevel.name,
                icon: membershipLevel.icon,
                recharge_amount: membershipLevel.recharge_amount,
                commission_rate: membershipLevel.commission_rate,
                subordinate_income_commission: membershipLevel.subordinate_income_commission,
                extra_bonus_big_orders: membershipLevel.extra_bonus_big_orders,
                minimum_balance_requirement: membershipLevel.minimum_balance_requirement,
                order_limit: membershipLevel.order_limit,
                withdrawal_times: membershipLevel.withdrawal_times,
                minimum_withdrawal_amount: membershipLevel.minimum_withdrawal_amount,
                maximum_withdrawal_amount: membershipLevel.maximum_withdrawal_amount,
                last_modified: membershipLevel.last_modified,
                created_at: membershipLevel.created_at
              };
            }
          }
        } catch (err) {
          console.warn('Error populating membership level:', err);
        }
      }

      return doc;
    }));

    const enrichedMembers = normalizedMembers.filter(m => m !== null);

    // Ensure response format matches frontend expectations
    res.json({
      data: enrichedMembers || [],
      totalPages: Math.ceil(total / parseInt(limit)),
      currentPage: parseInt(page),
      total: total || 0
    });
  } catch (error) {
    console.error('Error fetching members:', error);
    console.error('Error details:', {
      message: error.message,
      stack: error.stack,
      name: error.name
    });
    res.status(500).json({ 
      message: error.message || 'Failed to fetch members',
      error: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  }
});

router.post('/list', async (req, res) => {
  try {
    const {
      // User fields
      mobile_number,
      password,
      withdrawal_password,
      country_code,
      user_invitation_code,
      role,
      user_status,
      
      // Member fields (rest of the body)
      ...memberData
    } = req.body;

    let newUser = null;
    let newMember = null;
    let agentData = null;

    // ===== STEP 1: Get agent data from invitation code (same logic as user registration) =====
    const invitationCode = user_invitation_code || memberData.invitation_code;
    if (invitationCode && invitationCode.trim() !== '') {
      console.log('📝 Checking invitation code for agent data:', invitationCode);
      
      // Find invitation code in UserInvitationCode table
      const invitationCodeRecord = await UserInvitationCode.findOne({ 
        invitation_code: invitationCode.trim() 
      });

      if (!invitationCodeRecord) {
        console.log('❌ Invitation code not found:', invitationCode);
        return res.status(400).json({ 
          message: 'Invitation code not available. Please check and try again.' 
        });
      }

      console.log('✅ Invitation code found:', invitationCodeRecord);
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

    // ===== STEP 2: Create user if user fields are provided =====
    if (mobile_number && password) {
      try {
        const { applyPassword } = await import('../utils/password.js');
        const crypto = await import('crypto');
        const ALGORITHM = 'aes-256-ctr';
        const PASSWORD_SECRET = process.env.PASSWORD_SECRET || 'default_password_secret_key_123456';
        const KEY = crypto.createHash('sha256').update(PASSWORD_SECRET).digest();
        const IV_LENGTH = 16;

        // Status logic: If user_status is explicitly "Active", use "Active", otherwise use "InActive"
        const finalUserStatus = (user_status === 'Active') ? 'Active' : 'InActive';

        newUser = new User({
          name: memberData.name || '',
          country_code: country_code || '',
          mobile_number: mobile_number.trim(),
          invitation_code: invitationCode ? invitationCode.trim() : '',
          role: role || 'User',
          status: finalUserStatus,
        });

        // Apply password encryption
        applyPassword(newUser, password.trim());

        // Apply withdrawal password encryption
        const withdrawalPwd = withdrawal_password || password;
        newUser.withdrawal_password_hash = crypto.createHash('sha256').update(withdrawalPwd.trim()).digest('hex');
        const iv = crypto.randomBytes(IV_LENGTH);
        const cipher = crypto.createCipheriv(ALGORITHM, KEY, iv);
        const encrypted = Buffer.concat([cipher.update(withdrawalPwd.trim(), 'utf8'), cipher.final()]);
        newUser.withdrawal_password_encrypted = `${iv.toString('hex')}:${encrypted.toString('hex')}`;

        await newUser.save();
        console.log('✅ User created successfully:', {
          id: newUser.id,
          _id: newUser._id,
          mobile_number: newUser.mobile_number,
          status: newUser.status
        });
      } catch (userError) {
        console.error('❌ Error creating user:', userError.message);
        if (userError.code === 11000) {
          return res.status(400).json({ 
            message: 'Phone number already registered' 
          });
        }
        throw userError;
      }
    }

    // ===== STEP 3: Map user_status to member state and create member =====
    // Status logic: If user_status is explicitly "Active", use "normal", otherwise use "disable" (InActive)
    const memberState = (user_status === 'Active') ? 'normal' : 'disable';
    
    // **CRITICAL**: Set reset_task_attempts based on user_status
    // Active → 0 (can generate bookings)
    // InActive → -1 (cannot generate bookings)
    const resetTaskAttempts = (user_status === 'Active') ? 0 : -1;

    // Set member_id to user._id value (as string) if user was created
    const memberIdValue = newUser ? String(newUser._id) : undefined;

    // Create member with state based on user_status and agent data from invitation code
    newMember = new Member({
      ...memberData,
      ...(memberIdValue ? { member_id: memberIdValue } : {}), // Set member_id to user._id value if user was created
      state: memberState,
      reset_task_attempts: resetTaskAttempts, // Set reset_task_attempts based on status
      account_number: memberData.account_number || mobile_number || '',
      // Override agent_account and agent_name with data from invitation code if available
      agent_account: agentData?.agent_account || memberData.agent_account || '',
      agent_name: agentData?.agent_name || memberData.agent_name || '',
      invitation_code: invitationCode ? invitationCode.trim() : (memberData.invitation_code || ''),
    });

    await newMember.save();
    console.log('✅ Member created successfully:', {
      member_id: newMember.member_id,
      account_number: newMember.account_number,
      state: newMember.state,
      agent_account: newMember.agent_account,
      agent_name: newMember.agent_name
    });

    res.status(201).json({
      member: newMember,
      user: newUser
    });
  } catch (error) {
    console.error('❌ Error creating member:', error);
    
    // Rollback: delete user if member creation failed
    if (newUser && newUser._id) {
      try {
        await User.deleteOne({ _id: newUser._id });
        console.log('✅ Rollback: User deleted');
      } catch (rollbackError) {
        console.error('❌ Rollback failed:', rollbackError.message);
      }
    }
    
    res.status(400).json({ message: error.message });
  }
});

router.put('/list/:id', async (req, res) => {
  try {
    // Member uses ObjectId for _id (not Number), but also has member_id field
    // Try to find by member_id first (String), then by _id (ObjectId)
    const idParam = req.params.id;
    let member;
    
    // Try finding by member_id (String) first
    member = await Member.findOne({ member_id: idParam });
    
    // If not found by member_id, try by _id (ObjectId)
    if (!member && mongoose.Types.ObjectId.isValid(idParam)) {
      member = await Member.findById(idParam);
    }
    
    if (!member) return res.status(404).json({ message: 'Member not found' });
    
    // Check if state or status is being changed
    const oldState = member.state;
    const oldStatus = member.status;
    const newState = req.body.state;
    const newStatus = req.body.status;
    
    // Check if reset_task_attempts is explicitly provided in request body
    const resetTaskAttemptsProvided = req.body.reset_task_attempts !== undefined;
    const explicitResetTaskAttempts = req.body.reset_task_attempts;
    
    // Update member with all fields from request body
    Object.assign(member, req.body);
    
    // **CRITICAL**: Update reset_task_attempts if state or status changed
    // BUT: If reset_task_attempts was explicitly provided in request, only override it if state/status actually changed
    // If state changes from 'disable' to 'normal' OR status changes from 'InActive' to 'Active' → set to 0
    // If state changes from 'normal' to 'disable' OR status changes from 'Active' to 'InActive' → set to -1
    const stateChanged = newState !== undefined && newState !== oldState;
    const statusChanged = newStatus !== undefined && newStatus !== oldStatus;
    
    if (stateChanged) {
      // State actually changed - override reset_task_attempts
      member.reset_task_attempts = (newState === 'normal') ? 0 : -1;
    } else if (statusChanged) {
      // Status actually changed - override reset_task_attempts
      member.reset_task_attempts = (newStatus === 'Active') ? 0 : -1;
    } else if (!resetTaskAttemptsProvided && (newState !== undefined || newStatus !== undefined)) {
      // reset_task_attempts was NOT explicitly provided, but state/status was set
      // Ensure reset_task_attempts matches the state/status for consistency
      const effectiveState = newState !== undefined ? newState : member.state;
      const effectiveStatus = newStatus !== undefined ? newStatus : member.status;
      if (effectiveState === 'normal' || effectiveStatus === 'Active') {
        member.reset_task_attempts = 0;
      } else {
        member.reset_task_attempts = -1;
      }
    }
    // If reset_task_attempts was explicitly provided and state/status didn't change, keep the explicit value
    
    await member.save();
    
    res.json(member);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

router.delete('/list/:id', async (req, res) => {
  try {
    // Member uses ObjectId for _id (not Number), but also has member_id field
    // Try to find by member_id first (String), then by _id (ObjectId)
    const idParam = req.params.id;
    let member;
    
    // Try finding by member_id (String) first
    member = await Member.findOne({ member_id: idParam });
    
    // If not found by member_id, try by _id (ObjectId)
    if (!member && mongoose.Types.ObjectId.isValid(idParam)) {
      member = await Member.findById(idParam);
    }
    
    if (!member) return res.status(404).json({ message: 'Member not found' });
    
    await member.deleteOne();
    res.json({ message: 'Member deleted' });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// Activate/Deactivate user endpoint
router.put('/list/:id/toggle-status', async (req, res) => {
  try {
    const idParam = req.params.id;
    let member;
    
    // Try finding by member_id (String) - member_id is now user._id as string
    member = await Member.findOne({ member_id: String(idParam) });
    
    // If not found, try by _id (Number)
    if (!member) {
      const numericId = parseInt(idParam);
      if (!isNaN(numericId)) {
        member = await Member.findById(numericId);
      }
    }
    
    // If still not found, try by member_id without string conversion (fallback)
    if (!member) {
      member = await Member.findOne({ member_id: idParam });
    }
    
    if (!member) {
      return res.status(404).json({ message: 'Member not found' });
    }
    
    // Determine current status and toggle
    // Member state: 'normal' = Active, 'disable' = InActive
    // User status: 'Active' = Active, 'InActive' = InActive
    const isCurrentlyActive = member.state === 'normal';
    const newMemberState = isCurrentlyActive ? 'disable' : 'normal';
    const newUserStatus = isCurrentlyActive ? 'InActive' : 'Active';
    
    // Update member state and reset_task_attempts
    member.state = newMemberState;
    member.status = newUserStatus;
    
    // **CRITICAL**: Set reset_task_attempts based on new status
    // Active → 0 (can generate bookings)
    // InActive → -1 (cannot generate bookings)
    member.reset_task_attempts = isCurrentlyActive ? -1 : 0;
    
    await member.save();
    
    console.log(`✅ Member status toggled: ${isCurrentlyActive ? 'Active→InActive' : 'InActive→Active'}`, {
      member_id: member.member_id,
      new_state: newMemberState,
      new_status: newUserStatus,
      reset_task_attempts: member.reset_task_attempts
    });
    
    // Find and update corresponding user by account_number (mobile_number)
    const user = await User.findOne({ mobile_number: member.account_number });
    if (user) {
      user.status = newUserStatus;
      await user.save();
    }
    
    res.json({
      success: true,
      message: `User ${isCurrentlyActive ? 'deactivated' : 'activated'} successfully`,
      member: member,
      user: user
    });
  } catch (error) {
    console.error('Error toggling user status:', error);
    res.status(400).json({ message: error.message });
  }
});

// Login Records Routes
router.get('/login-record', async (req, res) => {
  try {
    const { page = 1, limit = 10, ...filters } = req.query;
    const query = {};
    
    if (filters.member_id) applyAutoIdFilter(query, 'member_id', filters.member_id);
    if (filters.member_account) query.member_account = new RegExp(filters.member_account, 'i');
    if (filters.ip_address) query.ip_address = filters.ip_address;
    if (filters.state) query.state = filters.state;

    const numericLimit = parseInt(limit, 10) || 10;
    const numericPage = parseInt(page, 10) || 1;

    const records = await LoginRecord.find(query)
      .limit(numericLimit)
      .skip((numericPage - 1) * numericLimit)
      .sort({ login_time: -1, id: -1, _id: -1 })
      .lean();

    // Map records - use id field if available, otherwise use _id
    // _id is now Int32 (Number), convert to string for display
    const mappedRecords = records.map(record => {
      const mapped = {
        ...record,
        id: record.id || (record._id ? String(record._id) : '-'),
        login_time: record.login_time ? new Date(record.login_time).getTime() : Date.now(),
        state: record.state || 'Offline', // Ensure state is always present
      };
      // Remove _id to avoid confusion (keep only id as string)
      delete mapped._id;
      return mapped;
    });
    
    // Debug: Log recent UP login records (phone numbers in member_account)
    if (process.env.NODE_ENV === 'development') {
      const recentRecords = await LoginRecord.find()
        .sort({ login_time: -1 })
        .limit(5)
        .select('_id member_account state login_time')
        .lean();
      const upRecords = recentRecords.filter(r => r.member_account && /^\d+$/.test(r.member_account));
      if (upRecords.length > 0) {
        console.log(`📱 Recent UP login records (last 5):`, upRecords.map(r => ({
          id: r._id,
          account: r.member_account,
          state: r.state,
          time: r.login_time
        })));
      }
    }

    const total = await LoginRecord.countDocuments(query);
    
    // Debug logging for UP login records
    if (process.env.NODE_ENV === 'development') {
      const phoneNumberRecords = records.filter(r => /^\d+$/.test(r.member_account || ''));
      if (phoneNumberRecords.length > 0) {
        console.log(`📱 Found ${phoneNumberRecords.length} UP login record(s) in query results`);
      }
      console.log(`📊 Login Records API: Returning ${mappedRecords.length} records, total: ${total}`);
    }
    
    const response = {
      data: mappedRecords,
      totalPages: Math.ceil(total / numericLimit),
      currentPage: numericPage,
      total
    };
    
    console.log('📤 Login Records Response:', {
      recordCount: mappedRecords.length,
      total: response.total,
      totalPages: response.totalPages,
      currentPage: response.currentPage
    });
    
    res.json(response);
  } catch (error) {
    console.error('Error fetching login records:', error);
    res.status(500).json({ message: error.message });
  }
});

// Create login record
router.post('/login-record', async (req, res) => {
  try {
    const { member_id, member_account, ip_address, nation, area, city, login_time, state } = req.body;
    
    if (!member_id || !member_account) {
      return res.status(400).json({ message: 'member_id and member_account are required' });
    }

    // Validate state value
    let validState = 'Offline';
    if (state && (state === 'Online' || state === 'Offline')) {
      validState = state;
    }

    const record = await LoginRecord.create({
      member_id: String(member_id),
      member_account: String(member_account),
      ip_address: ip_address || '',
      nation: nation || '',
      area: area || '',
      city: city || '',
      login_time: login_time ? new Date(login_time) : new Date(),
      state: validState,
    });

    res.json({
      success: true,
      data: {
        ...record.toObject(),
        id: record.id || String(record._id),
        login_time: record.login_time ? new Date(record.login_time).getTime() : Date.now(),
        state: record.state || 'Offline',
      }
    });
  } catch (error) {
    console.error('Error creating login record:', error);
    res.status(500).json({ message: error.message || 'Failed to create login record' });
  }
});

// Update login record
router.put('/login-record/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { member_id, member_account, ip_address, nation, area, city, login_time, state } = req.body;

    console.log(`📝 Updating login record ${id} with data:`, { member_id, member_account, state, ip_address, nation, area, city, login_time });

    // Try to find by _id (Number) first, then by id field
    let record = await LoginRecord.findById(Number(id) || id);
    if (!record) {
      record = await LoginRecord.findOne({ id: Number(id) || id });
    }

    if (!record) {
      console.log(`❌ Login record not found for id: ${id}`);
      return res.status(404).json({ message: 'Login record not found' });
    }

    console.log(`✅ Found login record:`, { _id: record._id, id: record.id, current_state: record.state });

    // Update fields
    if (member_id !== undefined) record.member_id = String(member_id);
    if (member_account !== undefined) record.member_account = String(member_account);
    if (ip_address !== undefined) record.ip_address = ip_address || '';
    if (nation !== undefined) record.nation = nation || '';
    if (area !== undefined) record.area = area || '';
    if (city !== undefined) record.city = city || '';
    if (login_time !== undefined) record.login_time = new Date(login_time);
    
    // Validate and update state field - ensure it's one of the allowed values
    if (state !== undefined && state !== null && state !== '') {
      const normalizedState = String(state).trim();
      if (normalizedState === 'Online' || normalizedState === 'Offline') {
        record.state = normalizedState;
        console.log(`✅ State updated to: ${normalizedState}`);
      } else {
        console.log(`❌ Invalid state value: ${state} (normalized: ${normalizedState})`);
        return res.status(400).json({ message: `Invalid state value. Must be 'Online' or 'Offline', got: ${state}` });
      }
    } else if (state === undefined || state === null || state === '') {
      // If state is not provided, keep existing state or set default
      if (!record.state) {
        record.state = 'Offline';
        console.log(`⚠️ State not provided, setting default to: Offline`);
      } else {
        console.log(`ℹ️ State not provided, keeping existing: ${record.state}`);
      }
    }

    // Ensure state field exists (set default if missing)
    if (!record.state) {
      record.state = 'Offline';
      console.log(`⚠️ State was missing, setting default to: Offline`);
    }

    console.log(`💾 Saving record with state: ${record.state}`);
    
    // Save the record
    await record.save();
    console.log(`✅ Record saved successfully with state: ${record.state}`);

    // Reload the record to ensure we have the latest data
    const updatedRecord = await LoginRecord.findById(record._id).lean();
    console.log(`✅ Reloaded record state: ${updatedRecord.state}`);

    res.json({
      success: true,
      data: {
        ...updatedRecord,
        id: updatedRecord.id || String(updatedRecord._id),
        login_time: updatedRecord.login_time ? new Date(updatedRecord.login_time).getTime() : Date.now(),
        state: updatedRecord.state || 'Offline', // Ensure state is always returned
      }
    });
  } catch (error) {
    console.error('❌ Error updating login record:', error);
    console.error('Error details:', {
      message: error.message,
      name: error.name,
      code: error.code,
      errors: error.errors,
      stack: error.stack
    });
    res.status(500).json({ 
      message: error.message || 'Failed to update login record',
      error: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  }
});

// Debug endpoint: Check if UP login records exist
router.get('/login-record/debug/up-records', async (req, res) => {
  try {
    // Find records where member_account is a phone number (all digits)
    const upRecords = await LoginRecord.find({
      member_account: { $regex: /^\d+$/ }
    })
      .sort({ login_time: -1 })
      .limit(20)
      .lean();
    
    // Also get total count
    const totalCount = await LoginRecord.countDocuments({
      member_account: { $regex: /^\d+$/ }
    });
    
    // Get all records count for comparison
    const allRecordsCount = await LoginRecord.countDocuments({});
    
    res.json({
      success: true,
      count: upRecords.length,
      totalUpRecords: totalCount,
      allRecordsCount: allRecordsCount,
      records: upRecords.map(r => ({
        id: r._id,
        id_field: r.id,
        member_id: r.member_id,
        member_account: r.member_account,
        state: r.state,
        login_time: r.login_time,
        ip_address: r.ip_address,
        nation: r.nation,
        area: r.area,
        city: r.city
      }))
    });
  } catch (error) {
    console.error('Debug endpoint error:', error);
    res.status(500).json({ success: false, message: error.message, stack: error.stack });
  }
});

// Test endpoint: Verify record insertion
router.get('/login-record/debug/test-insert', async (req, res) => {
  try {
    const testData = {
      member_id: 'TEST_' + Date.now(),
      member_account: '1234567890',
      ip_address: '127.0.0.1',
      state: 'Online',
      login_time: new Date(),
    };
    
    console.log('🧪 Test insert with data:', testData);
    const testRecord = await LoginRecord.create(testData);
    console.log('🧪 Test record created, ID:', testRecord._id);
    
    // Verify
    const verify = await LoginRecord.findById(testRecord._id);
    
    res.json({
      success: true,
      message: 'Test insert successful',
      created: {
        _id: testRecord._id,
        id: testRecord.id,
        member_account: testRecord.member_account,
        state: testRecord.state
      },
      verified: verify ? {
        _id: verify._id,
        member_account: verify.member_account,
        state: verify.state
      } : null
    });
  } catch (error) {
    console.error('Test insert error:', error);
    res.status(500).json({ 
      success: false, 
      message: error.message,
      name: error.name,
      code: error.code,
      stack: error.stack
    });
  }
});

// Delete last N login records
router.delete('/login-record/last/:count', async (req, res) => {
  try {
    const count = parseInt(req.params.count) || 7;
    const records = await LoginRecord.find()
      .sort({ login_time: -1 })
      .limit(count)
      .select('_id');
    
    const ids = records.map(r => r._id);
    const result = await LoginRecord.deleteMany({ _id: { $in: ids } });
    res.json({ message: `Deleted ${result.deletedCount} login records`, deletedCount: result.deletedCount });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Membership Levels Routes
router.get('/membership-level', async (req, res) => {
  try {
    const levels = await MembershipLevel.find().sort({ created_at: -1 });
    res.json({ data: levels });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

router.post('/membership-level', async (req, res) => {
  try {
    const level = new MembershipLevel(req.body);
    await level.save();
    res.status(201).json(level);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

router.put('/membership-level/:id', async (req, res) => {
  try {
    // _id is now Int32 (Number), findByIdAndUpdate accepts number or string
    const level = await MembershipLevel.findByIdAndUpdate(Number(req.params.id) || req.params.id, req.body, { new: true });
    if (!level) return res.status(404).json({ message: 'Level not found' });
    res.json(level);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// Configure multer for icon uploads
const uploadIcon = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
  fileFilter: (req, file, cb) => {
    // Accept only image files
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed'));
    }
  }
});

// Upload membership level icon to GridFS
router.post('/upload-icon', uploadIcon.single('icon'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'No icon file provided' });
    }

    console.log('Uploading membership level icon to GridFS:', {
      filename: req.file.originalname,
      size: req.file.size,
      mimetype: req.file.mimetype
    });

    // Upload to GridFS
    const fileId = await uploadToGridFS(
      req.file.buffer,
      req.file.originalname,
      req.file.mimetype
    );

    // Return the GridFS file ID as the URL (relative path)
    const iconUrl = `/api/members/icon/${fileId}`;

    console.log('Icon uploaded successfully to GridFS:', fileId);

    res.json({
      success: true,
      message: 'Icon uploaded successfully',
      url: iconUrl,
      path: iconUrl,
      iconUrl: iconUrl,
      fileId: fileId
    });
  } catch (error) {
    console.error('Error uploading icon to GridFS:', error);
    res.status(500).json({ 
      message: error.message || 'Failed to process icon upload' 
    });
  }
});

// Serve membership level icons from GridFS (public route)
router.get('/icon/:fileId', async (req, res) => {
  try {
    const { fileId } = req.params;
    
    if (!fileId) {
      return res.status(400).json({ message: 'File ID is required' });
    }

    const { stream, metadata } = await getFileFromGridFS(fileId);
    
    // Set appropriate headers
    res.set('Content-Type', metadata.contentType || 'image/png');
    res.set('Content-Length', metadata.length);
    res.set('Cache-Control', 'public, max-age=31536000'); // Cache for 1 year
    
    // Pipe the file stream to response
    stream.pipe(res);
  } catch (error) {
    console.error('Error serving icon from GridFS:', error);
    if (error.message === 'File not found') {
      return res.status(404).json({ message: 'Icon not found' });
    }
    res.status(500).json({ message: error.message || 'Failed to retrieve icon' });
  }
});

// Member Bank Cards Routes
router.get('/bank-card', async (req, res) => {
  try {
    await ensureSampleBankCards();

    const { page = 1, limit = 10, ...filters } = req.query;
    const numericLimit = parseInt(limit, 10) || 10;
    const numericPage = parseInt(page, 10) || 1;
    
    const query = {};
    if (filters.member_id) {
      applyAutoIdFilter(query, 'member_id', filters.member_id);
    }
    if (filters.member_account) {
      query.member_account = new RegExp(filters.member_account, 'i');
    }
    const cardNumberFilter =
      filters.card_number || filters.bank_card_number || filters.usdt_address;
    if (cardNumberFilter) {
      const regex = new RegExp(
        String(cardNumberFilter).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
        'i'
      );
      query.$or = [
        { bank_card_number: regex },
        { usdt_address: regex },
      ];
    }
    
    const cards = await MemberBankCard.find(query)
      .limit(numericLimit)
      .skip((numericPage - 1) * numericLimit)
      .sort({ created_at: -1, id: -1 });
    
    const total = await MemberBankCard.countDocuments(query);
    res.json({
      data: cards,
      totalPages: Math.ceil(total / numericLimit),
      currentPage: numericPage,
      total
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Member Messages Routes
router.get('/station-letter', async (req, res) => {
  try {
    await ensureSampleMemberMessages();

    const { page = 1, limit = 10, ...filters } = req.query;
    const numericLimit = parseInt(limit, 10) || 10;
    const numericPage = parseInt(page, 10) || 1;
    const query = {};

    const memberIdFilter = filters.user_id || filters.member_id;
    if (memberIdFilter) {
      applyAutoIdFilter(query, 'member_id', memberIdFilter);
    }
    if (filters.member_account) {
      query.member_account = new RegExp(filters.member_account, 'i');
    }
    if (filters.title) {
      query.title = new RegExp(filters.title, 'i');
    }

    const messages = await MemberMessage.find(query)
      .limit(numericLimit)
      .skip((numericPage - 1) * numericLimit)
      .sort({ add_time: -1, id: -1 });
    
    const total = await MemberMessage.countDocuments(query);
    res.json({
      data: messages,
      totalPages: Math.ceil(total / numericLimit),
      currentPage: numericPage,
      total
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// User Inquiries Routes
router.get('/message-board', async (req, res) => {
  try {
    await ensureSampleUserInquiries();

    const { page = 1, limit = 10, status, ...filters } = req.query;
    const numericLimit = parseInt(limit, 10) || 10;
    const numericPage = parseInt(page, 10) || 1;
    const query = {};

    if (filters.user_id) {
      applyAutoIdFilter(query, 'user_id', filters.user_id);
    }
    if (filters.member_account) {
      query.member_account = new RegExp(filters.member_account, 'i');
    }
    
    // Filter by reply status
    if (status === 'pending') {
      query.$or = [
        { reply: { $exists: false } },
        { reply: null },
        { reply: '' }
      ];
    } else if (status === 'replied') {
      query.reply = { $exists: true, $ne: '', $ne: null };
    }

    const inquiries = await UserInquiry.find(query)
      .limit(numericLimit)
      .skip((numericPage - 1) * numericLimit)
      .sort({ add_time: -1, id: -1 });
    
    const total = await UserInquiry.countDocuments(query);
    res.json({
      data: inquiries,
      totalPages: Math.ceil(total / numericLimit),
      currentPage: numericPage,
      total
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Update user inquiry (reply)
router.put('/message-board/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { reply } = req.body;
    
    const inquiry = await UserInquiry.findById(Number(id) || id);
    if (!inquiry) {
      return res.status(404).json({ message: 'Inquiry not found' });
    }
    
    inquiry.reply = reply;
    inquiry.reply_time = new Date();
    await inquiry.save();
    
    res.json(inquiry);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Migration endpoint to update existing members with new fields
router.post('/migrate-new-fields', async (req, res) => {
  try {
    // Update all existing members with default values for new fields
    // Only update if the fields don't exist or are null/undefined
    const result = await Member.updateMany(
      {
        $or: [
          { trialbonusamount: { $exists: false } },
          { trialbonusamount: null },
          { usermode: { $exists: false } },
          { usermode: null },
          { creditscore: { $exists: false } },
          { creditscore: null }
        ]
      },
      {
        $set: {
          trialbonusamount: 10000,
          usermode: 'Trial',
          creditscore: 100
        }
      }
    );

    // Verify the update
    const membersWithoutFields = await Member.countDocuments({
      $or: [
        { trialbonusamount: { $exists: false } },
        { trialbonusamount: null },
        { usermode: { $exists: false } },
        { usermode: null },
        { creditscore: { $exists: false } },
        { creditscore: null }
      ]
    });

    res.json({
      success: true,
      message: 'Migration completed successfully',
      matched: result.matchedCount,
      modified: result.modifiedCount,
      remaining: membersWithoutFields
    });
  } catch (error) {
    console.error('❌ Migration failed:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Migration failed'
    });
  }
});

// Reset Task endpoint - Complex logic for resetting member tasks
router.post('/reset-task/:memberId', async (req, res) => {
  try {
    const { memberId } = req.params;
    
    // Find member by member_id or _id
    let member = await Member.findOne({ member_id: memberId });
    if (!member && mongoose.Types.ObjectId.isValid(memberId)) {
      member = await Member.findById(memberId);
    }
    
    if (!member) {
      return res.status(404).json({ 
        success: false, 
        message: 'Member not found' 
      });
    }

    // Get membership level details for order_limit
    // Prefer MembershipLevel.order_limit from DB for this member's level
    let orderLimit = 30; // sensible default
    const MembershipLevelModel = mongoose.model('MembershipLevel');

    // Try by numeric membershipLevel reference first
    if (member.membershipLevel) {
      const membershipLevel = await MembershipLevelModel.findOne({ _id: member.membershipLevel });
      if (membershipLevel && typeof membershipLevel.order_limit === 'number') {
        orderLimit = membershipLevel.order_limit;
      }
    }

    // If still default, try by string membership_level name (e.g. 'lv0')
    if (orderLimit === 30 && member.membership_level) {
      const membershipLevelByName = await MembershipLevelModel.findOne({ name: member.membership_level });
      if (membershipLevelByName && typeof membershipLevelByName.order_limit === 'number') {
        orderLimit = membershipLevelByName.order_limit;
      }
    }

    // Final fallback to member.max_orders if explicitly set and non-zero
    if (member.max_orders && member.max_orders > 0) {
      orderLimit = member.max_orders;
    }

    const resetTaskAttempts = member.reset_task_attempts || 0;
    const maxResetAttempts = 2;

    // Check if reset_task_attempts is already at max (2)
    if (resetTaskAttempts >= maxResetAttempts) {
      // Get today's date range (start and end of day)
      const startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);
      const endOfDay = new Date();
      endOfDay.setHours(23, 59, 59, 999);

      // Check commodity_orders for pending records for current date
      const CommodityOrder = mongoose.model('CommodityOrder');
      const userId = String(member.member_id || member._id);
      
      const pendingOrdersToday = await CommodityOrder.find({
        user_id: userId,
        state: 'Pending',
        created_at: { $gte: startOfDay, $lte: endOfDay }
      });

      if (pendingOrdersToday.length > 0) {
        // Have pending data for current date - inform admin
        return res.status(400).json({
          success: false,
          message: `Cannot reset task. Member has ${pendingOrdersToday.length} pending order(s) for today (matching 1 set order_limit of ${orderLimit} for this member).`,
          data: {
            pendingCount: pendingOrdersToday.length,
            orderLimit: orderLimit,
            resetTaskAttempts: resetTaskAttempts
          }
        });
      }

      // No pending data for current date - check total booking count
      const totalBookings = await CommodityOrder.countDocuments({
        user_id: userId
      });

      const userMode = member.usermode || 'Trial';
      const maxSets = userMode === 'Trial' ? 1 : 3;
      const totalMaxBookings = orderLimit * maxSets;

      if (totalBookings < totalMaxBookings) {
        // Generate bookings for next set
        const completedSets = Math.floor(totalBookings / orderLimit);
        const nextSet = completedSets + 1;
        
        if (nextSet <= maxSets) {
          // Generate bookings (this will be handled by the booking generation endpoint)
          // Update reset_task_attempts to match the set number
          const newResetTaskAttempts = completedSets;
          
          member.reset_task_attempts = newResetTaskAttempts;
          member.number_of_orders = 0; // Reset to 0
          await member.save();

          return res.json({
            success: true,
            message: `Task reset successfully. ${completedSets} set(s) completed. Member can now proceed with set ${nextSet}.`,
            needsBookingGeneration: true,
            data: {
              completedSets: completedSets,
              nextSet: nextSet,
              reset_task_attempts: newResetTaskAttempts,
              number_of_orders: 0,
              totalBookings: totalBookings,
              orderLimit: orderLimit
            }
          });
        }
      }

      // All 3 sets completed or other edge case
      return res.status(400).json({
        success: false,
        message: `Cannot reset task. Member has completed maximum sets (${maxSets}) or reached limit.`,
        data: {
          totalBookings: totalBookings,
          completedSets: Math.floor(totalBookings / orderLimit),
          resetTaskAttempts: resetTaskAttempts
        }
      });
    }

    // reset_task_attempts < maxResetAttempts: Check wallet balance and increment
    // Get user mode
    const userMode = member.usermode || 'Trial';
    
    // Get default trial bonus from system settings
    const SystemSettings = mongoose.model('SystemSettings');
    const defaultTrialBonusSetting = await SystemSettings.findOne({ setting_key: 'default_trial_bonus' }).lean();
    const defaultTrialBonus = defaultTrialBonusSetting ? parseFloat(defaultTrialBonusSetting.setting_value) : 100;

    // Check wallet balance before allowing reset
    if (member.wallet_balance < defaultTrialBonus) {
      return res.status(400).json({
        success: false,
        message: `Cannot reset task. Minimum wallet balance of ${defaultTrialBonus} required to generate bookings. Current balance: ${member.wallet_balance}. User Type: ${userMode}`,
        data: {
          userMode: userMode,
          resetTaskAttempts: resetTaskAttempts,
          walletBalance: member.wallet_balance,
          requiredBalance: defaultTrialBonus
        }
      });
    }

    member.reset_task_attempts = resetTaskAttempts + 1;
    member.number_of_orders = 0; // Reset to 0
    await member.save();

    return res.json({
      success: true,
      message: `Task reset successfully for ${userMode} user.`,
      needsBookingGeneration: true,
      data: {
        userMode: userMode,
        reset_task_attempts: member.reset_task_attempts,
        number_of_orders: member.number_of_orders,
        member_id: member.member_id || member._id,
        requiredSets: userMode === 'Trial' ? 1 : 3,
        orderLimit: orderLimit
      }
    });
  } catch (error) {
    console.error('Error resetting task:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to reset task',
      error: error.message
    });
  }
});

// User Invitation Codes Routes
router.get('/invitation-code', async (req, res) => {
  try {
    await ensureSampleInvitationCodes();

    const { page = 1, limit = 10, ...filters } = req.query;
    const query = {};
    
    if (filters.user_id) query.user_id = filters.user_id;
    if (filters.invitation_code) query.invitation_code = new RegExp(filters.invitation_code, 'i');
    if (filters.usage_status) {
      const statusMap = { 'Used': 'used', 'Unused': 'unused' };
      query.usage_status = statusMap[filters.usage_status] || filters.usage_status.toLowerCase();
    }
    
    const numericLimit = parseInt(limit, 10) || 10;
    const numericPage = parseInt(page, 10) || 1;

    const codes = await UserInvitationCode.find(query)
      .limit(numericLimit)
      .skip((numericPage - 1) * numericLimit)
      .sort({ created_at: -1 });
    
    // Map records - use id field if available, otherwise use _id
    const mappedCodes = codes.map(code => ({
      ...code.toObject(),
      id: code.id || (code._id ? String(code._id) : '-'), // _id is now Int32
    }));
    
    const total = await UserInvitationCode.countDocuments(query);
    res.json({
      data: mappedCodes,
      totalPages: Math.ceil(total / numericLimit),
      currentPage: numericPage,
      total
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Generate random invitation code
const generateInvitationCode = () => {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
};

router.post('/invitation-code', async (req, res) => {
  try {
    const { user_id, count } = req.body;
    
    if (!user_id) {
      return res.status(400).json({ message: 'User ID is required' });
    }
    
    const codeCount = parseInt(count) || 1;
    if (codeCount < 1 || codeCount > 100) {
      return res.status(400).json({ message: 'Count must be between 1 and 100' });
    }
    
    const createdCodes = [];
    
    for (let i = 0; i < codeCount; i++) {
      let invitationCode;
      let isUnique = false;
      let attempts = 0;
      
      // Ensure code is unique
      while (!isUnique && attempts < 10) {
        invitationCode = generateInvitationCode();
        const existing = await UserInvitationCode.findOne({ invitation_code: invitationCode });
        if (!existing) {
          isUnique = true;
        }
        attempts++;
      }
      
      if (!isUnique) {
        return res.status(500).json({ message: 'Failed to generate unique invitation code after multiple attempts' });
      }
      
      const newCode = new UserInvitationCode({
        user_id: String(user_id),
        invitation_code: invitationCode,
        usage_status: 'unused',
        add_time: new Date(),
      });
      
      await newCode.save();
      createdCodes.push(newCode);
    }
    
    res.status(201).json({ 
      message: `Successfully created ${createdCodes.length} invitation code(s)`,
      data: createdCodes.map(code => ({
        ...code.toObject(),
        id: code.id || (code._id ? String(code._id) : '-'), // _id is now Int32
      }))
    });
  } catch (error) {
    console.error('Error creating invitation codes:', error);
    res.status(500).json({ message: error.message });
  }
});

// Exclusive Orders Routes
router.get('/exclusive-order', async (req, res) => {
  try {
    console.log('GET /exclusive-order - Query params:', req.query);
    const { page = 1, limit = 10, member_id, ...filters } = req.query;
    const query = {};
    
    if (member_id) {
      query.member_id = String(member_id);
    }
    
    if (filters.id) {
      applyAutoIdFilter(query, 'id', filters.id);
    }
    
    if (filters.status) {
      query.status = filters.status;
    }
    
    const numericLimit = parseInt(limit, 10) || 10;
    const numericPage = parseInt(page, 10) || 1;
    
    console.log('Query:', query);
    const orders = await ExclusiveOrder.find(query)
      .limit(numericLimit)
      .skip((numericPage - 1) * numericLimit)
      .sort({ created_at: -1 })
      .lean();
    
    console.log('Found orders:', orders.length);
    
    const mappedOrders = orders.map(order => ({
      ...order,
      id: order.id || (order._id ? String(order._id) : '-'),
    }));
    
    const total = await ExclusiveOrder.countDocuments(query);
    
    res.json({
      data: mappedOrders,
      totalPages: Math.ceil(total / numericLimit),
      currentPage: numericPage,
      total
    });
  } catch (error) {
    console.error('Error fetching exclusive orders:', error);
    console.error('Error stack:', error.stack);
    res.status(500).json({ message: error.message });
  }
});

router.post('/exclusive-order', async (req, res) => {
  try {
    console.log('POST /exclusive-order - Request received:', req.body);
    const { member_id, member_account, special_product_id, start_singular, commodity_price, product_type } = req.body;
    
    if (!member_id || !special_product_id || !start_singular || !commodity_price) {
      console.log('Missing required fields:', { member_id, special_product_id, start_singular, commodity_price });
      return res.status(400).json({ message: 'Missing required fields: member_id, special_product_id, start_singular, commodity_price' });
    }
    
    const newOrder = new ExclusiveOrder({
      member_id: String(member_id),
      member_account: member_account || '',
      special_product_id: Number(special_product_id),
      start_singular: Number(start_singular),
      commodity_price: Number(commodity_price),
      product_type: product_type || '',
      status: 'Pending',
      created_at: new Date(),
      updated_at: new Date()
    });
    
    console.log('Saving exclusive order:', newOrder);
    await newOrder.save();
    console.log('Exclusive order saved successfully:', newOrder._id, newOrder.id);
    
    // Check if bookings already exist for this member and update the booking at start_singular position
    await updateBookingForExclusiveOrder(String(member_id), Number(start_singular), newOrder);
    
    res.status(201).json({
      message: 'Exclusive order created successfully',
      data: {
        ...newOrder.toObject(),
        id: newOrder.id || (newOrder._id ? String(newOrder._id) : '-'),
      }
    });
  } catch (error) {
    console.error('Error creating exclusive order:', error);
    console.error('Error stack:', error.stack);
    res.status(500).json({ message: error.message });
  }
});

router.put('/exclusive-order/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { member_id, member_account, special_product_id, start_singular, commodity_price, product_type, status } = req.body;
    
    // Try to find by id (Number) or _id
    const orderId = isNaN(Number(id)) ? id : Number(id);
    const order = await ExclusiveOrder.findOne({ $or: [{ id: orderId }, { _id: orderId }] });
    
    if (!order) {
      return res.status(404).json({ message: 'Exclusive order not found' });
    }
    
    const oldStartSingular = order.start_singular;
    const oldMemberId = order.member_id;
    
    if (member_id !== undefined) order.member_id = String(member_id);
    if (member_account !== undefined) order.member_account = member_account;
    if (special_product_id !== undefined) order.special_product_id = Number(special_product_id);
    if (start_singular !== undefined) order.start_singular = Number(start_singular);
    if (commodity_price !== undefined) order.commodity_price = Number(commodity_price);
    if (product_type !== undefined) order.product_type = product_type;
    if (status !== undefined) order.status = status;
    order.updated_at = new Date();
    
    await order.save();
    
    // If start_singular or member_id changed, update the booking
    const targetMemberId = member_id !== undefined ? String(member_id) : oldMemberId;
    const targetStartSingular = start_singular !== undefined ? Number(start_singular) : oldStartSingular;
    
    // Update booking for the exclusive order
    await updateBookingForExclusiveOrder(targetMemberId, targetStartSingular, order);
    
    res.json({
      message: 'Exclusive order updated successfully',
      data: {
        ...order.toObject(),
        id: order.id || (order._id ? String(order._id) : '-'),
      }
    });
  } catch (error) {
    console.error('Error updating exclusive order:', error);
    res.status(500).json({ message: error.message });
  }
});

router.delete('/exclusive-order/:id', async (req, res) => {
  try {
    const { id } = req.params;
    
    // Try to find by id (Number) or _id
    const orderId = isNaN(Number(id)) ? id : Number(id);
    const order = await ExclusiveOrder.findOne({ $or: [{ id: orderId }, { _id: orderId }] });
    
    if (!order) {
      return res.status(404).json({ message: 'Exclusive order not found' });
    }
    
    await ExclusiveOrder.deleteOne({ _id: order._id });
    
    res.json({ message: 'Exclusive order deleted successfully' });
  } catch (error) {
    console.error('Error deleting exclusive order:', error);
    res.status(500).json({ message: error.message });
  }
});

export default router;

