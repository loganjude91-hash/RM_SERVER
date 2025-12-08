import mongoose from 'mongoose';
import dotenv from 'dotenv';
import User from '../models/User.js';
import Member from '../models/Member.js';
import LoginRecord from '../models/LoginRecord.js';
import MembershipLevel from '../models/MembershipLevel.js';
import MemberBankCard from '../models/MemberBankCard.js';
import MemberMessage from '../models/MemberMessage.js';
import UserInquiry from '../models/UserInquiry.js';
import UserInvitationCode from '../models/UserInvitationCode.js';
import CheckInRecord from '../models/CheckInRecord.js';
import RechargeReward from '../models/RechargeReward.js';
import LotteryManagement from '../models/LotteryManagement.js';
import CardDrawRecord from '../models/CardDrawRecord.js';
import CouponRecord from '../models/CouponRecord.js';
import ResetMissionReward from '../models/ResetMissionReward.js';
import EventPoster from '../models/EventPoster.js';
import Administrator from '../models/Administrator.js';
import Role from '../models/Role.js';
import OperationRecord from '../models/OperationRecord.js';
import FinancialDetail from '../models/FinancialDetail.js';

dotenv.config();

const showDatabase = async () => {
  try {
    // Match the default database used by the app and seed script
    const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/RatingAdmin';
    
    console.log('🔌 Connecting to MongoDB...');
    console.log(`📍 URI: ${MONGODB_URI.replace(/\/\/.*:.*@/, '//***:***@')}`);
    
    await mongoose.connect(MONGODB_URI, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });

    const db = mongoose.connection.db;
    const dbName = db.databaseName;
    
    console.log('\n✅ Connected to MongoDB!');
    console.log(`📊 Database: ${dbName}\n`);
    console.log('='.repeat(60));

    // Get all collections
    const collections = await db.listCollections().toArray();
    
    console.log(`\n📁 Collections (${collections.length}):\n`);
    
    for (const collection of collections) {
      const collectionName = collection.name;
      const count = await db.collection(collectionName).countDocuments();
      const firstDoc = await db.collection(collectionName).findOne({});
      
      console.log(`📋 ${collectionName}`);
      console.log(`   Count: ${count} documents`);
      
      if (firstDoc && Object.keys(firstDoc).length > 0) {
        console.log(`   Sample document fields: ${Object.keys(firstDoc).slice(0, 5).join(', ')}${Object.keys(firstDoc).length > 5 ? '...' : ''}`);
      }
      console.log('');
    }

    // Show detailed counts for each model
    console.log('='.repeat(60));
    console.log('\n📈 Detailed Collection Statistics:\n');
    
    const models = [
      { name: 'users', model: User },
      { name: 'members', model: Member },
      { name: 'login_records', model: LoginRecord },
      { name: 'membership_levels', model: MembershipLevel },
      { name: 'member_bank_cards', model: MemberBankCard },
      { name: 'member_messages', model: MemberMessage },
      { name: 'user_inquiries', model: UserInquiry },
      { name: 'user_invitation_codes', model: UserInvitationCode },
      { name: 'check_in_records', model: CheckInRecord },
      { name: 'recharge_rewards', model: RechargeReward },
      { name: 'lotterymanagements', model: LotteryManagement },
      { name: 'card_draw_records', model: CardDrawRecord },
      { name: 'coupon_records', model: CouponRecord },
      { name: 'reset_mission_rewards', model: ResetMissionReward },
      { name: 'event_posters', model: EventPoster },
      { name: 'administrators', model: Administrator },
      { name: 'roles', model: Role },
      { name: 'operation_records', model: OperationRecord },
      { name: 'financial_details', model: FinancialDetail },
    ];

    for (const { name, model } of models) {
      try {
        const count = await model.countDocuments();
        if (count > 0) {
          const sample = await model.findOne().lean();
          console.log(`✅ ${name.padEnd(25)} : ${count.toString().padStart(5)} documents`);
          if (sample && sample._id) {
            console.log(`   └─ Sample ID: ${sample._id}`);
          }
        } else {
          console.log(`⚪ ${name.padEnd(25)} : ${count.toString().padStart(5)} documents (empty)`);
        }
      } catch (error) {
        console.log(`❌ ${name.padEnd(25)} : Error - ${error.message}`);
      }
    }

    // Show sample data for users
    console.log('\n' + '='.repeat(60));
    console.log('\n👤 Sample Users:\n');
    const users = await User.find().select('-password').limit(5);
    if (users.length > 0) {
      users.forEach((user, index) => {
        console.log(`${index + 1}. ${user.mobile_number} (${user.status})`);
        console.log(`   ID: ${user._id}`);
        console.log(`   Created: ${user.created_at}`);
      });
    } else {
      console.log('No users found. Run "npm run seed" to create initial users.');
    }

    // Show sample members if any
    console.log('\n' + '='.repeat(60));
    console.log('\n👥 Sample Members:\n');
    const members = await Member.find().limit(5);
    if (members.length > 0) {
      members.forEach((member, index) => {
        console.log(`${index + 1}. ${member.account_number || 'N/A'}`);
        console.log(`   ID: ${member._id}`);
        console.log(`   Status: ${member.state || 'N/A'}`);
        console.log(`   Created: ${member.created_at}`);
      });
    } else {
      console.log('No members found.');
    }

    console.log('\n' + '='.repeat(60));
    console.log('\n✨ Database inspection complete!\n');
    
    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error.message);
    console.error('\nTroubleshooting:');
    console.error('1. Check MongoDB connection string in .env file');
    console.error('2. Verify MongoDB Atlas IP whitelist includes your IP');
    console.error('3. Ensure database credentials are correct');
    process.exit(1);
  }
};

showDatabase();

