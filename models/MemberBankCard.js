import mongoose from 'mongoose';
import { autoIncrementIntegerField } from '../utils/autoId.js';

const memberBankCardSchema = new mongoose.Schema({
  _id: { type: Number },
  id: { type: Number, unique: true },
  member_id: { type: String, required: true },
  member_account: { type: String, required: true },
  card_type: { type: String, default: '' },
  bank_name: { type: String, default: '' },
  upi: { type: String, default: '' },
  ifsc: { type: String, default: '' },
  bank_card_number: { type: String, default: '' },
  usdt_address: { type: String, default: '' },
  add_time: { type: Date, default: Date.now },
  last_modified: { type: Date, default: Date.now },
  created_at: { type: Date, default: Date.now }
}, {
  timestamps: true
});

autoIncrementIntegerField(memberBankCardSchema, {
  field: '_id',
  counterId: 'memberBankCard__id',
});

autoIncrementIntegerField(memberBankCardSchema, {
  field: 'id',
  counterId: 'memberBankCardId',
});

export default mongoose.model('MemberBankCard', memberBankCardSchema);

