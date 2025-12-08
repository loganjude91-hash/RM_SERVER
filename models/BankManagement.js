import mongoose from 'mongoose';
import { autoIncrementIntegerField } from '../utils/autoId.js';

const bankManagementSchema = new mongoose.Schema({
  _id: { type: Number },
  id: { type: Number, unique: true },
  bank_name: { type: String, required: true },
  account_name: { type: String, required: true },
  account_number: { type: String, required: true },
  branch: { type: String, required: true },
  ifsc_code: { type: String, required: true },
  status: { type: String, enum: ['Enable', 'Disable'], default: 'Enable' },
  updated_at: { type: Date, default: Date.now },
  created_at: { type: Date, default: Date.now }
}, {
  timestamps: true
});


// Auto-increment ID starting from 3001
autoIncrementIntegerField(bankManagementSchema, {
  field: '_id',
  counterId: 'bankManagement__id',
  startFrom: 3000, // Will start from 3001 (3000 + 1)
});

autoIncrementIntegerField(bankManagementSchema, {
  field: 'id',
  counterId: 'bankManagementId',
  startFrom: 3000, // Will start from 3001 (3000 + 1)
});

// Create indexes for better query performance
bankManagementSchema.index({ bank_name: 1 });
bankManagementSchema.index({ account_name: 1 });
bankManagementSchema.index({ account_number: 1 });
bankManagementSchema.index({ updated_at: -1 });

export default mongoose.model('BankManagement', bankManagementSchema);

