import mongoose from 'mongoose';
import { autoIncrementIntegerField } from '../utils/autoId.js';

const couponRecordSchema = new mongoose.Schema({
  _id: { type: Number },
  id: { type: Number, unique: true },
  user_id: { type: String, required: true },
  member_account: { type: String, required: true },
  membership_balance_at_award: { type: Number, default: 0 },
  award_amount: { type: Number, default: 0 },
  state: { type: String, default: 'unclaimed', enum: ['claimed', 'unclaimed'] },
  bonus_time: { type: Date, default: Date.now },
  pick_up_time: { type: Date },
  created_at: { type: Date, default: Date.now }
}, {
  timestamps: true
});

autoIncrementIntegerField(couponRecordSchema, {
  field: '_id',
  counterId: 'couponRecord__id',
});

autoIncrementIntegerField(couponRecordSchema, {
  field: 'id',
  counterId: 'couponRecordId',
});

export default mongoose.model('CouponRecord', couponRecordSchema);

