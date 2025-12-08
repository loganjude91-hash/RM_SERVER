/**
 * Script to delete all products from the database
 * Uses the same connection method as the server
 */

import mongoose from 'mongoose';
import Product from '../models/Product.js';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

// Get __dirname equivalent in ES modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load environment variables from server directory
dotenv.config({ path: join(__dirname, '..', '.env') });

const deleteAllProducts = async () => {
  try {
    // Use the same MongoDB URI as the server
    const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/RatingAdmin';
    
    console.log('🔄 Connecting to MongoDB...');
    console.log('📊 Database:', MONGODB_URI.replace(/\/\/.*@/, '//***:***@')); // Hide credentials in log
    
    await mongoose.connect(MONGODB_URI, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
      serverSelectionTimeoutMS: 10000,
    });
    
    console.log('✅ Connected to MongoDB');
    console.log(`📊 Database: ${mongoose.connection.db.databaseName}`);

    // Delete all products
    console.log('🔄 Deleting all products...');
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
    console.log(`📊 Total deleted: ${result.deletedCount} products`);
    
    await mongoose.disconnect();
    console.log('✅ Disconnected from MongoDB');
    process.exit(0);
  } catch (error) {
    console.error('❌ Error deleting products:', error.message);
    if (error.code === 8000) {
      console.error('💡 This appears to be an authentication error.');
      console.error('💡 Please check your MONGODB_URI in the .env file');
    }
    process.exit(1);
  }
};

// Run the script
deleteAllProducts();

