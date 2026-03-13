import mongoose from 'mongoose';
import { decryptPassword, hashPassword } from '../utils/password.js';
import { autoIncrementIntegerField } from '../utils/autoId.js';

const userSchema = new mongoose.Schema({
  _id: { type: Number },
  id: { type: Number, unique: true },
  name: { type: String, default: '' },
  country_code: { type: String, default: '' },
  mobile_number: { type: String, required: true, unique: true },
  password_hash: { type: String, default: '' },
  password_encrypted: { type: String, default: '' },
  password_plain: { type: String, default: '' }, // legacy support
  withdrawal_password_hash: { type: String, default: '' },
  withdrawal_password_encrypted: { type: String, default: '' },
  invitation_code: { type: String, default: '' },
  role: { type: String, default: 'User', enum: ['User', 'Admin'] },
  status: { type: String, default: 'InActive', enum: ['Active', 'InActive', 'active', 'inactive'] },
  created_at: { type: Date, default: Date.now }
}, {
  timestamps: true
});

autoIncrementIntegerField(userSchema, {
  field: '_id',
  counterId: 'user__id',
});

autoIncrementIntegerField(userSchema, {
  field: 'id',
  counterId: 'userId',
});

userSchema.methods.getPlainPassword = function() {
  if (this.password_encrypted) {
    const value = decryptPassword(this.password_encrypted);
    if (value) return value;
  }
  if (this.password_plain) return this.password_plain;
  return '';
};

userSchema.methods.comparePassword = function(password) {
  if (!password) return false;
  const plain = this.getPlainPassword();
  if (plain) return plain === password;
  if (this.password_hash) {
    return this.password_hash === hashPassword(password);
  }
  if (this.password) { // legacy field
    return this.password === hashPassword(password);
  }
  return false;
};

userSchema.methods.compareWithdrawalPassword = function(password) {
  if (!password) return false;
  // Try to decrypt and compare
  if (this.withdrawal_password_encrypted) {
    const decrypted = decryptPassword(this.withdrawal_password_encrypted);
    if (decrypted) return decrypted === password;
  }
  // Fallback to hash comparison
  if (this.withdrawal_password_hash) {
    return this.withdrawal_password_hash === hashPassword(password);
  }
  return false;
};

export default mongoose.model('User', userSchema);

