const API_BASE = 'http://localhost:3001/api';

const seedCardDrawRecordsViaAPI = async () => {
  try {
    console.log('📝 Adding sample card draw records via API...');
    
    const now = new Date();
    
    // Sample records with variety of reward types and lottery statuses
    const sampleRecords = [
      {
        user_id: '1001',
        member_account: 'MEHDI1',
        reward_type: 'Cash Prize',
        reward_prize: 100.50,
        draw_before_order: 5,
        lottery_status: 'Claimed',
        add_time: new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000),
        last_modified: new Date(now.getTime() - 1 * 24 * 60 * 60 * 1000),
      },
      {
        user_id: '1001',
        member_account: 'MEHDI1',
        reward_type: 'Bonus Points',
        reward_prize: 500,
        draw_before_order: 3,
        lottery_status: 'Pending',
        add_time: new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000),
        last_modified: new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000),
      },
      {
        user_id: '1001',
        member_account: 'MEHDI1',
        reward_type: 'Gift Card',
        reward_prize: 250.00,
        draw_before_order: 10,
        lottery_status: 'Claimed',
        add_time: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000),
        last_modified: new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000),
      },
      {
        user_id: '1001',
        member_account: 'MEHDI1',
        reward_type: 'Jackpot',
        reward_prize: 1000.00,
        draw_before_order: 1,
        lottery_status: 'Pending',
        add_time: new Date(now.getTime() - 10 * 24 * 60 * 60 * 1000),
        last_modified: new Date(now.getTime() - 10 * 24 * 60 * 60 * 1000),
      },
      {
        user_id: '1001',
        member_account: 'MEHDI1',
        reward_type: 'Discount Coupon',
        reward_prize: 50.00,
        draw_before_order: 15,
        lottery_status: 'Expired',
        add_time: new Date(now.getTime() - 15 * 24 * 60 * 60 * 1000),
        last_modified: new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000),
      },
      {
        user_id: '1001',
        member_account: 'MEHDI1',
        reward_type: 'Free Spin',
        reward_prize: 3,
        draw_before_order: 7,
        lottery_status: 'Claimed',
        add_time: new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000),
        last_modified: new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000),
      },
      {
        user_id: '1001',
        member_account: 'MEHDI1',
        reward_type: 'VIP Points',
        reward_prize: 1000,
        draw_before_order: 20,
        lottery_status: 'Pending',
        add_time: new Date(now.getTime() - 1 * 24 * 60 * 60 * 1000),
        last_modified: new Date(now.getTime() - 1 * 24 * 60 * 60 * 1000),
      },
      {
        user_id: '1001',
        member_account: 'MEHDI1',
        reward_type: 'Cash Prize',
        reward_prize: 200.00,
        draw_before_order: 12,
        lottery_status: 'Cancelled',
        add_time: new Date(now.getTime() - 8 * 24 * 60 * 60 * 1000),
        last_modified: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000),
      },
      {
        user_id: '1001',
        member_account: 'MEHDI1',
        reward_type: 'Bonus Points',
        reward_prize: 750,
        draw_before_order: 6,
        lottery_status: 'Claimed',
        add_time: new Date(now.getTime() - 4 * 24 * 60 * 60 * 1000),
        last_modified: new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000),
      },
      {
        user_id: '1001',
        member_account: 'MEHDI1',
        reward_type: 'Gift Card',
        reward_prize: 150.00,
        draw_before_order: 8,
        lottery_status: 'Pending',
        add_time: new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000),
        last_modified: new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000),
      },
    ];

    console.log('✨ Adding records via API (backend server must be running on port 3001)');
    console.log('⚠️  Record IDs will be auto-assigned by the database starting from 3001\n');

    let createdCount = 0;
    for (const recordData of sampleRecords) {
      try {
        const response = await fetch(`${API_BASE}/events/card-draw`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(recordData),
        });

        if (response.ok) {
          const created = await response.json();
          console.log(`✓ Created record with ID: ${created.id || created._id}`);
          createdCount++;
        } else {
          const error = await response.json();
          console.log(`✗ Failed to create record: ${error.message}`);
        }
      } catch (error) {
        console.log(`✗ Error creating record: ${error.message}`);
      }
    }

    console.log(`\n✨ Successfully created ${createdCount} out of ${sampleRecords.length} card draw records!\n`);
    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
};

seedCardDrawRecordsViaAPI();

