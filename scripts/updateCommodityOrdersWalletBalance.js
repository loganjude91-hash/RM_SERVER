/**
 * Script to update wallet_balance field in commodityorders table
 * 
 * Logic:
 * 1. For State='Settled' records: Set wallet_balance to current member's wallet_balance (from members table)
 * 2. For State='Pending' records: Calculate cumulative wallet_balance sorted by ordernumber (last 4 digits low to high)
 *    - For each pending order in sorted order:
 *      wallet_balance = previous_wallet_balance + award (commission)
 */

import mongoose from 'mongoose';
import CommodityOrder from '../models/CommodityOrder.js';
import Member from '../models/Member.js';
import { MONGODB_URI } from '../config/database.js';

async function updateWalletBalances() {
  try {
    console.log('🔗 Connecting to MongoDB...');
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    // Get all unique user_ids from commodityorders
    const allOrders = await CommodityOrder.find({}).lean();
    const userIds = [...new Set(allOrders.map(order => order.user_id))];

    console.log(`\n📊 Found ${userIds.length} unique users with orders`);
    console.log(`📊 Total orders to process: ${allOrders.length}`);

    let settledUpdated = 0;
    let pendingUpdated = 0;

    // Process each user
    for (const userId of userIds) {
      console.log(`\n👤 Processing user: ${userId}`);

      // Find member by user_id (member_id field in members table)
      let member = await Member.findOne({ member_id: userId });
      
      if (!member) {
        // Try finding by account_number matching orders
        const userOrder = allOrders.find(o => o.user_id === userId);
        if (userOrder?.member_account) {
          member = await Member.findOne({ account_number: userOrder.member_account });
        }
      }

      if (!member) {
        console.log(`  ⚠️ Member not found for user_id: ${userId}, skipping...`);
        continue;
      }

      const memberWalletBalance = member.wallet_balance || 0;
      console.log(`  💰 Member wallet balance: ${memberWalletBalance}`);

      // Get all orders for this user
      const userOrders = allOrders.filter(o => o.user_id === userId);

      // 1. Update all Settled orders with current member wallet balance
      const settledOrders = userOrders.filter(o => o.state === 'Settled');
      for (const order of settledOrders) {
        await CommodityOrder.updateOne(
          { _id: order._id },
          { $set: { wallet_balance: memberWalletBalance } }
        );
        settledUpdated++;
      }
      console.log(`  ✅ Updated ${settledOrders.length} Settled orders with wallet balance: ${memberWalletBalance}`);

      // 2. Update Pending orders with cumulative wallet balance
      const pendingOrders = userOrders.filter(o => o.state === 'Pending');
      
      if (pendingOrders.length > 0) {
        // Sort pending orders by ordernumber (last 4 digits low to high)
        pendingOrders.sort((a, b) => {
          if (!a.ordernumber || !b.ordernumber) {
            // If no ordernumber, sort by created_at
            const aDate = a.created_at ? new Date(a.created_at).getTime() : 0;
            const bDate = b.created_at ? new Date(b.created_at).getTime() : 0;
            return aDate - bDate;
          }
          // Extract date (first 8 digits) and last 4 digits
          const aDate = a.ordernumber.substring(0, 8);
          const bDate = b.ordernumber.substring(0, 8);
          const aSeq = parseInt(a.ordernumber.substring(a.ordernumber.length - 4)) || 0;
          const bSeq = parseInt(b.ordernumber.substring(b.ordernumber.length - 4)) || 0;
          
          if (aDate !== bDate) {
            return aDate.localeCompare(bDate); // Date oldest first
          }
          return aSeq - bSeq; // Last 4 digits low to high
        });

        // Calculate cumulative wallet balance for each pending order
        let currentWalletBalance = memberWalletBalance;
        
        for (const order of pendingOrders) {
          const award = order.award || 0;
          
          // For pending orders, wallet balance shows what balance will be after adding commission
          currentWalletBalance = currentWalletBalance + award;
          
          await CommodityOrder.updateOne(
            { _id: order._id },
            { $set: { wallet_balance: currentWalletBalance } }
          );
          
          console.log(`    📦 Order ${order.ordernumber}: award=${award}, wallet_balance=${currentWalletBalance}`);
          pendingUpdated++;
        }
        console.log(`  ✅ Updated ${pendingOrders.length} Pending orders with cumulative wallet balance`);
      }
    }

    console.log(`\n✅ Update complete!`);
    console.log(`   - Settled orders updated: ${settledUpdated}`);
    console.log(`   - Pending orders updated: ${pendingUpdated}`);
    console.log(`   - Total orders updated: ${settledUpdated + pendingUpdated}`);

  } catch (error) {
    console.error('❌ Error updating wallet balances:', error);
    console.error('Error stack:', error.stack);
  } finally {
    await mongoose.disconnect();
    console.log('\n🔌 Disconnected from MongoDB');
  }
}

// Run the script
updateWalletBalances();










