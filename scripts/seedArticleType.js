import mongoose from 'mongoose';
import dotenv from 'dotenv';
import ArticleType from '../models/ArticleType.js';

dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/RatingAdmin';

const sampleArticleTypes = [
  {
    name: "Announcement",
    slug: "announcement",
    article_count: 18,
    status: "visible"
  },
  {
    name: "Policy",
    slug: "policy",
    article_count: 9,
    status: "visible"
  },
  {
    name: "Tutorial",
    slug: "tutorial",
    article_count: 5,
    status: "hidden"
  },
  {
    name: "Help Center",
    slug: "help-center",
    article_count: 12,
    status: "visible"
  }
];

async function seedArticleType() {
  try {
    console.log('🔌 Connecting to MongoDB...');
    await mongoose.connect(MONGODB_URI, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });
    console.log('✅ Connected to MongoDB');
    console.log(`📊 Database: ${mongoose.connection.db.databaseName}`);

    // Check if article types already exist
    const existingCount = await ArticleType.countDocuments();
    if (existingCount > 0) {
      console.log(`ℹ️  Found ${existingCount} existing article type(s)`);
      console.log('🔄 Clearing existing article types...');
      await ArticleType.deleteMany({});
      console.log('✅ Cleared existing article types');
    }

    console.log('📝 Creating sample article types...');
    
    for (const typeData of sampleArticleTypes) {
      const articleType = new ArticleType(typeData);
      await articleType.save();
      console.log(`✅ Created article type: ${articleType.name} (ID: ${articleType.id})`);
    }

    console.log('');
    console.log('✅ Successfully seeded ArticleType collection');
    console.log(`📊 Total article types created: ${sampleArticleTypes.length}`);
    
  } catch (error) {
    console.error('❌ Error seeding article types:', error);
    process.exit(1);
  } finally {
    await mongoose.connection.close();
    console.log('🔌 Database connection closed');
  }
}

seedArticleType();






