/**
 * Script to update wallet_balance for user_id 0001
 * Shows detailed step-by-step calculation
 */

import mongoose from 'mongoose';
import CommodityOrder from '../models/CommodityOrder.js';
import Member from '../models/Member.js';
import { MONGODB_URI } from '../config/database.js';

async function updateWalletBalanceUser0001() {
  try {
    console.log('🔗 Connecting to MongoDB...');
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB\n');

    const userId = '0001';
    console.log(`📋 Processing User ID: ${userId}\n`);

    // 1. Find member by member_id
    let member = await Member.findOne({ member_id: userId });
    
    if (!member) {
      // Try finding by account_number from orders
      const userOrder = await CommodityOrder.findOne({ user_id: userId });
      if (userOrder) {
        member = await Member.findOne({ account_number: userOrder.member_account });
      }
    }

    if (!member) {
      console.log('❌ Member not found for user_id:', userId);
      return;
    }

    const memberWalletBalance = member.wallet_balance || 0;
    console.log(`💰 Member Wallet Balance: ${memberWalletBalance.toFixed(2)}`);
    console.log(`👤 Member Account: ${member.account_number}\n`);

    // 2. Get all orders for this user
    const allOrders = await CommodityOrder.find({ user_id: userId }).lean();
    console.log(`📦 Total Orders Found: ${allOrders.length}\n`);

    // 3. Separate Settled and Pending orders
    const settledOrders = allOrders.filter(o => o.state === 'Settled');
    const pendingOrders = allOrders.filter(o => o.state === 'Pending');

    console.log(`✅ Settled Orders: ${settledOrders.length}`);
    console.log(`⏳ Pending Orders: ${pendingOrders.length}\n`);

    // 4. Update Settled orders with member's current wallet balance
    console.log('═══════════════════════════════════════');
    console.log('UPDATING SETTLED ORDERS');
    console.log('═══════════════════════════════════════\n');

    for (const order of settledOrders) {
      await CommodityOrder.updateOne(
        { _id: order._id },
        { $set: { wallet_balance: memberWalletBalance } }
      );
      console.log(`✓ Order ${order.ordernumber || order.id}`);
      console.log(`  State: Settled`);
      console.log(`  Wallet Balance: ${memberWalletBalance.toFixed(2)}`);
      console.log('');
    }

    // 5. Sort Pending orders by ordernumber (last 4 digits low to high)
    if (pendingOrders.length > 0) {
      console.log('═══════════════════════════════════════');
      console.log('UPDATING PENDING ORDERS (CUMULATIVE)');
      console.log('═══════════════════════════════════════\n');

      pendingOrders.sort((a, b) => {
        if (!a.ordernumber || !b.ordernumber) {
          const aDate = a.created_at ? new Date(a.created_at).getTime() : 0;
          const bDate = b.created_at ? new Date(b.created_at).getTime() : 0;
          return aDate - bDate;
        }
        // Extract date and last 4 digits
        const aDate = a.ordernumber.substring(0, 8);
        const bDate = b.ordernumber.substring(0, 8);
        const aSeq = parseInt(a.ordernumber.substring(a.ordernumber.length - 4)) || 0;
        const bSeq = parseInt(b.ordernumber.substring(b.ordernumber.length - 4)) || 0;
        
        if (aDate !== bDate) {
          return aDate.localeCompare(bDate);
        }
        return aSeq - bSeq;
      });

      console.log(`Starting Balance: ${memberWalletBalance.toFixed(2)}\n`);

      // Calculate cumulative wallet balance
      let currentWalletBalance = memberWalletBalance;
      
      for (let i = 0; i < pendingOrders.length; i++) {
        const order = pendingOrders[i];
        const award = order.award || 0;
        const previousBalance = currentWalletBalance;
        
        // Add award to current balance
        currentWalletBalance = currentWalletBalance + award;
        
        // Update order
        await CommodityOrder.updateOne(
          { _id: order._id },
          { $set: { wallet_balance: currentWalletBalance } }
        );
        
        console.log(`${i + 1}. Order ${order.ordernumber || order.id}`);
        console.log(`   Previous Balance: ${previousBalance.toFixed(2)}`);
        console.log(`   Award (Commission): ${award.toFixed(2)}`);
        console.log(`   New Wallet Balance: ${currentWalletBalance.toFixed(2)}`);
        console.log(`   Calculation: ${previousBalance.toFixed(2)} + ${award.toFixed(2)} = ${currentWalletBalance.toFixed(2)}`);
        console.log('');
      }
    }

    console.log('═══════════════════════════════════════');
    console.log('✅ UPDATE COMPLETE!');
    console.log('═══════════════════════════════════════');
    console.log(`Settled Orders Updated: ${settledOrders.length}`);
    console.log(`Pending Orders Updated: ${pendingOrders.length}`);
    console.log(`Total Orders Updated: ${settledOrders.length + pendingOrders.length}`);

  } catch (error) {
    console.error('❌ Error:', error);
    console.error('Stack:', error.stack);
  } finally {
    await mongoose.disconnect();
    console.log('\n🔌 Disconnected from MongoDB');
  }
}

// Run the script
updateWalletBalanceUser0001();










