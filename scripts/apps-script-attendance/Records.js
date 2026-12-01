/**
 * Records: the Log and the Requests tabs of the shop-owned spreadsheet. The
 * Log only ever grows; a request's status changes in place.
 */
const LOG_TAB = 'Log';
const REQUESTS_TAB = 'Requests';
const LOG_HEADERS = ['Timestamp', 'Date', 'ID', 'Name', 'Action', 'Where', 'Distance (m)', 'Old', 'New', 'By', 'Note'];
const REQUEST_HEADERS = ['Request', 'Made at', 'Employee ID', 'Name', 'Kind', 'From', 'To', 'Status',
  'Decided at', 'Decided by', 'Written', 'Note'];
const LOG_FIELDS = ['timestamp', 'date', 'id', 'name', 'action', 'where', 'distance', 'old', 'code', 'by', 'note'];
const REQUEST_FIELDS = ['request', 'madeAt', 'id', 'name', 'kind', 'from', 'to', 'status',
  'decidedAt', 'decidedBy', 'written', 'note'];
const TIMESTAMP_FIELDS = ['timestamp', 'madeAt', 'decidedAt'];
const STATUS_COLUMN = 8;
const FIRST_RECORD_ROW = 2;
const LOOKBACK_ROWS = 2000;
const SPARE_ROWS = 200;

/** @return {{sheet: Sheet, zone: string}} A tab of the Log spreadsheet. */
function openRecords_(tab) {
  const book = openBook_(PROP_LOG_ID, 'log_unavailable');
  const sheet = book.getSheetByName(tab);
  if (!sheet) throw problem_('log_unavailable');
  return { sheet: sheet, zone: book.getSpreadsheetTimeZone() };
}

/** @return {Array<Object>} The recent rows of a tab, oldest first. */
function readRecords_(tab, fields) {
  const records = openRecords_(tab);
  const lastRow = records.sheet.getLastRow();
  const firstRow = Math.max(FIRST_RECORD_ROW, lastRow - LOOKBACK_ROWS + 1);
  if (lastRow < firstRow) return [];
  return records.sheet.getRange(firstRow, 1, lastRow - firstRow + 1, fields.length).getValues()
    .map(function (cells, index) {
      return Object.assign({ row: firstRow + index }, Object.fromEntries(fields.map(function (field, column) {
        const pattern = TIMESTAMP_FIELDS.indexOf(field) === -1 ? DATE_PATTERN : TIMESTAMP_PATTERN;
        return [field, cellText_(cells[column], records.zone, pattern)];
      })));
    });
}

/** @return {Array<Object>} The log. */
function readLog_() {
  return readRecords_(LOG_TAB, LOG_FIELDS);
}

/** @return {Array<Object>} The requests. */
function readRequests_() {
  return readRecords_(REQUESTS_TAB, REQUEST_FIELDS);
}

/** Adds one row to a tab, every text made inert first. */
function appendRecord_(tab, cells) {
  const sheet = openRecords_(tab).sheet;
  const row = sheet.getLastRow() + 1;
  if (row > sheet.getMaxRows()) sheet.insertRowsAfter(sheet.getMaxRows(), SPARE_ROWS);
  sheet.getRange(row, 1, 1, cells.length).setValues([cells.map(function (cell) {
    return typeof cell === 'number' ? cell : logCell_(cell);
  })]);
}

/**
 * Adds one row to the log.
 * @param {Object} batch The call's batch.
 * @param {{id: string, name: string}} person Who it is about.
 * @param {string} action What happened.
 * @param {Object=} extra Any other log fields; date is today when left out.
 */
function logEvent_(batch, person, action, extra) {
  const row = Object.assign({ timestamp: batch.today.timestamp, date: batch.today.dateKey, id: person.id,
    name: person.name, action: action }, extra);
  appendRecord_(LOG_TAB, LOG_FIELDS.map(function (field) {
    return row[field] === undefined ? '' : row[field];
  }));
}

/** Logs an event whose failure must not undo it. */
function tryToLog_(batch, person, action, extra) {
  try {
    logEvent_(batch, person, action, extra);
  } catch (error) {
    noteFailure_(error);
  }
}

/** Logs a code that was written, or would have been in a trial. */
function logMark_(batch, person, action, written, code, by) {
  logEvent_(batch, person, action, {
    date: written.day.dateKey,
    old: written.old,
    code: batch.isTrial ? '' : code,
    by: by,
    note: batch.isTrial ? 'Trial: would write ' + code + '.' : '',
  });
}

/** @return {string} The name of the new request. */
function addRequest_(batch, person, kind, from, to) {
  const taken = batch.requests().map(function (other) { return other.request; });
  const request = draw_(function (hex) {
    const name = codeFromHex_(hex);
    return taken.indexOf(name) === -1 ? name : '';
  });
  const row = { request: request, madeAt: batch.today.timestamp, id: person.id, name: person.name, kind: kind,
    from: from, to: to, status: STATUS_WAITING };
  appendRecord_(REQUESTS_TAB, REQUEST_FIELDS.map(function (field) { return row[field] || ''; }));
  return request;
}

/** Records what became of a request. */
function settleRequest_(batch, entry, status, by, written) {
  const cells = [status, batch.today.timestamp, by, written].map(logCell_);
  openRecords_(REQUESTS_TAB).sheet.getRange(entry.row, STATUS_COLUMN, 1, cells.length).setValues([cells]);
}

/** @return {Array<Object>} One person's log rows today. */
function entriesToday_(batch, person) {
  return batch.log().filter(function (entry) {
    return entry.date === batch.today.dateKey && entry.id === person.id;
  });
}

/**
 * Says what a request row means.
 * @param {Object} entry The row.
 * @return {?{from: Object, to: Object, days: Array<Object>}} Null when a row was
 *   broken by hand.
 */
function spanOf_(entry) {
  const from = dateParts_(entry.from);
  const to = dateParts_(entry.to);
  if (!from || !to || !REQUEST_CODES.has(entry.kind)) return null;
  const days = dateRange_(from, to, MAX_LEAVE_DAYS + 1);
  return days.length >= 1 && days.length <= MAX_LEAVE_DAYS ? { from: from, to: to, days: days } : null;
}
