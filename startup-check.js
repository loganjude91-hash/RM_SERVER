// Startup health check script
import mongoose from 'mongoose';
import { MONGODB_URI } from './config/database.js';

async function checkConnections() {
  console.log('🔍 Checking server connections...\n');
  
  // Check MongoDB
  try {
    if (!MONGODB_URI) {
      console.error("❌ MONGODB_URI not set")
      process.exit(1)
    }

    await mongoose.connect(MONGODB_URI, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
      serverSelectionTimeoutMS: 5000,
    });
    console.log('✅ MongoDB: Connected successfully');
    console.log(`   Database: ${mongoose.connection.db.databaseName}\n`);
    await mongoose.disconnect();
  } catch (error) {
    console.error('❌ MongoDB: Connection failed');
    console.error(`   Error: ${error.message}\n`);
    process.exit(1);
  }
  
  // Check if port 5000 is available
  const net = await import('net');
  const server = net.createServer();
  
  return new Promise((resolve, reject) => {
    server.listen(5000, () => {
      console.log('✅ Port 5000: Available');
      server.close(() => {
        console.log('\n✅ All checks passed! Server can start.\n');
        resolve();
      });
    });
    
    server.on('error', (err) => {
      if (err.code === 'EADDRINUSE') {
        console.log('⚠️  Port 5000: Already in use (server may already be running)');
        console.log('\n✅ Checks completed (port in use is OK if server is running)\n');
        resolve();
      } else {
        console.error('❌ Port 5000: Error checking port');
        console.error(`   Error: ${err.message}\n`);
        reject(err);
      }
    });
  });
}

checkConnections()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('Startup check failed:', error);
    process.exit(1);
  });








