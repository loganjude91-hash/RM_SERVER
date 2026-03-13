import express from 'express';
import { authenticate } from '../middleware/auth.js';
import Administrator from '../models/Administrator.js';
import User from '../models/User.js';
import Member from '../models/Member.js';
import Role from '../models/Role.js';
import OperationRecord from '../models/OperationRecord.js';
import Counter from '../models/Counter.js';
import { applyPassword } from '../utils/password.js';

const router = express.Router();
router.use(authenticate);

// Administrators
router.get('/administrator', async (req, res) => {
  try {
    const { 
      page = 1, 
      limit = 10, 
      account_number, 
      state, 
      role,
      start_date,
      end_date,
      last_login_start,
      last_login_end,
      add_time_start,
      add_time_end,
      last_modified_start,
      last_modified_end
    } = req.query;
    const query = {};
    
    if (account_number) query.username = new RegExp(account_number, 'i');
    if (state && state !== 'all') query.status = state;
    if (role && role !== 'all') query.uRole = role; // Use uRole (database field) for filtering
    
    // Date range filters
    if (last_login_start || last_login_end) {
      query.last_login_time = {};
      if (last_login_start) query.last_login_time.$gte = new Date(last_login_start);
      if (last_login_end) {
        const endDate = new Date(last_login_end);
        endDate.setHours(23, 59, 59, 999); // Include the entire end date
        query.last_login_time.$lte = endDate;
      }
    }
    
    if (add_time_start || add_time_end) {
      query.add_time = {};
      if (add_time_start) query.add_time.$gte = new Date(add_time_start);
      if (add_time_end) {
        const endDate = new Date(add_time_end);
        endDate.setHours(23, 59, 59, 999);
        query.add_time.$lte = endDate;
      }
    }
    
    if (last_modified_start || last_modified_end) {
      query.last_modified = {};
      if (last_modified_start) query.last_modified.$gte = new Date(last_modified_start);
      if (last_modified_end) {
        const endDate = new Date(last_modified_end);
        endDate.setHours(23, 59, 59, 999);
        query.last_modified.$lte = endDate;
      }
    }
    
    const administrators = await Administrator.find(query)
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .sort({ created_at: -1 });
    
    const total = await Administrator.countDocuments(query);
    res.json({ data: administrators, totalPages: Math.ceil(total / limit), currentPage: page, total });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

router.get('/administrator/:id', async (req, res) => {
  try {
    const administrator = await Administrator.findById(Number(req.params.id) || req.params.id);
    if (!administrator) return res.status(404).json({ message: 'Administrator not found' });
    
    // Get decrypted password
    const plainPassword = administrator.getPlainPassword();
    
    // Convert to plain object and add decrypted password
    const adminData = administrator.toObject();
    adminData.password_plain = plainPassword;
    
    res.json(adminData);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

router.post('/administrator', async (req, res) => {
  try {
    const { password, ...rest } = req.body;
    const administrator = new Administrator(rest);
    if (password) {
      applyPassword(administrator, password);
    }
    await administrator.save();
    res.status(201).json(administrator);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

router.put('/administrator/:id', async (req, res) => {
  try {
    const { password, ...updates } = req.body;
    updates.last_modified = new Date();
    // _id is now Int32 (Number), findById accepts number or string
    const administrator = await Administrator.findById(Number(req.params.id) || req.params.id);
    if (!administrator) return res.status(404).json({ message: 'Administrator not found' });

    Object.assign(administrator, updates);

    if (password) {
      applyPassword(administrator, password);
    }

    await administrator.save();
    if (!administrator) return res.status(404).json({ message: 'Administrator not found' });
    res.json(administrator);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

router.delete('/administrator/:id', async (req, res) => {
  try {
    // _id is now Int32 (Number), findByIdAndDelete accepts number or string
    await Administrator.findByIdAndDelete(Number(req.params.id) || req.params.id);
    res.json({ message: 'Administrator deleted' });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// Roles
// Reset roles - delete all and reset counters (admin only)
router.post('/role/reset', async (req, res) => {
  try {
    // Delete all roles
    const deleteResult = await Role.deleteMany({});
    console.log(`Deleted ${deleteResult.deletedCount} role(s)`);

    // Reset counters to start from 2000 (so next will be 2001)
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
router.post('/role/initialize', async (req, res) => {
  try {
    const DEFAULT_ROLES = [
      { role_name: 'Super Admin', state: 'Enable' },
      { role_name: 'Admin', state: 'Enable' },
      { role_name: 'Auditor', state: 'Enable' },
      { role_name: 'Operator', state: 'Enable' },
    ];

    // Get all existing roles from database
    const existingRoles = await Role.find({});
    const existingRoleNames = existingRoles.map(r => r.role_name.toLowerCase().trim());
    
    let createdCount = 0;
    const createdRoles = [];
    
    for (const defaultRole of DEFAULT_ROLES) {
      const roleNameLower = defaultRole.role_name.toLowerCase().trim();
      
      // Skip if role already exists (case-insensitive check)
      if (existingRoleNames.includes(roleNameLower)) {
        console.log(`Role "${defaultRole.role_name}" already exists, skipping.`);
        continue;
      }
      
      // Role doesn't exist, create it
      try {
        const newRole = new Role({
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
        // If role was created by another request or already exists, that's okay
        if (error.code === 11000 || error.message?.includes('duplicate')) {
          console.log(`Role "${defaultRole.role_name}" already exists (duplicate key), skipping.`);
        } else {
          console.error(`Error creating default role "${defaultRole.role_name}":`, error);
          throw error;
        }
      }
    }
    
    // Get total count after initialization
    const totalRoles = await Role.countDocuments({});
    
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

router.get('/role', async (req, res) => {
  try {
    const { page = 1, limit = 10, id, role_name, state, start_date, end_date } = req.query;
    const query = {};
    
    console.log('GET /role - Query params:', req.query);
    
    // ID filter - can be _id or id field
    if (id) {
      const idNum = parseInt(id);
      if (!isNaN(idNum)) {
        query.$or = [
          { _id: idNum },
          { id: idNum }
        ];
      } else {
        // If not a number, try string match or regex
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
        endDate.setHours(23, 59, 59, 999); // End of day
        query.add_time.$lte = endDate;
      }
    }
    
    console.log('MongoDB query:', JSON.stringify(query, null, 2));
    
    const roles = await Role.find(query)
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .sort({ created_at: -1 });
    
    const total = await Role.countDocuments(query);
    
    console.log(`Found ${roles.length} role(s) (Total: ${total})`);
    console.log('Roles:', roles.map(r => ({ id: r.id, role_name: r.role_name })));
    
    res.json({ data: roles, totalPages: Math.ceil(total / limit), currentPage: parseInt(page), total });
  } catch (error) {
    console.error('Error in GET /role:', error);
    res.status(500).json({ message: error.message });
  }
});

router.post('/role', async (req, res) => {
  try {
    const role = new Role(req.body);
    await role.save();
    res.status(201).json(role);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

router.put('/role/:id', async (req, res) => {
  try {
    // _id is now Int32 (Number), findByIdAndUpdate accepts number or string
    const role = await Role.findByIdAndUpdate(Number(req.params.id) || req.params.id, req.body, { new: true });
    if (!role) return res.status(404).json({ message: 'Role not found' });
    res.json(role);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

router.delete('/role/:id', async (req, res) => {
  try {
    const role = await Role.findByIdAndDelete(Number(req.params.id) || req.params.id);
    if (!role) return res.status(404).json({ message: 'Role not found' });
    res.json({ message: 'Role deleted successfully' });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// Users
router.get('/user', async (req, res) => {
  try {
    const { 
      page = 1, 
      limit = 10, 
      id,
      name, 
      mobile_number,
      country_code,
      role, 
      status,
      invitation_code,
      created_at_start,
      created_at_end
    } = req.query;
    const query = {};
    
    if (id) {
      const idNum = parseInt(id);
      if (!isNaN(idNum)) {
        query.$or = [
          { _id: idNum },
          { id: idNum }
        ];
      }
    }
    if (name) query.name = new RegExp(name, 'i');
    if (mobile_number) query.mobile_number = new RegExp(mobile_number, 'i');
    if (country_code) query.country_code = new RegExp(country_code, 'i');
    if (role && role !== 'all') query.role = role;
    if (status && status !== 'all') query.status = status;
    if (invitation_code) query.invitation_code = new RegExp(invitation_code, 'i');
    
    if (created_at_start || created_at_end) {
      query.created_at = {};
      if (created_at_start) query.created_at.$gte = new Date(created_at_start);
      if (created_at_end) {
        const endDate = new Date(created_at_end);
        endDate.setHours(23, 59, 59, 999);
        query.created_at.$lte = endDate;
      }
    }
    
    const users = await User.find(query)
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .sort({ created_at: -1 });
    
    const total = await User.countDocuments(query);
    res.json({ data: users, totalPages: Math.ceil(total / limit), currentPage: page, total });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

router.get('/user/:id', async (req, res) => {
  try {
    const user = await User.findById(Number(req.params.id) || req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found' });
    
    // Get decrypted password
    const plainPassword = user.getPlainPassword();
    
    // Convert to plain object and add decrypted password
    const userData = user.toObject();
    userData.password_plain = plainPassword;
    
    res.json(userData);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

router.post('/user', async (req, res) => {
  try {
    const { password, ...rest } = req.body;
    const user = new User(rest);
    if (password) {
      applyPassword(user, password);
    }
    await user.save();
    res.status(201).json(user);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

router.put('/user/:id', async (req, res) => {
  try {
    const { password, ...updates } = req.body;
    const user = await User.findById(Number(req.params.id) || req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    // Track if status is being changed
    const statusChanged = updates.status && updates.status !== user.status;
    const oldStatus = user.status;

    Object.assign(user, updates);

    if (password) {
      applyPassword(user, password);
    }

    await user.save();

    // Sync status with Member table if status changed
    if (statusChanged && user.mobile_number) {
      try {
        // Map User status to Member state
        const memberState = updates.status === 'Active' ? 'normal' : 'disable';

        // Find and update member by account_number (which matches mobile_number)
        const member = await Member.findOne({ account_number: user.mobile_number });
        if (member) {
          member.state = memberState;
          
          // IMPORTANT: When activating account, set reset_task_attempts to 0
          if (updates.status === 'Active' && oldStatus !== 'Active') {
            member.reset_task_attempts = 0;
            console.log(`✓ Activated user - set reset_task_attempts to 0 for member ${member.account_number}`);
          }
          
          await member.save();
          console.log(`✓ Synced member ${member.account_number} state to ${memberState} (User status: ${updates.status})`);
        }
      } catch (syncError) {
        console.error('Error syncing member status:', syncError);
        // Don't fail the user update if member sync fails
      }
    }

    res.json(user);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

router.delete('/user/:id', async (req, res) => {
  try {
    await User.findByIdAndDelete(Number(req.params.id) || req.params.id);
    res.json({ message: 'User deleted' });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// Operation Records
router.get('/operation-record', async (req, res) => {
  try {
    const { page = 1, limit = 10, operation_account, operation_ip, start_date, end_date } = req.query;
    const query = {};
    if (operation_account) query.operation_account = new RegExp(operation_account, 'i');
    if (operation_ip) query.operation_ip = operation_ip;
    if (start_date || end_date) {
      query.operating_time = {};
      if (start_date) query.operating_time.$gte = new Date(start_date);
      if (end_date) query.operating_time.$lte = new Date(end_date);
    }
    
    const records = await OperationRecord.find(query)
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .sort({ operating_time: -1 });
    
    const total = await OperationRecord.countDocuments(query);
    res.json({ data: records, totalPages: Math.ceil(total / limit), currentPage: page, total });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;

