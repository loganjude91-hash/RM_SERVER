import mongoose from 'mongoose';
import { autoIncrementIntegerField } from '../utils/autoId.js';

const loginRecordSchema = new mongoose.Schema({
  _id: { type: Number },
  id: { type: Number, unique: true },
  member_id: { type: String, required: true },
  member_account: { type: String, required: true },
  ip_address: { type: String, default: '' },
  nation: { type: String, default: '' },
  area: { type: String, default: '' },
  city: { type: String, default: '' },
  login_time: { type: Date, default: Date.now },
  state: { type: String, default: 'Online' },
  created_at: { type: Date, default: Date.now }
}, {
  timestamps: true
});

autoIncrementIntegerField(loginRecordSchema, {
  field: '_id',
  counterId: 'loginRecord__id',
});

autoIncrementIntegerField(loginRecordSchema, {
  field: 'id',
  counterId: 'loginRecordId',
});

export default mongoose.model('LoginRecord', loginRecordSchema);

