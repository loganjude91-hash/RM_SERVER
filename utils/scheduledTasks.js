/**
 * Scheduled Tasks for the Application
 * 
 * This module handles all scheduled/cron jobs for the application:
 * - Daily reset of reset_task_attempts for active members
 */

import Member from '../models/Member.js';

/**
 * Reset reset_task_attempts to 0 for all active members daily
 * This allows bookings to be generated automatically each day
 * 
 * Should run daily at midnight (00:00) or at a configured time
 */
export const resetTaskAttemptsDaily = async () => {
  try {
    console.log('🔄 Starting daily reset_task_attempts reset...');
    
    // Find all active members (state === 'normal')
    const activeMembers = await Member.find({ state: 'normal' });
    console.log(`📊 Found ${activeMembers.length} active members to process`);
    
    let updatedCount = 0;
    let skippedCount = 0;
    
    for (const member of activeMembers) {
      // Only reset if reset_task_attempts is not already 0
      // This prevents unnecessary updates
      if (member.reset_task_attempts !== 0) {
        member.reset_task_attempts = 0;
        member.number_of_orders = 0; // Reset number_of_orders to 0 when resetting tasks
        await member.save();
        updatedCount++;
        console.log(`✅ Reset reset_task_attempts and number_of_orders for member ${member.account_number} (${member.name})`);
      } else {
        skippedCount++;
      }
    }
    
    console.log(`✅ Daily reset complete: ${updatedCount} updated, ${skippedCount} already at 0`);
    return {
      success: true,
      updated: updatedCount,
      skipped: skippedCount,
      total: activeMembers.length
    };
  } catch (error) {
    console.error('❌ Error in resetTaskAttemptsDaily:', error);
    return {
      success: false,
      error: error.message
    };
  }
};

/**
 * Manual trigger for testing
 * Can be called via API endpoint if needed
 */
export const triggerDailyReset = async () => {
  console.log('🔧 Manual trigger for daily reset_task_attempts');
  return await resetTaskAttemptsDaily();
};






