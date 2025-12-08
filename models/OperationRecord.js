import mongoose from 'mongoose';
import { autoIncrementIntegerField } from '../utils/autoId.js';

const operationRecordSchema = new mongoose.Schema({
  _id: { type: Number },
  id: { type: Number, unique: true },
  operation_account: { type: String, required: true },
  routing: { type: String, default: '' },
  behavior: { type: String, default: '' },
  operation_ip: { type: String, default: '' },
  operating_location: { type: String, default: '' },
  status_code: { type: String, default: '' },
  operating_time: { type: Date, default: Date.now },
  created_at: { type: Date, default: Date.now }
}, {
  timestamps: true
});

autoIncrementIntegerField(operationRecordSchema, {
  field: '_id',
  counterId: 'operationRecord__id',
});

autoIncrementIntegerField(operationRecordSchema, {
  field: 'id',
  counterId: 'operationRecordId',
});

export default mongoose.model('OperationRecord', operationRecordSchema);

