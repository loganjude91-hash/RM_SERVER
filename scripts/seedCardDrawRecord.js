import mongoose from 'mongoose';
import dotenv from 'dotenv';
import CardDrawRecord from '../models/CardDrawRecord.js';
import Member from '../models/Member.js';

dotenv.config();

const seedCardDrawRecord = async () => {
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
    
    const existingCount = await CardDrawRecord.estimatedDocumentCount();
    if (existingCount > 0) {
      console.log(`ℹ️  CardDrawRecord collection already has ${existingCount} records.`);
      console.log('🗑️  Clearing existing records to start from ID 3001...');
      await CardDrawRecord.deleteMany({});
      // Also reset the counter
      await mongoose.connection.db.collection('counters').deleteMany({
        $or: [
          { _id: 'cardDrawRecord__id' },
          { _id: 'cardDrawRecordId' }
        ]
      });
    }

    console.log('📝 Creating sample card draw records...');
    const now = new Date();
    
    // Sample records with variety of reward types and lottery statuses
    const sampleRecords = [
      {
        user_id: memberId,
        member_account: memberAccount,
        reward_type: 'Cash Prize',
        reward_prize: 100.50,
        draw_before_order: 5,
        lottery_status: 'Claimed',
        add_time: new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000),
        last_modified: new Date(now.getTime() - 1 * 24 * 60 * 60 * 1000),
      },
      {
        user_id: memberId,
        member_account: memberAccount,
        reward_type: 'Bonus Points',
        reward_prize: 500,
        draw_before_order: 3,
        lottery_status: 'Pending',
        add_time: new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000),
        last_modified: new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000),
      },
      {
        user_id: memberId,
        member_account: memberAccount,
        reward_type: 'Gift Card',
        reward_prize: 250.00,
        draw_before_order: 10,
        lottery_status: 'Claimed',
        add_time: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000),
        last_modified: new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000),
      },
      {
        user_id: memberId,
        member_account: memberAccount,
        reward_type: 'Jackpot',
        reward_prize: 1000.00,
        draw_before_order: 1,
        lottery_status: 'Pending',
        add_time: new Date(now.getTime() - 10 * 24 * 60 * 60 * 1000),
        last_modified: new Date(now.getTime() - 10 * 24 * 60 * 60 * 1000),
      },
      {
        user_id: memberId,
        member_account: memberAccount,
        reward_type: 'Discount Coupon',
        reward_prize: 50.00,
        draw_before_order: 15,
        lottery_status: 'Expired',
        add_time: new Date(now.getTime() - 15 * 24 * 60 * 60 * 1000),
        last_modified: new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000),
      },
      {
        user_id: memberId,
        member_account: memberAccount,
        reward_type: 'Free Spin',
        reward_prize: 3,
        draw_before_order: 7,
        lottery_status: 'Claimed',
        add_time: new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000),
        last_modified: new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000),
      },
      {
        user_id: memberId,
        member_account: memberAccount,
        reward_type: 'VIP Points',
        reward_prize: 1000,
        draw_before_order: 20,
        lottery_status: 'Pending',
        add_time: new Date(now.getTime() - 1 * 24 * 60 * 60 * 1000),
        last_modified: new Date(now.getTime() - 1 * 24 * 60 * 60 * 1000),
      },
      {
        user_id: memberId,
        member_account: memberAccount,
        reward_type: 'Cash Prize',
        reward_prize: 200.00,
        draw_before_order: 12,
        lottery_status: 'Cancelled',
        add_time: new Date(now.getTime() - 8 * 24 * 60 * 60 * 1000),
        last_modified: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000),
      },
      {
        user_id: memberId,
        member_account: memberAccount,
        reward_type: 'Bonus Points',
        reward_prize: 750,
        draw_before_order: 6,
        lottery_status: 'Claimed',
        add_time: new Date(now.getTime() - 4 * 24 * 60 * 60 * 1000),
        last_modified: new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000),
      },
      {
        user_id: memberId,
        member_account: memberAccount,
        reward_type: 'Gift Card',
        reward_prize: 150.00,
        draw_before_order: 8,
        lottery_status: 'Pending',
        add_time: new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000),
        last_modified: new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000),
      },
    ];

    let createdCount = 0;
    for (const recordData of sampleRecords) {
      const record = new CardDrawRecord(recordData);
      await record.save();
      console.log(`✓ Created record with ID: ${record.id} (starting from 3001)`);
      createdCount++;
    }
    
    console.log(`\n✨ Successfully created ${createdCount} sample card draw records in MongoDB!`);
    console.log(`📌 IDs start from 3001 as configured\n`);
    
    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('❌ Error seeding card draw records:', error);
    await mongoose.disconnect();
    process.exit(1);
  }
};

seedCardDrawRecord();




