// Opening hours for the Barrackpore shop, the same every day and always worked
// out in Kolkata time. public/index.html repeats them for search engines;
// openingHours.test.js keeps the two in step.

const SHOP_TIME_ZONE = 'Asia/Kolkata';

export const OPENING_HOUR = 12;
export const CLOSING_HOUR = 22;

/** The hours as people say them. */
export const HOURS_LABEL = '12 noon to 10 pm';

/**
 * @param {Date} now The moment to read.
 * @returns {number} The hour in Kolkata, from 0 to 23.
 */
export function shopHour(now) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: SHOP_TIME_ZONE, hour: '2-digit', hour12: false }).formatToParts(now);
  return Number(parts.find((part) => part.type === 'hour').value) % 24;
}

/**
 * @param {Date} now The moment to describe.
 * @returns {string} Whether the shop is open, in one short sentence.
 */
export function openStatus(now) {
  const hour = shopHour(now);
  if (hour >= CLOSING_HOUR) return 'Opens at 12 noon tomorrow';
  if (hour < OPENING_HOUR) return 'Opens at 12 noon today';
  return 'Open now, until 10 pm';
}
