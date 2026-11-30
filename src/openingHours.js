// Opening hours for the Barrackpore shop, always worked out in Kolkata time.
// public/index.html repeats them for search engines; openingHours.test.js
// keeps the two in step.

const SHOP_TIME_ZONE = 'Asia/Kolkata';
const MONDAY = 1;
const DAY_CODES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const CLOSING_HOUR = 22;
export const EARLIEST_OPENING_HOUR = 12;

/** Days in the order the Visit page lists them; `day` matches Date.getDay(). */
export const WEEK = Object.freeze([
  { day: 1, name: 'Monday' },
  { day: 2, name: 'Tuesday' },
  { day: 3, name: 'Wednesday' },
  { day: 4, name: 'Thursday' },
  { day: 5, name: 'Friday' },
  { day: 6, name: 'Saturday' },
  { day: 0, name: 'Sunday' },
]);

/**
 * @param {number} day Day of the week, 0 for Sunday.
 * @returns {number} The hour the shop opens that day, on a 24-hour clock.
 */
export function openingHour(day) {
  return day === MONDAY ? 16 : EARLIEST_OPENING_HOUR;
}

/**
 * @param {number} hour Hour from 12 to 23.
 * @returns {string} The hour as people say it, such as '4 pm'.
 */
export function hourLabel(hour) {
  return hour === 12 ? '12 noon' : `${hour - 12} pm`;
}

/**
 * @param {number} day Day of the week, 0 for Sunday.
 * @returns {string} That day's hours, such as '12 noon to 10 pm'.
 */
export function hoursLabel(day) {
  return `${hourLabel(openingHour(day))} to ${hourLabel(CLOSING_HOUR)}`;
}

/**
 * @param {Date} now The moment to read.
 * @returns {{day: number, hour: number}} Day of the week and hour in Kolkata.
 */
export function shopClock(now) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: SHOP_TIME_ZONE, weekday: 'short', hour: '2-digit', hour12: false,
    }).formatToParts(now).map((part) => [part.type, part.value]),
  );
  return { day: DAY_CODES.indexOf(parts.weekday), hour: Number(parts.hour) % 24 };
}

/**
 * @param {Date} now The moment to describe.
 * @returns {string} Whether the shop is open, in one short sentence.
 */
export function openStatus(now) {
  const { day, hour } = shopClock(now);
  if (hour >= CLOSING_HOUR) return `Opens at ${hourLabel(openingHour((day + 1) % 7))} tomorrow`;
  if (hour < openingHour(day)) return `Opens at ${hourLabel(openingHour(day))} today`;
  return `Open now, until ${hourLabel(CLOSING_HOUR)}`;
}
