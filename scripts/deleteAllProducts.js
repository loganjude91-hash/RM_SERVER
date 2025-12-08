/**
 * Script to delete all products from the database
 * Usage: node server/scripts/deleteAllProducts.js
 */

import mongoose from 'mongoose';
import Product from '../models/Product.js';
import dotenv from 'dotenv';

dotenv.config();

const deleteAllProducts = async () => {
  try {
    // Connect to MongoDB
    const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/RatingAdmin';
    await mongoose.connect(mongoUri, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
      serverSelectionTimeoutMS: 10000,
    });
    console.log('✅ Connected to MongoDB');

    // Delete all products
    const result = await Product.deleteMany({});
    console.log(`✅ Deleted ${result.deletedCount} products from database`);

    // Reset the counter
    const Counter = mongoose.model('Counter');
    await Counter.findByIdAndUpdate(
      'product_id',
      { seq: 2000 },
      { upsert: true, setDefaultsOnInsert: true }
    );
    console.log('✅ Reset product ID counter to 2000');

    console.log('\n✅ All products have been deleted successfully!');
    process.exit(0);
  } catch (error) {
    console.error('❌ Error deleting products:', error);
    process.exit(1);
  }
};

// Run the script
deleteAllProducts();

