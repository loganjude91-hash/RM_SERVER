import mongoose from 'mongoose';
import LoginRecord from '../models/LoginRecord.js';
import Member from '../models/Member.js';
import { resolveLocationFromIpAndPhone } from '../utils/location.js';
import { buildAutoIdMatchValues, normalizeAutoIdValue } from '../utils/autoId.js';

const buildMemberAccountLabel = (member) => {
  if (!member) return '';
  const descriptors = [];
  if (member.virtual_number) {
    descriptors.push(`(${member.virtual_number})`);
  }
  if (member.online_status) {
    descriptors.push(`(${member.online_status})`);
  }
  return `${member.account_number}${descriptors.length ? ` ${descriptors.join(' ')}` : ''}`;
};

const resolveMemberIdentity = async ({ memberId, memberAccount, loginIdentifier }) => {
  if (memberId && memberAccount) {
    return { memberId: String(memberId), memberAccount };
  }

  const searchOptions = [];

  const appendMemberIdSearches = (value) => {
    const matches = buildAutoIdMatchValues(value);
    if (!matches?.length) return;
    matches.forEach(match => searchOptions.push({ member_id: match }));
  };

  if (memberId) {
    appendMemberIdSearches(memberId);
    // _id is now Int32 (Number), try to convert to number for _id search
    const numId = Number(memberId);
    if (!isNaN(numId)) {
      searchOptions.push({ _id: numId });
    }
  }

  if (memberAccount) {
    const trimmed = memberAccount.trim();
    if (trimmed) {
      searchOptions.push({ account_number: trimmed });
      searchOptions.push({ virtual_number: trimmed });
    }
  }

  if (loginIdentifier) {
    const trimmed = loginIdentifier.trim();
    if (trimmed) {
      searchOptions.push({ account_number: trimmed });
      searchOptions.push({ virtual_number: trimmed });
      appendMemberIdSearches(trimmed);
    }
  }

  let member = null;

  if (searchOptions.length) {
    member = await Member.findOne({ $or: searchOptions })
      .select('member_id account_number virtual_number online_status')
      .lean();
  }

  if (member) {
    return {
      memberId: normalizeAutoIdValue(member.member_id) || String(member._id), // _id is now Int32
      memberAccount: buildMemberAccountLabel(member),
    };
  }

  const fallbackSource = memberId || loginIdentifier || memberAccount || 'unknown';
  const fallbackId = normalizeAutoIdValue(fallbackSource) || String(fallbackSource);
  const fallbackAccount = memberAccount || loginIdentifier || String(fallbackSource);

  return {
    memberId: String(fallbackId),
    memberAccount: fallbackAccount,
  };
};

export const recordLoginActivity = async ({
  loginIdentifier = '',
  memberId,
  memberAccount,
  ipAddress = '',
  phoneNumber = '',
  loginTime = new Date(),
  locationData = null,
}) => {
  const identity = await resolveMemberIdentity({
    memberId,
    memberAccount,
    loginIdentifier,
  });

  const fallbackLocation = resolveLocationFromIpAndPhone(ipAddress, phoneNumber);
  const location = {
    nation: locationData?.nation ?? fallbackLocation.nation ?? '',
    area: locationData?.area ?? fallbackLocation.area ?? '',
    city: locationData?.city ?? fallbackLocation.city ?? '',
  };

  // Explicitly set state to 'Online' for new login records
  const loginRecordData = {
    member_id: identity.memberId,
    member_account: identity.memberAccount,
    ip_address: ipAddress || '',
    nation: location.nation || '',
    area: location.area || '',
    city: location.city || '',
    login_time: loginTime,
    state: 'Online', // Explicitly set to Online for new logins
  };
  
  console.log('Creating login record with state=Online:', {
    member_id: loginRecordData.member_id,
    member_account: loginRecordData.member_account,
    state: loginRecordData.state
  });
  
  const loginRecord = await LoginRecord.create(loginRecordData);
  
  // Verify the state was saved correctly
  if (loginRecord.state !== 'Online') {
    console.warn('⚠️ Warning: Login record state is not Online after creation:', loginRecord.state);
    // Force update to Online
    loginRecord.state = 'Online';
    await loginRecord.save();
  }
  
  return loginRecord;
};


