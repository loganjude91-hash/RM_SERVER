import mongoose from 'mongoose';
import dotenv from 'dotenv';
import LotteryManagement from '../models/LotteryManagement.js';
import Member from '../models/Member.js';

dotenv.config();

const seedLotteryManagement = async () => {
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
    
    const existingCount = await LotteryManagement.estimatedDocumentCount();
    if (existingCount > 0) {
      console.log(`ℹ️  LotteryManagement collection already has ${existingCount} records.`);
      await mongoose.disconnect();
      process.exit(0);
    }

    console.log('📝 Creating sample lottery management records...');
    const now = new Date();
    
    // Sample records with variety of states and winning types
    const sampleRecords = [
      {
        user_id: memberId,
        member_account: memberAccount,
        recharge_amount: 500.00,
        types_of_winning: 'Cash Prize',
        winning_amount: 50.00,
        state: 'Claimed',
        get_raffle_time: new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000),
        draw_time: new Date(now.getTime() - 1 * 24 * 60 * 60 * 1000),
      },
      {
        user_id: memberId,
        member_account: memberAccount,
        recharge_amount: 1000.00,
        types_of_winning: 'Bonus Points',
        winning_amount: 100.00,
        state: 'Pending',
        get_raffle_time: new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000),
        draw_time: new Date(now.getTime() - 4 * 24 * 60 * 60 * 1000),
      },
      {
        user_id: memberId,
        member_account: memberAccount,
        recharge_amount: 750.00,
        types_of_winning: 'Gift Card',
        winning_amount: 75.00,
        state: 'Claimed',
        get_raffle_time: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000),
        draw_time: new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000),
      },
      {
        user_id: memberId,
        member_account: memberAccount,
        recharge_amount: 2000.00,
        types_of_winning: 'Jackpot',
        winning_amount: 500.00,
        state: 'Pending',
        get_raffle_time: new Date(now.getTime() - 10 * 24 * 60 * 60 * 1000),
        draw_time: new Date(now.getTime() - 9 * 24 * 60 * 60 * 1000),
      },
      {
        user_id: memberId,
        member_account: memberAccount,
        recharge_amount: 300.00,
        types_of_winning: 'Discount Coupon',
        winning_amount: 30.00,
        state: 'Claimed',
        get_raffle_time: new Date(now.getTime() - 15 * 24 * 60 * 60 * 1000),
        draw_time: new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000),
      },
    ];

    let createdCount = 0;
    for (const recordData of sampleRecords) {
      const record = new LotteryManagement(recordData);
      await record.save();
      createdCount++;
    }
    
    console.log(`\n✨ Successfully created ${createdCount} sample lottery management records in MongoDB!\n`);
    
    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('❌ Error seeding lottery management:', error);
    await mongoose.disconnect();
    process.exit(1);
  }
};

seedLotteryManagement();

