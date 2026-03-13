import mongoose from 'mongoose';
import { autoIncrementField, autoIncrementIntegerField } from '../utils/autoId.js';

const { Schema } = mongoose;

const memberSchema = new Schema({
  _id: { type: Number },
  member_id: { type: String, unique: true, trim: true },
  account_number: { type: String, required: true, unique: true, trim: true },
  virtual_number: { type: String, default: '' },
  name: { type: String, default: '' },
  agent_account: { type: String, default: '' },
  agent_name: { type: String, default: '' },
  agent: { type: Number, ref: 'Administrator' },
  membership_level: { type: String, default: 'lv0' },
  membershipLevel: { type: Number, ref: 'MembershipLevel' },
  recommender: { type: String, default: '' },
  login_ip: { type: String, default: '' },
  register_ip: { type: String, default: '' },
  number_of_orders: { type: Number, default: 0 },
  max_orders: { type: Number, default: 30 },
  reset_task_attempts: { type: Number, default: -1 },
  reset_task_count: { type: Number, default: -1 },
  invitation_code: { type: String, default: '' },
  registration_time: { type: Date, default: Date.now },
  login_time: { type: Date },
  wallet_balance: { type: Number, default: 0 },
  withdraw_frozen_balance: { type: Number, default: 0 },
  explosive_order_freeze_balance: { type: Number, default: 0 },
  profit: { type: Number, default: 0 },
  state: { type: String, default: 'normal', enum: ['normal', 'disable'] },
  total_recharge: { type: Number, default: 0 },
  total_withdrawal: { type: Number, default: 0 },
  online_status: { type: String, default: 'Offline', enum: ['Online', 'Offline'] },
  is_virtual: { type: Boolean, default: false },
  trialbonusamount: { type: Number, default: 10000 },
  usermode: { type: String, default: 'Trial', enum: ['Trial', 'Active'] },
  creditscore: { type: Number, default: 100 },
  created_at: { type: Date, default: Date.now }
}, {
  timestamps: true
});

autoIncrementIntegerField(memberSchema, {
  field: '_id',
  counterId: 'member__id',
});

autoIncrementField(memberSchema, {
  field: 'member_id',
  counterId: 'member_member_id',
  pad: 4,
});

export default mongoose.model('Member', memberSchema);

