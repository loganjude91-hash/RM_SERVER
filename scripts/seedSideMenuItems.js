/**
 * Seed script to insert UP side menu items into the database
 * Run with: cd server && node scripts/seedSideMenuItems.js
 */

import mongoose from 'mongoose';
import HeaderMenu from '../models/HeaderMenu.js';
import Counter from '../models/Counter.js';
import { MONGODB_URI } from '../config/database.js';

// Side menu items as shown in the reference image
const sideMenuItems = [
  {
    label: 'Deposit',
    type: 'link',
    url: '/deposit',
    sortOrder: 1,
    status: 'online',
    subMenuItems: []
  },
  {
    label: 'Withdraw',
    type: 'link',
    url: '/withdraw',
    sortOrder: 2,
    status: 'online',
    subMenuItems: []
  },
  {
    label: 'Order Record',
    type: 'link',
    url: '/order-record',
    sortOrder: 3,
    status: 'online',
    subMenuItems: []
  },
  {
    label: 'Account Details',
    type: 'link',
    url: '/account-details',
    sortOrder: 4,
    status: 'online',
    subMenuItems: []
  },
  {
    label: 'Bind Withdrawal Account',
    type: 'link',
    url: '/bind-withdrawal',
    sortOrder: 5,
    status: 'online',
    subMenuItems: []
  },
  {
    label: 'VIP level',
    type: 'link',
    url: '/vip-level',
    sortOrder: 6,
    status: 'online',
    subMenuItems: []
  },
  {
    label: 'Sign-in',
    type: 'link',
    url: '/sign-in',
    sortOrder: 7,
    status: 'online',
    subMenuItems: []
  },
  {
    label: 'Password Change',
    type: 'link',
    url: '/password-change',
    sortOrder: 8,
    status: 'online',
    subMenuItems: []
  },
  {
    label: 'Customer Service',
    type: 'link',
    url: '/customer-service',
    sortOrder: 9,
    status: 'online',
    subMenuItems: []
  },
  {
    label: 'About US',
    type: 'link',
    url: '/about-us',
    sortOrder: 10,
    status: 'online',
    subMenuItems: []
  },
  {
    label: 'Feedback Question',
    type: 'link',
    url: '/feedback',
    sortOrder: 11,
    status: 'online',
    subMenuItems: []
  }
];

async function seedSideMenuItems() {
  try {
    console.log('🔌 Connecting to MongoDB...');
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    // Delete all existing menu items
    console.log('\n🗑️  Deleting existing menu items...');
    await HeaderMenu.deleteMany({});
    
    // Reset counters
    await Counter.deleteOne({ _id: 'headerMenu__id' });
    await Counter.deleteOne({ _id: 'headerMenuId' });
    console.log('✅ Cleared existing data and counters');

    // Insert new side menu items
    console.log('\n📝 Inserting side menu items...');
    for (const item of sideMenuItems) {
      const menuItem = new HeaderMenu(item);
      await menuItem.save();
      console.log(`  ✅ Added: ${item.label} (sortOrder: ${item.sortOrder})`);
    }

    console.log('\n🎉 Successfully seeded side menu items!');
    console.log(`📊 Total items: ${sideMenuItems.length}`);

    // Verify
    const savedItems = await HeaderMenu.find().sort({ sortOrder: 1 });
    console.log('\n📋 Saved menu items:');
    savedItems.forEach((item, index) => {
      console.log(`  ${index + 1}. ID: ${item.id} | ${item.label} (sortOrder: ${item.sortOrder})`);
    });

  } catch (error) {
    console.error('❌ Error seeding side menu items:', error);
  } finally {
    await mongoose.disconnect();
    console.log('\n🔌 Disconnected from MongoDB');
  }
}

// Run the seed function
seedSideMenuItems();


