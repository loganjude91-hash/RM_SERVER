import mongoose from 'mongoose';
import { autoIncrementIntegerField } from '../utils/autoId.js';

const { Schema } = mongoose;

const articleTypeSchema = new Schema({
  _id: { type: Number },
  id: { type: Number, unique: true },
  name: { type: String, required: true, trim: true },
  slug: { type: String, required: true, trim: true },
  article_count: { type: Number, default: 0 },
  status: { type: String, default: 'visible', enum: ['visible', 'hidden'] },
  created_at: { type: Date, default: Date.now },
  updated_at: { type: Date, default: Date.now }
}, {
  _id: true,
  timestamps: true
});

// Auto-increment _id and id fields starting from 4001
autoIncrementIntegerField(articleTypeSchema, {
  field: '_id',
  counterId: 'articletype__id',
  startFrom: 4001
});

autoIncrementIntegerField(articleTypeSchema, {
  field: 'id',
  counterId: 'articletype_id',
  startFrom: 4001
});

const ArticleType = mongoose.model('ArticleType', articleTypeSchema);

export default ArticleType;























