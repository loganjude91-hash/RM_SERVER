import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

dotenv.config({ path: join(__dirname, '..', '.env') });

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/RatingAdmin';

async function verifyNewMember(accountNumber) {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('Connected to MongoDB\n');
    
    const db = mongoose.connection.db;
    
    const member = await db.collection('members').findOne({ account_number: accountNumber });
    
    if (member) {
      console.log('✅ Member found:');
      console.log('   _id:', member._id);
      console.log('   member_id:', member.member_id);
      console.log('   account_number:', member.account_number);
      console.log('   name:', member.name || '(empty)');
      console.log('   agent_account:', member.agent_account || '(empty)');
      console.log('   agent_name:', member.agent_name || '(empty)');
      console.log('   invitation_code:', member.invitation_code || '(empty)');
      console.log('   membership_level:', member.membership_level);
      console.log('   registration_time:', member.registration_time);
    } else {
      console.log('❌ Member not found');
    }
    
    process.exit(0);
  } catch (error) {
    console.error('Error:', error.message);
    process.exit(1);
  }
}

const accountNumber = process.argv[2] || '0443322110';
verifyNewMember(accountNumber);

