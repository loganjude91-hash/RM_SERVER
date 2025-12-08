import mongoose from 'mongoose';
import { autoIncrementIntegerField } from '../utils/autoId.js';

const memberMessageSchema = new mongoose.Schema({
  _id: { type: Number },
  id: { type: Number, unique: true },
  member_id: { type: String, required: true },
  member_account: { type: String, required: true },
  title: { type: String, default: '' },
  content: { type: String, default: '' },
  reception_time: { type: Date, default: Date.now },
  add_time: { type: Date, default: Date.now },
  created_at: { type: Date, default: Date.now }
}, {
  timestamps: true
});

autoIncrementIntegerField(memberMessageSchema, {
  field: '_id',
  counterId: 'memberMessage__id',
});

autoIncrementIntegerField(memberMessageSchema, {
  field: 'id',
  counterId: 'memberMessageId',
});

export default mongoose.model('MemberMessage', memberMessageSchema);

