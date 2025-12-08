import mongoose from 'mongoose';
import dotenv from 'dotenv';
import HomePageCarousel from '../models/HomePageCarousel.js';

dotenv.config();

const seedHomePageCarousel = async () => {
  try {
    const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/RatingAdmin';
    console.log('🔌 Connecting to MongoDB...');
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB');
    console.log(`📊 Database: ${mongoose.connection.db.databaseName}`);

    const existingCount = await HomePageCarousel.estimatedDocumentCount();
    if (existingCount > 0) {
      console.log(`ℹ️  HomePageCarousel collection already has ${existingCount} records.`);
      await mongoose.disconnect();
      process.exit(0);
    }

    console.log('📝 Creating sample HomePageCarousel records...');
    const now = new Date();
    
    // Sample records matching the image
    const sampleRecords = [
      {
        title: "New Task Center",
        targetUrl: "https://promo.example.com/task-center",
        coverUrl: "", // Will be uploaded via GridFS later
        sortOrder: 1,
        status: "online",
        updatedAt: new Date("2023-11-25T10:11:00Z"),
      },
      {
        title: "Invite Friends Campaign",
        targetUrl: "https://promo.example.com/invite",
        coverUrl: "", // Will be uploaded via GridFS later
        sortOrder: 2,
        status: "online",
        updatedAt: new Date("2023-11-20T09:00:00Z"),
      },
      {
        title: "Weekend Recharge Bonus",
        targetUrl: "https://promo.example.com/recharge",
        coverUrl: "", // Will be uploaded via GridFS later
        sortOrder: 3,
        status: "offline",
        updatedAt: new Date("2023-10-15T05:30:00Z"),
      },
    ];

    let createdCount = 0;
    for (const recordData of sampleRecords) {
      const record = new HomePageCarousel(recordData);
      await record.save();
      createdCount++;
    }
    
    console.log(`\n✨ Successfully created ${createdCount} sample HomePageCarousel records in MongoDB!\n`);
    
    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('❌ Error seeding HomePageCarousel:', error);
    await mongoose.disconnect();
    process.exit(1);
  }
};

seedHomePageCarousel();


