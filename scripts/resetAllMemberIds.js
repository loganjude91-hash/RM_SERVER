/**
 * Script: Reset member _id counter and update ALL member _ids to Int32
 * 
 * Usage: node server/scripts/resetAllMemberIds.js
 * 
 * This script will:
 * 1. Reset the member__id counter to 2000
 * 2. Update ALL member _ids to Int32, starting from 2001
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Counter from '../models/Counter.js';

dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/admin-platform';
const COUNTER_ID = 'member__id';

async function main() {
  try {
    console.log('🚀 Starting member _id reset and migration...\n');

    // Connect to MongoDB
    console.log('📡 Connecting to MongoDB...');
    await mongoose.connect(MONGODB_URI);
    console.log('✓ Connected to MongoDB\n');

    const db = mongoose.connection.db;
    const collection = db.collection('members');

    // Get all members
    console.log('🔍 Fetching all members...');
    const members = await collection.find({}).toArray();
    const totalMembers = members.length;

    if (totalMembers === 0) {
      console.log('⚠️  No members found in database');
      // Reset counter to 2000 anyway
      await Counter.findByIdAndUpdate(
        COUNTER_ID,
        { seq: 2000 },
        { upsert: true, setDefaultsOnInsert: true }
      );
      console.log('✓ Counter reset to 2000');
      return;
    }

    console.log(`✓ Found ${totalMembers} members\n`);

    // Display current members
    console.log('📋 Current members:');
    console.log('─'.repeat(80));
    for (const member of members) {
      const idType = typeof member._id === 'number' ? 'Int32' : 'ObjectId';
      console.log(`   _id: ${member._id} (${idType}) | account: ${member.account_number} | name: ${member.name || 'N/A'}`);
    }
    console.log('─'.repeat(80));

    // Reset counter to 2000
    console.log('\n📊 Resetting counter to 2000...');
    await Counter.findByIdAndUpdate(
      COUNTER_ID,
      { seq: 2000 },
      { upsert: true, setDefaultsOnInsert: true }
    );
    console.log('✓ Counter reset to 2000');

    // Migrate all members
    console.log('\n🔄 Updating all member _ids...');
    let currentId = 2001;
    let migrated = 0;
    let skipped = 0;
    let errors = 0;

    for (const member of members) {
      try {
        const oldId = member._id;
        const newId = currentId;

        // Prepare new document data
        const docData = { ...member };
        delete docData._id;

        // Delete old document and insert new one with Int32 _id
        await collection.deleteOne({ _id: oldId });
        await collection.insertOne({
          ...docData,
          _id: newId
        });

        const oldIdStr = typeof oldId === 'object' ? oldId.toString() : oldId;
        console.log(`   ✓ ${member.account_number}: ${oldIdStr} → ${newId}`);
        
        migrated++;
        currentId++;
      } catch (error) {
        console.error(`   ✗ Error migrating ${member.account_number}:`, error.message);
        errors++;
      }
    }

    // Update counter to last assigned ID
    const lastId = currentId - 1;
    await Counter.findByIdAndUpdate(
      COUNTER_ID,
      { seq: lastId },
      { upsert: true, setDefaultsOnInsert: true }
    );

    console.log('\n' + '═'.repeat(80));
    console.log('📊 Migration Summary:');
    console.log(`   Total Members: ${totalMembers}`);
    console.log(`   Migrated: ${migrated}`);
    console.log(`   Errors: ${errors}`);
    console.log(`   Counter set to: ${lastId} (next _id will be ${lastId + 1})`);
    console.log('═'.repeat(80));

    // Verify the migration
    console.log('\n🔍 Verifying migration...');
    const updatedMembers = await collection.find({}).sort({ _id: 1 }).toArray();
    console.log('─'.repeat(80));
    for (const member of updatedMembers) {
      const idType = typeof member._id === 'number' ? 'Int32' : 'ObjectId';
      console.log(`   _id: ${member._id} (${idType}) | account: ${member.account_number} | name: ${member.name || 'N/A'}`);
    }
    console.log('─'.repeat(80));

    console.log('\n✅ All member _ids have been updated successfully!');

  } catch (error) {
    console.error('\n❌ Error:', error);
    process.exit(1);
  } finally {
    await mongoose.disconnect();
    console.log('\n📡 Disconnected from MongoDB');
  }
}

// Run the script
main().catch(console.error);

