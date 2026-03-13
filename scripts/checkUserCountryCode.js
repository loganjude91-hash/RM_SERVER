import mongoose from 'mongoose';
import User from '../models/User.js';
import { MONGODB_URI } from '../config/database.js';

/**
 * Check country code for a specific user
 */
async function checkUserCountryCode() {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    // Get user by mobile number (example: '789789789')
    // You can change this to check different users
    const phoneNumber = process.argv[2] || '789789789';
    
    const user = await User.findOne({ mobile_number: phoneNumber }).lean();
    
    if (!user) {
      console.log(`❌ User not found with phone number: ${phoneNumber}`);
      await mongoose.disconnect();
      return;
    }

    console.log(`\n👤 User Information:`);
    console.log(`   ID: ${user.id || user._id}`);
    console.log(`   Name: ${user.name || 'N/A'}`);
    console.log(`   Mobile Number: ${user.mobile_number}`);
    console.log(`   Country Code: ${user.country_code || 'NOT SET'}`);
    
    if (user.country_code) {
      console.log(`\n💰 Currency will be: ${getCurrencyFromCountryCode(user.country_code)}`);
    } else {
      console.log(`\n⚠️  Country code is not set. Default currency will be: NPR`);
    }

    await mongoose.disconnect();
    console.log('\n✅ Disconnected from MongoDB');
  } catch (error) {
    console.error('❌ Error checking user country code:', error);
    process.exit(1);
  }
}

function getCurrencyFromCountryCode(countryCode) {
  const currencyMap = {
    '+91': '₹',      // India - Rupee
    '+94': 'Rs',     // Sri Lanka - Rupee
    '+977': 'NPR',   // Nepal - Nepalese Rupee
    '+880': '৳',     // Bangladesh - Taka
    '+92': 'Rs',     // Pakistan - Rupee
    '+1': '$',       // USA/Canada - Dollar
    '+44': '£',      // UK - Pound
    '+86': '¥',      // China - Yuan
    '+81': '¥',      // Japan - Yen
    '+971': 'AED',   // UAE - Dirham
    '+966': 'SAR',   // Saudi Arabia - Riyal
    '+65': 'S$',     // Singapore - Dollar
    '+60': 'RM',     // Malaysia - Ringgit
    '+66': '฿',      // Thailand - Baht
    '+62': 'Rp',     // Indonesia - Rupiah
    '+84': '₫',      // Vietnam - Dong
    '+63': '₱',      // Philippines - Peso
    '+82': '₩',      // South Korea - Won
    '+61': 'A$',     // Australia - Dollar
    '+64': 'NZ$',    // New Zealand - Dollar
    '+27': 'R',      // South Africa - Rand
    '+234': '₦',     // Nigeria - Naira
    '+20': 'E£',     // Egypt - Pound
    '+90': '₺',      // Turkey - Lira
    '+7': '₽',       // Russia - Ruble
    '+49': '€',      // Germany - Euro
    '+33': '€',      // France - Euro
    '+39': '€',      // Italy - Euro
    '+34': '€',      // Spain - Euro
  };
  
  return currencyMap[countryCode] || 'NPR';
}

checkUserCountryCode();
