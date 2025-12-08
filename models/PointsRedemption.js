import mongoose from 'mongoose';
import { autoIncrementIntegerField } from '../utils/autoId.js';

const { Schema } = mongoose;

const pointsRedemptionSchema = new Schema({
  _id: { type: Number },
  id: { type: Number, unique: true },
  member_id: { type: String, required: true, trim: true },
  member_account: { type: String, required: true, trim: true },
  product_name: { type: String, required: true, trim: true },
  order_number: { type: String, required: true, trim: true, unique: true },
  consume_points: { type: Number, required: true, default: 0 },
  exchange_time: { type: String, required: true },
  created_at: { type: Date, default: Date.now },
  updated_at: { type: Date, default: Date.now }
}, {
  timestamps: true
});

// Auto-increment _id starting from 2000 (so first will be 2001)
autoIncrementIntegerField(pointsRedemptionSchema, {
  field: '_id',
  counterId: 'pointsredemption__id',
  startFrom: 2000
});

// Auto-increment id starting from 2000 (so first will be 2001)
autoIncrementIntegerField(pointsRedemptionSchema, {
  field: 'id',
  counterId: 'pointsredemption_id',
  startFrom: 2000
});

export default mongoose.model('PointsRedemption', pointsRedemptionSchema);

