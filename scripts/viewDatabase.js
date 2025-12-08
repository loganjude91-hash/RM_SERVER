import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

const viewDatabase = async () => {
  try {
    const MONGODB_URI = process.env.MONGODB_URI;
    
    if (!MONGODB_URI) {
      console.error('❌ MONGODB_URI not found in .env file');
      process.exit(1);
    }
    
    console.log('🔌 Connecting to MongoDB...');
    const maskedURI = MONGODB_URI.replace(/\/\/.*:.*@/, '//***:***@');
    console.log(`📍 Connection: ${maskedURI}\n`);
    
    await mongoose.connect(MONGODB_URI, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });

    const db = mongoose.connection.db;
    const dbName = db.databaseName;
    
    console.log('✅ Connected to MongoDB!\n');
    console.log('='.repeat(70));
    console.log(`📊 DATABASE: ${dbName.toUpperCase()}`);
    console.log('='.repeat(70));

    // Get all collections
    const collections = await db.listCollections().toArray();
    
    console.log(`\n📁 COLLECTIONS (${collections.length} total):\n`);
    
    let totalDocuments = 0;
    
    for (const collection of collections) {
      const collectionName = collection.name;
      const count = await db.collection(collectionName).countDocuments();
      totalDocuments += count;
      
      if (count > 0) {
        const firstDoc = await db.collection(collectionName).findOne({});
        const fields = firstDoc ? Object.keys(firstDoc).filter(k => k !== '_id' && k !== '__v').slice(0, 5) : [];
        
        console.log(`📋 ${collectionName.padEnd(30)} │ Count: ${count.toString().padStart(6)} documents`);
        if (fields.length > 0) {
          console.log(`   ${' '.repeat(30)} │ Fields: ${fields.join(', ')}${Object.keys(firstDoc || {}).length > fields.length + 2 ? '...' : ''}`);
        }
      } else {
        console.log(`⚪ ${collectionName.padEnd(30)} │ Count: ${count.toString().padStart(6)} documents (empty)`);
      }
    }

    console.log('\n' + '='.repeat(70));
    console.log(`📈 TOTAL DOCUMENTS: ${totalDocuments}`);
    console.log('='.repeat(70));

    // Show sample documents from each collection
    console.log('\n📄 SAMPLE DOCUMENTS:\n');
    
    for (const collection of collections) {
      const collectionName = collection.name;
      const docs = await db.collection(collectionName).find({}).limit(3).toArray();
      
      if (docs.length > 0) {
        console.log(`\n📋 ${collectionName}:`);
        docs.forEach((doc, index) => {
          console.log(`   ${index + 1}. Document ID: ${doc._id}`);
          const preview = { ...doc };
          delete preview._id;
          delete preview.__v;
          const keys = Object.keys(preview).slice(0, 3);
          keys.forEach(key => {
            let value = preview[key];
            if (typeof value === 'object' && value !== null) {
              value = JSON.stringify(value).substring(0, 50) + '...';
            } else if (typeof value === 'string' && value.length > 30) {
              value = value.substring(0, 30) + '...';
            }
            console.log(`      ${key}: ${value}`);
          });
        });
      }
    }

    console.log('\n' + '='.repeat(70));
    console.log('✨ Database inspection complete!');
    console.log('='.repeat(70) + '\n');
    
    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('\n❌ Error connecting to MongoDB:');
    console.error(`   ${error.message}\n`);
    console.error('Troubleshooting:');
    console.error('1. Check MongoDB connection string in server/.env file');
    console.error('2. Verify MongoDB Atlas IP whitelist includes your IP (0.0.0.0/0 for development)');
    console.error('3. Ensure database credentials are correct');
    console.error('4. Check if MongoDB service is running\n');
    process.exit(1);
  }
};

viewDatabase();

