import express from 'express';
import mongoose from 'mongoose';
import multer from 'multer';
import { authenticate } from '../middleware/auth.js';
import Member from '../models/Member.js';
import LoginRecord from '../models/LoginRecord.js';
import MembershipLevel from '../models/MembershipLevel.js';
import MemberBankCard from '../models/MemberBankCard.js';
import MemberMessage from '../models/MemberMessage.js';
import UserInquiry from '../models/UserInquiry.js';
import UserInvitationCode from '../models/UserInvitationCode.js';
import Administrator from '../models/Administrator.js';
import { applyAutoIdFilter } from '../utils/autoId.js';
import { uploadToGridFS, getFileFromGridFS } from '../utils/gridfs.js';

const router = express.Router();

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
      membershipLevelIds.length > 0 ? MembershipLevel.find({ _id: { $in: membershipLevelIds } }).select('_id name order_limit').lean().catch(() => []) : []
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
          // Find members with matching member_id (user_id from invitation code)
          const referrerMembers = await Member.find({
            member_id: { $in: userIds }
          }).select('member_id account_number agent_name').lean();
          
          // Create map: invitation_code -> {account_number, agent_name}
          invitationCodeRecords.forEach(ic => {
            const referrerMember = referrerMembers.find(rm => rm.member_id === ic.user_id);
            if (referrerMember) {
              invitationCodeMap.set(ic.invitation_code, {
                account_number: referrerMember.account_number || '',
                agent_name: referrerMember.agent_name || ''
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
      
      // Handle _id - Member uses ObjectId by default, convert to string for frontend
      const memberId = member._id ? String(member._id) : '';
      
      const doc = { 
        ...member,
        // Ensure id field exists for frontend compatibility
        id: memberId || member.id || '',
        // Ensure _id is also available as string
        _id: memberId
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

      // Populate membership level data
      if (member.membershipLevel) {
        try {
          const membershipLevelId = Number(member.membershipLevel);
          if (!isNaN(membershipLevelId)) {
            const membershipLevel = membershipLevelMap.get(membershipLevelId);
            if (membershipLevel) {
              doc.membership_level = doc.membership_level || membershipLevel.name || 'lv0';
              doc.max_orders = doc.max_orders || membershipLevel.order_limit || 30;
              doc.membershipLevel = membershipLevel;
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
    const member = new Member(req.body);
    await member.save();
    res.status(201).json(member);
  } catch (error) {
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
    
    // Update member
    Object.assign(member, req.body);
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

// Login Records Routes
router.get('/login-record', async (req, res) => {
  try {
    const { page = 1, limit = 10, ...filters } = req.query;
    const query = {};
    
    if (filters.member_id) applyAutoIdFilter(query, 'member_id', filters.member_id);
    if (filters.member_account) query.member_account = new RegExp(filters.member_account, 'i');
    if (filters.ip_address) query.ip_address = filters.ip_address;

    const numericLimit = parseInt(limit, 10) || 10;
    const numericPage = parseInt(page, 10) || 1;

    const records = await LoginRecord.find(query)
      .limit(numericLimit)
      .skip((numericPage - 1) * numericLimit)
      .sort({ login_time: -1, id: -1, _id: -1 })
      .lean();

    // Map records - use id field if available, otherwise use _id
    // _id is now Int32 (Number), convert to string for display
    const mappedRecords = records.map(record => ({
      ...record,
      id: record.id || (record._id ? String(record._id) : '-'),
      login_time: record.login_time ? new Date(record.login_time).getTime() : Date.now(),
    }));

    const total = await LoginRecord.countDocuments(query);
    res.json({
      data: mappedRecords,
      totalPages: Math.ceil(total / numericLimit),
      currentPage: numericPage,
      total
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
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

    const { page = 1, limit = 10, ...filters } = req.query;
    const numericLimit = parseInt(limit, 10) || 10;
    const numericPage = parseInt(page, 10) || 1;
    const query = {};

    if (filters.user_id) {
      applyAutoIdFilter(query, 'user_id', filters.user_id);
    }
    if (filters.member_account) {
      query.member_account = new RegExp(filters.member_account, 'i');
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

export default router;

