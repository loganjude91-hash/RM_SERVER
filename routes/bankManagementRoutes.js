import express from 'express';
import { authenticate } from '../middleware/auth.js';
import BankManagement from '../models/BankManagement.js';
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

// Ensure sample bankManagement records exist
const ensureSampleBankManagements = async () => {
  const existingCount = await BankManagement.estimatedDocumentCount();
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
    const record = new BankManagement(recordData);
    await record.save();
  }
  
  console.log(`✅ Created sample bankManagement records`);
};

// GET /api/bankManagement/list - Get bankManagement records with filtering and pagination
router.get('/list', async (req, res) => {
  try {
    await ensureSampleBankManagements();
    
    const { page = 1, limit = 10, ...filters } = req.query;
    const query = {};
    
    if (filters.id) {
      applyAutoIdFilter(query, 'id', filters.id);
    }
    
    if (filters.bank_name) {
      query.bank_name = new RegExp(filters.bank_name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    }
    if (filters.account_name) {
      query.account_name = new RegExp(filters.account_name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    }
    if (filters.account_number) {
      query.account_number = new RegExp(filters.account_number.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    }
    if (filters.branch) {
      query.branch = new RegExp(filters.branch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    }
    if (filters.ifsc_code) {
      query.ifsc_code = new RegExp(filters.ifsc_code.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    }
    if (filters.status) {
      query.status = filters.status;
    }

    // Pagination
    const numericLimit = parseInt(limit, 10) || 10;
    const numericPage = parseInt(page, 10) || 1;
    
    // Fetch records
    const records = await BankManagement.find(query)
      .limit(numericLimit)
      .skip((numericPage - 1) * numericLimit)
      .sort({ created_at: -1, id: -1 })
      .lean();
    
    const total = await BankManagement.countDocuments(query);
    
    res.json({
      data: records,
      totalPages: Math.ceil(total / numericLimit),
      currentPage: numericPage,
      total
    });
  } catch (error) {
    console.error('Error fetching bankManagement:', error);
    res.status(500).json({
      message: error.message || 'Failed to fetch bankManagement',
      data: [],
      total: 0
    });
  }
});

// GET /api/bankManagement/:id - Get single bank management record
router.get('/:id', async (req, res) => {
  try {
    const record = await BankManagement.findOne({ id: parseInt(req.params.id) }).lean();
    if (!record) {
      return res.status(404).json({ message: 'Bank management record not found' });
    }
    res.json({ data: record });
  } catch (error) {
    console.error('Error fetching bank management record:', error);
    res.status(500).json({ message: error.message || 'Failed to fetch bank management record' });
  }
});

// PUT /api/bankManagement/:id - Update bank management record
router.put('/:id', async (req, res) => {
  try {
    const updateData = {
      bank_name: req.body.bank_name,
      account_name: req.body.account_name,
      account_number: req.body.account_number,
      branch: req.body.branch,
      ifsc_code: req.body.ifsc_code,
      status: req.body.status,
      updated_at: new Date(),
    };

    const record = await BankManagement.findOneAndUpdate(
      { id: parseInt(req.params.id) },
      updateData,
      { new: true, runValidators: true }
    ).lean();

    if (!record) {
      return res.status(404).json({ message: 'Bank management record not found' });
    }

    res.json({ data: record, message: 'Bank management record updated successfully' });
  } catch (error) {
    console.error('Error updating bank management record:', error);
    res.status(500).json({ message: error.message || 'Failed to update bank management record' });
  }
});

// POST /api/bankManagement - Create new bank management record
router.post('/', async (req, res) => {
  try {
    const newRecord = new BankManagement({
      bank_name: req.body.bank_name,
      account_name: req.body.account_name,
      account_number: req.body.account_number,
      branch: req.body.branch,
      ifsc_code: req.body.ifsc_code,
      status: req.body.status || 'Enable',
      updated_at: new Date(),
      created_at: new Date(),
    });

    const savedRecord = await newRecord.save();
    res.status(201).json({ data: savedRecord, message: 'Bank management record created successfully' });
  } catch (error) {
    console.error('Error creating bank management record:', error);
    res.status(500).json({ message: error.message || 'Failed to create bank management record' });
  }
});

// DELETE /api/bankManagement/:id - Delete bank management record
router.delete('/:id', async (req, res) => {
  try {
    const record = await BankManagement.findOneAndDelete({ id: parseInt(req.params.id) });
    if (!record) {
      return res.status(404).json({ message: 'Bank management record not found' });
    }
    res.json({ message: 'Bank management record deleted successfully' });
  } catch (error) {
    console.error('Error deleting bank management record:', error);
    res.status(500).json({ message: error.message || 'Failed to delete bank management record' });
  }
});

export default router;
