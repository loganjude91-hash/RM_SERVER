import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Rolemanagement from '../models/Rolemanagement.js';
import Member from '../models/Member.js';

dotenv.config();

const seedRolemanagement = async () => {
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
    
    const existingCount = await Rolemanagement.estimatedDocumentCount();
    if (existingCount > 0) {
      console.log(`ℹ️  Rolemanagement collection already has ${existingCount} records.`);
      await mongoose.disconnect();
      process.exit(0);
    }

    console.log('📝 Creating default role records...');
    const now = new Date();
    
    // Default roles
    const defaultRoles = [
      { role_name: 'Super Admin', state: 'Enable' },
      { role_name: 'Admin', state: 'Enable' },
      { role_name: 'Auditor', state: 'Enable' },
      { role_name: 'Operator', state: 'Enable' },
    ];

    // Check existing roles
    const existingRoles = await Rolemanagement.find({});
    const existingRoleNames = existingRoles.map(r => r.role_name.toLowerCase().trim());

    let createdCount = 0;
    for (const roleData of defaultRoles) {
      const roleNameLower = roleData.role_name.toLowerCase().trim();
      
      if (existingRoleNames.includes(roleNameLower)) {
        console.log(`Role "${roleData.role_name}" already exists, skipping.`);
        continue;
      }
      
      const record = new Rolemanagement({
        role_name: roleData.role_name,
        state: roleData.state,
        add_time: now,
        last_modified: now,
      });
      await record.save();
      createdCount++;
      console.log(`✓ Created role: ${roleData.role_name} (ID: ${record.id})`);
    }
    
    console.log(`\n✨ Successfully created ${createdCount} sample rolemanagement records in MongoDB!\n`);
    
    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('❌ Error seeding rolemanagement:', error);
    await mongoose.disconnect();
    process.exit(1);
  }
};

seedRolemanagement();
