import mongoose from 'mongoose';
import dotenv from 'dotenv';
import ResetMissionReward from '../models/ResetMissionReward.js';
import Member from '../models/Member.js';

dotenv.config();

const seedResetMissionReward = async () => {
  try {
    const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/RatingAdmin';
    console.log('🔌 Connecting to MongoDB...');
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB');
    console.log(`📊 Database: ${mongoose.connection.db.databaseName}`);

    const getDefaultMemberContext = async () => {
      const fallbackMember = await Member.findOne().sort({ created_at: 1 }).lean();
      return {
        memberId: fallbackMember?.member_id || '1001',
        memberAccount: fallbackMember?.account_number || fallbackMember?.member_account || 'MEHDI1',
      };
    };

    const { memberId, memberAccount } = await getDefaultMemberContext();
    
    const existingCount = await ResetMissionReward.estimatedDocumentCount();
    if (existingCount > 0) {
      console.log(`ℹ️  ResetMissionReward collection already has ${existingCount} records.`);
      await mongoose.disconnect();
      process.exit(0);
    }

    console.log('📝 Creating sample reset mission reward records...');
    const now = new Date();
    const yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate() - 1);
    const lastWeek = new Date(now);
    lastWeek.setDate(lastWeek.getDate() - 7);
    const twoWeeksAgo = new Date(now);
    twoWeeksAgo.setDate(twoWeeksAgo.getDate() - 14);
    
    // Sample records - customize as needed
    const sampleRecords = [
      {
        user_id: memberId,
        member_account: memberAccount,
        award_amount: 50.00,
        state: 'pending',
        reset_time: now,
      },
      {
        user_id: memberId,
        member_account: memberAccount,
        award_amount: 100.00,
        state: 'claimed',
        reset_time: yesterday,
      },
      {
        user_id: memberId,
        member_account: memberAccount,
        award_amount: 75.00,
        state: 'claimed',
        reset_time: lastWeek,
      },
      {
        user_id: memberId,
        member_account: memberAccount,
        award_amount: 25.00,
        state: 'pending',
        reset_time: twoWeeksAgo,
      },
      {
        user_id: memberId,
        member_account: memberAccount,
        award_amount: 150.00,
        state: 'claimed',
        reset_time: new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000),
      },
    ];

    let createdCount = 0;
    for (const recordData of sampleRecords) {
      const record = new ResetMissionReward(recordData);
      await record.save();
      createdCount++;
    }
    
    console.log(`\n✨ Successfully created ${createdCount} sample reset mission reward records in MongoDB!\n`);
    
    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('❌ Error seeding reset mission reward:', error);
    await mongoose.disconnect();
    process.exit(1);
  }
};

seedResetMissionReward();



