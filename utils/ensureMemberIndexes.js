import Member from '../models/Member.js';

const LEGACY_ACCOUNT_INDEX = 'account_1';

export const ensureMemberIndexes = async () => {
  const collection = Member.collection;
  if (!collection) return;

  const indexes = await collection.indexes();

  const legacyIndex = indexes.find((index) => index.name === LEGACY_ACCOUNT_INDEX);
  if (legacyIndex) {
    await collection.dropIndex(LEGACY_ACCOUNT_INDEX);
  }

  const hasAccountNumberIndex = indexes.some((index) => {
    if (!index.key) return false;
    const keys = Object.keys(index.key);
    return keys.length === 1 && index.key.account_number === 1;
  });

  if (!hasAccountNumberIndex) {
    await collection.createIndex({ account_number: 1 }, { unique: true });
  }
};




