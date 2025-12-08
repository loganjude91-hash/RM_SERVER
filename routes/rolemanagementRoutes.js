import express from 'express';
import { authenticate } from '../middleware/auth.js';
import Rolemanagement from '../models/Rolemanagement.js';
import Counter from '../models/Counter.js';
import { applyAutoIdFilter } from '../utils/autoId.js';

const router = express.Router();
router.use(authenticate);

// Regenerate IDs for existing records - reset counter and reassign IDs starting from 2001
router.post('/regenerate-ids', async (req, res) => {
  try {
    console.log('🔄 Regenerating IDs for rolemanagement records...');
    
    // Get all existing documents
    const documents = await Rolemanagement.find({}).sort({ created_at: 1 }).lean();
    const totalDocs = documents.length;
    
    if (totalDocs === 0) {
      // No documents, just reset counters to 2000
      await Counter.findByIdAndUpdate(
        'rolemanagement__id',
        { seq: 2000 },
        { upsert: true, setDefaultsOnInsert: true }
      );
      await Counter.findByIdAndUpdate(
        'rolemanagementId',
        { seq: 2000 },
        { upsert: true, setDefaultsOnInsert: true }
      );
      console.log('✓ No documents to regenerate. Counters reset to 2000 (next ID will be 2001)');
      
      return res.json({
        message: 'No documents to regenerate. Counters reset to 2000.',
        regenerated: 0,
        lastId: 2000,
      });
    }

    console.log(`   Found ${totalDocs} document(s) to regenerate`);

    let regenerated = 0;
    let errors = 0;
    let currentId = 2001; // Start from 2001

    // Process each document - reassign both _id and id fields
    // Note: MongoDB doesn't allow updating _id, so we delete and recreate
    for (const doc of documents) {
      try {
        // Store original data (excluding _id and id)
        const originalData = {
          role_name: doc.role_name,
          state: doc.state,
          add_time: doc.add_time ? new Date(doc.add_time) : new Date(),
          last_modified: new Date(), // Update last_modified to current time
          created_at: doc.created_at ? new Date(doc.created_at) : new Date(),
        };
        
        // Delete the old document
        await Rolemanagement.deleteOne({ _id: doc._id });
        
        // Create new document with regenerated IDs and preserved data
        const newDoc = new Rolemanagement({
          _id: currentId,
          id: currentId,
          ...originalData,
        });
        await newDoc.save();

        regenerated++;
        currentId++; // Increment for next document
      } catch (error) {
        console.error(`   ✗ Error regenerating document ${doc._id}:`, error.message);
        errors++;
      }
    }

    // Update counters to the last assigned ID so next insert continues correctly
    const lastId = regenerated > 0 ? currentId - 1 : 2000;
    await Counter.findByIdAndUpdate(
      'rolemanagement__id',
      { seq: lastId },
      { upsert: true, setDefaultsOnInsert: true }
    );
    await Counter.findByIdAndUpdate(
      'rolemanagementId',
      { seq: lastId },
      { upsert: true, setDefaultsOnInsert: true }
    );

    console.log(`✓ Regenerated: ${regenerated}, Errors: ${errors}`);
    console.log(`✓ Counters set to ${lastId} (next ID will be ${lastId + 1})`);

    res.json({
      message: `ID regeneration complete. Regenerated ${regenerated} record(s).`,
      regenerated,
      errors,
      lastId,
      nextId: lastId + 1,
    });
  } catch (error) {
    console.error('Error regenerating IDs:', error);
    res.status(500).json({ message: error.message });
  }
});

// Reset roles - delete all and reset counters
router.post('/reset', async (req, res) => {
  try {
    const deleteResult = await Rolemanagement.deleteMany({});
    console.log(`Deleted ${deleteResult.deletedCount} role(s)`);

    await Counter.findByIdAndUpdate(
      'rolemanagement__id',
      { seq: 2000 },
      { upsert: true, setDefaultsOnInsert: true }
    );
    await Counter.findByIdAndUpdate(
      'rolemanagementId',
      { seq: 2000 },
      { upsert: true, setDefaultsOnInsert: true }
    );
    console.log('Counters reset to 2000 (next ID will be 2001)');

    res.json({
      message: `Reset complete. Deleted ${deleteResult.deletedCount} role(s). Counters reset to 2000.`,
      deleted: deleteResult.deletedCount,
    });
  } catch (error) {
    console.error('Error resetting roles:', error);
    res.status(500).json({ message: error.message });
  }
});

// Initialize default roles if they don't exist
router.post('/initialize', async (req, res) => {
  try {
    const DEFAULT_ROLES = [
      { role_name: 'Super Admin', state: 'Enable' },
      { role_name: 'Admin', state: 'Enable' },
      { role_name: 'Auditor', state: 'Enable' },
      { role_name: 'Operator', state: 'Enable' },
    ];

    const existingRoles = await Rolemanagement.find({});
    const existingRoleNames = existingRoles.map(r => r.role_name.toLowerCase().trim());
    
    let createdCount = 0;
    const createdRoles = [];
    
    for (const defaultRole of DEFAULT_ROLES) {
      const roleNameLower = defaultRole.role_name.toLowerCase().trim();
      
      if (existingRoleNames.includes(roleNameLower)) {
        console.log(`Role "${defaultRole.role_name}" already exists, skipping.`);
        continue;
      }
      
      try {
        const newRole = new Rolemanagement({
          role_name: defaultRole.role_name,
          state: defaultRole.state,
          add_time: new Date(),
          last_modified: new Date(),
        });
        await newRole.save();
        createdCount++;
        createdRoles.push({ name: defaultRole.role_name, id: newRole.id });
        console.log(`✓ Created default role: ${defaultRole.role_name} (ID: ${newRole.id})`);
      } catch (error) {
        if (error.code === 11000 || error.message?.includes('duplicate')) {
          console.log(`Role "${defaultRole.role_name}" already exists (duplicate key), skipping.`);
        } else {
          console.error(`Error creating default role "${defaultRole.role_name}":`, error);
          throw error;
        }
      }
    }
    
    const totalRoles = await Rolemanagement.countDocuments({});
    
    res.json({
      message: `Default roles initialized. Created ${createdCount} role(s).`,
      created: createdRoles,
      total: createdCount,
      totalInDatabase: totalRoles,
    });
  } catch (error) {
    console.error('Error initializing roles:', error);
    res.status(500).json({ message: error.message });
  }
});

// GET /api/rolemanagement - Get rolemanagement records with filtering and pagination
router.get('/', async (req, res) => {
  try {
    const { page = 1, limit = 10, id, role_name, state, start_date, end_date } = req.query;
    const query = {};
    
    console.log('GET /rolemanagement - Query params:', req.query);
    
    // ID filter - can be _id or id field
    if (id) {
      const idNum = parseInt(id);
      if (!isNaN(idNum)) {
        query.$or = [
          { _id: idNum },
          { id: idNum }
        ];
      } else {
        query.$or = [
          { _id: { $regex: id, $options: 'i' } },
          { id: { $regex: id, $options: 'i' } }
        ];
      }
    }
    
    // Role name filter (case-insensitive regex)
    if (role_name) {
      query.role_name = new RegExp(role_name, 'i');
    }
    
    // State filter
    if (state) {
      query.state = state;
    }
    
    // Date range filter for add_time
    if (start_date || end_date) {
      query.add_time = {};
      if (start_date) {
        query.add_time.$gte = new Date(start_date);
      }
      if (end_date) {
        const endDate = new Date(end_date);
        endDate.setHours(23, 59, 59, 999);
        query.add_time.$lte = endDate;
      }
    }
    
    console.log('MongoDB query:', JSON.stringify(query, null, 2));
    
    const roles = await Rolemanagement.find(query)
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .sort({ created_at: -1 });
    
    const total = await Rolemanagement.countDocuments(query);
    
    console.log(`Found ${roles.length} role(s) (Total: ${total})`);
    console.log('Roles:', roles.map(r => ({ id: r.id, role_name: r.role_name })));
    
    res.json({ data: roles, totalPages: Math.ceil(total / limit), currentPage: parseInt(page), total });
  } catch (error) {
    console.error('Error in GET /rolemanagement:', error);
    res.status(500).json({ message: error.message });
  }
});

// GET /api/rolemanagement/list - Alias for GET /
router.get('/list', async (req, res) => {
  // Redirect to main GET endpoint
  req.url = '/';
  router.handle(req, res);
});

// POST /api/rolemanagement - Create new role
router.post('/', async (req, res) => {
  try {
    const role = new Rolemanagement({
      ...req.body,
      add_time: req.body.add_time || new Date(),
      last_modified: new Date(),
    });
    await role.save();
    res.status(201).json(role);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// GET /api/rolemanagement/:id - Get single role
router.get('/:id', async (req, res) => {
  try {
    const idNum = parseInt(req.params.id);
    const role = await Rolemanagement.findOne(
      !isNaN(idNum) ? { $or: [{ _id: idNum }, { id: idNum }] } : { _id: req.params.id }
    );
    if (!role) return res.status(404).json({ message: 'Role not found' });
    res.json(role);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// PUT /api/rolemanagement/:id - Update role
router.put('/:id', async (req, res) => {
  try {
    const idNum = parseInt(req.params.id);
    const role = await Rolemanagement.findOneAndUpdate(
      !isNaN(idNum) ? { $or: [{ _id: idNum }, { id: idNum }] } : { _id: req.params.id },
      { ...req.body, last_modified: new Date() },
      { new: true }
    );
    if (!role) return res.status(404).json({ message: 'Role not found' });
    res.json(role);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// DELETE /api/rolemanagement/:id - Delete role
router.delete('/:id', async (req, res) => {
  try {
    const idNum = parseInt(req.params.id);
    const role = await Rolemanagement.findOneAndDelete(
      !isNaN(idNum) ? { $or: [{ _id: idNum }, { id: idNum }] } : { _id: req.params.id }
    );
    if (!role) return res.status(404).json({ message: 'Role not found' });
    res.json({ message: 'Role deleted successfully' });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

export default router;
