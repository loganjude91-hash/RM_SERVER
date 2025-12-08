import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Administrator from '../models/Administrator.js';
import { applyPassword } from '../utils/password.js';

dotenv.config();

const ensureAdministrators = async () => {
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
      let admin = await Administrator.findOne({ username: adminData.username });

      if (!admin) {
        console.log(`Creating new administrator: ${adminData.username}`);
        admin = new Administrator({
          username: adminData.username,
          uRole: adminData.uRole,
          status: adminData.status,
          add_time: new Date(),
          last_modified: new Date(),
        });
      } else {
        console.log(`Found existing administrator: ${adminData.username}`);
      }

      // Always set password to ensure it's correct
      applyPassword(admin, adminData.password);
      admin.uRole = adminData.uRole;
      admin.status = adminData.status;
      admin.last_modified = new Date();
      
      await admin.save();
      console.log(`✅ Administrator "${adminData.username}" is ready with password "${adminData.password}"`);
      
      // Verify password works
      const testMatch = admin.comparePassword(adminData.password);
      console.log(`   Password test: ${testMatch ? '✅ PASS' : '❌ FAIL'}`);
      
      // Show password info
      console.log(`   - Has encrypted: ${!!admin.password_encrypted}`);
      console.log(`   - Has hash: ${!!admin.password_hash}`);
    }

    console.log('\n✨ All administrators verified!\n');
    
    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('❌ Error ensuring administrators:', error);
    process.exit(1);
  }
};

ensureAdministrators();

