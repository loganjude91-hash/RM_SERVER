import mongoose from 'mongoose';
import { autoIncrementIntegerField } from '../utils/autoId.js';

const customerServiceManagementSchema = new mongoose.Schema({
  _id: { type: Number },
  id: { type: Number, unique: true },
  nickname: { type: String, required: true },
  channel: { type: String, required: true, enum: ['Telegram', 'WhatsApp', 'Email', 'LiveChat'] },
  contact: { type: String, required: true },
  online: { type: Boolean, required: true, default: false },
  updated_at: { type: Date, default: Date.now },
  created_at: { type: Date, default: Date.now }
}, {
  timestamps: true
});


// Auto-increment ID starting from 3001
autoIncrementIntegerField(customerServiceManagementSchema, {
  field: '_id',
  counterId: 'customerServiceManagement__id',
  startFrom: 3000, // Will start from 3001 (3000 + 1)
});

autoIncrementIntegerField(customerServiceManagementSchema, {
  field: 'id',
  counterId: 'customerServiceManagementId',
  startFrom: 3000, // Will start from 3001 (3000 + 1)
});

// Create indexes for better query performance
customerServiceManagementSchema.index({ nickname: 1 });
customerServiceManagementSchema.index({ updated_at: -1 });

export default mongoose.model('CustomerServiceManagement', customerServiceManagementSchema);

