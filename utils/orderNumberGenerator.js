/**
 * Generate order number in format: YYYYMMDD + user_id (4 digits) + daily_sequence (4 digits)
 * Daily sequence starts from 1001 for the first order of the day
 * 
 * Example: 20251129 + 0001 + 1001 = 2025112900011001
 * 
 * @param {Date} completeTime - The complete_time date
 * @param {String} userId - The user_id
 * @param {Number} dailySequence - The sequence number for the day (starting from 1001)
 * @returns {String} Order number in format: YYYYMMDD + user_id (4 digits) + dailySequence (4 digits)
 */
export const generateOrderNumber = (completeTime, userId, dailySequence) => {
  if (!completeTime) {
    // If no complete_time, use current date
    completeTime = new Date();
  }
  
  // Format date as YYYYMMDD
  const year = completeTime.getFullYear();
  const month = String(completeTime.getMonth() + 1).padStart(2, '0');
  const day = String(completeTime.getDate()).padStart(2, '0');
  const dateStr = `${year}${month}${day}`;
  
  // Pad user_id to 4 digits
  const userIdPadded = String(userId).padStart(4, '0');
  
  // Pad daily_sequence to 4 digits (already starts from 1001, but ensure 4 digits)
  const sequencePadded = String(dailySequence).padStart(4, '0');
  
  // Combine: date (8 digits) + user_id (4 digits) + daily_sequence (4 digits)
  const orderNumber = `${dateStr}${userIdPadded}${sequencePadded}`;
  
  return orderNumber;
};

/**
 * Generate order numbers for existing orders
 * Groups orders by date (complete_time) and user_id, then assigns sequence numbers
 * 
 * @param {Array} orders - Array of orders sorted by id (min to max)
 * @returns {Array} Orders with ordernumber field added
 */
export const generateOrderNumbersForExisting = (orders) => {
  // Group orders by date (YYYYMMDD) and user_id
  // Use a separator that won't appear in user_id
  const SEPARATOR = '|||';
  const grouped = {};
  
  orders.forEach(order => {
    const completeTime = order.complete_time || order.purchase_time || new Date();
    const year = completeTime.getFullYear();
    const month = String(completeTime.getMonth() + 1).padStart(2, '0');
    const day = String(completeTime.getDate()).padStart(2, '0');
    const dateKey = `${year}${month}${day}`;
    const groupKey = `${dateKey}${SEPARATOR}${order.user_id}`;
    
    if (!grouped[groupKey]) {
      grouped[groupKey] = [];
    }
    grouped[groupKey].push(order);
  });
  
  // Generate order numbers for each group
  const result = [];
  Object.keys(grouped).forEach(groupKey => {
    const groupOrders = grouped[groupKey];
    const parts = groupKey.split(SEPARATOR);
    const dateStr = parts[0];
    const userId = parts.slice(1).join(SEPARATOR); // Rejoin in case user_id had the separator
    
    // Assign sequence numbers starting from 1001
    groupOrders.forEach((order, index) => {
      const dailySequence = 1001 + index;
      order.ordernumber = generateOrderNumber(
        order.complete_time || order.purchase_time || new Date(),
        userId,
        dailySequence
      );
      result.push(order);
    });
  });
  
  return result;
};












