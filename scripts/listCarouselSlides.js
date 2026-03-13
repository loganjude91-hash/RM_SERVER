/**
 * List HomePageCarousel slides (status=online) with coverUrl - for debugging image loading
 */
import mongoose from 'mongoose';
import HomePageCarousel from '../models/HomePageCarousel.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const run = async () => {
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/admin-dashboard');
  const slides = await HomePageCarousel.find({ status: 'online' }).sort({ sortOrder: 1 }).lean();

  const CAROUSEL_DIR = path.join(__dirname, '../../UserPlatform/public/images/carousel');
  const MUSTAFA_DIR = path.join(__dirname, '../../UserPlatform/public/images/mustafa');
  const RALESTATE_DIR = path.join(__dirname, '../../UserPlatform/public/images/RalEstate');

  console.log('\n=== HomePageCarousel slides (status=online) ===\n');
  slides.forEach((s, i) => {
    const idx = i + 1;
    const coverUrl = s.coverUrl || '';
    const filename = coverUrl ? path.basename(coverUrl.split('?')[0]) : '';
    let exists = '-';
    if (filename) {
      for (const dir of [CAROUSEL_DIR, MUSTAFA_DIR, RALESTATE_DIR]) {
        if (fs.existsSync(path.join(dir, filename))) {
          exists = `✓ ${path.basename(dir)}`;
          break;
        }
      }
      if (exists === '-') exists = '✗ NOT FOUND';
    }
    console.log(`${idx}. ${s.title} | coverUrl: ${coverUrl || '(empty)'} | file exists: ${exists}`);
  });
  console.log('');
  await mongoose.disconnect();
  process.exit(0);
};

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
