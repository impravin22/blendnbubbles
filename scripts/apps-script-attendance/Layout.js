/**
 * Layout: pure rules for finding things in the attendance spreadsheet. Rows
 * and columns are found by their text, never by a fixed position. No Google
 * services, so plain Node can test it.
 */

/** The only Setup columns this script may read. The salary is not one of them. */
const MASTER_HEADERS = {
  name: 'employee name',
  id: 'employee id',
  joined: 'date joined',
  weeklyOff: 'weekly off',
  status: 'status',
};
const MONTH_HEADER_NAME = 'employee';
const MONTH_HEADER_OFF = 'weekly off';
const MONTH_HEADER_TOTALS = 'days worked';
const LABEL_YEAR = 'year';
const LABEL_MONTH = 'month number';
const NOT_STAFF_LABELS = ['day', 'shop holiday'];
const FOOTER_LABEL_START = 'staff on ';
const SHORTEST_MONTH = 28;
const HOLIDAY_LABEL = 'shop holiday';
const LABEL_MAX_ON_LEAVE = 'max staff on leave/day';
const NOT_A_HOLIDAY = ['', '0', 'no', 'false'];
/** Wording of two settings on the Setup tab; change these if the labels change. */
const NOTICE_LABEL = /\bnotice\b/;
const CAP_LABEL = /\bcap\b|\bmax(imum)?\b.*\bbalance\b/;
const SUMMARY_NAMES = ['employee', 'employee name', 'name'];
const MARKED_AHEAD = ['L', 'UL', 'HD'];
const ALPHABET_SIZE = 26;

/** @return {string} Text for matching headers: trimmed, single spaced, lower case. */
function headerText_(value) {
  return String(value).trim().replace(/\s+/g, ' ').toLowerCase();
}

/** @return {number} The only index holding the text, or -1 for none or several. */
function onlyIndexOf_(cells, text) {
  const texts = cells.map(headerText_);
  const first = texts.indexOf(text);
  return first === texts.lastIndexOf(text) ? first : -1;
}

/**
 * Finds the employee master columns in a row.
 * @param {Array<*>} cells One row of the Setup tab.
 * @return {?{name: number, id: number, joined: number, weeklyOff: number,
 *   status: number}} Zero based columns, or null when this is not the header.
 */
function masterColumns_(cells) {
  const columns = {};
  const keys = Object.keys(MASTER_HEADERS);
  keys.forEach(function (key) {
    columns[key] = onlyIndexOf_(cells, MASTER_HEADERS[key]);
  });
  const isComplete = keys.every(function (key) { return columns[key] !== -1; });
  return isComplete ? columns : null;
}

/**
 * Groups columns that touch, so each group is one read and no other column is
 * ever read in between.
 * @param {Array<number>} columns Zero based columns.
 * @return {Array<{first: number, count: number}>} The groups, left to right.
 */
function columnRuns_(columns) {
  const sorted = columns.slice().sort(function (left, right) { return left - right; });
  return sorted.reduce(function (runs, column) {
    const last = runs[runs.length - 1];
    if (last && column === last.first + last.count) {
      return runs.slice(0, -1).concat({ first: last.first, count: last.count + 1 });
    }
    return runs.concat({ first: column, count: 1 });
  }, []);
}

/** @return {?number} The whole number in a cell, or null. */
function wholeNumber_(value) {
  const text = String(value).trim();
  return /^\d{1,4}$/.test(text) ? Number(text) : null;
}

/** @return {Object} Day number to zero based column; a doubled day is left out. */
function dayColumns_(cells, firstColumn, endColumn) {
  const seen = {};
  for (let column = firstColumn; column < endColumn; column += 1) {
    const day = wholeNumber_(cells[column]);
    if (day !== null) seen[day] = (seen[day] || []).concat(column);
  }
  return Object.keys(seen).reduce(function (found, day) {
    if (seen[day].length === 1) found[day] = seen[day][0];
    return found;
  }, {});
}

/** @return {?Object} The header row's columns, or null when the row is not it. */
function monthHeader_(cells) {
  const nameColumn = onlyIndexOf_(cells, MONTH_HEADER_NAME);
  const offColumn = onlyIndexOf_(cells, MONTH_HEADER_OFF);
  if (nameColumn === -1 || offColumn <= nameColumn) return null;
  const totals = onlyIndexOf_(cells, MONTH_HEADER_TOTALS);
  const endColumn = totals === -1 ? cells.length : totals;
  const numbers = cells.slice(offColumn + 1, endColumn).map(wholeNumber_);
  if (numbers.indexOf(SHORTEST_MONTH) === -1) return null;
  return {
    nameColumn: nameColumn,
    offColumn: offColumn,
    dayColumns: dayColumns_(cells, offColumn + 1, endColumn),
  };
}

/** @return {?number} The whole number next right of a column, or null. */
function numberRightOf_(cells, column) {
  const value = cells.slice(column + 1).find(function (cell) { return String(cell).trim() !== ''; });
  return value === undefined ? null : wholeNumber_(value);
}

/** @return {?number} The number to the right of a label, or null. */
function labelledNumber_(rows, label) {
  const row = rows.find(function (cells) { return labelColumn_(cells, label) !== -1; });
  return row ? numberRightOf_(row, labelColumn_(row, label)) : null;
}

/** @return {?number} The number beside the only label that matches, or null. */
function settingNumber_(rows, pattern) {
  const found = rows.map(function (cells) {
    const column = cells.findIndex(function (cell) { return pattern.test(headerText_(cell)); });
    return column === -1 ? null : numberRightOf_(cells, column);
  }).filter(function (number) { return number !== null; });
  return found.length === 1 ? found[0] : null;
}

/**
 * Reads two settings from the rows above the staff table.
 * @param {Array<Array<*>>} rows Those rows.
 * @return {{noticeDays: ?number, leaveCap: ?number}} Null for what is not clear.
 */
function findSettings_(rows) {
  return { noticeDays: settingNumber_(rows, NOTICE_LABEL), leaveCap: settingNumber_(rows, CAP_LABEL) };
}

/**
 * Finds the only columns of the Monthly Summary this script may read.
 * @param {Array<*>} cells One row of that tab.
 * @return {?{month: number, name: number, closing: number}} Zero based, or null.
 */
function summaryColumns_(cells) {
  const names = SUMMARY_NAMES.map(function (text) { return onlyIndexOf_(cells, text); })
    .filter(function (column) { return column !== -1; });
  const month = onlyIndexOf_(cells, 'month');
  const closing = onlyIndexOf_(cells, 'closing balance');
  return names.length === 1 && month !== -1 && closing !== -1
    ? { month: month, name: names[0], closing: closing } : null;
}

/** @return {number} The column of a label, with or without its colon. */
function labelColumn_(cells, label) {
  return cells.findIndex(function (cell) {
    return headerText_(cell).replace(/ ?:$/, '') === label;
  });
}

/** @return {Array<{row: number, name: string, weeklyOff: *}>} Named staff rows. */
function staffRows_(values, headerRow, header) {
  const below = values.slice(headerRow + 1);
  const footer = below.findIndex(function (cells) {
    return headerText_(cells[header.nameColumn]).indexOf(FOOTER_LABEL_START) === 0;
  });
  const rows = footer === -1 ? below : below.slice(0, footer);
  return rows.map(function (cells, index) {
    return {
      row: headerRow + 1 + index,
      name: String(cells[header.nameColumn]).trim(),
      weeklyOff: cells[header.offColumn],
    };
  }).filter(function (staff) {
    return staff.name !== '' && NOT_STAFF_LABELS.indexOf(headerText_(staff.name)) === -1;
  });
}

/**
 * Finds the header, today's column and the staff rows on a month tab.
 * @param {Array<Array<*>>} values Every cell of the tab.
 * @param {{year: number, month: number, day: number}} today The Kolkata day.
 * @return {Object} The layout, or {problem} naming what is wrong.
 */
function findMonthLayout_(values, today) {
  const headerRow = values.findIndex(function (cells) { return monthHeader_(cells) !== null; });
  if (headerRow === -1) return { problem: 'header_missing' };
  const above = values.slice(0, headerRow);
  if (labelledNumber_(above, LABEL_YEAR) !== today.year) return { problem: 'year_mismatch' };
  if (labelledNumber_(above, LABEL_MONTH) !== today.month) return { problem: 'month_mismatch' };
  const header = monthHeader_(values[headerRow]);
  if (header.dayColumns[today.day] === undefined) return { problem: 'day_missing' };
  return {
    headerRow: headerRow,
    dayColumns: header.dayColumns,
    staffRows: staffRows_(values, headerRow, header),
    holidayRow: holidayRow_(values, headerRow, header),
    maxOnLeave: labelledNumber_(above, LABEL_MAX_ON_LEAVE),
  };
}

/** @return {number} The row of shop holidays, or -1. */
function holidayRow_(values, headerRow, header) {
  return values.findIndex(function (cells, row) {
    return row > headerRow && headerText_(cells[header.nameColumn]) === HOLIDAY_LABEL;
  });
}

/**
 * Says whether the shop is closed on a day.
 * @param {Array<Array<*>>} values Every cell of the tab.
 * @param {Object} layout From findMonthLayout_.
 * @param {number} day The day of the month.
 * @return {boolean} Whether the Shop holiday row says so.
 */
function isHoliday_(values, layout, day) {
  if (layout.holidayRow === -1) return false;
  return NOT_A_HOLIDAY.indexOf(headerText_(values[layout.holidayRow][layout.dayColumns[day]])) === -1;
}

/**
 * Finds one person's row by their exact name.
 * @param {{staffRows: Array<Object>}} layout From findMonthLayout_.
 * @param {string} name The trimmed name on the Setup tab.
 * @return {Object} {row, weeklyOff}, or {problem} when absent or doubled.
 */
function findStaffRow_(layout, name) {
  const found = layout.staffRows.filter(function (staff) {
    return name !== '' && staff.name === name;
  });
  if (found.length === 0) return { problem: 'name_missing' };
  return found.length === 1 ? found[0] : { problem: 'name_twice' };
}

/**
 * Counts staff day cells after a day that hold something other than leave,
 * which is the only thing written ahead of time.
 * @param {Array<Array<*>>} values Every cell of the tab.
 * @param {Object} layout From findMonthLayout_.
 * @param {number} day Count days after this one; 0 counts them all.
 * @return {number} How many are filled.
 */
function countFilledAfter_(values, layout, day) {
  const columns = Object.keys(layout.dayColumns)
    .filter(function (number) { return Number(number) > day; })
    .map(function (number) { return layout.dayColumns[number]; });
  return layout.staffRows.reduce(function (total, staff) {
    return total + columns.filter(function (column) {
      const value = values[staff.row][column];
      return value !== '' && MARKED_AHEAD.indexOf(String(value).trim()) === -1;
    }).length;
  }, 0);
}

/** @return {string} The letter of a one based column. */
function columnLetter_(column) {
  const last = (column - 1) % ALPHABET_SIZE;
  const rest = Math.floor((column - 1) / ALPHABET_SIZE);
  return (rest > 0 ? columnLetter_(rest) : '') + String.fromCharCode('A'.charCodeAt(0) + last);
}

if (typeof module !== 'undefined') {
  module.exports = {
    masterColumns_, columnRuns_, findSettings_, summaryColumns_, findMonthLayout_, isHoliday_,
    findStaffRow_, countFilledAfter_, columnLetter_,
  };
}
