/**
 * Fetch administrator record for username "admin" and show decrypted password.
 * Uses the same encrypt/decrypt as server (server/utils/password.js).
 *
 * Run from project root: node server/scripts/showAdminPassword.js
 */

import mongoose from 'mongoose';
import Administrator from '../models/Administrator.js';
import { decryptPassword } from '../utils/password.js';
import { MONGODB_URI } from '../config/database.js';

async function run() {
  try {
    console.log('Connecting to MongoDB...');
    await mongoose.connect(MONGODB_URI);
    console.log('Connected.\n');

    const username = process.argv[2] || 'admin';
    const admin = await Administrator.findOne({ username: username.trim() }).lean();

    if (!admin) {
      console.log(`No administrator found with username "${username}".`);
      const count = await mongoose.connection.db.collection('administrators').countDocuments();
      console.log(`Total documents in administrators collection: ${count}`);
      if (count > 0) {
        const all = await mongoose.connection.db.collection('administrators').find({}).project({ username: 1, status: 1 }).toArray();
        console.log('Existing usernames:', all.map((a) => a.username));
      }
      await mongoose.disconnect();
      process.exit(1);
    }

    console.log('=== Administrator record (username =', username, ') ===\n');
    console.log('_id:', admin._id);
    console.log('id:', admin.id);
    console.log('username:', admin.username);
    console.log('uRole:', admin.uRole);
    console.log('status:', admin.status);
    console.log('last_login_time:', admin.last_login_time);
    console.log('add_time:', admin.add_time);
    console.log('last_modified:', admin.last_modified);
    console.log('');
    console.log('password_hash (stored, first 40 chars):', (admin.password_hash || '').slice(0, 40) + ((admin.password_hash || '').length > 40 ? '...' : ''));
    console.log('password_encrypted (stored, first 60 chars):', (admin.password_encrypted || '').slice(0, 60) + ((admin.password_encrypted || '').length > 60 ? '...' : ''));
    console.log('');

    const decrypted = decryptPassword(admin.password_encrypted || '');
    console.log('--- Default decrypt (same as server) ---');
    console.log('Decrypted password:', decrypted === '' ? '(empty or decrypt failed)' : `"${decrypted}"`);
    console.log('Decrypted length:', decrypted.length);
    console.log('');
    console.log('Use this password to log in as', username);
    console.log('(If decrypted is empty, set PASSWORD_SECRET in server/.env to match when the password was encrypted, or re-run ensureAdmins/seedDatabase.)');

    await mongoose.disconnect();
    process.exit(0);
  } catch (err) {
    console.error('Error:', err.message);
    console.error(err.stack);
    process.exit(1);
  }
}

run();
