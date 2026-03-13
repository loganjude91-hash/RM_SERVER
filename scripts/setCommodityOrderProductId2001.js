import mongoose from 'mongoose';
import CommodityOrder from '../models/CommodityOrder.js';
import { MONGODB_URI } from '../config/database.js';

const run = async () => {
  try {
    console.log('Connecting to MongoDB:', MONGODB_URI.replace(/\/\/[^:]+:[^@]+@/, '//***:***@'));
    await mongoose.connect(MONGODB_URI);
    console.log('✅ MongoDB connected');

    const result = await CommodityOrder.updateMany({}, { $set: { productid: 2001 } });
    console.log('\n✅ Updated commodityorders productid to 2001 (one-time migration)');
    console.log('Matched count :', result.matchedCount ?? result.nMatched ?? result.n);
    console.log('Modified count:', result.modifiedCount ?? result.nModified ?? result.nModified);

    const orders = await CommodityOrder.find({}).sort({ id: 1 }).lean();
    console.log('\n=== CommodityOrders after productid update ===');
    console.log(JSON.stringify(orders, null, 2));

    await mongoose.connection.close();
    console.log('\nMongoDB connection closed');
  } catch (err) {
    console.error('Error in setCommodityOrderProductId2001:', err);
    try {
      await mongoose.connection.close();
    } catch {}
    process.exit(1);
  }
};

run();












