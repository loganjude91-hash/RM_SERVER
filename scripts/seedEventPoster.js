import mongoose from 'mongoose';
import dotenv from 'dotenv';
import EventPoster from '../models/EventPoster.js';

dotenv.config();

const seedEventPoster = async () => {
  try {
    const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/RatingAdmin';
    console.log('🔌 Connecting to MongoDB...');
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB');
    console.log(`📊 Database: ${mongoose.connection.db.databaseName}`);

    const existingCount = await EventPoster.estimatedDocumentCount();
    if (existingCount > 0) {
      console.log(`ℹ️  EventPoster collection already has ${existingCount} records.`);
      await mongoose.disconnect();
      process.exit(0);
    }

    console.log('📝 Creating sample event poster records...');
    const now = new Date();
    const lastWeek = new Date(now);
    lastWeek.setDate(lastWeek.getDate() - 7);
    const twoWeeksAgo = new Date(now);
    twoWeeksAgo.setDate(twoWeeksAgo.getDate() - 14);
    
    // Sample records - customize as needed
    const sampleRecords = [
      {
        language: 'en',
        picture_url: '',
        add_time: now,
        last_modified: now,
      },
      {
        language: 'es',
        picture_url: '',
        add_time: lastWeek,
        last_modified: lastWeek,
      },
      {
        language: 'zh',
        picture_url: '',
        add_time: twoWeeksAgo,
        last_modified: twoWeeksAgo,
      },
      {
        language: 'en',
        picture_url: '',
        add_time: new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000),
        last_modified: new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000),
      },
      {
        language: 'es',
        picture_url: '',
        add_time: new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000),
        last_modified: new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000),
      },
    ];

    let createdCount = 0;
    for (const recordData of sampleRecords) {
      const record = new EventPoster(recordData);
      await record.save();
      createdCount++;
    }
    
    console.log(`\n✨ Successfully created ${createdCount} sample event poster records in MongoDB!\n`);
    
    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('❌ Error seeding event poster:', error);
    await mongoose.disconnect();
    process.exit(1);
  }
};

seedEventPoster();



