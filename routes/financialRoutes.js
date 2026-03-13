import express from 'express';
import { authenticate } from '../middleware/auth.js';
import FinancialDetail from '../models/FinancialDetail.js';
import FinancialDetailsType from '../models/FinancialDetailsType.js';
import FreezeDetail from '../models/FreezeDetail.js';
import RechargeManagement from '../models/RechargeManagement.js';
import WithdrawalManagement from '../models/WithdrawalManagement.js';
import ChannelManagement from '../models/ChannelManagement.js';
import Member from '../models/Member.js';
import { applyAutoIdFilter } from '../utils/autoId.js';

const router = express.Router();
router.use(authenticate);

// GET /api/financial/types - Get financial detail types with filtering and pagination
// If no page/limit params, returns all active types (for dropdown)
router.get('/types', async (req, res) => {
  try {
    if (!FinancialDetailsType) {
      console.error('❌ FinancialDetailsType model not available');
      return res.status(500).json({
        message: 'FinancialDetailsType model not loaded',
        data: [],
        total: 0
      });
    }

    const { page, limit, ...filters } = req.query;
    const query = {};
    
    // Filter by ID
    if (filters.id) {
      applyAutoIdFilter(query, 'id', filters.id);
    }
    
    // Filter by name (partial match)
    if (filters.name) {
      query.$or = [
        { name: new RegExp(filters.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') },
        { display_name: new RegExp(filters.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') }
      ];
    }
    
    // Filter by category
    if (filters.category) {
      query.category = filters.category;
    }
    
    // If no pagination params, return all active types (for dropdown)
    if (!page && !limit) {
      query.is_active = true;
      const types = await FinancialDetailsType.find(query)
        .sort({ sort_order: 1, display_name: 1 })
        .lean();
      
      return res.json({
        data: types.map(type => ({
          id: type.id,
          name: type.name,
          display_name: type.display_name,
          category: type.category
        }))
      });
    }
    
    // Pagination mode (for list page)
    const numericLimit = parseInt(limit, 10) || 10;
    const numericPage = parseInt(page, 10) || 1;
    
    // Fetch types
    const types = await FinancialDetailsType.find(query)
      .limit(numericLimit)
      .skip((numericPage - 1) * numericLimit)
      .sort({ sort_order: 1, display_name: 1 })
      .lean();
    
    const total = await FinancialDetailsType.countDocuments(query);
    
    res.json({
      data: types.map(type => ({
        id: type.id,
        name: type.name,
        display_name: type.display_name,
        category: type.category,
        is_active: type.is_active,
        sort_order: type.sort_order,
        created_at: type.created_at,
        updated_at: type.updated_at
      })),
      totalPages: Math.ceil(total / numericLimit),
      currentPage: numericPage,
      total
    });
  } catch (error) {
    console.error('❌ Error fetching financial detail types:', error);
    console.error('Error stack:', error.stack);
    res.status(500).json({
      message: error.message || 'Failed to fetch financial detail types',
      data: [],
      total: 0
    });
  }
});

// POST /api/financial/types - Create a new financial detail type
router.post('/types', async (req, res) => {
  try {
    if (!FinancialDetailsType) {
      return res.status(500).json({ message: 'FinancialDetailsType model not loaded' });
    }
    
    const type = new FinancialDetailsType(req.body);
    await type.save();
    
    res.json({
      data: {
        id: type.id,
        name: type.name,
        display_name: type.display_name,
        category: type.category,
        is_active: type.is_active,
        sort_order: type.sort_order
      },
      message: 'Financial detail type created successfully'
    });
  } catch (error) {
    console.error('Error creating financial detail type:', error);
    res.status(400).json({
      message: error.message || 'Failed to create financial detail type'
    });
  }
});

// PUT /api/financial/types/:id - Update a financial detail type
router.put('/types/:id', async (req, res) => {
  try {
    if (!FinancialDetailsType) {
      return res.status(500).json({ message: 'FinancialDetailsType model not loaded' });
    }
    
    const { id } = req.params;
    const numericId = parseInt(id, 10);
    
    let type = null;
    if (!isNaN(numericId)) {
      type = await FinancialDetailsType.findOne({ id: numericId });
      if (!type) {
        type = await FinancialDetailsType.findById(numericId);
      }
    }
    
    if (!type) {
      return res.status(404).json({ message: 'Financial detail type not found' });
    }
    
    // Update fields
    Object.keys(req.body).forEach(key => {
      if (req.body[key] !== undefined) {
        type[key] = req.body[key];
      }
    });
    
    await type.save();
    
    res.json({
      data: {
        id: type.id,
        name: type.name,
        display_name: type.display_name,
        category: type.category,
        is_active: type.is_active,
        sort_order: type.sort_order
      },
      message: 'Financial detail type updated successfully'
    });
  } catch (error) {
    console.error('Error updating financial detail type:', error);
    res.status(400).json({
      message: error.message || 'Failed to update financial detail type'
    });
  }
});

// DELETE /api/financial/types/:id - Delete a financial detail type
router.delete('/types/:id', async (req, res) => {
  try {
    if (!FinancialDetailsType) {
      return res.status(500).json({ message: 'FinancialDetailsType model not loaded' });
    }
    
    const { id } = req.params;
    const numericId = parseInt(id, 10);
    
    let type = null;
    if (!isNaN(numericId)) {
      type = await FinancialDetailsType.findOne({ id: numericId });
      if (!type) {
        type = await FinancialDetailsType.findById(numericId);
      }
    }
    
    if (!type) {
      return res.status(404).json({ message: 'Financial detail type not found' });
    }
    
    await FinancialDetailsType.deleteOne({ _id: type._id });
    
    res.json({ message: 'Financial detail type deleted successfully' });
  } catch (error) {
    console.error('Error deleting financial detail type:', error);
    res.status(500).json({
      message: error.message || 'Failed to delete financial detail type'
    });
  }
});

// Helper function to get default member context for sample data
const getDefaultMemberContext = async () => {
  const fallbackMember = await Member.findOne().sort({ created_at: 1 }).lean();
  return {
    memberId: fallbackMember?.member_id || '1001',
    memberAccount: fallbackMember?.account_number || fallbackMember?.member_account || 'MEHDI1',
  };
};

// Ensure sample financial detail records exist
const ensureSampleFinancialDetails = async () => {
  const existingCount = await FinancialDetail.estimatedDocumentCount();
  if (existingCount > 0) return;

  const { memberId, memberAccount } = await getDefaultMemberContext();
  const now = new Date();
  
  // Create sample records with different types and amounts
  const sampleRecords = [
    {
      user_id: memberId,
      member_account: memberAccount,
      changes_in_funds: 5000,
      balance_after_change: 12100,
      type: 'Recharge',
      time: new Date(now.getTime() - 2 * 24 * 3600 * 1000), // 2 days ago
    },
    {
      user_id: memberId,
      member_account: memberAccount,
      changes_in_funds: 320,
      balance_after_change: 12420,
      type: 'Commission',
      time: new Date(now.getTime() - 1 * 24 * 3600 * 1000), // 1 day ago
    },
    {
      user_id: memberId,
      member_account: memberAccount,
      changes_in_funds: -1200,
      balance_after_change: 11220,
      type: 'Withdrawal',
      time: new Date(now.getTime() - 18 * 3600 * 1000), // 18 hours ago
    },
    {
      user_id: memberId,
      member_account: memberAccount,
      changes_in_funds: 1500,
      balance_after_change: 12720,
      type: 'Task Reward',
      time: new Date(now.getTime() - 12 * 3600 * 1000), // 12 hours ago
    },
    {
      user_id: memberId,
      member_account: memberAccount,
      changes_in_funds: -500,
      balance_after_change: 12220,
      type: 'Freeze',
      time: new Date(now.getTime() - 6 * 3600 * 1000), // 6 hours ago
    },
    {
      user_id: memberId,
      member_account: memberAccount,
      changes_in_funds: 500,
      balance_after_change: 12720,
      type: 'Unfreeze',
      time: new Date(now.getTime() - 3 * 3600 * 1000), // 3 hours ago
    },
    {
      user_id: memberId,
      member_account: 'ALPHA2',
      changes_in_funds: 800,
      balance_after_change: 2900,
      type: 'Recharge',
      time: new Date(now.getTime() - 1 * 24 * 3600 * 1000),
    },
    {
      user_id: '1002',
      member_account: 'ALPHA2',
      changes_in_funds: -300,
      balance_after_change: 2600,
      type: 'Withdrawal',
      time: new Date(now.getTime() - 12 * 3600 * 1000),
    },
    {
      user_id: memberId,
      member_account: 'SOFIA',
      changes_in_funds: 2500,
      balance_after_change: 10720,
      type: 'Recharge',
      time: new Date(now.getTime() - 8 * 3600 * 1000),
    },
    {
      user_id: '1003',
      member_account: 'SOFIA',
      changes_in_funds: 450,
      balance_after_change: 11170,
      type: 'Commission',
      time: new Date(now.getTime() - 4 * 3600 * 1000),
    },
  ];

  // Insert records one by one to ensure auto-increment works correctly
  for (const recordData of sampleRecords) {
    const record = new FinancialDetail(recordData);
    await record.save();
  }
  
  console.log(`✅ Created ${sampleRecords.length} sample financial detail records`);
};

// GET /api/financial/detail - Get financial detail records with filtering and pagination
router.get('/detail', async (req, res) => {
  try {
    console.log('📥 Financial detail request received:', {
      query: req.query,
      page: req.query.page,
      limit: req.query.limit
    });
    
    // Ensure sample data exists if collection is empty (non-blocking)
    ensureSampleFinancialDetails().catch(err => {
      console.warn('⚠️ Warning: Could not ensure sample data:', err.message);
    });
    
    const { page = 1, limit = 10, ...filters } = req.query;
    const query = {};
    
    // Apply ID filter (supports both id and _id)
    if (filters.id) {
      applyAutoIdFilter(query, 'id', filters.id);
    }
    
    // Filter by user_id
    if (filters.user_id) {
      applyAutoIdFilter(query, 'user_id', filters.user_id);
    }
    
    // Filter by member_account (partial match)
    if (filters.memberAccount || filters.member_account) {
      const accountValue = filters.memberAccount || filters.member_account;
      query.member_account = new RegExp(accountValue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    }
    
    // Filter by type
    if (filters.type && filters.type !== 'all') {
      query.type = filters.type;
    }
    
    // Filter by date range (time field) - support both startDate/endDate and start_date/end_date
    const startDate = filters.startDate || filters.start_date;
    const endDate = filters.endDate || filters.end_date;
    
    if (startDate || endDate) {
      query.time = {};
      if (startDate) {
        query.time.$gte = new Date(startDate);
      }
      if (endDate) {
        const endDateObj = new Date(endDate);
        endDateObj.setHours(23, 59, 59, 999);
        query.time.$lte = endDateObj;
      }
    }
    
    // Pagination
    const numericLimit = parseInt(limit, 10) || 10;
    const numericPage = parseInt(page, 10) || 1;
    
    // Fetch records with error handling
    let records = [];
    let total = 0;
    
    try {
      records = await FinancialDetail.find(query)
        .limit(numericLimit)
        .skip((numericPage - 1) * numericLimit)
        .sort({ time: -1, id: -1 })
        .lean();
      
      total = await FinancialDetail.countDocuments(query);
    } catch (dbError) {
      console.error('❌ Database query error:', dbError);
      throw new Error('Database query failed: ' + dbError.message);
    }
    
    // Transform data to match frontend expectations
    const transformedData = records.map(record => {
      // Handle null/undefined values safely
      return {
        id: record.id || record._id || null,
        userId: record.user_id || null,
        memberAccount: record.member_account || null,
        changesInFunds: record.changes_in_funds || 0,
        balanceAfterChange: record.balance_after_change || 0,
        type: record.type || '',
        time: record.time || record.created_at || null
      };
    });
    
    console.log(`✅ Financial details fetched: ${records.length} records, total: ${total}`);
    
    res.json({
      data: transformedData,
      totalPages: Math.ceil(total / numericLimit),
      currentPage: numericPage,
      total
    });
  } catch (error) {
    console.error('❌ Error fetching financial details:', error);
    console.error('Error stack:', error.stack);
    const statusCode = error.statusCode || 500;
    res.status(statusCode).json({
      message: error.message || 'Failed to fetch financial details',
      data: [],
      total: 0,
      error: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  }
});

// Helper function to ensure sample freeze detail records exist
const ensureSampleFreezeDetails = async () => {
  const existingCount = await FreezeDetail.estimatedDocumentCount();
  if (existingCount > 0) return;

  const { memberId, memberAccount } = await getDefaultMemberContext();
  const now = new Date();
  
  // Create sample freeze detail records matching the image structure
  const sampleRecords = [
    {
      user_id: memberId,
      member_account: memberAccount || 'ramos123',
      changes_in_funds: 812.00,
      frozen_balance: 812.00,
      type: 'Withdrawal frozen',
      time: new Date(now.getTime() - 2 * 3600 * 1000), // 2 hours ago
    },
    {
      user_id: memberId,
      member_account: memberAccount || 'ramos123',
      changes_in_funds: -805.00,
      frozen_balance: 0.00,
      type: 'Refusal to withdraw funds',
      time: new Date(now.getTime() - 3 * 3600 * 1000), // 3 hours ago
    },
    {
      user_id: memberId,
      member_account: 'ramos123',
      changes_in_funds: 10800.00,
      frozen_balance: 10800.00,
      type: 'Withdrawal frozen',
      time: new Date(now.getTime() - 4 * 3600 * 1000), // 4 hours ago
    },
    {
      user_id: memberId,
      member_account: memberAccount || 'ALPHA2',
      changes_in_funds: 500.00,
      frozen_balance: 500.00,
      type: 'Withdrawal frozen',
      time: new Date(now.getTime() - 5 * 3600 * 1000), // 5 hours ago
    },
    {
      user_id: '1002',
      member_account: 'SOFIA',
      changes_in_funds: 1200.00,
      frozen_balance: 1200.00,
      type: 'Withdrawal frozen',
      time: new Date(now.getTime() - 6 * 3600 * 1000), // 6 hours ago
    },
  ];

  // Insert records one by one to ensure auto-increment works correctly
  for (const recordData of sampleRecords) {
    const record = new FreezeDetail(recordData);
    await record.save();
  }
  
  console.log(`✅ Created ${sampleRecords.length} sample freeze detail records`);
};

// GET /api/financial/freeze-details - Get freeze detail records with filtering and pagination
router.get('/freeze-details', async (req, res) => {
  try {
    console.log('📥 Freeze details request received:', {
      query: req.query,
      page: req.query.page,
      limit: req.query.limit
    });
    
    // Ensure sample data exists if collection is empty (non-blocking)
    ensureSampleFreezeDetails().catch(err => {
      console.warn('⚠️ Warning: Could not ensure sample freeze data:', err.message);
    });
    
    const { page = 1, limit = 10, ...filters } = req.query;
    const query = {};
    
    // Apply ID filter (supports both id and _id)
    if (filters.id) {
      applyAutoIdFilter(query, 'id', filters.id);
    }
    
    // Filter by user_id
    if (filters.user_id) {
      applyAutoIdFilter(query, 'user_id', filters.user_id);
    }
    
    // Filter by member_account (partial match)
    if (filters.memberAccount || filters.member_account) {
      const accountValue = filters.memberAccount || filters.member_account;
      query.member_account = new RegExp(accountValue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    }
    
    // Filter by type
    if (filters.type && filters.type !== 'all') {
      query.type = filters.type;
    }
    
    // Filter by date range (time field) - support both startDate/endDate and start_date/end_date
    const startDate = filters.startDate || filters.start_date;
    const endDate = filters.endDate || filters.end_date;
    
    if (startDate || endDate) {
      query.time = {};
      if (startDate) {
        query.time.$gte = new Date(startDate);
      }
      if (endDate) {
        const endDateObj = new Date(endDate);
        endDateObj.setHours(23, 59, 59, 999);
        query.time.$lte = endDateObj;
      }
    }
    
    // Pagination
    const numericLimit = parseInt(limit, 10) || 10;
    const numericPage = parseInt(page, 10) || 1;
    
    // Fetch records with error handling
    let records = [];
    let total = 0;
    
    try {
      records = await FreezeDetail.find(query)
        .limit(numericLimit)
        .skip((numericPage - 1) * numericLimit)
        .sort({ time: -1, id: -1 })
        .lean();
      
      total = await FreezeDetail.countDocuments(query);
    } catch (dbError) {
      console.error('❌ Database query error:', dbError);
      throw new Error('Database query failed: ' + dbError.message);
    }
    
    // Transform data to match frontend expectations
    const transformedData = records.map(record => {
      return {
        id: record.id || record._id || null,
        userId: record.user_id || null,
        memberAccount: record.member_account || null,
        changesInFunds: record.changes_in_funds || 0,
        frozenBalance: record.frozen_balance || 0,
        type: record.type || '',
        time: record.time || record.created_at || null
      };
    });
    
    console.log(`✅ Freeze details fetched: ${records.length} records, total: ${total}`);
    
    res.json({
      data: transformedData,
      totalPages: Math.ceil(total / numericLimit),
      currentPage: numericPage,
      total
    });
  } catch (error) {
    console.error('❌ Error fetching freeze details:', error);
    console.error('Error stack:', error.stack);
    const statusCode = error.statusCode || 500;
    res.status(statusCode).json({
      message: error.message || 'Failed to fetch freeze details',
      data: [],
      total: 0,
      error: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  }
});

// POST /api/financial/freeze-details - Create a new freeze detail record
router.post('/freeze-details', async (req, res) => {
  try {
    const record = new FreezeDetail(req.body);
    await record.save();
    
    res.json({
      data: {
        id: record.id,
        userId: record.user_id,
        memberAccount: record.member_account,
        changesInFunds: record.changes_in_funds,
        frozenBalance: record.frozen_balance,
        type: record.type,
        time: record.time
      },
      message: 'Freeze detail created successfully'
    });
  } catch (error) {
    console.error('Error creating freeze detail:', error);
    res.status(400).json({
      message: error.message || 'Failed to create freeze detail'
    });
  }
});

// PUT /api/financial/freeze-details/:id - Update a freeze detail record
router.put('/freeze-details/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const numericId = parseInt(id, 10);
    
    let record = null;
    if (!isNaN(numericId)) {
      record = await FreezeDetail.findOne({ id: numericId });
      if (!record) {
        record = await FreezeDetail.findById(numericId);
      }
    }
    
    if (!record) {
      return res.status(404).json({ message: 'Freeze detail not found' });
    }
    
    // Update fields
    Object.keys(req.body).forEach(key => {
      if (req.body[key] !== undefined) {
        record[key] = req.body[key];
      }
    });
    
    await record.save();
    
    res.json({
      data: {
        id: record.id,
        userId: record.user_id,
        memberAccount: record.member_account,
        changesInFunds: record.changes_in_funds,
        frozenBalance: record.frozen_balance,
        type: record.type,
        time: record.time
      },
      message: 'Freeze detail updated successfully'
    });
  } catch (error) {
    console.error('Error updating freeze detail:', error);
    res.status(400).json({
      message: error.message || 'Failed to update freeze detail'
    });
  }
});

// DELETE /api/financial/freeze-details/:id - Delete a freeze detail record
router.delete('/freeze-details/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const numericId = parseInt(id, 10);
    
    let record = null;
    if (!isNaN(numericId)) {
      record = await FreezeDetail.findOne({ id: numericId });
      if (!record) {
        record = await FreezeDetail.findById(numericId);
      }
    }
    
    if (!record) {
      return res.status(404).json({ message: 'Freeze detail not found' });
    }
    
    await FreezeDetail.deleteOne({ _id: record._id });
    
    res.json({ message: 'Freeze detail deleted successfully' });
  } catch (error) {
    console.error('Error deleting freeze detail:', error);
    res.status(500).json({
      message: error.message || 'Failed to delete freeze detail'
    });
  }
});

// Helper function to get default member context for recharge sample data
const getDefaultMemberContextForRecharge = async () => {
  const fallbackMember = await Member.findOne().sort({ created_at: 1 }).lean();
  return {
    memberId: fallbackMember?.member_id || '105064',
    memberAccount: fallbackMember?.account_number || fallbackMember?.member_account || 'ramos123',
    superior: fallbackMember?.superior || '13800138000',
    agentName: fallbackMember?.agent_name || 'abc',
  };
};

// Ensure sample recharge management records exist
const ensureSampleRechargeManagement = async () => {
  const existingCount = await RechargeManagement.estimatedDocumentCount();
  if (existingCount > 0) return;

  const { memberId, memberAccount, superior, agentName } = await getDefaultMemberContextForRecharge();
  const now = new Date();
  
  // Create sample records based on image data
  const sampleRecords = [
    {
      user_id: memberId,
      member_account: memberAccount,
      superior: superior,
      agent_name: agentName,
      recharge_amount: 21685.94,
      order_number: `C${memberId}20251130181840`,
      recharge_type: 'Bonus gift',
      state: 'success',
      is_first_charge: false,
      creation_time: new Date(now.getTime() - 2 * 24 * 3600 * 1000),
      processing_time: new Date(now.getTime() - 2 * 24 * 3600 * 1000),
    },
    {
      user_id: memberId,
      member_account: memberAccount,
      superior: superior,
      agent_name: agentName,
      recharge_amount: 10000.00,
      order_number: `C${memberId}20251130180540`,
      recharge_type: 'Bonus gift',
      state: 'success',
      is_first_charge: false,
      creation_time: new Date(now.getTime() - 2 * 24 * 3600 * 1000 + 13 * 60 * 1000),
      processing_time: new Date(now.getTime() - 2 * 24 * 3600 * 1000 + 13 * 60 * 1000),
    },
    {
      user_id: memberId,
      member_account: memberAccount,
      superior: superior,
      agent_name: agentName,
      recharge_amount: 10000.00,
      order_number: `C${memberId}20251126183330`,
      recharge_type: 'Bonus gift',
      state: 'success',
      is_first_charge: true,
      creation_time: new Date(now.getTime() - 4 * 24 * 3600 * 1000),
      processing_time: new Date(now.getTime() - 4 * 24 * 3600 * 1000),
    },
    {
      user_id: '112561',
      member_account: '01988667969',
      superior: 'JAILER',
      agent_name: 'JAILER',
      recharge_amount: 395389.00,
      order_number: 'C112561202510281',
      recharge_type: 'Backend deposit',
      state: 'success',
      is_first_charge: false,
      creation_time: new Date(now.getTime() - 33 * 24 * 3600 * 1000),
      processing_time: new Date(now.getTime() - 33 * 24 * 3600 * 1000),
    },
  ];

  // Insert records one by one to ensure auto-increment works correctly
  for (const recordData of sampleRecords) {
    const record = new RechargeManagement(recordData);
    await record.save();
  }
  
  console.log(`✅ Created ${sampleRecords.length} sample recharge management records`);
};

// Helper to get default member + contact info for withdrawal sample data
const getDefaultMemberContextForWithdrawal = async () => {
  const fallbackMember = await Member.findOne().sort({ created_at: 1 }).lean();
  return {
    memberId: fallbackMember?.member_id || '114996',
    memberAccount:
      fallbackMember?.account_number || fallbackMember?.member_account || '9860034838',
    mail: fallbackMember?.mail || 'member@example.com',
    agentName: fallbackMember?.agent_name || 'ROBOT3',
  };
};

// Ensure sample withdrawal management records exist
const ensureSampleWithdrawalManagement = async () => {
  const existingCount = await WithdrawalManagement.estimatedDocumentCount();
  if (existingCount > 0) return;

  const { memberId, memberAccount, mail, agentName } =
    await getDefaultMemberContextForWithdrawal();
  const now = new Date();

  const baseApplicationTime = new Date(now.getTime() - 24 * 3600 * 1000); // ~1 day ago

  const sampleRecords = [
    {
      user_id: memberId,
      member_account: memberAccount,
      mail,
      order_number: 'WDT20231126005',
      withdrawal_amount: 775.0,
      agent_name: agentName,
      card_type: 'CART',
      name: 'sanjeeb shrestha',
      bank_number: '0687730523524001',
      ifsc: 'Nic Asia',
      wallet_number: memberAccount,
      application_time: new Date(baseApplicationTime.getTime() + 2 * 60 * 1000),
      processing_time: new Date(baseApplicationTime.getTime() + 4 * 60 * 1000),
      processing_status: 'Not processed',
    },
    {
      user_id: '114986',
      member_account: '9807473572',
      mail: 'alpha@example.com',
      order_number: 'WDT20231124011',
      withdrawal_amount: 777.0,
      agent_name: 'Dice',
      card_type: 'CART',
      name: 'Suman hitang',
      bank_number: '974-2363354',
      ifsc: 'ESEWA',
      wallet_number: '974-2363354',
      application_time: new Date(baseApplicationTime.getTime() - 2 * 60 * 1000),
      processing_time: new Date(baseApplicationTime.getTime()),
      processing_status: 'Not processed',
    },
  ];

  for (const recordData of sampleRecords) {
    const record = new WithdrawalManagement(recordData);
    await record.save();
  }

  console.log(`✅ Created ${sampleRecords.length} sample withdrawal management records`);
};

// Ensure sample channel management records exist
const ensureSampleChannelManagement = async () => {
  const existingCount = await ChannelManagement.estimatedDocumentCount();
  if (existingCount > 0) return;

  const now = new Date();

  const sampleRecords = [
    {
      channel_name: 'E-Sewa Recharge',
      channel_provider: 'E-Sewa',
      channel_coding: 'ESEWA_RECH',
      account_number: '9800000001',
      bank: 'E-Sewa Wallet',
      default_amount: 1000,
      channel_type: 'Recharge',
      state: 'online',
      change_time: new Date(now.getTime() - 6 * 60 * 60 * 1000),
    },
    {
      channel_name: 'Khalti Recharge',
      channel_provider: 'Khalti',
      channel_coding: 'KHALTI_RECH',
      account_number: '9800000002',
      bank: 'Khalti Wallet',
      default_amount: 2000,
      channel_type: 'Recharge',
      state: 'online',
      change_time: new Date(now.getTime() - 3 * 60 * 60 * 1000),
    },
    {
      channel_name: 'Bank Deposit - NIC Asia',
      channel_provider: 'NIC Asia',
      channel_coding: 'NIC_BANK',
      account_number: '0687730523524001',
      bank: 'NIC Asia',
      default_amount: 5000,
      channel_type: 'Bank',
      state: 'offline',
      change_time: new Date(now.getTime() - 24 * 60 * 60 * 1000),
    },
  ];

  for (const recordData of sampleRecords) {
    const record = new ChannelManagement(recordData);
    await record.save();
  }

  console.log(`✅ Created ${sampleRecords.length} sample channel management records`);
};

// GET /api/financial/recharge-management - Get recharge management records with filtering and pagination
router.get('/recharge-management', async (req, res) => {
  try {
    console.log('📥 Recharge management request received:', {
      query: req.query,
      page: req.query.page,
      limit: req.query.limit
    });
    
    // Ensure sample data exists if collection is empty (non-blocking)
    ensureSampleRechargeManagement().catch(err => {
      console.warn('⚠️ Warning: Could not ensure sample recharge data:', err.message);
    });
    
    const { page = 1, limit = 10, ...filters } = req.query;
    const query = {};
    
    // Apply ID filter (supports both id and _id)
    if (filters.id) {
      applyAutoIdFilter(query, 'id', filters.id);
    }
    
    // Filter by user_id
    if (filters.user_id) {
      applyAutoIdFilter(query, 'user_id', filters.user_id);
    }
    
    // Filter by member_account (partial match)
    if (filters.memberAccount || filters.member_account) {
      const accountValue = filters.memberAccount || filters.member_account;
      query.member_account = new RegExp(accountValue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    }
    
    // Filter by order_number
    if (filters.orderNumber || filters.order_number) {
      const orderValue = filters.orderNumber || filters.order_number;
      query.order_number = new RegExp(orderValue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    }
    
    // Filter by recharge_type
    if (filters.rechargeType || filters.recharge_type) {
      query.recharge_type = filters.rechargeType || filters.recharge_type;
    }
    
    // Filter by state
    if (filters.state && filters.state !== 'all') {
      query.state = filters.state;
    }
    
    // Filter by is_first_charge
    if (filters.isFirstCharge !== undefined) {
      query.is_first_charge = filters.isFirstCharge === 'true' || filters.isFirstCharge === true;
    }
    
    // Filter by date range (creation_time field)
    const startDate = filters.startDate || filters.start_date;
    const endDate = filters.endDate || filters.end_date;
    
    if (startDate || endDate) {
      query.creation_time = {};
      if (startDate) {
        query.creation_time.$gte = new Date(startDate);
      }
      if (endDate) {
        const endDateObj = new Date(endDate);
        endDateObj.setHours(23, 59, 59, 999);
        query.creation_time.$lte = endDateObj;
      }
    }
    
    // Pagination
    const numericLimit = parseInt(limit, 10) || 10;
    const numericPage = parseInt(page, 10) || 1;
    
    // Fetch records with error handling
    let records = [];
    let total = 0;
    
    try {
      records = await RechargeManagement.find(query)
        .limit(numericLimit)
        .skip((numericPage - 1) * numericLimit)
        .sort({ creation_time: -1, id: -1 })
        .lean();
      
      total = await RechargeManagement.countDocuments(query);
    } catch (dbError) {
      console.error('❌ Database query error:', dbError);
      return res.status(500).json({
        message: 'Database query failed',
        error: dbError.message,
        data: [],
        total: 0
      });
    }
    
    // Transform data to match frontend expectations
    const transformedData = records.map(record => ({
      id: record.id,
      userId: record.user_id,
      memberAccount: record.member_account,
      superior: record.superior || '',
      agentName: record.agent_name || '',
      rechargeAmount: record.recharge_amount,
      orderNumber: record.order_number,
      rechargeType: record.recharge_type,
      state: record.state,
      isFirstCharge: record.is_first_charge,
      creationTime: record.creation_time,
      processingTime: record.processing_time,
    }));
    
    console.log(`✅ Recharge management records fetched: ${records.length} records, total: ${total}`);
    
    res.json({
      data: transformedData,
      totalPages: Math.ceil(total / numericLimit),
      currentPage: numericPage,
      total
    });
  } catch (error) {
    console.error('❌ Error fetching recharge management records:', error);
    res.status(500).json({
      message: error.message || 'Failed to fetch recharge management records',
      data: [],
      total: 0
    });
  }
});

// GET /api/financial/withdrawal-management - Get withdrawal management records
router.get('/withdrawal-management', async (req, res) => {
  try {
    console.log('📥 Withdrawal management request received:', {
      query: req.query,
      page: req.query.page,
      limit: req.query.limit,
    });

    // Ensure sample data exists if collection is empty (non-blocking)
    ensureSampleWithdrawalManagement().catch((err) => {
      console.warn('⚠️ Warning: Could not ensure sample withdrawal data:', err.message);
    });

    const { page = 1, limit = 10, ...filters } = req.query;
    const query = {};

    // ID filter
    if (filters.id) {
      applyAutoIdFilter(query, 'id', filters.id);
    }

    // Filter by user_id
    if (filters.user_id) {
      applyAutoIdFilter(query, 'user_id', filters.user_id);
    }

    // Filter by member_account (partial)
    if (filters.memberAccount || filters.member_account) {
      const accountValue = filters.memberAccount || filters.member_account;
      query.member_account = new RegExp(
        accountValue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
        'i'
      );
    }

    // Filter by order_number
    if (filters.orderNumber || filters.order_number) {
      const orderValue = filters.orderNumber || filters.order_number;
      query.order_number = new RegExp(
        orderValue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
        'i'
      );
    }

    // Filter by IFSC
    if (filters.ifsc) {
      query.ifsc = new RegExp(
        String(filters.ifsc).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
        'i'
      );
    }

    // Filter by processing_status
    if (filters.processingStatus || filters.processing_status) {
      const statusValue = filters.processingStatus || filters.processing_status;
      if (statusValue !== 'all') {
        query.processing_status = statusValue;
      }
    }

    // Date range on application_time
    const startDate = filters.startDate || filters.start_date;
    const endDate = filters.endDate || filters.end_date;

    if (startDate || endDate) {
      query.application_time = {};
      if (startDate) {
        query.application_time.$gte = new Date(startDate);
      }
      if (endDate) {
        const endDateObj = new Date(endDate);
        endDateObj.setHours(23, 59, 59, 999);
        query.application_time.$lte = endDateObj;
      }
    }

    const numericLimit = parseInt(limit, 10) || 10;
    const numericPage = parseInt(page, 10) || 1;

    let records = [];
    let total = 0;

    try {
      records = await WithdrawalManagement.find(query)
        .limit(numericLimit)
        .skip((numericPage - 1) * numericLimit)
        .sort({ application_time: -1, id: -1 })
        .lean();

      total = await WithdrawalManagement.countDocuments(query);
    } catch (dbError) {
      console.error('❌ Database query error (withdrawal management):', dbError);
      return res.status(500).json({
        message: 'Database query failed',
        error: dbError.message,
        data: [],
        total: 0,
      });
    }

    const transformedData = records.map((record) => ({
      id: record.id,
      memberId: record.user_id,
      memberAccount: record.member_account,
      mail: record.mail || '',
      orderNumber: record.order_number,
      withdrawalAmount: record.withdrawal_amount,
      walletBalance: record.wallet_balance || 0,
      agentName: record.agent_name || '',
      cardType: record.card_type || '',
      name: record.name || '',
      bankNumber: record.bank_number || '',
      ifsc: record.ifsc || '',
      walletNumber: record.wallet_number || '',
      applicationTime: record.application_time,
      processingTime: record.processing_time,
      processingStatus: record.processing_status,
      freezeReason: record.freeze_reason || '',
      remark: record.remark || '',
    }));

    console.log(
      `✅ Withdrawal management records fetched: ${records.length} records, total: ${total}`
    );

    res.json({
      data: transformedData,
      totalPages: Math.ceil(total / numericLimit),
      currentPage: numericPage,
      total,
    });
  } catch (error) {
    console.error('❌ Error fetching withdrawal management records:', error);
    res.status(500).json({
      message: error.message || 'Failed to fetch withdrawal management records',
      data: [],
      total: 0,
    });
  }
});

// GET /api/financial/channel-management - Get channel management records
router.get('/channel-management', async (req, res) => {
  try {
    console.log('📥 Channel management request received:', {
      query: req.query,
      page: req.query.page,
      limit: req.query.limit,
    });

    // Ensure sample data exists if collection is empty (non-blocking)
    ensureSampleChannelManagement().catch((err) => {
      console.warn('⚠️ Warning: Could not ensure sample channel data:', err.message);
    });

    const { page = 1, limit = 10, ...filters } = req.query;
    const query = {};

    // ID filter
    if (filters.id) {
      applyAutoIdFilter(query, 'id', filters.id);
    }

    // Filter by channel_name (keyword)
    if (filters.channelName || filters.channel_name) {
      const value = filters.channelName || filters.channel_name;
      query.channel_name = new RegExp(
        String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
        'i'
      );
    }

    // Filter by channel_provider
    if (filters.channelProvider || filters.channel_provider) {
      const value = filters.channelProvider || filters.channel_provider;
      query.channel_provider = new RegExp(
        String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
        'i'
      );
    }

    // Filter by channel_type
    if (filters.channelType || filters.channel_type) {
      const value = filters.channelType || filters.channel_type;
      query.channel_type = new RegExp(
        String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
        'i'
      );
    }

    // Filter by state
    if (filters.state && filters.state !== 'all') {
      query.state = filters.state;
    }

    const numericLimit = parseInt(limit, 10) || 10;
    const numericPage = parseInt(page, 10) || 1;

    let records = [];
    let total = 0;

    try {
      records = await ChannelManagement.find(query)
        .limit(numericLimit)
        .skip((numericPage - 1) * numericLimit)
        .sort({ change_time: -1, id: -1 })
        .lean();

      total = await ChannelManagement.countDocuments(query);
    } catch (dbError) {
      console.error('❌ Database query error (channel management):', dbError);
      return res.status(500).json({
        message: 'Database query failed',
        error: dbError.message,
        data: [],
        total: 0,
      });
    }

    const transformedData = records.map((record) => ({
      id: record.id,
      channelName: record.channel_name,
      channelProvider: record.channel_provider,
      channelCoding: record.channel_coding,
      accountNumber: record.account_number,
      bank: record.bank,
      defaultAmount: record.default_amount,
      channelType: record.channel_type,
      state: record.state,
      changeTime: record.change_time,
    }));

    console.log(
      `✅ Channel management records fetched: ${records.length} records, total: ${total}`
    );

    res.json({
      data: transformedData,
      totalPages: Math.ceil(total / numericLimit),
      currentPage: numericPage,
      total,
    });
  } catch (error) {
    console.error('❌ Error fetching channel management records:', error);
    res.status(500).json({
      message: error.message || 'Failed to fetch channel management records',
      data: [],
      total: 0,
    });
  }
});

// POST /api/financial/channel-management - Create a new channel management record
router.post('/channel-management', async (req, res) => {
  try {
    const record = new ChannelManagement(req.body);
    await record.save();

    res.status(201).json({
      data: {
        id: record.id,
        channelName: record.channel_name,
        channelProvider: record.channel_provider,
        channelCoding: record.channel_coding,
        accountNumber: record.account_number,
        bank: record.bank,
        defaultAmount: record.default_amount,
        channelType: record.channel_type,
        state: record.state,
        changeTime: record.change_time,
      },
      message: 'Channel management record created successfully',
    });
  } catch (error) {
    console.error('Error creating channel management record:', error);
    res.status(400).json({
      message: error.message || 'Failed to create channel management record',
    });
  }
});

// PUT /api/financial/channel-management/:id - Update a channel management record
router.put('/channel-management/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const numericId = parseInt(id, 10);

    let record = null;
    if (!isNaN(numericId)) {
      record = await ChannelManagement.findOne({ id: numericId });
      if (!record) {
        record = await ChannelManagement.findById(numericId);
      }
    }

    if (!record) {
      return res
        .status(404)
        .json({ message: 'Channel management record not found' });
    }

    const updatableFields = [
      'channel_name',
      'channel_provider',
      'channel_coding',
      'account_number',
      'bank',
      'default_amount',
      'channel_type',
      'state',
      'change_time',
    ];

    updatableFields.forEach((field) => {
      if (req.body[field] !== undefined) {
        if (field.endsWith('_time')) {
          record[field] = new Date(req.body[field]);
        } else {
          record[field] = req.body[field];
        }
      }
    });

    await record.save();

    res.json({
      data: {
        id: record.id,
        channelName: record.channel_name,
        channelProvider: record.channel_provider,
        channelCoding: record.channel_coding,
        accountNumber: record.account_number,
        bank: record.bank,
        defaultAmount: record.default_amount,
        channelType: record.channel_type,
        state: record.state,
        changeTime: record.change_time,
      },
      message: 'Channel management record updated successfully',
    });
  } catch (error) {
    console.error('Error updating channel management record:', error);
    res.status(400).json({
      message: error.message || 'Failed to update channel management record',
    });
  }
});

// DELETE /api/financial/channel-management/:id - Delete a channel management record
router.delete('/channel-management/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const numericId = parseInt(id, 10);

    let record = null;
    if (!isNaN(numericId)) {
      record = await ChannelManagement.findOne({ id: numericId });
      if (!record) {
        record = await ChannelManagement.findById(numericId);
      }
    }

    if (!record) {
      return res
        .status(404)
        .json({ message: 'Channel management record not found' });
    }

    await ChannelManagement.deleteOne({ _id: record._id });

    res.json({ message: 'Channel management record deleted successfully' });
  } catch (error) {
    console.error('Error deleting channel management record:', error);
    res.status(500).json({
      message: error.message || 'Failed to delete channel management record',
    });
  }
});

// POST /api/financial/withdrawal-management - Create a new withdrawal management record
router.post('/withdrawal-management', async (req, res) => {
  try {
    const record = new WithdrawalManagement(req.body);
    await record.save();

    res.status(201).json({
      data: {
        id: record.id,
        memberId: record.user_id,
        memberAccount: record.member_account,
        mail: record.mail,
        orderNumber: record.order_number,
        withdrawalAmount: record.withdrawal_amount,
        walletBalance: record.wallet_balance,
        agentName: record.agent_name,
        cardType: record.card_type,
        name: record.name,
        bankNumber: record.bank_number,
        ifsc: record.ifsc,
        walletNumber: record.wallet_number,
        applicationTime: record.application_time,
        processingTime: record.processing_time,
        processingStatus: record.processing_status,
        freezeReason: record.freeze_reason,
        remark: record.remark,
      },
      message: 'Withdrawal management record created successfully',
    });
  } catch (error) {
    console.error('Error creating withdrawal management record:', error);
    res.status(400).json({
      message: error.message || 'Failed to create withdrawal management record',
    });
  }
});

// PUT /api/financial/withdrawal-management/:id - Update a withdrawal management record
router.put('/withdrawal-management/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const numericId = parseInt(id, 10);

    let record = null;
    if (!isNaN(numericId)) {
      record = await WithdrawalManagement.findOne({ id: numericId });
      if (!record) {
        record = await WithdrawalManagement.findById(numericId);
      }
    }

    if (!record) {
      return res
        .status(404)
        .json({ message: 'Withdrawal management record not found' });
    }

    const updatableFields = [
      'user_id',
      'member_account',
      'mail',
      'order_number',
      'withdrawal_amount',
      'wallet_balance',
      'agent_name',
      'card_type',
      'name',
      'bank_number',
      'ifsc',
      'wallet_number',
      'application_time',
      'processing_time',
      'processing_status',
      'freeze_reason',
      'remark',
    ];

    updatableFields.forEach((field) => {
      if (req.body[field] !== undefined) {
        if (field.endsWith('_time')) {
          record[field] = new Date(req.body[field]);
        } else {
          record[field] = req.body[field];
        }
      }
    });

    await record.save();

    // Handle wallet balance updates based on processing status
    if (req.body.processing_status === 'Success' || req.body.processing_status === 'Failed') {
      try {
        const Member = mongoose.model('Member');
        const member = await Member.findOne({ 
          $or: [
            { member_id: record.user_id },
            { account_number: record.member_account }
          ]
        });
        
        if (member) {
          if (req.body.processing_status === 'Success') {
            // WITHDRAWAL APPROVED
            // Update reset_task_attempts to 0
            member.reset_task_attempts = 0;
            
            // Update withdrawal record's wallet_balance: current wallet_balance - withdrawal_amount
            const updatedRecordWalletBalance = record.wallet_balance - record.withdrawal_amount;
            record.wallet_balance = updatedRecordWalletBalance;
            await record.save();
            
            // Update member's wallet_balance to match the withdrawal record's updated wallet_balance
            member.wallet_balance = updatedRecordWalletBalance;
            
            // Reduce the withdrawal amount from member's withdraw_frozen_balance
            member.withdraw_frozen_balance = Math.max(0, (member.withdraw_frozen_balance || 0) - record.withdrawal_amount);
            
            await member.save();
            
            console.log(`✅ Withdrawal approved for member: ${record.member_account}`, {
              withdrawal_amount: record.withdrawal_amount,
              record_wallet_balance: updatedRecordWalletBalance,
              member_wallet_balance: member.wallet_balance,
              member_frozen_balance: member.withdraw_frozen_balance,
              reset_task_attempts: member.reset_task_attempts
            });
          } else if (req.body.processing_status === 'Failed') {
            // WITHDRAWAL REJECTED
            // Return frozen balance back to wallet
            member.wallet_balance = member.wallet_balance + record.withdrawal_amount;
            
            // Reduce the withdrawal amount from member's withdraw_frozen_balance
            member.withdraw_frozen_balance = Math.max(0, (member.withdraw_frozen_balance || 0) - record.withdrawal_amount);
            
            await member.save();
            
            console.log(`❌ Withdrawal rejected for member: ${record.member_account}`, {
              withdrawal_amount: record.withdrawal_amount,
              member_wallet_balance: member.wallet_balance,
              member_frozen_balance: member.withdraw_frozen_balance
            });
          }
        }
      } catch (memberError) {
        console.error('Error updating member for withdrawal status change:', memberError);
        // Don't fail the withdrawal update if this fails
      }
    }

    res.json({
      data: {
        id: record.id,
        memberId: record.user_id,
        memberAccount: record.member_account,
        mail: record.mail,
        orderNumber: record.order_number,
        withdrawalAmount: record.withdrawal_amount,
        walletBalance: record.wallet_balance,
        agentName: record.agent_name,
        cardType: record.card_type,
        name: record.name,
        bankNumber: record.bank_number,
        ifsc: record.ifsc,
        walletNumber: record.wallet_number,
        applicationTime: record.application_time,
        processingTime: record.processing_time,
        processingStatus: record.processing_status,
      },
      message: 'Withdrawal management record updated successfully',
    });
  } catch (error) {
    console.error('Error updating withdrawal management record:', error);
    res.status(400).json({
      message: error.message || 'Failed to update withdrawal management record',
    });
  }
});

// DELETE /api/financial/withdrawal-management/:id - Delete a withdrawal management record
router.delete('/withdrawal-management/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const numericId = parseInt(id, 10);

    let record = null;
    if (!isNaN(numericId)) {
      record = await WithdrawalManagement.findOne({ id: numericId });
      if (!record) {
        record = await WithdrawalManagement.findById(numericId);
      }
    }

    if (!record) {
      return res
        .status(404)
        .json({ message: 'Withdrawal management record not found' });
    }

    await WithdrawalManagement.deleteOne({ _id: record._id });

    res.json({ message: 'Withdrawal management record deleted successfully' });
  } catch (error) {
    console.error('Error deleting withdrawal management record:', error);
    res.status(500).json({
      message: error.message || 'Failed to delete withdrawal management record',
    });
  }
});

// POST /api/financial/recharge-management - Create a new recharge management record
router.post('/recharge-management', async (req, res) => {
  try {
    const record = new RechargeManagement(req.body);
    await record.save();
    
    res.status(201).json({
      data: {
        id: record.id,
        userId: record.user_id,
        memberAccount: record.member_account,
        superior: record.superior,
        agentName: record.agent_name,
        rechargeAmount: record.recharge_amount,
        orderNumber: record.order_number,
        rechargeType: record.recharge_type,
        state: record.state,
        isFirstCharge: record.is_first_charge,
        creationTime: record.creation_time,
        processingTime: record.processing_time,
      },
      message: 'Recharge management record created successfully'
    });
  } catch (error) {
    console.error('Error creating recharge management record:', error);
    res.status(400).json({
      message: error.message || 'Failed to create recharge management record'
    });
  }
});

// PUT /api/financial/recharge-management/:id - Update a recharge management record
router.put('/recharge-management/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const numericId = parseInt(id, 10);
    
    let record = null;
    if (!isNaN(numericId)) {
      record = await RechargeManagement.findOne({ id: numericId });
      if (!record) {
        record = await RechargeManagement.findById(numericId);
      }
    }
    
    if (!record) {
      return res.status(404).json({ message: 'Recharge management record not found' });
    }
    
    // Update fields - allow updating all editable fields
    if (req.body.user_id !== undefined) record.user_id = req.body.user_id;
    if (req.body.member_account !== undefined) record.member_account = req.body.member_account;
    if (req.body.superior !== undefined) record.superior = req.body.superior;
    if (req.body.agent_name !== undefined) record.agent_name = req.body.agent_name;
    if (req.body.recharge_amount !== undefined) record.recharge_amount = req.body.recharge_amount;
    if (req.body.order_number !== undefined) record.order_number = req.body.order_number;
    if (req.body.recharge_type !== undefined) record.recharge_type = req.body.recharge_type;
    if (req.body.state !== undefined) record.state = req.body.state;
    if (req.body.is_first_charge !== undefined) record.is_first_charge = req.body.is_first_charge;
    if (req.body.creation_time !== undefined) record.creation_time = new Date(req.body.creation_time);
    if (req.body.processing_time !== undefined) record.processing_time = new Date(req.body.processing_time);
    
    await record.save();
    
    res.json({
      data: {
        id: record.id,
        userId: record.user_id,
        memberAccount: record.member_account,
        superior: record.superior,
        agentName: record.agent_name,
        rechargeAmount: record.recharge_amount,
        orderNumber: record.order_number,
        rechargeType: record.recharge_type,
        state: record.state,
        isFirstCharge: record.is_first_charge,
        creationTime: record.creation_time,
        processingTime: record.processing_time,
      },
      message: 'Recharge management record updated successfully'
    });
  } catch (error) {
    console.error('Error updating recharge management record:', error);
    res.status(400).json({
      message: error.message || 'Failed to update recharge management record'
    });
  }
});

// DELETE /api/financial/recharge-management/:id - Delete a recharge management record
router.delete('/recharge-management/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const numericId = parseInt(id, 10);
    
    let record = null;
    if (!isNaN(numericId)) {
      record = await RechargeManagement.findOne({ id: numericId });
      if (!record) {
        record = await RechargeManagement.findById(numericId);
      }
    }
    
    if (!record) {
      return res.status(404).json({ message: 'Recharge management record not found' });
    }
    
    await RechargeManagement.deleteOne({ _id: record._id });
    
    res.json({ message: 'Recharge management record deleted successfully' });
  } catch (error) {
    console.error('Error deleting recharge management record:', error);
    res.status(500).json({
      message: error.message || 'Failed to delete recharge management record'
    });
  }
});

export default router;

