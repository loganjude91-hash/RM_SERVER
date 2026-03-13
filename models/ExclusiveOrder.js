import mongoose from 'mongoose';
import { autoIncrementIntegerField } from '../utils/autoId.js';

const exclusiveOrderSchema = new mongoose.Schema({
  _id: { type: Number },
  id: { type: Number, unique: true },
  member_id: { type: String, required: true },
  member_account: { type: String },
  special_product_id: { type: Number, required: true }, // Product ID from PackagedGood
  start_singular: { type: Number, required: true }, // Open Singular / Order Number
  commodity_price: { type: Number, required: true }, // Price
  product_type: { type: String, default: '' }, // Type (e.g., "digital package 1.00")
  status: { type: String, default: 'Pending', enum: ['Pending', 'Active', 'Completed', 'Cancelled'] },
  created_at: { type: Date, default: Date.now },
  updated_at: { type: Date, default: Date.now }
}, {
  timestamps: true
});

autoIncrementIntegerField(exclusiveOrderSchema, {
  field: '_id',
  counterId: 'exclusiveorder__id',
});

autoIncrementIntegerField(exclusiveOrderSchema, {
  field: 'id',
  counterId: 'exclusiveorderId',
});

export default mongoose.model('ExclusiveOrder', exclusiveOrderSchema);


