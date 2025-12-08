/**
 * Regenerate IDs for rolemanagement table
 * Resets counter and reassigns IDs starting from 2001
 * 
 * Usage: node server/scripts/regenerateRolemanagementIds.js
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Rolemanagement from '../models/Rolemanagement.js';
import Counter from '../models/Counter.js';

dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/RatingAdmin';

async function regenerateIds() {
  try {
    console.log('🚀 Starting ID regeneration for rolemanagement...\n');
    console.log('📡 Connecting to MongoDB...');
    await mongoose.connect(MONGODB_URI);
    console.log('✓ Connected to MongoDB\n');

    // Get all existing documents sorted by created_at
    const documents = await Rolemanagement.find({}).sort({ created_at: 1 }).lean();
    const totalDocs = documents.length;

    if (totalDocs === 0) {
      // No documents, just reset counters to 2000
      await Counter.findByIdAndUpdate(
        'rolemanagement__id',
        { seq: 2000 },
        { upsert: true, setDefaultsOnInsert: true }
      );
      await Counter.findByIdAndUpdate(
        'rolemanagementId',
        { seq: 2000 },
        { upsert: true, setDefaultsOnInsert: true }
      );
      console.log('✓ No documents to regenerate. Counters reset to 2000 (next ID will be 2001)');
      await mongoose.disconnect();
      return;
    }

    console.log(`📊 Found ${totalDocs} document(s) to regenerate\n`);

    let regenerated = 0;
    let errors = 0;
    let currentId = 2001; // Start from 2001

    // Process each document - reassign both _id and id fields
    for (const doc of documents) {
      try {
        // Store original data (excluding _id and id)
        const originalData = {
          role_name: doc.role_name,
          state: doc.state,
          add_time: doc.add_time ? new Date(doc.add_time) : new Date(),
          last_modified: new Date(), // Update last_modified to current time
          created_at: doc.created_at ? new Date(doc.created_at) : new Date(),
        };

        // Delete the old document
        await Rolemanagement.deleteOne({ _id: doc._id });

        // Create new document with regenerated IDs and preserved data
        const newDoc = new Rolemanagement({
          _id: currentId,
          id: currentId,
          ...originalData,
        });
        await newDoc.save();

        console.log(`✓ Regenerated: ${doc.role_name} (Old ID: ${doc._id || doc.id}, New ID: ${currentId})`);
        regenerated++;
        currentId++; // Increment for next document
      } catch (error) {
        console.error(`✗ Error regenerating document ${doc._id}:`, error.message);
        errors++;
      }
    }

    // Update counters to the last assigned ID so next insert continues correctly
    const lastId = regenerated > 0 ? currentId - 1 : 2000;
    await Counter.findByIdAndUpdate(
      'rolemanagement__id',
      { seq: lastId },
      { upsert: true, setDefaultsOnInsert: true }
    );
    await Counter.findByIdAndUpdate(
      'rolemanagementId',
      { seq: lastId },
      { upsert: true, setDefaultsOnInsert: true }
    );

    console.log('\n' + '='.repeat(50));
    console.log('📊 Regeneration Summary:');
    console.log(`   Total Documents: ${totalDocs}`);
    console.log(`   Regenerated: ${regenerated}`);
    console.log(`   Errors: ${errors}`);
    console.log(`   Last ID: ${lastId}`);
    console.log(`   Next ID: ${lastId + 1}`);
    console.log('='.repeat(50));

    console.log('\n✅ ID regeneration completed successfully!');
    console.log(`\n📝 Counters updated:`);
    console.log(`   - rolemanagement__id: ${lastId}`);
    console.log(`   - rolemanagementId: ${lastId}`);

  } catch (error) {
    console.error('\n❌ Regeneration failed:', error);
    process.exit(1);
  } finally {
    await mongoose.disconnect();
    console.log('\n📡 Disconnected from MongoDB');
  }
}

// Run regeneration
regenerateIds().catch(console.error);


