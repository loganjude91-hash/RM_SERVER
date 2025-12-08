import express from 'express';
import { authenticate } from '../middleware/auth.js';
import CouponManagement from '../models/CouponManagement.js';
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

// Ensure sample couponManagement records exist
const ensureSampleCouponManagements = async () => {
  const existingCount = await CouponManagement.estimatedDocumentCount();
  if (existingCount > 0) return;

  const { memberId, memberAccount } = await getDefaultMemberContext();
  const now = new Date();
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const nextWeek = new Date(now);
  nextWeek.setDate(nextWeek.getDate() + 7);
  const lastWeek = new Date(now);
  lastWeek.setDate(lastWeek.getDate() - 7);
  
  // Sample records - customize as needed
  const sampleRecords = [
    {
      user_id: memberId,
      member_account: memberAccount,
      the_amount: 50.00,
      state: 'active',
      end_time: tomorrow,
      add_time: now,
      last_modified: now,
    },
    {
      user_id: memberId,
      member_account: memberAccount,
      the_amount: 100.00,
      state: 'active',
      end_time: nextWeek,
      add_time: lastWeek,
      last_modified: lastWeek,
    },
    {
      user_id: memberId,
      member_account: memberAccount,
      the_amount: 25.00,
      state: 'used',
      end_time: lastWeek,
      add_time: new Date(lastWeek.getTime() - 7 * 24 * 60 * 60 * 1000),
      last_modified: lastWeek,
    },
    {
      user_id: memberId,
      member_account: memberAccount,
      the_amount: 75.00,
      state: 'expired',
      end_time: new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000),
      add_time: new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000),
      last_modified: new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000),
    },
    {
      user_id: memberId,
      member_account: memberAccount,
      the_amount: 150.00,
      state: 'active',
      end_time: nextWeek,
      add_time: new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000),
      last_modified: new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000),
    },
  ];

  for (const recordData of sampleRecords) {
    const record = new CouponManagement(recordData);
    await record.save();
  }
  
  console.log(`✅ Created sample couponManagement records`);
};

// GET /api/couponManagement/list - Get couponManagement records with filtering and pagination
router.get('/list', async (req, res) => {
  try {
    await ensureSampleCouponManagements();
    
    const { page = 1, limit = 10, ...filters } = req.query;
    const query = {};
    
    if (filters.id) {
      applyAutoIdFilter(query, 'id', filters.id);
    }
    
    if (filters.user_id) {
      query.user_id = new RegExp(filters.user_id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    }
    
    if (filters.member_account) {
      query.member_account = new RegExp(filters.member_account.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    }
    
    if (filters.state) {
      query.state = filters.state;
    }
    
    // Date range filters
    if (filters.start_date || filters.end_date) {
      query.add_time = {};
      if (filters.start_date) {
        query.add_time.$gte = new Date(filters.start_date);
      }
      if (filters.end_date) {
        const endDate = new Date(filters.end_date);
        endDate.setHours(23, 59, 59, 999);
        query.add_time.$lte = endDate;
      }
    }

    // Pagination
    const numericLimit = parseInt(limit, 10) || 10;
    const numericPage = parseInt(page, 10) || 1;
    
    // Fetch records
    const records = await CouponManagement.find(query)
      .limit(numericLimit)
      .skip((numericPage - 1) * numericLimit)
      .sort({ created_at: -1, id: -1 })
      .lean();
    
    const total = await CouponManagement.countDocuments(query);
    
    res.json({
      data: records,
      totalPages: Math.ceil(total / numericLimit),
      currentPage: numericPage,
      total
    });
  } catch (error) {
    console.error('Error fetching couponManagement:', error);
    res.status(500).json({
      message: error.message || 'Failed to fetch couponManagement',
      data: [],
      total: 0
    });
  }
});

// POST /api/couponManagement - Create a new coupon management record
router.post('/', async (req, res) => {
  try {
    const recordData = {
      user_id: req.body.user_id,
      member_account: req.body.member_account,
      the_amount: req.body.the_amount || 0,
      state: req.body.state || 'active',
      end_time: req.body.end_time ? new Date(req.body.end_time) : new Date(),
      add_time: req.body.add_time ? new Date(req.body.add_time) : new Date(),
      last_modified: new Date(),
    };

    const record = new CouponManagement(recordData);
    await record.save();

    res.status(201).json({
      message: 'Coupon management record created successfully',
      data: record
    });
  } catch (error) {
    console.error('Error creating couponManagement:', error);
    res.status(500).json({
      message: error.message || 'Failed to create coupon management record'
    });
  }
});

// PUT /api/couponManagement/:id - Update a coupon management record
router.put('/:id', async (req, res) => {
  try {
    const recordId = req.params.id;
    const updateData = {
      user_id: req.body.user_id,
      member_account: req.body.member_account,
      the_amount: req.body.the_amount,
      state: req.body.state,
      end_time: req.body.end_time ? new Date(req.body.end_time) : undefined,
      add_time: req.body.add_time ? new Date(req.body.add_time) : undefined,
      last_modified: new Date(),
    };

    // Remove undefined fields
    Object.keys(updateData).forEach(key => {
      if (updateData[key] === undefined) {
        delete updateData[key];
      }
    });

    const record = await CouponManagement.findOneAndUpdate(
      { id: parseInt(recordId) },
      updateData,
      { new: true, runValidators: true }
    );

    if (!record) {
      return res.status(404).json({
        message: 'Coupon management record not found'
      });
    }

    res.json({
      message: 'Coupon management record updated successfully',
      data: record
    });
  } catch (error) {
    console.error('Error updating couponManagement:', error);
    res.status(500).json({
      message: error.message || 'Failed to update coupon management record'
    });
  }
});

// DELETE /api/couponManagement/:id - Delete a coupon management record
router.delete('/:id', async (req, res) => {
  try {
    const recordId = req.params.id;
    const record = await CouponManagement.findOneAndDelete({ id: parseInt(recordId) });

    if (!record) {
      return res.status(404).json({
        message: 'Coupon management record not found'
      });
    }

    res.json({
      message: 'Coupon management record deleted successfully'
    });
  } catch (error) {
    console.error('Error deleting couponManagement:', error);
    res.status(500).json({
      message: error.message || 'Failed to delete coupon management record'
    });
  }
});

export default router;
