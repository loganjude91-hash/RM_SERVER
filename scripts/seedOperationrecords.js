import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Operationrecords from '../models/Operationrecords.js';
import Member from '../models/Member.js';

dotenv.config();

const seedOperationrecords = async () => {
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
    
    const existingCount = await Operationrecords.estimatedDocumentCount();
    if (existingCount > 0) {
      console.log(`ℹ️  Operationrecords collection already has ${existingCount} records.`);
      await mongoose.disconnect();
      process.exit(0);
    }

    console.log('📝 Creating sample operationrecords records...');
    const now = new Date();
    
    // Sample records matching the table columns
    const sampleRecords = [
      {
        operation_account: 'admin',
        routing: '/api/members/list',
        behavior: 'View Member List',
        operation_ip: '192.168.1.100',
        operating_location: 'United States',
        status_code: '200',
        operating_time: new Date(now.getTime() - 86400000 * 5), // 5 days ago
      },
      {
        operation_account: 'admin',
        routing: '/api/financial/recharge',
        behavior: 'Create Recharge',
        operation_ip: '192.168.1.100',
        operating_location: 'United States',
        status_code: '201',
        operating_time: new Date(now.getTime() - 86400000 * 4), // 4 days ago
      },
      {
        operation_account: 'editor',
        routing: '/api/products/list',
        behavior: 'Update Product',
        operation_ip: '192.168.1.101',
        operating_location: 'United Kingdom',
        status_code: '200',
        operating_time: new Date(now.getTime() - 86400000 * 3), // 3 days ago
      },
      {
        operation_account: 'admin',
        routing: '/api/authority/role',
        behavior: 'Delete Role',
        operation_ip: '192.168.1.100',
        operating_location: 'United States',
        status_code: '200',
        operating_time: new Date(now.getTime() - 86400000 * 2), // 2 days ago
      },
      {
        operation_account: 'operator',
        routing: '/api/event/coupon',
        behavior: 'View Coupon List',
        operation_ip: '192.168.1.102',
        operating_location: 'Canada',
        status_code: '200',
        operating_time: new Date(now.getTime() - 86400000), // 1 day ago
      },
      {
        operation_account: 'admin',
        routing: '/api/members/list',
        behavior: 'Export Member Data',
        operation_ip: '192.168.1.100',
        operating_location: 'United States',
        status_code: '200',
        operating_time: new Date(now.getTime() - 3600000), // 1 hour ago
      },
    ];

    let createdCount = 0;
    for (const recordData of sampleRecords) {
      const record = new Operationrecords(recordData);
      await record.save();
      createdCount++;
    }
    
    console.log(`\n✨ Successfully created ${createdCount} sample operationrecords records in MongoDB!\n`);
    
    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('❌ Error seeding operationrecords:', error);
    await mongoose.disconnect();
    process.exit(1);
  }
};

seedOperationrecords();
