/**
 * Verify MongoDB connection using MONGODB_URI or MONGODB_DIRECT_URI from server/.env
 * Run from project root: node server/scripts/verify-mongodb-connection.js
 * Or from server: node scripts/verify-mongodb-connection.js
 *
 * Use this to confirm Atlas (or local) connection is correct and reachable.
 */

import mongoose from 'mongoose';
import { getMongoConnectionUri, MONGODB_URI, MONGODB_DIRECT_URI } from '../config/database.js';

const uri = getMongoConnectionUri();
const masked = uri.includes('@')
  ? uri.replace(/\/\/[^:]+:[^@]+@/, '//***:***@')
  : uri;

async function setupPublicDns() {
  if (process.env.MONGODB_USE_PUBLIC_DNS !== '1' && process.env.MONGODB_USE_PUBLIC_DNS !== 'true') return;
  try {
    const dns = await import('node:dns/promises');
    if (dns && typeof dns.setServers === 'function') {
      dns.setServers(['8.8.8.8', '1.1.1.1', '8.8.4.4']);
      console.log('🌐 Using public DNS for SRV lookup\n');
    }
  } catch (e) {}
}

async function verify() {
  console.log('🔍 Verifying MongoDB connection...\n');
  console.log('📍 URI:', masked);
  if (MONGODB_DIRECT_URI) console.log('🔑 Using MONGODB_DIRECT_URI (direct connection)\n');
  else console.log('');

  await setupPublicDns();

  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 15000,
      connectTimeoutMS: 15000,
    });
    const db = mongoose.connection.db;
    console.log('✅ Connected successfully');
    console.log('📊 Database:', db.databaseName);
    await mongoose.disconnect();
    console.log('\n✅ Backend can use this connection. Both platform logins will work when server is running.');
    process.exit(0);
  } catch (err) {
    console.error('❌ Connection failed:', err.message);
    console.error('\n💡 Troubleshooting:');
    if (/querySrv|ENOTFOUND|getaddrinfo|ECONNREFUSED/.test(err.message)) {
      console.error('   • DNS/SRV: Add MONGODB_USE_PUBLIC_DNS=1 to server/.env and run this script again.');
      console.error('   • Or use Direct: In Atlas → Connect → Drivers → "Direct connection", copy URI, set MONGODB_DIRECT_URI in server/.env');
    }
    if (/authentication|unauthorized|auth failed/i.test(err.message)) {
      console.error('   • Auth: Check Atlas → Database Access (username/password). Encode special chars in password (e.g. @ → %40).');
    }
    if (/IP|whitelist|not authorized/i.test(err.message)) {
      console.error('   • IP: Add your IP in Atlas → Network Access (or 0.0.0.0/0 for testing).');
    }
    console.error('   • Ensure cluster is not paused (Atlas free tier pauses after 30 days).');
    console.error('   • Check server/.env has correct MONGODB_URI or MONGODB_DIRECT_URI.');
    process.exit(1);
  }
}

verify();
