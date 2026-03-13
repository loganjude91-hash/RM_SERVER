import express from 'express';
import { authenticate } from '../middleware/auth.js';
import HeaderMenu from '../models/HeaderMenu.js';
import { applyAutoIdFilter } from '../utils/autoId.js';

const router = express.Router();

// Helper function to compact sort orders to ensure continuous sequence (1, 2, 3, 4, ...)
async function compactSortOrders() {
  try {
    // Get all menu items sorted by current sortOrder
    const allItems = await HeaderMenu.find({})
      .sort({ sortOrder: 1 })
      .lean();
    
    // Reassign sort orders sequentially starting from 1
    for (let i = 0; i < allItems.length; i++) {
      const expectedSortOrder = i + 1;
      if (allItems[i].sortOrder !== expectedSortOrder) {
        await HeaderMenu.updateOne(
          { _id: allItems[i]._id },
          { 
            $set: { 
              sortOrder: expectedSortOrder,
              updatedAt: new Date()
            }
          }
        );
      }
    }
  } catch (error) {
    console.error('Error compacting sort orders:', error);
    // Don't throw - this is a cleanup operation
  }
}

// PUBLIC route - Get active header menu items for frontend (no auth required)
router.get('/public', async (req, res) => {
  try {
    const records = await HeaderMenu.find({ status: 'online' })
      .sort({ sortOrder: 1 })
      .lean();
    
    res.json({
      success: true,
      data: records
    });
  } catch (error) {
    console.error('Error fetching public header menu items:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to fetch header menu items',
      data: []
    });
  }
});

// All routes below require authentication
router.use(authenticate);

// GET /api/headermenu/list - Get header menu items with filtering and pagination
router.get('/list', async (req, res) => {
  // Initialize pagination variables early to ensure they're available in catch block
  const { page = 1, limit = 10, ...filters } = req.query;
  const numericLimit = parseInt(limit, 10) || 10;
  const numericPage = parseInt(page, 10) || 1;
  
  try {
    // Compact sort orders to ensure sequential numbering (1, 2, 3, 4, ...)
    // This fixes any gaps that might exist from previous operations
    await compactSortOrders();
    
    const query = {};
    
    if (filters.id) {
      applyAutoIdFilter(query, 'id', filters.id);
    }
    
    if (filters.label) {
      query.label = new RegExp(filters.label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    }
    
    if (filters.type && filters.type !== 'all') {
      query.type = filters.type;
    }
    
    if (filters.status && filters.status !== 'all') {
      query.status = filters.status;
    }
    
    if (filters.sortOrder) {
      query.sortOrder = Number(filters.sortOrder);
    }
    
    // Date range filters for updatedAt
    if (filters.start_date || filters.end_date) {
      query.updatedAt = {};
      if (filters.start_date) {
        query.updatedAt.$gte = new Date(filters.start_date);
      }
      if (filters.end_date) {
        const endDate = new Date(filters.end_date);
        endDate.setHours(23, 59, 59, 999);
        query.updatedAt.$lte = endDate;
      }
    }
    
    // Fetch records
    const records = await HeaderMenu.find(query)
      .limit(numericLimit)
      .skip((numericPage - 1) * numericLimit)
      .sort({ sortOrder: 1, updatedAt: -1, id: -1 })
      .lean();
    
    const total = await HeaderMenu.countDocuments(query);
    
    res.json({
      data: records,
      totalPages: Math.ceil(total / numericLimit),
      currentPage: numericPage,
      total
    });
  } catch (error) {
    console.error('Error fetching header menu items:', error);
    console.error('Error stack:', error.stack);
    res.status(500).json({
      message: error.message || 'Failed to fetch header menu items',
      data: [],
      totalPages: 0,
      currentPage: numericPage,
      total: 0
    });
  }
});

// POST /api/headermenu - Create new header menu item
router.post('/', async (req, res) => {
  try {
    const { label, type, url, sortOrder, status, subMenuItems } = req.body;
    
    if (!label) {
      return res.status(400).json({ message: 'Label is required' });
    }
    
    // Determine the sort order for the new item
    let finalSortOrder = sortOrder !== undefined && sortOrder !== null && sortOrder !== '' ? Number(sortOrder) : null;
    
    // If sortOrder is provided, check if it's already used and shift existing items
    if (finalSortOrder !== null && !isNaN(finalSortOrder)) {
      // Check if this sortOrder is already used in the DB and remember the row ID
      const existingItemWithSortOrder = await HeaderMenu.findOne({ sortOrder: finalSortOrder }).lean();
      const existingItemId = existingItemWithSortOrder ? existingItemWithSortOrder._id : null;
      
      // Get all menu items sorted by sortOrder (ascending)
      const existingItems = await HeaderMenu.find({})
        .sort({ sortOrder: 1 })
        .lean();
      
      // Find items that need to be shifted (sortOrder >= newSortOrder)
      // These items should be shifted down by 1 to make room for the new item
      const itemsToShift = existingItems.filter(item => item.sortOrder >= finalSortOrder);
      
      // Shift items by incrementing their sortOrder by 1 (working backwards to avoid conflicts)
      if (itemsToShift.length > 0) {
        // Sort in descending order to update from highest to lowest, avoiding conflicts
        const sortedToShift = itemsToShift.sort((a, b) => b.sortOrder - a.sortOrder);
        for (const item of sortedToShift) {
          await HeaderMenu.updateOne(
            { _id: item._id },
            { 
              $set: { 
                sortOrder: item.sortOrder + 1,
                updatedAt: new Date()
              }
            }
          );
        }
      }
    } else {
      // If no sortOrder provided, set to max + 1
      const maxSortOrder = await HeaderMenu.findOne({})
        .sort({ sortOrder: -1 })
        .select('sortOrder')
        .lean();
      
      finalSortOrder = maxSortOrder ? maxSortOrder.sortOrder + 1 : 1;
    }
    
    const newMenuItem = new HeaderMenu({
      label,
      type: type || 'link',
      url: url || '',
      sortOrder: finalSortOrder,
      status: status || 'online',
      subMenuItems: subMenuItems || [],
      updatedAt: new Date()
    });
    
    await newMenuItem.save();
    
    // Compact sort orders to ensure sequential numbering (1, 2, 3, 4, ...)
    await compactSortOrders();
    
    res.json({
      success: true,
      message: 'Header menu item created successfully',
      data: newMenuItem
    });
  } catch (error) {
    console.error('Error creating header menu item:', error);
    res.status(500).json({
      message: error.message || 'Failed to create header menu item'
    });
  }
});

// PUT /api/headermenu/:id - Update header menu item
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { label, type, url, sortOrder, status, subMenuItems } = req.body;
    
    const menuItem = await HeaderMenu.findOne({ id: Number(id) });
    if (!menuItem) {
      return res.status(404).json({ message: 'Header menu item not found' });
    }
    
    // Save the old sortOrder before updating
    const oldSortOrder = menuItem.sortOrder;
    const newSortOrder = sortOrder !== undefined && sortOrder !== null && sortOrder !== '' ? Number(sortOrder) : oldSortOrder;
    
    // If sortOrder is being changed, check if it's already used and properly reorder items
    if (sortOrder !== undefined && sortOrder !== null && sortOrder !== '' && !isNaN(newSortOrder) && newSortOrder !== oldSortOrder) {
      // Check if this sortOrder is already used in the DB (excluding current item) and remember the row ID
      const existingItemWithSortOrder = await HeaderMenu.findOne({ 
        sortOrder: newSortOrder,
        _id: { $ne: menuItem._id }
      }).lean();
      const existingItemId = existingItemWithSortOrder ? existingItemWithSortOrder._id : null;
      
      // Temporarily set the current item to a very high sortOrder to "remove" it from the sequence
      // This prevents it from interfering with the reordering logic
      const tempSortOrder = 999999;
      await HeaderMenu.updateOne(
        { _id: menuItem._id },
        { $set: { sortOrder: tempSortOrder } }
      );
      
      // Get all menu items sorted by sortOrder (ascending), excluding the current item
      const existingItems = await HeaderMenu.find({ 
        _id: { $ne: menuItem._id } 
      })
        .sort({ sortOrder: 1 })
        .lean();
      
      if (newSortOrder > oldSortOrder) {
        // Moving to a HIGHER position (e.g., 1 -> 4)
        // Items between oldSortOrder+1 and newSortOrder (inclusive) need to shift UP (decrement by 1)
        const itemsToShift = existingItems.filter(item => 
          item.sortOrder > oldSortOrder && item.sortOrder <= newSortOrder
        );
        
        // Shift items UP (decrement) - work from lowest to highest to avoid conflicts
        if (itemsToShift.length > 0) {
          const sortedToShift = itemsToShift.sort((a, b) => a.sortOrder - b.sortOrder);
          for (const item of sortedToShift) {
            await HeaderMenu.updateOne(
              { _id: item._id },
              { 
                $set: { 
                  sortOrder: item.sortOrder - 1,
                  updatedAt: new Date()
                }
              }
            );
          }
        }
      } else {
        // Moving to a LOWER position (e.g., 4 -> 1)
        // Items between newSortOrder and oldSortOrder-1 (inclusive) need to shift DOWN (increment by 1)
        const itemsToShift = existingItems.filter(item => 
          item.sortOrder >= newSortOrder && item.sortOrder < oldSortOrder
        );
        
        // Shift items DOWN (increment) - work backwards from highest to lowest to avoid conflicts
        if (itemsToShift.length > 0) {
          const sortedToShift = itemsToShift.sort((a, b) => b.sortOrder - a.sortOrder);
          for (const item of sortedToShift) {
            await HeaderMenu.updateOne(
              { _id: item._id },
              { 
                $set: { 
                  sortOrder: item.sortOrder + 1,
                  updatedAt: new Date()
                }
              }
            );
          }
        }
      }
      
      // Now set the current item to its new sortOrder
      await HeaderMenu.updateOne(
        { _id: menuItem._id },
        { $set: { sortOrder: newSortOrder } }
      );
      
      // Reload the menuItem to get the updated sortOrder
      menuItem.sortOrder = newSortOrder;
    }
    
    // Update the menu item fields
    if (label !== undefined) menuItem.label = label;
    if (type !== undefined) menuItem.type = type;
    if (url !== undefined) menuItem.url = url;
    if (status !== undefined) menuItem.status = status;
    if (subMenuItems !== undefined) menuItem.subMenuItems = subMenuItems;
    menuItem.updatedAt = new Date();
    
    await menuItem.save();
    
    // Compact sort orders to ensure sequential numbering (1, 2, 3, 4, ...)
    await compactSortOrders();
    
    res.json({
      success: true,
      message: 'Header menu item updated successfully',
      data: menuItem
    });
  } catch (error) {
    console.error('Error updating header menu item:', error);
    res.status(500).json({
      message: error.message || 'Failed to update header menu item'
    });
  }
});

// DELETE /api/headermenu/:id - Delete header menu item
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    
    const menuItem = await HeaderMenu.findOne({ id: Number(id) });
    if (!menuItem) {
      return res.status(404).json({ message: 'Header menu item not found' });
    }
    
    await HeaderMenu.deleteOne({ id: Number(id) });
    
    res.json({
      success: true,
      message: 'Header menu item deleted successfully'
    });
  } catch (error) {
    console.error('Error deleting header menu item:', error);
    res.status(500).json({
      message: error.message || 'Failed to delete header menu item'
    });
  }
});

export default router;

