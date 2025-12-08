import mongoose from 'mongoose';
import LoginRecord from '../models/LoginRecord.js';
import dotenv from 'dotenv';

dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/RatingAdmin';

const deleteLastRecords = async (count = 7) => {
  try {
    await mongoose.connect(MONGODB_URI, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });
    console.log('✅ Connected to MongoDB');

    const records = await LoginRecord.find()
      .sort({ login_time: -1 })
      .limit(count)
      .select('_id login_time member_account');

    if (records.length === 0) {
      console.log('ℹ️  No login records found to delete');
      await mongoose.disconnect();
      return;
    }

    console.log(`\n📋 Found ${records.length} records to delete:`);
    records.forEach((r, i) => {
      console.log(`   ${i + 1}. ID: ${r._id}, Account: ${r.member_account}, Time: ${r.login_time}`);
    });

    const ids = records.map(r => r._id);
    const result = await LoginRecord.deleteMany({ _id: { $in: ids } });
    
    console.log(`\n✅ Successfully deleted ${result.deletedCount} login records`);
    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error);
    await mongoose.disconnect();
    process.exit(1);
  }
};

const count = process.argv[2] ? parseInt(process.argv[2]) : 7;
deleteLastRecords(count);

