import mongoose from 'mongoose';
import CommodityOrder from '../models/CommodityOrder.js';
import { generateOrderNumber } from '../utils/orderNumberGenerator.js';
import { MONGODB_URI } from '../config/database.js';

/**
 * Update ordernumbers for all CommodityOrder records
 * Format: YYYYMMDD + user_id (4 digits) + daily_sequence (4 digits)
 * Updates date part to 20251216 while preserving user_id and sequence
 */
async function updateOrderNumbers() {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    // Target date: 20251216
    const targetDate = new Date('2025-12-16T00:00:00.000Z');
    const targetDateStr = '20251216';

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

    // Group orders by user_id to maintain sequence per user
    const ordersByUser = {};
    orders.forEach(order => {
      const userId = order.user_id || '0001';
      if (!ordersByUser[userId]) {
        ordersByUser[userId] = [];
      }
      ordersByUser[userId].push(order);
    });

    // Process each user's orders
    for (const [userId, userOrders] of Object.entries(ordersByUser)) {
      console.log(`\n👤 Processing user_id: ${userId} (${userOrders.length} orders)`);

      // Sort orders by existing ordernumber to preserve sequence
      userOrders.sort((a, b) => {
        if (!a.ordernumber || !b.ordernumber) {
          // If no ordernumber, sort by created_at
          const aDate = a.created_at ? new Date(a.created_at).getTime() : 0;
          const bDate = b.created_at ? new Date(b.created_at).getTime() : 0;
          return aDate - bDate;
        }
        // Extract date and sequence from existing ordernumber
        const aDate = a.ordernumber.substring(0, 8);
        const bDate = b.ordernumber.substring(0, 8);
        const aSeq = parseInt(a.ordernumber.substring(a.ordernumber.length - 4)) || 0;
        const bSeq = parseInt(b.ordernumber.substring(b.ordernumber.length - 4)) || 0;
        
        if (aDate !== bDate) {
          return aDate.localeCompare(bDate);
        }
        return aSeq - bSeq;
      });

      // Update each order with new date, preserving sequence
      for (let i = 0; i < userOrders.length; i++) {
        const order = userOrders[i];
        
        try {
          // Extract sequence from existing ordernumber, or use index + 1001
          let sequence = 1001 + i;
          
          if (order.ordernumber && order.ordernumber.length >= 12) {
            // Extract last 4 digits (sequence) from existing ordernumber
            const existingSeq = parseInt(order.ordernumber.substring(order.ordernumber.length - 4));
            if (!isNaN(existingSeq) && existingSeq >= 1001) {
              sequence = existingSeq;
            }
          }

          // Generate new ordernumber with target date
          const newOrderNumber = generateOrderNumber(targetDate, userId, sequence);

          // Check if ordernumber already matches (no update needed)
          if (order.ordernumber === newOrderNumber) {
            console.log(`  ⏭️  Skipped ${order.id || order._id}: ordernumber already correct (${newOrderNumber})`);
            skippedCount++;
            continue;
          }

          // Update the order
          await CommodityOrder.updateOne(
            { _id: order._id },
            { $set: { ordernumber: newOrderNumber, updated_at: new Date() } }
          );

          console.log(`  ✅ Updated order ${order.id || order._id}: ${order.ordernumber || 'N/A'} → ${newOrderNumber}`);
          updatedCount++;
        } catch (error) {
          console.error(`  ❌ Error updating order ${order.id || order._id}:`, error.message);
          errorCount++;
        }
      }
    }

    console.log(`\n📊 Update Summary:`);
    console.log(`   ✅ Updated: ${updatedCount}`);
    console.log(`   ⏭️  Skipped: ${skippedCount}`);
    console.log(`   ❌ Errors: ${errorCount}`);
    console.log(`   📅 New date format: ${targetDateStr}`);

    await mongoose.disconnect();
    console.log('\n✅ Disconnected from MongoDB');
  } catch (error) {
    console.error('❌ Error updating ordernumbers:', error);
    process.exit(1);
  }
}

updateOrderNumbers();
