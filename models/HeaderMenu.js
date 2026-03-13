import mongoose from 'mongoose';
import { autoIncrementIntegerField } from '../utils/autoId.js';

const headerMenuSchema = new mongoose.Schema({
  _id: { type: Number },
  id: { type: Number, unique: true },
  label: { type: String, required: true },
  type: { type: String, enum: ['link', 'dropdown', 'modal'], default: 'link' },
  url: { type: String, default: '' },
  sortOrder: { type: Number, default: 0 },
  status: { type: String, enum: ['online', 'offline'], default: 'online' },
  subMenuItems: [{
    label: { type: String, required: true },
    sortOrder: { type: Number, default: 0 }
  }],
  updatedAt: { type: Date, default: Date.now },
  created_at: { type: Date, default: Date.now }
}, {
  timestamps: true
});

// Auto-increment ID starting from 4001
autoIncrementIntegerField(headerMenuSchema, {
  field: '_id',
  counterId: 'headerMenu__id',
  startFrom: 4001,
});

autoIncrementIntegerField(headerMenuSchema, {
  field: 'id',
  counterId: 'headerMenuId',
  startFrom: 4001,
});

// Create indexes for better query performance
headerMenuSchema.index({ label: 1 });
headerMenuSchema.index({ status: 1 });
headerMenuSchema.index({ sortOrder: 1 });
headerMenuSchema.index({ updatedAt: -1 });

export default mongoose.model('HeaderMenu', headerMenuSchema);

