import mongoose from 'mongoose';
import { autoIncrementIntegerField } from '../utils/autoId.js';

const { Schema } = mongoose;

const productTypeSchema = new Schema({
  _id: { type: Number },
  id: { type: Number, unique: true },
  name: { type: String, required: true, trim: true },
  commission_multiple: { type: Number, required: true, default: 1.00 },
  display_position: { type: String, default: '' },
  product_count: { type: Number, default: 0 },
  status: { type: String, default: 'visible', enum: ['visible', 'hidden'] },
  change_time: { type: String, default: '' },
  created_at: { type: Date, default: Date.now },
  updated_at: { type: Date, default: Date.now }
}, {
  timestamps: true
});

// Auto-increment _id starting from 2000 (so first will be 2001)
autoIncrementIntegerField(productTypeSchema, {
  field: '_id',
  counterId: 'producttype__id',
  startFrom: 2000
});

// Auto-increment id starting from 2000 (so first will be 2001)
autoIncrementIntegerField(productTypeSchema, {
  field: 'id',
  counterId: 'producttype_id',
  startFrom: 2000
});

export default mongoose.model('ProductType', productTypeSchema);