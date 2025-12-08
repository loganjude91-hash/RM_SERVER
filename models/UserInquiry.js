import mongoose from 'mongoose';
import { autoIncrementIntegerField } from '../utils/autoId.js';

const userInquirySchema = new mongoose.Schema({
  _id: { type: Number },
  id: { type: Number, unique: true },
  user_id: { type: String, required: true },
  member_account: { type: String, required: true },
  content: { type: String, default: '' },
  reply: { type: String, default: '' },
  add_time: { type: Date, default: Date.now },
  reply_time: { type: Date },
  created_at: { type: Date, default: Date.now }
}, {
  timestamps: true
});

autoIncrementIntegerField(userInquirySchema, {
  field: '_id',
  counterId: 'userInquiry__id',
});

autoIncrementIntegerField(userInquirySchema, {
  field: 'id',
  counterId: 'userInquiryId',
});

export default mongoose.model('UserInquiry', userInquirySchema);

