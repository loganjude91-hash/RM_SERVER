import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Member from '../models/Member.js';
import MemberBankCard from '../models/MemberBankCard.js';
import MemberMessage from '../models/MemberMessage.js';
import LoginRecord from '../models/LoginRecord.js';
import CheckInRecord from '../models/CheckInRecord.js';
import RechargeReward from '../models/RechargeReward.js';
import LotteryManagement from '../models/LotteryManagement.js';
import CardDrawRecord from '../models/CardDrawRecord.js';
import CouponRecord from '../models/CouponRecord.js';
import ResetMissionReward from '../models/ResetMissionReward.js';
import Counter from '../models/Counter.js';
import { formatSequenceValue, buildAutoIdMatchValues } from '../utils/autoId.js';

dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/RatingAdmin';

const referenceCollections = [
  { label: 'MemberBankCard', model: MemberBankCard, field: 'member_id' },
  { label: 'MemberMessage', model: MemberMessage, field: 'member_id' },
  { label: 'LoginRecord', model: LoginRecord, field: 'member_id' },
  { label: 'CheckInRecord', model: CheckInRecord, field: 'user_id' },
  { label: 'RechargeReward', model: RechargeReward, field: 'user_id' },
  { label: 'LotteryManagement', model: LotteryManagement, field: 'user_id' },
  { label: 'CardDrawRecord', model: CardDrawRecord, field: 'user_id' },
  { label: 'CouponRecord', model: CouponRecord, field: 'user_id' },
  { label: 'ResetMissionReward', model: ResetMissionReward, field: 'user_id' },
];

const run = async () => {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    const members = await Member.find()
      .sort({ created_at: 1, _id: 1 })
      .select('_id member_id')
      .lean();

    if (!members.length) {
      console.log('ℹ️  No members found; nothing to resequence.');
      await mongoose.disconnect();
      return;
    }

    const mappings = [];

    for (let index = 0; index < members.length; index += 1) {
      const member = members[index];
      const newId = formatSequenceValue(index + 1);
      const variants = buildAutoIdMatchValues(member.member_id) || [];
      mappings.push({
        documentId: member._id,
        previousValues: variants,
        newId,
      });

      if (member.member_id !== newId) {
        await Member.updateOne({ _id: member._id }, { $set: { member_id: newId } });
      }
    }

    await Counter.findByIdAndUpdate(
      'member_member_id',
      { $set: { seq: members.length } },
      { upsert: true, setDefaultsOnInsert: true }
    );

    for (const { label, model, field } of referenceCollections) {
      const bulkOps = mappings
        .filter(mapping => mapping.previousValues.length)
        .map(mapping => ({
          updateMany: {
            filter: { [field]: { $in: mapping.previousValues } },
            update: { $set: { [field]: mapping.newId } },
          },
        }));

      if (!bulkOps.length) {
        console.log(`ℹ️  ${label}: no references to update.`);
        continue;
      }

      const result = await model.bulkWrite(bulkOps, { ordered: false });
      console.log(`🔄 ${label}: standardized ${result.modifiedCount || 0} record(s)`);
    }

    await mongoose.disconnect();
    console.log('✨ Member IDs resequenced successfully starting from 0001.');
  } catch (error) {
    console.error('❌ Error while resequencing member IDs:', error);
    await mongoose.disconnect();
    process.exit(1);
  }
};

run();


