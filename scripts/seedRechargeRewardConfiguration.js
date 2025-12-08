import mongoose from 'mongoose';
import dotenv from 'dotenv';
import RechargeRewardConfiguration from '../models/RechargeRewardConfiguration.js';

dotenv.config();

const seedRechargeRewardConfiguration = async () => {
  try {
    const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/RatingAdmin';
    console.log('🔌 Connecting to MongoDB...');
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB');
    console.log(`📊 Database: ${mongoose.connection.db.databaseName}`);

    // Check if data already exists
    const existingCount = await RechargeRewardConfiguration.estimatedDocumentCount();
    if (existingCount > 0) {
      console.log(`ℹ️  Recharge reward configuration collection already has ${existingCount} records.`);
      console.log('   To reset, delete existing records first.');
      
      // Show sample of existing data
      const sample = await RechargeRewardConfiguration.findOne().lean();
      console.log('   Sample record:', {
        id: sample?.id,
        minimum_recharge_amount: sample?.minimum_recharge_amount,
        maximum_recharge_amount: sample?.maximum_recharge_amount,
        award_amount: sample?.award_amount,
        reward_type: sample?.reward_type,
        state: sample?.state
      });
      
      await mongoose.disconnect();
      process.exit(0);
    }

    console.log('📝 Creating sample recharge reward configuration records (matching image)...');
    
    // Create sample records matching the image data exactly
    const sampleRecords = [
      {
        minimum_recharge_amount: 1000,
        maximum_recharge_amount: 1000,
        award_amount: 38,
        reward_type: 'Daily Classification',
        state: 'Discontinued',
        add_time: new Date('2022-08-06T12:56:35'),
        last_modified: new Date('2023-01-25T18:15:53'),
      },
      {
        minimum_recharge_amount: 3000,
        maximum_recharge_amount: 3000,
        award_amount: 118,
        reward_type: 'Daily Classification',
        state: 'Discontinued',
        add_time: new Date('2022-08-06T13:15:08'),
        last_modified: new Date('2023-01-25T18:15:48'),
      },
      {
        minimum_recharge_amount: 5000,
        maximum_recharge_amount: 5000,
        award_amount: 188,
        reward_type: 'Daily Classification',
        state: 'Discontinued',
        add_time: new Date('2022-08-11T13:24:25'),
        last_modified: new Date('2023-01-25T18:15:45'),
      },
      {
        minimum_recharge_amount: 300,
        maximum_recharge_amount: 300,
        award_amount: 9,
        reward_type: 'Daily Classification',
        state: 'Discontinued',
        add_time: new Date('2022-11-06T13:15:46'),
        last_modified: new Date('2023-01-25T18:15:41'),
      },
      {
        minimum_recharge_amount: 500,
        maximum_recharge_amount: 500,
        award_amount: 18,
        reward_type: 'Daily Classification',
        state: 'Discontinued',
        add_time: new Date('2022-11-06T13:16:23'),
        last_modified: new Date('2023-01-25T18:15:38'),
      },
      {
        minimum_recharge_amount: 10000,
        maximum_recharge_amount: 20000,
        award_amount: 388,
        reward_type: 'Daily Classification',
        state: 'Discontinued',
        add_time: new Date('2022-11-06T13:18:13'),
        last_modified: new Date('2023-01-25T18:15:29'),
      },
    ];

    // Insert records one by one to ensure auto-increment works correctly
    let createdCount = 0;
    for (const recordData of sampleRecords) {
      const record = new RechargeRewardConfiguration(recordData);
      await record.save();
      createdCount++;
      console.log(`  ✅ Created record ${createdCount}/${sampleRecords.length}: ID ${record.id} - Min: ${record.minimum_recharge_amount} - Max: ${record.maximum_recharge_amount} - Award: ${record.award_amount} - ${record.state}`);
    }
    
    console.log(`\n✨ Successfully created ${createdCount} sample recharge reward configuration records in MongoDB!`);
    console.log(`\n📋 Summary:`);
    console.log(`   - Collection: rechargerewardconfigurations`);
    console.log(`   - IDs: 3001-3006 (auto-incremented)`);
    console.log(`   - Total records: ${createdCount}`);
    console.log(`   - All states: Discontinued (as per image)`);
    console.log(`\n💡 To view the data:`);
    console.log(`   1. Navigate to Event Management > Recharge Reward > Preferential Configuration`);
    console.log(`   2. Or query MongoDB directly`);
    console.log(`   3. Or run: node server/scripts/showDatabase.js\n`);
    
    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('❌ Error seeding recharge reward configurations:', error);
    await mongoose.disconnect();
    process.exit(1);
  }
};

seedRechargeRewardConfiguration();




