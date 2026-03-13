import mongoose from 'mongoose';
import { autoIncrementIntegerField } from '../utils/autoId.js';

const channelManagementSchema = new mongoose.Schema(
  {
    _id: { type: Number },
    id: { type: Number, unique: true },

    // Business fields
    channel_name: { type: String, required: true },
    channel_provider: { type: String, default: '' },
    channel_coding: { type: String, default: '' },
    account_number: { type: String, default: '' },
    bank: { type: String, default: '' },
    default_amount: { type: Number, default: 0 },
    channel_type: { type: String, default: '' },
    state: {
      type: String,
      enum: ['online', 'offline'],
      default: 'online',
    },
    change_time: { type: Date, default: Date.now },

    created_at: { type: Date, default: Date.now },
  },
  {
    timestamps: true,
  }
);

// Auto-increment integer IDs starting from 2001 (handled by helper)
autoIncrementIntegerField(channelManagementSchema, {
  field: '_id',
  counterId: 'channelManagement__id',
});

autoIncrementIntegerField(channelManagementSchema, {
  field: 'id',
  counterId: 'channelManagementId',
});

// Helpful indexes
channelManagementSchema.index({ channel_name: 1 });
channelManagementSchema.index({ channel_provider: 1 });
channelManagementSchema.index({ channel_type: 1 });
channelManagementSchema.index({ state: 1 });
channelManagementSchema.index({ change_time: -1 });

export default mongoose.model('ChannelManagement', channelManagementSchema);
























