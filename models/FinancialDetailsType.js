import mongoose from 'mongoose';
import { autoIncrementIntegerField } from '../utils/autoId.js';

const financialDetailsTypeSchema = new mongoose.Schema({
  _id: { type: Number },
  id: { type: Number, unique: true },
  name: { type: String, required: true, unique: true },
  display_name: { type: String, required: true },
  category: { 
    type: String, 
    enum: ['Deposit', 'Withdrawal', 'Commission', 'Reward', 'Deduct', 'Other'],
    default: 'Other'
  },
  is_active: { type: Boolean, default: true },
  sort_order: { type: Number, default: 0 },
  created_at: { type: Date, default: Date.now }
}, {
  timestamps: true
});

// Auto-increment ID starting from 2001
autoIncrementIntegerField(financialDetailsTypeSchema, {
  field: '_id',
  counterId: 'financialDetailsType__id',
});

autoIncrementIntegerField(financialDetailsTypeSchema, {
  field: 'id',
  counterId: 'financialDetailsTypeId',
});

// Additional indexes (name already has unique index)
financialDetailsTypeSchema.index({ category: 1 });
financialDetailsTypeSchema.index({ is_active: 1 });

export default mongoose.model('FinancialDetailsType', financialDetailsTypeSchema);

