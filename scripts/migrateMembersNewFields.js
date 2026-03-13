import mongoose from 'mongoose';
import Member from '../models/Member.js';
import { MONGODB_URI } from '../config/database.js';

const migrateMembersNewFields = async () => {
  try {
    // Retry connection logic
    let connected = false;
    const maxRetries = 5;
    const retryDelay = 3000; // 3 seconds

    for (let i = 0; i < maxRetries; i++) {
      try {
        await mongoose.connect(MONGODB_URI, {
          serverSelectionTimeoutMS: 15000,
        });
        console.log('✅ Connected to MongoDB');
        connected = true;
        break;
      } catch (err) {
        console.log(`⚠️  Connection attempt ${i + 1}/${maxRetries} failed: ${err.message}`);
        if (i < maxRetries - 1) {
          console.log(`⏳ Retrying in ${retryDelay / 1000} seconds...`);
          await new Promise(resolve => setTimeout(resolve, retryDelay));
        }
      }
    }
    
    if (!connected) {
      throw new Error('Failed to connect to MongoDB after all retries');
    }

    // Update all existing members with default values for new fields
    // Only update if the fields don't exist or are null/undefined
    const result = await Member.updateMany(
      {
        $or: [
          { trialbonusamount: { $exists: false } },
          { trialbonusamount: null },
          { usermode: { $exists: false } },
          { usermode: null },
          { creditscore: { $exists: false } },
          { creditscore: null }
        ]
      },
      {
        $set: {
          trialbonusamount: 10000,
          usermode: 'Trial',
          creditscore: 100
        }
      }
    );

    console.log(`✅ Migration completed successfully!`);
    console.log(`   - Matched documents: ${result.matchedCount}`);
    console.log(`   - Modified documents: ${result.modifiedCount}`);

    // Verify the update
    const membersWithoutFields = await Member.countDocuments({
      $or: [
        { trialbonusamount: { $exists: false } },
        { trialbonusamount: null },
        { usermode: { $exists: false } },
        { usermode: null },
        { creditscore: { $exists: false } },
        { creditscore: null }
      ]
    });

    if (membersWithoutFields === 0) {
      console.log('✅ All members have been updated with the new fields');
    } else {
      console.log(`⚠️  Warning: ${membersWithoutFields} members still missing new fields`);
    }

    await mongoose.disconnect();
    console.log('✅ Disconnected from MongoDB');
    process.exit(0);
  } catch (error) {
    console.error('❌ Migration failed:', error);
    await mongoose.disconnect();
    process.exit(1);
  }
};

// Run migration
migrateMembersNewFields();












