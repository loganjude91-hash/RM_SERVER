import mongoose from 'mongoose';
import { autoIncrementIntegerField } from '../utils/autoId.js';

const { Schema } = mongoose;

const limitedTimeItemSchema = new Schema({
  _id: { type: Number },
  id: { type: Number, unique: true },
  name: { type: String, required: true, trim: true },
  price: { type: Number, required: true, default: 0 },
  limit_per_user: { type: Number, default: 1 },
  sold: { type: Number, default: 0 },
  start_time: { type: Date, required: true },
  end_time: { type: Date, required: true },
  status: { type: String, default: 'on', enum: ['on', 'off'] },
  created_at: { type: Date, default: Date.now }
}, {
  timestamps: true
});

autoIncrementIntegerField(limitedTimeItemSchema, {
  field: '_id',
  counterId: 'limitedtimeitem__id',
});

autoIncrementIntegerField(limitedTimeItemSchema, {
  field: 'id',
  counterId: 'limitedtimeitem_id',
});

export default mongoose.model('LimitedTimeItem', limitedTimeItemSchema);



