/**
 * Sheets: the thin layer over the attendance spreadsheet. It reads only the
 * cells it needs; no salary column is among them.
 *
 * A batch is what one call works with: the day it is, whether this is a trial,
 * and reads that happen at most once.
 */
const SETUP_TAB = 'Setup';
const SUMMARY_TAB = 'Monthly Summary';
const MASTER_ANCHOR = 'Employee ID';
const SUMMARY_ANCHOR = 'Closing Balance';
const MAX_STAFF_ROWS = 10;
const STATUS_ACTIVE = 'active';
const DATE_PATTERN = 'yyyy-MM-dd';
const TIMESTAMP_PATTERN = 'yyyy-MM-dd HH:mm:ss';

/** @return {Error} An error people may be told about, by name. */
function problem_(name, details) {
  const error = new Error(name);
  error.problem = name;
  error.details = details || {};
  return error;
}

/** @return {string} What people are told about an error; never its own text. */
function tellable_(error) {
  if (!error.problem) noteFailure_(error);
  return problemMessage_(error.problem, error.details || {});
}

/** @return {function(*): *} The same work, done at most once per key. */
function oncePerKey_(keyOf, work) {
  const results = new Map();
  return function (input) {
    const key = keyOf(input);
    if (!results.has(key)) results.set(key, work(input));
    return results.get(key);
  };
}

/** @return {function(): *} The same work, done at most once. */
function once_(work) {
  const cached = oncePerKey_(function () { return ''; }, work);
  return function () { return cached(''); };
}

/** @return {Object} What one call works with. */
function newBatch_() {
  const instant = now_();
  const today = kolkataNow_(instant);
  const isTrial = isTrial_();
  return {
    nowMs: instant.getTime(),
    today: today,
    isTrial: isTrial,
    staff: once_(readStaff_),
    settings: once_(readSettings_),
    monthOf: oncePerKey_(function (day) { return day.year + day.tab; }, openMonth_),
    balances: once_(function () { return readBalances_(lastMonth_(today)); }),
    log: once_(readLog_),
    requests: once_(readRequests_),
  };
}

/** @return {Spreadsheet} A spreadsheet, or a named problem. */
function openBook_(property, problemName) {
  const id = String(readProperty_(property) || '').trim();
  if (id === '') throw problem_(problemName);
  try {
    return SpreadsheetApp.openById(id);
  } catch (error) {
    noteFailure_(error);
    throw problem_(problemName);
  }
}

/** @return {Spreadsheet} The attendance spreadsheet. */
function openAttendance_() {
  return openBook_(PROP_ATTENDANCE_ID, 'sheet_unavailable');
}

/** @return {string} A cell as text; a date as it reads in its own spreadsheet. */
function cellText_(value, zone, pattern) {
  if (Object.prototype.toString.call(value) === '[object Date]') {
    return Utilities.formatDate(value, zone, pattern);
  }
  return value === null || value === undefined ? '' : String(value).trim();
}

/** @return {{row: number, columns: Object}} A table's header, one based row. */
function findHeader_(sheet, anchor, columnsOf, problemName) {
  const width = sheet.getLastColumn();
  const hits = sheet.createTextFinder(anchor).findAll();
  for (let index = 0; index < hits.length; index += 1) {
    const row = hits[index].getRow();
    const columns = columnsOf(sheet.getRange(row, 1, 1, width).getValues()[0]);
    if (columns) return { row: row, columns: columns };
  }
  throw problem_(problemName);
}

/** @return {Array<Object>} One object per row, with only the named columns. */
function readColumns_(sheet, header, rowCount) {
  const keys = Object.keys(header.columns);
  const byColumn = {};
  columnRuns_(keys.map(function (key) { return header.columns[key]; })).forEach(function (run) {
    const block = sheet.getRange(header.row + 1, run.first + 1, rowCount, run.count).getValues();
    for (let offset = 0; offset < run.count; offset += 1) {
      byColumn[run.first + offset] = block.map(function (row) { return row[offset]; });
    }
  });
  return Array.from({ length: rowCount }, function (unused, index) {
    return Object.fromEntries(keys.map(function (key) {
      return [key, byColumn[header.columns[key]][index]];
    }));
  });
}

/** @return {Sheet} The Setup tab. */
function openSetup_() {
  const sheet = openAttendance_().getSheetByName(SETUP_TAB);
  if (!sheet) throw problem_('setup_missing');
  return sheet;
}

/** @return {Object} One person from their Setup cells. */
function toPerson_(cells, zone) {
  const joined = cellText_(cells.joined, zone, DATE_PATTERN);
  return {
    role: ROLE_STAFF,
    name: cellText_(cells.name, zone, DATE_PATTERN),
    id: cellText_(cells.id, zone, DATE_PATTERN),
    joined: dateParts_(joined) ? joined : '',
    weeklyOff: parseWeeklyOff_(cells.weeklyOff),
    isActive: cellText_(cells.status, zone, DATE_PATTERN).toLowerCase() === STATUS_ACTIVE,
  };
}

/**
 * Reads the staff from the Setup tab, only the columns it needs. The salary
 * column is never read.
 * @return {Array<{role: string, name: string, id: string, joined: string,
 *   weeklyOff: ?string, isActive: boolean}>} Everyone with a name and an id.
 */
function readStaff_() {
  const sheet = openSetup_();
  const header = findHeader_(sheet, MASTER_ANCHOR, masterColumns_, 'setup_header');
  const rowCount = Math.min(MAX_STAFF_ROWS, sheet.getLastRow() - header.row);
  if (rowCount < 1) return [];
  const zone = sheet.getParent().getSpreadsheetTimeZone();
  return readColumns_(sheet, header, rowCount)
    .map(function (cells) { return toPerson_(cells, zone); })
    .filter(function (person) { return person.name !== '' && person.id !== ''; });
}

/** @return {{noticeDays: ?number, leaveCap: ?number}} Settings above the staff table. */
function readSettings_() {
  const sheet = openSetup_();
  const header = findHeader_(sheet, MASTER_ANCHOR, masterColumns_, 'setup_header');
  if (header.row < 2) return findSettings_([]);
  return findSettings_(sheet.getRange(1, 1, header.row - 1, sheet.getLastColumn()).getValues());
}

/** @return {Object} The one person with an id, or a named problem. */
function personById_(people, id) {
  const matches = people.filter(function (person) { return person.id === id; });
  if (matches.length === 0) throw problem_('not_on_setup');
  if (matches.length > 1) throw problem_('id_twice');
  return matches[0];
}

/** @return {?Object} The one active person with an id, or null. */
function activePerson_(people, id) {
  const matches = people.filter(function (person) { return person.id === id; });
  if (matches.length > 1) throw problem_('id_twice');
  return matches.length === 1 && matches[0].isActive ? matches[0] : null;
}

/** @return {Array<Object>} People who are active and have joined by a day. */
function peopleOn_(people, dateKey) {
  return people.filter(function (person) {
    return person.isActive && hasJoined_(person.joined, dateKey) && isValidEmployeeId_(person.id);
  });
}

/** @return {Object} The person a mark is for, or a named problem. */
function personFor_(people, id, day) {
  const person = personById_(people, id);
  const details = { name: person.name };
  const namesakes = people.filter(function (other) { return other.name === person.name; });
  if (namesakes.length > 1) throw problem_('name_twice', details);
  if (person.joined === '') throw problem_('joined_unclear', details);
  if (!hasJoined_(person.joined, day.dateKey)) throw problem_('not_joined', details);
  if (person.weeklyOff === null) throw problem_('weekly_off_unclear', details);
  return person;
}

/** @return {{sheet: Sheet, values: Array<Array<*>>, layout: Object}} A day's month tab. */
function openMonth_(day) {
  const sheet = openAttendance_().getSheetByName(day.tab);
  if (!sheet) throw problem_('tab_missing', day);
  const values = sheet.getDataRange().getValues();
  const layout = findMonthLayout_(values, day);
  if (layout.problem) throw problem_(layout.problem, day);
  return { sheet: sheet, values: values, layout: layout };
}

/** @return {boolean} Whether a person has the day off anyway. */
function isDayOff_(batch, person, day) {
  const month = batch.monthOf(day);
  return person.weeklyOff === day.weekday || isHoliday_(month.values, month.layout, day.day);
}

/** @return {Range} A person's cell for a day, or a named problem. */
function dayCell_(month, person, day) {
  const staff = findStaffRow_(month.layout, person.name);
  if (staff.problem) throw problem_(staff.problem, Object.assign({}, day, { name: person.name }));
  return month.sheet.getRange(staff.row + 1, month.layout.dayColumns[day.day] + 1);
}

/** @return {{verdict: string, old: string, day: Object, cell: Range}} What a write would meet. */
function judgeDay_(batch, person, day, code, policy) {
  const cell = dayCell_(batch.monthOf(day), person, day);
  const formula = cell.getFormula();
  const value = cell.getValue();
  return { verdict: judgeCell_(code, value, formula, policy), old: knownMark_(value), day: day, cell: cell };
}

/**
 * Writes a code for a person and a day, if the rules allow it at that moment.
 * In a trial nothing is written, whatever the verdict.
 * @return {{verdict: string, old: string, day: Object}} What it met.
 */
function writeDay_(batch, person, day, code, policy) {
  const judged = judgeDay_(batch, person, day, code, policy);
  if (judged.verdict !== 'write' || batch.isTrial) return judged;
  try {
    judged.cell.setValue(code);
    SpreadsheetApp.flush();
  } catch (error) {
    noteFailure_(error);
    throw problem_('write_refused', { name: person.name });
  }
  return judged;
}

/** @return {Array<{name: string, closing: *}>} One month's closing balances. */
function readBalances_(month) {
  openMonth_(month);
  const sheet = openAttendance_().getSheetByName(SUMMARY_TAB);
  if (!sheet) throw problem_('summary_unclear');
  const header = findHeader_(sheet, SUMMARY_ANCHOR, summaryColumns_, 'summary_unclear');
  const rowCount = sheet.getLastRow() - header.row;
  if (rowCount < 1) return [];
  const zone = sheet.getParent().getSpreadsheetTimeZone();
  return readColumns_(sheet, header, rowCount).filter(function (cells) {
    return monthOfCell_(cellText_(cells.month, zone, DATE_PATTERN)) === month.month;
  }).map(function (cells) {
    return { name: cellText_(cells.name, zone, DATE_PATTERN), closing: cells.closing };
  });
}

/** @return {?number} A person's closing balance, or null when it is not clear. */
function balanceOf_(batch, person) {
  try {
    const rows = batch.balances().filter(function (row) { return row.name === person.name; });
    return rows.length === 1 && Number.isFinite(rows[0].closing) ? rows[0].closing : null;
  } catch (error) {
    if (!error.problem) noteFailure_(error);
    return null;
  }
}
