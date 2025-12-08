import mongoose from 'mongoose';
import { autoIncrementIntegerField } from '../utils/autoId.js';

const couponManagementSchema = new mongoose.Schema({
  _id: { type: Number },
  id: { type: Number, unique: true },
  user_id: { type: String, required: true },
  member_account: { type: String, required: true },
  the_amount: { type: Number, required: true },
  state: { type: String, enum: ['active', 'expired', 'used', 'cancelled'], default: 'active' },
  end_time: { type: Date, default: Date.now },
  add_time: { type: Date, default: Date.now },
  last_modified: { type: Date, default: Date.now },
  created_at: { type: Date, default: Date.now }
}, {
  timestamps: true
});


// Auto-increment ID starting from 3001
autoIncrementIntegerField(couponManagementSchema, {
  field: '_id',
  counterId: 'couponManagement__id',
  startFrom: 3001,
});

autoIncrementIntegerField(couponManagementSchema, {
  field: 'id',
  counterId: 'couponManagementId',
  startFrom: 3001,
});

// Create indexes for better query performance
couponManagementSchema.index({ user_id: 1 });
couponManagementSchema.index({ member_account: 1 });
couponManagementSchema.index({ end_time: -1 });
couponManagementSchema.index({ add_time: -1 });

export default mongoose.model('CouponManagement', couponManagementSchema);

