import express from 'express';
import { authenticate } from '../middleware/auth.js';
import Operationrecords from '../models/Operationrecords.js';
import Member from '../models/Member.js';
import { applyAutoIdFilter } from '../utils/autoId.js';

const router = express.Router();
router.use(authenticate);

// Helper function to get default member context for sample data
const getDefaultMemberContext = async () => {
  const fallbackMember = await Member.findOne().sort({ created_at: 1 }).lean();
  return {
    memberId: fallbackMember?.member_id || '1001',
    memberAccount: fallbackMember?.account_number || fallbackMember?.member_account || 'MEHDI1',
  };
};

// Ensure sample operationrecords records exist
const ensureSampleOperationrecordss = async () => {
  const existingCount = await Operationrecords.estimatedDocumentCount();
  if (existingCount > 0) return;

  const { memberId, memberAccount } = await getDefaultMemberContext();
  const now = new Date();
  
  // Sample records matching the table columns
  const sampleRecords = [
    {
      operation_account: 'admin',
      routing: '/api/members/list',
      behavior: 'View Member List',
      operation_ip: '192.168.1.100',
      operating_location: 'United States',
      status_code: '200',
      operating_time: new Date(now.getTime() - 86400000 * 5), // 5 days ago
    },
    {
      operation_account: 'admin',
      routing: '/api/financial/recharge',
      behavior: 'Create Recharge',
      operation_ip: '192.168.1.100',
      operating_location: 'United States',
      status_code: '201',
      operating_time: new Date(now.getTime() - 86400000 * 4), // 4 days ago
    },
    {
      operation_account: 'editor',
      routing: '/api/products/list',
      behavior: 'Update Product',
      operation_ip: '192.168.1.101',
      operating_location: 'United Kingdom',
      status_code: '200',
      operating_time: new Date(now.getTime() - 86400000 * 3), // 3 days ago
    },
    {
      operation_account: 'admin',
      routing: '/api/authority/role',
      behavior: 'Delete Role',
      operation_ip: '192.168.1.100',
      operating_location: 'United States',
      status_code: '200',
      operating_time: new Date(now.getTime() - 86400000 * 2), // 2 days ago
    },
    {
      operation_account: 'operator',
      routing: '/api/event/coupon',
      behavior: 'View Coupon List',
      operation_ip: '192.168.1.102',
      operating_location: 'Canada',
      status_code: '200',
      operating_time: new Date(now.getTime() - 86400000), // 1 day ago
    },
    {
      operation_account: 'admin',
      routing: '/api/members/list',
      behavior: 'Export Member Data',
      operation_ip: '192.168.1.100',
      operating_location: 'United States',
      status_code: '200',
      operating_time: new Date(now.getTime() - 3600000), // 1 hour ago
    },
  ];

  for (const recordData of sampleRecords) {
    const record = new Operationrecords(recordData);
    await record.save();
  }
  
  console.log(`✅ Created ${sampleRecords.length} sample operationrecords records`);
};

// GET /api/operationrecords - Get operationrecords records with filtering and pagination
router.get('/', async (req, res) => {
  try {
    await ensureSampleOperationrecordss();
    
    const { page = 1, limit = 10, id, operation_account, operation_ip, routing, behavior, status_code, start_date, end_date } = req.query;
    const query = {};
    
    if (id) {
      applyAutoIdFilter(query, 'id', id);
    }
    
    if (operation_account) {
      query.operation_account = new RegExp(operation_account, 'i');
    }
    
    if (operation_ip) {
      query.operation_ip = new RegExp(operation_ip, 'i');
    }
    
    if (routing) {
      query.routing = new RegExp(routing, 'i');
    }
    
    if (behavior) {
      query.behavior = new RegExp(behavior, 'i');
    }
    
    if (status_code) {
      query.status_code = status_code;
    }
    
    // Date range filter for operating_time
    if (start_date || end_date) {
      query.operating_time = {};
      if (start_date) {
        query.operating_time.$gte = new Date(start_date);
      }
      if (end_date) {
        const endDate = new Date(end_date);
        endDate.setHours(23, 59, 59, 999);
        query.operating_time.$lte = endDate;
      }
    }

    // Pagination
    const numericLimit = parseInt(limit, 10) || 10;
    const numericPage = parseInt(page, 10) || 1;
    
    // Fetch records
    const records = await Operationrecords.find(query)
      .limit(numericLimit)
      .skip((numericPage - 1) * numericLimit)
      .sort({ operating_time: -1, id: -1 })
      .lean();
    
    const total = await Operationrecords.countDocuments(query);
    
    res.json({
      data: records,
      totalPages: Math.ceil(total / numericLimit),
      currentPage: numericPage,
      total
    });
  } catch (error) {
    console.error('Error fetching operationrecords:', error);
    res.status(500).json({
      message: error.message || 'Failed to fetch operationrecords',
      data: [],
      total: 0
    });
  }
});

// GET /api/operationrecords/list - Alias for GET /
router.get('/list', async (req, res) => {
  req.url = '/';
  router.handle(req, res);
});

// POST /api/operationrecords - Create new operation record
router.post('/', async (req, res) => {
  try {
    const record = new Operationrecords({
      ...req.body,
      operating_time: req.body.operating_time || new Date(),
    });
    await record.save();
    res.status(201).json(record);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// GET /api/operationrecords/:id - Get single record
router.get('/:id', async (req, res) => {
  try {
    const idNum = parseInt(req.params.id);
    const record = await Operationrecords.findOne(
      !isNaN(idNum) ? { $or: [{ _id: idNum }, { id: idNum }] } : { _id: req.params.id }
    );
    if (!record) return res.status(404).json({ message: 'Operation record not found' });
    res.json(record);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// PUT /api/operationrecords/:id - Update record
router.put('/:id', async (req, res) => {
  try {
    const idNum = parseInt(req.params.id);
    const record = await Operationrecords.findOneAndUpdate(
      !isNaN(idNum) ? { $or: [{ _id: idNum }, { id: idNum }] } : { _id: req.params.id },
      req.body,
      { new: true }
    );
    if (!record) return res.status(404).json({ message: 'Operation record not found' });
    res.json(record);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// DELETE /api/operationrecords/:id - Delete record
router.delete('/:id', async (req, res) => {
  try {
    const idNum = parseInt(req.params.id);
    const record = await Operationrecords.findOneAndDelete(
      !isNaN(idNum) ? { $or: [{ _id: idNum }, { id: idNum }] } : { _id: req.params.id }
    );
    if (!record) return res.status(404).json({ message: 'Operation record not found' });
    res.json({ message: 'Operation record deleted successfully' });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

export default router;
