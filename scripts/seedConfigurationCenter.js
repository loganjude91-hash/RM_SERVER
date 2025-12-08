import mongoose from 'mongoose';
import dotenv from 'dotenv';
import ConfigurationCenter from '../models/ConfigurationCenter.js';
import Member from '../models/Member.js';

dotenv.config();

const seedConfigurationCenter = async () => {
  try {
    const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/RatingAdmin';
    console.log('🔌 Connecting to MongoDB...');
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB');
    console.log(`📊 Database: ${mongoose.connection.db.databaseName}`);

    const getDefaultMemberContext = async () => {
      const fallbackMember = await Member.findOne().sort({ created_at: 1 }).lean();
      return {
        memberId: fallbackMember?.member_id || '1001',
        memberAccount: fallbackMember?.account_number || fallbackMember?.member_account || 'MEHDI1',
      };
    };

    const { memberId, memberAccount } = await getDefaultMemberContext();
    
    const existingCount = await ConfigurationCenter.estimatedDocumentCount();
    if (existingCount > 0) {
      console.log(`ℹ️  ConfigurationCenter collection already has ${existingCount} records.`);
      await mongoose.disconnect();
      process.exit(0);
    }

    console.log('📝 Creating sample configurationCenter records...');
    const now = new Date();
    
    // Sample records matching Configuration Center page
    const sampleRecords = [
      {
        key: 'task.freezing.threshold',
        label: 'Freezing Threshold',
        value: '500',
        scope: 'Task',
        description: 'Amount that triggers auto freeze review.',
        updated_at: new Date('2023-11-20T14:00:00'),
      },
      {
        key: 'member.invitation.reward',
        label: 'Invitation Reward',
        value: '15%',
        scope: 'Member',
        description: 'Reward percent for direct invitations.',
        updated_at: new Date('2023-11-18T05:42:00'),
      },
      {
        key: 'system.maintenance.window',
        label: 'Maintenance Window',
        value: 'Sunday 02:00-04:00',
        scope: 'Global',
        description: 'Displayed to all members on dashboard.',
        updated_at: new Date('2023-10-30T12:00:00'),
      },
    ];

    let createdCount = 0;
    for (const recordData of sampleRecords) {
      const record = new ConfigurationCenter(recordData);
      await record.save();
      createdCount++;
    }
    
    console.log(`\n✨ Successfully created ${createdCount} sample configurationCenter records in MongoDB!\n`);
    
    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('❌ Error seeding configurationCenter:', error);
    await mongoose.disconnect();
    process.exit(1);
  }
};

seedConfigurationCenter();
