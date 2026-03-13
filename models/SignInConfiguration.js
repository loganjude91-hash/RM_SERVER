import mongoose from 'mongoose';
import { autoIncrementIntegerField } from '../utils/autoId.js';

const signInConfigurationSchema = new mongoose.Schema({
  _id: { type: Number },
  id: { type: Number, unique: true },
  reward_type: { type: String, required: true, default: 'Sign-In Reward' },
  consecutive_check_in: { type: Number, required: true },
  award_amount: { type: Number, default: 0 },
  created_at: { type: Date, default: Date.now }
}, {
  timestamps: true,
  collection: 'SignInConfiguration'
});

autoIncrementIntegerField(signInConfigurationSchema, {
  field: '_id',
  counterId: 'signInConfiguration__id',
  startFrom: 3000, // Will start from 3001
});

autoIncrementIntegerField(signInConfigurationSchema, {
  field: 'id',
  counterId: 'signInConfigurationId',
  startFrom: 3000, // Will start from 3001
});

export default mongoose.model('SignInConfiguration', signInConfigurationSchema);





















