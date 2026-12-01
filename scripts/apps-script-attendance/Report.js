/**
 * Report: pure wording and bookkeeping. The plain messages for the phone, what
 * the log says about a day, and the evening email. No Google services, so
 * plain Node can test it.
 */

const TAP_IN = 'in';
const TAP_OUT = 'out';
const GENERAL_PROBLEM = 'sheet_unavailable';

/** Messages shown on the phone and in the evening email. */
const PROBLEM_MESSAGES = {
  sheet_unavailable: 'The attendance sheet could not be opened.',
  setup_missing: 'The attendance sheet has no Setup tab.',
  setup_header: 'The staff table on the Setup tab could not be found.',
  tab_missing: 'The attendance sheet has no {tab} tab.',
  header_missing: 'The row of day numbers on the {tab} tab could not be found.',
  year_mismatch: 'The Year on the {tab} tab does not match {year}.',
  month_mismatch: 'The Month number on the {tab} tab does not match.',
  day_missing: 'Day {day} could not be found once on the {tab} tab.',
  name_missing: '{name} is not on the {tab} tab, spelled as on the Setup tab.',
  name_twice: '{name} appears twice, so the right row is not clear.',
  not_on_setup: 'This person is not on the Setup tab any more.',
  not_joined: '{name} had not joined by that date.',
  id_twice: 'Two people on the Setup tab share one Employee ID.',
  id_invalid: 'The Employee ID for {name} on the Setup tab cannot be used.',
  joined_unclear: 'The joining date for {name} on the Setup tab is not a date.',
  weekly_off_unclear: 'The weekly off for {name} on the Setup tab is not a day.',
  write_refused: 'The sheet did not accept the mark for {name}.',
  cell_odd: 'The cell for {name} on {date} holds something other than a code.',
  log_unavailable: 'The check-in log could not be opened.',
  summary_unclear: 'The closing balances could not be found on the Monthly Summary tab.',
};
const PROBLEM_NAMES = Object.keys(PROBLEM_MESSAGES);

/** @return {string} Text on one line. */
function oneLine_(value) {
  return String(value).replace(/[\u0000-\u001f\u007f]+/g, ' ').trim();
}

/**
 * Words a problem for a partner.
 * @param {string} name A key of PROBLEM_MESSAGES; anything else is general.
 * @param {Object<string, *>} details Values for the placeholders.
 * @return {string} One plain sentence.
 */
function problemMessage_(name, details) {
  const key = PROBLEM_NAMES.indexOf(name) === -1 ? GENERAL_PROBLEM : name;
  return PROBLEM_MESSAGES[key].replace(/\{(\w+)\}/g, function (placeholder, field) {
    return details[field] === undefined ? '' : oneLine_(details[field]);
  });
}

/**
 * Finds a person's first tap of a kind.
 * @param {Array<Object>} entries One person's entries for one day.
 * @param {string} kind "in" or "out".
 * @return {?Object} The entry, or undefined.
 */
function findTap_(entries, kind) {
  return entries.find(function (entry) { return entry.action === kind; });
}

/**
 * Lists people who checked in and never out.
 * @param {Array<Object>} entries Everyone's entries for one day.
 * @param {function(string): string} timeTextOf Turns a timestamp into a time.
 * @return {Array<{name: string, timeText: string}>} One item per person.
 */
function missingOuts_(entries, timeTextOf) {
  const withAction = function (action) {
    return entries.filter(function (entry) { return entry.action === action; });
  };
  const idOf = function (entry) { return entry.id; };
  const outIds = withAction(TAP_OUT).map(idOf);
  const ins = withAction(TAP_IN);
  const inIds = ins.map(idOf);
  return ins.filter(function (entry, index) {
    return inIds.indexOf(entry.id) === index && outIds.indexOf(entry.id) === -1;
  }).map(function (entry) {
    return { name: entry.name, timeText: timeTextOf(entry.timestamp) };
  });
}

/** @return {Array<string>} A heading and its items, or nothing. */
function section_(heading, items) {
  if (items.length === 0) return [];
  return [heading].concat(items.map(function (item) { return '- ' + oneLine_(item); }), '');
}

/**
 * Writes the one evening email.
 * @param {{dayText: string}} today The Kolkata day.
 * @param {{byDefault: Array<string>, awayTaps: Array<string>, noOut: Array<Object>,
 *   waiting: Array<string>, problems: Array<string>}} findings What the evening check found.
 * @param {boolean} isTrial Whether DRY_RUN is on.
 * @return {?{subject: string, body: string}} Null when there is nothing to say.
 */
function buildNightEmail_(today, findings, isTrial) {
  const total = findings.byDefault.length + findings.awayTaps.length + findings.noOut.length + findings.waiting.length + findings.problems.length;
  if (total === 0) return null;
  const lines = [].concat(
    section_('Marked present without a check-in:', findings.byDefault),
    section_('Marked present, but checked in away from the shop:', findings.awayTaps),
    section_('Checked in but not out:', findings.noOut.map(function (person) {
      return person.name + ', in at ' + person.timeText;
    })),
    section_('Requests waiting for a partner:', findings.waiting),
    section_('Needs fixing in the sheet:', findings.problems),
    isTrial ? ['DRY_RUN is on, so this check wrote nothing to the attendance sheet.'] : []
  );
  return {
    subject: (isTrial ? 'Trial: ' : '') + 'Attendance, ' + today.dayText + ': ' + total + ' to look at',
    body: lines.join('\n'),
  };
}

/**
 * Lays out the set-up check.
 * @param {Array<Array<string>>} findings Pairs of label and finding.
 * @return {string} One line each.
 */
function setupReport_(findings) {
  return findings.map(function (pair) { return pair[0] + ': ' + pair[1]; }).join('\n');
}

if (typeof module !== 'undefined') {
  module.exports = {
    PROBLEM_NAMES, problemMessage_, findTap_, missingOuts_, buildNightEmail_, setupReport_,
  };
}
