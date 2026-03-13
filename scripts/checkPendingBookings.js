import mongoose from 'mongoose';
import CommodityOrder from '../models/CommodityOrder.js';
import Member from '../models/Member.js';
import { MONGODB_URI } from '../config/database.js';

/**
 * Check pending bookings in database
 */
async function checkPendingBookings() {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    // Get today's date range
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    // Get all pending orders
    const pendingOrders = await CommodityOrder.find({
      state: 'Pending'
    }).lean();

    console.log(`\n📊 Total Pending Orders: ${pendingOrders.length}`);

    // Group by user_id
    const ordersByUser = {};
    pendingOrders.forEach(order => {
      const userId = order.user_id || 'unknown';
      if (!ordersByUser[userId]) {
        ordersByUser[userId] = [];
      }
      ordersByUser[userId].push(order);
    });

    // Show details for each user
    for (const [userId, orders] of Object.entries(ordersByUser)) {
      console.log(`\n👤 User ID: ${userId}`);
      console.log(`   Pending Orders: ${orders.length}`);
      
      // Check today's orders
      const todayOrders = orders.filter(o => {
        const orderDate = o.created_at ? new Date(o.created_at) : null;
        return orderDate && orderDate >= today && orderDate < tomorrow;
      });
      console.log(`   Today's Orders: ${todayOrders.length}`);
      
      // Show first few orders
      if (orders.length > 0) {
        console.log(`   Sample Orders:`);
        orders.slice(0, 5).forEach((order, idx) => {
          console.log(`     ${idx + 1}. Order #${order.id || order._id}: ${order.ordernumber || 'N/A'} - State: ${order.state} - Price: ${order.price} - Award: ${order.award}`);
        });
        if (orders.length > 5) {
          console.log(`     ... and ${orders.length - 5} more`);
        }
      }
    }

    // Check for user with phone 789789789
    const member = await Member.findOne({ account_number: '789789789' }).lean();
    if (member) {
      const userPendingOrders = pendingOrders.filter(o => o.user_id === String(member.member_id || member._id));
      console.log(`\n📱 User with phone 789789789:`);
      console.log(`   Member ID: ${member.member_id || member._id}`);
      console.log(`   Pending Orders: ${userPendingOrders.length}`);
      console.log(`   Today's Orders: ${userPendingOrders.filter(o => {
        const orderDate = o.created_at ? new Date(o.created_at) : null;
        return orderDate && orderDate >= today && orderDate < tomorrow;
      }).length}`);
    }

    await mongoose.disconnect();
    console.log('\n✅ Disconnected from MongoDB');
  } catch (error) {
    console.error('❌ Error checking pending bookings:', error);
    process.exit(1);
  }
}

checkPendingBookings();










