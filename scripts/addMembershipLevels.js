import mongoose from 'mongoose';
import MembershipLevel from '../models/MembershipLevel.js';
import { MONGODB_URI } from '../config/database.js';

const addMembershipLevels = async () => {
  try {
    console.log('🔌 Connecting to MongoDB...');
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB');
    console.log(`📊 Database: ${mongoose.connection.db.databaseName}`);

    // Get existing level to copy default values
    const existingLevel = await MembershipLevel.findOne().sort({ created_at: 1 });
    
    if (!existingLevel) {
      console.error('❌ No existing membership level found. Please run seedDatabase.js first.');
      await mongoose.disconnect();
      process.exit(1);
    }

    console.log(`📋 Found existing level: ${existingLevel.name}`);
    console.log(`   Using defaults from existing level for other fields`);

    // New levels to add
    const newLevels = [
      {
        name: 'lv2',
        commission_rate: 0.57,
        minimum_balance_requirement: 150000,
        order_limit: 30,
      },
      {
        name: 'lv3',
        commission_rate: 0.61,
        minimum_balance_requirement: 200000,
        order_limit: 30,
      },
      {
        name: 'lv4',
        commission_rate: 0.68,
        minimum_balance_requirement: 300000,
        order_limit: 30,
      },
      {
        name: 'lv5',
        commission_rate: 0.70,
        minimum_balance_requirement: 350000,
        order_limit: 30,
      },
      {
        name: 'lv6',
        commission_rate: 0.70,
        minimum_balance_requirement: 0,
        order_limit: 30,
      },
    ];

    for (const levelData of newLevels) {
      const existingLevelCheck = await MembershipLevel.findOne({ name: levelData.name });
      
      if (existingLevelCheck) {
        console.log(`ℹ️  Membership level "${levelData.name}" already exists, skipping...`);
        continue;
      }

      // Create new level with data from user and defaults from existing level
      const newLevel = {
        name: levelData.name,
        icon: existingLevel.icon || '',
        recharge_amount: existingLevel.recharge_amount || 0,
        commission_rate: levelData.commission_rate,
        subordinate_income_commission: existingLevel.subordinate_income_commission || 0,
        extra_bonus_big_orders: existingLevel.extra_bonus_big_orders || 0,
        minimum_balance_requirement: levelData.minimum_balance_requirement,
        order_limit: levelData.order_limit,
        withdrawal_times: existingLevel.withdrawal_times || 0,
        minimum_withdrawal_amount: existingLevel.minimum_withdrawal_amount || 0,
        maximum_withdrawal_amount: existingLevel.maximum_withdrawal_amount || 0,
        last_modified: new Date(),
        created_at: new Date(),
      };

      await MembershipLevel.create(newLevel);
      console.log(`✅ Created membership level "${levelData.name}"`);
      console.log(`   - Commission Rate: ${levelData.commission_rate}%`);
      console.log(`   - Minimum Balance: ${levelData.minimum_balance_requirement}`);
      console.log(`   - Order Limit: ${levelData.order_limit}`);
    }

    console.log('\n✨ All membership levels added successfully!');
    
    // List all levels
    const allLevels = await MembershipLevel.find().sort({ name: 1 });
    console.log('\n📋 Current Membership Levels:');
    allLevels.forEach(level => {
      console.log(`   - ${level.name}: Commission ${level.commission_rate}%, Min Balance ${level.minimum_balance_requirement}, Order Limit ${level.order_limit}`);
    });
    
    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('❌ Error adding membership levels:', error);
    await mongoose.disconnect();
    process.exit(1);
  }
};

addMembershipLevels();











