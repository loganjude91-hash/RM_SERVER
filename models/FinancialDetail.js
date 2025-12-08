import mongoose from 'mongoose';
import { autoIncrementIntegerField } from '../utils/autoId.js';

const financialDetailSchema = new mongoose.Schema({
  _id: { type: Number },
  id: { type: Number, unique: true },
  user_id: { type: String, required: true },
  member_account: { type: String, required: true },
  changes_in_funds: { type: Number, required: true }, // Can be positive (credit) or negative (debit)
  balance_after_change: { type: Number, required: true },
  type: { 
    type: String, 
    required: true,
    enum: ['Recharge', 'Withdrawal', 'Commission', 'Task Reward', 'Freeze', 'Unfreeze', 'Transfer', 'Refund', 'Other']
  },
  time: { type: Date, default: Date.now, required: true },
  created_at: { type: Date, default: Date.now }
}, {
  timestamps: true
});

// Auto-increment ID starting from 2001
autoIncrementIntegerField(financialDetailSchema, {
  field: '_id',
  counterId: 'financialDetail__id',
});

autoIncrementIntegerField(financialDetailSchema, {
  field: 'id',
  counterId: 'financialDetailId',
});

// Create indexes for better query performance
financialDetailSchema.index({ member_account: 1 });
financialDetailSchema.index({ user_id: 1 });
financialDetailSchema.index({ type: 1 });
financialDetailSchema.index({ time: -1 });

export default mongoose.model('FinancialDetail', financialDetailSchema);

