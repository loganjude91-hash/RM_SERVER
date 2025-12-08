import mongoose from 'mongoose';
import { autoIncrementIntegerField } from '../utils/autoId.js';

const resetMissionRewardSchema = new mongoose.Schema({
  _id: { type: Number },
  id: { type: Number, unique: true },
  user_id: { type: String, required: true },
  member_account: { type: String, required: true },
  award_amount: { type: Number, default: 0 },
  state: { type: String, default: 'pending', enum: ['claimed', 'pending'] },
  reset_time: { type: Date, default: Date.now },
  created_at: { type: Date, default: Date.now }
}, {
  timestamps: true
});

// Auto-increment ID starting from 3001
autoIncrementIntegerField(resetMissionRewardSchema, {
  field: '_id',
  counterId: 'resetMissionReward__id',
  startFrom: 3001,
});

autoIncrementIntegerField(resetMissionRewardSchema, {
  field: 'id',
  counterId: 'resetMissionRewardId',
  startFrom: 3001,
});

export default mongoose.model('ResetMissionReward', resetMissionRewardSchema);

