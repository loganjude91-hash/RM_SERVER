import mongoose from 'mongoose';
import { autoIncrementIntegerField } from '../utils/autoId.js';

const { Schema } = mongoose;

const articleListSchema = new Schema({
  _id: { type: Number },
  id: { type: Number, unique: true },
  title: { type: String, required: true, trim: true },
  to_sort: { type: Number, default: 0 },
  content: { type: String, default: '' },
  add_time: { type: Date, default: Date.now },
  change_time: { type: Date, default: Date.now },
  announcement_type: { type: String, default: 'Help Center', trim: true },
  created_at: { type: Date, default: Date.now },
  updated_at: { type: Date, default: Date.now }
}, {
  _id: true,
  timestamps: true
});

// Auto-increment _id and id fields starting from 3001
autoIncrementIntegerField(articleListSchema, {
  field: '_id',
  counterId: 'articlelist__id',
  startFrom: 3001
});

autoIncrementIntegerField(articleListSchema, {
  field: 'id',
  counterId: 'articlelist_id',
  startFrom: 3001
});

// Update change_time before save
articleListSchema.pre('save', function(next) {
  this.change_time = new Date();
  next();
});

const ArticleList = mongoose.model('ArticleList', articleListSchema);

export default ArticleList;























