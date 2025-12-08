import mongoose from 'mongoose';
import { autoIncrementIntegerField } from '../utils/autoId.js';

const configurationCenterSchema = new mongoose.Schema({
  _id: { type: Number },
  id: { type: Number, unique: true },
  key: { type: String, required: true },
  label: { type: String, required: true },
  value: { type: String, required: true },
  scope: { type: String, required: true },
  description: { type: String, required: true },
  updated_at: { type: Date, default: Date.now },
  created_at: { type: Date, default: Date.now }
}, {
  timestamps: true
});


// Auto-increment ID starting from 3001
autoIncrementIntegerField(configurationCenterSchema, {
  field: '_id',
  counterId: 'configurationCenter__id',
  startFrom: 3001,
});

autoIncrementIntegerField(configurationCenterSchema, {
  field: 'id',
  counterId: 'configurationCenterId',
  startFrom: 3001,
});

// Create indexes for better query performance
configurationCenterSchema.index({ updated_at: -1 });

export default mongoose.model('ConfigurationCenter', configurationCenterSchema);

