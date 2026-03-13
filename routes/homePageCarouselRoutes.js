import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { authenticate } from '../middleware/auth.js';
import HomePageCarousel from '../models/HomePageCarousel.js';
import { applyAutoIdFilter } from '../utils/autoId.js';
import { uploadToGridFS, getFileFromGridFS, deleteFileFromGridFS } from '../utils/gridfs.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const router = express.Router();

// Carousel images go to UserPlatform/public/images/carousel (so UP dist serves them at /images/carousel/)
const CAROUSEL_UPLOAD_DIR = process.env.CAROUSEL_UPLOAD_DIR ||
  path.join(__dirname, '../../UserPlatform/public/images/carousel');
const CAROUSEL_WEB_PATH = '/images/carousel';

function ensureCarouselUploadDir() {
  if (!fs.existsSync(CAROUSEL_UPLOAD_DIR)) {
    fs.mkdirSync(CAROUSEL_UPLOAD_DIR, { recursive: true });
  }
}
ensureCarouselUploadDir();

// Apply authentication selectively - skip for image serving, UP active list, and serve (admin display)
router.use((req, res, next) => {
  if (req.path.startsWith('/image/') || req.path === '/active' || req.path.startsWith('/serve/')) {
    return next();
  }
  authenticate(req, res, next);
});

// Sanitize filename for disk storage
function safeCarouselFilename(originalName) {
  const ext = path.extname(originalName) || '.jpg';
  const base = path.basename(originalName, ext).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80) || 'image';
  return `${Date.now()}-${base}${ext}`;
}

// Multer disk storage for UP dist/images/carousel
const diskStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    ensureCarouselUploadDir();
    cb(null, CAROUSEL_UPLOAD_DIR);
  },
  filename: (req, file, cb) => {
    cb(null, safeCarouselFilename(file.originalname));
  }
});

const upload = multer({
  storage: diskStorage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed'));
    }
  }
});

// Upload image to UserPlatform public/images/carousel (UP loads from /images/carousel/)
router.post('/upload-image', upload.single('image'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'No image file provided' });
    }

    const filename = req.file.filename;
    const imageUrl = `${CAROUSEL_WEB_PATH}/${filename}`;

    res.json({
      success: true,
      message: 'Image uploaded successfully',
      url: imageUrl,
      path: imageUrl,
      imageUrl: imageUrl,
      fileId: filename
    });
  } catch (error) {
    console.error('Error uploading carousel image:', error);
    res.status(500).json({
      message: error.message || 'Failed to process image upload'
    });
  }
});

// Serve carousel image from disk (for admin panel and UP display when coverUrl is /images/...)
// Route accepts: /serve/filename or /serve/subfolder/file.webp (full path under images/)
router.get('/serve/*', (req, res) => {
  // req.path is e.g. /serve/carouse1/1/file.webp or /serve/file.webp
  const pathParam = (req.path.replace(/^\/serve\/?/, '') || '').split('?')[0];
  let pathOrFilename = decodeURIComponent(pathParam) || '';
  if (!pathOrFilename || pathOrFilename.includes('..')) {
    return res.status(400).json({ message: 'Invalid filename' });
  }
  const upPublicImages = path.join(CAROUSEL_UPLOAD_DIR, '..'); // UserPlatform/public/images
  const searchDirs = [
    CAROUSEL_UPLOAD_DIR,
    path.join(upPublicImages, 'mustafa'),
    path.join(upPublicImages, 'RalEstate'),
    upPublicImages,
  ];

  const tryFilename = (name) => {
    for (const dir of searchDirs) {
      const filePath = path.join(dir, name);
      if (fs.existsSync(filePath)) return filePath;
    }
    return null;
  };

  // Try 1: full path (e.g. carouse1/1/file.webp -> upPublicImages/carouse1/1/file.webp)
  let filePath = null;
  if (pathOrFilename.includes('/')) {
    const fullPath = path.join(upPublicImages, pathOrFilename);
    if (fs.existsSync(fullPath)) filePath = fullPath;
  }

  const filename = path.basename(pathOrFilename);
  if (!filePath) filePath = tryFilename(filename);
  // Fallback 1: strip timestamp prefix (e.g. 1770619948220-Shangrila-1.jpg -> Shangrila-1.jpg)
  if (!filePath && /^\d+-.+/.test(filename)) {
    filePath = tryFilename(filename.replace(/^\d+-/, ''));
  }
  // Fallback 2: case-insensitive exact match (Windows-style paths)
  if (!filePath) {
    const baseLower = filename.toLowerCase();
    // Allow all image formats: jpg, jpeg, png, webp, gif, svg, bmp, avif, ico, tiff, tif
    const imageExtRe = /\.(jpe?g|png|webp|gif|svg|bmp|avif|ico|tiff?)$/i;
    for (const dir of searchDirs) {
      if (!fs.existsSync(dir)) continue;
      try {
        const entries = fs.readdirSync(dir, { withFileTypes: true });
        for (const e of entries) {
          if (!e.isFile() || !imageExtRe.test(e.name)) continue;
          if (e.name.toLowerCase() === baseLower) {
            filePath = path.join(dir, e.name);
            break;
          }
        }
        if (filePath) break;
      } catch (err) { /* skip */ }
    }
  }
  if (filePath) {
    return res.sendFile(path.resolve(filePath));
  }
  res.status(404).json({ message: 'Image not found' });
});

// Serve images from GridFS (public route) - for legacy coverUrls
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

// Delete image from GridFS (legacy) or from disk (/images/carousel/ filename)
router.delete('/image/:fileId', authenticate, async (req, res) => {
  try {
    const { fileId } = req.params;
    const diskPath = path.join(CAROUSEL_UPLOAD_DIR, fileId);
    if (fs.existsSync(diskPath)) {
      fs.unlinkSync(diskPath);
      return res.json({ success: true, message: 'Image deleted successfully' });
    }
    await deleteFileFromGridFS(fileId);
    res.json({ success: true, message: 'Image deleted successfully' });
  } catch (error) {
    console.error('Error deleting image:', error);
    res.status(500).json({
      message: error.message || 'Failed to delete image'
    });
  }
});

// Delete carousel image file (disk or GridFS) when coverUrl is no longer used
function deleteCoverUrlFile(coverUrl) {
  if (!coverUrl) return;
  const diskMatch = coverUrl.match(/^\/images\/carousel\/(.+)$/);
  if (diskMatch) {
    const filePath = path.join(CAROUSEL_UPLOAD_DIR, diskMatch[1]);
    if (fs.existsSync(filePath)) {
      try {
        fs.unlinkSync(filePath);
      } catch (err) {
        console.error('Error deleting carousel file from disk:', err);
      }
    }
    return;
  }
  const gridFsId = coverUrl.match(/\/image\/([^/]+)/)?.[1];
  if (gridFsId) {
    deleteFileFromGridFS(gridFsId).catch(err => console.error('Error deleting from GridFS:', err));
  }
}

// GET /api/homepagecarousel/active - Public, for User Platform (online slides only, sorted)
router.get('/active', async (req, res) => {
  try {
    const slides = await HomePageCarousel.find({ status: 'online' })
      .sort({ sortOrder: 1, id: 1 })
      .lean();
    res.json({
      success: true,
      data: slides.map(s => ({
        id: s.id,
        title: s.title,
        targetUrl: s.targetUrl,
        coverUrl: s.coverUrl || '',
        displayText: s.displayText || '',
        sortOrder: s.sortOrder,
        status: s.status
      }))
    });
  } catch (error) {
    console.error('Error fetching active carousel slides:', error);
    res.status(500).json({ success: false, data: [], message: error.message });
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
    
    // If coverUrl is being changed and old one exists, delete old file (disk or GridFS)
    if (coverUrl !== undefined && slide.coverUrl && slide.coverUrl !== coverUrl) {
      deleteCoverUrlFile(slide.coverUrl);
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
    
    // Delete image file (disk or GridFS) if exists
    if (slide.coverUrl) {
      deleteCoverUrlFile(slide.coverUrl);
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



















