import mongoose from 'mongoose';
import SystemSettings from '../models/SystemSettings.js';
import { MONGODB_URI } from '../config/database.js';

const seedSystemSettings = async () => {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('📦 Connected to MongoDB');

    // Delete existing system settings
    await SystemSettings.deleteMany({});
    console.log('🗑️  Cleared existing system settings');

    // Insert default system settings
    const settings = [
      {
        setting_key: 'default_trial_bonus',
        setting_value: '100',
        setting_type: 'number',
        description: 'Default trial bonus amount for new users (minimum required for booking generation)'
      },
      {
        setting_key: 'default_wallet_balance',
        setting_value: '100',
        setting_type: 'number',
        description: 'Default wallet balance amount for Active users (minimum required for booking generation)'
      },
      {
        setting_key: 'booking_generation_enabled',
        setting_value: 'true',
        setting_type: 'boolean',
        description: 'Enable/disable booking generation'
      }
    ];

    for (const setting of settings) {
      const newSetting = new SystemSettings(setting);
      await newSetting.save();
      console.log(`✅ Created setting: ${setting.setting_key} = ${setting.setting_value}`);
    }

    console.log('✨ System settings seeded successfully');
    process.exit(0);
  } catch (error) {
    console.error('❌ Error seeding system settings:', error);
    process.exit(1);
  }
};

seedSystemSettings();










