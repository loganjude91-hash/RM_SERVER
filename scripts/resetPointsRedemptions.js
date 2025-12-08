import mongoose from 'mongoose';
import dotenv from 'dotenv';

import PointsRedemption from '../models/PointsRedemption.js';
import Counter from '../models/Counter.js';

dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/RatingAdmin';

async function resetCounters() {
  const counterIds = ['pointsredemption__id', 'pointsredemption_id'];

  await Promise.all(
    counterIds.map((id) =>
      Counter.findByIdAndUpdate(
        id,
        { seq: 2000 },
        { upsert: true, setDefaultsOnInsert: true }
      )
    )
  );
}

async function insertSamplePointsRedemptions() {
  const formatDateTime = (date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    const seconds = String(date.getSeconds()).padStart(2, '0');
    return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
  };

  const sampleRecords = [
    {
      member_id: '112561',
      member_account: '01988667969',
      product_name: 'iPhone 14 Pro Series',
      order_number: '011256120251121224217',
      consume_points: 8000.00,
      exchange_time: '2025-11-21 22:42:17',
      created_at: new Date('2025-11-21T22:42:17'),
    },
    {
      member_id: '112856',
      member_account: '01629824419',
      product_name: 'OnePlus 10T 5G',
      order_number: '011285620250708165051',
      consume_points: 4000.00,
      exchange_time: '2025-07-08 16:50:51',
      created_at: new Date('2025-07-08T16:50:51'),
    },
    {
      member_id: '112856',
      member_account: '01629824419',
      product_name: 'Xiaomi Mi 12 Pro 5G',
      order_number: '011285620250708160920',
      consume_points: 3000.00,
      exchange_time: '2025-07-08 16:09:20',
      created_at: new Date('2025-07-08T16:09:20'),
    },
    {
      member_id: '108442',
      member_account: '01779102516',
      product_name: 'Xiaomi Mi 12 Pro 5G',
      order_number: '010844220250316182520',
      consume_points: 3000.00,
      exchange_time: '2025-03-16 18:25:20',
      created_at: new Date('2025-03-16T18:25:20'),
    },
    {
      member_id: '103360',
      member_account: 'Habib123',
      product_name: 'Whirlpool Convertible 4-in-1 Cooling',
      order_number: '010336020250221154229',
      consume_points: 9699.00,
      exchange_time: '2025-02-21 15:42:29',
      created_at: new Date('2025-02-21T15:42:29'),
    },
    {
      member_id: '103360',
      member_account: 'Habib123',
      product_name: 'LG AI Convertible 6-in-1 Cooling',
      order_number: '010336020250221154221',
      consume_points: 19899.00,
      exchange_time: '2025-02-21 15:42:21',
      created_at: new Date('2025-02-21T15:42:21'),
    },
    {
      member_id: '104289',
      member_account: '01772224490',
      product_name: 'iQOO9 Pro 5G',
      order_number: '010428920250202075111',
      consume_points: 3800.00,
      exchange_time: '2025-02-02 07:51:11',
      created_at: new Date('2025-02-02T07:51:11'),
    },
  ];

  // Use save() so auto-increment middleware runs for numeric _id / id fields
  for (const data of sampleRecords) {
    const doc = new PointsRedemption(data);
    await doc.save();
  }
}

async function main() {
  try {
    console.log('Connecting to MongoDB for PointsRedemption reset...');
    await mongoose.connect(MONGODB_URI, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });

    console.log('Deleting existing PointsRedemption data...');
    await PointsRedemption.deleteMany({});

    console.log('Resetting PointsRedemption counters to start from 2001...');
    await resetCounters();

    console.log('Inserting sample PointsRedemption data...');
    await insertSamplePointsRedemptions();

    console.log('✅ PointsRedemption reset complete with fresh sample data.');
  } catch (err) {
    console.error('❌ Error resetting PointsRedemption tables:', err);
  } finally {
    await mongoose.disconnect();
    process.exit(0);
  }
}

main();


