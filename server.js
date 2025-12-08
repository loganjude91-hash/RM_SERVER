import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import dotenv from 'dotenv';
import os from 'os';
import authRoutes from './routes/authRoutes.js';
import memberRoutes from './routes/memberRoutes.js';
import productRoutes from './routes/productRoutes.js';
import financialRoutes from './routes/financialRoutes.js';
import articleRoutes from './routes/articleRoutes.js';
import eventRoutes from './routes/eventRoutes.js';
import authorityRoutes from './routes/authorityRoutes.js';
import systemRoutes from './routes/systemRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';
import userRoutes from './routes/userRoutes.js';
import Administrator from './models/Administrator.js';
import { applyPassword } from './utils/password.js';
import couponManagementRoutes from './routes/couponManagementRoutes.js';
import rolemanagementRoutes from './routes/rolemanagementRoutes.js';
import operationrecordsRoutes from './routes/operationrecordsRoutes.js';
import homePageCarouselRoutes from './routes/homePageCarouselRoutes.js';
import bankManagementRoutes from './routes/bankManagementRoutes.js';
import customerServiceManagementRoutes from './routes/customerServiceManagementRoutes.js';
import configurationCenterRoutes from './routes/configurationCenterRoutes.js';

dotenv.config();

const app = express();

const DEFAULT_ADMINS = [
  {
    username: 'admin',
    password: 'any',
    uRole: 'Super Administrator',
    status: 'Enable'
  },
  {
    username: 'editor',
    password: 'any',
    uRole: 'Content Editor',
    status: 'Enable'
  }
];

const ensureDefaultAdministrators = async () => {
  try {
    for (const adminData of DEFAULT_ADMINS) {
      let admin = await Administrator.findOne({ username: adminData.username });

      if (!admin) {
        admin = new Administrator({
          username: adminData.username,
          uRole: adminData.uRole,
          status: adminData.status,
          add_time: new Date(),
          last_modified: new Date()
        });
        applyPassword(admin, adminData.password);
        await admin.save();
        console.log(`✅ Created default administrator "${adminData.username}"`);
        continue;
      }

      const updates = [];
      const passwordMatches = admin.comparePassword
        ? admin.comparePassword(adminData.password)
        : false;

      if (!passwordMatches) {
        applyPassword(admin, adminData.password);
        updates.push('password');
      }

      if (admin.uRole !== adminData.uRole) {
        admin.uRole = adminData.uRole;
        updates.push('role');
      }

      if (admin.status !== adminData.status) {
        admin.status = adminData.status;
        updates.push('status');
      }

      if (updates.length > 0) {
        admin.last_modified = new Date();
        await admin.save();
        console.log(`🔄 Synchronized ${updates.join(', ')} for "${adminData.username}"`);
      } else {
        console.log(`ℹ️  Default administrator "${adminData.username}" is up to date`);
      }
    }
  } catch (error) {
    console.error('❌ Failed to ensure default administrators:', error);
  }
};

// Middleware
const resolveAllowedOrigins = () => {
  if (process.env.ALLOWED_ORIGINS) {
    return process.env.ALLOWED_ORIGINS.split(',').map(origin => origin.trim()).filter(Boolean);
  }

  const defaults = new Set([
    'http://localhost:5173',
    'https://localhost:5173',
    'http://127.0.0.1:5173',
    'http://localhost:4173',
    'https://localhost:4173',
    'http://127.0.0.1:4173',
    'http://localhost:4174',
    'https://localhost:4174',
    'http://127.0.0.1:4174',
    'http://localhost:4175',
    'https://localhost:4175',
    'http://127.0.0.1:4175',
    'http://localhost:5174',
    'https://localhost:5174',
    'http://127.0.0.1:5174'
  ]);

  const interfaces = os.networkInterfaces();
  Object.values(interfaces).forEach(details => {
    (details || []).forEach(detail => {
      if (detail && detail.family === 'IPv4' && !detail.internal && detail.address) {
        defaults.add(`http://${detail.address}:5173`);
        defaults.add(`http://${detail.address}:4173`);
      }
    });
  });

  return Array.from(defaults);
};

const allowedOrigins = resolveAllowedOrigins();

app.use(cors({
  origin: (origin, callback) => {
    if (!origin) {
      return callback(null, true);
    }

    if (allowedOrigins.includes(origin)) {
      return callback(null, true);
    }

    console.warn(`CORS blocked request from origin: ${origin}`);
    return callback(new Error('Not allowed by CORS'));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));
// Increase payload size limit to handle image uploads (50MB)
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// MongoDB connection
// Keep default DB aligned with seed script so local auth credentials exist
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/RatingAdmin';

// Enhanced MongoDB connection with retry logic and fallback to local
const connectMongoDB = async (retries = 3, delay = 2000) => {
  const uris = [
    MONGODB_URI, // Try configured URI first
    'mongodb://localhost:27017/RatingAdmin', // Fallback to local MongoDB
    'mongodb://127.0.0.1:27017/RatingAdmin' // Alternative local MongoDB
  ];
  
  for (const uri of uris) {
    console.log(`🔄 Attempting to connect to: ${uri.includes('@') ? uri.split('@')[1].split('/')[0] : uri}`);
    for (let i = 0; i < retries; i++) {
      try {
        await mongoose.connect(uri, {
          useNewUrlParser: true,
          useUnifiedTopology: true,
          serverSelectionTimeoutMS: 5000,
        });
        console.log('✅ MongoDB Connected Successfully');
        console.log(`📊 Database: ${mongoose.connection.db.databaseName}`);
        await ensureDefaultAdministrators();
        return;
      } catch (err) {
        console.error(`❌ Connection attempt ${i + 1}/${retries} failed: ${err.message}`);
        if (i < retries - 1) {
          await new Promise(resolve => setTimeout(resolve, delay));
        }
      }
    }
  }
  
  console.error('❌ MongoDB connection failed after trying all URIs');
  console.error('⚠️  Server will continue but database operations will fail');
  console.error('💡 To fix: Install and start MongoDB locally or fix network connectivity');
};

connectMongoDB();

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/members', memberRoutes);
app.use('/api/products', productRoutes);
app.use('/api/financial', financialRoutes);
app.use('/api/articles', articleRoutes);
app.use('/api/events', eventRoutes);
app.use('/api/authority', authorityRoutes);
app.use('/api/system', systemRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/users', userRoutes);
app.use('/api/couponManagement', couponManagementRoutes);
app.use('/api/rolemanagement', rolemanagementRoutes);
app.use('/api/operationrecords', operationrecordsRoutes);
app.use('/api/homepagecarousel', homePageCarouselRoutes);
app.use('/api/bankManagement', bankManagementRoutes);
app.use('/api/customerServiceManagement', customerServiceManagementRoutes);
app.use('/api/configurationCenter', configurationCenterRoutes);

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'OK', message: 'Server is running' });
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});

