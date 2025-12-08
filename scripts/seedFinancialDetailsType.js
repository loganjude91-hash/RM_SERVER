import mongoose from 'mongoose';
import dotenv from 'dotenv';
import FinancialDetailsType from '../models/FinancialDetailsType.js';

dotenv.config();

const seedFinancialDetailsType = async () => {
  try {
    const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/RatingAdmin';
    console.log('🔌 Connecting to MongoDB...');
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB');
    console.log(`📊 Database: ${mongoose.connection.db.databaseName}`);

    const existingCount = await FinancialDetailsType.estimatedDocumentCount();
    if (existingCount > 0) {
      console.log(`ℹ️  FinancialDetailsType collection already has ${existingCount} records.`);
      console.log('   To reset, delete existing records first.');
      await mongoose.disconnect();
      process.exit(0);
    }

    console.log('📝 Creating FinancialDetailsType records...');
    
    // All types from the image
    const typeRecords = [
      { name: 'All', display_name: 'All', category: 'Other', sort_order: 0 },
      { name: 'Bonus gift', display_name: 'Bonus gift', category: 'Reward', sort_order: 1 },
      { name: 'Deduct', display_name: 'Deduct', category: 'Deduct', sort_order: 2 },
      { name: 'Deposit success', display_name: 'Deposit success', category: 'Deposit', sort_order: 3 },
      { name: 'Deposit cancel', display_name: 'Deposit cancel', category: 'Deposit', sort_order: 4 },
      { name: 'Backend deposit', display_name: 'Backend deposit', category: 'Deposit', sort_order: 5 },
      { name: 'First deposit day award', display_name: 'First deposit day award', category: 'Reward', sort_order: 6 },
      { name: 'First deposit day accrue award', display_name: 'First deposit day accrue award', category: 'Reward', sort_order: 7 },
      { name: 'New registration bonus', display_name: 'New registration bonus', category: 'Reward', sort_order: 8 },
      { name: 'Withdrawal declined', display_name: 'Withdrawal declined', category: 'Withdrawal', sort_order: 9 },
      { name: 'Withdraw deduct', display_name: 'Withdraw deduct', category: 'Withdrawal', sort_order: 10 },
      { name: 'Withdraw success', display_name: 'Withdraw success', category: 'Withdrawal', sort_order: 11 },
      { name: 'Complete the experience fund task with withdrawal and gift', display_name: 'Complete the experience fund task with withdrawal and gift', category: 'Reward', sort_order: 12 },
      { name: 'Match order', display_name: 'Match order', category: 'Commission', sort_order: 13 },
      { name: 'Receive a commission', display_name: 'Receive a commission', category: 'Commission', sort_order: 14 },
      { name: 'Match order returns', display_name: 'Match order returns', category: 'Commission', sort_order: 15 },
      { name: 'additional reward', display_name: 'Additional reward', category: 'Reward', sort_order: 16 },
      { name: 'Subordinate income commission', display_name: 'Subordinate income commission', category: 'Commission', sort_order: 17 },
      { name: 'Sign reward', display_name: 'Sign reward', category: 'Reward', sort_order: 18 },
      { name: 'Sign extra award', display_name: 'Sign extra award', category: 'Reward', sort_order: 19 },
      { name: 'Reset task rewards', display_name: 'Reset task rewards', category: 'Reward', sort_order: 20 },
      { name: 'Roulette rewards', display_name: 'Roulette rewards', category: 'Reward', sort_order: 21 },
      { name: 'Mystery gift box reward', display_name: 'Mystery gift box reward', category: 'Reward', sort_order: 22 },
      { name: 'Merchant discount', display_name: 'Merchant discount', category: 'Deduct', sort_order: 23 },
      { name: 'Upgrade gift', display_name: 'Upgrade gift', category: 'Reward', sort_order: 24 },
    ];

    let createdCount = 0;
    for (const typeData of typeRecords) {
      const type = new FinancialDetailsType(typeData);
      await type.save();
      createdCount++;
      console.log(`  ✅ Created type ${createdCount}/${typeRecords.length}: ${typeData.display_name}`);
    }
    
    console.log(`\n✨ Successfully created ${createdCount} FinancialDetailsType records in MongoDB!\\n`);
    
    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('❌ Error seeding FinancialDetailsType:', error);
    await mongoose.disconnect();
    process.exit(1);
  }
};

seedFinancialDetailsType();

