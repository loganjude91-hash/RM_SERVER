import mongoose from 'mongoose';
import dotenv from 'dotenv';
import CustomerServiceManagement from '../models/CustomerServiceManagement.js';
import Member from '../models/Member.js';

dotenv.config();

const seedCustomerServiceManagement = async () => {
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
    
    const existingCount = await CustomerServiceManagement.estimatedDocumentCount();
    if (existingCount > 0) {
      console.log(`ℹ️  CustomerServiceManagement collection already has ${existingCount} records.`);
      await mongoose.disconnect();
      process.exit(0);
    }

    console.log('📝 Creating sample customerServiceManagement records...');
    const now = new Date();
    
    // Sample records matching Customer Service Management page table structure
    const sampleRecords = [
      {
        nickname: 'Support A',
        channel: 'Telegram',
        contact: '@haitian_support',
        online: true,
        updated_at: new Date('2023-11-26T07:00:00Z'),
        created_at: new Date('2023-11-26T07:00:00Z'),
      },
      {
        nickname: 'Support B',
        channel: 'WhatsApp',
        contact: '+44 7700 900000',
        online: false,
        updated_at: new Date('2023-11-25T21:45:00Z'),
        created_at: new Date('2023-11-25T21:45:00Z'),
      },
      {
        nickname: 'Email Desk',
        channel: 'Email',
        contact: 'support@example.com',
        online: true,
        updated_at: new Date('2023-11-24T09:35:00Z'),
        created_at: new Date('2023-11-24T09:35:00Z'),
      },
    ];

    let createdCount = 0;
    for (const recordData of sampleRecords) {
      const record = new CustomerServiceManagement(recordData);
      await record.save();
      createdCount++;
    }
    
    console.log(`\n✨ Successfully created ${createdCount} sample customerServiceManagement records in MongoDB!\n`);
    
    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('❌ Error seeding customerServiceManagement:', error);
    await mongoose.disconnect();
    process.exit(1);
  }
};

seedCustomerServiceManagement();
