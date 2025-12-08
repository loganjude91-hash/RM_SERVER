// Startup health check script
import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/RatingAdmin';

async function checkConnections() {
  console.log('🔍 Checking server connections...\n');
  
  // Check MongoDB
  try {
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
  
  // Check if port 3001 is available
  const net = await import('net');
  const server = net.createServer();
  
  return new Promise((resolve, reject) => {
    server.listen(3001, () => {
      console.log('✅ Port 3001: Available');
      server.close(() => {
        console.log('\n✅ All checks passed! Server can start.\n');
        resolve();
      });
    });
    
    server.on('error', (err) => {
      if (err.code === 'EADDRINUSE') {
        console.log('⚠️  Port 3001: Already in use (server may already be running)');
        console.log('\n✅ Checks completed (port in use is OK if server is running)\n');
        resolve();
      } else {
        console.error('❌ Port 3001: Error checking port');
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








