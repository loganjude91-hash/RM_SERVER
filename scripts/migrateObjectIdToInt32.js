/**
 * Migration Script: Convert all _id fields from ObjectId to Int32 (Number)
 * and update existing data to start auto-increment from 2001
 * 
 * Usage: node server/scripts/migrateObjectIdToInt32.js
 * 
 * WARNING: This script modifies your database. Make sure to backup before running!
 * 
 * This script will:
 * 1. Convert all _id fields from ObjectId to Int32 (Number) type
 * 2. Reassign all _id values sequentially starting from 2001
 * 3. Set counters to continue from the last assigned _id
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

// Model configurations: [Model, counterId for _id]
const MODELS_TO_MIGRATE = [
  [Member, 'member__id'],
  [LoginRecord, 'loginRecord__id'],
  [UserInvitationCode, 'userInvitationCode__id'],
  [MemberBankCard, 'memberBankCard__id'],
  [MemberMessage, 'memberMessage__id'],
  [UserInquiry, 'userInquiry__id'],
  [CheckInRecord, 'checkInRecord__id'],
  [RechargeReward, 'rechargeReward__id'],
  [ResetMissionReward, 'resetMissionReward__id'],
  [CouponRecord, 'couponRecord__id'],
  [CardDrawRecord, 'cardDrawRecord__id'],
  [LotteryManagement, 'lotteryManagement__id'],
  [EventPoster, 'eventPoster__id'],
  [OperationRecord, 'operationRecord__id'],
  [Administrator, 'administrator__id'],
  [MembershipLevel, 'membershipLevel__id'],
  [Role, 'role__id'],
  [User, 'user__id'],
];

async function migrateModel(Model, counterId) {
  try {
    console.log(`\n📦 Migrating ${Model.modelName} (_id field)...`);
    
    // Get collection name
    const collectionName = Model.collection.name;
    
    // Get all documents using native MongoDB driver to access ObjectId _id
    const db = mongoose.connection.db;
    const collection = db.collection(collectionName);
    const documents = await collection.find({}).toArray();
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

    // Process documents - reassign _id starting from 2001
    let currentId = 2001; // Start from 2001
    
    for (const doc of documents) {
      try {
        const oldId = doc._id;
        
        // Skip if _id is already a number and >= 2001
        if (typeof doc._id === 'number' && doc._id >= 2001) {
          skipped++;
          // Update counter if this ID is higher than current
          if (doc._id >= currentId) {
            currentId = doc._id + 1;
          }
          continue;
        }

        // Create new document with Int32 _id
        const newId = currentId;
        const docData = { ...doc };
        delete docData._id; // Remove old ObjectId
        
        // MongoDB doesn't allow changing _id, so we must:
        // 1. Delete old document with ObjectId _id first
        // 2. Insert new document with new Int32 _id
        // This avoids duplicate key errors on unique fields
        await collection.deleteOne({ _id: oldId });
        await collection.insertOne({
          ...docData,
          _id: newId
        });

        migrated++;
        currentId++; // Increment for next document
      } catch (error) {
        console.error(`   ✗ Error migrating document ${doc._id}:`, error.message);
        errors++;
      }
    }

    // Update counter to the last assigned ID so next insert continues correctly
    if (migrated > 0 || skipped > 0) {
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
    console.log('🚀 Starting _id migration from ObjectId to Int32...\n');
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
    for (const [Model, counterId] of MODELS_TO_MIGRATE) {
      const result = await migrateModel(Model, counterId);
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
    console.log('   1. Verify the data in your database (check _id is Int32)');
    console.log('   2. Test creating new records to ensure _id starts from 2001');
    console.log('   3. Update any code that references ObjectId _id values');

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

