import express from 'express';
import multer from 'multer';
import { authenticate } from '../middleware/auth.js';
import HomePageCarousel from '../models/HomePageCarousel.js';
import { applyAutoIdFilter } from '../utils/autoId.js';
import { uploadToGridFS, getFileFromGridFS, deleteFileFromGridFS } from '../utils/gridfs.js';

const router = express.Router();
// Apply authentication selectively - skip for image serving routes
router.use((req, res, next) => {
  if (req.path.startsWith('/image/')) {
    return next();
  }
  authenticate(req, res, next);
});

// Configure multer for GridFS uploads
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed'));
    }
  }
});

// Upload image to GridFS for carousel slides
router.post('/upload-image', upload.single('image'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'No image file provided' });
    }

    const fileId = await uploadToGridFS(
      req.file.buffer,
      req.file.originalname,
      req.file.mimetype
    );

    const imageUrl = `/api/homepagecarousel/image/${fileId}`;

    res.json({
      success: true,
      message: 'Image uploaded successfully',
      url: imageUrl,
      path: imageUrl,
      imageUrl: imageUrl,
      fileId: fileId
    });
  } catch (error) {
    console.error('Error uploading image to GridFS:', error);
    res.status(500).json({ 
      message: error.message || 'Failed to process image upload' 
    });
  }
});

// Serve images from GridFS (public route)
router.get('/image/:fileId', async (req, res) => {
  try {
    const { fileId } = req.params;
    const { stream, metadata } = await getFileFromGridFS(fileId);
    
    res.setHeader('Content-Type', metadata.contentType || 'image/jpeg');
    res.setHeader('Content-Length', metadata.length);
    stream.pipe(res);
  } catch (error) {
    console.error('Error serving image from GridFS:', error);
    res.status(404).json({ message: 'Image not found' });
  }
});

// Delete image from GridFS
router.delete('/image/:fileId', authenticate, async (req, res) => {
  try {
    const { fileId } = req.params;
    await deleteFileFromGridFS(fileId);
    res.json({ success: true, message: 'Image deleted successfully' });
  } catch (error) {
    console.error('Error deleting image from GridFS:', error);
    res.status(500).json({ 
      message: error.message || 'Failed to delete image' 
    });
  }
});

// GET /api/homepagecarousel/list - Get carousel slides with filtering and pagination
router.get('/list', async (req, res) => {
  try {
    const { page = 1, limit = 10, ...filters } = req.query;
    const query = {};
    
    if (filters.id) {
      applyAutoIdFilter(query, 'id', filters.id);
    }
    
    if (filters.title) {
      query.title = new RegExp(filters.title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    }
    
    if (filters.targetUrl) {
      query.targetUrl = new RegExp(filters.targetUrl.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    }
    
    if (filters.status && filters.status !== 'all') {
      query.status = filters.status;
    }
    
    if (filters.sortOrder) {
      query.sortOrder = Number(filters.sortOrder);
    }
    
    // Date range filters for updatedAt
    if (filters.start_date || filters.end_date) {
      query.updatedAt = {};
      if (filters.start_date) {
        query.updatedAt.$gte = new Date(filters.start_date);
      }
      if (filters.end_date) {
        const endDate = new Date(filters.end_date);
        endDate.setHours(23, 59, 59, 999);
        query.updatedAt.$lte = endDate;
      }
    }
    
    // Pagination
    const numericLimit = parseInt(limit, 10) || 10;
    const numericPage = parseInt(page, 10) || 1;
    
    // Fetch records
    const records = await HomePageCarousel.find(query)
      .limit(numericLimit)
      .skip((numericPage - 1) * numericLimit)
      .sort({ sortOrder: 1, updatedAt: -1, id: -1 })
      .lean();
    
    const total = await HomePageCarousel.countDocuments(query);
    
    res.json({
      data: records,
      totalPages: Math.ceil(total / numericLimit),
      currentPage: numericPage,
      total
    });
  } catch (error) {
    console.error('Error fetching carousel slides:', error);
    res.status(500).json({
      message: error.message || 'Failed to fetch carousel slides',
      data: [],
      total: 0
    });
  }
});

// POST /api/homepagecarousel - Create new carousel slide
router.post('/', async (req, res) => {
  try {
    const { title, targetUrl, coverUrl, sortOrder, status } = req.body;
    
    if (!title || !targetUrl) {
      return res.status(400).json({ message: 'Title and Target URL are required' });
    }
    
    const newSlide = new HomePageCarousel({
      title,
      targetUrl,
      coverUrl: coverUrl || '',
      sortOrder: sortOrder || 0,
      status: status || 'online',
      updatedAt: new Date()
    });
    
    await newSlide.save();
    
    res.json({
      success: true,
      message: 'Carousel slide created successfully',
      data: newSlide
    });
  } catch (error) {
    console.error('Error creating carousel slide:', error);
    res.status(500).json({
      message: error.message || 'Failed to create carousel slide'
    });
  }
});

// PUT /api/homepagecarousel/:id - Update carousel slide
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { title, targetUrl, coverUrl, sortOrder, status } = req.body;
    
    const slide = await HomePageCarousel.findOne({ id: Number(id) });
    if (!slide) {
      return res.status(404).json({ message: 'Carousel slide not found' });
    }
    
    // If coverUrl is being changed and old one exists, delete old image from GridFS
    if (coverUrl && slide.coverUrl && slide.coverUrl !== coverUrl) {
      const oldFileId = slide.coverUrl.match(/\/image\/([^\/]+)/)?.[1];
      if (oldFileId) {
        try {
          await deleteFileFromGridFS(oldFileId);
        } catch (error) {
          console.error('Error deleting old image:', error);
        }
      }
    }
    
    if (title !== undefined) slide.title = title;
    if (targetUrl !== undefined) slide.targetUrl = targetUrl;
    if (coverUrl !== undefined) slide.coverUrl = coverUrl;
    if (sortOrder !== undefined) slide.sortOrder = sortOrder;
    if (status !== undefined) slide.status = status;
    slide.updatedAt = new Date();
    
    await slide.save();
    
    res.json({
      success: true,
      message: 'Carousel slide updated successfully',
      data: slide
    });
  } catch (error) {
    console.error('Error updating carousel slide:', error);
    res.status(500).json({
      message: error.message || 'Failed to update carousel slide'
    });
  }
});

// DELETE /api/homepagecarousel/:id - Delete carousel slide
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    
    const slide = await HomePageCarousel.findOne({ id: Number(id) });
    if (!slide) {
      return res.status(404).json({ message: 'Carousel slide not found' });
    }
    
    // Delete image from GridFS if exists
    if (slide.coverUrl) {
      const fileId = slide.coverUrl.match(/\/image\/([^\/]+)/)?.[1];
      if (fileId) {
        try {
          await deleteFileFromGridFS(fileId);
        } catch (error) {
          console.error('Error deleting image:', error);
        }
      }
    }
    
    await HomePageCarousel.deleteOne({ id: Number(id) });
    
    res.json({
      success: true,
      message: 'Carousel slide deleted successfully'
    });
  } catch (error) {
    console.error('Error deleting carousel slide:', error);
    res.status(500).json({
      message: error.message || 'Failed to delete carousel slide'
    });
  }
});

export default router;


