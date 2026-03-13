import mongoose from 'mongoose';
import Rule from '../models/Rule.js';
import { MONGODB_URI } from '../config/database.js';

const rulesData = [
  // Header Rule (Red Box Area)
  {
    ruletext: 'Rules Descriptions',
    ruletype: 'Booking',
    contenttype: 'Header',
    status: 'Active',
    sort_order: 0
  },
  // Body Rules (Yellow Box Area) - 8 rules
  {
    ruletext: 'One mobile phone number can only be registered for one account. In order to prevent malicious use or a series of illegal acts, and entrust the platform to set the corresponding progress rules. The system will automatically match orders for the agent members when they In doing evaluation. After completing the the evaluations every day, the amount can be withdrawn to the pre-set or bind bank account. The platform Deposit only allows owner of the account to transfer money, other people or anonymous\'s transfer will affect the security of the account.',
    ruletype: 'Booking',
    contenttype: 'Body',
    status: 'Active',
    sort_order: 1
  },
  {
    ruletext: 'Each account needs to complete all the ratings daily.',
    ruletype: 'Booking',
    contenttype: 'Body',
    status: 'Active',
    sort_order: 2
  },
  {
    ruletext: 'All ratings are randomly distributed by the system, so it is impossible to change, cancel or skip after receiving the rating',
    ruletype: 'Booking',
    contenttype: 'Body',
    status: 'Active',
    sort_order: 3
  },
  {
    ruletext: 'Each order offered by different merchants, so the profit is naturally different. So, every time you need to get the bank account from customer service before you make the Deposit. You need to reconfirm the bank account with the customer service.',
    ruletype: 'Booking',
    contenttype: 'Body',
    status: 'Active',
    sort_order: 4
  },
  {
    ruletext: 'The platform is open from 10:00 a.m. to 10:00 p.m. Users can submit ratings during the platform\'s business hours.',
    ruletype: 'Booking',
    contenttype: 'Body',
    status: 'Active',
    sort_order: 5
  },
  {
    ruletext: 'If you do not make the Deposit after 15 minutes, you will need to reconfirmed the account with customer service. In order to prevent unnecessary troubles for on going transaction.',
    ruletype: 'Booking',
    contenttype: 'Body',
    status: 'Active',
    sort_order: 6
  },
  {
    ruletext: 'The platform will not taking the responsible if you make the transfer to the wrong or expired time validation bank account',
    ruletype: 'Booking',
    contenttype: 'Body',
    status: 'Active',
    sort_order: 7
  },
  {
    ruletext: 'Minimum withdrawal amount is ৳500.00',
    ruletype: 'Booking',
    contenttype: 'Body',
    status: 'Active',
    sort_order: 8
  },
  // Footer Rule (Green Box Area)
  {
    ruletext: 'Note: Please do not use the same person\'s bank card information to register this platform account repeatedly to avoid data errors. Once the bank card has been bound at a single account and it can\'t be changed anymore, unless the bank account has some problem that can\'t receive withdrawal.',
    ruletype: 'Booking',
    contenttype: 'Footer',
    status: 'Active',
    sort_order: 9
  }
];

async function seedRules() {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    // Clear existing Booking rules
    await Rule.deleteMany({ ruletype: 'Booking' });
    console.log('🗑️  Cleared existing Booking rules');

    // Insert new rules
    for (const ruleData of rulesData) {
      const rule = new Rule(ruleData);
      await rule.save();
      console.log(`✅ Inserted rule: ${ruleData.contenttype} - ${ruleData.ruletext.substring(0, 50)}...`);
    }

    console.log(`\n✅ Successfully seeded ${rulesData.length} rules`);
    console.log(`   - Header: 1`);
    console.log(`   - Body: 8`);
    console.log(`   - Footer: 1`);

    await mongoose.disconnect();
    console.log('✅ Disconnected from MongoDB');
  } catch (error) {
    console.error('❌ Error seeding rules:', error);
    process.exit(1);
  }
}

seedRules();
