import mongoose from 'mongoose';
import { autoIncrementIntegerField } from '../utils/autoId.js';

const ruleSchema = new mongoose.Schema({
  _id: { type: Number },
  id: { type: Number, unique: true },
  ruletext: { type: String, required: true },
  ruletype: { type: String, required: true, enum: ['Booking', 'General', 'Withdrawal', 'Deposit', 'WithdrawProtection', 'Withdraw Protection Rules'] },
  contenttype: { type: String, required: true, enum: ['Header', 'Body', 'Footer'] },
  status: { type: String, default: 'Active', enum: ['Active', 'Inactive'] },
  sort_order: { type: Number, default: 0 },
  created_at: { type: Date, default: Date.now },
  last_modified: { type: Date, default: Date.now }
}, {
  timestamps: true
});

autoIncrementIntegerField(ruleSchema, {
  field: '_id',
  counterId: 'rule__id',
});

autoIncrementIntegerField(ruleSchema, {
  field: 'id',
  counterId: 'ruleId',
});

// Indexes for better query performance
ruleSchema.index({ ruletype: 1, contenttype: 1 });
ruleSchema.index({ status: 1 });
ruleSchema.index({ sort_order: 1 });

export default mongoose.model('Rule', ruleSchema);

