import mongoose from 'mongoose';
import { autoIncrementIntegerField } from '../utils/autoId.js';

const { Schema } = mongoose;

const withdrawalManagementSchema = new Schema(
  {
    _id: { type: Number },
    id: { type: Number, unique: true },

    // Core identifiers
    // user_id was originally required, but some legacy records may not have it.
    // Make it optional to avoid validation errors when updating older data.
    user_id: { type: String }, // Member ID
    member_account: { type: String, required: true, trim: true },
    mail: { type: String, trim: true },

  // Transaction info
  order_number: { type: String, required: true, trim: true },
  withdrawal_amount: { type: Number, required: true, default: 0 },
  wallet_balance: { type: Number, default: 0 }, // Wallet balance snapshot at withdrawal time
  agent_name: { type: String, trim: true },
  card_type: { type: String, trim: true },
  name: { type: String, trim: true }, // Account holder name
  bank_number: { type: String, trim: true },
  ifsc: { type: String, trim: true },
  wallet_number: { type: String, trim: true },

    // Timing and status
    application_time: { type: Date, required: true, default: Date.now },
    processing_time: { type: Date },
    processing_status: {
      type: String,
      enum: ['Not processed', 'Processing', 'Success', 'Failed'],
      default: 'Not processed',
    },

    // Processing details
    freeze_reason: { type: String, trim: true },
    remark: { type: String, trim: true },

    created_at: { type: Date, default: Date.now },
    updated_at: { type: Date, default: Date.now },
  },
  {
    _id: true,
    timestamps: true,
  }
);

// Auto-increment IDs
autoIncrementIntegerField(withdrawalManagementSchema, {
  field: '_id',
  counterId: 'withdrawalManagement__id',
});

autoIncrementIntegerField(withdrawalManagementSchema, {
  field: 'id',
  counterId: 'withdrawalManagementId',
});

// Indexes for common queries
withdrawalManagementSchema.index({ member_account: 1 });
withdrawalManagementSchema.index({ user_id: 1 });
withdrawalManagementSchema.index({ order_number: 1 });
withdrawalManagementSchema.index({ processing_status: 1 });
withdrawalManagementSchema.index({ application_time: -1 });

export default mongoose.model('WithdrawalManagement', withdrawalManagementSchema);


