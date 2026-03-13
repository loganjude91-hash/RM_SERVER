/**
 * Seed script to insert UP header menu items into the database
 * Run with: cd server && node scripts/seedHeaderMenus.js
 */

import mongoose from 'mongoose';
import HeaderMenu from '../models/HeaderMenu.js';
import { MONGODB_URI } from '../config/database.js';

// Menu items extracted from UP HomePage.tsx
const menuItems = [
  {
    label: 'GOLD',
    type: 'dropdown',
    sortOrder: 1,
    status: 'online',
    subMenuItems: [
      { label: 'Gold Collection', sortOrder: 1 },
      { label: '22k Gold', sortOrder: 2 },
      { label: '24k Gold', sortOrder: 3 }
    ]
  },
  {
    label: 'SILVER',
    type: 'dropdown',
    sortOrder: 2,
    status: 'online',
    subMenuItems: [
      { label: 'Silver Collection', sortOrder: 1 },
      { label: 'Silver Jewelry', sortOrder: 2 }
    ]
  },
  {
    label: 'DIAMONDS',
    type: 'dropdown',
    sortOrder: 3,
    status: 'online',
    subMenuItems: [
      { label: 'Diamond Collection', sortOrder: 1 },
      { label: 'Diamond Rings', sortOrder: 2 },
      { label: 'Diamond Necklaces', sortOrder: 3 }
    ]
  },
  {
    label: 'OCCASIONS',
    type: 'dropdown',
    sortOrder: 4,
    status: 'online',
    subMenuItems: [
      { label: 'Wedding', sortOrder: 1 },
      { label: 'Anniversary', sortOrder: 2 },
      { label: 'Birthday', sortOrder: 3 },
      { label: 'Engagement', sortOrder: 4 },
      { label: 'Baby Births', sortOrder: 5 }
    ]
  },
  {
    label: 'ARTICLES',
    type: 'link',
    sortOrder: 5,
    status: 'online',
    subMenuItems: []
  },
  {
    label: 'CONTACT',
    type: 'link',
    sortOrder: 6,
    status: 'online',
    subMenuItems: []
  }
];

async function seedHeaderMenus() {
  try {
    console.log('🔌 Connecting to MongoDB...');
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB');
    console.log(`📊 Database: ${mongoose.connection.db.databaseName}`);

    // Check existing count
    const existingCount = await HeaderMenu.estimatedDocumentCount();
    
    if (existingCount > 0) {
      console.log(`⚠️  Found ${existingCount} existing menu items. Deleting...`);
      await HeaderMenu.deleteMany({});
      
      // Reset the auto-increment counters
      const Counter = mongoose.connection.db.collection('counters');
      await Counter.deleteOne({ _id: 'headerMenu__id' });
      await Counter.deleteOne({ _id: 'headerMenuId' });
      console.log('🗑️  Deleted existing menu items and reset counters.');
    }

    // Insert menu items
    console.log('📝 Inserting menu items...');
    
    for (const item of menuItems) {
      const menuItem = new HeaderMenu(item);
      await menuItem.save();
      console.log(`  ✅ Added: ${item.label} (${item.type}) with ${item.subMenuItems.length} sub-items`);
    }

    console.log('\n🎉 Successfully seeded header menu items!');
    console.log(`📊 Total items: ${menuItems.length}`);

    // Verify the data
    const savedItems = await HeaderMenu.find().sort({ sortOrder: 1 });
    console.log('\n📋 Saved menu items:');
    savedItems.forEach((item, index) => {
      console.log(`  ${index + 1}. ID: ${item.id} | ${item.label} (${item.type}) - ${item.subMenuItems.length} sub-items`);
    });

    await mongoose.disconnect();
    console.log('\n👋 Disconnected from MongoDB');
    process.exit(0);
  } catch (error) {
    console.error('❌ Error seeding header menus:', error);
    await mongoose.disconnect();
    process.exit(1);
  }
}

// Run the seed function
seedHeaderMenus();
