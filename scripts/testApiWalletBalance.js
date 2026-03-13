/**
 * Test script to verify API returns wallet_balance
 */

import mongoose from 'mongoose';
import CommodityOrder from '../models/CommodityOrder.js';
import { MONGODB_URI } from '../config/database.js';

async function testApiResponse() {
  try {
    console.log('🔗 Connecting to MongoDB...');
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB\n');

    const userId = '0001';
    console.log(`📋 Fetching orders for User ID: ${userId}\n`);

    // Simulate API query
    const query = { user_id: userId };
    const orders = await CommodityOrder.find(query)
      .limit(5)
      .sort({ ordernumber: 1 })
      .lean();

    console.log(`Found ${orders.length} orders\n`);
    console.log('═══════════════════════════════════════');
    console.log('API RESPONSE PREVIEW (First 5 Orders)');
    console.log('═══════════════════════════════════════\n');

    orders.forEach((order, index) => {
      console.log(`${index + 1}. Order ${order.ordernumber || order.id}`);
      console.log(`   User ID: ${order.user_id}`);
      console.log(`   Member Account: ${order.member_account}`);
      console.log(`   Price: ${order.price}`);
      console.log(`   Award: ${order.award}`);
      console.log(`   Wallet Balance: ${order.wallet_balance || 0}`);
      console.log(`   State: ${order.state}`);
      console.log('');
    });

    // Check if wallet_balance is present
    const hasWalletBalance = orders.every(o => o.wallet_balance !== undefined);
    
    if (hasWalletBalance) {
      console.log('✅ SUCCESS: All orders have wallet_balance field!');
    } else {
      console.log('❌ WARNING: Some orders missing wallet_balance field!');
    }

    // Show normalized response (as it would appear in API)
    console.log('\n═══════════════════════════════════════');
    console.log('NORMALIZED API RESPONSE');
    console.log('═══════════════════════════════════════\n');

    const normalizedOrders = orders.map((order) => ({
      id: order.id || order._id,
      ordernumber: order.ordernumber || '',
      user_id: order.user_id || '',
      member_account: order.member_account || '',
      price: order.price || 0,
      award: order.award || 0,
      wallet_balance: order.wallet_balance || 0, // ← Should show value
      walletBalance: order.wallet_balance || 0,  // ← Camel case for frontend
      state: order.state || 'Settled',
    }));

    console.log(JSON.stringify(normalizedOrders[0], null, 2));

  } catch (error) {
    console.error('❌ Error:', error);
    console.error('Stack:', error.stack);
  } finally {
    await mongoose.disconnect();
    console.log('\n🔌 Disconnected from MongoDB');
  }
}

// Run the test
testApiResponse();










