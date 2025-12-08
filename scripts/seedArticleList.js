import mongoose from 'mongoose';
import dotenv from 'dotenv';
import ArticleList from '../models/ArticleList.js';
import Counter from '../models/Counter.js';

dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/RatingAdmin';

const sampleArticles = [
  {
    _id: 3001,
    id: 3001,
    title: "VIP Benefit",
    to_sort: 0,
    content: "<p><strong>Difference between VIP and Premium VIP6 members</strong></p><p>VIP members enjoy basic benefits while Premium VIP6 members get exclusive perks including higher commission rates, priority customer support, and special promotional offers.</p>",
    announcement_type: "Help Center",
    add_time: new Date("2023-10-10T13:43:04"),
    change_time: new Date("2025-12-02T16:58:36")
  },
  {
    _id: 3002,
    id: 3002,
    title: "About Us",
    to_sort: 2,
    content: '<div class="heading" data-page="about" data-block-name="about-us"><h2>Our Company</h2><p>We are a leading platform providing exceptional services to our members worldwide. Our mission is to deliver the best user experience and value to our community.</p></div>',
    announcement_type: "Help Center",
    add_time: new Date("2023-09-12T11:42:23"),
    change_time: new Date("2025-01-18T22:11:55")
  },
  {
    _id: 3003,
    id: 3003,
    title: "About Recharge",
    to_sort: 3,
    content: "<p>To recharge, just click on your profile picture in the top right corner and select 'Recharge'. Choose your preferred payment method and amount. Transactions are processed instantly and securely.</p>",
    announcement_type: "Help Center",
    add_time: new Date("2023-09-12T11:40:14"),
    change_time: new Date("2024-11-07T10:46:58")
  },
  {
    _id: 3004,
    id: 3004,
    title: "On hold & pending",
    to_sort: 4,
    content: "<p>Comments are not submitted after receiving an order will be placed on hold. Pending orders require action within 24 hours. Please complete all required tasks promptly to avoid order cancellation.</p>",
    announcement_type: "Help Center",
    add_time: new Date("2023-09-12T11:39:19"),
    change_time: new Date("2025-02-11T10:46:06")
  }
];

async function seedArticleList() {
  try {
    console.log('🔌 Connecting to MongoDB...');
    await mongoose.connect(MONGODB_URI, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });
    console.log('✅ Connected to MongoDB');
    console.log(`📊 Database: ${mongoose.connection.db.databaseName}`);

    // Check if articles already exist
    const existingCount = await ArticleList.countDocuments();
    if (existingCount > 0) {
      console.log(`ℹ️  Found ${existingCount} existing article(s)`);
      console.log('🔄 Clearing existing articles...');
      await ArticleList.deleteMany({});
      console.log('✅ Cleared existing articles');
    }

    console.log('📝 Creating sample articles with IDs starting from 3001...');
    
    // Insert articles directly with specific IDs (bypass auto-increment)
    for (const articleData of sampleArticles) {
      await ArticleList.collection.insertOne(articleData);
      console.log(`✅ Created article: ${articleData.title} (ID: ${articleData.id})`);
    }

    // Update counter to start from ID 3005 for future auto-increment articles
    await Counter.findOneAndUpdate(
      { _id: 'articlelist_id' },
      { $set: { seq: 3005 } },
      { upsert: true }
    );
    await Counter.findOneAndUpdate(
      { _id: 'articlelist__id' },
      { $set: { seq: 3005 } },
      { upsert: true }
    );
    console.log('✅ Updated counter for future articles to start from ID 3005');

    console.log('');
    console.log('✅ Successfully seeded ArticleList collection');
    console.log(`📊 Total articles created: ${sampleArticles.length}`);
    console.log('📋 Article IDs: 3001, 3002, 3003, 3004');
    console.log('🔢 Next auto-increment ID will be: 3005');
    
  } catch (error) {
    console.error('❌ Error seeding articles:', error);
    process.exit(1);
  } finally {
    await mongoose.connection.close();
    console.log('🔌 Database connection closed');
  }
}

seedArticleList();
