import mongoose from 'mongoose';
import { autoIncrementIntegerField } from '../utils/autoId.js';

const userInvitationCodeSchema = new mongoose.Schema({
  _id: { type: Number },
  id: { type: Number, unique: true },
  user_id: { type: String, required: true },
  invitation_code: { type: String, required: true },
  use_id: { type: String, default: '' },
  add_time: { type: Date, default: Date.now },
  usage_time: { type: Date },
  usage_status: { type: String, default: 'unused', enum: ['used', 'unused'] },
  created_at: { type: Date, default: Date.now }
}, {
  timestamps: true
});

autoIncrementIntegerField(userInvitationCodeSchema, {
  field: '_id',
  counterId: 'userInvitationCode__id',
});

autoIncrementIntegerField(userInvitationCodeSchema, {
  field: 'id',
  counterId: 'userInvitationCodeId',
});

export default mongoose.model('UserInvitationCode', userInvitationCodeSchema);

