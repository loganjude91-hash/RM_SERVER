import mongoose from 'mongoose';
import { autoIncrementIntegerField } from '../utils/autoId.js';

const homePageCarouselSchema = new mongoose.Schema({
  _id: { type: Number },
  id: { type: Number, unique: true },
  title: { type: String, required: true },
  targetUrl: { type: String, required: true },
  coverUrl: { type: String, default: '' }, // GridFS URL
  displayText: { type: String, default: '' }, // Text overlay shown on image (e.g., "Sold Out - 40")
  sortOrder: { type: Number, default: 0 },
  status: { type: String, enum: ['online', 'offline'], default: 'online' },
  updatedAt: { type: Date, default: Date.now },
  created_at: { type: Date, default: Date.now }
}, {
  timestamps: true
});

// Auto-increment ID starting from 3001
autoIncrementIntegerField(homePageCarouselSchema, {
  field: '_id',
  counterId: 'homePageCarousel__id',
  startFrom: 3001,
});

autoIncrementIntegerField(homePageCarouselSchema, {
  field: 'id',
  counterId: 'homePageCarouselId',
  startFrom: 3001,
});

// Create indexes for better query performance
homePageCarouselSchema.index({ title: 1 });
homePageCarouselSchema.index({ status: 1 });
homePageCarouselSchema.index({ sortOrder: 1 });
homePageCarouselSchema.index({ updatedAt: -1 });

export default mongoose.model('HomePageCarousel', homePageCarouselSchema);



















