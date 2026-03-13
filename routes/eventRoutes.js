import express from 'express';
import multer from 'multer';
import { authenticate, authenticateUser } from '../middleware/auth.js';
import CheckInRecord from '../models/CheckInRecord.js';
import SignInConfiguration from '../models/SignInConfiguration.js';
import RechargeReward from '../models/RechargeReward.js';
import RechargeRewardConfiguration from '../models/RechargeRewardConfiguration.js';
import LotteryManagement from '../models/LotteryManagement.js';
import CardDrawRecord from '../models/CardDrawRecord.js';
import CouponRecord from '../models/CouponRecord.js';
import ResetMissionReward from '../models/ResetMissionReward.js';
import EventPoster from '../models/EventPoster.js';
import Member from '../models/Member.js';
import { applyAutoIdFilter } from '../utils/autoId.js';
import { uploadToGridFS, getFileFromGridFS, deleteFileFromGridFS } from '../utils/gridfs.js';

const router = express.Router();
// Apply authentication selectively - skip for image serving routes
router.use((req, res, next) => {
  if (req.path.startsWith('/poster/image/')) {
    return next();
  }
  authenticate(req, res, next);
});

// Check In Records
router.get('/sign-in', async (req, res) => {
  try {
    const { page = 1, limit = 10, ...filters } = req.query;
    const query = {};
    
    // Handle ID filter
    if (filters.id) {
      query.id = Number(filters.id);
    }
    
    // Handle User ID filter
    if (filters.user_id) {
      applyAutoIdFilter(query, 'user_id', filters.user_id);
    }
    
    // Handle Member ID filter (legacy support)
    if (filters.member_id) {
      applyAutoIdFilter(query, 'user_id', filters.member_id);
    }
    
    // Handle Member Account filter
    if (filters.member_account) {
      query.member_account = new RegExp(filters.member_account, 'i');
    }
    
    // Handle Check-In Date range filter
    if (filters.start_date || filters.end_date) {
      query.check_in_date = {};
      if (filters.start_date) {
        query.check_in_date.$gte = new Date(filters.start_date);
      }
      if (filters.end_date) {
        const endDate = new Date(filters.end_date);
        endDate.setHours(23, 59, 59, 999); // Include the entire end date
        query.check_in_date.$lte = endDate;
      }
    }
    
    const records = await CheckInRecord.find(query)
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .sort({ check_in_time: -1 });
    
    const total = await CheckInRecord.countDocuments(query);
    res.json({ data: records, totalPages: Math.ceil(total / limit), currentPage: page, total });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

router.put('/sign-in/:id', async (req, res) => {
  try {
    const record = await CheckInRecord.findByIdAndUpdate(
      Number(req.params.id) || req.params.id,
      req.body,
      { new: true }
    );
    if (!record) return res.status(404).json({ message: 'Record not found' });
    res.json(record);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

router.delete('/sign-in/:id', async (req, res) => {
  try {
    const record = await CheckInRecord.findByIdAndDelete(
      Number(req.params.id) || req.params.id
    );
    if (!record) return res.status(404).json({ message: 'Record not found' });
    res.json({ message: 'Record deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// GET /api/events/sign-in/status - Get user's sign-in status (requires user authentication)
router.get('/sign-in/status', authenticateUser, async (req, res) => {
  try {
    const user = req.user;
    
    // Get today's date range
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    // Check if user has signed in today
    const todayCheckIn = await CheckInRecord.findOne({
      user_id: String(user._id),
      check_in_date: {
        $gte: today,
        $lt: tomorrow
      }
    });

    // Get the most recent check-in to get consecutive days
    const lastCheckIn = await CheckInRecord.findOne({
      user_id: String(user._id)
    }).sort({ check_in_date: -1 });

    res.json({
      success: true,
      hasSignedInToday: !!todayCheckIn,
      consecutiveDays: todayCheckIn?.check_in_days || lastCheckIn?.check_in_days || 0,
      lastCheckInDate: lastCheckIn?.check_in_date || null
    });
  } catch (error) {
    console.error('Error fetching sign-in status:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to fetch sign-in status'
    });
  }
});

// POST /api/events/sign-in - User sign-in endpoint (requires user authentication)
router.post('/sign-in', authenticateUser, async (req, res) => {
  try {
    const user = req.user; // User from authenticateUser middleware
    
    console.log('🔍 Sign-in attempt:', {
      userId: user._id,
      mobileNumber: user.mobile_number
    });
    
    // Get mobile number directly from user (no country code normalization needed)
    // Just trim whitespace - account_number stores the phone number as-is
    const phoneNumber = user.mobile_number ? user.mobile_number.trim() : '';
    
    if (!phoneNumber) {
      return res.status(400).json({
        success: false,
        message: 'Mobile number not found in user account. Please contact support.'
      });
    }
    
    console.log('📱 Phone number:', phoneNumber);
    
    // Find member record using account_number (which matches mobile_number)
    // Try multiple search strategies to find the member
    let member = null;
    
    // Strategy 1: Exact match with phone number (as stored in account_number)
    member = await Member.findOne({ 
      account_number: phoneNumber 
    });
    
    // Strategy 2: Case-insensitive regex match (in case of formatting differences)
    if (!member) {
      member = await Member.findOne({ 
        account_number: new RegExp(`^${phoneNumber.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i')
      });
    }
    
    // Strategy 3: Try finding by member_id as fallback
    if (!member) {
      member = await Member.findOne({ 
        member_id: String(user._id) 
      });
    }
    
    console.log('🔎 Member search result:', member ? {
      found: true,
      member_id: member.member_id,
      account_number: member.account_number,
      reset_task_attempts: member.reset_task_attempts
    } : 'Not found');
    
    // If member still not found, return error
    if (!member) {
      console.log('❌ Member not found for user:', {
        userId: user._id,
        mobileNumber: user.mobile_number,
        normalizedPhoneNumber: normalizedPhoneNumber
      });
      return res.status(404).json({
        success: false,
        message: 'Member record not found. Please contact support.'
      });
    }

    console.log('✅ Member found:', {
      member_id: member.member_id,
      account_number: member.account_number,
      reset_task_attempts: member.reset_task_attempts
    });

    // Check if user has completed 3 sets (reset_task_attempts === 3)
    // If not completed, show pending sets message instead of "not found" error
    if (member.reset_task_attempts !== 3) {
      const completedSets = member.reset_task_attempts || 0;
      const remainingSets = 3 - completedSets;
      console.log('⚠️ Task not completed:', {
        completedSets,
        remainingSets
      });
      return res.status(400).json({
        success: false,
        message: `You have ${remainingSets} more set${remainingSets !== 1 ? 's' : ''} of bookings pending. Please complete all 3 sets before signing in. Current progress: ${completedSets}/3 sets completed.`
      });
    }

    // Get today's date (start of day)
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    // Check if user has already signed in today
    const todayCheckIn = await CheckInRecord.findOne({
      user_id: String(user._id),
      check_in_date: {
        $gte: today,
        $lt: tomorrow
      }
    });

    if (todayCheckIn) {
      return res.status(400).json({
        success: false,
        message: 'You have already signed in today. You can only sign in once per day.'
      });
    }

    // Get the most recent check-in record to calculate consecutive days
    const lastCheckIn = await CheckInRecord.findOne({
      user_id: String(user._id)
    }).sort({ check_in_date: -1 });

    let consecutiveDays = 1;
    let checkInDate = new Date();
    checkInDate.setHours(0, 0, 0, 0);

    if (lastCheckIn) {
      const lastCheckInDate = new Date(lastCheckIn.check_in_date);
      lastCheckInDate.setHours(0, 0, 0, 0);
      
      const daysDiff = Math.floor((checkInDate - lastCheckInDate) / (1000 * 60 * 60 * 24));
      
      if (daysDiff === 1) {
        // Consecutive day
        consecutiveDays = (lastCheckIn.check_in_days || 1) + 1;
        
        // Reset to 1 if we've completed 7 days (7-day cycle)
        if (consecutiveDays > 7) {
          consecutiveDays = 1;
        }
      } else if (daysDiff > 1) {
        // Gap in sign-ins, reset to day 1
        consecutiveDays = 1;
      } else {
        // Same day (shouldn't happen due to earlier check, but handle it)
        consecutiveDays = lastCheckIn.check_in_days || 1;
      }
    }

    // Get award amount from SignInConfiguration if available
    let awardAmount = 0;
    const signInConfig = await SignInConfiguration.findOne({
      consecutive_check_in: consecutiveDays
    });
    if (signInConfig) {
      awardAmount = signInConfig.award_amount || 0;
    }

    // Create check-in record
    const checkInRecord = new CheckInRecord({
      user_id: String(user._id),
      member_account: member.account_number,
      check_in_date: checkInDate,
      check_in_days: consecutiveDays,
      award_amount: awardAmount,
      check_in_time: new Date()
    });

    await checkInRecord.save();

    res.status(201).json({
      success: true,
      message: `Sign-in successful! Day ${consecutiveDays} of 7.${awardAmount > 0 ? ` You earned ${awardAmount} reward.` : ''}`,
      data: {
        consecutiveDays,
        totalDays: 7,
        awardAmount,
        checkInDate: checkInDate.toISOString().split('T')[0]
      }
    });

  } catch (error) {
    console.error('Error processing sign-in:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to process sign-in. Please try again.'
    });
  }
});

// Sign In Configuration
router.get('/sign-in-configuration', async (req, res) => {
  try {
    const { page = 1, limit = 100 } = req.query;
    
    const records = await SignInConfiguration.find()
      .sort({ consecutive_check_in: 1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);
    
    const total = await SignInConfiguration.countDocuments();
    res.json({ data: records, totalPages: Math.ceil(total / limit), currentPage: page, total });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

router.post('/sign-in-configuration', async (req, res) => {
  try {
    const config = new SignInConfiguration(req.body);
    await config.save();
    res.status(201).json(config);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

router.put('/sign-in-configuration/:id', async (req, res) => {
  try {
    const record = await SignInConfiguration.findByIdAndUpdate(
      Number(req.params.id) || req.params.id,
      req.body,
      { new: true }
    );
    if (!record) return res.status(404).json({ message: 'Record not found' });
    res.json(record);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

router.delete('/sign-in-configuration/:id', async (req, res) => {
  try {
    const record = await SignInConfiguration.findByIdAndDelete(
      Number(req.params.id) || req.params.id
    );
    if (!record) return res.status(404).json({ message: 'Record not found' });
    res.json({ message: 'Record deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Recharge Rewards
router.get('/recharge-reward', async (req, res) => {
  try {
    const { page = 1, limit = 10, ...filters } = req.query;
    const query = {};
    if (filters.user_id) applyAutoIdFilter(query, 'user_id', filters.user_id);
    if (filters.member_account) query.member_account = new RegExp(filters.member_account, 'i');
    
    const records = await RechargeReward.find(query)
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .sort({ bonus_time: -1 });
    
    const total = await RechargeReward.countDocuments(query);
    res.json({ data: records, totalPages: Math.ceil(total / limit), currentPage: page, total });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Lottery Management
router.get('/lottery', async (req, res) => {
  try {
    const { page = 1, limit = 10, ...filters } = req.query;
    console.log('📊 Lottery filters received:', filters);
    
    const query = {};
    if (filters.member_id) applyAutoIdFilter(query, 'user_id', filters.member_id);
    if (filters.member_account) query.member_account = new RegExp(filters.member_account.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    if (filters.types_of_winning) query.types_of_winning = new RegExp(filters.types_of_winning.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    if (filters.state) {
      query.state = new RegExp(`^${filters.state.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
      console.log('🔍 State filter applied:', query.state);
    }
    if (filters.lottery_type) query.reward_type = filters.lottery_type;
    if (filters.lottery_status) query.lottery_status = filters.lottery_status;
    
    // Date range filter for get_raffle_time
    if (filters.start_date || filters.end_date) {
      query.get_raffle_time = {};
      if (filters.start_date) {
        query.get_raffle_time.$gte = new Date(filters.start_date);
      }
      if (filters.end_date) {
        const endDate = new Date(filters.end_date);
        endDate.setHours(23, 59, 59, 999);
        query.get_raffle_time.$lte = endDate;
      }
    }
    
    console.log('📝 MongoDB query:', JSON.stringify(query, null, 2));
    
    const records = await LotteryManagement.find(query)
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .sort({ get_raffle_time: -1, id: -1 });
    
    const total = await LotteryManagement.countDocuments(query);
    console.log(`✅ Found ${total} records, returning ${records.length} for page ${page}`);
    
    res.json({ data: records, totalPages: Math.ceil(total / limit), currentPage: page, total });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

router.put('/lottery/:id', async (req, res) => {
  try {
    // _id is now Int32 (Number), findByIdAndUpdate accepts number or string
    const record = await LotteryManagement.findByIdAndUpdate(Number(req.params.id) || req.params.id, req.body, { new: true });
    if (!record) return res.status(404).json({ message: 'Record not found' });
    res.json(record);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// Card Draw Records
router.get('/card-draw', async (req, res) => {
  try {
    const { page = 1, limit = 10, ...filters } = req.query;
    const query = {};
    if (filters.user_id) applyAutoIdFilter(query, 'user_id', filters.user_id);
    if (filters.member_account) query.member_account = new RegExp(escapeRegex(filters.member_account), 'i');
    if (filters.reward_type) query.reward_type = filters.reward_type;
    if (filters.lottery_status) query.lottery_status = filters.lottery_status;
    if (filters.start_date || filters.end_date) {
      query.add_time = {};
      if (filters.start_date) {
        const startDate = new Date(filters.start_date);
        startDate.setHours(0, 0, 0, 0);
        query.add_time.$gte = startDate;
      }
      if (filters.end_date) {
        const endDate = new Date(filters.end_date);
        endDate.setHours(23, 59, 59, 999);
        query.add_time.$lte = endDate;
      }
    }
    
    const records = await CardDrawRecord.find(query)
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .sort({ add_time: -1, id: -1 });
    
    const total = await CardDrawRecord.countDocuments(query);
    res.json({ data: records, totalPages: Math.ceil(total / limit), currentPage: page, total });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

router.put('/card-draw/:id', async (req, res) => {
  try {
    const updateData = { ...req.body };
    updateData.last_modified = new Date();
    
    const record = await CardDrawRecord.findByIdAndUpdate(
      Number(req.params.id) || req.params.id,
      updateData,
      { new: true, runValidators: true }
    );
    
    if (!record) return res.status(404).json({ message: 'Card draw record not found' });
    res.json(record);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

router.post('/card-draw', async (req, res) => {
  try {
    const record = new CardDrawRecord(req.body);
    await record.save();
    res.status(201).json(record);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

router.delete('/card-draw/:id', async (req, res) => {
  try {
    const record = await CardDrawRecord.findByIdAndDelete(Number(req.params.id) || req.params.id);
    if (!record) return res.status(404).json({ message: 'Card draw record not found' });
    res.json({ message: 'Card draw record deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Coupon Records
router.get('/coupon', async (req, res) => {
  try {
    const { page = 1, limit = 10, ...filters } = req.query;
    const query = {};
    if (filters.member_id) applyAutoIdFilter(query, 'user_id', filters.member_id);
    if (filters.member_account) query.member_account = new RegExp(filters.member_account, 'i');
    
    const records = await CouponRecord.find(query)
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .sort({ bonus_time: -1 });
    
    const total = await CouponRecord.countDocuments(query);
    res.json({ data: records, totalPages: Math.ceil(total / limit), currentPage: page, total });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Reset Mission Rewards
router.get('/reset-mission', async (req, res) => {
  try {
    const { page = 1, limit = 10, ...filters } = req.query;
    const query = {};
    
    if (filters.id) {
      applyAutoIdFilter(query, 'id', filters.id);
    }
    
    if (filters.user_id || filters.member_id) {
      applyAutoIdFilter(query, 'user_id', filters.user_id || filters.member_id);
    }
    
    if (filters.member_account) {
      query.member_account = new RegExp(filters.member_account.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    }
    
    if (filters.state) {
      query.state = filters.state;
    }
    
    // Date range filters
    if (filters.start_date || filters.end_date) {
      query.reset_time = {};
      if (filters.start_date) {
        query.reset_time.$gte = new Date(filters.start_date);
      }
      if (filters.end_date) {
        const endDate = new Date(filters.end_date);
        endDate.setHours(23, 59, 59, 999);
        query.reset_time.$lte = endDate;
      }
    }
    
    const numericLimit = parseInt(limit, 10) || 10;
    const numericPage = parseInt(page, 10) || 1;
    
    const records = await ResetMissionReward.find(query)
      .limit(numericLimit)
      .skip((numericPage - 1) * numericLimit)
      .sort({ reset_time: -1, id: -1 })
      .lean();
    
    const total = await ResetMissionReward.countDocuments(query);
    res.json({ data: records, totalPages: Math.ceil(total / numericLimit), currentPage: numericPage, total });
  } catch (error) {
    console.error('Error fetching reset mission rewards:', error);
    res.status(500).json({ message: error.message || 'Failed to fetch reset mission rewards', data: [], total: 0 });
  }
});

// POST /api/events/reset-mission - Create a new reset mission reward
router.post('/reset-mission', async (req, res) => {
  try {
    const recordData = {
      user_id: req.body.user_id,
      member_account: req.body.member_account,
      award_amount: req.body.award_amount || 0,
      state: req.body.state || 'pending',
      reset_time: req.body.reset_time ? new Date(req.body.reset_time) : new Date(),
    };

    const record = new ResetMissionReward(recordData);
    await record.save();

    res.status(201).json({
      message: 'Reset mission reward created successfully',
      data: record
    });
  } catch (error) {
    console.error('Error creating reset mission reward:', error);
    res.status(500).json({
      message: error.message || 'Failed to create reset mission reward'
    });
  }
});

// PUT /api/events/reset-mission/:id - Update a reset mission reward
router.put('/reset-mission/:id', async (req, res) => {
  try {
    const recordId = req.params.id;
    const updateData = {
      user_id: req.body.user_id,
      member_account: req.body.member_account,
      award_amount: req.body.award_amount,
      state: req.body.state,
      reset_time: req.body.reset_time ? new Date(req.body.reset_time) : undefined,
    };

    // Remove undefined fields
    Object.keys(updateData).forEach(key => {
      if (updateData[key] === undefined) {
        delete updateData[key];
      }
    });

    const record = await ResetMissionReward.findOneAndUpdate(
      { id: parseInt(recordId) },
      updateData,
      { new: true, runValidators: true }
    );

    if (!record) {
      return res.status(404).json({
        message: 'Reset mission reward not found'
      });
    }

    res.json({
      message: 'Reset mission reward updated successfully',
      data: record
    });
  } catch (error) {
    console.error('Error updating reset mission reward:', error);
    res.status(500).json({
      message: error.message || 'Failed to update reset mission reward'
    });
  }
});

// DELETE /api/events/reset-mission/:id - Delete a reset mission reward
router.delete('/reset-mission/:id', async (req, res) => {
  try {
    const recordId = req.params.id;
    const record = await ResetMissionReward.findOneAndDelete({ id: parseInt(recordId) });

    if (!record) {
      return res.status(404).json({
        message: 'Reset mission reward not found'
      });
    }

    res.json({
      message: 'Reset mission reward deleted successfully'
    });
  } catch (error) {
    console.error('Error deleting reset mission reward:', error);
    res.status(500).json({
      message: error.message || 'Failed to delete reset mission reward'
    });
  }
});

// Configure multer for GridFS uploads
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed'));
    }
  }
});

// Upload image to GridFS for event posters
router.post('/poster/upload-image', upload.single('image'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'No image file provided' });
    }

    const fileId = await uploadToGridFS(
      req.file.buffer,
      req.file.originalname,
      req.file.mimetype
    );

    const imageUrl = `/api/events/poster/image/${fileId}`;

    res.json({
      success: true,
      message: 'Image uploaded successfully',
      url: imageUrl,
      path: imageUrl,
      imageUrl: imageUrl,
      fileId: fileId
    });
  } catch (error) {
    console.error('Error uploading image to GridFS:', error);
    res.status(500).json({ 
      message: error.message || 'Failed to process image upload' 
    });
  }
});

// Serve images from GridFS (public route)
router.get('/poster/image/:fileId', async (req, res) => {
  try {
    const { fileId } = req.params;
    const { stream, metadata } = await getFileFromGridFS(fileId);
    
    res.setHeader('Content-Type', metadata.contentType || 'image/jpeg');
    res.setHeader('Content-Length', metadata.length);
    stream.pipe(res);
  } catch (error) {
    console.error('Error serving image from GridFS:', error);
    res.status(404).json({ message: 'Image not found' });
  }
});

// Event Posters - GET with filters
router.get('/poster', async (req, res) => {
  try {
    const { page = 1, limit = 10, ...filters } = req.query;
    const query = {};
    
    if (filters.id) {
      applyAutoIdFilter(query, 'id', filters.id);
    }
    
    if (filters.language) {
      query.language = filters.language;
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
    
    const numericLimit = parseInt(limit, 10) || 10;
    const numericPage = parseInt(page, 10) || 1;
    
    const posters = await EventPoster.find(query)
      .limit(numericLimit)
      .skip((numericPage - 1) * numericLimit)
      .sort({ created_at: -1, id: -1 })
      .lean();
    
    const total = await EventPoster.countDocuments(query);
    res.json({ data: posters, totalPages: Math.ceil(total / numericLimit), currentPage: numericPage, total });
  } catch (error) {
    console.error('Error fetching event posters:', error);
    res.status(500).json({ message: error.message || 'Failed to fetch event posters', data: [], total: 0 });
  }
});

// POST /api/events/poster - Create a new event poster
router.post('/poster', async (req, res) => {
  try {
    const recordData = {
      language: req.body.language || 'en',
      picture_url: req.body.picture_url || '',
      add_time: req.body.add_time ? new Date(req.body.add_time) : new Date(),
      last_modified: new Date(),
    };

    const poster = new EventPoster(recordData);
    await poster.save();

    res.status(201).json({
      message: 'Event poster created successfully',
      data: poster
    });
  } catch (error) {
    console.error('Error creating event poster:', error);
    res.status(500).json({
      message: error.message || 'Failed to create event poster'
    });
  }
});

// PUT /api/events/poster/:id - Update an event poster
router.put('/poster/:id', async (req, res) => {
  try {
    const recordId = req.params.id;
    const updateData = {
      language: req.body.language,
      picture_url: req.body.picture_url,
      add_time: req.body.add_time ? new Date(req.body.add_time) : undefined,
      last_modified: new Date(),
    };

    // Remove undefined fields
    Object.keys(updateData).forEach(key => {
      if (updateData[key] === undefined) {
        delete updateData[key];
      }
    });

    const poster = await EventPoster.findOneAndUpdate(
      { id: parseInt(recordId) },
      updateData,
      { new: true, runValidators: true }
    );

    if (!poster) {
      return res.status(404).json({
        message: 'Event poster not found'
      });
    }

    res.json({
      message: 'Event poster updated successfully',
      data: poster
    });
  } catch (error) {
    console.error('Error updating event poster:', error);
    res.status(500).json({
      message: error.message || 'Failed to update event poster'
    });
  }
});

// DELETE /api/events/poster/:id - Delete an event poster
router.delete('/poster/:id', async (req, res) => {
  try {
    const recordId = req.params.id;
    const poster = await EventPoster.findOne({ id: parseInt(recordId) });

    if (!poster) {
      return res.status(404).json({
        message: 'Event poster not found'
      });
    }

    // If picture_url is a GridFS URL, delete the file from GridFS
    if (poster.picture_url && poster.picture_url.includes('/image/')) {
      const fileIdMatch = poster.picture_url.match(/\/image\/([^\/]+)/);
      if (fileIdMatch && fileIdMatch[1]) {
        try {
          await deleteFileFromGridFS(fileIdMatch[1]);
        } catch (error) {
          console.error('Error deleting image from GridFS:', error);
          // Continue with poster deletion even if image deletion fails
        }
      }
    }

    await EventPoster.findOneAndDelete({ id: parseInt(recordId) });

    res.json({
      message: 'Event poster deleted successfully'
    });
  } catch (error) {
    console.error('Error deleting event poster:', error);
    res.status(500).json({
      message: error.message || 'Failed to delete event poster'
    });
  }
});

// Recharge Reward Configuration (Bonus Rules)
router.get('/recharge-reward-configuration', async (req, res) => {
  try {
    const { page = 1, limit = 10, ...filters } = req.query;
    const query = {};
    
    if (filters.id) query.id = Number(filters.id);
    if (filters.reward_type) query.reward_type = new RegExp(filters.reward_type, 'i');
    if (filters.state && filters.state !== 'all') query.state = filters.state;
    
    const records = await RechargeRewardConfiguration.find(query)
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .sort({ id: -1 });
    
    const total = await RechargeRewardConfiguration.countDocuments(query);
    res.json({ data: records, totalPages: Math.ceil(total / limit), currentPage: page, total });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

router.post('/recharge-reward-configuration', async (req, res) => {
  try {
    const record = new RechargeRewardConfiguration(req.body);
    await record.save();
    res.status(201).json(record);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

router.put('/recharge-reward-configuration/:id', async (req, res) => {
  try {
    const record = await RechargeRewardConfiguration.findByIdAndUpdate(
      Number(req.params.id) || req.params.id, 
      req.body, 
      { new: true }
    );
    if (!record) return res.status(404).json({ message: 'Configuration not found' });
    res.json(record);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

router.delete('/recharge-reward-configuration/:id', async (req, res) => {
  try {
    const record = await RechargeRewardConfiguration.findByIdAndDelete(Number(req.params.id) || req.params.id);
    if (!record) return res.status(404).json({ message: 'Configuration not found' });
    res.json({ message: 'Configuration deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;

