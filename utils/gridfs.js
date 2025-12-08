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
  if (!gridFSBucket) {
    const db = mongoose.connection.db;
    gridFSBucket = new GridFSBucket(db, {
      bucketName: 'product_images'
    });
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
    const bucket = getGridFSBucket();
    const uploadStream = bucket.openUploadStream(filename, {
      contentType: contentType,
    });

    uploadStream.on('finish', () => {
      resolve(uploadStream.id.toString());
    });

    uploadStream.on('error', (error) => {
      reject(error);
    });

    uploadStream.end(fileBuffer);
  });
};

/**
 * Get file from GridFS by ID
 * @param {string} fileId - GridFS file ID
 * @returns {Promise<{stream: Readable, metadata: Object}>}
 */
export const getFileFromGridFS = async (fileId) => {
  const bucket = getGridFSBucket();
  const fileIdObj = new mongoose.Types.ObjectId(fileId);
  
  // Check if file exists
  const files = await bucket.find({ _id: fileIdObj }).toArray();
  if (files.length === 0) {
    throw new Error('File not found');
  }

  const downloadStream = bucket.openDownloadStream(fileIdObj);
  return {
    stream: downloadStream,
    metadata: files[0]
  };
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

