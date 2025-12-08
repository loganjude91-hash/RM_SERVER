import mongoose from 'mongoose';
import { autoIncrementIntegerField } from '../utils/autoId.js';

const cardDrawRecordSchema = new mongoose.Schema({
  _id: { type: Number },
  id: { type: Number, unique: true },
  user_id: { type: String, required: true },
  member_account: { type: String, required: true },
  reward_type: { type: String, default: '', enum: ['', 'Cash Prize', 'Bonus Points', 'Gift Card', 'Jackpot', 'Discount Coupon', 'Free Spin', 'VIP Points'] },
  reward_prize: { type: Number, default: 0 },
  draw_before_order: { type: Number, default: 0 },
  lottery_status: { type: String, default: 'Pending', enum: ['Pending', 'Claimed', 'Expired', 'Cancelled'] },
  add_time: { type: Date, default: Date.now },
  last_modified: { type: Date, default: Date.now },
  created_at: { type: Date, default: Date.now }
}, {
  timestamps: true
});

autoIncrementIntegerField(cardDrawRecordSchema, {
  field: '_id',
  counterId: 'cardDrawRecord__id',
  startAt: 3001
});

autoIncrementIntegerField(cardDrawRecordSchema, {
  field: 'id',
  counterId: 'cardDrawRecordId',
  startAt: 3001
});

export default mongoose.model('CardDrawRecord', cardDrawRecordSchema);

