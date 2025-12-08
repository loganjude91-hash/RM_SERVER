import mongoose from 'mongoose';
import dotenv from 'dotenv';
import PlatformAgreement from '../models/PlatformAgreement.js';

dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/RatingAdmin';

const sampleAgreements = [
  {
    title: "Terms of Service",
    content: {
      english: "<h2>Terms of Service</h2><p>Welcome to our platform. By using our services, you agree to these terms. Please read them carefully.</p><p>These terms govern your access to and use of our services, applications, and content.</p>",
      hindi: "<h2>सेवा की शर्तें</h2><p>हमारे प्लेटफॉर्म पर आपका स्वागत है। हमारी सेवाओं का उपयोग करके, आप इन शर्तों से सहमत होते हैं। कृपया उन्हें ध्यान से पढ़ें।</p><p>ये शर्तें हमारी सेवाओं, अनुप्रयोगों और सामग्री तक आपकी पहुंच और उपयोग को नियंत्रित करती हैं।</p>",
      bengali: "<h2>পরিষেবার শর্তাবলী</h2><p>আমাদের প্ল্যাটফর্মে আপনাকে স্বাগতম। আমাদের সেবা ব্যবহার করে, আপনি এই শর্তাবলীতে সম্মত হন। অনুগ্রহ করে তাদের সাবধানে পড়ুন।</p><p>এই শর্তাবলী আমাদের পরিষেবা, অ্যাপ্লিকেশন এবং সামগ্রীতে আপনার অ্যাক্সেস এবং ব্যবহার পরিচালনা করে।</p>"
    }
  },
  {
    title: "Privacy Policy",
    content: {
      english: "<h2>Privacy Policy</h2><p>Your privacy is important to us. This policy explains how we collect, use, and protect your personal information.</p><p>We are committed to protecting your data and ensuring transparency in our practices.</p>",
      hindi: "<h2>गोपनीयता नीति</h2><p>आपकी गोपनीयता हमारे लिए महत्वपूर्ण है। यह नीति बताती है कि हम आपकी व्यक्तिगत जानकारी कैसे एकत्र, उपयोग और सुरक्षित करते हैं।</p><p>हम आपके डेटा की सुरक्षा और अपनी प्रथाओं में पारदर्शिता सुनिश्चित करने के लिए प्रतिबद्ध हैं।</p>",
      bengali: "<h2>গোপনীয়তা নীতি</h2><p>আপনার গোপনীয়তা আমাদের কাছে গুরুত্বপূর্ণ। এই নীতি ব্যাখ্যা করে যে আমরা কীভাবে আপনার ব্যক্তিগত তথ্য সংগ্রহ, ব্যবহার এবং সুরক্ষা করি।</p><p>আমরা আপনার ডেটা রক্ষা এবং আমাদের অনুশীলনে স্বচ্ছতা নিশ্চিত করতে প্রতিশ্রুতিবদ্ধ।</p>"
    }
  },
  {
    title: "User Responsibilities",
    content: {
      english: "<h2>User Responsibilities</h2><p>As a user of our platform, you agree to use our services responsibly and in compliance with all applicable laws.</p><p>You are responsible for maintaining the confidentiality of your account and for all activities that occur under your account.</p>",
      hindi: "<h2>उपयोगकर्ता की जिम्मेदारियां</h2><p>हमारे प्लेटफॉर्म के उपयोगकर्ता के रूप में, आप हमारी सेवाओं का उत्तरदायित्वपूर्ण तरीके से और सभी लागू कानूनों के अनुपालन में उपयोग करने के लिए सहमत हैं।</p><p>आप अपने खाते की गोपनीयता बनाए रखने और अपने खाते के तहत होने वाली सभी गतिविधियों के लिए जिम्मेदार हैं।</p>",
      bengali: "<h2>ব্যবহারকারীর দায়িত্ব</h2><p>আমাদের প্ল্যাটফর্মের একজন ব্যবহারকারী হিসাবে, আপনি দায়িত্বশীলভাবে এবং সমস্ত প্রযোজ্য আইন মেনে আমাদের পরিষেবাগুলি ব্যবহার করতে সম্মত হন।</p><p>আপনার অ্যাকাউন্টের গোপনীয়তা বজায় রাখা এবং আপনার অ্যাকাউন্টের অধীনে ঘটে যাওয়া সমস্ত কার্যকলাপের জন্য আপনি দায়ী।</p>"
    }
  }
];

async function seedPlatformAgreement() {
  try {
    console.log('🔌 Connecting to MongoDB...');
    await mongoose.connect(MONGODB_URI, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });
    console.log('✅ Connected to MongoDB');
    console.log(`📊 Database: ${mongoose.connection.db.databaseName}`);

    // Check if agreements already exist
    const existingCount = await PlatformAgreement.countDocuments();
    if (existingCount > 0) {
      console.log(`ℹ️  Found ${existingCount} existing platform agreement(s)`);
      console.log('🔄 Clearing existing platform agreements...');
      await PlatformAgreement.deleteMany({});
      console.log('✅ Cleared existing platform agreements');
    }

    console.log('📝 Creating sample platform agreements...');
    
    for (const agreementData of sampleAgreements) {
      const agreement = new PlatformAgreement(agreementData);
      await agreement.save();
      console.log(`✅ Created platform agreement: ${agreement.title} (ID: ${agreement.id})`);
    }

    console.log('');
    console.log('✅ Successfully seeded PlatformAgreement collection');
    console.log(`📊 Total platform agreements created: ${sampleAgreements.length}`);
    
  } catch (error) {
    console.error('❌ Error seeding platform agreements:', error);
    process.exit(1);
  } finally {
    await mongoose.connection.close();
    console.log('🔌 Database connection closed');
  }
}

seedPlatformAgreement();






