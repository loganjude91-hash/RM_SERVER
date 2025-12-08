import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Administrator from '../models/Administrator.js';
import MembershipLevel from '../models/MembershipLevel.js';
import Member from '../models/Member.js';
import { applyPassword } from '../utils/password.js';

dotenv.config();

const seedDatabase = async () => {
  try {
    const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/RatingAdmin';
    console.log('🔌 Connecting to MongoDB...');
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB');
    console.log(`📊 Database: ${mongoose.connection.db.databaseName}`);

    const defaults = [
      {
        username: 'admin',
        uRole: 'Super Administrator',
        status: 'Enable',
        password: 'any',
      },
      {
        username: 'editor',
        uRole: 'Content Editor',
        status: 'Enable',
        password: 'any',
      },
    ];

    for (const adminData of defaults) {
      const existing = await Administrator.findOne({ username: adminData.username });

      if (existing) {
        const passwordMatches = existing.comparePassword
          ? existing.comparePassword(adminData.password)
          : false;

        if (!passwordMatches) {
          applyPassword(existing, adminData.password);
          existing.last_modified = new Date();
          await existing.save();
          console.log(`🔁 Reset password for "${adminData.username}"`);
        } else {
          console.log(`ℹ️  Administrator "${adminData.username}" already exists with expected password`);
        }

        // Ensure baseline role/status values stay aligned
        let shouldPersist = false;
        if (existing.uRole !== adminData.uRole) {
          existing.uRole = adminData.uRole;
          shouldPersist = true;
        }
        if (existing.status !== adminData.status) {
          existing.status = adminData.status;
          shouldPersist = true;
        }
        if (shouldPersist) {
          existing.last_modified = new Date();
          await existing.save();
          console.log(`🔄 Updated role/status for "${adminData.username}"`);
        }
        continue;
      }

      const admin = new Administrator({
        username: adminData.username,
        uRole: adminData.uRole,
        status: adminData.status,
        add_time: new Date(),
        last_modified: new Date(),
      });
      applyPassword(admin, adminData.password);
      await admin.save();
      console.log(`✅ Created administrator "${adminData.username}"`);
    }

    const levelDefaults = [
      {
        name: 'lv0',
        icon: '',
        recharge_amount: 0,
        commission_rate: 0.5,
        subordinate_income_commission: 0,
        order_limit: 30,
      },
    ];

    for (const levelData of levelDefaults) {
      const existingLevel = await MembershipLevel.findOne({ name: levelData.name });
      if (existingLevel) {
        console.log(`ℹ️  Membership level "${levelData.name}" already exists`);
        continue;
      }

      await MembershipLevel.create(levelData);
      console.log(`✅ Created membership level "${levelData.name}"`);
    }

    const baseAdmin = await Administrator.findOne({ username: 'admin' });
    const baseLevel = await MembershipLevel.findOne({ name: 'lv0' });

    if (baseAdmin && baseLevel) {
      const memberAccount = '01316383297';
      const existingMember = await Member.findOne({ account_number: memberAccount });

      if (!existingMember) {
        await Member.create({
          account_number: memberAccount,
          virtual_number: '',
          name: '',
          agent_account: 'MEHDI1',
          agent_name: 'MEHDI1',
          agent: baseAdmin._id,
          membership_level: 'lv0',
          membershipLevel: baseLevel._id,
          number_of_orders: 0,
          max_orders: 30,
          reset_task_attempts: 0,
          invitation_code: 'LJVTT8',
          registration_time: new Date('2025-10-30T19:30:17Z'),
          login_time: new Date('2025-10-01T19:33:10Z'),
          wallet_balance: 0.95,
          withdraw_frozen_balance: 760,
          explosive_order_freeze_balance: 0,
          profit: 648.95,
          total_recharge: 0,
          total_withdrawal: 0,
          online_status: 'Offline',
          is_virtual: false,
        });
        console.log(`✅ Inserted sample member ${memberAccount}`);
      } else {
        console.log(`ℹ️  Sample member ${memberAccount} already exists`);
      }
    }

    console.log('\n✨ Database seeded successfully!');
    console.log('\n📋 Default Login Credentials:');
    defaults.forEach(({ username, password }) => {
      console.log(`  👤 Username: ${username}  |  Password: ${password}`);
    });
    console.log('\n');
    
    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('❌ Error seeding database:', error);
    process.exit(1);
  }
};

seedDatabase();

