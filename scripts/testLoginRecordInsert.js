import mongoose from 'mongoose';
import LoginRecord from '../models/LoginRecord.js';
import { MONGODB_URI } from '../config/database.js';

async function testLoginRecordInsert() {
  try {
    console.log('🔌 Connecting to MongoDB...');
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    // Test 1: Check if LoginRecord model works
    console.log('\n📝 Test 1: Creating test record...');
    const testData = {
      member_id: "987654321",
      member_account: "User",
      ip_address: "127.0.0.1",
      state: 'Online',
      login_time: new Date(),
    };

    try {
      const testRecord = await LoginRecord.create(testData);
      console.log('✅ Test record created:', {
        _id: testRecord._id,
        id: testRecord.id,
        member_id: testRecord.member_id,
        member_account: testRecord.member_account,
        state: testRecord.state
      });

      // Verify it exists
      await new Promise(resolve => setTimeout(resolve, 100));
      const verify = await LoginRecord.findById(testRecord._id);
      if (verify) {
        console.log('✅ Test record verified in database');
      } else {
        console.error('❌ Test record not found after creation');
      }

      // Clean up
      await LoginRecord.deleteOne({ _id: testRecord._id });
      console.log('✅ Test record cleaned up');
    } catch (createError) {
      console.error('❌ Test record creation failed:', createError.message);
      console.error('   Error name:', createError.name);
      console.error('   Error code:', createError.code);
      if (createError.errors) {
        console.error('   Validation errors:', JSON.stringify(createError.errors, null, 2));
      }
    }

    // Test 2: Check existing records
    console.log('\n📊 Test 2: Checking existing UP login records...');
    const existingRecords = await LoginRecord.find({
      member_account: "User",
      member_id: "987654321"
    }).sort({ login_time: -1 }).limit(5);
    
    console.log(`Found ${existingRecords.length} records for phone 987654321:`);
    existingRecords.forEach((record, index) => {
      console.log(`  ${index + 1}. ID: ${record._id}, State: ${record.state}, Time: ${record.login_time}`);
    });

    // Test 3: Check all recent records
    console.log('\n📊 Test 3: Checking all recent login records (last 10)...');
    const allRecent = await LoginRecord.find().sort({ login_time: -1 }).limit(10);
    console.log(`Found ${allRecent.length} recent records:`);
    allRecent.forEach((record, index) => {
      console.log(`  ${index + 1}. Member: ${record.member_account} (${record.member_id}), State: ${record.state}, Time: ${record.login_time}`);
    });

    // Test 4: Count online users
    console.log('\n📊 Test 4: Counting online users...');
    const onlineCount = await LoginRecord.countDocuments({ state: 'Online' });
    const onlineUP = await LoginRecord.countDocuments({ state: 'Online', member_account: 'User' });
    const onlineCP = await LoginRecord.countDocuments({ state: 'Online', member_account: { $ne: 'User' } });
    console.log(`Total Online: ${onlineCount}`);
    console.log(`Online UP: ${onlineUP}`);
    console.log(`Online CP: ${onlineCP}`);

    await mongoose.disconnect();
    console.log('\n✅ Tests completed');
  } catch (error) {
    console.error('❌ Test failed:', error);
    process.exit(1);
  }
}

testLoginRecordInsert();



