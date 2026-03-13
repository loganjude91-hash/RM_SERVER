/**
 * Script to check if ordernumber field exists in CommodityOrder collection
 * and show sample data
 * 
 * Usage: node server/scripts/checkOrderNumberField.js
 */

import mongoose from 'mongoose';
import CommodityOrder from '../models/CommodityOrder.js';
import { MONGODB_URI } from '../config/database.js';

const connectDB = async () => {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('MongoDB connected');
  } catch (error) {
    console.error('MongoDB connection error:', error);
    process.exit(1);
  }
};

const checkOrderNumberField = async () => {
  try {
    console.log('Checking CommodityOrder collection for ordernumber field...\n');
    
    // Get total count
    const totalCount = await CommodityOrder.countDocuments({});
    console.log(`Total orders in collection: ${totalCount}`);
    
    if (totalCount === 0) {
      console.log('No orders found in collection');
      return;
    }
    
    // Check how many have ordernumber
    const withOrderNumber = await CommodityOrder.countDocuments({ 
      ordernumber: { $exists: true, $ne: null, $ne: '' } 
    });
    const withoutOrderNumber = totalCount - withOrderNumber;
    
    console.log(`\nOrders with ordernumber: ${withOrderNumber}`);
    console.log(`Orders without ordernumber: ${withoutOrderNumber}`);
    
    // Get sample orders with ordernumber
    if (withOrderNumber > 0) {
      console.log('\n--- Sample orders WITH ordernumber ---');
      const sampleWith = await CommodityOrder.find({ 
        ordernumber: { $exists: true, $ne: null, $ne: '' } 
      })
        .select('id user_id complete_time purchase_time ordernumber state price')
        .sort({ id: 1 })
        .limit(5)
        .lean();
      
      sampleWith.forEach(order => {
        const date = order.complete_time || order.purchase_time || 'N/A';
        console.log(`  ID: ${order.id}, User: ${order.user_id}, OrderNumber: ${order.ordernumber}, Date: ${date}, State: ${order.state}`);
      });
    }
    
    // Get sample orders without ordernumber
    if (withoutOrderNumber > 0) {
      console.log('\n--- Sample orders WITHOUT ordernumber ---');
      const sampleWithout = await CommodityOrder.find({ 
        $or: [
          { ordernumber: { $exists: false } },
          { ordernumber: null },
          { ordernumber: '' }
        ]
      })
        .select('id user_id complete_time purchase_time ordernumber state price')
        .sort({ id: 1 })
        .limit(5)
        .lean();
      
      sampleWithout.forEach(order => {
        const date = order.complete_time || order.purchase_time || 'N/A';
        console.log(`  ID: ${order.id}, User: ${order.user_id}, OrderNumber: ${order.ordernumber || 'MISSING'}, Date: ${date}, State: ${order.state}`);
      });
      
      console.log('\n⚠️  Some orders are missing ordernumber. Run migration script:');
      console.log('   node server/scripts/migrateOrderNumbers.js');
    }
    
    // Check schema
    console.log('\n--- Schema Check ---');
    const sampleOrder = await CommodityOrder.findOne({}).lean();
    if (sampleOrder) {
      const hasOrderNumber = 'ordernumber' in sampleOrder;
      console.log(`ordernumber field exists in documents: ${hasOrderNumber ? '✅ YES' : '❌ NO'}`);
      if (hasOrderNumber) {
        console.log(`Sample ordernumber value: ${sampleOrder.ordernumber || '(empty)'}`);
        console.log(`Ordernumber format check: ${sampleOrder.ordernumber ? (sampleOrder.ordernumber.length === 16 ? '✅ Correct length (16 digits)' : `⚠️  Length: ${sampleOrder.ordernumber.length} (expected 16)`) : 'N/A'}`);
      }
    }
    
  } catch (error) {
    console.error('Error checking ordernumber field:', error);
    throw error;
  }
};

const main = async () => {
  await connectDB();
  await checkOrderNumberField();
  await mongoose.connection.close();
  console.log('\nDatabase connection closed');
  process.exit(0);
};

main().catch(error => {
  console.error('Fatal error:', error);
  process.exit(1);
});












