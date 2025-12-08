import mongoose from 'mongoose';
import { autoIncrementIntegerField } from '../utils/autoId.js';

const eventPosterSchema = new mongoose.Schema({
  _id: { type: Number },
  id: { type: Number, unique: true },
  language: { type: String, default: 'en', enum: ['en', 'es', 'zh'] },
  picture_url: { type: String, default: '' },
  add_time: { type: Date, default: Date.now },
  last_modified: { type: Date, default: Date.now },
  created_at: { type: Date, default: Date.now }
}, {
  timestamps: true
});

// Auto-increment ID starting from 3001
autoIncrementIntegerField(eventPosterSchema, {
  field: '_id',
  counterId: 'eventPoster__id',
  startFrom: 3001,
});

autoIncrementIntegerField(eventPosterSchema, {
  field: 'id',
  counterId: 'eventPosterId',
  startFrom: 3001,
});

export default mongoose.model('EventPoster', eventPosterSchema);

