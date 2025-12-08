import mongoose from 'mongoose';
import { autoIncrementIntegerField } from '../utils/autoId.js';

const rechargeRewardSchema = new mongoose.Schema({
  _id: { type: Number },
  id: { type: Number, unique: true },
  user_id: { type: String, required: true },
  member_account: { type: String, required: true },
  recharge_amount: { type: Number, default: 0 },
  award_amount: { type: Number, default: 0 },
  reward_type: { type: String, default: '' },
  state: { type: String, default: 'unclaimed', enum: ['claimed', 'unclaimed'] },
  bonus_time: { type: Date, default: Date.now },
  pick_up_time: { type: Date },
  created_at: { type: Date, default: Date.now }
}, {
  timestamps: true
});

autoIncrementIntegerField(rechargeRewardSchema, {
  field: '_id',
  counterId: 'rechargeReward__id',
});

autoIncrementIntegerField(rechargeRewardSchema, {
  field: 'id',
  counterId: 'rechargeRewardId',
});

export default mongoose.model('RechargeReward', rechargeRewardSchema);

