import express from 'express';
import { authenticate } from '../middleware/auth.js';
import ConfigurationCenter from '../models/ConfigurationCenter.js';
import Member from '../models/Member.js';
import { applyAutoIdFilter } from '../utils/autoId.js';

const router = express.Router();
router.use(authenticate);

// Helper function to get default member context for sample data
const getDefaultMemberContext = async () => {
  const fallbackMember = await Member.findOne().sort({ created_at: 1 }).lean();
  return {
    memberId: fallbackMember?.member_id || '1001',
    memberAccount: fallbackMember?.account_number || fallbackMember?.member_account || 'MEHDI1',
  };
};

// Ensure sample configurationCenter records exist
const ensureSampleConfigurationCenters = async () => {
  const existingCount = await ConfigurationCenter.estimatedDocumentCount();
  if (existingCount > 0) return;

  const { memberId, memberAccount } = await getDefaultMemberContext();
  const now = new Date();
  
  // Sample records - customize as needed
  const sampleRecords = [
    {
      // Add sample data here
    },
  ];

  for (const recordData of sampleRecords) {
    const record = new ConfigurationCenter(recordData);
    await record.save();
  }
  
  console.log(`✅ Created sample configurationCenter records`);
};

// GET /api/configurationCenter/list - Get configurationCenter records with filtering and pagination
router.get('/list', async (req, res) => {
  try {
    await ensureSampleConfigurationCenters();
    
    const { page = 1, limit = 10, ...filters } = req.query;
    const query = {};
    
    if (filters.id) {
      applyAutoIdFilter(query, 'id', filters.id);
    }
    
    // Filter by key
    if (filters.key) {
      query.key = new RegExp(filters.key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    }
    
    // Filter by label
    if (filters.label) {
      query.label = new RegExp(filters.label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    }
    
    // Filter by value
    if (filters.value) {
      query.value = new RegExp(filters.value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    }
    
    // Filter by scope
    if (filters.scope && filters.scope !== 'All') {
      query.scope = filters.scope;
    }
    
    // Filter by description
    if (filters.description) {
      query.description = new RegExp(filters.description.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    }
    
    // Filter by date range (Updated At)
    if (filters.start_date || filters.end_date) {
      query.updated_at = {};
      if (filters.start_date) {
        const startDate = new Date(filters.start_date);
        startDate.setHours(0, 0, 0, 0);
        query.updated_at.$gte = startDate;
      }
      if (filters.end_date) {
        const endDate = new Date(filters.end_date);
        endDate.setHours(23, 59, 59, 999);
        query.updated_at.$lte = endDate;
      }
    }

    // Pagination
    const numericLimit = parseInt(limit, 10) || 10;
    const numericPage = parseInt(page, 10) || 1;
    
    // Fetch records
    const records = await ConfigurationCenter.find(query)
      .limit(numericLimit)
      .skip((numericPage - 1) * numericLimit)
      .sort({ updated_at: -1, id: -1 })
      .lean();
    
    const total = await ConfigurationCenter.countDocuments(query);
    
    res.json({
      data: records,
      totalPages: Math.ceil(total / numericLimit),
      currentPage: numericPage,
      total
    });
  } catch (error) {
    console.error('Error fetching configurationCenter:', error);
    res.status(500).json({
      message: error.message || 'Failed to fetch configurationCenter',
      data: [],
      total: 0
    });
  }
});

// POST /api/configurationCenter - Create new configuration
router.post('/', async (req, res) => {
  try {
    const { key, label, value, scope, description } = req.body;
    
    if (!key || !label || !value || !scope || !description) {
      return res.status(400).json({
        message: 'Missing required fields: key, label, value, scope, description'
      });
    }
    
    const config = new ConfigurationCenter({
      key,
      label,
      value,
      scope,
      description,
      updated_at: new Date()
    });
    
    await config.save();
    
    res.status(201).json({
      message: 'Configuration created successfully',
      data: config
    });
  } catch (error) {
    console.error('Error creating configuration:', error);
    res.status(500).json({
      message: error.message || 'Failed to create configuration'
    });
  }
});

// PUT /api/configurationCenter/:id - Update configuration
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { key, label, value, scope, description } = req.body;
    
    const config = await ConfigurationCenter.findOne({ id: parseInt(id) });
    if (!config) {
      return res.status(404).json({
        message: 'Configuration not found'
      });
    }
    
    if (key) config.key = key;
    if (label) config.label = label;
    if (value !== undefined) config.value = value;
    if (scope) config.scope = scope;
    if (description) config.description = description;
    config.updated_at = new Date();
    
    await config.save();
    
    res.json({
      message: 'Configuration updated successfully',
      data: config
    });
  } catch (error) {
    console.error('Error updating configuration:', error);
    res.status(500).json({
      message: error.message || 'Failed to update configuration'
    });
  }
});

// DELETE /api/configurationCenter/:id - Delete configuration
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    
    const config = await ConfigurationCenter.findOneAndDelete({ id: parseInt(id) });
    if (!config) {
      return res.status(404).json({
        message: 'Configuration not found'
      });
    }
    
    res.json({
      message: 'Configuration deleted successfully'
    });
  } catch (error) {
    console.error('Error deleting configuration:', error);
    res.status(500).json({
      message: error.message || 'Failed to delete configuration'
    });
  }
});

export default router;
