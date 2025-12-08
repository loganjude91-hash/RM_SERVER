import mongoose from 'mongoose';
import dotenv from 'dotenv';
import {
  Administrator,
  Member,
  LoginRecord,
  MembershipLevel,
  MemberBankCard,
  MemberMessage,
  UserInvitationCode,
  UserInquiry,
  CheckInRecord,
  CardDrawRecord,
  LotteryManagement,
  CouponRecord,
  RechargeReward,
  ResetMissionReward,
  OperationRecord,
  EventPoster,
  Role,
  User
} from '../models/index.js';

dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/admin-platform';

async function verifyDatabaseStructure() {
  try {
    console.log('🔗 Connecting to MongoDB...');
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB\n');

    const models = [
      { name: 'Administrator', model: Administrator },
      { name: 'Member', model: Member },
      { name: 'LoginRecord', model: LoginRecord },
      { name: 'MembershipLevel', model: MembershipLevel },
      { name: 'MemberBankCard', model: MemberBankCard },
      { name: 'MemberMessage', model: MemberMessage },
      { name: 'UserInvitationCode', model: UserInvitationCode },
      { name: 'UserInquiry', model: UserInquiry },
      { name: 'CheckInRecord', model: CheckInRecord },
      { name: 'CardDrawRecord', model: CardDrawRecord },
      { name: 'LotteryManagement', model: LotteryManagement },
      { name: 'CouponRecord', model: CouponRecord },
      { name: 'RechargeReward', model: RechargeReward },
      { name: 'ResetMissionReward', model: ResetMissionReward },
      { name: 'OperationRecord', model: OperationRecord },
      { name: 'EventPoster', model: EventPoster },
      { name: 'Role', model: Role },
      { name: 'User', model: User }
    ];

    const results = {
      success: [],
      errors: []
    };

    for (const { name, model } of models) {
      try {
        console.log(`📋 Checking ${name}...`);
        
        // Check if collection exists and is accessible
        const count = await model.countDocuments();
        console.log(`   ✅ ${name}: ${count} documents found`);
        
        // Check schema structure
        const schema = model.schema;
        const paths = schema.paths;
        
        // Check _id type
        const idPath = schema.paths['_id'];
        if (idPath) {
          const idType = idPath.instance;
          console.log(`   📝 _id type: ${idType}`);
        } else {
          console.log(`   📝 _id type: ObjectId (default)`);
        }
        
        // Try to find one document to verify structure
        const sample = await model.findOne().lean();
        if (sample) {
          console.log(`   ✅ Sample document retrieved successfully`);
        }
        
        results.success.push(name);
        console.log('');
      } catch (error) {
        console.error(`   ❌ Error checking ${name}:`, error.message);
        results.errors.push({ name, error: error.message });
        console.log('');
      }
    }

    console.log('\n📊 Summary:');
    console.log(`✅ Successful: ${results.success.length}/${models.length}`);
    console.log(`❌ Errors: ${results.errors.length}`);
    
    if (results.errors.length > 0) {
      console.log('\n❌ Errors details:');
      results.errors.forEach(({ name, error }) => {
        console.log(`   - ${name}: ${error}`);
      });
    }

    await mongoose.disconnect();
    console.log('\n✅ Database verification completed');
    
    return results;
  } catch (error) {
    console.error('❌ Fatal error:', error);
    await mongoose.disconnect();
    process.exit(1);
  }
}

verifyDatabaseStructure();

