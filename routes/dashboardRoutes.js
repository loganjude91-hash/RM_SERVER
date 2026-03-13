import express from 'express';
import { authenticate } from '../middleware/auth.js';
import Member from '../models/Member.js';
import LoginRecord from '../models/LoginRecord.js';
import User from '../models/User.js';
import RechargeManagement from '../models/RechargeManagement.js';
import WithdrawalManagement from '../models/WithdrawalManagement.js';
import CommodityOrder from '../models/CommodityOrder.js';

const router = express.Router();
router.use(authenticate);

console.log('✅ Dashboard routes loaded - /stats endpoint available');

router.get('/summary', async (req, res) => {
  try {
    const totalMembers = await Member.countDocuments();
    const onlineMembers = await Member.countDocuments({ online_status: 'Online' });
    const totalLoginRecords = await LoginRecord.countDocuments();
    
    // Count online users from loginrecords table (state = 'Online')
    const onlineUsersFromRecords = await LoginRecord.countDocuments({ state: 'Online' });
    
    // Count online CP users (admin logins with state = 'Online')
    const onlineCPUsers = await LoginRecord.countDocuments({ 
      state: 'Online',
      member_account: { $ne: 'User' } // Not "User" means CP/admin logins
    });
    
    // Count online UP users (member_account = 'User' with state = 'Online')
    const onlineUPUsers = await LoginRecord.countDocuments({ 
      state: 'Online',
      member_account: 'User'
    });
    
    // Get recent login records
    // Note: LoginRecord.member_id is a String, not a reference, so we don't populate
    const recentLogins = await LoginRecord.find()
      .sort({ login_time: -1 })
      .limit(10)
      .lean();

    res.json({
      totalMembers,
      onlineMembers,
      totalLoginRecords,
      onlineUsersFromRecords, // Total online users from loginrecords
      onlineCPUsers, // Online CP/admin users
      onlineUPUsers, // Online UP users
      recentLogins: recentLogins.map(record => ({
        id: record.id || (record._id ? String(record._id) : '-'), // _id is Int32 (Number), convert to string
        member_id: record.member_id,
        member_account: record.member_account,
        ip_address: record.ip_address,
        login_time: record.login_time ? new Date(record.login_time).getTime() : Date.now(),
        state: record.state || 'Offline',
        nation: record.nation,
        area: record.area,
        city: record.city
      }))
    });
  } catch (error) {
    console.error('Dashboard summary error:', error);
    res.status(500).json({ message: error.message });
  }
});

// Dashboard statistics endpoint for CP dashboard
router.get('/stats', async (req, res) => {
  console.log('📊 Dashboard stats endpoint called');
  try {
    // 1. Total Registrants - count of users in users db table
    const totalRegistrants = await User.countDocuments().catch(() => 0);

    // 2. Total Recharge Amount - sum of recharge_amount where state='success'
    const totalRechargeAmount = await RechargeManagement.aggregate([
      { $match: { state: 'success' } },
      { $group: { _id: null, total: { $sum: { $ifNull: ['$recharge_amount', 0] } } } }
    ]).catch(() => []);
    const rechargeAmount = totalRechargeAmount.length > 0 && totalRechargeAmount[0].total ? totalRechargeAmount[0].total : 0;

    // 3. Total Withdrawal Amount - sum of withdrawal_amount where processing_status='Success'
    const totalWithdrawalAmount = await WithdrawalManagement.aggregate([
      { $match: { processing_status: 'Success' } },
      { $group: { _id: null, total: { $sum: { $ifNull: ['$withdrawal_amount', 0] } } } }
    ]).catch(() => []);
    const withdrawalAmount = totalWithdrawalAmount.length > 0 && totalWithdrawalAmount[0].total ? totalWithdrawalAmount[0].total : 0;

    // 4. Deposit and Withdrawal Difference - total recharge amount - total withdrawal amount
    const depositWithdrawalDiff = rechargeAmount - withdrawalAmount;

    // 5. Total Recharge Number - count of distinct users from success recharge records (group by user_id)
    const totalRechargeNumber = await RechargeManagement.aggregate([
      { $match: { state: 'success', user_id: { $exists: true, $ne: null, $ne: '' } } },
      { $group: { _id: '$user_id' } },
      { $count: 'count' }
    ]).catch(() => []);
    const rechargeNumber = totalRechargeNumber.length > 0 && totalRechargeNumber[0].count ? totalRechargeNumber[0].count : 0;

    // 6. Total Withdrawal Number - count of distinct users from success withdrawal records (group by member_id or member_account)
    const totalWithdrawalNumber = await WithdrawalManagement.aggregate([
      { $match: { processing_status: 'Success' } },
      { $group: { 
        _id: { 
          $cond: [
            { 
              $and: [
                { $ne: ['$user_id', null] },
                { $ne: ['$user_id', ''] }
              ]
            },
            '$user_id',
            '$member_account'
          ]
        }
      }},
      { $count: 'count' }
    ]).catch(() => []);
    const withdrawalNumber = totalWithdrawalNumber.length > 0 && totalWithdrawalNumber[0].count ? totalWithdrawalNumber[0].count : 0;

    // 7. Total Order Amount - count of settled bookings from commodityorders table
    const totalOrderAmount = await CommodityOrder.countDocuments({ state: 'Settled' }).catch(() => 0);

    // 8. Online Users - count from loginrecords where state='Online'
    const onlineUsers = await LoginRecord.countDocuments({ state: 'Online' }).catch(() => 0);

    res.json({
      totalRegistrants: totalRegistrants || 0,
      onlineUsers: onlineUsers || 0,
      totalRechargeAmount: rechargeAmount || 0,
      totalWithdrawalAmount: withdrawalAmount || 0,
      depositWithdrawalDiff: depositWithdrawalDiff || 0,
      totalRechargeNumber: rechargeNumber || 0,
      totalWithdrawalNumber: withdrawalNumber || 0,
      totalOrderAmount: totalOrderAmount || 0
    });
  } catch (error) {
    console.error('Error fetching dashboard stats:', error);
    console.error('Error stack:', error.stack);
    res.status(500).json({ 
      message: error.message || 'Failed to fetch dashboard statistics',
      error: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  }
});

export default router;

