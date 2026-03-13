import mongoose from 'mongoose';
import CommodityOrder from '../models/CommodityOrder.js';
import User from '../models/User.js';
import Member from '../models/Member.js';
import Product from '../models/Product.js';
import MembershipLevel from '../models/MembershipLevel.js';
import { generateOrderNumber } from '../utils/orderNumberGenerator.js';
import { MONGODB_URI } from '../config/database.js';

/**
 * Insert test bookings for a user
 */
async function insertTestBookings() {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    // Get user by phone number
    const phoneNumber = process.argv[2] || '789789789';
    const user = await User.findOne({ mobile_number: phoneNumber }).lean();
    
    if (!user) {
      console.log(`❌ User not found with phone number: ${phoneNumber}`);
      await mongoose.disconnect();
      return;
    }

    console.log(`\n👤 User: ${user.name} (ID: ${user.id || user._id})`);
    console.log(`   Phone: ${user.mobile_number}`);
    console.log(`   Country Code: ${user.country_code || 'NOT SET'}`);

    // Find member
    const member = await Member.findOne({ account_number: phoneNumber }).lean();
    if (!member) {
      console.log(`❌ Member not found for phone number: ${phoneNumber}`);
      await mongoose.disconnect();
      return;
    }

    const resolvedUserId = String(member.member_id || member._id);
    console.log(`   Member ID: ${resolvedUserId}`);

    // Check existing pending orders
    const existingPending = await CommodityOrder.countDocuments({
      user_id: resolvedUserId,
      state: 'Pending'
    });
    console.log(`\n📊 Existing Pending Orders: ${existingPending}`);

    if (existingPending >= 30) {
      console.log(`✅ User already has ${existingPending} pending orders (complete). Skipping insertion.`);
      await mongoose.disconnect();
      return;
    } else if (existingPending > 0) {
      console.log(`⚠️  User has ${existingPending} pending orders. Will insert ${30 - existingPending} more to complete.`);
    }

    // Check today's orders (for info only, don't block insertion if we need to complete pending)
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const todayOrders = await CommodityOrder.countDocuments({
      user_id: resolvedUserId,
      created_at: { $gte: today, $lt: tomorrow }
    });
    console.log(`📅 Today's Orders: ${todayOrders}`);

    // Only skip if we have 30 pending orders already
    if (existingPending >= 30) {
      console.log(`✅ Already have 30 pending orders. Skipping insertion.`);
      await mongoose.disconnect();
      return;
    }

    // Get products
    const products = await Product.find({ status: 'on' }).lean();
    if (products.length === 0) {
      console.log(`❌ No products available`);
      await mongoose.disconnect();
      return;
    }
    console.log(`\n📦 Available Products: ${products.length}`);

    // Get membership level
    const membershipLevel = await MembershipLevel.findOne({ name: member.membership_level || 'lv0' }).lean();
    const commissionRate = membershipLevel?.commission_rate || 0;
    console.log(`💰 Membership Level: ${member.membership_level || 'lv0'}`);
    console.log(`   Commission Rate: ${commissionRate}%`);

    // Generate 30 orders
    const orders = [];
    const now = new Date();
    const existingTodayCount = await CommodityOrder.countDocuments({
      user_id: resolvedUserId,
      created_at: { $gte: today, $lt: tomorrow }
    });

    const ordersToGenerate = 30 - existingPending;
    console.log(`\n🔄 Generating ${ordersToGenerate} bookings...`);
    for (let i = 0; i < ordersToGenerate; i++) {
      const randomProduct = products[Math.floor(Math.random() * products.length)];
      const price = randomProduct.price || 0;
      const award = price * (commissionRate / 100);
      const dailySequence = 1001 + existingTodayCount + i;
      const orderNumber = generateOrderNumber(today, resolvedUserId, dailySequence);

      orders.push({
        user_id: resolvedUserId,
        member_account: phoneNumber,
        productid: randomProduct.id || randomProduct._id,
        price: price,
        award: award,
        extra_bonus_big_orders: 0,
        is_it_a_hit: 'no',
        state: 'Pending',
        ordernumber: orderNumber,
        order_no: orderNumber, // Set order_no to same value for database index compatibility
        purchase_time: now,
        created_at: now,
        updated_at: now
      });
    }

    // Sort orders
    orders.sort((a, b) => {
      const aDate = a.ordernumber.substring(0, 8);
      const bDate = b.ordernumber.substring(0, 8);
      const aSeq = parseInt(a.ordernumber.substring(a.ordernumber.length - 4)) || 0;
      const bSeq = parseInt(b.ordernumber.substring(b.ordernumber.length - 4)) || 0;
      
      if (aDate !== bDate) {
        return aDate.localeCompare(bDate);
      }
      return aSeq - bSeq;
    });

    // Insert orders one by one to trigger auto-increment hooks
    console.log(`\n💾 Inserting ${orders.length} bookings into database...`);
    const insertedOrders = [];
    for (const orderData of orders) {
      const order = new CommodityOrder(orderData);
      await order.save();
      insertedOrders.push(order);
      if (insertedOrders.length % 10 === 0) {
        console.log(`   Inserted ${insertedOrders.length}/${orders.length}...`);
      }
    }
    console.log(`✅ Successfully inserted ${insertedOrders.length} bookings`);

    // Verify
    const verifyCount = await CommodityOrder.countDocuments({
      user_id: resolvedUserId,
      state: 'Pending'
    });
    console.log(`\n🔍 Verification: ${verifyCount} pending bookings found in database`);

    if (verifyCount === 30) {
      console.log(`\n✅ SUCCESS: All 30 bookings inserted correctly!`);
    } else {
      console.log(`\n⚠️  WARNING: Expected 30 bookings, but found ${verifyCount}`);
    }

    // Show sample orders
    console.log(`\n📋 Sample Orders (first 5):`);
    insertedOrders.slice(0, 5).forEach((order, idx) => {
      console.log(`   ${idx + 1}. Order #${order.id || order._id}: ${order.ordernumber} - Price: ${order.price} - Award: ${order.award}`);
    });

    await mongoose.disconnect();
    console.log('\n✅ Disconnected from MongoDB');
  } catch (error) {
    console.error('❌ Error inserting test bookings:', error);
    console.error('Error stack:', error.stack);
    process.exit(1);
  }
}

insertTestBookings();










