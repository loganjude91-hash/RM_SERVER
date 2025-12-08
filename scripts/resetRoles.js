import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Role from '../models/Role.js';
import Counter from '../models/Counter.js';

dotenv.config();

const resetRoles = async () => {
  try {
    const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/RatingAdmin';
    console.log('🔌 Connecting to MongoDB...');
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB');
    console.log(`📊 Database: ${mongoose.connection.db.databaseName}`);

    // Delete all roles
    console.log('\n🗑️  Deleting all roles from database...');
    const deleteResult = await Role.deleteMany({});
    console.log(`✓ Deleted ${deleteResult.deletedCount} role(s)`);

    // Reset counters to start from 2000 (so next will be 2001)
    console.log('\n🔄 Resetting counters to start from 2001...');
    await Counter.findByIdAndUpdate(
      'role__id',
      { seq: 2000 },
      { upsert: true, setDefaultsOnInsert: true }
    );
    await Counter.findByIdAndUpdate(
      'roleId',
      { seq: 2000 },
      { upsert: true, setDefaultsOnInsert: true }
    );
    console.log('✓ Counters reset to 2000 (next ID will be 2001)');

    // Insert default roles
    console.log('\n➕ Inserting default roles...');
    const defaultRoles = [
      { role_name: 'Super Admin', state: 'Enable' },
      { role_name: 'Admin', state: 'Enable' },
      { role_name: 'Auditor', state: 'Enable' },
      { role_name: 'Operator', state: 'Enable' },
    ];

    const insertedRoles = [];
    for (const roleData of defaultRoles) {
      const role = new Role({
        role_name: roleData.role_name,
        state: roleData.state,
        add_time: new Date(),
        last_modified: new Date(),
      });
      await role.save();
      insertedRoles.push({ id: role.id, role_name: role.role_name });
      console.log(`✓ Created role: ${role.role_name} (ID: ${role.id})`);
    }

    console.log('\n✨ Roles reset and initialized successfully!');
    console.log('\n📋 Created Roles:');
    insertedRoles.forEach(({ id, role_name }) => {
      console.log(`  - ${role_name} (ID: ${id})`);
    });
    console.log('\n');

    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('❌ Error resetting roles:', error);
    process.exit(1);
  }
};

resetRoles();



