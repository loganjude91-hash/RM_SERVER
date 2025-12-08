import mongoose from 'mongoose';
import LoginRecord from '../models/LoginRecord.js';
import Counter from '../models/Counter.js';
import dotenv from 'dotenv';
import { formatSequenceValue } from '../utils/autoId.js';

dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/RatingAdmin';

const migrateIds = async () => {
  try {
    await mongoose.connect(MONGODB_URI, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });
    console.log('✅ Connected to MongoDB for migration');

    const records = await LoginRecord.find()
      .sort({ login_time: 1, created_at: 1, _id: 1 })
      .select('_id id login_time member_account');

    if (!records.length) {
      console.log('ℹ️  No login records found');
      await mongoose.disconnect();
      return;
    }

    console.log(`📋 Preparing to assign IDs for ${records.length} login records...`);
    let seq = 0;

    for (const record of records) {
      seq += 1;
      const formattedId = formatSequenceValue(seq);
      if (record.id !== formattedId) {
        await LoginRecord.updateOne({ _id: record._id }, { $set: { id: formattedId } });
      }
    }

    await Counter.findByIdAndUpdate(
      'loginRecordId',
      { $set: { seq } },
      { upsert: true }
    );

    console.log(`✅ Migration complete. Assigned IDs 1 through ${seq}.`);
    await mongoose.disconnect();
  } catch (error) {
    console.error('❌ Migration error:', error);
    await mongoose.disconnect();
    process.exit(1);
  }
};

migrateIds();


