import mongoose from 'mongoose';
import dotenv from 'dotenv';
import BankManagement from '../models/BankManagement.js';
import Member from '../models/Member.js';

dotenv.config();

const seedBankManagement = async () => {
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
    
    const existingCount = await BankManagement.estimatedDocumentCount();
    if (existingCount > 0) {
      console.log(`ℹ️  BankManagement collection already has ${existingCount} records.`);
      await mongoose.disconnect();
      process.exit(0);
    }

    console.log('📝 Creating sample bankManagement records...');
    const now = new Date();
    
    // Sample records matching Bank Management page table structure
    // Account numbers stored in full in database, masked in display
    const sampleRecords = [
      {
        bank_name: 'Bank of Asia',
        account_name: 'HAITIAN PLATFORM',
        account_number: '12345678908321',
        branch: 'Central',
        ifsc_code: 'BOFA0001234',
        status: 'Enable',
        updated_at: new Date('2023-11-22T04:22:00Z'),
        created_at: new Date('2023-11-22T04:22:00Z'),
      },
      {
        bank_name: 'Union Bank',
        account_name: 'HAITIAN PLATFORM',
        account_number: '98765432104410',
        branch: 'North City',
        ifsc_code: 'UBIN0005678',
        status: 'Disable',
        updated_at: new Date('2023-10-05T08:00:00Z'),
        created_at: new Date('2023-10-05T08:00:00Z'),
      },
      {
        bank_name: 'National Commercial Bank',
        account_name: 'HAITIAN PLATFORM',
        account_number: '45678901239987',
        branch: 'Downtown',
        ifsc_code: 'NCBA0009123',
        status: 'Enable',
        updated_at: now,
        created_at: now,
      },
      {
        bank_name: 'International Trust Bank',
        account_name: 'HAITIAN PLATFORM',
        account_number: '78901234563456',
        branch: 'East Side',
        ifsc_code: 'ITBA0004567',
        status: 'Enable',
        updated_at: now,
        created_at: now,
      },
      {
        bank_name: 'Metropolitan Bank',
        account_name: 'HAITIAN PLATFORM',
        account_number: '23456789017890',
        branch: 'West End',
        ifsc_code: 'METB0008901',
        status: 'Disable',
        updated_at: now,
        created_at: now,
      },
    ];

    let createdCount = 0;
    for (const recordData of sampleRecords) {
      const record = new BankManagement(recordData);
      await record.save();
      createdCount++;
    }
    
    console.log(`\n✨ Successfully created ${createdCount} sample bankManagement records in MongoDB!\n`);
    
    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('❌ Error seeding bankManagement:', error);
    await mongoose.disconnect();
    process.exit(1);
  }
};

seedBankManagement();
