import mongoose from 'mongoose';
import { autoIncrementIntegerField } from '../utils/autoId.js';

const { Schema } = mongoose;

const platformAgreementSchema = new Schema({
  _id: { type: Number },
  id: { type: Number, unique: true },
  title: { type: String, required: true, trim: true },
  content: {
    english: { type: String, default: '' },
    hindi: { type: String, default: '' },
    bengali: { type: String, default: '' }
  },
  change_time: { type: Date, default: Date.now },
  created_at: { type: Date, default: Date.now },
  updated_at: { type: Date, default: Date.now }
}, {
  _id: true,
  timestamps: true
});

// Auto-increment _id and id fields starting from 3001
autoIncrementIntegerField(platformAgreementSchema, {
  field: '_id',
  counterId: 'platformagreement__id',
  startFrom: 3001
});

autoIncrementIntegerField(platformAgreementSchema, {
  field: 'id',
  counterId: 'platformagreement_id',
  startFrom: 3001
});

// Update change_time before save
platformAgreementSchema.pre('save', function(next) {
  this.change_time = new Date();
  next();
});

const PlatformAgreement = mongoose.model('PlatformAgreement', platformAgreementSchema);

export default PlatformAgreement;























