/**
 * Migration Script: Convert all ID fields from String to Int32 (Number)
 * and update existing data to start auto-increment from 2001
 * 
 * Usage: node server/scripts/migrateIdsToInteger.js
 * 
 * WARNING: This script modifies your database. Make sure to backup before running!
 * 
 * This script will:
 * 1. Convert all ID fields to Int32 (Number) type
 * 2. Reassign all IDs sequentially starting from 2001
 * 3. Set counters to continue from the last assigned ID
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Member from '../models/Member.js';
import LoginRecord from '../models/LoginRecord.js';
import UserInvitationCode from '../models/UserInvitationCode.js';
import MemberBankCard from '../models/MemberBankCard.js';
import MemberMessage from '../models/MemberMessage.js';
import UserInquiry from '../models/UserInquiry.js';
import CheckInRecord from '../models/CheckInRecord.js';
import RechargeReward from '../models/RechargeReward.js';
import ResetMissionReward from '../models/ResetMissionReward.js';
import CouponRecord from '../models/CouponRecord.js';
import CardDrawRecord from '../models/CardDrawRecord.js';
import LotteryManagement from '../models/LotteryManagement.js';
import EventPoster from '../models/EventPoster.js';
import OperationRecord from '../models/OperationRecord.js';
import Administrator from '../models/Administrator.js';
import MembershipLevel from '../models/MembershipLevel.js';
import Role from '../models/Role.js';
import User from '../models/User.js';
import Counter from '../models/Counter.js';

dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/admin-platform';

// Model configurations: [Model, fieldName, counterId]
const MODELS_TO_MIGRATE = [
  [Member, 'member_id', 'member_member_id'],
  [LoginRecord, 'id', 'loginRecordId'],
  [UserInvitationCode, 'id', 'userInvitationCodeId'],
  [MemberBankCard, 'id', 'memberBankCardId'],
  [MemberMessage, 'id', 'memberMessageId'],
  [UserInquiry, 'id', 'userInquiryId'],
  [CheckInRecord, 'id', 'checkInRecordId'],
  [RechargeReward, 'id', 'rechargeRewardId'],
  [ResetMissionReward, 'id', 'resetMissionRewardId'],
  [CouponRecord, 'id', 'couponRecordId'],
  [CardDrawRecord, 'id', 'cardDrawRecordId'],
  [LotteryManagement, 'id', 'lotteryManagementId'],
  [EventPoster, 'id', 'eventPosterId'],
  [OperationRecord, 'id', 'operationRecordId'],
  [Administrator, 'id', 'administratorId'],
  [MembershipLevel, 'id', 'membershipLevelId'],
  [Role, 'id', 'roleId'],
  [User, 'id', 'userId'],
];

async function migrateModel(Model, fieldName, counterId) {
  try {
    console.log(`\n📦 Migrating ${Model.modelName} (field: ${fieldName})...`);
    
    // Get all documents
    const documents = await Model.find({}).lean();
    const totalDocs = documents.length;
    
    if (totalDocs === 0) {
      console.log(`   ✓ No documents to migrate`);
      // Set counter to 2000 so next insert starts at 2001
      await Counter.findByIdAndUpdate(
        counterId,
        { seq: 2000 },
        { upsert: true, setDefaultsOnInsert: true }
      );
      return { migrated: 0, skipped: 0, errors: 0 };
    }

    console.log(`   Found ${totalDocs} documents to migrate`);

    let migrated = 0;
    let skipped = 0;
    let errors = 0;

    // Initialize counter to 2000 so next insert starts at 2001
    await Counter.findByIdAndUpdate(
      counterId,
      { seq: 2000 },
      { upsert: true, setDefaultsOnInsert: true }
    );

    // Process documents in batches - reassign IDs starting from 2001
    const batchSize = 100;
    let currentId = 2001; // Start from 2001
    
    for (let i = 0; i < documents.length; i += batchSize) {
      const batch = documents.slice(i, i + batchSize);
      
      for (const doc of batch) {
        try {
          // Convert existing value to Int32, but reassign sequentially from 2001
          // First, ensure the field is Int32 type
          let newValue = currentId;
          
          // Update document with new sequential ID starting from 2001
          await Model.updateOne(
            { _id: doc._id },
            { $set: { [fieldName]: newValue } }
          );

          migrated++;
          currentId++; // Increment for next document
        } catch (error) {
          console.error(`   ✗ Error migrating document ${doc._id}:`, error.message);
          errors++;
        }
      }
    }

    // Update counter to the last assigned ID so next insert continues correctly
    if (migrated > 0) {
      await Counter.findByIdAndUpdate(
        counterId,
        { seq: currentId - 1 }, // Last assigned ID
        { upsert: true, setDefaultsOnInsert: true }
      );
    } else {
      // If no documents, keep counter at 2000 so next insert is 2001
      await Counter.findByIdAndUpdate(
        counterId,
        { seq: 2000 },
        { upsert: true, setDefaultsOnInsert: true }
      );
    }

    console.log(`   ✓ Migrated: ${migrated}, Skipped: ${skipped}, Errors: ${errors}`);
    return { migrated, skipped, errors };
  } catch (error) {
    console.error(`   ✗ Error migrating ${Model.modelName}:`, error.message);
    return { migrated: 0, skipped: 0, errors: 1 };
  }
}

async function main() {
  try {
    console.log('🚀 Starting ID migration to Int32...\n');
    console.log('⚠️  WARNING: This will modify your database!');
    console.log('⚠️  Make sure you have a backup before proceeding!\n');

    // Connect to MongoDB
    console.log('📡 Connecting to MongoDB...');
    await mongoose.connect(MONGODB_URI);
    console.log('✓ Connected to MongoDB\n');

    const results = {
      totalMigrated: 0,
      totalSkipped: 0,
      totalErrors: 0,
    };

    // Migrate each model
    for (const [Model, fieldName, counterId] of MODELS_TO_MIGRATE) {
      const result = await migrateModel(Model, fieldName, counterId);
      results.totalMigrated += result.migrated;
      results.totalSkipped += result.skipped;
      results.totalErrors += result.errors;
    }

    console.log('\n' + '='.repeat(50));
    console.log('📊 Migration Summary:');
    console.log(`   Total Migrated: ${results.totalMigrated}`);
    console.log(`   Total Skipped: ${results.totalSkipped}`);
    console.log(`   Total Errors: ${results.totalErrors}`);
    console.log('='.repeat(50));

    console.log('\n✅ Migration completed!');
    console.log('\n📝 Next steps:');
    console.log('   1. Verify the data in your database');
    console.log('   2. Test creating new records to ensure IDs start from 1');
    console.log('   3. Update any frontend code that expects string IDs');

  } catch (error) {
    console.error('\n❌ Migration failed:', error);
    process.exit(1);
  } finally {
    await mongoose.disconnect();
    console.log('\n📡 Disconnected from MongoDB');
  }
}

// Run migration
main().catch(console.error);

