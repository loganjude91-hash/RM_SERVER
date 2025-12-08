import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { ensureMemberIndexes } from '../utils/ensureMemberIndexes.js';

dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/RatingAdmin';

const run = async () => {
  try {
    console.log('🔌 Connecting to MongoDB to fix member indexes...');
    await mongoose.connect(MONGODB_URI, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });

    await ensureMemberIndexes();

    await mongoose.disconnect();
    console.log('\n✨ Member indexes fixed successfully.');
    process.exit(0);
  } catch (error) {
    console.error('❌ Error while fixing member indexes:', error);
    try {
      await mongoose.disconnect();
    } catch {
      // ignore
    }
    process.exit(1);
  }
};

run();





