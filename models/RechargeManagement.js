import mongoose from 'mongoose';
import { autoIncrementIntegerField } from '../utils/autoId.js';

const rechargeManagementSchema = new mongoose.Schema({
  _id: { type: Number },
  id: { type: Number, unique: true },
  user_id: { type: String, required: true },
  member_account: { type: String, required: true },
  superior: { type: String, default: '' },
  agent_name: { type: String, default: '' },
  recharge_amount: { type: Number, required: true, default: 0 },
  order_number: { type: String, required: true, unique: true },
  recharge_type: { type: String, required: true, default: 'Bonus gift' },
  state: { 
    type: String, 
    required: true, 
    enum: ['success', 'pending', 'failed', 'cancelled'],
    default: 'pending'
  },
  is_first_charge: { type: Boolean, default: false },
  creation_time: { type: Date, default: Date.now, required: true },
  processing_time: { type: Date, default: Date.now },
  created_at: { type: Date, default: Date.now }
}, {
  timestamps: true
});

// Auto-increment ID starting from 16450 (based on image showing IDs like 16454)
autoIncrementIntegerField(rechargeManagementSchema, {
  field: '_id',
  counterId: 'rechargeManagement__id',
});

autoIncrementIntegerField(rechargeManagementSchema, {
  field: 'id',
  counterId: 'rechargeManagementId',
});

// Create indexes for better query performance
rechargeManagementSchema.index({ member_account: 1 });
rechargeManagementSchema.index({ user_id: 1 });
rechargeManagementSchema.index({ order_number: 1 }, { unique: true });
rechargeManagementSchema.index({ recharge_type: 1 });
rechargeManagementSchema.index({ state: 1 });
rechargeManagementSchema.index({ creation_time: -1 });
rechargeManagementSchema.index({ processing_time: -1 });

export default mongoose.model('RechargeManagement', rechargeManagementSchema);

