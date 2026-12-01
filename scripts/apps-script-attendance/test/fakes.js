'use strict';

/**
 * Loads every script file into one shared scope, as Apps Script does, over
 * in-memory fakes of the Google services. `world` is what the tests look at.
 */

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { FakeBook } = require('./fakeSheets.js');
const { MONTHS, STAFF, monthGrid, setupGrid, summaryGrid } = require('./fixtures.js');

const FOLDER = path.join(__dirname, '..');
const SCRIPT_FILES = fs.readdirSync(FOLDER).filter((name) => name.endsWith('.js')).sort();
const BOOK_ID = 'demo-attendance-book';
const LOG_ID = 'demo-log-book';
const OWNER = 'shop@example.com';
const MAIL_TO = 'one@example.com,two@example.com';
const PARTNERS = 'P1=First Partner, P2=Second Partner';
const PINS = { 'DEMO-01': '4821', 'DEMO-02': '5930', 'DEMO-03': '6172', P1: '482193', P2: '705318' };
const TOKENS = { 'DEMO-01': 'a1'.repeat(32), 'DEMO-02': 'b2'.repeat(32), 'DEMO-03': 'c3'.repeat(32), P1: 'd4'.repeat(32), P2: 'e5'.repeat(32) };
const keyOf = (id) => (id.startsWith('P') ? 'partner:' : 'staff:') + id;
const PAIRING_CODE = 'ABCD2345';
const NIGHT_UID = '-700000000000000001';
const LOG_FIELDS = ['timestamp', 'date', 'id', 'name', 'action', 'where', 'distance', 'old', 'code', 'by', 'note'];
const LOG_HEADINGS = ['Timestamp', 'Date', 'ID', 'Name', 'Action', 'Where', 'Distance (m)', 'Old', 'New', 'By', 'Note'];
const REQUEST_HEADINGS = ['Request', 'Made at', 'Employee ID', 'Name', 'Kind', 'From', 'To', 'Status', 'Decided at', 'Decided by', 'Written', 'Note'];
const REQUEST_FIELDS = ['request', 'madeAt', 'id', 'name', 'kind', 'from', 'to', 'status', 'decidedAt', 'decidedBy', 'written', 'note'];

const sha = (text) => crypto.createHash('sha256').update(text, 'utf8').digest('hex');

function propertyStore(world) {
  return {
    getProperty: (key) => (Object.hasOwn(world.props, key) ? world.props[key] : null),
    setProperty: (key, value) => { world.propWrites.push(key); world.props[key] = String(value); },
    deleteProperty: (key) => { world.propWrites.push(key); delete world.props[key]; },
    getProperties: () => ({ ...world.props }),
  };
}

function cacheStore(world) {
  return {
    get: (key) => (world.cache[key] && world.cache[key].until > world.now.getTime() ? world.cache[key].value : null),
    put: (key, value, seconds) => {
      if (!(seconds >= 1 && seconds <= 21600)) throw new Error('Invalid expiry');
      world.propWrites.push('cache:' + key);
      world.cache[key] = { value, until: world.now.getTime() + seconds * 1000 };
    },
    remove: (key) => { world.propWrites.push('cache:' + key); delete world.cache[key]; },
  };
}

function scriptLock(world) {
  return {
    tryLock: () => {
      if (world.lockHeld || world.lockBusy) return false;
      world.lockHeld = true;
      return true;
    },
    releaseLock: () => { world.lockHeld = false; },
  };
}

function formatDate(date, zone, pattern) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: zone, hourCycle: 'h23', year: 'numeric',
    month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
    .formatToParts(date).map((part) => [part.type, part.value]));
  return pattern.replace('yyyy', parts.year).replace('MM', parts.month).replace('dd', parts.day)
    .replace('HH', parts.hour).replace('mm', parts.minute).replace('ss', parts.second);
}

function triggerBuilder(world, handler) {
  const trigger = { handler, settings: {} };
  const set = (key) => (value) => { trigger.settings[key] = value; return builder; };
  const builder = {
    timeBased: () => builder, atHour: set('hour'), nearMinute: set('minute'), everyDays: set('days'),
    inTimezone: set('zone'),
    create: () => {
      trigger.uid = String(1000 + world.triggers.length + 1);
      trigger.getUniqueId = () => trigger.uid;
      trigger.getHandlerFunction = () => handler;
      world.triggers.push(trigger);
      return trigger;
    },
  };
  return builder;
}

function services(world) {
  return {
    SpreadsheetApp: {
      openById: (id) => {
        if (!world.books[id]) throw new Error('No item with the given ID could be found: ' + id);
        return world.books[id];
      },
      create: (name) => {
        const book = new FakeBook(world, 'created-' + name, { Sheet1: [] });
        world.books[book.id] = book;
        world.ops.push({ type: 'write', book: book.id });
        return book;
      },
      flush: () => { world.flushes += 1; },
    },
    PropertiesService: { getScriptProperties: () => propertyStore(world) },
    CacheService: { getScriptCache: () => cacheStore(world) },
    LockService: { getScriptLock: () => scriptLock(world) },
    Utilities: {
      DigestAlgorithm: { SHA_256: 'sha256' },
      Charset: { UTF_8: 'utf8' },
      computeDigest: (algorithm, text) => [...crypto.createHash(algorithm).update(text, 'utf8').digest()]
        .map((byte) => (byte > 127 ? byte - 256 : byte)),
      getUuid: () => crypto.randomUUID(),
      formatDate,
    },
    MailApp: { sendEmail: (message) => {
      if (world.failures.mail) throw new Error('Service invoked too many times for one day: email.');
      world.mails.push(JSON.parse(JSON.stringify(message)));
    } },
    Session: {
      getActiveUser: () => ({ getEmail: () => world.activeUser }),
      getEffectiveUser: () => ({ getEmail: () => OWNER }),
    },
    ContentService: {
      MimeType: { JSON: 'application/json', TEXT: 'text/plain' },
      createTextOutput: (text) => {
        const output = { text, mime: null, setMimeType: (mime) => { output.mime = mime; return output; } };
        return output;
      },
    },
    ScriptApp: {
      newTrigger: (handler) => triggerBuilder(world, handler),
      getProjectTriggers: () => world.triggers.slice(),
      deleteTrigger: (trigger) => { world.triggers = world.triggers.filter((other) => other !== trigger); },
    },
    Logger: { log: (...parts) => { world.logs.push(parts.map(String).join(' ')); } },
  };
}

function demoPinRecord(pin, salt) {
  const { makePinRecord_ } = require('../Security.js');
  return makePinRecord_(pin, salt, sha);
}

function attendanceGrids(options) {
  const grids = { Setup: setupGrid({ staff: options.staff, settings: options.settings, rowsAbove: options.setupRowsAbove, colsBefore: options.setupColsBefore,
    offsetMinutes: options.zone ? options.zone.offsetMinutes : 330 }) };
  const names = (options.staff || STAFF).map((person) => person.name);
  MONTHS.forEach((tab, index) => { grids[tab] = monthGrid({ month: index + 1, names, ...(options.month || {}) }); });
  grids['Monthly Summary'] = summaryGrid({ names, ...(options.summary || {}) });
  return grids;
}

function demoLog(world, options) {
  const blank = (count) => Array(count).fill('');
  const book = new FakeBook(world, LOG_ID, {
    Log: [LOG_HEADINGS, ...(options.log || []).map((row) => [...row, ...blank(LOG_FIELDS.length)].slice(0, LOG_FIELDS.length))],
    Requests: [REQUEST_HEADINGS, ...(options.requests || []).map((row) => REQUEST_FIELDS.map((field) => row[field] ?? ''))],
  }, options.logZone);
  if (options.logAutoDates) return book;
  book.sheets[0].formats.push({ range: { row: 2, column: 1, rows: 1e6, columns: 6 }, format: '@' },
    { range: { row: 2, column: 8, rows: 1e6, columns: 4 }, format: '@' });
  book.sheets[1].formats.push({ range: { row: 2, column: 1, rows: 1e6, columns: 12 }, format: '@' });
  return book;
}

/** Builds a world and loads the script into it. */
function createWorld(options = {}) {
  const world = {
    now: new Date(options.now || '2026-12-03T06:22:08Z'), ops: [], propWrites: [], mails: [], logs: [], triggers: [],
    cache: {}, books: {}, hooks: {}, failures: {}, flushes: 0, lockHeld: false, lockBusy: false,
    activeUser: '', owner: OWNER, logId: LOG_ID,
  };
  world.props = {
    ATTENDANCE_SHEET_ID: BOOK_ID, LOG_SHEET_ID: LOG_ID, NOTIFY_EMAILS: MAIL_TO, DRY_RUN: 'false', PARTNERS, NIGHT_TRIGGER_ID: NIGHT_UID,
    ...Object.fromEntries(Object.keys(PINS).flatMap((id) => [['PIN_' + keyOf(id), demoPinRecord(PINS[id], 'salt-' + id)],
      ['PHONES_' + keyOf(id), JSON.stringify([sha(TOKENS[id])])]])),
    ...options.props,
  };
  world.books[BOOK_ID] = new FakeBook(world, BOOK_ID, attendanceGrids(options), options.zone);
  world.books[LOG_ID] = demoLog(world, options);
  world.app = vm.createContext(services(world));
  (options.files || SCRIPT_FILES).forEach((name) => {
    vm.runInContext(fs.readFileSync(path.join(FOLDER, name), 'utf8'), world.app, { filename: path.join(FOLDER, name) });
  });
  world.app.now_ = () => new Date(world.now.getTime());
  return Object.assign(world, helpers(world));
}

function helpers(world) {
  const plain = (value) => JSON.parse(JSON.stringify(value));
  const tab = (name) => world.books[BOOK_ID].getSheetByName(name);
  const records = (name, fields) => world.books[LOG_ID].getSheetByName(name).grid.slice(1)
    .map((row) => Object.fromEntries(fields.map((field, index) => [field, plain(row[index] ?? '')])));
  const post = (body, type = 'text/plain;charset=utf-8') => {
    const contents = typeof body === 'string' ? body : JSON.stringify(body);
    const output = world.app.doPost({ postData: { contents, length: contents.length, type } });
    if (output.mime !== 'application/json') throw new Error('not JSON: ' + output.mime);
    return JSON.parse(output.text);
  };
  /** The cell for a person and a day, found the way a person reads the tab. */
  const cell = (tabName, name, day) => {
    const { grid } = tab(tabName);
    const header = grid.findIndex((row) => row.includes('Employee'));
    const row = grid.findIndex((cells, index) => index > header && cells.some((text) => String(text).trim() === name));
    return { row: row + 1, column: grid[header].indexOf(day) + 1 };
  };
  const login = (id = 'P1', pin = PINS[id]) => post({ action: 'session', token: TOKENS[id], pin });
  return {
    tab, post, cell, plain, login,
    log: () => world.books[LOG_ID].getSheetByName('Log'),
    me: (id) => post({ action: 'me', token: TOKENS[id] }),
    tap: (id, kind, { pin = PINS[id], token = TOKENS[id], distance = 20 } = {}) => post({ action: 'tap', token, pin, kind, distance }),
    ask: (id, fields) => post({ action: 'request', token: TOKENS[id], pin: PINS[id], ...fields }),
    cancel: (id, request) => post({ action: 'cancel', token: TOKENS[id], pin: PINS[id], request }),
    /** A partner action in a fresh session, or in the session given. */
    partner: (action, fields, { id = 'P1', session = login(id).session } = {}) => post({ action, token: TOKENS[id], session, ...fields }),
    pair: (code = PAIRING_CODE, pin = PINS['DEMO-01']) => post({ action: 'pair', code, pin }),
    mark: (tabName, name, day) => { const at = cell(tabName, name, day); return tab(tabName).value(at.row, at.column); },
    setMark: (tabName, name, day, value) => { const at = cell(tabName, name, day); tab(tabName).grid[at.row - 1][at.column - 1] = value; },
    setFormula: (tabName, name, day, formula) => { const at = cell(tabName, name, day); tab(tabName).formulas[at.row + ',' + at.column] = formula; },
    logRows: () => records('Log', LOG_FIELDS),
    requests: () => records('Requests', REQUEST_FIELDS),
    snapshot: () => JSON.stringify(world.books[BOOK_ID].sheets.map((sheet) => [sheet.name, sheet.grid, sheet.formulas])),
    attendanceWrites: () => world.ops.filter((op) => op.type === 'write' && op.book === BOOK_ID),
    asOwner: () => { world.activeUser = OWNER; },
    allowPairing: (id = 'DEMO-01', minutes = 15) => {
      world.props['PAIR_' + keyOf(id)] = JSON.stringify({ hash: sha(PAIRING_CODE), expires: world.now.getTime() + minutes * 60000 });
    },
    night: () => world.app.nightly({ triggerUid: NIGHT_UID }),
    later: (iso) => { world.now = new Date(iso); },
    /** A value from the script's shared scope, constants included. */
    peek: (expression) => plain(vm.runInContext(expression, world.app)),
  };
}

module.exports = { createWorld, SCRIPT_FILES, FOLDER, BOOK_ID, LOG_ID, OWNER, MAIL_TO, TOKENS, PINS, PAIRING_CODE, NIGHT_UID,
  LOG_FIELDS, REQUEST_FIELDS, keyOf, sha };
