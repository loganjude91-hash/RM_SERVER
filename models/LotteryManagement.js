import mongoose from 'mongoose';
import { autoIncrementIntegerField } from '../utils/autoId.js';

const lotteryManagementSchema = new mongoose.Schema({
  _id: { type: Number },
  id: { type: Number, unique: true },
  user_id: { type: String, required: true },
  member_account: { type: String, required: true },
  recharge_amount: { type: Number, default: 0 },
  types_of_winning: { type: String, default: '' },
  winning_amount: { type: Number, default: 0 },
  state: { type: String, default: 'pending' },
  get_raffle_time: { type: Date, default: Date.now },
  draw_time: { type: Date },
  reward_type: { type: String, default: '' },
  reward_prize: { type: Number, default: 0 },
  draw_order_limit: { type: Number, default: 30 },
  lottery_status: { type: String, default: 'Pending', enum: ['Claimed', 'Pending'] },
  add_time: { type: Date, default: Date.now },
  last_modified: { type: Date, default: Date.now },
  created_at: { type: Date, default: Date.now }
}, {
  timestamps: true,
  collection: 'lotterymanagements'
});

autoIncrementIntegerField(lotteryManagementSchema, {
  field: '_id',
  counterId: 'lotteryManagement__id',
});

autoIncrementIntegerField(lotteryManagementSchema, {
  field: 'id',
  counterId: 'lotteryManagementId',
});

export default mongoose.model('LotteryManagement', lotteryManagementSchema);





















