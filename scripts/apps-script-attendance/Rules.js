/**
 * Rules: pure rules for marks and requests: what may be written over what,
 * which days a request may cover, and what a partner is warned about. No
 * Google services, so plain Node can test it.
 */

const KNOWN_MARKS = ['P', 'HD', 'W', 'WW', 'H', 'L', 'UL', 'A'];
const CODE_PRESENT = 'P';
const CODE_HOLIDAY = 'H';
const CODE_WEEK_OFF = 'W';
const CODE_ABSENT = 'A';
const CODE_LEAVE = 'L';

/** Who is writing: the script by itself, an approved request, or a partner. */
const POLICY_BLANK = 'blank';
const POLICY_REQUEST = 'request';
const POLICY_PARTNER = 'partner';
/** Marks an approved request may replace, besides a blank cell. */
const REQUEST_REPLACES = new Map([
  ['L', ['P']],
  ['UL', ['P']],
  ['HD', ['P']],
  ['WW', ['W']],
  ['P', ['W']],
]);

const KIND_LEAVE = 'leave';
const KIND_HALF = 'half';
const KIND_WORKED_OFF = 'worked_off';
const REQUEST_CODES = new Map([[KIND_LEAVE, 'L'], [KIND_HALF, 'HD'], [KIND_WORKED_OFF, 'WW']]);
/** What a partner may pick instead: unpaid leave, or P when the day off was moved (Policy 2). */
const OTHER_CODES = new Map([[KIND_LEAVE, 'UL'], [KIND_WORKED_OFF, 'P']]);
const STATUS_WAITING = 'waiting';
const STATUS_APPROVED = 'approved';
const STATUS_DECLINED = 'declined';
const STATUS_CANCELLED = 'cancelled';

const MAX_LEAVE_DAYS = 31;
const NOTICE_ONE_DAY = 2;
const NOTICE_TWO_DAYS = 7;
const MAX_DAYS_AHEAD = 366;
const ASSUMED_MAX_ON_LEAVE = 1;

/** @return {string} The mark if it is one the sheet uses, otherwise blank. */
function knownMark_(value) {
  const text = String(value).trim();
  return KNOWN_MARKS.indexOf(text) === -1 ? '' : text;
}

/** @return {boolean} Whether a policy lets a code replace a mark. */
function mayReplace_(code, mark, policy) {
  if (policy === POLICY_PARTNER) return true;
  return policy === POLICY_REQUEST && (REQUEST_REPLACES.get(code) || []).indexOf(mark) !== -1;
}

/**
 * Judges one write.
 * @param {string} code What would be written.
 * @param {*} value What the cell holds.
 * @param {string} formula The cell's formula.
 * @param {string} policy One of the POLICY_ values; anything else may not replace.
 * @return {string} "write", "same", "marked", "absence", "formula" or "odd".
 */
function judgeCell_(code, value, formula, policy) {
  if (formula !== '') return 'formula';
  if (value === '') return 'write';
  const mark = knownMark_(value);
  if (mark === '') return 'odd';
  if (mark === code) return 'same';
  // Policy 6: an absence is never turned into paid leave afterwards, by anyone.
  if (mark === CODE_ABSENT && code === CODE_LEAVE) return 'absence';
  return mayReplace_(code, mark, policy) ? 'write' : 'marked';
}

/** @return {string} What an ordinary day is marked when nobody says otherwise. */
function defaultCode_(isHoliday, isWeeklyOff) {
  if (isHoliday) return CODE_HOLIDAY;
  return isWeeklyOff ? CODE_WEEK_OFF : CODE_PRESENT;
}

/** @return {Array<Object>} The days that are not the person's weekly off. */
function workingDays_(days, weeklyOff) {
  return days.filter(function (day) { return day.weekday !== weeklyOff; });
}

/**
 * Checks the days a request covers.
 * @param {{dateKey: string, year: number}} from The first day.
 * @param {{dateKey: string, year: number}} to The last day.
 * @param {{dateKey: string}} today The Kolkata day.
 * @param {number} count How many days that is.
 * @param {number} daysAhead How far away the last day is.
 * @return {string} A refusal code, or blank.
 */
function periodProblem_(from, to, today, count, daysAhead) {
  if (count < 1) return 'bad_request';
  if (from.dateKey < today.dateKey) return 'date_past';
  if (from.year !== to.year) return 'crosses_year';
  if (count > MAX_LEAVE_DAYS) return 'range_too_long';
  return daysAhead > MAX_DAYS_AHEAD ? 'too_far' : '';
}

/**
 * Says whether a new request meets one that is still live.
 * @param {{from: string, to: string}} asked The new request.
 * @param {Array<Object>} others The person's other requests.
 * @return {boolean} Whether any day is in both.
 */
function overlapsAny_(asked, others) {
  return others.some(function (other) {
    const isLive = other.status === STATUS_WAITING || other.status === STATUS_APPROVED;
    return isLive && other.kind !== KIND_WORKED_OFF && asked.from <= other.to && other.from <= asked.to;
  });
}

/**
 * Says how many days ahead leave should be asked for, as the Policy tab does:
 * two days for one day, a week for two, and Setup's own figure for more.
 * @param {number} days Working days asked for.
 * @param {?number} longRule Setup's figure, null when it is not clear.
 * @return {?number} The rule, or null when there is none to go by.
 */
function noticeRule_(days, longRule) {
  if (days <= 1) return NOTICE_ONE_DAY;
  return days === 2 ? NOTICE_TWO_DAYS : longRule;
}

/**
 * Lists what a partner should know before approving. Nothing here blocks.
 * @param {{kind: string, days: number, noticeDays: number, noticeRule: ?number,
 *   balance: ?number, othersOff: Array<{date: string, count: number}>,
 *   maxOnLeave: ?number}} facts What was found.
 * @return {Array<Object>} Warnings, each with a kind.
 */
function warnings_(facts) {
  const max = facts.maxOnLeave === null ? ASSUMED_MAX_ON_LEAVE : facts.maxOnLeave;
  const crowded = facts.othersOff.filter(function (day) { return day.count >= max; })
    .map(function (day) { return { kind: 'others_off', date: day.date, count: day.count, max: max }; });
  if (facts.kind !== KIND_LEAVE) return crowded;
  const isShort = facts.noticeRule !== null && facts.noticeDays < facts.noticeRule;
  const notice = isShort ? [{ kind: 'short_notice', days: facts.noticeDays, rule: facts.noticeRule }] : [];
  return crowded.concat(notice, balanceWarning_(facts));
}

/** @return {Array<Object>} A warning about the balance, or none. */
function balanceWarning_(facts) {
  if (facts.balance === null) return [{ kind: 'balance_unknown' }];
  return facts.days > facts.balance
    ? [{ kind: 'low_balance', balance: facts.balance, days: facts.days, suggest: 'UL' }] : [];
}

if (typeof module !== 'undefined') {
  module.exports = {
    knownMark_, judgeCell_, defaultCode_, workingDays_, periodProblem_, overlapsAny_, noticeRule_, warnings_,
  };
}
