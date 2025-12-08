import mongoose from 'mongoose';
import { autoIncrementIntegerField } from '../utils/autoId.js';

const membershipLevelSchema = new mongoose.Schema({
  _id: { type: Number },
  id: { type: Number, unique: true },
  name: { type: String, required: true },
  icon: { type: String, default: '' },
  recharge_amount: { type: Number, default: 0 },
  commission_rate: { type: Number, default: 0 },
  subordinate_income_commission: { type: Number, default: 0 },
  extra_bonus_big_orders: { type: Number, default: 0 },
  minimum_balance_requirement: { type: Number, default: 0 },
  order_limit: { type: Number, default: 30 },
  withdrawal_times: { type: Number, default: 0 },
  minimum_withdrawal_amount: { type: Number, default: 0 },
  maximum_withdrawal_amount: { type: Number, default: 0 },
  last_modified: { type: Date, default: Date.now },
  created_at: { type: Date, default: Date.now }
}, {
  timestamps: true
});

autoIncrementIntegerField(membershipLevelSchema, {
  field: '_id',
  counterId: 'membershipLevel__id',
});

autoIncrementIntegerField(membershipLevelSchema, {
  field: 'id',
  counterId: 'membershipLevelId',
});

export default mongoose.model('MembershipLevel', membershipLevelSchema);

