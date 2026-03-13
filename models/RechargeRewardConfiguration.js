import mongoose from 'mongoose';
import { autoIncrementIntegerField } from '../utils/autoId.js';

const rechargeRewardConfigurationSchema = new mongoose.Schema({
  _id: { type: Number },
  id: { type: Number, unique: true },
  minimum_recharge_amount: { type: Number, required: true, default: 0 },
  maximum_recharge_amount: { type: Number, required: true, default: 0 },
  award_amount: { type: Number, required: true, default: 0 },
  reward_type: { type: String, required: true, default: 'Daily Classification' },
  state: { 
    type: String, 
    required: true, 
    enum: ['Enable', 'Discontinued'],
    default: 'Enable'
  },
  add_time: { type: Date, default: Date.now },
  last_modified: { type: Date, default: Date.now },
  created_at: { type: Date, default: Date.now }
}, {
  timestamps: true
});

// Auto-increment ID starting from 3001
autoIncrementIntegerField(rechargeRewardConfigurationSchema, {
  field: '_id',
  counterId: 'rechargeRewardConfiguration__id',
  startFrom: 3001,
});

autoIncrementIntegerField(rechargeRewardConfigurationSchema, {
  field: 'id',
  counterId: 'rechargeRewardConfigurationId',
  startFrom: 3001,
});

// Update last_modified on update
rechargeRewardConfigurationSchema.pre('save', function(next) {
  this.last_modified = new Date();
  next();
});

export default mongoose.model('RechargeRewardConfiguration', rechargeRewardConfigurationSchema);





















