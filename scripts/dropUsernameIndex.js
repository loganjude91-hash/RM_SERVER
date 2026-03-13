import mongoose from 'mongoose';
import { MONGODB_URI } from '../config/database.js';

async function dropIndex() {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('Connected to MongoDB');
    
    const db = mongoose.connection.db;
    
    // List all indexes on users collection
    const indexes = await db.collection('users').indexes();
    console.log('Current indexes on users collection:');
    indexes.forEach(idx => console.log(' -', idx.name, ':', JSON.stringify(idx.key)));
    
    // Try to drop username_1 index
    try {
      await db.collection('users').dropIndex('username_1');
      console.log('✅ Index username_1 dropped successfully');
    } catch (e) {
      if (e.message.includes('index not found')) {
        console.log('ℹ️ Index username_1 does not exist');
      } else {
        console.log('⚠️ Could not drop index:', e.message);
      }
    }
    
    // List indexes after drop
    const indexesAfter = await db.collection('users').indexes();
    console.log('\nIndexes after operation:');
    indexesAfter.forEach(idx => console.log(' -', idx.name, ':', JSON.stringify(idx.key)));
    
    process.exit(0);
  } catch (error) {
    console.error('Error:', error);
    process.exit(1);
  }
}

dropIndex();

