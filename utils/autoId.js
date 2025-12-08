import Counter from '../models/Counter.js';

const DIGIT_ONLY_REGEX = /^\d+$/;
const DEFAULT_PADDING = 4;

const buildCounterId = (modelName = 'default', field = 'id') => `${modelName}_${field}`;

export const formatSequenceValue = (sequence, { pad = DEFAULT_PADDING, prefix = '' } = {}) => {
  const target = Number(sequence);
  const safeValue = Number.isNaN(target) ? 0 : target;
  return `${prefix}${String(safeValue).padStart(pad, '0')}`;
};

export const getNextSequenceValue = async (counterId, { pad = DEFAULT_PADDING, prefix = '' } = {}) => {
  const resolvedId = counterId || buildCounterId();
  const counter = await Counter.findByIdAndUpdate(
    resolvedId,
    { $inc: { seq: 1 } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );
  return formatSequenceValue(counter.seq, { pad, prefix });
};

export const autoIncrementField = (schema, {
  field,
  pad = DEFAULT_PADDING,
  prefix = '',
  counterId,
  format,
} = {}) => {
  if (!field) {
    throw new Error('autoIncrementField requires a "field" option');
  }

  schema.pre('save', async function autoIdPreSave(next) {
    if (!this.isNew || this[field]) {
      return next();
    }

    const modelName = this.constructor?.modelName || schema?.options?.collection || 'model';
    const resolvedCounterId = counterId || buildCounterId(modelName, field);

    try {
      const nextValue = await getNextSequenceValue(resolvedCounterId, { pad, prefix });
      this[field] = typeof format === 'function'
        ? format(nextValue, { pad, prefix, field, counterId: resolvedCounterId })
        : nextValue;
      return next();
    } catch (error) {
      return next(error);
    }
  });
};

export const normalizeAutoIdValue = (value, { pad = DEFAULT_PADDING } = {}) => {
  if (value === undefined || value === null) return null;
  const trimmed = String(value).trim();
  if (!trimmed) return null;
  if (!DIGIT_ONLY_REGEX.test(trimmed)) return trimmed;
  const stripped = trimmed.replace(/^0+/, '');
  const normalized = stripped || '0';
  return normalized.padStart(pad, '0');
};

export const buildAutoIdMatchValues = (value, { pad = DEFAULT_PADDING } = {}) => {
  const normalized = normalizeAutoIdValue(value, { pad });
  if (!normalized) return null;

  const values = new Set();
  values.add(normalized);

  if (DIGIT_ONLY_REGEX.test(normalized)) {
    const numeric = Number(normalized);
    if (!Number.isNaN(numeric)) {
      values.add(numeric);
      values.add(String(numeric));
    }
  }

  return Array.from(values);
};

export const applyAutoIdFilter = (query, field, rawValue, options = {}) => {
  const matches = buildAutoIdMatchValues(rawValue, options);
  if (!matches || !matches.length) return query;
  query[field] = matches.length === 1 ? matches[0] : { $in: matches };
  return query;
};

export const DEFAULT_AUTO_ID_PADDING = DEFAULT_PADDING;

// Integer auto-increment functions (for Int32/Number type IDs)
export const getNextIntegerSequenceValue = async (counterId, startFrom = 2000) => {
  const resolvedId = counterId || buildCounterId();
  
  // Check if counter exists, if not or if it's less than startFrom, initialize to startFrom
  const existingCounter = await Counter.findById(resolvedId);
  if (!existingCounter || existingCounter.seq < startFrom) {
    // Initialize to startFrom so next increment is startFrom + 1
    await Counter.findByIdAndUpdate(
      resolvedId,
      { seq: startFrom },
      { upsert: true, setDefaultsOnInsert: true }
    );
  }
  
  const counter = await Counter.findByIdAndUpdate(
    resolvedId,
    { $inc: { seq: 1 } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );
  return counter.seq; // Return as integer, not string
};

export const autoIncrementIntegerField = (schema, {
  field,
  counterId,
  startFrom = 2000,
} = {}) => {
  if (!field) {
    throw new Error('autoIncrementIntegerField requires a "field" option');
  }

  schema.pre('save', async function autoIdPreSave(next) {
    // For _id field, always generate if not set (even if not new)
    // For other fields, only generate if document is new and field is not set
    const isIdField = field === '_id';
    const shouldSkip = isIdField ? !!this[field] : (!this.isNew || !!this[field]);
    
    if (shouldSkip) {
      return next();
    }

    const modelName = this.constructor?.modelName || schema?.options?.collection || 'model';
    const resolvedCounterId = counterId || buildCounterId(modelName, field);

    try {
      const nextValue = await getNextIntegerSequenceValue(resolvedCounterId, startFrom);
      this[field] = nextValue; // Store as integer
      return next();
    } catch (error) {
      return next(error);
    }
  });
};

