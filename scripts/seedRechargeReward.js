import mongoose from 'mongoose';
import dotenv from 'dotenv';
import RechargeReward from '../models/RechargeReward.js';
import Member from '../models/Member.js';

dotenv.config();

const seedRechargeReward = async () => {
  try {
    const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/RatingAdmin';
    console.log('🔌 Connecting to MongoDB...');
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB');
    console.log(`📊 Database: ${mongoose.connection.db.databaseName}`);

    // Get default member context for sample data
    const getDefaultMemberContext = async () => {
      const fallbackMember = await Member.findOne().sort({ created_at: 1 }).lean();
      return {
        memberId: fallbackMember?.member_id || '1001',
        memberAccount: fallbackMember?.account_number || fallbackMember?.member_account || 'MEHDI1',
      };
    };

    const { memberId, memberAccount } = await getDefaultMemberContext();
    
    // Check if data already exists
    const existingCount = await RechargeReward.estimatedDocumentCount();
    if (existingCount > 0) {
      console.log(`ℹ️  Recharge reward collection already has ${existingCount} records.`);
      console.log('   To reset, delete existing records first.');
      
      // Show sample of existing data
      const sample = await RechargeReward.findOne().lean();
      console.log('   Sample record:', {
        id: sample?.id,
        member_account: sample?.member_account,
        recharge_amount: sample?.recharge_amount,
        award_amount: sample?.award_amount,
        reward_type: sample?.reward_type,
        state: sample?.state
      });
      
      await mongoose.disconnect();
      process.exit(0);
    }

    console.log('📝 Creating sample recharge reward records...');
    const now = new Date();
    
    // Create sample records matching typical recharge bonus scenarios
    const sampleRecords = [
      {
        user_id: memberId,
        member_account: memberAccount,
        recharge_amount: 1000,
        award_amount: 38,
        reward_type: 'Daily Classification',
        state: 'claimed',
        bonus_time: new Date(now.getTime() - 5 * 24 * 3600 * 1000), // 5 days ago
        pick_up_time: new Date(now.getTime() - 4 * 24 * 3600 * 1000), // 4 days ago
      },
      {
        user_id: memberId,
        member_account: memberAccount,
        recharge_amount: 3000,
        award_amount: 118,
        reward_type: 'Daily Classification',
        state: 'claimed',
        bonus_time: new Date(now.getTime() - 10 * 24 * 3600 * 1000), // 10 days ago
        pick_up_time: new Date(now.getTime() - 9 * 24 * 3600 * 1000),
      },
      {
        user_id: memberId,
        member_account: memberAccount,
        recharge_amount: 5000,
        award_amount: 188,
        reward_type: 'Daily Classification',
        state: 'unclaimed',
        bonus_time: new Date(now.getTime() - 2 * 24 * 3600 * 1000), // 2 days ago
      },
      {
        user_id: '1002',
        member_account: 'ALPHA2',
        recharge_amount: 300,
        award_amount: 9,
        reward_type: 'Daily Classification',
        state: 'claimed',
        bonus_time: new Date(now.getTime() - 15 * 24 * 3600 * 1000), // 15 days ago
        pick_up_time: new Date(now.getTime() - 14 * 24 * 3600 * 1000),
      },
      {
        user_id: '1002',
        member_account: 'ALPHA2',
        recharge_amount: 500,
        award_amount: 18,
        reward_type: 'Daily Classification',
        state: 'unclaimed',
        bonus_time: new Date(now.getTime() - 1 * 24 * 3600 * 1000), // 1 day ago
      },
      {
        user_id: '1003',
        member_account: 'SOFIA',
        recharge_amount: 10000,
        award_amount: 388,
        reward_type: 'Daily Classification',
        state: 'claimed',
        bonus_time: new Date(now.getTime() - 20 * 24 * 3600 * 1000), // 20 days ago
        pick_up_time: new Date(now.getTime() - 19 * 24 * 3600 * 1000),
      },
      {
        user_id: '1004',
        member_account: 'NOVA7',
        recharge_amount: 2000,
        award_amount: 68,
        reward_type: 'Weekly Bonus',
        state: 'claimed',
        bonus_time: new Date(now.getTime() - 7 * 24 * 3600 * 1000), // 7 days ago
        pick_up_time: new Date(now.getTime() - 6 * 24 * 3600 * 1000),
      },
      {
        user_id: '1005',
        member_account: 'BETA3',
        recharge_amount: 500,
        award_amount: 18,
        reward_type: 'First Deposit',
        state: 'claimed',
        bonus_time: new Date(now.getTime() - 30 * 24 * 3600 * 1000), // 30 days ago
        pick_up_time: new Date(now.getTime() - 29 * 24 * 3600 * 1000),
      },
      {
        user_id: memberId,
        member_account: memberAccount,
        recharge_amount: 1500,
        award_amount: 48,
        reward_type: 'Weekly Bonus',
        state: 'unclaimed',
        bonus_time: new Date(now.getTime() - 3 * 3600 * 1000), // 3 hours ago
      },
      {
        user_id: '1003',
        member_account: 'SOFIA',
        recharge_amount: 800,
        award_amount: 28,
        reward_type: 'Daily Classification',
        state: 'unclaimed',
        bonus_time: new Date(now.getTime() - 6 * 3600 * 1000), // 6 hours ago
      },
      {
        user_id: '1006',
        member_account: 'GAMMA5',
        recharge_amount: 5000,
        award_amount: 188,
        reward_type: 'Monthly Bonus',
        state: 'claimed',
        bonus_time: new Date(now.getTime() - 25 * 24 * 3600 * 1000), // 25 days ago
        pick_up_time: new Date(now.getTime() - 24 * 24 * 3600 * 1000),
      },
      {
        user_id: '1004',
        member_account: 'NOVA7',
        recharge_amount: 10000,
        award_amount: 388,
        reward_type: 'VIP Exclusive',
        state: 'unclaimed',
        bonus_time: new Date(now.getTime() - 12 * 3600 * 1000), // 12 hours ago
      },
    ];

    // Insert records one by one to ensure auto-increment works correctly
    let createdCount = 0;
    for (const recordData of sampleRecords) {
      const record = new RechargeReward(recordData);
      await record.save();
      createdCount++;
      console.log(`  ✅ Created record ${createdCount}/${sampleRecords.length}: ${record.member_account} - Recharge: ${record.recharge_amount} - Award: ${record.award_amount} - ${record.state}`);
    }
    
    console.log(`\n✨ Successfully created ${createdCount} sample recharge reward records in MongoDB!`);
    console.log(`\n📋 Summary:`);
    console.log(`   - Collection: rechargerewards`);
    console.log(`   - IDs auto-incremented`);
    console.log(`   - Total records: ${createdCount}`);
    console.log(`   - States: claimed (${sampleRecords.filter(r => r.state === 'claimed').length}), unclaimed (${sampleRecords.filter(r => r.state === 'unclaimed').length})`);
    console.log(`\n💡 To view the data:`);
    console.log(`   1. Navigate to Event Management > Recharge Reward page in the app`);
    console.log(`   2. Or query MongoDB directly`);
    console.log(`   3. Or run: node server/scripts/showDatabase.js\n`);
    
    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('❌ Error seeding recharge rewards:', error);
    await mongoose.disconnect();
    process.exit(1);
  }
};

seedRechargeReward();




