import mongoose from 'mongoose';
import User from '../models/User.js';
import Member from '../models/Member.js';
import Counter from '../models/Counter.js';
import { MONGODB_URI } from '../config/database.js';

async function main() {
  try {
    console.log('🚀 Starting deletion of all users and members...\n');

    // Connect to MongoDB
    console.log('📡 Connecting to MongoDB...');
    await mongoose.connect(MONGODB_URI);
    console.log('✓ Connected to MongoDB\n');

    // Delete all users
    console.log('🗑️  Deleting all users...');
    const userResult = await User.deleteMany({});
    console.log(`✓ Deleted ${userResult.deletedCount} users\n`);

    // Delete all members
    console.log('🗑️  Deleting all members...');
    const memberResult = await Member.deleteMany({});
    console.log(`✓ Deleted ${memberResult.deletedCount} members\n`);

    // Reset counters
    console.log('📊 Resetting counters...');
    
    // Reset user counters
    await Counter.findByIdAndUpdate(
      'user__id',
      { seq: 0 },
      { upsert: true, setDefaultsOnInsert: true }
    );
    console.log('✓ Reset user__id counter to 0');

    await Counter.findByIdAndUpdate(
      'userId',
      { seq: 0 },
      { upsert: true, setDefaultsOnInsert: true }
    );
    console.log('✓ Reset userId counter to 0');

    // Reset member counters
    await Counter.findByIdAndUpdate(
      'member__id',
      { seq: 0 },
      { upsert: true, setDefaultsOnInsert: true }
    );
    console.log('✓ Reset member__id counter to 0');

    await Counter.findByIdAndUpdate(
      'member_member_id',
      { seq: 0 },
      { upsert: true, setDefaultsOnInsert: true }
    );
    console.log('✓ Reset member_member_id counter to 0');

    console.log('\n✅ All users and members deleted, counters reset successfully!');
  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  } finally {
    await mongoose.connection.close();
    console.log('\n📡 MongoDB connection closed');
  }
}

main();

















