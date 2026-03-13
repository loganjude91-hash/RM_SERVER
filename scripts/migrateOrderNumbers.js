/**
 * Migration script to add ordernumber to existing CommodityOrder records
 * 
 * Order number format: YYYYMMDD + user_id (4 digits) + daily_sequence (4 digits, starting from 1001)
 * Example: 20251129 + 0001 + 1001 = 2025112900011001
 * 
 * Usage: node server/scripts/migrateOrderNumbers.js
 */

import mongoose from 'mongoose';
import CommodityOrder from '../models/CommodityOrder.js';
import { generateOrderNumber, generateOrderNumbersForExisting } from '../utils/orderNumberGenerator.js';
import { MONGODB_URI } from '../config/database.js';

const connectDB = async () => {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('MongoDB connected to:', MONGODB_URI.replace(/\/\/.*@/, '//***@'));
  } catch (error) {
    console.error('MongoDB connection error:', error);
    process.exit(1);
  }
};

const migrateOrderNumbers = async () => {
  try {
    console.log('Starting order number migration...');
    
    // Get all orders sorted by id (min to max) as requested
    const orders = await CommodityOrder.find({})
      .sort({ id: 1 }) // Sort by id ascending (min to max)
      .lean();
    
    console.log(`Found ${orders.length} orders to process`);
    
    if (orders.length === 0) {
      console.log('No orders to migrate');
      return;
    }
    
    // Generate order numbers for existing orders
    const ordersWithNumbers = generateOrderNumbersForExisting(orders);
    
    console.log('Generated order numbers for all orders');
    
    // Update orders in database
    let updated = 0;
    for (const order of ordersWithNumbers) {
      try {
        await CommodityOrder.findByIdAndUpdate(
          order._id,
          { $set: { ordernumber: order.ordernumber } },
          { new: true }
        );
        updated++;
        if (updated % 100 === 0) {
          console.log(`Updated ${updated}/${orders.length} orders...`);
        }
      } catch (error) {
        console.error(`Error updating order ${order._id}:`, error.message);
      }
    }
    
    console.log(`\nMigration completed! Updated ${updated} orders with order numbers.`);
    
    // Show sample of generated order numbers
    console.log('\nSample order numbers:');
    ordersWithNumbers.slice(0, 5).forEach(order => {
      console.log(`  Order ID: ${order.id}, Order Number: ${order.ordernumber}, User ID: ${order.user_id}, Date: ${order.complete_time || order.purchase_time}`);
    });
    
  } catch (error) {
    console.error('Migration error:', error);
    throw error;
  }
};

const main = async () => {
  await connectDB();
  await migrateOrderNumbers();
  await mongoose.connection.close();
  console.log('Database connection closed');
  process.exit(0);
};

main().catch(error => {
  console.error('Fatal error:', error);
  process.exit(1);
});












