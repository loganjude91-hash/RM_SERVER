/**
 * GridFS utility for storing and retrieving image files
 */

import mongoose from 'mongoose';
import { GridFSBucket } from 'mongodb';

let gridFSBucket = null;

/**
 * Get or create GridFS bucket for product images
 */
export const getGridFSBucket = () => {
  // Check if MongoDB is connected
  if (mongoose.connection.readyState !== 1) {
    const states = ['disconnected', 'connected', 'connecting', 'disconnecting'];
    throw new Error(`MongoDB not connected. Connection state: ${states[mongoose.connection.readyState] || mongoose.connection.readyState}`);
  }
  
  if (!gridFSBucket) {
    const db = mongoose.connection.db;
    if (!db) {
      throw new Error('MongoDB database not available. Connection may not be fully established.');
    }
    
    try {
      gridFSBucket = new GridFSBucket(db, {
        bucketName: 'product_images'
      });
      console.log(`✅ GridFS bucket 'product_images' initialized`);
    } catch (error) {
      console.error('❌ Error creating GridFS bucket:', error);
      throw new Error(`Failed to initialize GridFS bucket: ${error.message}`);
    }
  }
  return gridFSBucket;
};

/**
 * Upload a file to GridFS
 * @param {Buffer} fileBuffer - File buffer
 * @param {string} filename - Original filename
 * @param {string} contentType - MIME type (e.g., 'image/jpeg')
 * @returns {Promise<string>} - GridFS file ID
 */
export const uploadToGridFS = async (fileBuffer, filename, contentType = 'image/jpeg') => {
  return new Promise((resolve, reject) => {
    try {
      const bucket = getGridFSBucket();
      console.log(`📤 Opening upload stream for file: ${filename}, size: ${fileBuffer.length} bytes`);
      
      const uploadStream = bucket.openUploadStream(filename, {
        contentType: contentType,
      });

      uploadStream.on('finish', () => {
        const fileId = uploadStream.id.toString();
        console.log(`✅ Upload finished. File ID: ${fileId}, filename: ${filename}`);
        resolve(fileId);
      });

      uploadStream.on('error', (error) => {
        console.error(`❌ Upload stream error for ${filename}:`, error);
        reject(error);
      });

      uploadStream.end(fileBuffer);
      console.log(`📤 Started writing file buffer to GridFS...`);
    } catch (error) {
      console.error(`❌ Error in uploadToGridFS:`, error);
      reject(error);
    }
  });
};

/**
 * Get file from GridFS by ID
 * @param {string} fileId - GridFS file ID
 * @returns {Promise<{stream: Readable, metadata: Object}>}
 */
export const getFileFromGridFS = async (fileId) => {
  try {
    const bucket = getGridFSBucket();
    const fileIdObj = new mongoose.Types.ObjectId(fileId);
    
    console.log(`🔍 Searching for file in GridFS bucket 'product_images' with ID: ${fileId}`);
    
    // Check if file exists
    const files = await bucket.find({ _id: fileIdObj }).toArray();
    console.log(`📊 Found ${files.length} file(s) matching ID ${fileId}`);
    
    if (files.length === 0) {
      // Try to find any files in the bucket to verify bucket is accessible
      const allFiles = await bucket.find({}).limit(5).toArray();
      console.log(`📦 Total files in bucket: ${allFiles.length}`);
      if (allFiles.length > 0) {
        console.log(`📋 Sample file IDs in bucket:`, allFiles.map(f => f._id.toString()));
      }
      throw new Error(`File not found in GridFS bucket 'product_images'. File ID: ${fileId}`);
    }

    const fileMetadata = files[0];
    console.log(`✅ File found: ${fileMetadata.filename}, size: ${fileMetadata.length} bytes, type: ${fileMetadata.contentType}`);

    const downloadStream = bucket.openDownloadStream(fileIdObj);
    return {
      stream: downloadStream,
      metadata: fileMetadata
    };
  } catch (error) {
    console.error(`❌ Error in getFileFromGridFS for fileId ${fileId}:`, error);
    throw error;
  }
};

/**
 * Delete file from GridFS
 * @param {string} fileId - GridFS file ID
 */
export const deleteFileFromGridFS = async (fileId) => {
  const bucket = getGridFSBucket();
  const fileIdObj = new mongoose.Types.ObjectId(fileId);
  await bucket.delete(fileIdObj);
};

