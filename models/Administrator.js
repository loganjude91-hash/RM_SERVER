import mongoose from 'mongoose';
import { decryptPassword, hashPassword } from '../utils/password.js';
import { autoIncrementIntegerField } from '../utils/autoId.js';

const administratorSchema = new mongoose.Schema({
  _id: { type: Number },
  id: { type: Number, unique: true },
  username: { type: String, required: true, unique: true, trim: true },
  uRole: { type: String, default: 'Administrator', trim: true },
  password_hash: { type: String, default: '' },
  password_encrypted: { type: String, default: '' },
  status: { type: String, default: 'Enable', enum: ['Enable', 'Disable'] },
  last_login_time: { type: Date },
  add_time: { type: Date, default: Date.now },
  last_modified: { type: Date, default: Date.now },
  last_work_time: { type: Date },
  created_at: { type: Date, default: Date.now }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

autoIncrementIntegerField(administratorSchema, {
  field: '_id',
  counterId: 'administrator__id',
});

autoIncrementIntegerField(administratorSchema, {
  field: 'id',
  counterId: 'administratorId',
});

administratorSchema.virtual('role').get(function() {
  return this.uRole;
});

administratorSchema.virtual('state')
  .get(function() {
    return this.status;
  })
  .set(function(value) {
    this.status = value;
  });

administratorSchema.methods.getPlainPassword = function() {
  if (this.password_encrypted) {
    return decryptPassword(this.password_encrypted);
  }
  return '';
};

administratorSchema.methods.comparePassword = function(password) {
  if (!password) return false;
  
  const trimmedPassword = password.trim();
  
  // First try: Compare with decrypted password
  if (this.password_encrypted && this.password_encrypted.trim() !== '') {
    try {
      const decrypted = decryptPassword(this.password_encrypted);
      if (decrypted && decrypted === trimmedPassword) {
        return true;
      }
    } catch (error) {
      console.error('Error decrypting password:', error.message);
    }
  }
  
  // Second try: Compare with hashed password
  if (this.password_hash && this.password_hash.trim() !== '') {
    const hashedInput = hashPassword(trimmedPassword);
    if (hashedInput && this.password_hash === hashedInput) {
      return true;
    }
  }
  
  return false;
};

export default mongoose.model('Administrator', administratorSchema);

