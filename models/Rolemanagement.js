import mongoose from 'mongoose';
import { autoIncrementIntegerField } from '../utils/autoId.js';

const rolemanagementSchema = new mongoose.Schema({
  _id: { type: Number },
  id: { type: Number, unique: true },
  role_name: { type: String, required: true, unique: true },
  state: { type: String, default: 'Enable', enum: ['Enable', 'Discontinued'] },
  add_time: { type: Date, default: Date.now },
  last_modified: { type: Date, default: Date.now },
  created_at: { type: Date, default: Date.now }
}, {
  timestamps: true
});


// Auto-increment ID starting from 2001
autoIncrementIntegerField(rolemanagementSchema, {
  field: '_id',
  counterId: 'rolemanagement__id',
  startFrom: 2000, // Will start from 2001
});

autoIncrementIntegerField(rolemanagementSchema, {
  field: 'id',
  counterId: 'rolemanagementId',
  startFrom: 2000, // Will start from 2001
});

// Create indexes for better query performance
rolemanagementSchema.index({ role_name: 1 });
rolemanagementSchema.index({ add_time: -1 });

export default mongoose.model('Rolemanagement', rolemanagementSchema);

