import mongoose from 'mongoose';
import { autoIncrementIntegerField } from '../utils/autoId.js';

const { Schema } = mongoose;

const pointsProductSchema = new Schema({
  _id: { type: Number },
  id: { type: Number, unique: true },
  to_sort: { type: Number, default: 0 },
  name: { type: String, required: true, trim: true },
  integral: { type: Number, required: true, default: 0 },
  picture_url: { type: String, default: '' },
  add_time: { type: String, default: '' },
  change_time: { type: String, default: '' },
  created_at: { type: Date, default: Date.now },
  updated_at: { type: Date, default: Date.now }
}, {
  timestamps: true
});

// Auto-increment _id starting from 2000 (so first will be 2001)
autoIncrementIntegerField(pointsProductSchema, {
  field: '_id',
  counterId: 'pointproduct__id',
  startFrom: 2000
});

// Auto-increment id starting from 2000 (so first will be 2001)
autoIncrementIntegerField(pointsProductSchema, {
  field: 'id',
  counterId: 'pointproduct_id',
  startFrom: 2000
});

export default mongoose.model('PointsProduct', pointsProductSchema);

