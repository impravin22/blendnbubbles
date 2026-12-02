/**
 * Dates: pure calendar helpers. No Google services, so plain Node can test it.
 *
 * Kolkata has no daylight saving, so a fixed offset is exact and the result
 * never depends on the time zone of the machine or of the spreadsheet.
 */
const KOLKATA_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;
const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
  'August', 'September', 'October', 'November', 'December'];
const SHORT_NAME_LENGTH = 3;
/** Days into the next month during which a month may still be approved. */
const MONTH_GRACE_DAYS = 3;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Pads a number to two digits.
 * @param {number} value A whole number from 0 to 99.
 * @return {string} Two digits.
 */
function twoDigits_(value) {
  return value < 10 ? '0' + value : String(value);
}

/**
 * Formats an hour and minute for people.
 * @param {number} hour 0 to 23.
 * @param {number} minute 0 to 59.
 * @return {string} For example "9:58 pm".
 */
function clockText_(hour, minute) {
  const suffix = hour < 12 ? 'am' : 'pm';
  return (hour % 12 || 12) + ':' + twoDigits_(minute) + ' ' + suffix;
}

/**
 * Describes an instant as the calendar day in Kolkata.
 * @param {Date} instant Any point in time.
 * @return {{year: number, month: number, day: number, weekday: string,
 *   tab: string, dateKey: string, timestamp: string, timeText: string,
 *   dayText: string}} The Kolkata day, the month tab's name and texts for people.
 */
function kolkataNow_(instant) {
  const local = new Date(instant.getTime() + KOLKATA_OFFSET_MS);
  const year = local.getUTCFullYear();
  const month = local.getUTCMonth() + 1;
  const day = local.getUTCDate();
  const hour = local.getUTCHours();
  const minute = local.getUTCMinutes();
  const weekdayName = WEEKDAY_NAMES[local.getUTCDay()];
  const monthName = MONTH_NAMES[month - 1];
  const dateKey = [year, twoDigits_(month), twoDigits_(day)].join('-');
  const time = [hour, minute, local.getUTCSeconds()].map(twoDigits_).join(':');
  return {
    year: year,
    month: month,
    day: day,
    weekday: weekdayName.slice(0, SHORT_NAME_LENGTH),
    tab: monthName.slice(0, SHORT_NAME_LENGTH),
    dateKey: dateKey,
    timestamp: dateKey + ' ' + time,
    timeText: clockText_(hour, minute),
    dayText: weekdayName + ' ' + day + ' ' + monthName,
  };
}

/**
 * Reads a date key.
 * @param {*} dateKey For example "2026-12-03".
 * @return {?{year: number, month: number, day: number, weekday: string,
 *   tab: string, dateKey: string, dayText: string}} Null when there is no such day.
 */
function dateParts_(dateKey) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateKey));
  if (!match) return null;
  const numbers = match.slice(1).map(Number);
  const instant = new Date(Date.UTC(numbers[0], numbers[1] - 1, numbers[2]));
  const isReal = instant.getUTCMonth() === numbers[1] - 1 && instant.getUTCDate() === numbers[2];
  if (!isReal) return null;
  const weekdayName = WEEKDAY_NAMES[instant.getUTCDay()];
  const monthName = MONTH_NAMES[numbers[1] - 1];
  return {
    year: numbers[0],
    month: numbers[1],
    day: numbers[2],
    weekday: weekdayName.slice(0, SHORT_NAME_LENGTH),
    tab: monthName.slice(0, SHORT_NAME_LENGTH),
    dateKey: match[0],
    dayText: weekdayName + ' ' + numbers[2] + ' ' + monthName,
  };
}

/**
 * Says whether a day's month may still be approved: the current month, or the
 * one before during the first days of the new one.
 * @param {{year: number, month: number}} day The day in question.
 * @param {{year: number, month: number, day: number}} today The Kolkata day.
 * @return {boolean} Whether it is open.
 */
function isMonthOpen_(day, today) {
  const monthsAgo = (today.year - day.year) * MONTH_NAMES.length + (today.month - day.month);
  return monthsAgo === 0 || (monthsAgo === 1 && today.day <= MONTH_GRACE_DAYS);
}

/**
 * Reads the time of day out of a log timestamp.
 * @param {string} timestamp For example "2026-12-01 21:58:40".
 * @return {string} For example "9:58 pm", or blank when it is not a timestamp.
 */
function timeTextFromTimestamp_(timestamp) {
  const match = /^\d{4}-\d{2}-\d{2} (\d{2}):(\d{2})/.exec(String(timestamp));
  return match ? clockText_(Number(match[1]), Number(match[2])) : '';
}

/**
 * Reads a weekly off.
 * @param {*} value The cell, such as "Tue" or "Tuesday".
 * @return {?string} "Mon" to "Sun", blank for an empty cell, null for anything else.
 */
function parseWeeklyOff_(value) {
  if (value === null || value === undefined || value === '') return '';
  const text = String(value).trim().toLowerCase();
  if (text === '') return '';
  const found = WEEKDAY_NAMES.find(function (name) {
    const full = name.toLowerCase();
    return text === full || text === full.slice(0, SHORT_NAME_LENGTH);
  });
  return found ? found.slice(0, SHORT_NAME_LENGTH) : null;
}

/**
 * Says whether someone has started by the given day.
 * @param {string} joinedKey Joining date as "yyyy-MM-dd", blank when unknown.
 * @param {string} todayKey Today as "yyyy-MM-dd".
 * @return {boolean} False when the joining date is unknown.
 */
function hasJoined_(joinedKey, todayKey) {
  return joinedKey !== '' && joinedKey <= todayKey;
}

/** @return {number} Midnight of a day, as a number that only Dates.js reads. */
function dayNumber_(day) {
  return Date.UTC(day.year, day.month - 1, day.day);
}

/** @return {Object} The day that many days after another. */
function dayAfter_(day, count) {
  return dateParts_(new Date(dayNumber_(day) + count * MS_PER_DAY).toISOString().slice(0, 10));
}

/**
 * Counts the days from one day to another.
 * @param {Object} from The earlier day.
 * @param {Object} to The later day.
 * @return {number} Negative when the order is the other way round.
 */
function daysBetween_(from, to) {
  return Math.round((dayNumber_(to) - dayNumber_(from)) / MS_PER_DAY);
}

/**
 * Lists every day from one day to another.
 * @param {Object} from The first day.
 * @param {Object} to The last day.
 * @param {number} limit The most days to list.
 * @return {Array<Object>} Empty when the last day is before the first.
 */
function dateRange_(from, to, limit) {
  const count = Math.min(limit, Math.max(0, daysBetween_(from, to) + 1));
  return Array.from({ length: count }, function (unused, index) { return dayAfter_(from, index); });
}

/** @return {Object} The first day of the last completed month. */
function lastMonth_(today) {
  const year = today.month === 1 ? today.year - 1 : today.year;
  const month = today.month === 1 ? MONTH_NAMES.length : today.month - 1;
  return dateParts_([year, twoDigits_(month), '01'].join('-'));
}

/**
 * Reads the month in a cell.
 * @param {*} value Such as "Nov", "November 2026", 11 or "2026-11-01".
 * @return {?number} 1 to 12, or null.
 */
function monthOfCell_(value) {
  const text = String(value).trim().toLowerCase();
  const dated = /^\d{4}-(\d{2})-\d{2}$/.exec(text);
  const number = dated ? Number(dated[1]) : /^\d{1,2}$/.test(text) ? Number(text) : null;
  if (number !== null) return number >= 1 && number <= MONTH_NAMES.length ? number : null;
  const word = /^([a-z]+)[ .,'-]*(\d{2,4})?$/.exec(text);
  const index = word ? MONTH_NAMES.findIndex(function (name) {
    const full = name.toLowerCase();
    return word[1] === full || word[1] === full.slice(0, SHORT_NAME_LENGTH);
  }) : -1;
  return index === -1 ? null : index + 1;
}

if (typeof module !== 'undefined') {
  module.exports = {
    kolkataNow_, dateParts_, isMonthOpen_, timeTextFromTimestamp_, parseWeeklyOff_, hasJoined_,
    daysBetween_, dateRange_, lastMonth_, monthOfCell_,
  };
}
