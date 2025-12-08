import mongoose from 'mongoose';
import dotenv from 'dotenv';
import FinancialDetail from '../models/FinancialDetail.js';
import Member from '../models/Member.js';

dotenv.config();

const seedFinancialDetails = async () => {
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
    const existingCount = await FinancialDetail.estimatedDocumentCount();
    if (existingCount > 0) {
      console.log(`ℹ️  Financial details collection already has ${existingCount} records.`);
      console.log('   To reset, delete existing records first.');
      
      // Show sample of existing data
      const sample = await FinancialDetail.findOne().lean();
      console.log('   Sample record:', {
        id: sample?.id,
        member_account: sample?.member_account,
        type: sample?.type,
        changes_in_funds: sample?.changes_in_funds
      });
      
      await mongoose.disconnect();
      process.exit(0);
    }

    console.log('📝 Creating sample financial detail records...');
    const now = new Date();
    
    // Create sample records with different types and amounts
    const sampleRecords = [
      {
        user_id: memberId,
        member_account: memberAccount,
        changes_in_funds: 5000,
        balance_after_change: 12100,
        type: 'Recharge',
        time: new Date(now.getTime() - 2 * 24 * 3600 * 1000), // 2 days ago
      },
      {
        user_id: memberId,
        member_account: memberAccount,
        changes_in_funds: 320,
        balance_after_change: 12420,
        type: 'Commission',
        time: new Date(now.getTime() - 1 * 24 * 3600 * 1000), // 1 day ago
      },
      {
        user_id: memberId,
        member_account: memberAccount,
        changes_in_funds: -1200,
        balance_after_change: 11220,
        type: 'Withdrawal',
        time: new Date(now.getTime() - 18 * 3600 * 1000), // 18 hours ago
      },
      {
        user_id: memberId,
        member_account: memberAccount,
        changes_in_funds: 1500,
        balance_after_change: 12720,
        type: 'Task Reward',
        time: new Date(now.getTime() - 12 * 3600 * 1000), // 12 hours ago
      },
      {
        user_id: memberId,
        member_account: memberAccount,
        changes_in_funds: -500,
        balance_after_change: 12220,
        type: 'Freeze',
        time: new Date(now.getTime() - 6 * 3600 * 1000), // 6 hours ago
      },
      {
        user_id: memberId,
        member_account: memberAccount,
        changes_in_funds: 500,
        balance_after_change: 12720,
        type: 'Unfreeze',
        time: new Date(now.getTime() - 3 * 3600 * 1000), // 3 hours ago
      },
      {
        user_id: memberId,
        member_account: 'ALPHA2',
        changes_in_funds: 800,
        balance_after_change: 2900,
        type: 'Recharge',
        time: new Date(now.getTime() - 1 * 24 * 3600 * 1000),
      },
      {
        user_id: '1002',
        member_account: 'ALPHA2',
        changes_in_funds: -300,
        balance_after_change: 2600,
        type: 'Withdrawal',
        time: new Date(now.getTime() - 12 * 3600 * 1000),
      },
      {
        user_id: memberId,
        member_account: 'SOFIA',
        changes_in_funds: 2500,
        balance_after_change: 10720,
        type: 'Recharge',
        time: new Date(now.getTime() - 8 * 3600 * 1000),
      },
      {
        user_id: '1003',
        member_account: 'SOFIA',
        changes_in_funds: 450,
        balance_after_change: 11170,
        type: 'Commission',
        time: new Date(now.getTime() - 4 * 3600 * 1000),
      },
      {
        user_id: memberId,
        member_account: 'NOVA7',
        changes_in_funds: 1200,
        balance_after_change: 5200,
        type: 'Recharge',
        time: new Date(now.getTime() - 30 * 3600 * 1000), // 30 hours ago
      },
      {
        user_id: '1004',
        member_account: 'NOVA7',
        changes_in_funds: -800,
        balance_after_change: 4400,
        type: 'Withdrawal',
        time: new Date(now.getTime() - 20 * 3600 * 1000),
      },
      {
        user_id: memberId,
        member_account: memberAccount,
        changes_in_funds: 800,
        balance_after_change: 13520,
        type: 'Task Reward',
        time: new Date(now.getTime() - 1 * 3600 * 1000), // 1 hour ago
      },
      {
        user_id: '1005',
        member_account: 'ALPHA2',
        changes_in_funds: 150,
        balance_after_change: 2750,
        type: 'Commission',
        time: new Date(now.getTime() - 30 * 60 * 1000), // 30 minutes ago
      },
      {
        user_id: memberId,
        member_account: 'SOFIA',
        changes_in_funds: -500,
        balance_after_change: 10670,
        type: 'Freeze',
        time: new Date(now.getTime() - 15 * 60 * 1000), // 15 minutes ago
      },
    ];

    // Insert records one by one to ensure auto-increment works correctly
    let createdCount = 0;
    for (const recordData of sampleRecords) {
      const record = new FinancialDetail(recordData);
      await record.save();
      createdCount++;
      console.log(`  ✅ Created record ${createdCount}/${sampleRecords.length}: ${record.type} - ${record.member_account} - ${record.changes_in_funds > 0 ? '+' : ''}${record.changes_in_funds}`);
    }
    
    console.log(`\n✨ Successfully created ${createdCount} sample financial detail records in MongoDB!`);
    console.log(`\n📋 Summary:`);
    console.log(`   - Collection: financialdetails`);
    console.log(`   - IDs start from: 2001 (auto-incremented)`);
    console.log(`   - Total records: ${createdCount}`);
    console.log(`\n💡 To view the data:`);
    console.log(`   1. Navigate to Financial Detail page in the app`);
    console.log(`   2. Or query MongoDB directly`);
    console.log(`   3. Or run: node server/scripts/showDatabase.js\n`);
    
    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('❌ Error seeding financial details:', error);
    await mongoose.disconnect();
    process.exit(1);
  }
};

seedFinancialDetails();

