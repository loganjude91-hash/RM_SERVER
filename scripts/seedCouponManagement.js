import mongoose from 'mongoose';
import dotenv from 'dotenv';
import CouponManagement from '../models/CouponManagement.js';
import Member from '../models/Member.js';

dotenv.config();

const seedCouponManagement = async () => {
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
    
    const existingCount = await CouponManagement.estimatedDocumentCount();
    if (existingCount > 0) {
      console.log(`ℹ️  CouponManagement collection already has ${existingCount} records.`);
      await mongoose.disconnect();
      process.exit(0);
    }

    console.log('📝 Creating sample couponManagement records...');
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

    let createdCount = 0;
    for (const recordData of sampleRecords) {
      const record = new CouponManagement(recordData);
      await record.save();
      createdCount++;
    }
    
    console.log(`\n✨ Successfully created ${createdCount} sample couponManagement records in MongoDB!\n`);
    
    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('❌ Error seeding couponManagement:', error);
    await mongoose.disconnect();
    process.exit(1);
  }
};

seedCouponManagement();
