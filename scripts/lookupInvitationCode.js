import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load .env from server directory
dotenv.config({ path: join(__dirname, '..', '.env') });

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/RatingAdmin';

/**
 * Lookup invitation code and get associated member data
 * @param {string} invitationCode - The invitation code to lookup
 * @returns {Object} - Object containing invitation code data and member data
 */
export async function lookupInvitationCode(invitationCode) {
  const result = {
    success: false,
    invitationCode: invitationCode,
    invitationCodeData: null,
    memberData: null,
    agentAccount: null,
    agentName: null,
    error: null
  };

  try {
    // Connect to MongoDB if not connected
    if (mongoose.connection.readyState !== 1) {
      await mongoose.connect(MONGODB_URI);
      console.log('📊 Connected to MongoDB');
    }

    const db = mongoose.connection.db;

    // Step 1: Find invitation code in userinvitationcodes collection
    console.log(`\n🔍 Looking up invitation code: ${invitationCode}`);
    
    const invitationCodeRecord = await db.collection('userinvitationcodes').findOne({
      invitation_code: invitationCode
    });

    if (!invitationCodeRecord) {
      result.error = 'Invitation code not found';
      console.log('❌ Invitation code not found in database');
      return result;
    }

    result.invitationCodeData = invitationCodeRecord;
    console.log('\n✅ Invitation code found:');
    console.log('   _id:', invitationCodeRecord._id);
    console.log('   user_id:', invitationCodeRecord.user_id);
    console.log('   invitation_code:', invitationCodeRecord.invitation_code);
    console.log('   usage_status:', invitationCodeRecord.usage_status);
    console.log('   add_time:', invitationCodeRecord.add_time);

    // Step 2: Get user_id from invitation code
    const userId = invitationCodeRecord.user_id;
    console.log(`\n🔍 Looking up member with user_id: ${userId}`);

    // Step 3: Find member in members collection
    // Try multiple ways to match the user_id
    let memberRecord = await db.collection('members').findOne({
      $or: [
        { member_id: userId },
        { member_id: parseInt(userId) },
        { account_number: userId },
        { _id: parseInt(userId) }
      ]
    });

    if (!memberRecord) {
      console.log('⚠️ No member found matching user_id:', userId);
      console.log('\n📋 Checking all members in database...');
      
      // List all members to help debug
      const allMembers = await db.collection('members').find({}).limit(10).toArray();
      console.log(`\n📋 Found ${allMembers.length} members (showing first 10):`);
      allMembers.forEach((m, i) => {
        console.log(`   ${i + 1}. _id: ${m._id}, member_id: ${m.member_id}, account_number: ${m.account_number}, name: ${m.name || '(no name)'}`);
      });
      
      result.success = true;
      result.error = 'Member not found for this invitation code user_id';
      return result;
    }

    result.memberData = memberRecord;
    result.agentAccount = memberRecord.account_number || '';
    result.agentName = memberRecord.name || '';
    result.success = true;

    console.log('\n✅ Member found:');
    console.log('   _id:', memberRecord._id);
    console.log('   member_id:', memberRecord.member_id);
    console.log('   account_number:', memberRecord.account_number);
    console.log('   name:', memberRecord.name || '(no name)');
    console.log('   agent_account:', memberRecord.agent_account || '(none)');
    console.log('   agent_name:', memberRecord.agent_name || '(none)');

    console.log('\n📦 Data to use for registration:');
    console.log('   agent_account:', result.agentAccount);
    console.log('   agent_name:', result.agentName);

    return result;

  } catch (error) {
    result.error = error.message;
    console.error('❌ Error:', error.message);
    return result;
  }
}

// Run if executed directly
const args = process.argv.slice(2);
if (args.length > 0 || import.meta.url === `file://${process.argv[1]}`) {
  const code = args[0] || 'YAS89LOG';
  
  lookupInvitationCode(code)
    .then(result => {
      console.log('\n' + '='.repeat(50));
      console.log('📋 FINAL RESULT:');
      console.log('='.repeat(50));
      console.log(JSON.stringify(result, null, 2));
      process.exit(0);
    })
    .catch(err => {
      console.error('Fatal error:', err);
      process.exit(1);
    });
}

