import express from 'express';
import { authenticate } from '../middleware/auth.js';
import CustomerServiceManagement from '../models/CustomerServiceManagement.js';
import Member from '../models/Member.js';
import { applyAutoIdFilter } from '../utils/autoId.js';

const router = express.Router();

// PUBLIC ROUTE - Get online customer service contact (no authentication required)
// This must be defined BEFORE the authenticate middleware
router.get('/public/contact', async (req, res) => {
  try {
    const { channel } = req.query;
    const query = { online: true };
    
    if (channel) {
      query.channel = channel;
    }
    
    const record = await CustomerServiceManagement.findOne(query)
      .sort({ created_at: -1 })
      .lean();
    
    if (record) {
      res.json({
        success: true,
        data: {
          id: record.id,
          nickname: record.nickname,
          channel: record.channel,
          contact: record.contact,
          online: record.online
        }
      });
    } else {
      res.json({
        success: false,
        message: 'No online customer service contact found',
        data: null
      });
    }
  } catch (error) {
    console.error('Error fetching public customer service contact:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to fetch customer service contact',
      data: null
    });
  }
});

// Apply authentication to all routes below this point
router.use(authenticate);

// Helper function to get default member context for sample data
const getDefaultMemberContext = async () => {
  const fallbackMember = await Member.findOne().sort({ created_at: 1 }).lean();
  return {
    memberId: fallbackMember?.member_id || '1001',
    memberAccount: fallbackMember?.account_number || fallbackMember?.member_account || 'MEHDI1',
  };
};

// Ensure sample customerServiceManagement records exist
const ensureSampleCustomerServiceManagements = async () => {
  const existingCount = await CustomerServiceManagement.estimatedDocumentCount();
  if (existingCount > 0) return;

  const { memberId, memberAccount } = await getDefaultMemberContext();
  const now = new Date();
  
  // Sample records - customize as needed
  const sampleRecords = [
    {
      // Add sample data here
    },
  ];

  for (const recordData of sampleRecords) {
    const record = new CustomerServiceManagement(recordData);
    await record.save();
  }
  
  console.log(`✅ Created sample customerServiceManagement records`);
};

// GET /api/customerServiceManagement/list - Get customerServiceManagement records with filtering and pagination
router.get('/list', async (req, res) => {
  try {
    await ensureSampleCustomerServiceManagements();
    
    const { page = 1, limit = 10, ...filters } = req.query;
    const query = {};
    
    if (filters.id) {
      applyAutoIdFilter(query, 'id', filters.id);
    }
    
    if (filters.nickname) {
      query.nickname = new RegExp(filters.nickname.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    }
    if (filters.channel) {
      query.channel = filters.channel;
    }
    if (filters.contact) {
      query.contact = new RegExp(filters.contact.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    }
    if (filters.online !== undefined && filters.online !== '') {
      query.online = filters.online === 'true' || filters.online === true;
    }
    // Support keyword search (nickname or contact)
    if (filters.keyword) {
      query.$or = [
        { nickname: new RegExp(filters.keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') },
        { contact: new RegExp(filters.keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') },
      ];
    }

    // Pagination
    const numericLimit = parseInt(limit, 10) || 10;
    const numericPage = parseInt(page, 10) || 1;
    
    // Fetch records
    const records = await CustomerServiceManagement.find(query)
      .limit(numericLimit)
      .skip((numericPage - 1) * numericLimit)
      .sort({ created_at: -1, id: -1 })
      .lean();
    
    const total = await CustomerServiceManagement.countDocuments(query);
    
    res.json({
      data: records,
      totalPages: Math.ceil(total / numericLimit),
      currentPage: numericPage,
      total
    });
  } catch (error) {
    console.error('Error fetching customerServiceManagement:', error);
    res.status(500).json({
      message: error.message || 'Failed to fetch customerServiceManagement',
      data: [],
      total: 0
    });
  }
});

// GET /api/customerServiceManagement/:id - Get single customer service management record
router.get('/:id', async (req, res) => {
  try {
    const record = await CustomerServiceManagement.findOne({ id: parseInt(req.params.id) }).lean();
    if (!record) {
      return res.status(404).json({ message: 'Customer service management record not found' });
    }
    res.json({ data: record });
  } catch (error) {
    console.error('Error fetching customer service management record:', error);
    res.status(500).json({ message: error.message || 'Failed to fetch customer service management record' });
  }
});

// PUT /api/customerServiceManagement/:id - Update customer service management record
router.put('/:id', async (req, res) => {
  try {
    const updateData = {
      nickname: req.body.nickname,
      channel: req.body.channel,
      contact: req.body.contact,
      online: req.body.online === true || req.body.online === 'true',
      updated_at: new Date(),
    };

    const record = await CustomerServiceManagement.findOneAndUpdate(
      { id: parseInt(req.params.id) },
      updateData,
      { new: true, runValidators: true }
    ).lean();

    if (!record) {
      return res.status(404).json({ message: 'Customer service management record not found' });
    }

    res.json({ data: record, message: 'Customer service management record updated successfully' });
  } catch (error) {
    console.error('Error updating customer service management record:', error);
    res.status(500).json({ message: error.message || 'Failed to update customer service management record' });
  }
});

// POST /api/customerServiceManagement - Create new customer service management record
router.post('/', async (req, res) => {
  try {
    const newRecord = new CustomerServiceManagement({
      nickname: req.body.nickname,
      channel: req.body.channel,
      contact: req.body.contact,
      online: req.body.online === true || req.body.online === 'true' || false,
      updated_at: new Date(),
      created_at: new Date(),
    });

    const savedRecord = await newRecord.save();
    res.status(201).json({ data: savedRecord, message: 'Customer service management record created successfully' });
  } catch (error) {
    console.error('Error creating customer service management record:', error);
    res.status(500).json({ message: error.message || 'Failed to create customer service management record' });
  }
});

// DELETE /api/customerServiceManagement/:id - Delete customer service management record
router.delete('/:id', async (req, res) => {
  try {
    const record = await CustomerServiceManagement.findOneAndDelete({ id: parseInt(req.params.id) });
    if (!record) {
      return res.status(404).json({ message: 'Customer service management record not found' });
    }
    res.json({ message: 'Customer service management record deleted successfully' });
  } catch (error) {
    console.error('Error deleting customer service management record:', error);
    res.status(500).json({ message: error.message || 'Failed to delete customer service management record' });
  }
});

export default router;
