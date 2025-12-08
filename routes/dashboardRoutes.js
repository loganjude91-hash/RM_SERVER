import express from 'express';
import { authenticate } from '../middleware/auth.js';
import Member from '../models/Member.js';
import LoginRecord from '../models/LoginRecord.js';

const router = express.Router();
router.use(authenticate);

router.get('/summary', async (req, res) => {
  try {
    const totalMembers = await Member.countDocuments();
    const onlineMembers = await Member.countDocuments({ online_status: 'Online' });
    const totalLoginRecords = await LoginRecord.countDocuments();
    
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
      recentLogins: recentLogins.map(record => ({
        id: record.id || (record._id ? String(record._id) : '-'), // _id is Int32 (Number), convert to string
        member_id: record.member_id,
        member_account: record.member_account,
        ip_address: record.ip_address,
        login_time: record.login_time ? new Date(record.login_time).getTime() : Date.now(),
        nation: record.nation,
        area: record.area,
        city: record.city
      }))
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;

