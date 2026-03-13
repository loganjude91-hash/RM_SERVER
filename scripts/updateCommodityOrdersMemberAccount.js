import mongoose from 'mongoose';
import CommodityOrder from '../models/CommodityOrder.js';
import User from '../models/User.js';
import Member from '../models/Member.js';
import { MONGODB_URI } from '../config/database.js';

/**
 * Update member_account (phone number) for all CommodityOrder records
 * Gets phone number from User.mobile_number based on user_id -> Member -> User relationship
 */
async function updateMemberAccounts() {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    // Get all orders
    const orders = await CommodityOrder.find({}).lean();
    console.log(`📦 Found ${orders.length} orders to process`);

    if (orders.length === 0) {
      console.log('ℹ️  No orders found to update');
      await mongoose.disconnect();
      return;
    }

    let updatedCount = 0;
    let skippedCount = 0;
    let errorCount = 0;
    let notFoundCount = 0;

    // Get unique user_ids to batch lookup
    const uniqueUserIds = [...new Set(orders.map(o => o.user_id))];
    console.log(`👥 Found ${uniqueUserIds.length} unique user_ids`);

    // Build a map of user_id -> phone number
    const userIdToPhoneMap = {};

    for (const userId of uniqueUserIds) {
      try {
        // Find member by member_id (which is stored as user_id in commodityorders)
        const member = await Member.findOne({ 
          $or: [
            { member_id: String(userId) },
            { _id: Number(userId) }
          ]
        }).lean();

        if (member && member.account_number) {
          // account_number in Member is the phone number
          userIdToPhoneMap[String(userId)] = member.account_number;
          console.log(`  ✅ Mapped user_id ${userId} → phone ${member.account_number}`);
        } else {
          // Try to find User directly by id if member not found
          // This handles cases where user_id might be User.id
          const user = await User.findOne({
            $or: [
              { id: Number(userId) },
              { _id: Number(userId) }
            ]
          }).lean();

          if (user && user.mobile_number) {
            userIdToPhoneMap[String(userId)] = user.mobile_number;
            console.log(`  ✅ Mapped user_id ${userId} → phone ${user.mobile_number} (from User)`);
          } else {
            console.log(`  ⚠️  Could not find Member or User for user_id: ${userId}`);
            userIdToPhoneMap[String(userId)] = null;
          }
        }
      } catch (error) {
        console.error(`  ❌ Error looking up user_id ${userId}:`, error.message);
        userIdToPhoneMap[String(userId)] = null;
      }
    }

    // Update each order
    for (const order of orders) {
      try {
        const userId = String(order.user_id);
        const correctPhoneNumber = userIdToPhoneMap[userId];

        if (!correctPhoneNumber) {
          console.log(`  ⏭️  Skipped order ${order.id || order._id}: No phone number found for user_id ${userId}`);
          notFoundCount++;
          continue;
        }

        // Check if member_account already matches
        if (order.member_account === correctPhoneNumber) {
          console.log(`  ⏭️  Skipped order ${order.id || order._id}: member_account already correct (${correctPhoneNumber})`);
          skippedCount++;
          continue;
        }

        // Update the order
        await CommodityOrder.updateOne(
          { _id: order._id },
          { $set: { member_account: correctPhoneNumber, updated_at: new Date() } }
        );

        console.log(`  ✅ Updated order ${order.id || order._id}: "${order.member_account || 'N/A'}" → "${correctPhoneNumber}"`);
        updatedCount++;
      } catch (error) {
        console.error(`  ❌ Error updating order ${order.id || order._id}:`, error.message);
        errorCount++;
      }
    }

    console.log(`\n📊 Update Summary:`);
    console.log(`   ✅ Updated: ${updatedCount}`);
    console.log(`   ⏭️  Skipped (already correct): ${skippedCount}`);
    console.log(`   ⚠️  Not found (no phone mapping): ${notFoundCount}`);
    console.log(`   ❌ Errors: ${errorCount}`);

    await mongoose.disconnect();
    console.log('\n✅ Disconnected from MongoDB');
  } catch (error) {
    console.error('❌ Error updating member_account:', error);
    process.exit(1);
  }
}

updateMemberAccounts();
