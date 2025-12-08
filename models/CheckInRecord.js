import mongoose from 'mongoose';
import { autoIncrementIntegerField } from '../utils/autoId.js';

const checkInRecordSchema = new mongoose.Schema({
  _id: { type: Number },
  id: { type: Number, unique: true },
  user_id: { type: String, required: true },
  member_account: { type: String, required: true },
  check_in_date: { type: Date, default: Date.now },
  check_in_days: { type: Number, default: 1 },
  award_amount: { type: Number, default: 0 },
  check_in_time: { type: Date, default: Date.now },
  created_at: { type: Date, default: Date.now }
}, {
  timestamps: true,
  collection: 'SignInManagement'
});

autoIncrementIntegerField(checkInRecordSchema, {
  field: '_id',
  counterId: 'checkInRecord__id',
  startFrom: 3000, // Will start from 3001
});

autoIncrementIntegerField(checkInRecordSchema, {
  field: 'id',
  counterId: 'checkInRecordId',
  startFrom: 3000, // Will start from 3001
});

export default mongoose.model('CheckInRecord', checkInRecordSchema);

