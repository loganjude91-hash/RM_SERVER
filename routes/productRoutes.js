import express from 'express';
import mongoose from 'mongoose';
import multer from 'multer';
import jwt from 'jsonwebtoken';
import { authenticate, authenticateUser } from '../middleware/auth.js';
import Administrator from '../models/Administrator.js';
import User from '../models/User.js';
import Member from '../models/Member.js';
import PointsRedemption from '../models/PointsRedemption.js';
import PointsProduct from '../models/PointsProduct.js';
import Product from '../models/Product.js';
import LimitedTimeItem from '../models/LimitedTimeItem.js';
import ProductType from '../models/ProductType.js';
import PackagedGood from '../models/PackagedGood.js';
import CommodityOrder from '../models/CommodityOrder.js';
import { applyAutoIdFilter } from '../utils/autoId.js';
import { uploadToGridFS, getFileFromGridFS, deleteFileFromGridFS } from '../utils/gridfs.js';
import { generateOrderNumber } from '../utils/orderNumberGenerator.js';

const router = express.Router();

// Middleware that accepts both admin and user tokens
const authenticateBoth = async (req, res, next) => {
  try {
    const token = req.headers.authorization?.split(' ')[1] || req.headers['x-auth-token'];
    if (!token) {
      console.log('⚠️ authenticateBoth: No token provided for', req.path);
      return res.status(401).json({ message: 'No token, authorization denied' });
    }

    let decoded;
    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET || 'your-secret-key');
      console.log('✅ authenticateBoth: Token verified, userId:', decoded.userId);
    } catch (jwtError) {
      console.log('⚠️ authenticateBoth: JWT verification failed:', jwtError.message);
      if (jwtError.name === 'TokenExpiredError') {
        return res.status(401).json({ message: 'Token expired. Please log in again.' });
      }
      return res.status(401).json({ message: 'Token is not valid' });
    }
    
    // Try to find as admin first
    const admin = await Administrator.findById(Number(decoded.userId) || decoded.userId);
    if (admin && admin.status === 'Enable') {
      console.log('✅ authenticateBoth: Admin authenticated');
      req.user = admin;
      req.userType = 'admin';
      return next();
    }
    
    // If not admin, try as user
    const user = await User.findById(Number(decoded.userId) || decoded.userId);
    if (user && user.status !== 'InActive' && user.status !== 'inactive') {
      console.log('✅ authenticateBoth: User authenticated, userId:', user._id);
      req.user = user;
      req.userType = 'user';
      return next();
    }
    
    console.log('⚠️ authenticateBoth: User not found or inactive. userId:', decoded.userId);
    return res.status(401).json({ message: 'Token is not valid or user account is inactive' });
  } catch (error) {
    console.error('❌ authenticateBoth: Unexpected error:', error);
    return res.status(401).json({ message: 'Token is not valid' });
  }
};

// Most routes require admin authentication, but image serving should be public
// We'll apply authenticate middleware selectively
router.use((req, res, next) => {
  // Skip authentication for image serving routes
  if (req.path.startsWith('/image/')) {
    return next();
  }
  // Skip authentication for commodity-order route (will use authenticateBoth)
  if (req.path === '/commodity-order' && req.method === 'GET') {
    return next();
  }
  // Skip authentication for list route (will use authenticateBoth for user access)
  if (req.path === '/list' && req.method === 'GET') {
    return next();
  }
  // Skip authentication for points-product route (will use authenticateBoth for user access)
  if (req.path === '/points-product' && req.method === 'GET') {
    return next();
  }
  // Apply admin authentication for all other routes
  authenticate(req, res, next);
});

// Ensure sample points redemption records data
const ensureSamplePointsRedemptions = async () => {
  const existingCount = await PointsRedemption.estimatedDocumentCount();
  if (existingCount > 0) return;

  const formatDateTime = (date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    const seconds = String(date.getSeconds()).padStart(2, '0');
    return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
  };

  const now = new Date();
  const sampleRecords = [
    {
      member_id: '112561',
      member_account: '01988667969',
      product_name: 'iPhone 14 Pro Series',
      order_number: '011256120251121224217',
      consume_points: 8000.00,
      exchange_time: '2025-11-21 22:42:17',
      created_at: new Date('2025-11-21T22:42:17'),
    },
    {
      member_id: '112856',
      member_account: '01629824419',
      product_name: 'OnePlus 10T 5G',
      order_number: '011285620250708165051',
      consume_points: 4000.00,
      exchange_time: '2025-07-08 16:50:51',
      created_at: new Date('2025-07-08T16:50:51'),
    },
    {
      member_id: '112856',
      member_account: '01629824419',
      product_name: 'Xiaomi Mi 12 Pro 5G',
      order_number: '011285620250708160920',
      consume_points: 3000.00,
      exchange_time: '2025-07-08 16:09:20',
      created_at: new Date('2025-07-08T16:09:20'),
    },
    {
      member_id: '108442',
      member_account: '01779102516',
      product_name: 'Xiaomi Mi 12 Pro 5G',
      order_number: '010844220250316182520',
      consume_points: 3000.00,
      exchange_time: '2025-03-16 18:25:20',
      created_at: new Date('2025-03-16T18:25:20'),
    },
    {
      member_id: '103360',
      member_account: 'Habib123',
      product_name: 'Whirlpool Convertible 4-in-1 Cooling',
      order_number: '010336020250221154229',
      consume_points: 9699.00,
      exchange_time: '2025-02-21 15:42:29',
      created_at: new Date('2025-02-21T15:42:29'),
    },
    {
      member_id: '103360',
      member_account: 'Habib123',
      product_name: 'LG AI Convertible 6-in-1 Cooling',
      order_number: '010336020250221154221',
      consume_points: 19899.00,
      exchange_time: '2025-02-21 15:42:21',
      created_at: new Date('2025-02-21T15:42:21'),
    },
    {
      member_id: '104289',
      member_account: '01772224490',
      product_name: 'iQOO9 Pro 5G',
      order_number: '010428920250202075111',
      consume_points: 3800.00,
      exchange_time: '2025-02-02 07:51:11',
      created_at: new Date('2025-02-02T07:51:11'),
    },
  ];

  // Use save() so auto-increment middleware runs for numeric _id / id fields
  for (const data of sampleRecords) {
    const doc = new PointsRedemption(data);
    await doc.save();
  }
};

// Points Redemption Routes
router.get('/points-redemption', async (req, res) => {
  try {
    // Ensure sample data exists
    await ensureSamplePointsRedemptions();
    
    const { page = 1, limit = 10, ...filters } = req.query;
    const query = {};
    
    if (filters.member_id) {
      applyAutoIdFilter(query, 'member_id', filters.member_id);
    }
    if (filters.member_account) {
      query.member_account = new RegExp(filters.member_account, 'i');
    }
    if (filters.order_number) {
      query.order_number = new RegExp(filters.order_number, 'i');
    }
    
    // Date filtering
    if (filters.start_date || filters.end_date) {
      query.exchange_time = {};
      if (filters.start_date) {
        query.exchange_time.$gte = filters.start_date;
      }
      if (filters.end_date) {
        const endDate = new Date(filters.end_date);
        endDate.setHours(23, 59, 59, 999);
        query.exchange_time.$lte = filters.end_date;
      }
    }
    
    const numericLimit = parseInt(limit, 10) || 10;
    const numericPage = parseInt(page, 10) || 1;
    
    const records = await PointsRedemption.find(query)
      .limit(numericLimit)
      .skip((numericPage - 1) * numericLimit)
      .sort({ id: -1 }) // Default sort: highest numeric id first
      .lean();
    
    const total = await PointsRedemption.countDocuments(query);
    
    const normalizedRecords = records.map((record) => ({
      ...record,
      id: record.id || (record._id ? String(record._id) : '-'),
      memberId: record.member_id || '',
      memberAccount: record.member_account || '',
      productName: record.product_name || '',
      orderNumber: record.order_number || '',
      consumePoints: record.consume_points || 0,
      exchangeTime: record.exchange_time || '',
    }));
    
  res.json({
      data: normalizedRecords,
      totalPages: Math.ceil(total / numericLimit),
      currentPage: numericPage,
      total
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

router.put('/points-redemption/:id', async (req, res) => {
  try {
    const idParam = req.params.id;
    let record;
    
    // Try finding by id (Number) first
    const numericId = Number(idParam);
    if (!isNaN(numericId)) {
      record = await PointsRedemption.findOne({ id: numericId });
    }
    
    // If not found by id, try by _id
    if (!record && !isNaN(numericId)) {
      record = await PointsRedemption.findById(numericId);
    }
    
    // If still not found, try by string _id (ObjectId)
    if (!record) {
      try {
        record = await PointsRedemption.findById(idParam);
      } catch (e) {
        // Ignore cast errors
      }
    }
    
    if (!record) return res.status(404).json({ message: 'Points redemption record not found' });
    
    // Get update values from request body (prefer camelCase, fallback to snake_case)
    const rawOrderNumber = req.body.orderNumber || req.body.order_number;
    const rawMemberId = req.body.memberId || req.body.member_id;
    const rawMemberAccount = req.body.memberAccount || req.body.member_account;
    const rawProductName = req.body.productName || req.body.product_name;
    const rawConsumePoints = req.body.consumePoints !== undefined ? req.body.consumePoints : req.body.consume_points;
    const rawExchangeTime = req.body.exchangeTime || req.body.exchange_time;
    
    // Process values: trim if provided, otherwise use existing
    const newOrderNumber = rawOrderNumber !== undefined ? String(rawOrderNumber).trim() : record.order_number;
    const newMemberId = rawMemberId !== undefined ? String(rawMemberId).trim() : record.member_id;
    const newMemberAccount = rawMemberAccount !== undefined ? String(rawMemberAccount).trim() : record.member_account;
    const newProductName = rawProductName !== undefined ? String(rawProductName).trim() : record.product_name;
    const newConsumePoints = rawConsumePoints !== undefined ? Number(rawConsumePoints) || 0 : record.consume_points;
    const newExchangeTime = rawExchangeTime !== undefined ? String(rawExchangeTime).trim() : record.exchange_time;
    
    // Validate required fields
    if (!newMemberId || !newMemberAccount || !newProductName || !newOrderNumber || !newExchangeTime) {
      return res.status(400).json({ message: 'All required fields must be provided and cannot be empty' });
    }
    
    // Check if order_number is being changed and if it conflicts with another record
    if (newOrderNumber !== record.order_number) {
      const existingRecord = await PointsRedemption.findOne({ 
        order_number: newOrderNumber,
        _id: { $ne: record._id } // Exclude current record
      });
      if (existingRecord) {
        return res.status(400).json({ message: 'Order number already exists' });
      }
    }
    
    // Update fields
    record.member_id = newMemberId;
    record.member_account = newMemberAccount;
    record.product_name = newProductName;
    record.order_number = newOrderNumber;
    record.consume_points = newConsumePoints;
    record.exchange_time = newExchangeTime;
    
    record.updated_at = new Date();
    
    // Validate the document before saving
    const validationError = record.validateSync();
    if (validationError) {
      const errors = Object.values(validationError.errors || {}).map(e => e.message).join(', ');
      return res.status(400).json({ message: `Validation error: ${errors}` });
    }
    
    await record.save();
    
    // Normalize response
    const normalizedRecord = {
      ...record.toObject(),
      id: record.id || (record._id ? String(record._id) : '-'),
      memberId: record.member_id || '',
      memberAccount: record.member_account || '',
      productName: record.product_name || '',
      orderNumber: record.order_number || '',
      consumePoints: record.consume_points || 0,
      exchangeTime: record.exchange_time || '',
    };
    
    res.json(normalizedRecord);
  } catch (error) {
    console.error('Error updating points redemption record:', error);
    console.error('Error details:', {
      name: error.name,
      message: error.message,
      code: error.code,
      keyPattern: error.keyPattern,
      keyValue: error.keyValue,
      stack: error.stack
    });
    
    // Provide more detailed error message
    let errorMessage = error.message || 'Failed to update points redemption record';
    
    if (error.code === 11000) {
      // Duplicate key error
      if (error.keyPattern?.order_number) {
        errorMessage = 'Order number already exists';
      } else if (error.keyPattern?.id) {
        errorMessage = 'ID already exists';
      } else {
        errorMessage = 'Duplicate key error: ' + JSON.stringify(error.keyValue);
      }
    } else if (error.name === 'ValidationError') {
      const errors = Object.values(error.errors || {}).map(e => e.message).join(', ');
      errorMessage = `Validation error: ${errors}`;
    }
    
    res.status(400).json({ message: errorMessage });
  }
});

router.delete('/points-redemption/:id', async (req, res) => {
  try {
    const idParam = req.params.id;
    let record;
    
    // Try finding by id (Number) first
    const numericId = Number(idParam);
    if (!isNaN(numericId)) {
      record = await PointsRedemption.findOne({ id: numericId });
    }
    
    // If not found by id, try by _id
    if (!record && !isNaN(numericId)) {
      record = await PointsRedemption.findById(numericId);
    }
    
    // If still not found, try by string _id (ObjectId)
    if (!record) {
      try {
        record = await PointsRedemption.findById(idParam);
      } catch (e) {
        // Ignore cast errors
      }
    }
    
    if (!record) return res.status(404).json({ message: 'Points redemption record not found' });
    
    await record.deleteOne();
    res.json({ message: 'Points redemption record deleted' });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// Ensure sample points products data
const ensureSamplePointsProducts = async () => {
  const existingCount = await PointsProduct.estimatedDocumentCount();
  if (existingCount > 0) return;

  const formatDateTime = (date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    const seconds = String(date.getSeconds()).padStart(2, '0');
    return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
  };

  const now = new Date();
  const sampleProducts = [
    {
      to_sort: 22,
      name: 'LG AI Convertible 6-in-1 Cooling',
      integral: 19899.00,
      picture_url: 'https://images.unsplash.com/photo-1529333166437-7750a6dd5a70?auto=format&fit=crop&w=400&q=60',
      add_time: formatDateTime(now),
      change_time: formatDateTime(now),
      created_at: now,
    },
    {
      to_sort: 15,
      name: 'VIP Lounge Voucher',
      integral: 3200.00,
      picture_url: 'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?auto=format&fit=crop&w=400&q=60',
      add_time: formatDateTime(now),
      change_time: formatDateTime(now),
      created_at: now,
    },
    {
      to_sort: 18,
      name: 'Gift Card $50',
      integral: 4800.00,
      picture_url: 'https://images.unsplash.com/photo-1484704849700-f032a568e944?auto=format&fit=crop&w=400&q=60',
      add_time: formatDateTime(new Date(now.getTime() - 86400000)),
      change_time: formatDateTime(new Date(now.getTime() - 86400000)),
      created_at: new Date(now.getTime() - 86400000),
    },
    {
      to_sort: 25,
      name: 'Smart Water Bottle',
      integral: 2600.00,
      picture_url: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=400&q=60',
      add_time: formatDateTime(new Date(now.getTime() - 172800000)),
      change_time: formatDateTime(new Date(now.getTime() - 172800000)),
      created_at: new Date(now.getTime() - 172800000),
    },
    {
      to_sort: 10,
      name: 'Premium Headphones',
      integral: 8500.00,
      picture_url: 'https://images.unsplash.com/photo-1580910051074-3eb694886505?auto=format&fit=crop&w=400&q=60',
      add_time: formatDateTime(new Date(now.getTime() - 259200000)),
      change_time: formatDateTime(new Date(now.getTime() - 259200000)),
      created_at: new Date(now.getTime() - 259200000),
    },
    {
      to_sort: 30,
      name: 'Wireless Charger',
      integral: 1500.00,
      picture_url: 'https://images.unsplash.com/photo-1606220945770-b5b6c2c55bf1?auto=format&fit=crop&w=400&q=60',
      add_time: formatDateTime(new Date(now.getTime() - 345600000)),
      change_time: formatDateTime(new Date(now.getTime() - 345600000)),
      created_at: new Date(now.getTime() - 345600000),
    },
  ];

  // Use save() so auto-increment middleware runs for numeric _id / id fields
  for (const data of sampleProducts) {
    const doc = new PointsProduct(data);
    await doc.save();
  }
};

// Points Products Routes
router.get('/points-product', authenticateBoth, async (req, res) => {
  try {
    // Ensure sample data exists
    await ensureSamplePointsProducts();
    
    const { page = 1, limit = 10, ...filters } = req.query;
    const query = {};
    
    if (filters.id) {
      applyAutoIdFilter(query, 'id', filters.id);
    }
    if (filters.name) query.name = new RegExp(filters.name, 'i');
    
    const numericLimit = parseInt(limit, 10) || 10;
    const numericPage = parseInt(page, 10) || 1;
    
    const products = await PointsProduct.find(query)
      .limit(numericLimit)
      .skip((numericPage - 1) * numericLimit)
      .sort({ id: -1 })
      .lean();
    
    const total = await PointsProduct.countDocuments(query);
    
    const normalizedProducts = products.map((product) => ({
      ...product,
      id: product.id || (product._id ? String(product._id) : '-'),
      toSort: product.to_sort || 0,
      pictureUrl: product.picture_url || '',
      addTime: product.add_time || '',
      changeTime: product.change_time || '',
    }));
    
  res.json({
      data: normalizedProducts,
      totalPages: Math.ceil(total / numericLimit),
      currentPage: numericPage,
      total
    });
  } catch (error) {
    console.error('Error loading points products:', error);
    res.status(500).json({ message: error.message });
  }
});

router.put('/points-product/:id', async (req, res) => {
  try {
    const idParam = req.params.id;
    let product;
    
    // Try finding by id (Number) first
    const numericId = Number(idParam);
    if (!isNaN(numericId)) {
      product = await PointsProduct.findOne({ id: numericId });
    }
    
    // If not found by id, try by _id
    if (!product && !isNaN(numericId)) {
      product = await PointsProduct.findById(numericId);
    }
    
    // If still not found, try by string _id (ObjectId)
    if (!product) {
      try {
        product = await PointsProduct.findById(idParam);
      } catch (e) {
        // Ignore cast errors
      }
    }
    
    if (!product) return res.status(404).json({ message: 'Points product not found' });
    
    const formatDateTime = (date) => {
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      const hours = String(date.getHours()).padStart(2, '0');
      const minutes = String(date.getMinutes()).padStart(2, '0');
      const seconds = String(date.getSeconds()).padStart(2, '0');
      return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
    };

    // Get update values from request body
    const rawToSort = req.body.toSort !== undefined ? req.body.toSort : req.body.to_sort;
    const rawName = req.body.name;
    const rawIntegral = req.body.integral;
    const rawPictureUrl = req.body.pictureUrl || req.body.picture_url;
    const rawAddTime = req.body.addTime || req.body.add_time;
    const rawChangeTime = req.body.changeTime || req.body.change_time;
    
    // Update fields only if provided
    if (rawToSort !== undefined) product.to_sort = Number(rawToSort) || 0;
    if (rawName !== undefined) product.name = String(rawName).trim();
    if (rawIntegral !== undefined) product.integral = Number(rawIntegral) || 0;
    if (rawPictureUrl !== undefined) product.picture_url = String(rawPictureUrl).trim();
    if (rawAddTime !== undefined) product.add_time = String(rawAddTime).trim();
    if (rawChangeTime !== undefined) {
      product.change_time = String(rawChangeTime).trim();
    } else {
      product.change_time = formatDateTime(new Date());
    }
    
    product.updated_at = new Date();
    await product.save();
    
    // Normalize response
    const normalizedProduct = {
      ...product.toObject(),
      id: product.id || (product._id ? String(product._id) : '-'),
      toSort: product.to_sort || 0,
      pictureUrl: product.picture_url || '',
      addTime: product.add_time || '',
      changeTime: product.change_time || '',
    };
    
    res.json(normalizedProduct);
  } catch (error) {
    console.error('Error updating points product:', error);
    res.status(400).json({ message: error.message });
  }
});

router.delete('/points-product/:id', async (req, res) => {
  try {
    const idParam = req.params.id;
    let product;
    
    // Try finding by id (Number) first
    const numericId = Number(idParam);
    if (!isNaN(numericId)) {
      product = await PointsProduct.findOne({ id: numericId });
    }
    
    // If not found by id, try by _id
    if (!product && !isNaN(numericId)) {
      product = await PointsProduct.findById(numericId);
    }
    
    // If still not found, try by string _id (ObjectId)
    if (!product) {
      try {
        product = await PointsProduct.findById(idParam);
      } catch (e) {
        // Ignore cast errors
      }
    }
    
    if (!product) return res.status(404).json({ message: 'Points product not found' });
    
    await product.deleteOne();
    res.json({ message: 'Points product deleted' });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// Delete all products and seed new sample data
const resetProductsData = async () => {
  try {
    // Delete all existing data
    await Product.deleteMany({});
    
    // Reset the counter to start from 2000 (so next will be 2001)
    const Counter = mongoose.model('Counter');
    await Counter.findByIdAndUpdate(
      'product_id',
      { seq: 2000 },
      { upsert: true, setDefaultsOnInsert: true }
    );

    // Ensure product types exist
    await ensureSampleProductTypes();
    
    // Get product types to map category names to IDs
    const productTypes = await ProductType.find({}).lean();
    console.log(`Found ${productTypes.length} product types for category mapping`);
    
    const categoryMap = new Map();
    productTypes.forEach(type => {
      const nameLower = type.name.toLowerCase();
      // Map category names to product type IDs
      if (nameLower.includes('digital')) {
        categoryMap.set('digital', type._id);
      }
      if (nameLower.includes('premium')) {
        categoryMap.set('premium', type._id);
        categoryMap.set('service', type._id);
      }
      if (nameLower.includes('maximize')) {
        categoryMap.set('maximize', type._id);
        categoryMap.set('subscription', type._id);
      }
      if (nameLower.includes('standard')) {
        categoryMap.set('standard', type._id);
        categoryMap.set('basic', type._id);
        categoryMap.set('physical', type._id);
      }
    });
    
    // Get first product type as default if no match
    const defaultCategoryId = productTypes.length > 0 ? productTypes[0]._id : null;
    console.log(`Default category ID: ${defaultCategoryId}`);

    const now = new Date();
    // Explicitly set _id and id as Int32 starting from 2001
    let currentId = 2001;
    const sampleProducts = [
    {
      _id: currentId++,
      id: currentId - 1,
      product_id: `PROD${String(currentId - 1).padStart(6, '0')}`,
      sort_order: 1,
      name: 'Sample Digital Package',
      price: 99.99,
      sales_volume: 150,
      stock: 500,
      category: categoryMap.get('digital') || defaultCategoryId,
      status: 'on',
      sku: 'DIGI-001',
      picture_url: 'https://images.unsplash.com/photo-1529333166437-7750a6dd5a70?auto=format&fit=crop&w=400&q=60',
      add_time: now,
      created_at: now,
    },
    {
      _id: currentId++,
      id: currentId - 1,
      product_id: `PROD${String(currentId - 1).padStart(6, '0')}`,
      sort_order: 2,
      name: 'Sample Physical Package',
      price: 149.50,
      sales_volume: 75,
      stock: 200,
      category: categoryMap.get('standard') || defaultCategoryId,
      status: 'on',
      sku: 'PHYS-001',
      picture_url: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=400&q=60',
      add_time: new Date(now.getTime() - 86400000),
      created_at: new Date(now.getTime() - 86400000),
    },
    {
      _id: currentId++,
      id: currentId - 1,
      product_id: `PROD${String(currentId - 1).padStart(6, '0')}`,
      sort_order: 3,
      name: 'Sample Subscription Package',
      price: 19.99,
      sales_volume: 300,
      stock: 1000,
      category: categoryMap.get('maximize') || defaultCategoryId,
      status: 'off',
      sku: 'SUBS-001',
      picture_url: 'https://images.unsplash.com/photo-1484704849700-f032a568e944?auto=format&fit=crop&w=400&q=60',
      add_time: new Date(now.getTime() - 2 * 86400000),
      created_at: new Date(now.getTime() - 2 * 86400000),
    },
    {
      _id: currentId++,
      id: currentId - 1,
      product_id: `PROD${String(currentId - 1).padStart(6, '0')}`,
      sort_order: 4,
      name: 'Premium Service Package',
      price: 299.99,
      sales_volume: 45,
      stock: 150,
      category: categoryMap.get('premium') || defaultCategoryId,
      status: 'on',
      sku: 'SERV-001',
      picture_url: 'https://images.unsplash.com/photo-1580910051074-3eb694886505?auto=format&fit=crop&w=400&q=60',
      add_time: new Date(now.getTime() - 3 * 86400000),
      created_at: new Date(now.getTime() - 3 * 86400000),
    },
    {
      _id: currentId++,
      id: currentId - 1,
      product_id: `PROD${String(currentId - 1).padStart(6, '0')}`,
      sort_order: 5,
      name: 'Basic Starter Package',
      price: 49.99,
      sales_volume: 200,
      stock: 300,
      category: categoryMap.get('standard') || defaultCategoryId,
      status: 'on',
      sku: 'BASIC-001',
      picture_url: 'https://images.unsplash.com/photo-1606220945770-b5b6c2c55bf1?auto=format&fit=crop&w=400&q=60',
      add_time: new Date(now.getTime() - 4 * 86400000),
      created_at: new Date(now.getTime() - 4 * 86400000),
    },
  ];

  // Insert documents one by one to ensure _id is set correctly
  for (const productData of sampleProducts) {
    const product = new Product(productData);
    await product.save();
  }

    // Update counter to match the last inserted ID
    await Counter.findByIdAndUpdate(
      'product_id',
      { seq: currentId - 1 },
      { upsert: true, setDefaultsOnInsert: true }
    );

    console.log('Products data reset and seeded successfully with Int32 _id starting from 2001');
  } catch (error) {
    console.error('Error resetting products data:', error);
    throw error;
  }
};

// Ensure sample products data
const ensureSampleProducts = async () => {
  try {
    const existingCount = await Product.estimatedDocumentCount();
    console.log(`Product collection count: ${existingCount}`);
    if (existingCount === 0) {
      console.log('Product collection is empty, seeding sample data...');
      await resetProductsData();
      const newCount = await Product.estimatedDocumentCount();
      console.log(`After seeding, product collection count: ${newCount}`);
    }
  } catch (error) {
    console.error('Error ensuring sample products:', error);
    throw error;
  }
};

// Product List Routes
// Product list route - supports both admin and user tokens (for Order Record page)
router.get('/list', authenticateBoth, async (req, res) => {
  try {
    // Ensure sample data exists (only seed if collection is empty)
    await ensureSampleProducts();

    console.log('Fetching products with filters:', JSON.stringify(req.query));

    const { page = 1, limit = 10, ...filters } = req.query;
    const query = {};
    
    // Handle ID filter: treat as partial match on product_id or exact match on numeric id
    const idFilter = filters.product_id || filters.id;
    if (idFilter) {
      const filterValue = String(idFilter).trim();
      if (filterValue) {
        // Try numeric id first (exact match)
        const numericId = Number(filterValue);
        if (!isNaN(numericId) && numericId > 0) {
          // Match by numeric id field (exact match for productid lookup)
          query.$or = [
            { id: numericId },
            { _id: numericId },
            { product_id: new RegExp(filterValue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') }
          ];
        } else {
          // Match by product_id string (partial match)
          query.product_id = new RegExp(filterValue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
        }
      }
    }
    if (filters.name) query.name = new RegExp(filters.name, 'i');
    if (filters.category) {
      const categoryNum = Number(filters.category);
      if (!Number.isNaN(categoryNum)) {
        query.category = categoryNum;
      } else {
        // If not a number, try to find by product type name
        const productType = await ProductType.findOne({ name: new RegExp(filters.category, 'i') }).lean();
        if (productType) {
          query.category = productType._id;
        }
      }
    }
    if (filters.status) query.status = filters.status;
    
    // Price range filtering
    if (filters.min_price || filters.max_price) {
      query.price = {};
      if (filters.min_price) {
        query.price.$gte = Number(filters.min_price);
      }
      if (filters.max_price) {
        query.price.$lte = Number(filters.max_price);
      }
    }

    // Sales volume range filtering
    if (filters.min_sales_volume || filters.max_sales_volume) {
      query.sales_volume = {};
      if (filters.min_sales_volume) {
        query.price.$gte = Number(filters.min_price);
      }
      if (filters.max_price) {
        query.price.$lte = Number(filters.max_price);
      }
    }

    // Sales volume range filtering
    if (filters.min_sales_volume || filters.max_sales_volume) {
      query.sales_volume = {};
      if (filters.min_sales_volume) {
        query.sales_volume.$gte = Number(filters.min_sales_volume);
      }
      if (filters.max_sales_volume) {
        query.sales_volume.$lte = Number(filters.max_sales_volume);
      }
    }
    
    // Date filtering for add_time
    if (filters.start_date || filters.end_date) {
      query.add_time = {};
      if (filters.start_date) {
        query.add_time.$gte = new Date(filters.start_date);
      }
      if (filters.end_date) {
        const endDate = new Date(filters.end_date);
        endDate.setHours(23, 59, 59, 999);
        query.add_time.$lte = endDate;
      }
    }

    const numericLimit = parseInt(limit, 10) || 10;
    const numericPage = parseInt(page, 10) || 1;

    const products = await Product.find(query)
      .limit(numericLimit)
      .skip((numericPage - 1) * numericLimit)
      .sort({ id: -1 })
      .lean();

    const total = await Product.countDocuments(query);

    // Get all product types for category name lookup
    const productTypes = await ProductType.find({}).lean();
    const categoryMap = new Map();
    productTypes.forEach(type => {
      categoryMap.set(type._id, type.name);
      categoryMap.set(type.id, type.name);
    });

    // Normalize products for frontend
    const normalizedProducts = products.map((product) => {
      if (!product) return null;
      
      // Use the numeric id (Int32) as the main id field
      const productId = product.id || product._id;
      const categoryId = product.category;
      const categoryName = categoryId ? categoryMap.get(categoryId) || null : null;
      
      return {
        ...product,
        id: productId ? String(productId) : '',
        _id: productId ? String(productId) : '',
        // Map snake_case to camelCase for frontend
        sortOrder: product.sort_order || 0,
        salesVolume: product.sales_volume || 0,
        pictureUrl: product.picture_url || '',
        addTime: product.add_time ? new Date(product.add_time).toISOString() : '',
        categoryName: categoryName,
      };
    }).filter(p => p !== null);

    console.log(`Returning ${normalizedProducts.length} products (total: ${total})`);

    res.json({
      data: normalizedProducts || [],
      totalPages: Math.ceil(total / numericLimit),
      currentPage: numericPage,
      total: total || 0
    });
  } catch (error) {
    console.error('Error fetching products:', error);
    res.status(500).json({ 
      message: error.message || 'Failed to fetch products',
      error: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  }
});

router.post('/list', async (req, res) => {
  try {
    console.log('POST /list - Creating new product:', JSON.stringify(req.body, null, 2));
    
    // Remove _id, id, product_id and sku from body if present - they will be auto-generated
    // _id and id are auto-incremented Int32, so we don't validate or accept them
    const { _id, id, product_id, sku, ...productData } = req.body;
    
    // Explicitly ensure _id and id are not set (auto-increment will handle them)
    delete productData._id;
    delete productData.id;
    
    // Ensure required fields have defaults
    if (!productData.name || !productData.name.trim()) {
      return res.status(400).json({ message: 'Product name is required' });
    }
    if (productData.price === undefined || productData.price === null || productData.price === '') {
      return res.status(400).json({ message: 'Product price is required' });
    }
    
    // Set defaults for optional fields
    const priceValue = Number(productData.price);
    if (Number.isNaN(priceValue)) {
      return res.status(400).json({ message: 'Product price must be a valid number' });
    }
    productData.price = priceValue;
    productData.stock = Number(productData.stock) || 0;
    productData.sales_volume = Number(productData.sales_volume) || 0;
    productData.sort_order = Number(productData.sort_order) || 0;
    productData.status = productData.status || 'on';
    
    // Handle picture_url - reject data URIs, only accept GridFS URLs or external URLs
    if (productData.picture_url) {
      let pictureUrl = String(productData.picture_url).trim();
      // Reject data URIs - they should be uploaded to GridFS first
      if (pictureUrl.startsWith('data:')) {
        console.warn('Data URI detected in picture_url - rejecting. Image must be uploaded first via /upload-image endpoint.');
        productData.picture_url = ''; // Clear it - user needs to upload the image first
      } else {
        productData.picture_url = pictureUrl;
      }
    } else {
      productData.picture_url = '';
    }
    
    // Validate category if provided
    if (productData.category !== null && productData.category !== undefined && productData.category !== '') {
      const categoryId = Number(productData.category);
      if (!Number.isNaN(categoryId) && categoryId > 0) {
        // Verify category exists - try both _id and id field
        const categoryExists = await ProductType.findOne({
          $or: [
            { _id: categoryId },
            { id: categoryId }
          ]
        });
        if (!categoryExists) {
          console.warn(`Category ${categoryId} not found, setting to null`);
          productData.category = null;
        } else {
          productData.category = categoryExists._id; // Use the actual _id
        }
      } else {
        productData.category = null;
      }
    } else {
      productData.category = null;
    }
    
    // Remove any undefined fields to avoid validation issues
    Object.keys(productData).forEach(key => {
      if (productData[key] === undefined) {
        delete productData[key];
      }
    });
    
    console.log('Product data before save (cleaned):', JSON.stringify(productData, null, 2));
    
    const product = new Product(productData);
    
    try {
      await product.save();
    } catch (saveError) {
      console.error('Error during product.save():', saveError);
      console.error('Product data that failed:', JSON.stringify(productData, null, 2));
      throw saveError;
    }
    
    // Auto-generate product_id and SKU after _id is set by auto-increment
    const updates = {};
    if (!product.product_id && product._id) {
      updates.product_id = `PROD${String(product._id).padStart(6, '0')}`;
    }
    if (!product.sku && product._id) {
      updates.sku = `SKU-${String(product._id).padStart(4, '0')}`;
    }
    
    // Update product with generated product_id and sku if needed
    if (Object.keys(updates).length > 0) {
      await Product.findByIdAndUpdate(product._id, { $set: updates });
      // Reload product to get updated values
      const updatedProduct = await Product.findById(product._id);
      if (updatedProduct) {
        product.product_id = updatedProduct.product_id;
        product.sku = updatedProduct.sku;
      }
    }
    
    console.log('Product created successfully:', product._id, product.id, product.name, 'product_id:', product.product_id, 'sku:', product.sku);
    
    // Reload product to ensure we have all fields including generated ones
    const savedProduct = await Product.findById(product._id);
    if (!savedProduct) {
      return res.status(500).json({ message: 'Failed to retrieve created product' });
    }
    
    // Get product types for category name lookup
    const productTypes = await ProductType.find({}).lean();
    const categoryMap = new Map();
    productTypes.forEach(type => {
      categoryMap.set(type._id, type.name);
      categoryMap.set(type.id, type.name);
    });
    const categoryId = savedProduct.category;
    const categoryName = categoryId ? categoryMap.get(categoryId) || null : null;
    
    // Normalize response for frontend
    const normalizedProduct = {
      ...savedProduct.toObject(),
      id: String(savedProduct.id || savedProduct._id || ''),
      _id: String(savedProduct._id || savedProduct.id || ''),
      sortOrder: savedProduct.sort_order || 0,
      salesVolume: savedProduct.sales_volume || 0,
      pictureUrl: savedProduct.picture_url || '',
      addTime: savedProduct.add_time ? new Date(savedProduct.add_time).toISOString() : '',
      categoryName: categoryName,
    };
    
    res.status(201).json(normalizedProduct);
  } catch (error) {
    console.error('Error creating product:', error);
    console.error('Error name:', error.name);
    console.error('Error message:', error.message);
    console.error('Error code:', error.code);
    console.error('Error details:', error.stack);
    
    // Provide more specific error messages
    let errorMessage = 'Failed to create product';
    if (error.name === 'ValidationError') {
      errorMessage = `Validation error: ${error.message}`;
    } else if (error.name === 'MongoServerError' && error.code === 11000) {
      errorMessage = 'Duplicate product ID or product_id. Please try again.';
    } else if (error.message) {
      errorMessage = error.message;
    }
    
    res.status(400).json({ 
      message: errorMessage,
      error: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  }
});

router.put('/list/:id', async (req, res) => {
  try {
    const idParam = req.params.id;
    console.log('PUT /list/:id - idParam:', idParam, 'body:', JSON.stringify(req.body, null, 2));
    let product;
    
    // Try finding by numeric _id (Int32) first
      const numericId = Number(idParam);
      if (!Number.isNaN(numericId)) {
        product = await Product.findById(numericId);
      console.log('Found by _id:', product ? `yes (${product._id})` : 'no');
    }
    
    // If not found by _id, try by id field
    if (!product && !Number.isNaN(numericId)) {
      product = await Product.findOne({ id: numericId });
      console.log('Found by id field:', product ? `yes (${product.id})` : 'no');
    }
    
    // If still not found, try by product_id (String) for legacy support
    if (!product) {
    product = await Product.findOne({ product_id: idParam });
      console.log('Found by product_id:', product ? `yes (${product.product_id})` : 'no');
    }
    
    if (!product) {
      console.log('Product not found for id:', idParam);
      return res.status(404).json({ message: 'Product not found' });
    }
    
    console.log('Product found - _id:', product._id, 'id:', product.id, 'name:', product.name);
    
    // Build update object from request body (support both camelCase and snake_case)
    const updateData = {};
    
    if (req.body.name !== undefined) {
      updateData.name = String(req.body.name).trim();
      console.log('Will update name:', updateData.name);
    }
    if (req.body.price !== undefined) {
      updateData.price = Number(req.body.price) || 0;
      console.log('Will update price:', updateData.price);
    }
    if (req.body.stock !== undefined) {
      updateData.stock = Number(req.body.stock) || 0;
      console.log('Will update stock:', updateData.stock);
    }
    if (req.body.category !== undefined) {
      updateData.category = String(req.body.category).trim();
      console.log('Will update category:', updateData.category);
    }
    if (req.body.sku !== undefined) {
      updateData.sku = String(req.body.sku).trim();
      console.log('Will update sku:', updateData.sku);
    }
    if (req.body.status !== undefined) {
      updateData.status = req.body.status;
      console.log('Will update status:', updateData.status);
    }
    if (req.body.sort_order !== undefined || req.body.sortOrder !== undefined) {
      updateData.sort_order = Number(req.body.sort_order !== undefined ? req.body.sort_order : req.body.sortOrder) || 0;
      console.log('Will update sort_order:', updateData.sort_order);
    }
    if (req.body.picture_url !== undefined || req.body.pictureUrl !== undefined) {
      updateData.picture_url = String(req.body.picture_url !== undefined ? req.body.picture_url : req.body.pictureUrl).trim();
      console.log('Will update picture_url:', updateData.picture_url);
    }
    if (req.body.sales_volume !== undefined || req.body.salesVolume !== undefined) {
      updateData.sales_volume = Number(req.body.sales_volume !== undefined ? req.body.sales_volume : req.body.salesVolume) || 0;
      console.log('Will update sales_volume:', updateData.sales_volume);
    }
    
    updateData.updated_at = new Date();
    
    console.log('Update data:', JSON.stringify(updateData, null, 2));
    
    // Use findByIdAndUpdate for more reliable updates
    const savedProduct = await Product.findByIdAndUpdate(
      product._id,
      { $set: updateData },
      { new: true, runValidators: true }
    );
    
    if (!savedProduct) {
      console.log('Failed to update product');
      return res.status(500).json({ message: 'Failed to update product' });
    }
    
    console.log('Product saved successfully:', savedProduct._id, savedProduct.name, savedProduct.price);
    
    // Normalize response for frontend
    const normalizedProduct = {
      ...savedProduct.toObject(),
      id: String(savedProduct.id || savedProduct._id || ''),
      _id: String(savedProduct._id || savedProduct.id || ''),
      sortOrder: savedProduct.sort_order || 0,
      salesVolume: savedProduct.sales_volume || 0,
      pictureUrl: savedProduct.picture_url || '',
      addTime: savedProduct.add_time ? new Date(savedProduct.add_time).toISOString() : '',
    };
    
    console.log('Sending normalized response:', normalizedProduct.id, normalizedProduct.name);
    res.json(normalizedProduct);
  } catch (error) {
    console.error('Error updating product:', error);
    console.error('Error stack:', error.stack);
    res.status(400).json({ message: error.message || 'Failed to update product' });
  }
});

router.delete('/list/:id', async (req, res) => {
  try {
    const idParam = req.params.id;
    let product;
    
    // Try product_id (String) for legacy IDs
    product = await Product.findOne({ product_id: idParam });
    
    // Then try numeric _id (Int32)
    if (!product) {
      const numericId = Number(idParam);
      if (!Number.isNaN(numericId)) {
        product = await Product.findById(numericId);
      }
    }
    
    if (!product) return res.status(404).json({ message: 'Product not found' });
    
    await product.deleteOne();
    res.json({ message: 'Product deleted' });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// Format date time helper
const formatDateTime = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const seconds = String(date.getSeconds()).padStart(2, '0');
  return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
};

// Reset and seed product types data
const resetProductTypesData = async () => {
  try {
    // Delete all existing data
    await ProductType.deleteMany({});
    
    // Reset the counters to start from 2000 (so next will be 2001)
    const Counter = mongoose.model('Counter');
    await Counter.findByIdAndUpdate(
      'producttype__id',
      { seq: 2000 },
      { upsert: true, setDefaultsOnInsert: true }
    );
    await Counter.findByIdAndUpdate(
      'producttype_id',
      { seq: 2000 },
      { upsert: true, setDefaultsOnInsert: true }
    );

    const now = new Date();
    const sampleProductTypes = [
      {
        name: 'digital package',
        commission_multiple: 1.00,
        change_time: '2025-01-19 21:41:07',
        created_at: new Date('2025-01-19T21:41:07'),
      },
      {
        name: 'digital package',
        commission_multiple: 0.50,
        change_time: '2025-01-19 21:41:13',
        created_at: new Date('2025-01-19T21:41:13'),
      },
      {
        name: 'Maximize package',
        commission_multiple: 1.00,
        change_time: '2024-05-30 23:07:11',
        created_at: new Date('2024-05-30T23:07:11'),
      },
      {
        name: 'Premium package',
        commission_multiple: 1.50,
        change_time: formatDateTime(now),
        created_at: now,
      },
      {
        name: 'Standard package',
        commission_multiple: 0.75,
        change_time: formatDateTime(now),
        created_at: now,
      },
      {
        name: 'Basic package',
        commission_multiple: 0.25,
        change_time: formatDateTime(now),
        created_at: now,
      },
    ];

    // Use save() so auto-increment middleware runs for numeric _id / id fields
    for (const data of sampleProductTypes) {
      const doc = new ProductType(data);
      await doc.save();
    }

    console.log('Product types data reset and seeded successfully with Int32 id starting from 2001');
  } catch (error) {
    console.error('Error resetting product types data:', error);
    throw error;
  }
};

// Ensure sample product types data (only seed if collection is empty)
const ensureSampleProductTypes = async (forceReset = false) => {
  if (forceReset) {
    await resetProductTypesData();
    return;
  }
  const existingCount = await ProductType.estimatedDocumentCount();
  if (existingCount === 0) {
    await resetProductTypesData();
  }
};

// Product Type Routes
// Delete all products data
router.delete('/list/all', async (req, res) => {
  try {
    const result = await Product.deleteMany({});
    console.log(`Deleted ${result.deletedCount} products from database`);
    
    // Reset the counter
    const Counter = mongoose.model('Counter');
    await Counter.findByIdAndUpdate(
      'product_id',
      { seq: 2000 },
      { upsert: true, setDefaultsOnInsert: true }
    );
    
    res.json({ 
      message: `Successfully deleted ${result.deletedCount} products from database`,
      deletedCount: result.deletedCount 
    });
  } catch (error) {
    console.error('Error deleting all products:', error);
    res.status(500).json({ message: error.message || 'Failed to delete products' });
  }
});

router.get('/type', async (req, res) => {
  try {
    // Check if reset is requested
    const forceReset = req.query.reset === 'true';
    
    // Ensure sample data exists (reset if requested)
    await ensureSampleProductTypes(forceReset);
    
    const { page = 1, limit = 10, reset, ...filters } = req.query;
    const query = {};
    
    if (filters.id) {
      applyAutoIdFilter(query, 'id', filters.id);
    }
    if (filters.name) query.name = new RegExp(filters.name, 'i');
    
    const numericLimit = parseInt(limit, 10) || 10;
    const numericPage = parseInt(page, 10) || 1;
    
    const productTypes = await ProductType.find(query)
      .limit(numericLimit)
      .skip((numericPage - 1) * numericLimit)
      .sort({ id: -1 })
      .lean();
    
    const total = await ProductType.countDocuments(query);
    
    // Return data matching database structure
    const normalizedProductTypes = productTypes.map((type) => ({
      id: type.id || (type._id ? String(type._id) : '-'),
      _id: type._id || type.id || '-',
      name: type.name || '',
      commission_multiple: type.commission_multiple || 0,
      display_position: type.display_position || '',
      product_count: type.product_count !== undefined ? type.product_count : 0,
      status: type.status || 'visible',
      change_time: type.change_time || '',
      created_at: type.created_at ? new Date(type.created_at).toISOString() : '',
      updated_at: type.updated_at ? new Date(type.updated_at).toISOString() : '',
    }));
    
    res.json({
      data: normalizedProductTypes,
      totalPages: Math.ceil(total / numericLimit),
      currentPage: numericPage,
      total
    });
  } catch (error) {
    console.error('Error loading product types:', error);
    res.status(500).json({ message: error.message });
  }
});

router.post('/type', async (req, res) => {
  try {
    const formatDateTime = (date) => {
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      const hours = String(date.getHours()).padStart(2, '0');
      const minutes = String(date.getMinutes()).padStart(2, '0');
      const seconds = String(date.getSeconds()).padStart(2, '0');
      return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
    };

    const productTypeData = {
      name: req.body.name ? String(req.body.name).trim() : '',
      commission_multiple: req.body.commissionMultiple !== undefined 
        ? Number(req.body.commissionMultiple) 
        : (req.body.commission_multiple !== undefined 
          ? Number(req.body.commission_multiple) 
          : 1.00),
      display_position: req.body.display_position !== undefined ? String(req.body.display_position).trim() : '',
      product_count: req.body.product_count !== undefined ? Number(req.body.product_count) : 0,
      status: req.body.status || 'visible',
      change_time: req.body.changeTime || req.body.change_time || formatDateTime(new Date()),
    };

    if (!productTypeData.name) {
      return res.status(400).json({ message: 'Name is required' });
    }

    const productType = new ProductType(productTypeData);
    await productType.save();
    
    const normalizedProductType = {
      ...productType.toObject(),
      id: productType.id || (productType._id ? String(productType._id) : '-'),
      commissionMultiple: productType.commission_multiple || 0,
      changeTime: productType.change_time || '',
    };
    
    res.status(201).json(normalizedProductType);
  } catch (error) {
    console.error('Error creating product type:', error);
    res.status(400).json({ message: error.message });
  }
});

router.put('/type/:id', async (req, res) => {
  try {
    const idParam = req.params.id;
    let productType;
    
    // Try finding by id (Number) first
    const numericId = Number(idParam);
    if (!isNaN(numericId)) {
      productType = await ProductType.findOne({ id: numericId });
    }
    
    // If not found by id, try by _id
    if (!productType && !isNaN(numericId)) {
      productType = await ProductType.findById(numericId);
    }
    
    // If still not found, try by string _id (ObjectId)
    if (!productType) {
      try {
        productType = await ProductType.findById(idParam);
      } catch (e) {
        // Ignore cast errors
      }
    }
    
    if (!productType) return res.status(404).json({ message: 'Product type not found' });
    
    const formatDateTime = (date) => {
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      const hours = String(date.getHours()).padStart(2, '0');
      const minutes = String(date.getMinutes()).padStart(2, '0');
      const seconds = String(date.getSeconds()).padStart(2, '0');
      return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
    };

    // Get update values from request body
    const rawName = req.body.name;
    const rawCommissionMultiple = req.body.commissionMultiple !== undefined 
      ? req.body.commissionMultiple 
      : req.body.commission_multiple;
    const rawDisplayPosition = req.body.display_position;
    const rawProductCount = req.body.product_count;
    const rawStatus = req.body.status;
    const rawChangeTime = req.body.changeTime || req.body.change_time;
    
    // Update fields only if provided
    if (rawName !== undefined) {
      const trimmedName = String(rawName).trim();
      if (!trimmedName) {
        return res.status(400).json({ message: 'Name cannot be empty' });
      }
      productType.name = trimmedName;
    }
    if (rawCommissionMultiple !== undefined) {
      productType.commission_multiple = Number(rawCommissionMultiple) || 0;
    }
    if (rawDisplayPosition !== undefined) {
      productType.display_position = String(rawDisplayPosition).trim();
    }
    if (rawProductCount !== undefined) {
      productType.product_count = Number(rawProductCount) || 0;
    }
    if (rawStatus !== undefined) {
      productType.status = String(rawStatus);
    }
    if (rawChangeTime !== undefined) {
      productType.change_time = String(rawChangeTime).trim();
    } else {
      productType.change_time = formatDateTime(new Date());
    }
    
    productType.updated_at = new Date();
    await productType.save();
    
    // Normalize response
    const normalizedProductType = {
      ...productType.toObject(),
      id: productType.id || (productType._id ? String(productType._id) : '-'),
      commissionMultiple: productType.commission_multiple || 0,
      changeTime: productType.change_time || '',
    };
    
    res.json(normalizedProductType);
  } catch (error) {
    console.error('Error updating product type:', error);
    res.status(400).json({ message: error.message });
  }
});

router.delete('/type/:id', async (req, res) => {
  try {
    const idParam = req.params.id;
    let productType;
    
    // Try finding by id (Number) first
    const numericId = Number(idParam);
    if (!isNaN(numericId)) {
      productType = await ProductType.findOne({ id: numericId });
    }
    
    // If not found by id, try by _id
    if (!productType && !isNaN(numericId)) {
      productType = await ProductType.findById(numericId);
    }
    
    // If still not found, try by string _id (ObjectId)
    if (!productType) {
      try {
        productType = await ProductType.findById(idParam);
      } catch (e) {
        // Ignore cast errors
      }
    }
    
    if (!productType) return res.status(404).json({ message: 'Product type not found' });
    
    await productType.deleteOne();
    res.json({ message: 'Product type deleted' });
  } catch (error) {
    console.error('Error deleting product type:', error);
    res.status(400).json({ message: error.message });
  }
});

// Delete all product types
router.delete('/type', async (req, res) => {
  try {
    const deleteResult = await ProductType.deleteMany({});
    const deletedCount = deleteResult.deletedCount || 0;
    
    console.log(`Deleted ${deletedCount} product type(s) from database`);
    
    res.json({ 
      message: `Successfully deleted ${deletedCount} product type(s)`,
      deletedCount: deletedCount
    });
  } catch (error) {
    console.error('Error deleting all product types:', error);
    res.status(500).json({ message: error.message });
  }
});

// Configure multer to store files in memory (for GridFS)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
  fileFilter: (req, file, cb) => {
    // Accept only image files
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed'));
    }
  }
});

// Upload image to GridFS
router.post('/upload-image', upload.single('image'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'No image file provided' });
    }

    console.log('Uploading image to GridFS:', {
      filename: req.file.originalname,
      size: req.file.size,
      mimetype: req.file.mimetype
    });

    // Upload to GridFS
    const fileId = await uploadToGridFS(
      req.file.buffer,
      req.file.originalname,
      req.file.mimetype
    );

    // Return the GridFS file ID as the URL (relative path, frontend will prepend API base URL)
    const imageUrl = `/api/products/image/${fileId}`;

    console.log('Image uploaded successfully to GridFS:', fileId);

    res.json({
      success: true,
      message: 'Image uploaded successfully',
      url: imageUrl,
      path: imageUrl,
      imageUrl: imageUrl,
      fileId: fileId
    });
  } catch (error) {
    console.error('Error uploading image to GridFS:', error);
    res.status(500).json({ 
      message: error.message || 'Failed to process image upload' 
    });
  }
});

// Serve images from GridFS (public route, no authentication required for image display)
router.get('/image/:fileId', async (req, res) => {
  try {
    const { fileId } = req.params;
    
    if (!fileId || !mongoose.Types.ObjectId.isValid(fileId)) {
      return res.status(400).json({ message: 'Invalid file ID' });
    }

    const { stream, metadata } = await getFileFromGridFS(fileId);
    
    // Set appropriate headers
    res.set({
      'Content-Type': metadata.contentType || 'image/jpeg',
      'Content-Length': metadata.length,
      'Cache-Control': 'public, max-age=31536000' // Cache for 1 year
    });

    // Pipe the file stream to response
    stream.pipe(res);

    stream.on('error', (error) => {
      console.error('Error streaming file from GridFS:', error);
      if (!res.headersSent) {
        res.status(500).json({ message: 'Error streaming file' });
      }
    });
  } catch (error) {
    console.error('Error serving image from GridFS:', error);
    res.status(404).json({ message: 'Image not found' });
  }
});

// Delete image from GridFS
router.delete('/image/:fileId', async (req, res) => {
  try {
    const { fileId } = req.params;
    
    if (!fileId || !mongoose.Types.ObjectId.isValid(fileId)) {
      return res.status(400).json({ message: 'Invalid file ID' });
    }

    await deleteFileFromGridFS(fileId);
    
    console.log('Image deleted from GridFS:', fileId);
    res.json({ success: true, message: 'Image deleted successfully' });
  } catch (error) {
    console.error('Error deleting image from GridFS:', error);
    res.status(500).json({ message: error.message || 'Failed to delete image' });
  }
});

// Ensure sample limited time items data
const ensureSampleLimitedTimeItems = async () => {
  const existingCount = await LimitedTimeItem.estimatedDocumentCount();
  if (existingCount > 0) return;

  const now = new Date();
  const sampleItems = [
    {
      name: 'Premium Tripod Flash Deal',
      price: 299,
      limit_per_user: 1,
      sold: 280,
      start_time: new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000), // 5 days ago
      end_time: new Date(now.getTime() + 5 * 24 * 60 * 60 * 1000), // 5 days from now
      status: 'on',
      created_at: new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000),
    },
    {
      name: 'Noise Cancelling Upgrade',
      price: 499,
      limit_per_user: 2,
      sold: 189,
      start_time: new Date(now.getTime() - 20 * 24 * 60 * 60 * 1000), // 20 days ago
      end_time: new Date(now.getTime() - 18 * 24 * 60 * 60 * 1000), // 18 days ago
      status: 'off',
      created_at: new Date(now.getTime() - 20 * 24 * 60 * 60 * 1000),
    },
    {
      name: 'Wireless Charger Special',
      price: 199,
      limit_per_user: 3,
      sold: 450,
      start_time: new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000), // 2 days ago
      end_time: new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000), // 3 days from now
      status: 'on',
      created_at: new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000),
    },
  ];

  // Use save() so auto-increment middleware runs for numeric _id / id fields
  for (const data of sampleItems) {
    const item = new LimitedTimeItem(data);
    await item.save();
  }
};

// Limited Time Items Routes
router.get('/limited-time-item', async (req, res) => {
  try {
    // Ensure sample data exists
    await ensureSampleLimitedTimeItems();
    
    const { page = 1, limit = 10, ...filters } = req.query;
    const query = {};
    
    if (filters.id) {
      applyAutoIdFilter(query, 'id', filters.id);
    }
    if (filters.name) query.name = new RegExp(filters.name, 'i');
    if (filters.status) query.status = filters.status;
    
    // Time period filtering
    if (filters.start_time || filters.end_time) {
      query.start_time = {};
      if (filters.start_time) {
        query.start_time.$gte = new Date(filters.start_time);
      }
      if (filters.end_time) {
        const endDate = new Date(filters.end_time);
        endDate.setHours(23, 59, 59, 999);
        query.start_time.$lte = endDate;
      }
    }
    
    // Also filter by end_time if provided
    if (filters.end_time) {
      if (!query.end_time) query.end_time = {};
      query.end_time.$lte = new Date(filters.end_time);
    }
    
    const numericLimit = parseInt(limit, 10) || 10;
    const numericPage = parseInt(page, 10) || 1;
    
    const items = await LimitedTimeItem.find(query)
      .limit(numericLimit)
      .skip((numericPage - 1) * numericLimit)
      .sort({ id: -1 })
      .lean();
    
    const total = await LimitedTimeItem.countDocuments(query);
    
    const normalizedItems = items.map((item) => ({
      ...item,
      id: item.id || (item._id ? String(item._id) : '-'),
      limitPerUser: item.limit_per_user || 1,
      limit_per_user: item.limit_per_user || 1,
      sold: item.sold || 0,
      startTime: item.start_time ? new Date(item.start_time).toISOString() : '',
      start_time: item.start_time ? new Date(item.start_time).toISOString() : '',
      endTime: item.end_time ? new Date(item.end_time).toISOString() : '',
      end_time: item.end_time ? new Date(item.end_time).toISOString() : '',
      pictureUrl: item.picture_url || '',
      picture_url: item.picture_url || '',
      createdAt: item.created_at ? new Date(item.created_at).toISOString() : '',
      created_at: item.created_at ? new Date(item.created_at).toISOString() : '',
    }));
    
    res.json({
      data: normalizedItems || [],
      totalPages: Math.ceil(total / numericLimit),
      currentPage: numericPage,
      total: total || 0
    });
  } catch (error) {
    console.error('Error fetching limited time items:', error);
    res.status(500).json({ 
      message: error.message || 'Failed to fetch limited time items',
      error: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  }
});

router.post('/limited-time-item', async (req, res) => {
  try {
    const itemData = {
      ...req.body,
      start_time: req.body.start_time ? new Date(req.body.start_time) : undefined,
      end_time: req.body.end_time ? new Date(req.body.end_time) : undefined,
    };
    const item = new LimitedTimeItem(itemData);
    await item.save();
    
    const normalizedItem = {
      ...item.toObject(),
      id: item.id || (item._id ? String(item._id) : '-'),
      limitPerUser: item.limit_per_user || 1,
      startTime: item.start_time ? new Date(item.start_time).toISOString() : '',
      endTime: item.end_time ? new Date(item.end_time).toISOString() : '',
      pictureUrl: item.picture_url || '',
    };
    
    res.status(201).json(normalizedItem);
  } catch (error) {
    console.error('Error creating limited time item:', error);
    res.status(400).json({ message: error.message });
  }
});

router.put('/limited-time-item/:id', async (req, res) => {
  try {
    const idParam = req.params.id;
    let item;

    const numericId = Number(idParam);
    if (!isNaN(numericId)) {
      item = await LimitedTimeItem.findOne({ id: numericId });
    }

    if (!item && !isNaN(numericId)) {
      item = await LimitedTimeItem.findById(numericId);
    }
    
    if (!item) {
      try {
      item = await LimitedTimeItem.findById(idParam);
      } catch (e) {
        // Ignore cast errors
      }
    }

    if (!item) return res.status(404).json({ message: 'Limited time item not found' });

    // Update fields
    if (req.body.name !== undefined) item.name = String(req.body.name).trim();
    if (req.body.price !== undefined) item.price = Number(req.body.price) || 0;
    if (req.body.limit_per_user !== undefined || req.body.limitPerUser !== undefined) {
      item.limit_per_user = Number(req.body.limit_per_user || req.body.limitPerUser) || 1;
    }
    if (req.body.start_time !== undefined || req.body.startTime !== undefined) {
      item.start_time = new Date(req.body.start_time || req.body.startTime);
    }
    if (req.body.end_time !== undefined || req.body.endTime !== undefined) {
      item.end_time = new Date(req.body.end_time || req.body.endTime);
    }
    if (req.body.status !== undefined) item.status = req.body.status;
    if (req.body.picture_url !== undefined || req.body.pictureUrl !== undefined) {
      item.picture_url = String(req.body.picture_url || req.body.pictureUrl).trim();
    }
    
    item.updated_at = new Date();
    await item.save();

    const normalizedItem = {
      ...item.toObject(),
      id: item.id || (item._id ? String(item._id) : '-'),
      limitPerUser: item.limit_per_user || 1,
      startTime: item.start_time ? new Date(item.start_time).toISOString() : '',
      endTime: item.end_time ? new Date(item.end_time).toISOString() : '',
      pictureUrl: item.picture_url || '',
    };

    res.json(normalizedItem);
  } catch (error) {
    console.error('Error updating limited time item:', error);
    res.status(400).json({ message: error.message });
  }
});

router.delete('/limited-time-item/:id', async (req, res) => {
  try {
    const idParam = req.params.id;
    let item;

    const numericId = Number(idParam);
    if (!isNaN(numericId)) {
      item = await LimitedTimeItem.findOne({ id: numericId });
    }
    
    if (!item && !isNaN(numericId)) {
      item = await LimitedTimeItem.findById(numericId);
    }
    
    if (!item) {
      try {
        item = await LimitedTimeItem.findById(idParam);
      } catch (e) {
        // Ignore cast errors
      }
    }
    
    if (!item) return res.status(404).json({ message: 'Limited time item not found' });
    
    await item.deleteOne();
    res.json({ message: 'Limited time item deleted' });
  } catch (error) {
    console.error('Error deleting limited time item:', error);
    res.status(400).json({ message: error.message });
  }
});

// Ensure sample packaged goods data
const ensureSamplePackagedGoods = async () => {
  const existingCount = await PackagedGood.estimatedDocumentCount();
  if (existingCount > 0) return;

  const now = new Date();
  const sampleGoods = [
    {
      quantity: 10,
      total_price: 299.99,
      name: 'Premium Starter Pack',
      included_items: 5,
      bundle_price: 249.99,
      reward_points: 100,
      sales: 45,
      status: 'on',
      created_at: new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000),
    },
    {
      quantity: 20,
      total_price: 499.99,
      name: 'Deluxe Bundle Pack',
      included_items: 10,
      bundle_price: 449.99,
      reward_points: 200,
      sales: 32,
      status: 'on',
      created_at: new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000),
    },
    {
      quantity: 15,
      total_price: 399.99,
      name: 'Standard Package',
      included_items: 7,
      bundle_price: 349.99,
      reward_points: 150,
      sales: 28,
      status: 'on',
      created_at: new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000),
    },
  ];

  // Use save() so auto-increment middleware runs for numeric _id / id fields
  for (const data of sampleGoods) {
    const good = new PackagedGood(data);
    await good.save();
    
    // Auto-generate packaging_id after _id is set
    if (!good.packaging_id && good._id) {
      good.packaging_id = `PACK${String(good._id).padStart(6, '0')}`;
      await PackagedGood.findByIdAndUpdate(good._id, { $set: { packaging_id: good.packaging_id } });
    }
  }

  console.log('Packaged goods data seeded successfully with Int32 id starting from 2001');
};

// Ensure sample commodity orders data
const ensureSampleCommodityOrders = async () => {
  const existingCount = await CommodityOrder.estimatedDocumentCount();
  if (existingCount > 0) return;

  const now = new Date();
  const sampleOrders = [
    {
      user_id: 'USER001',
      member_account: 'member001@example.com',
      price: 299.99,
      award: 50,
      extra_bonus_big_orders: 10,
      is_it_a_hit: 'yes',
      purchase_time: new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000),
      complete_time: new Date(now.getTime() - 4 * 24 * 60 * 60 * 1000),
      state: 'Settled',
      created_at: new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000),
    },
    {
      user_id: 'USER002',
      member_account: 'member002@example.com',
      price: 499.99,
      award: 100,
      extra_bonus_big_orders: 20,
      is_it_a_hit: 'no',
      purchase_time: new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000),
      complete_time: new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000),
      state: 'Settled',
      created_at: new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000),
    },
    {
      user_id: 'USER003',
      member_account: 'member003@example.com',
      price: 199.99,
      award: 30,
      extra_bonus_big_orders: 5,
      is_it_a_hit: 'yes',
      purchase_time: new Date(now.getTime() - 1 * 24 * 60 * 60 * 1000),
      state: 'Pending',
      created_at: new Date(now.getTime() - 1 * 24 * 60 * 60 * 1000),
    },
  ];

  // Use save() so auto-increment middleware runs for numeric _id / id fields
  for (const data of sampleOrders) {
    const order = new CommodityOrder(data);
    await order.save();
  }

  console.log('Commodity orders data seeded successfully with Int32 id starting from 2001');
};

// Packaged Goods Routes
router.get('/packaged-good', async (req, res) => {
  try {
    // Ensure sample data exists
    await ensureSamplePackagedGoods();
    
    const { page = 1, limit = 10, ...filters } = req.query;
    const query = {};
    
    if (filters.id) {
      applyAutoIdFilter(query, 'id', filters.id);
    }
    if (filters.min_price) {
      query.total_price = { ...query.total_price, $gte: Number(filters.min_price) };
    }
    if (filters.max_price) {
      query.total_price = { ...query.total_price, $lte: Number(filters.max_price) };
    }
    
    const numericLimit = parseInt(limit, 10) || 10;
    const numericPage = parseInt(page, 10) || 1;
    
    const goods = await PackagedGood.find(query)
      .limit(numericLimit)
      .skip((numericPage - 1) * numericLimit)
      .sort({ id: -1 })
      .lean();
    
    const total = await PackagedGood.countDocuments(query);
    
    const normalizedGoods = goods.map((good) => ({
      ...good,
      id: good.id || (good._id ? String(good._id) : '-'),
      quantity: good.quantity || 0,
      totalPrice: good.total_price || 0,
      total_price: good.total_price || 0,
      name: good.name || '',
      includedItems: good.included_items || 0,
      included_items: good.included_items || 0,
      bundlePrice: good.bundle_price || 0,
      bundle_price: good.bundle_price || 0,
      rewardPoints: good.reward_points || 0,
      reward_points: good.reward_points || 0,
      sales: good.sales || 0,
      status: good.status || 'on',
      createdAt: good.created_at ? new Date(good.created_at).toISOString() : '',
      created_at: good.created_at ? new Date(good.created_at).toISOString() : '',
    }));
    
    res.json({
      data: normalizedGoods || [],
      totalPages: Math.ceil(total / numericLimit),
      currentPage: numericPage,
      total: total || 0
    });
  } catch (error) {
    console.error('Error fetching packaged goods:', error);
    res.status(500).json({ 
      message: error.message || 'Failed to fetch packaged goods',
      error: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  }
});

router.post('/packaged-good', async (req, res) => {
  try {
    // Remove _id, id, packaging_id from body if present - they will be auto-generated
    const { _id, id, packaging_id, ...goodData } = req.body;
    
    // Explicitly ensure _id and id are not set (auto-increment will handle them)
    delete goodData._id;
    delete goodData.id;
    
    // Set defaults
    goodData.quantity = Number(goodData.quantity) || 0;
    goodData.total_price = Number(goodData.total_price) || 0;
    goodData.name = String(goodData.name || '').trim();
    
    const good = new PackagedGood(goodData);
    await good.save();
    
    // Auto-generate packaging_id after _id is set
    if (!good.packaging_id && good._id) {
      good.packaging_id = `PACK${String(good._id).padStart(6, '0')}`;
      await PackagedGood.findByIdAndUpdate(good._id, { $set: { packaging_id: good.packaging_id } });
    }
    
    const normalizedGood = {
      ...good.toObject(),
      id: String(good.id || good._id || ''),
      _id: String(good._id || good.id || ''),
      quantity: good.quantity || 0,
      totalPrice: good.total_price || 0,
      total_price: good.total_price || 0,
      name: good.name || '',
      packaging_id: good.packaging_id || '',
    };
    
    res.status(201).json(normalizedGood);
  } catch (error) {
    console.error('Error creating packaged good:', error);
    res.status(400).json({ message: error.message || 'Failed to create packaged good' });
  }
});

router.put('/packaged-good/:id', async (req, res) => {
  try {
    const idParam = req.params.id;
    let good;
    
    const numericId = Number(idParam);
    if (!isNaN(numericId)) {
      good = await PackagedGood.findOne({ id: numericId });
    }
    
    if (!good && !isNaN(numericId)) {
      good = await PackagedGood.findById(numericId);
    }
    
    if (!good) {
      try {
        good = await PackagedGood.findById(idParam);
      } catch (e) {
        // Ignore cast errors
      }
    }
    
    if (!good) return res.status(404).json({ message: 'Packaged good not found' });
    
    const updateData = {};
    if (req.body.name !== undefined) updateData.name = String(req.body.name).trim();
    if (req.body.quantity !== undefined) updateData.quantity = Number(req.body.quantity) || 0;
    if (req.body.total_price !== undefined) updateData.total_price = Number(req.body.total_price) || 0;
    if (req.body.status !== undefined) updateData.status = req.body.status;
    
    await PackagedGood.findByIdAndUpdate(good._id, { $set: updateData }, { new: true, runValidators: true });
    
    const updatedGood = await PackagedGood.findById(good._id);
    const normalizedGood = {
      ...updatedGood.toObject(),
      id: String(updatedGood.id || updatedGood._id || ''),
      _id: String(updatedGood._id || updatedGood.id || ''),
      quantity: updatedGood.quantity || 0,
      totalPrice: updatedGood.total_price || 0,
      total_price: updatedGood.total_price || 0,
    };
    
    res.json(normalizedGood);
  } catch (error) {
    console.error('Error updating packaged good:', error);
    res.status(400).json({ message: error.message });
  }
});

router.delete('/packaged-good/:id', async (req, res) => {
  try {
    const idParam = req.params.id;
    let good;
    
    const numericId = Number(idParam);
    if (!isNaN(numericId)) {
      good = await PackagedGood.findOne({ id: numericId });
    }
    
    if (!good && !isNaN(numericId)) {
      good = await PackagedGood.findById(numericId);
    }
    
    if (!good) {
      try {
        good = await PackagedGood.findById(idParam);
      } catch (e) {
        // Ignore cast errors
      }
    }
    
    if (!good) return res.status(404).json({ message: 'Packaged good not found' });
    
    await good.deleteOne();
    res.json({ message: 'Packaged good deleted' });
  } catch (error) {
    console.error('Error deleting packaged good:', error);
    res.status(400).json({ message: error.message });
  }
});

// Commodity Orders Routes
// This route accepts both admin and user tokens (for UserPlatform access)
router.get('/commodity-order', authenticateBoth, async (req, res) => {
  try {
    // Ensure sample data exists
    await ensureSampleCommodityOrders();
    const { page = 1, limit = 10, ...filters } = req.query;
    const query = {};
    
    // Filter by user_id from query parameter (sent from frontend)
    // Frontend gets user_id from localStorage user_data
    // user_id in CommodityOrder can be member_id (string like "0001") or user._id (number)
    // Also support filtering by member_account as fallback
    if (filters.user_id) {
      const userIdFilter = String(filters.user_id).trim();
      console.log('🔍 Filtering CommodityOrder by user_id:', userIdFilter);
      
      // Try both string match (for member_id like "0001") and numeric match (for user._id)
      const numericUserId = Number(userIdFilter);
      if (!isNaN(numericUserId) && userIdFilter !== '') {
        // If it's a number, try both string and numeric match
        // MongoDB will automatically AND this $or with other query conditions
        query.$or = [
          { user_id: userIdFilter }, // String match (e.g., "0001", "1")
          { user_id: numericUserId } // Numeric match (e.g., 1)
        ];
      } else if (userIdFilter !== '') {
        // If it's not a number, use string match only
        query.user_id = userIdFilter;
      }
      
      console.log('📋 Query filter after user_id:', JSON.stringify(query, null, 2));
    }
    
    // Fallback: If user is authenticated and no user_id filter, filter by their member_account
    // This helps when user_id format doesn't match
    if (!filters.user_id && req.userType === 'user' && req.user) {
      try {
        const member = await Member.findOne({ 
          $or: [
            { account_number: req.user.mobile_number },
            { _id: Number(req.user._id) || req.user._id }
          ]
        }).lean();
        
        if (member) {
          const memberId = String(member.member_id || member._id);
          console.log('🔄 Fallback: Using member_id from authenticated user:', memberId);
          
          const numericMemberId = Number(memberId);
          if (!isNaN(numericMemberId)) {
            if (query.$or) {
              // Combine with existing $or
              query.$or.push(
                { user_id: memberId },
                { user_id: numericMemberId }
              );
            } else {
              query.$or = [
                { user_id: memberId },
                { user_id: numericMemberId }
              ];
            }
          } else {
            if (query.$or) {
              query.$or.push({ user_id: memberId });
            } else {
              query.user_id = memberId;
            }
          }
          
          // Also try by member_account as additional fallback
          if (member.account_number) {
            if (query.$or) {
              query.$or.push({ member_account: member.account_number });
            } else {
              query.$or = [
                { user_id: query.user_id || { $exists: true } },
                { member_account: member.account_number }
              ];
              delete query.user_id;
            }
          }
        }
      } catch (err) {
        console.error('Error in fallback member lookup:', err);
      }
    }
    
    if (filters.id || filters.product_id) {
      applyAutoIdFilter(query, 'id', filters.id || filters.product_id);
    }
    // Support querying by ordernumber
    if (filters.ordernumber) {
      query.ordernumber = String(filters.ordernumber).trim();
    }
    if (filters.member_account) {
      query.member_account = new RegExp(filters.member_account, 'i');
    }
    if (filters.state) {
      query.state = filters.state;
    }
    if (filters.is_it_a_hit) {
      query.is_it_a_hit = filters.is_it_a_hit;
    }
    
    // Date filtering
    if (filters.start_date || filters.end_date) {
      query.purchase_time = {};
      if (filters.start_date) {
        query.purchase_time.$gte = new Date(filters.start_date);
      }
      if (filters.end_date) {
        const endDate = new Date(filters.end_date);
        endDate.setHours(23, 59, 59, 999);
        query.purchase_time.$lte = endDate;
      }
    }
    
    const numericLimit = parseInt(limit, 10) || 10;
    const numericPage = parseInt(page, 10) || 1;
    
    // If we have $or for user_id and other filters, we need to combine them properly
    // MongoDB requires $and when mixing $or with other conditions
    let finalQuery = query;
    if (query.$or && Object.keys(query).filter(k => k !== '$or').length > 0) {
      const otherConditions = {};
      Object.keys(query).forEach(key => {
        if (key !== '$or') {
          otherConditions[key] = query[key];
        }
      });
      finalQuery = {
        $and: [
          { $or: query.$or },
          otherConditions
        ]
      };
    }
    
    console.log('🔍 Final query for CommodityOrder:', JSON.stringify(finalQuery, null, 2));
    console.log('📋 Query keys:', Object.keys(finalQuery));
    
    const orders = await CommodityOrder.find(finalQuery)
      .limit(numericLimit)
      .skip((numericPage - 1) * numericLimit)
      .sort({ id: -1 })
      .lean();
    
    const total = await CommodityOrder.countDocuments(finalQuery);
    
    console.log(`📊 Found ${orders.length} orders (total: ${total}) for user_id filter: ${filters.user_id}`);
    
    // Debug: If no orders found, try alternative queries
    if (orders.length === 0 && filters.user_id) {
      console.log('⚠️ No orders found by user_id, trying diagnostic queries...');
      const userIdFilter = String(filters.user_id).trim();
      
      // Try exact string match
      const exactStringCount = await CommodityOrder.countDocuments({ user_id: userIdFilter });
      console.log(`  - Exact string match (user_id="${userIdFilter}"): ${exactStringCount} orders`);
      
      // Try numeric match
      const numericUserId = Number(userIdFilter);
      if (!isNaN(numericUserId)) {
        const exactNumericCount = await CommodityOrder.countDocuments({ user_id: numericUserId });
        console.log(`  - Exact numeric match (user_id=${numericUserId}): ${exactNumericCount} orders`);
      }
      
      // Try by member_account if available
      if (req.userType === 'user' && req.user?.mobile_number) {
        const memberAccountCount = await CommodityOrder.countDocuments({ 
          member_account: req.user.mobile_number 
        });
        console.log(`  - Member account match (member_account="${req.user.mobile_number}"): ${memberAccountCount} orders`);
      }
      
      // Check total orders in database
      const totalOrders = await CommodityOrder.countDocuments({});
      console.log(`  - Total orders in database: ${totalOrders}`);
      
      // Sample a few orders to see user_id format
      const sampleOrders = await CommodityOrder.find({}).limit(5).select('user_id member_account').lean();
      console.log('  - Sample user_id formats:', sampleOrders.map(o => ({ 
        user_id: o.user_id, 
        user_id_type: typeof o.user_id,
        member_account: o.member_account 
      })));
    }
    
    const normalizedOrders = orders.map((order) => ({
      ...order,
      id: order.id || (order._id ? String(order._id) : '-'),
      userId: order.user_id || '',
      user_id: order.user_id || '',
      memberAccount: order.member_account || '',
      member_account: order.member_account || '',
      price: order.price || 0,
      award: order.award || 0,
      extraBonusBigOrders: order.extra_bonus_big_orders || 0,
      extra_bonus_big_orders: order.extra_bonus_big_orders || 0,
      walletBalance: order.wallet_balance || 0,
      wallet_balance: order.wallet_balance || 0,
      isItAHit: order.is_it_a_hit || 'no',
      is_it_a_hit: order.is_it_a_hit || 'no',
      purchaseTime: order.purchase_time ? new Date(order.purchase_time).toISOString() : '',
      purchase_time: order.purchase_time ? new Date(order.purchase_time).toISOString() : '',
      completeTime: order.complete_time ? new Date(order.complete_time).toISOString() : '',
      complete_time: order.complete_time ? new Date(order.complete_time).toISOString() : '',
      state: order.state || 'Settled',
      ordernumber: order.ordernumber || '', // Include ordernumber in response
      productid: order.productid !== undefined && order.productid !== null ? order.productid : null, // Include productid in response (preserve 0 if it exists)
      createdAt: order.created_at ? new Date(order.created_at).toISOString() : '',
      created_at: order.created_at ? new Date(order.created_at).toISOString() : '',
    }));
    
    const response = {
      data: normalizedOrders || [],
      totalPages: Math.ceil(total / numericLimit),
      currentPage: numericPage,
      total: total || 0
    };
    
    console.log(`✅ Returning ${normalizedOrders.length} orders`);
    
    res.json(response);
  } catch (error) {
    console.error('Error fetching commodity orders:', error);
    res.status(500).json({ 
      message: error.message || 'Failed to fetch commodity orders',
      error: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  }
});

router.post('/commodity-order', async (req, res) => {
  try {
    // Remove _id, id from body if present - they will be auto-generated
    const { _id, id, ...orderData } = req.body;
    
    // Explicitly ensure _id and id are not set (auto-increment will handle them)
    delete orderData._id;
    delete orderData.id;
    
    // Set defaults and validation
    orderData.user_id = String(orderData.user_id || '').trim();
    orderData.member_account = String(orderData.member_account || '').trim();
    
    // Generate order number if not provided
    if (!orderData.ordernumber) {
      // Use complete_time if available, otherwise use purchase_time or current date
      const completeTime = orderData.complete_time 
        ? new Date(orderData.complete_time) 
        : (orderData.purchase_time ? new Date(orderData.purchase_time) : new Date());
      
      if (orderData.user_id) {
        // Get the count of orders for this user on this date to determine sequence
        const year = completeTime.getFullYear();
        const month = completeTime.getMonth();
        const day = completeTime.getDate();
        
        // Count existing orders for this user on this date (using complete_time)
        const startOfDay = new Date(year, month, day, 0, 0, 0, 0);
        const endOfDay = new Date(year, month, day, 23, 59, 59, 999);
        
        const existingCount = await CommodityOrder.countDocuments({
          user_id: orderData.user_id,
          complete_time: { $gte: startOfDay, $lte: endOfDay }
        });
        
        // Daily sequence starts from 1001
        const dailySequence = 1001 + existingCount;
        orderData.ordernumber = generateOrderNumber(completeTime, orderData.user_id, dailySequence);
      }
    }
    orderData.price = Number(orderData.price) || 0;
    orderData.award = Number(orderData.award) || 0;
    orderData.extra_bonus_big_orders = Number(orderData.extra_bonus_big_orders) || 0;
    orderData.is_it_a_hit = orderData.is_it_a_hit || 'no';
    orderData.state = orderData.state || 'Settled';
    // Handle productid - set to 2001 if not provided (one-time default)
    if (orderData.productid !== undefined) {
      const productIdNum = Number(orderData.productid);
      orderData.productid = !isNaN(productIdNum) ? productIdNum : 2001;
    } else {
      orderData.productid = 2001; // Default value
    }
    
    if (!orderData.user_id || !orderData.member_account) {
      return res.status(400).json({ message: 'User ID and Member Account are required' });
    }
    
    const order = new CommodityOrder(orderData);
    await order.save();
    
    const normalizedOrder = {
      ...order.toObject(),
      id: String(order.id || order._id || ''),
      _id: String(order._id || order.id || ''),
      userId: order.user_id || '',
      user_id: order.user_id || '',
      memberAccount: order.member_account || '',
      member_account: order.member_account || '',
      price: order.price || 0,
      award: order.award || 0,
      extraBonusBigOrders: order.extra_bonus_big_orders || 0,
      extra_bonus_big_orders: order.extra_bonus_big_orders || 0,
      walletBalance: order.wallet_balance || 0,
      wallet_balance: order.wallet_balance || 0,
      isItAHit: order.is_it_a_hit || 'no',
      is_it_a_hit: order.is_it_a_hit || 'no',
      purchaseTime: order.purchase_time ? new Date(order.purchase_time).toISOString() : '',
      purchase_time: order.purchase_time ? new Date(order.purchase_time).toISOString() : '',
      completeTime: order.complete_time ? new Date(order.complete_time).toISOString() : '',
      complete_time: order.complete_time ? new Date(order.complete_time).toISOString() : '',
      state: order.state || 'Settled',
      ordernumber: order.ordernumber || '', // Include ordernumber in response
      productid: order.productid || null, // Include productid in response
      createdAt: order.created_at ? new Date(order.created_at).toISOString() : '',
      created_at: order.created_at ? new Date(order.created_at).toISOString() : '',
    };
    
    res.status(201).json(normalizedOrder);
  } catch (error) {
    console.error('Error creating commodity order:', error);
    res.status(400).json({ message: error.message || 'Failed to create commodity order' });
  }
});

router.put('/commodity-order/:id', async (req, res) => {
  try {
    const idParam = req.params.id;
    let order;
    
    const numericId = Number(idParam);
    if (!isNaN(numericId)) {
      order = await CommodityOrder.findOne({ id: numericId });
    }
    
    if (!order && !isNaN(numericId)) {
      order = await CommodityOrder.findById(numericId);
    }
    
    if (!order) {
      try {
        order = await CommodityOrder.findById(idParam);
      } catch (e) {
        // Ignore cast errors
      }
    }
    
    if (!order) return res.status(404).json({ message: 'Commodity order not found' });
    
    const updateData = {};
    if (req.body.user_id !== undefined) updateData.user_id = String(req.body.user_id).trim();
    if (req.body.member_account !== undefined) updateData.member_account = String(req.body.member_account).trim();
    if (req.body.price !== undefined) updateData.price = Number(req.body.price) || 0;
    if (req.body.award !== undefined) updateData.award = Number(req.body.award) || 0;
    if (req.body.extra_bonus_big_orders !== undefined) updateData.extra_bonus_big_orders = Number(req.body.extra_bonus_big_orders) || 0;
    if (req.body.is_it_a_hit !== undefined) updateData.is_it_a_hit = req.body.is_it_a_hit;
    if (req.body.state !== undefined) updateData.state = req.body.state;
    if (req.body.complete_time !== undefined) updateData.complete_time = new Date(req.body.complete_time);
    if (req.body.purchase_time !== undefined) updateData.purchase_time = new Date(req.body.purchase_time);
    // Handle productid update
    if (req.body.productid !== undefined) {
      const productIdNum = Number(req.body.productid);
      updateData.productid = !isNaN(productIdNum) ? productIdNum : null;
    }
    
    // Handle ordernumber update
    if (req.body.ordernumber !== undefined) {
      updateData.ordernumber = String(req.body.ordernumber).trim();
    } else {
      // Regenerate ordernumber if complete_time or user_id changed
      const needsRegeneration = (req.body.complete_time !== undefined || req.body.user_id !== undefined);
      if (needsRegeneration) {
        const finalUserId = updateData.user_id || order.user_id;
        const finalCompleteTime = updateData.complete_time || order.complete_time || order.purchase_time || new Date();
        
        if (finalUserId) {
          const completeTime = new Date(finalCompleteTime);
          const year = completeTime.getFullYear();
          const month = completeTime.getMonth();
          const day = completeTime.getDate();
          
          // Count existing orders for this user on this date
          const startOfDay = new Date(year, month, day, 0, 0, 0, 0);
          const endOfDay = new Date(year, month, day, 23, 59, 59, 999);
          
          const existingCount = await CommodityOrder.countDocuments({
            user_id: finalUserId,
            complete_time: { $gte: startOfDay, $lte: endOfDay },
            _id: { $ne: order._id } // Exclude current order
          });
          
          const dailySequence = 1001 + existingCount;
          updateData.ordernumber = generateOrderNumber(completeTime, finalUserId, dailySequence);
        }
      }
    }
    
    await CommodityOrder.findByIdAndUpdate(order._id, { $set: updateData }, { new: true, runValidators: true });
    
    const updatedOrder = await CommodityOrder.findById(order._id);
    const normalizedOrder = {
      ...updatedOrder.toObject(),
      id: String(updatedOrder.id || updatedOrder._id || ''),
      _id: String(updatedOrder._id || updatedOrder.id || ''),
      userId: updatedOrder.user_id || '',
      user_id: updatedOrder.user_id || '',
      memberAccount: updatedOrder.member_account || '',
      member_account: updatedOrder.member_account || '',
      price: updatedOrder.price || 0,
      award: updatedOrder.award || 0,
      extraBonusBigOrders: updatedOrder.extra_bonus_big_orders || 0,
      extra_bonus_big_orders: updatedOrder.extra_bonus_big_orders || 0,
      walletBalance: updatedOrder.wallet_balance || 0,
      wallet_balance: updatedOrder.wallet_balance || 0,
      isItAHit: updatedOrder.is_it_a_hit || 'no',
      is_it_a_hit: updatedOrder.is_it_a_hit || 'no',
      purchaseTime: updatedOrder.purchase_time ? new Date(updatedOrder.purchase_time).toISOString() : '',
      purchase_time: updatedOrder.purchase_time ? new Date(updatedOrder.purchase_time).toISOString() : '',
      completeTime: updatedOrder.complete_time ? new Date(updatedOrder.complete_time).toISOString() : '',
      complete_time: updatedOrder.complete_time ? new Date(updatedOrder.complete_time).toISOString() : '',
      state: updatedOrder.state || 'Settled',
      ordernumber: updatedOrder.ordernumber || '', // Include ordernumber in response
      productid: updatedOrder.productid || null, // Include productid in response
      createdAt: updatedOrder.created_at ? new Date(updatedOrder.created_at).toISOString() : '',
      created_at: updatedOrder.created_at ? new Date(updatedOrder.created_at).toISOString() : '',
    };
    
    res.json(normalizedOrder);
  } catch (error) {
    console.error('Error updating commodity order:', error);
    res.status(400).json({ message: error.message });
  }
});

router.delete('/commodity-order/:id', async (req, res) => {
  try {
    const idParam = req.params.id;
    let order;
    
    const numericId = Number(idParam);
    if (!isNaN(numericId)) {
      order = await CommodityOrder.findOne({ id: numericId });
    }
    
    if (!order && !isNaN(numericId)) {
      order = await CommodityOrder.findById(numericId);
    }
    
    if (!order) {
      try {
        order = await CommodityOrder.findById(idParam);
      } catch (e) {
        // Ignore cast errors
      }
    }
    
    if (!order) return res.status(404).json({ message: 'Commodity order not found' });
    
    await order.deleteOne();
    res.json({ message: 'Commodity order deleted' });
  } catch (error) {
    console.error('Error deleting commodity order:', error);
    res.status(400).json({ message: error.message });
  }
});

// Get random product with category name for Digital Package modal
router.get('/random', async (req, res) => {
  try {
    // Get all active products
    const products = await Product.find({ status: 'on' }).lean();
    
    if (!products || products.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'No products found'
      });
    }

    // Shuffle products array
    const shuffled = products.sort(() => 0.5 - Math.random());
    const randomProduct = shuffled[0];

    // Get category name if category exists
    let categoryName = null;
    if (randomProduct.category) {
      const productType = await ProductType.findById(randomProduct.category).lean();
      if (productType) {
        categoryName = productType.name;
      }
    }

    // Generate order number (random for display)
    const orderNumber = `011488920251213${Math.floor(Math.random() * 1000000)}`;
    
    // Calculate commission (5% of price as example)
    const commission = (randomProduct.price * 0.05).toFixed(2);

    // Format response
    const response = {
      success: true,
      product: {
        id: randomProduct.id || randomProduct._id,
        name: randomProduct.name || '',
        price: randomProduct.price || 0,
        picture_url: randomProduct.picture_url || '',
        sales_volume: randomProduct.sales_volume || 0,
        category_id: randomProduct.category || null,
        category_name: categoryName || 'Digital Package',
      },
      order: {
        order_number: orderNumber,
        quantity: 1,
        total_price: randomProduct.price || 0,
        commission: parseFloat(commission),
      }
    };

    res.json(response);
  } catch (error) {
    console.error('Error fetching random product:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to fetch random product'
    });
  }
});

export default router;
