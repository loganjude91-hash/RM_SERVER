import mongoose from 'mongoose';
import { MONGODB_URI } from '../config/database.js';

async function checkMemberType() {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('Connected to MongoDB');
    
    const db = mongoose.connection.db;
    
    // Search with string
    console.log('\n1. Searching member_id: "2002" (string)');
    const memberStr = await db.collection('members').findOne({ member_id: '2002' });
    console.log('   Result:', memberStr ? `Found - account: ${memberStr.account_number}, name: ${memberStr.name}` : 'Not found');
    
    // Search with number
    console.log('\n2. Searching member_id: 2002 (number)');
    const memberNum = await db.collection('members').findOne({ member_id: 2002 });
    console.log('   Result:', memberNum ? `Found - account: ${memberNum.account_number}, name: ${memberNum.name}` : 'Not found');
    
    // Get the actual member and check the type
    console.log('\n3. Getting member with _id: 2002');
    const memberById = await db.collection('members').findOne({ _id: 2002 });
    if (memberById) {
      console.log('   Found member:');
      console.log('   - member_id:', memberById.member_id, '(type:', typeof memberById.member_id + ')');
      console.log('   - account_number:', memberById.account_number);
      console.log('   - name:', memberById.name);
    } else {
      console.log('   Not found');
    }
    
    process.exit(0);
  } catch (error) {
    console.error('Error:', error.message);
    process.exit(1);
  }
}

checkMemberType();

