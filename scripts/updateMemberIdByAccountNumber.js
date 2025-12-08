/**
 * Script: Update a specific member's _id to Int32 using auto-increment
 * 
 * Usage: node server/scripts/updateMemberIdByAccountNumber.js
 * 
 * This script will:
 * 1. Find the member with account_number = 0443322110
 * 2. Generate the next Int32 _id using auto-increment
 * 3. Update the member's _id (by creating new document and deleting old one)
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Counter from '../models/Counter.js';

dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/admin-platform';
const ACCOUNT_NUMBER = '0443322110';
const COUNTER_ID = 'member__id';

async function getNextIntegerSequenceValue(counterId) {
  // Check if counter exists, if not or if it's less than 2000, initialize to 2000
  const existingCounter = await Counter.findById(counterId);
  if (!existingCounter || existingCounter.seq < 2000) {
    await Counter.findByIdAndUpdate(
      counterId,
      { seq: 2000 },
      { upsert: true, setDefaultsOnInsert: true }
    );
  }
  
  const counter = await Counter.findByIdAndUpdate(
    counterId,
    { $inc: { seq: 1 } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );
  return counter.seq;
}

async function main() {
  try {
    console.log('🚀 Starting member _id update...\n');
    console.log(`Target account_number: ${ACCOUNT_NUMBER}\n`);

    // Connect to MongoDB
    console.log('📡 Connecting to MongoDB...');
    await mongoose.connect(MONGODB_URI);
    console.log('✓ Connected to MongoDB\n');

    const db = mongoose.connection.db;
    const collection = db.collection('members');

    // Find the member with the specified account_number
    console.log(`🔍 Looking for member with account_number = ${ACCOUNT_NUMBER}...`);
    const member = await collection.findOne({ account_number: ACCOUNT_NUMBER });

    if (!member) {
      console.log(`❌ No member found with account_number = ${ACCOUNT_NUMBER}`);
      return;
    }

    console.log(`✓ Found member:`);
    console.log(`   Current _id: ${member._id} (type: ${typeof member._id})`);
    console.log(`   account_number: ${member.account_number}`);
    console.log(`   name: ${member.name || 'N/A'}`);
    console.log(`   member_id: ${member.member_id || 'N/A'}`);

    // Check if _id is already Int32
    if (typeof member._id === 'number') {
      console.log(`\n⚠️  Member's _id is already a number: ${member._id}`);
      console.log('   No migration needed.');
      return;
    }

    // Get the next Int32 sequence value
    console.log('\n📊 Generating next Int32 _id...');
    const newId = await getNextIntegerSequenceValue(COUNTER_ID);
    console.log(`✓ New _id will be: ${newId}`);

    // Store old _id for deletion
    const oldId = member._id;

    // Prepare the new document
    const docData = { ...member };
    delete docData._id;

    // Delete old document and insert new one with Int32 _id
    console.log('\n🔄 Updating member...');
    console.log(`   Deleting old document (ObjectId: ${oldId})...`);
    await collection.deleteOne({ _id: oldId });
    
    console.log(`   Inserting new document (Int32: ${newId})...`);
    await collection.insertOne({
      ...docData,
      _id: newId
    });

    console.log('\n✅ Member _id updated successfully!');
    console.log(`   Old _id: ${oldId} (ObjectId)`);
    console.log(`   New _id: ${newId} (Int32)`);

    // Verify the update
    console.log('\n🔍 Verifying update...');
    const updatedMember = await collection.findOne({ _id: newId });
    if (updatedMember) {
      console.log(`✓ Verified: Member exists with _id = ${updatedMember._id}`);
      console.log(`   account_number: ${updatedMember.account_number}`);
    } else {
      console.log('❌ Verification failed: Could not find updated member');
    }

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

