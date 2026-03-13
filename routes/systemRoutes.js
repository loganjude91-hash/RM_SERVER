import express from 'express';
import { authenticate } from '../middleware/auth.js';
import { triggerDailyReset } from '../utils/scheduledTasks.js';
import SystemSettings from '../models/SystemSettings.js';

const router = express.Router();
router.use(authenticate);

// Placeholder routes for system settings
router.get('/carousel', async (req, res) => {
  res.json({ data: [], total: 0, message: 'System routes not yet implemented' });
});

// Manual trigger for daily reset_task_attempts reset (for testing/admin use)
router.post('/reset-task-attempts', async (req, res) => {
  try {
    console.log('🔧 Manual trigger for reset_task_attempts reset');
    const result = await triggerDailyReset();
    res.json({
      success: result.success,
      message: result.success 
        ? `Successfully reset ${result.updated} members. ${result.skipped} were already at 0.`
        : `Error: ${result.error}`,
      ...result
    });
  } catch (error) {
    console.error('❌ Error in manual reset trigger:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

// GET /api/system/settings - Get all system settings
router.get('/settings', async (req, res) => {
  try {
    const settings = await SystemSettings.find({}).sort({ setting_key: 1 }).lean();
    res.json({
      success: true,
      data: settings,
      total: settings.length
    });
  } catch (error) {
    console.error('❌ Error fetching system settings:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch system settings',
      error: error.message
    });
  }
});

// GET /api/system/settings/:key - Get specific system setting
router.get('/settings/:key', async (req, res) => {
  try {
    const { key } = req.params;
    const setting = await SystemSettings.findOne({ setting_key: key }).lean();
    
    if (!setting) {
      return res.status(404).json({
        success: false,
        message: `Setting with key '${key}' not found`
      });
    }
    
    res.json({
      success: true,
      data: setting
    });
  } catch (error) {
    console.error('❌ Error fetching system setting:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch system setting',
      error: error.message
    });
  }
});

// PUT /api/system/settings/:key - Update system setting
router.put('/settings/:key', async (req, res) => {
  try {
    const { key } = req.params;
    const { setting_value, description } = req.body;
    
    if (!setting_value && setting_value !== '0') {
      return res.status(400).json({
        success: false,
        message: 'setting_value is required'
      });
    }
    
    const updateData = {
      setting_value: String(setting_value),
      updated_at: new Date()
    };
    
    if (description !== undefined) {
      updateData.description = description;
    }
    
    const setting = await SystemSettings.findOneAndUpdate(
      { setting_key: key },
      { $set: updateData },
      { new: true, upsert: false }
    );
    
    if (!setting) {
      return res.status(404).json({
        success: false,
        message: `Setting with key '${key}' not found`
      });
    }
    
    console.log(`✅ Updated system setting: ${key} = ${setting_value}`);
    
    res.json({
      success: true,
      message: 'System setting updated successfully',
      data: setting
    });
  } catch (error) {
    console.error('❌ Error updating system setting:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update system setting',
      error: error.message
    });
  }
});

export default router;

