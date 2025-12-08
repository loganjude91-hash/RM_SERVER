import mongoose from 'mongoose';
import { autoIncrementIntegerField } from '../utils/autoId.js';

const { Schema } = mongoose;

const freezeDetailSchema = new Schema({
  _id: { type: Number },
  id: { type: Number, unique: true },
  user_id: { type: String, required: true },
  member_account: { type: String, required: true, trim: true },
  changes_in_funds: { type: Number, required: true, default: 0 }, // Can be positive or negative
  frozen_balance: { type: Number, required: true, default: 0 },
  type: {
    type: String,
    required: true,
    enum: ['Withdrawal frozen', 'Refusal to withdraw funds', 'Freeze', 'Unfreeze', 'Other']
  },
  time: { type: Date, default: Date.now, required: true },
  created_at: { type: Date, default: Date.now },
  updated_at: { type: Date, default: Date.now }
}, {
  _id: true,
  timestamps: true
});

// Auto-increment ID
autoIncrementIntegerField(freezeDetailSchema, {
  field: '_id',
  counterId: 'freezeDetail__id',
});

autoIncrementIntegerField(freezeDetailSchema, {
  field: 'id',
  counterId: 'freezeDetailId',
});

// Create indexes for better query performance
freezeDetailSchema.index({ member_account: 1 });
freezeDetailSchema.index({ user_id: 1 });
freezeDetailSchema.index({ type: 1 });
freezeDetailSchema.index({ time: -1 });

export default mongoose.model('FreezeDetail', freezeDetailSchema);

