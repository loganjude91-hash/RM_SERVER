import mongoose from 'mongoose';
import Member from '../models/Member.js';
import CommodityOrder from '../models/CommodityOrder.js';
import { MONGODB_URI } from '../config/database.js';

const run = async () => {
  try {
    console.log('Connecting to MongoDB:', MONGODB_URI.replace(/\/\/[^:]+:[^@]+@/, '//***:***@'));
    await mongoose.connect(MONGODB_URI);
    console.log('✅ MongoDB connected');

    const members = await Member.find({}).sort({ _id: 1 }).limit(5).lean();
    console.log('\n=== Sample Members (first 5) ===');
    console.log(JSON.stringify(members, null, 2));

    const orders = await CommodityOrder.find({}).sort({ id: 1 }).limit(10).lean();
    console.log('\n=== Sample CommodityOrders (first 10) ===');
    console.log(JSON.stringify(orders, null, 2));

    await mongoose.connection.close();
    console.log('\nMongoDB connection closed');
  } catch (err) {
    console.error('Error in showMemberAndOrders:', err);
    try {
      await mongoose.connection.close();
    } catch {}
    process.exit(1);
  }
};

run();












