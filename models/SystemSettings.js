import mongoose from 'mongoose';
import { autoIncrementIntegerField } from '../utils/autoId.js';

const systemSettingsSchema = new mongoose.Schema({
  _id: { type: Number },
  id: { type: Number, unique: true },
  setting_key: { type: String, required: true, unique: true, trim: true },
  setting_value: { type: String, required: true, trim: true },
  setting_type: { type: String, enum: ['number', 'string', 'boolean'], default: 'string' },
  description: { type: String, trim: true },
  created_at: { type: Date, default: Date.now },
  updated_at: { type: Date, default: Date.now }
}, {
  timestamps: true
});

autoIncrementIntegerField(systemSettingsSchema, {
  field: '_id',
  counterId: 'systemSettings__id',
});

autoIncrementIntegerField(systemSettingsSchema, {
  field: 'id',
  counterId: 'systemSettingsId',
});

export default mongoose.model('SystemSettings', systemSettingsSchema);










