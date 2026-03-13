import mongoose from 'mongoose';
import http from 'http';
import LoginRecord from '../models/LoginRecord.js';
import { MONGODB_URI } from '../config/database.js';

async function testUPLogin() {
  try {
    console.log('🔌 Connecting to MongoDB...');
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    // Check current records before login
    console.log('\n📊 Before Login: Checking existing records...');
    const beforeRecords = await LoginRecord.find({
      member_account: "User",
      member_id: "987654321"
    }).sort({ login_time: -1 });
    console.log(`Found ${beforeRecords.length} existing records for phone 987654321`);

    // Make login request
    console.log('\n🔐 Making UP login request...');
    const loginData = JSON.stringify({
      phoneNumber: '987654321',
      password: '123123',
      countryCode: '+91'
    });

    const options = {
      hostname: 'localhost',
      port: 3001,
      path: '/api/users/login',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(loginData)
      }
    };

    return new Promise((resolve, reject) => {
      const req = http.request(options, async (res) => {
        let responseData = '';
        
        res.on('data', (chunk) => {
          responseData += chunk;
        });
        
        res.on('end', async () => {
          console.log(`\n📥 Login Response Status: ${res.statusCode}`);
          
          if (res.statusCode === 200) {
            try {
              const response = JSON.parse(responseData);
              console.log('✅ Login successful:', response.message);
              console.log('   Token received:', response.token ? 'Yes' : 'No');
              
              // Wait a bit for record to be created
              console.log('\n⏳ Waiting 2 seconds for record creation...');
              await new Promise(resolve => setTimeout(resolve, 2000));
              
              // Check records after login
              console.log('\n📊 After Login: Checking for new records...');
              const afterRecords = await LoginRecord.find({
                member_account: "User",
                member_id: "987654321"
              }).sort({ login_time: -1 });
              
              console.log(`Found ${afterRecords.length} records for phone 987654321`);
              
              if (afterRecords.length > beforeRecords.length) {
                const newRecord = afterRecords[0];
                console.log('\n✅✅✅ SUCCESS: New login record created!');
                console.log('   Record ID:', newRecord._id);
                console.log('   Member ID:', newRecord.member_id);
                console.log('   Member Account:', newRecord.member_account);
                console.log('   State:', newRecord.state);
                console.log('   Login Time:', newRecord.login_time);
                console.log('   IP Address:', newRecord.ip_address || 'N/A');
                console.log('   Nation:', newRecord.nation || 'N/A');
                console.log('   Area:', newRecord.area || 'N/A');
                console.log('   City:', newRecord.city || 'N/A');
              } else {
                console.log('\n❌❌❌ FAILED: No new record created!');
                console.log('   Before:', beforeRecords.length);
                console.log('   After:', afterRecords.length);
                
                // Check all recent records
                const allRecent = await LoginRecord.find()
                  .sort({ login_time: -1 })
                  .limit(5);
                console.log('\n   Last 5 records in database:');
                allRecent.forEach((r, i) => {
                  console.log(`     ${i+1}. ${r.member_account} (${r.member_id}) - ${r.state} - ${r.login_time}`);
                });
              }
              
              await mongoose.disconnect();
              resolve();
            } catch (parseError) {
              console.error('❌ Error parsing response:', parseError.message);
              console.log('Raw response:', responseData);
              await mongoose.disconnect();
              reject(parseError);
            }
          } else {
            console.error('❌ Login failed with status:', res.statusCode);
            console.log('Response:', responseData);
            await mongoose.disconnect();
            reject(new Error(`Login failed: ${res.statusCode}`));
          }
        });
      });

      req.on('error', async (error) => {
        console.error('❌ Request error:', error.message);
        await mongoose.disconnect();
        reject(error);
      });

      req.write(loginData);
      req.end();
    });

  } catch (error) {
    console.error('❌ Test failed:', error);
    await mongoose.disconnect();
    process.exit(1);
  }
}

testUPLogin();



