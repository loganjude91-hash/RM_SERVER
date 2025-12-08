import mongoose from 'mongoose';
import { autoIncrementIntegerField } from '../utils/autoId.js';

const roleSchema = new mongoose.Schema({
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

autoIncrementIntegerField(roleSchema, {
  field: '_id',
  counterId: 'role__id',
  startFrom: 2000, // Will start from 2001
});

autoIncrementIntegerField(roleSchema, {
  field: 'id',
  counterId: 'roleId',
  startFrom: 2000, // Will start from 2001
});

export default mongoose.model('Role', roleSchema);

