/**
 * Script to establish one-to-one relationship between products.category and producttypes._id
 * This script:
 * 1. Ensures product types exist
 * 2. Maps existing product category strings to product type IDs
 * 3. Updates products with correct category IDs
 * 
 * Usage: node server/scripts/setupProductCategoryRelation.js
 */

import mongoose from 'mongoose';
import Product from '../models/Product.js';
import ProductType from '../models/ProductType.js';

const setupProductCategoryRelation = async () => {
  try {
    // Connect to MongoDB
    const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/your-database-name';
    await mongoose.connect(mongoUri);
    console.log('✅ Connected to MongoDB');

    // Ensure product types exist
    console.log('📦 Ensuring product types exist...');
    const existingCount = await ProductType.estimatedDocumentCount();
    if (existingCount === 0) {
      console.log('  Creating sample product types...');
      // Import resetProductTypesData logic here or call API endpoint
      // For now, we'll just check and notify
      console.log('  ⚠️  No product types found. Please ensure product types are created first.');
    }
    
    // Get all product types
    const productTypes = await ProductType.find({}).lean();
    console.log(`✅ Found ${productTypes.length} product types`);
    
    if (productTypes.length === 0) {
      console.log('⚠️  No product types found. Please create product types first.');
      process.exit(1);
    }

    // Create a mapping from category name (case-insensitive) to product type ID
    const categoryMap = new Map();
    productTypes.forEach(type => {
      const nameLower = type.name.toLowerCase();
      // Map common category names to product types
      if (nameLower.includes('digital')) {
        categoryMap.set('digital', type._id);
      }
      if (nameLower.includes('premium')) {
        categoryMap.set('premium', type._id);
        categoryMap.set('service', type._id);
      }
      if (nameLower.includes('maximize')) {
        categoryMap.set('maximize', type._id);
        categoryMap.set('subscription', type._id);
      }
      if (nameLower.includes('standard')) {
        categoryMap.set('standard', type._id);
        categoryMap.set('basic', type._id);
        categoryMap.set('physical', type._id);
      }
    });

    // Get default category ID (first product type)
    const defaultCategoryId = productTypes[0]._id;

    // Get all products
    const products = await Product.find({}).lean();
    console.log(`📦 Found ${products.length} products to update`);

    let updatedCount = 0;
    let skippedCount = 0;

    // Update each product's category
    for (const product of products) {
      let categoryId = null;

      // If category is already a number, use it directly
      if (typeof product.category === 'number') {
        // Verify it's a valid product type ID
        const isValid = productTypes.some(type => type._id === product.category || type.id === product.category);
        if (isValid) {
          categoryId = product.category;
        } else {
          // Invalid ID, map to default
          categoryId = defaultCategoryId;
        }
      } else if (typeof product.category === 'string') {
        // Map string category to product type ID
        const categoryLower = product.category.toLowerCase();
        categoryId = categoryMap.get(categoryLower) || defaultCategoryId;
      } else {
        // Null or undefined, use default
        categoryId = defaultCategoryId;
      }

      // Update product if category changed
      if (product.category !== categoryId) {
        await Product.findByIdAndUpdate(product._id, { 
          $set: { category: categoryId } 
        });
        updatedCount++;
        console.log(`  ✅ Updated product ${product._id} (${product.name}): category ${product.category} → ${categoryId}`);
      } else {
        skippedCount++;
      }
    }

    console.log('\n📊 Summary:');
    console.log(`  ✅ Updated: ${updatedCount} products`);
    console.log(`  ⏭️  Skipped: ${skippedCount} products (already correct)`);
    console.log('\n✅ Product category relationship setup completed!');

    process.exit(0);
  } catch (error) {
    console.error('❌ Error setting up product category relationship:', error);
    process.exit(1);
  }
};

// Run the script
setupProductCategoryRelation();

