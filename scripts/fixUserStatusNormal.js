/**
 * Script: Fix User Status - Update "Normal" to "Active"
 * 
 * Usage: node server/scripts/fixUserStatusNormal.js
 * 
 * This script will:
 * 1. Find all User records with status = "Normal"
 * 2. Update them to status = "Active"
 * 3. Report the number of records updated
 */

import mongoose from 'mongoose';
import User from '../models/User.js';
import { MONGODB_URI } from '../config/database.js';

async function main() {
  try {
    console.log('🚀 Starting User status migration...\n');
    console.log('📋 Task: Update all User records with status="Normal" to status="Active"\n');

    // Connect to MongoDB
    console.log('📡 Connecting to MongoDB...');
    await mongoose.connect(MONGODB_URI);
    console.log('✓ Connected to MongoDB\n');

    // Find all users with status = "Normal"
    console.log('🔍 Searching for users with status = "Normal"...');
    const usersWithNormalStatus = await User.find({ status: 'Normal' });
    const count = usersWithNormalStatus.length;
    
    console.log(`✓ Found ${count} user(s) with status = "Normal"\n`);

    if (count === 0) {
      console.log('✅ No users with status="Normal" found. Database is already clean!');
      return;
    }

    // Display users that will be updated
    console.log('📝 Users to be updated:');
    usersWithNormalStatus.forEach((user, index) => {
      console.log(`   ${index + 1}. ID: ${user._id}, Mobile: ${user.mobile_number}, Name: ${user.name || 'N/A'}, Current Status: ${user.status}`);
    });
    console.log('');

    // Update all users with status = "Normal" to "Active"
    console.log('🔄 Updating user statuses...');
    const updateResult = await User.updateMany(
      { status: 'Normal' },
      { $set: { status: 'Active' } }
    );

    console.log(`✓ Updated ${updateResult.modifiedCount} user(s)\n`);

    // Verify the update
    console.log('🔍 Verifying update...');
    const remainingNormalUsers = await User.find({ status: 'Normal' });
    const updatedUsers = await User.find({ 
      _id: { $in: usersWithNormalStatus.map(u => u._id) },
      status: 'Active'
    });

    if (remainingNormalUsers.length === 0 && updatedUsers.length === count) {
      console.log('✅ Verification successful!');
      console.log(`   - ${updatedUsers.length} user(s) now have status="Active"`);
      console.log(`   - ${remainingNormalUsers.length} user(s) still have status="Normal"`);
    } else {
      console.log('⚠️  Verification warning:');
      console.log(`   - ${updatedUsers.length} user(s) now have status="Active"`);
      console.log(`   - ${remainingNormalUsers.length} user(s) still have status="Normal"`);
    }

    console.log('\n✅ Migration completed successfully!');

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

















