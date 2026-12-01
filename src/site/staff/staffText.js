// Every sentence the script's answers turn into.

export const MARKS = Object.freeze({
  P: 'Present',
  HD: 'Half day',
  W: 'Weekly off',
  WW: 'Worked on weekly off',
  H: 'Shop holiday',
  L: 'Paid leave',
  UL: 'Unpaid leave',
  A: 'Absent',
});

const KINDS = Object.freeze({ half: 'Half day', leave: 'Leave', worked_off: 'Worked on weekly off' });

const REFUSALS = Object.freeze({
  disabled: 'Check-in is not set up yet.',
  offline: 'No answer. Check your connection, then try again.',
  busy: 'Someone else is checking in. Try again.',
  no_pin: 'No PIN is set yet. Ask a partner.',
  not_paired: 'This phone was signed out. Ask a partner for a new PIN, then sign in again.',
  not_active: 'You are not on the staff list today. Ask a partner.',
  not_allowed: 'This phone cannot do that.',
  wrong_sign_in: 'That user and PIN do not match. After five wrong tries, ask a partner for a new PIN.',
  too_many_phones: 'You are signed in on too many phones. Ask a partner to remove them.',
  session_expired: 'Signed out after ten minutes. Enter your PIN again.',
  date_past: 'Pick today or a later day.',
  date_future: 'That day has not come yet.',
  month_closed: 'That month is closed.',
  crosses_year: 'Keep it inside one year, and ask again for the rest.',
  range_too_long: 'That is more than 31 days. Ask for less at a time.',
  too_far: 'That is more than a year away.',
  not_working_day: 'That is a day off already.',
  overlaps: 'You already asked for one of those days.',
  too_many_today: 'That is enough requests for today. Ask a partner.',
  too_many_requests: 'Ten requests are waiting. Ask a partner to decide those first.',
  already_decided: 'That was decided already.',
  has_formula: 'That day holds a formula in the sheet, so it was left alone.',
  absence_stays: 'An absence cannot become paid leave afterwards.',
  odd_cell: 'That day holds something unusual in the sheet, so it was left alone.',
  unknown_person: 'That person is not on the staff list.',
  unknown_request: 'That request is gone.',
});

const DATE_STYLE = Object.freeze({ weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });

/** @returns {string} "Thu 3 Dec" for "2026-12-03". */
export function dateText(dateKey) {
  const date = new Date(`${dateKey}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? dateKey : new Intl.DateTimeFormat('en-GB', DATE_STYLE).format(date).replace(',', '');
}

/** @returns {string} One day, or the first and last of several. */
export function spanText(from, to) {
  return from === to ? dateText(from) : `${dateText(from)} to ${dateText(to)}`;
}

/** @returns {string} How far ahead to ask, as the shop's policy says; nothing for a figure the sheet lacks. */
export function noticeText([oneDay, twoDays, more]) {
  const longest = more === null ? '' : `, ${daysText(more)} ahead for three or more`;
  return `Ask ${daysText(oneDay)} ahead for one day, ${daysText(twoDays)} for two${longest}.`;
}

/** @returns {string} A number of days. */
export function daysText(count) {
  return count === 1 ? '1 day' : `${count} days`;
}

/** @returns {string} What a request asks for. */
export function kindText(kind) {
  return KINDS[kind] ?? 'Request';
}

/** @returns {string} Why the script said no. */
export function refusalText(answer) {
  if (answer.code === 'wrong_pin') {
    return `Wrong PIN. ${answer.triesLeft === 1 ? '1 try' : `${answer.triesLeft} tries`} left.`;
  }
  if (answer.code === 'locked') return `Too many wrong PINs. Try again after ${answer.untilText}.`;
  if (answer.code === 'already_marked') return `Already marked ${MARKS[answer.mark] ?? 'in the sheet'}.`;
  if (answer.code === 'conflict') {
    return `Already marked: ${answer.dates.map(({ date, mark }) => `${dateText(date)} ${MARKS[mark] ?? ''}`.trim()).join(', ')}.`;
  }
  if (answer.code === 'sheet_problem') return answer.message || 'The attendance sheet could not be read. Tell a partner.';
  return REFUSALS[answer.code] ?? 'That did not work. Try again.';
}

/** @returns {string} What a partner should know before deciding. */
export function warningText(warning) {
  switch (warning.kind) {
    case 'others_off': return `${warning.count === 1 ? 'Someone is' : `${warning.count} people are`} already off on ${dateText(warning.date)}.`;
    case 'short_notice': return `Asked ${daysText(warning.days)} ahead; the rule is ${daysText(warning.rule)}.`;
    case 'low_balance': return `Balance is ${daysText(warning.balance)}, this takes ${daysText(warning.days)}.`;
    case 'balance_unknown': return 'The leave balance could not be read.';
    default: return 'The sheet could not be read for every day.';
  }
}

/** @returns {string} Where a tap was made, for a partner. */
export function whereText(where, distance) {
  if (where === 'at shop') return 'at the shop';
  if (where !== 'away') return 'no location';
  return distance >= 1000 ? `${(distance / 1000).toFixed(1)} km away` : `${distance} m away`;
}
