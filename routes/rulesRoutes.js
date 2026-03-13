import express from 'express';
import { authenticate } from '../middleware/auth.js';
import Rule from '../models/Rule.js';
import { applyAutoIdFilter } from '../utils/autoId.js';

const router = express.Router();

// GET /api/rules - Get all rules with optional filtering
router.get('/', async (req, res) => {
  try {
    const {
      ruletype,
      contenttype,
      status,
      search,
      page = 1,
      limit = 100,
      sort_by = 'sort_order',
      sort_order = 'asc'
    } = req.query;

    // Build query
    const query = {};

    if (ruletype) {
      query.ruletype = ruletype;
    }

    if (contenttype) {
      query.contenttype = contenttype;
    }

    if (status) {
      query.status = status;
    }

    // Search in ruletext
    if (search) {
      query.ruletext = { $regex: search, $options: 'i' };
    }

    // Apply ID filter if provided
    if (req.query.id) {
      applyAutoIdFilter(query, 'id', req.query.id);
    }

    // Sort
    const sortOptions = {};
    const sortOrder = sort_order === 'desc' ? -1 : 1;
    sortOptions[sort_by] = sortOrder;

    // Pagination
    const skip = (parseInt(page) - 1) * parseInt(limit);
    const limitNum = parseInt(limit);

    // Execute query
    const rules = await Rule.find(query)
      .sort(sortOptions)
      .skip(skip)
      .limit(limitNum)
      .lean();

    const total = await Rule.countDocuments(query);

    res.json({
      success: true,
      data: rules,
      total,
      page: parseInt(page),
      limit: limitNum
    });
  } catch (error) {
    console.error('Error fetching rules:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch rules',
      error: error.message
    });
  }
});

// GET /api/rules/:id - Get single rule by ID
router.get('/:id', async (req, res) => {
  try {
    const rule = await Rule.findOne({ id: parseInt(req.params.id) }).lean();

    if (!rule) {
      return res.status(404).json({
        success: false,
        message: 'Rule not found'
      });
    }

    res.json({
      success: true,
      data: rule
    });
  } catch (error) {
    console.error('Error fetching rule:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch rule',
      error: error.message
    });
  }
});

// POST /api/rules - Create new rule
router.post('/', authenticate, async (req, res) => {
  try {
    const {
      ruletext,
      ruletype,
      contenttype,
      status = 'Active',
      sort_order = 0
    } = req.body;

    // Validation
    if (!ruletext || !ruletype || !contenttype) {
      return res.status(400).json({
        success: false,
        message: 'ruletext, ruletype, and contenttype are required'
      });
    }

    const newRule = new Rule({
      ruletext: ruletext.trim(),
      ruletype,
      contenttype,
      status,
      sort_order: parseInt(sort_order) || 0,
      created_at: new Date(),
      last_modified: new Date()
    });

    await newRule.save();

    res.status(201).json({
      success: true,
      message: 'Rule created successfully',
      data: newRule
    });
  } catch (error) {
    console.error('Error creating rule:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create rule',
      error: error.message
    });
  }
});

// PUT /api/rules/:id - Update rule
router.put('/:id', authenticate, async (req, res) => {
  try {
    const {
      ruletext,
      ruletype,
      contenttype,
      status,
      sort_order
    } = req.body;

    const updateData = {
      last_modified: new Date()
    };

    if (ruletext !== undefined) updateData.ruletext = ruletext.trim();
    if (ruletype !== undefined) updateData.ruletype = ruletype;
    if (contenttype !== undefined) updateData.contenttype = contenttype;
    if (status !== undefined) updateData.status = status;
    if (sort_order !== undefined) updateData.sort_order = parseInt(sort_order) || 0;

    const rule = await Rule.findOneAndUpdate(
      { id: parseInt(req.params.id) },
      { $set: updateData },
      { new: true }
    );

    if (!rule) {
      return res.status(404).json({
        success: false,
        message: 'Rule not found'
      });
    }

    res.json({
      success: true,
      message: 'Rule updated successfully',
      data: rule
    });
  } catch (error) {
    console.error('Error updating rule:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update rule',
      error: error.message
    });
  }
});

// DELETE /api/rules/:id - Delete rule
router.delete('/:id', authenticate, async (req, res) => {
  try {
    const rule = await Rule.findOneAndDelete({ id: parseInt(req.params.id) });

    if (!rule) {
      return res.status(404).json({
        success: false,
        message: 'Rule not found'
      });
    }

    res.json({
      success: true,
      message: 'Rule deleted successfully'
    });
  } catch (error) {
    console.error('Error deleting rule:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to delete rule',
      error: error.message
    });
  }
});

export default router;

