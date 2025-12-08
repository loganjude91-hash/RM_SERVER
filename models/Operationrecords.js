import mongoose from 'mongoose';
import { autoIncrementIntegerField } from '../utils/autoId.js';

const operationrecordsSchema = new mongoose.Schema({
  _id: { type: Number },
  id: { type: Number, unique: true },
  operation_account: { type: String, required: true },
  routing: { type: String, required: true },
  behavior: { type: String, required: true },
  operation_ip: { type: String, required: true },
  operating_location: { type: String, required: true },
  status_code: { type: String, required: true },
  operating_time: { type: Date, default: Date.now },
  created_at: { type: Date, default: Date.now }
}, {
  timestamps: true
});


// Auto-increment ID starting from 3001
autoIncrementIntegerField(operationrecordsSchema, {
  field: '_id',
  counterId: 'operationrecords__id',
  startFrom: 3000, // Will start from 3001
});

autoIncrementIntegerField(operationrecordsSchema, {
  field: 'id',
  counterId: 'operationrecordsId',
  startFrom: 3000, // Will start from 3001
});

// Create indexes for better query performance
operationrecordsSchema.index({ operation_account: 1 });
operationrecordsSchema.index({ operating_time: -1 });

export default mongoose.model('Operationrecords', operationrecordsSchema);

