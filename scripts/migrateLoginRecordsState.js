import mongoose from 'mongoose';
import LoginRecord from '../models/LoginRecord.js';
import { MONGODB_URI } from '../config/database.js';

const migrateLoginRecordsState = async () => {
  try {
    console.log('🔄 Connecting to MongoDB...');
    await mongoose.connect(MONGODB_URI, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });
    console.log('✅ Connected to MongoDB');
    console.log(`📊 Database: ${mongoose.connection.db.databaseName}`);

    // Count total records
    const totalRecords = await LoginRecord.countDocuments();
    console.log(`📈 Total login records: ${totalRecords}`);

    // Update all existing records that don't have state field or have null/undefined/empty state
    const result = await LoginRecord.updateMany(
      { $or: [{ state: { $exists: false } }, { state: null }, { state: '' }, { state: { $nin: ['Online', 'Offline'] } }] },
      { $set: { state: 'Offline' } }
    );

    console.log(`✅ Migration completed:`);
    console.log(`   - Records matched: ${result.matchedCount}`);
    console.log(`   - Records updated: ${result.modifiedCount}`);
    console.log(`   - Records unchanged: ${result.matchedCount - result.modifiedCount}`);

    // Verify the migration
    const recordsWithoutState = await LoginRecord.countDocuments({
      $or: [{ state: { $exists: false } }, { state: null }, { state: '' }]
    });
    
    if (recordsWithoutState === 0) {
      console.log('✅ All records now have state field');
    } else {
      console.log(`⚠️  Warning: ${recordsWithoutState} records still missing state field`);
    }

    // Show distribution of states
    const onlineCount = await LoginRecord.countDocuments({ state: 'Online' });
    const offlineCount = await LoginRecord.countDocuments({ state: 'Offline' });
    console.log(`📊 State distribution:`);
    console.log(`   - Online: ${onlineCount}`);
    console.log(`   - Offline: ${offlineCount}`);

    await mongoose.disconnect();
    console.log('✅ Disconnected from MongoDB');
  } catch (error) {
    console.error('❌ Migration error:', error);
    console.error('Error stack:', error.stack);
    process.exit(1);
  }
};

// Run migration if called directly
migrateLoginRecordsState().catch(error => {
  console.error('Migration failed:', error);
  process.exit(1);
});

export default migrateLoginRecordsState;

