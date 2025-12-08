import mongoose from 'mongoose';

/**
 * Ensure member collection indexes are aligned with the current schema.
 * - Drops any legacy index on "account" (e.g. { account: 1 }) that causes
 *   E11000 duplicate errors for { account: null }.
 * - Leaves all other indexes untouched.
 *
 * This runs on server startup and is safe to execute multiple times.
 */
export const ensureMemberIndexes = async () => {
  const db = mongoose.connection?.db;
  if (!db) return;

  try {
    const collection = db.collection('members');
    const indexes = await collection.indexes();

    const legacyAccountIndexes = indexes.filter(
      (idx) =>
        idx.key &&
        Object.keys(idx.key).length === 1 &&
        Object.prototype.hasOwnProperty.call(idx.key, 'account')
    );

    for (const idx of legacyAccountIndexes) {
      try {
        await collection.dropIndex(idx.name);
        console.log(`🧹 Dropped legacy "account" index on members: ${idx.name}`);
      } catch (err) {
        // If dropping fails for some reason, log and continue; don't break startup
        console.warn(`⚠️  Failed to drop legacy index "${idx.name}" on members:`, err.message);
      }
    }
  } catch (error) {
    console.warn('⚠️  Failed to inspect member indexes:', error.message);
  }
};





