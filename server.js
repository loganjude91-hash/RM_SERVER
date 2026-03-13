import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import dotenv from 'dotenv';
import os from 'os';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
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
import headerMenuRoutes from './routes/headerMenuRoutes.js';
import bankManagementRoutes from './routes/bankManagementRoutes.js';
import customerServiceManagementRoutes from './routes/customerServiceManagementRoutes.js';
import configurationCenterRoutes from './routes/configurationCenterRoutes.js';
import rulesRoutes from './routes/rulesRoutes.js';
import { resetTaskAttemptsDaily } from './utils/scheduledTasks.js';
import { MONGODB_URI, getMongoConnectionUri } from './config/database.js';

// Get the directory of the current module
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load .env file from the server directory (database.js also loads it; ensure routes see env)
dotenv.config({ path: join(__dirname, '.env') });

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
  'http://localhost:4001',
  'http://161.129.65.102:4001',
  'https://rightmediaagent.com',
  'https://www.rightmediaagent.com',
  'https://rightmediaagent.com:4002',
'https://rightmediaagent.com:4001',
'http://rightmediaagent.com:4001',
    'http://localhost:3000',
    'https://localhost:3000',
    'http://127.0.0.1:3000',
    'http://localhost:3001',
    'https://localhost:3001',
    'http://127.0.0.1:3001',
    // Keep old ports for backward compatibility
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
    'http://127.0.0.1:5174',
    // Admin platform (client) and User platform (UserPlatform) dev ports
    'http://localhost:6010',
    'https://localhost:6010',
    'http://127.0.0.1:6010',
    'http://localhost:6020',
    'https://localhost:6020',
    'http://127.0.0.1:6020',
    'http://localhost:6011',
    'https://localhost:6011',
    'http://127.0.0.1:6011'
  ]);

  const interfaces = os.networkInterfaces();
  Object.values(interfaces).forEach(details => {
    (details || []).forEach(detail => {
      if (detail && detail.family === 'IPv4' && !detail.internal && detail.address) {
        // Add all common dev ports for network IP access
        defaults.add(`http://${detail.address}:3000`);
        defaults.add(`http://${detail.address}:3001`);
        // Also add https variants
        defaults.add(`https://${detail.address}:3000`);
        defaults.add(`https://${detail.address}:3001`);
      }
    });
  });

  return Array.from(defaults);
};

const allowedOrigins = resolveAllowedOrigins();

app.use(cors({
  origin: (origin, callback) => {
    // Allow requests with no origin (like mobile apps or Postman)
    if (!origin) {
      return callback(null, true);
    }

    // Check if origin is in allowed list
    if (allowedOrigins.includes(origin)) {
      return callback(null, true);
    }

    // For development, also allow any local network IP (10.x.x.x, 192.168.x.x, 172.16-31.x.x)
    // This helps with mobile access via WiFi hotspot
    if (process.env.NODE_ENV !== 'production') {
      const networkIpPattern = /^https?:\/\/(10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.)/;
      if (networkIpPattern.test(origin)) {
        console.log(`✅ Allowing network origin: ${origin}`);
        return callback(null, true);
      }
    }

    console.warn(`⚠️ CORS blocked request from origin: ${origin}`);
    console.log(`Allowed origins: ${allowedOrigins.join(', ')}`);
    return callback(new Error('Not allowed by CORS'));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));
// Increase payload size limit to handle image uploads (50MB)
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// MongoDB connection — single source: server/.env (MONGODB_URI or MONGODB_DIRECT_URI). See server/config/database.js
const connectionUri = getMongoConnectionUri();
const maskedURI = connectionUri.includes('@')
  ? connectionUri.replace(/\/\/[^:]+:[^@]+@/, '//***:***@')
  : connectionUri;
console.log(`🔄 Attempting to connect to MongoDB...`);
console.log(`📍 URI: ${maskedURI}`);
if (process.env.MONGODB_DIRECT_URI) {
  console.log(`🔑 Using MONGODB_DIRECT_URI (direct connection, no SRV)`);
} else {
  console.log(`🔑 MONGODB_URI from .env: ${process.env.MONGODB_URI ? 'Found' : 'Not found (using fallback)'}`);
}

// Use public DNS for SRV lookup when requested (fixes querySrv ECONNREFUSED on some networks)
async function setupPublicDnsForAtlas() {
  if (process.env.MONGODB_USE_PUBLIC_DNS !== '1' && process.env.MONGODB_USE_PUBLIC_DNS !== 'true') return;
  try {
    const dns = await import('node:dns/promises');
    if (dns && typeof dns.setServers === 'function') {
      dns.setServers(['8.8.8.8', '1.1.1.1', '8.8.4.4']);
      console.log('🌐 Using public DNS (8.8.8.8, 1.1.1.1) for MongoDB SRV lookup');
    }
  } catch (e) {
    // Node < 15 or no dns.promises
  }
}

// Enhanced MongoDB connection with retry logic, optional public DNS, and direct-URI fallback
const connectMongoDB = async () => {
  const maxRetries = 5;
  let retryCount = 0;
  let usedDirectUri = false;

  const attemptConnection = async (uri = connectionUri) => {
    try {
      await mongoose.connect(uri, {
        serverSelectionTimeoutMS: 30000,
        socketTimeoutMS: 45000,
        connectTimeoutMS: 30000,
        retryWrites: true,
        w: 'majority',
      });

      console.log("✅ MongoDB connected successfully");
      console.log(`📊 Database: ${mongoose.connection.db.databaseName}`);
      await ensureDefaultAdministrators();
      return true;
    } catch (err) {
      retryCount++;
      console.error(`❌ MongoDB connection attempt ${retryCount}/${maxRetries} failed:`, err.message);

      // If SRV failed and we have direct URI and haven't tried it yet, try once with direct
      const isSrvError = /querySrv|ENOTFOUND|getaddrinfo|ECONNREFUSED/.test(err.message) && uri.startsWith('mongodb+srv://');
      if (isSrvError && process.env.MONGODB_DIRECT_URI && !usedDirectUri) {
        usedDirectUri = true;
        console.log('🔄 Trying MONGODB_DIRECT_URI (direct connection) instead of SRV...');
        return attemptConnection(process.env.MONGODB_DIRECT_URI.trim());
      }

      if (retryCount < maxRetries) {
        const waitTime = retryCount * 2000;
        console.log(`⏳ Retrying in ${waitTime / 1000} seconds...`);
        await new Promise(resolve => setTimeout(resolve, waitTime));
        return attemptConnection(uri);
      }

      // Actionable troubleshooting
      console.error("💡 Troubleshooting MongoDB Atlas:");
      if (/querySrv|ENOTFOUND|getaddrinfo/.test(err.message)) {
        console.error("   • DNS/SRV issue: Set MONGODB_USE_PUBLIC_DNS=1 in server/.env and restart.");
        console.error("   • Or use Direct connection: In Atlas → Connect → Drivers → choose 'Direct connection', copy URI, set as MONGODB_DIRECT_URI in server/.env");
      }
      if (/authentication|unauthorized|auth failed/i.test(err.message)) {
        console.error("   • Wrong username/password or user not found. Check Atlas → Database Access and password encoding (e.g. @ → %40).");
      }
      if (/IP|whitelist|not authorized/i.test(err.message)) {
        console.error("   • Add your IP in Atlas → Network Access (or 0.0.0.0/0 for testing).");
      }
      console.error("   • Ensure cluster is not paused (Atlas free tier pauses after 30 days idle).");
      console.error("   • Current URI (masked):", maskedURI);
      console.error("⚠️  Server will continue; DB operations will fail. Reconnection will retry when network is available.");

      mongoose.connection.on('error', (e) => console.error('MongoDB connection error:', e.message));
      mongoose.connection.on('disconnected', () => {
        console.log('MongoDB disconnected. Reconnecting in 5s...');
        setTimeout(() => { if (mongoose.connection.readyState === 0) connectMongoDB(); }, 5000);
      });
      return false;
    }
  };

  await setupPublicDnsForAtlas();
  return attemptConnection();
};

// Start connection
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
app.use('/api', userRoutes);
app.use('/api/couponManagement', couponManagementRoutes);
app.use('/api/rolemanagement', rolemanagementRoutes);
app.use('/api/operationrecords', operationrecordsRoutes);
app.use('/api/homepagecarousel', homePageCarouselRoutes);
app.use('/api/headermenu', headerMenuRoutes);
app.use('/api/bankManagement', bankManagementRoutes);
app.use('/api/customerServiceManagement', customerServiceManagementRoutes);
app.use('/api/configurationCenter', configurationCenterRoutes);
app.use('/api/rules', rulesRoutes);

// Health check with MongoDB status
app.get('/api/health', (req, res) => {
  const mongoStatus = mongoose.connection.readyState;
  const mongoStates = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting'
  };
  
  const isHealthy = mongoStatus === 1;
  
  res.json({ 
    status: isHealthy ? 'OK' : 'WARNING',
    message: isHealthy ? 'Server is running' : 'Server is running but MongoDB is not connected',
    mongodb: {
      status: mongoStates[mongoStatus] || 'unknown',
      readyState: mongoStatus,
      connected: mongoStatus === 1,
      database: mongoStatus === 1 ? mongoose.connection.db.databaseName : null
    }
  });
});

// Scheduled Tasks
// Reset reset_task_attempts daily at midnight for active members
const setupScheduledTasks = () => {
  console.log('⏰ Setting up scheduled tasks...');
  
  // Calculate milliseconds until next midnight
  const now = new Date();
  const midnight = new Date();
  midnight.setHours(24, 0, 0, 0); // Next midnight
  const msUntilMidnight = midnight.getTime() - now.getTime();
  
  // Run immediately on startup (for testing/development)
  // In production, you might want to skip this
  if (process.env.RUN_SCHEDULED_TASKS_ON_STARTUP !== 'false') {
    console.log('🔄 Running scheduled task immediately on startup...');
    resetTaskAttemptsDaily().catch(err => {
      console.error('❌ Error running scheduled task on startup:', err);
    });
  }
  
  // Schedule daily reset at midnight
  setTimeout(() => {
    console.log('⏰ Starting daily scheduled task at midnight...');
    resetTaskAttemptsDaily().catch(err => {
      console.error('❌ Error in daily scheduled task:', err);
    });
    
    // Then run every 24 hours
    setInterval(() => {
      console.log('⏰ Running daily scheduled task...');
      resetTaskAttemptsDaily().catch(err => {
        console.error('❌ Error in daily scheduled task:', err);
      });
    }, 24 * 60 * 60 * 1000); // 24 hours in milliseconds
  }, msUntilMidnight);
  
  console.log(`✅ Scheduled tasks configured. Next run at: ${midnight.toLocaleString()}`);
};

  const PORT = process.env.PORT || 5000
  app.listen(PORT, () => {
    console.log("Server running on", PORT)
  });
  
  // Setup scheduled tasks after server starts
  // Wait for MongoDB connection to be ready


  const checkConnectionAndSetupTasks = setInterval(() => {
    if (mongoose.connection.readyState === 1) {
      clearInterval(checkConnectionAndSetupTasks);
      setupScheduledTasks();
    }
  }, 1000);
  
  // Timeout after 30 seconds if MongoDB doesn't connect
  setTimeout(() => {
    clearInterval(checkConnectionAndSetupTasks);
    if (mongoose.connection.readyState !== 1) {
      console.warn('⚠️  MongoDB not connected, scheduled tasks will be set up when connection is established');
      mongoose.connection.once('connected', () => {
        setupScheduledTasks();
      });
    }
  }, 30000);
