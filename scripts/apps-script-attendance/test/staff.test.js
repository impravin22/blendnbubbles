'use strict';

/** What a member of staff does: taps, requests, cancelling and "me". */

const test = require('node:test');
const assert = require('node:assert/strict');
const { createWorld, BOOK_ID, LOG_ID, TOKENS, PINS } = require('./fakes.js');
const { STAFF } = require('./fixtures.js');

const MINUTE = 60000;
const TUESDAY = '2026-12-01T06:22:08Z';
const staffWith = (changes) => STAFF.map((person, index) => ({ ...person, ...(changes[index] || {}) }));
const advance = (world, minutes) => { world.now = new Date(world.now.getTime() + minutes * MINUTE); };

test('a tap adds one log row and never touches the attendance spreadsheet', () => {
  const world = createWorld();
  const before = world.snapshot();
  assert.deepEqual(world.tap('DEMO-01', 'in', { distance: 37.4 }), { ok: true, kind: 'in', name: 'Tara Moon',
    timeText: '11:52 am', where: 'at shop', isRepeat: false, isWeeklyOff: false });
  assert.equal(world.snapshot(), before);
  assert.equal(world.attendanceWrites().length, 0);
  assert.deepEqual(world.logRows(), [{ timestamp: '2026-12-03 11:52:08', date: '2026-12-03', id: 'DEMO-01', name: 'Tara Moon',
    action: 'in', where: 'at shop', distance: 40, old: '', code: '', by: '', note: '' }]);
  assert.equal(world.requests().length, 0);
});

test('where is at shop, away or unknown', () => {
  const world = createWorld();
  world.tap('DEMO-01', 'in', { distance: 150 });
  world.tap('DEMO-02', 'in', { distance: 1234 });
  world.tap('DEMO-03', 'in', { distance: null });
  world.post({ action: 'tap', token: TOKENS['DEMO-01'], pin: PINS['DEMO-01'], kind: 'out' });
  assert.deepEqual(world.logRows().map((row) => [row.where, row.distance]),
    [['at shop', 150], ['away', 1230], ['unknown', ''], ['unknown', '']]);
});

test('a tap on the weekly off asks for WW, once, and writes nothing', () => {
  const world = createWorld({ now: TUESDAY });
  assert.equal(world.tap('DEMO-01', 'in').isWeeklyOff, true);
  world.tap('DEMO-01', 'in');
  world.tap('DEMO-01', 'out');
  assert.deepEqual(world.requests().map((row) => [row.id, row.kind, row.from, row.to, row.status]),
    [['DEMO-01', 'worked_off', '2026-12-01', '2026-12-01', 'waiting']]);
  assert.equal(world.attendanceWrites().length, 0);
});

test('if the WW request could not be saved, tapping again saves it', () => {
  const world = createWorld({ now: TUESDAY });
  const requests = world.books[LOG_ID].getSheetByName('Requests');
  requests.name = 'Gone';
  assert.equal(world.tap('DEMO-01', 'in').code, 'sheet_problem');
  requests.name = 'Requests';
  assert.equal(world.tap('DEMO-01', 'in').isRepeat, true);
  assert.equal(world.requests().length, 1);
  assert.equal(world.logRows().length, 1);
});

test('a double tap keeps the first row, in and out alike', () => {
  const world = createWorld();
  world.tap('DEMO-01', 'in', { distance: 900 });
  advance(world, 30);
  const again = world.tap('DEMO-01', 'in', { distance: 10 });
  assert.deepEqual([again.isRepeat, again.timeText, again.where], [true, '11:52 am', 'away']);
  world.tap('DEMO-01', 'out');
  advance(world, 30);
  assert.deepEqual([world.tap('DEMO-01', 'out').timeText, world.logRows().length], ['12:22 pm', 2]);
});

test('leaving without a check-in is noted', () => {
  const world = createWorld();
  assert.equal(world.tap('DEMO-01', 'out').ok, true);
  assert.equal(world.logRows()[0].note, 'No check-in today');
});

test('the day turns at midnight in Kolkata, not UTC, month end and new year included', () => {
  for (const [iso, date] of [['2026-12-03T18:29:59Z', '2026-12-03'], ['2026-12-03T18:30:00Z', '2026-12-04'],
    ['2026-11-30T18:40:00Z', '2026-12-01'], ['2026-12-31T18:29:00Z', '2026-12-31'], ['2026-12-31T18:30:00Z', '2027-01-01']]) {
    const world = createWorld({ now: iso });
    assert.equal(world.tap('DEMO-01', 'in').ok, true);
    assert.equal(world.logRows()[0].date, date, iso);
  }
});

test('taps and requests are still matched when Sheets turns the texts into dates', () => {
  for (const logZone of [undefined, { name: 'Asia/Taipei', offsetText: '+08:00' }]) {
    const world = createWorld({ logAutoDates: true, logZone });
    world.tap('DEMO-01', 'in');
    assert.equal(typeof world.log().value(2, 2), 'object');
    const again = world.tap('DEMO-01', 'in');
    assert.deepEqual([again.isRepeat, again.timeText], [true, '11:52 am']);
    assert.equal(world.ask('DEMO-01', { kind: 'half', from: '2026-12-10' }).ok, true);
    assert.equal(world.ask('DEMO-01', { kind: 'half', from: '2026-12-10' }).code, 'overlaps');
    assert.equal(world.me('DEMO-01').requests[0].from, '2026-12-10');
  }
});

test('two taps at once: the second waits its turn and only one row is added', () => {
  const world = createWorld();
  let second = null;
  world.hooks.read = () => { world.hooks = {}; second = world.tap('DEMO-01', 'in'); };
  assert.equal(world.tap('DEMO-01', 'in').ok, true);
  assert.deepEqual(second, { ok: false, code: 'busy' });
  assert.equal(world.logRows().length, 1);
});

test('every read and write for a tap, a request and a cancel happens inside the lock, and it is let go', () => {
  const world = createWorld();
  world.tap('DEMO-01', 'in');
  const { request } = world.ask('DEMO-01', { kind: 'half', from: '2026-12-10' });
  world.cancel('DEMO-01', request);
  assert.ok(world.ops.length > 10);
  assert.equal(world.ops.every((op) => op.locked), true);
  world.books = {};
  world.tap('DEMO-01', 'in');
  assert.equal(world.lockHeld, false);
});

test('me returns only the person\'s own name, day, waiting requests and balance', () => {
  const world = createWorld({ summary: { balances: { 'Tara Moon': 3.5, 'Leo Pearl': 8 } } });
  const blank = { ok: true, role: 'staff', name: 'Tara Moon', date: '2026-12-03', dayText: 'Thursday 3 December', isIn: false, inAt: '', outAt: '',
    isWeeklyOff: false, requests: [], balance: 3.5, balanceMonth: 'Nov', notice: [2, 7, 7] };
  assert.deepEqual(world.me('DEMO-01'), blank);
  world.tap('DEMO-02', 'in');
  world.ask('DEMO-02', { kind: 'half', from: '2026-12-10' });
  assert.deepEqual(world.me('DEMO-01'), blank);
  world.tap('DEMO-01', 'in');
  const { request } = world.ask('DEMO-01', { kind: 'leave', from: '2026-12-10', to: '2026-12-11' });
  assert.deepEqual(world.me('DEMO-01'), { ...blank, isIn: true, inAt: '11:52 am',
    requests: [{ request, kind: 'leave', from: '2026-12-10', to: '2026-12-11' }] });
  world.tap('DEMO-01', 'out');
  assert.equal(world.me('DEMO-01').isIn, false);
  world.later('2026-12-04T06:00:00Z');
  assert.deepEqual([world.me('DEMO-01').inAt, world.me('DEMO-01').requests.length], ['', 1]);
  assert.doesNotMatch(JSON.stringify(world.me('DEMO-01')), /DEMO-0|Leo|Mina|987654/);
});

test('a partner\'s me gives their name and role only', () => {
  assert.deepEqual(createWorld().me('P1'), { ok: true, role: 'partner', name: 'First Partner' });
});

test('the balance is read, never worked out: it does not move when leave is approved here', () => {
  const world = createWorld({ summary: { balances: { 'Tara Moon': 2 } } });
  const { request } = world.ask('DEMO-01', { kind: 'leave', from: '2026-12-10', to: '2026-12-10' });
  world.partner('approve', { scope: 'request', request });
  assert.equal(world.me('DEMO-01').balance, 2);
  const summary = world.tab('Monthly Summary');
  const row = summary.grid.findIndex((cells) => cells[0] === 'Nov' && cells[1] === 'Tara Moon');
  summary.grid[row][5] = 0.5;
  assert.equal(world.me('DEMO-01').balance, 0.5);
});

test('the balance is unknown, not guessed, when the summary is not clear', () => {
  const clear = createWorld();
  for (const spoil of [(world) => { world.tab('Monthly Summary').grid[1][5] = 'Balance'; },
    (world) => { world.tab('Monthly Summary').name = 'Summary'; },
    (world) => { world.tab('Monthly Summary').grid.push(['Nov', 'Tara Moon', 0, 0, 0, 9]); },
    (world) => { world.tab('Monthly Summary').grid.forEach((row) => { if (row[1] === 'Tara Moon') row[5] = '#REF!'; }); },
    (world) => { world.tab('Nov').grid[1][1] = 2025; }]) {
    const world = createWorld();
    spoil(world);
    assert.deepEqual([world.me('DEMO-01').ok, world.me('DEMO-01').balance], [true, null]);
  }
  assert.equal(clear.me('DEMO-01').balance, 5);
});

test('in January the balance is December\'s on the old spreadsheet and unknown on the new one', () => {
  assert.equal(createWorld({ now: '2027-01-02T06:00:00Z' }).me('DEMO-01').balance, 5);
  assert.equal(createWorld({ now: '2027-01-02T06:00:00Z', month: { year: 2027 } }).me('DEMO-01').balance, null);
});

test('asking for a half day or leave adds one waiting request and writes no mark', () => {
  const world = createWorld();
  const half = world.ask('DEMO-01', { kind: 'half', from: '2026-12-03' });
  const leave = world.ask('DEMO-01', { kind: 'leave', from: '2026-12-10', to: '2026-12-12' });
  assert.match(half.request, /^[2-9A-HJKMNP-Z]{8}$/);
  assert.notEqual(half.request, leave.request);
  assert.deepEqual(world.requests().map((row) => [row.request, row.kind, row.from, row.to, row.status, row.madeAt]), [
    [half.request, 'half', '2026-12-03', '2026-12-03', 'waiting', '2026-12-03 11:52:08'],
    [leave.request, 'leave', '2026-12-10', '2026-12-12', 'waiting', '2026-12-03 11:52:08']]);
  assert.equal(world.attendanceWrites().length, 0);
});

test('requests for the past, the wrong way round, too long, too far, across a year or for no real day are refused', () => {
  const world = createWorld();
  for (const [from, to, code] of [['2026-12-02', '2026-12-04', 'date_past'], ['2026-12-12', '2026-12-10', 'bad_request'],
    ['2026-12-30', '2027-01-02', 'crosses_year'], ['2027-03-01', '2027-04-05', 'range_too_long'], ['2027-12-10', '2027-12-10', 'too_far'],
    ['2026-02-30', '2026-12-10', 'bad_request'], ['2026-12-10', '2026-13-01', 'bad_request']]) {
    assert.deepEqual(world.ask('DEMO-01', { kind: 'leave', from, to }), { ok: false, code }, from);
  }
  assert.equal(world.requests().length, 0);
});

test('today for a request is today in Kolkata', () => {
  const world = createWorld({ now: '2026-12-03T18:30:00Z' });
  assert.equal(world.ask('DEMO-01', { kind: 'half', from: '2026-12-03' }).code, 'date_past');
  assert.equal(world.ask('DEMO-01', { kind: 'half', from: '2026-12-04' }).ok, true);
});

test('a request only for weekly offs is refused, a range over one is not', () => {
  const world = createWorld();
  assert.equal(world.ask('DEMO-01', { kind: 'half', from: '2026-12-08' }).code, 'not_working_day');
  assert.equal(world.ask('DEMO-01', { kind: 'leave', from: '2026-12-08', to: '2026-12-08' }).code, 'not_working_day');
  assert.equal(world.ask('DEMO-01', { kind: 'leave', from: '2026-12-07', to: '2026-12-09' }).ok, true);
});

test('a request that meets a live one is refused; after cancelling it is not', () => {
  const world = createWorld();
  const { request } = world.ask('DEMO-01', { kind: 'leave', from: '2026-12-10', to: '2026-12-12' });
  assert.equal(world.ask('DEMO-01', { kind: 'half', from: '2026-12-12' }).code, 'overlaps');
  assert.equal(world.ask('DEMO-02', { kind: 'half', from: '2026-12-12' }).ok, true);
  assert.deepEqual(world.cancel('DEMO-01', request), { ok: true, request, state: 'cancelled', isRepeat: false });
  assert.equal(world.ask('DEMO-01', { kind: 'half', from: '2026-12-12' }).ok, true);
});

test('ten waiting requests are enough', () => {
  const world = createWorld();
  for (let day = 10; day < 20; day += 1) world.ask('DEMO-03', { kind: 'half', from: '2026-12-' + day });
  assert.equal(world.ask('DEMO-03', { kind: 'half', from: '2026-12-21' }).code, 'too_many_requests');
});

test('asking and cancelling over and over stops at ten a day, so others stay in sight', () => {
  const world = createWorld();
  const other = world.ask('DEMO-01', { kind: 'half', from: '2026-12-10' }).request;
  for (let time = 0; time < 10; time += 1) world.cancel('DEMO-03', world.ask('DEMO-03', { kind: 'half', from: '2026-12-10' }).request);
  assert.equal(world.ask('DEMO-03', { kind: 'half', from: '2026-12-10' }).code, 'too_many_today');
  assert.equal(world.requests().length, 11);
  assert.equal(world.partner('day', { date: '2026-12-03' }).requests[0].request, other);
  world.later('2026-12-04T06:00:00Z');
  assert.equal(world.ask('DEMO-03', { kind: 'half', from: '2026-12-10' }).ok, true);
});

test('only the owner can cancel, only while waiting, and twice is harmless', () => {
  const world = createWorld();
  const { request } = world.ask('DEMO-01', { kind: 'half', from: '2026-12-10' });
  assert.deepEqual(world.cancel('DEMO-02', request), { ok: false, code: 'unknown_request' });
  assert.deepEqual(world.cancel('DEMO-01', 'ZZZZ2222'), { ok: false, code: 'unknown_request' });
  world.cancel('DEMO-01', request);
  assert.equal(world.cancel('DEMO-01', request).isRepeat, true);
  const other = world.ask('DEMO-01', { kind: 'half', from: '2026-12-11' }).request;
  world.partner('approve', { scope: 'request', request: other });
  assert.deepEqual(world.cancel('DEMO-01', other), { ok: false, code: 'already_decided', state: 'approved' });
  assert.equal(world.mark('Dec', 'Tara Moon', 11), 'HD');
});

test('hostile text from the Setup tab never becomes a formula in the Log or the Requests', () => {
  const name = '=HYPERLINK("https://evil.example","x")';
  const world = createWorld({ staff: staffWith([{ name }]), logAutoDates: true });
  world.tap('DEMO-01', 'in');
  world.ask('DEMO-01', { kind: 'half', from: '2026-12-10' });
  for (const sheet of world.books[LOG_ID].sheets) assert.deepEqual(sheet.formulas, {});
  assert.deepEqual([world.logRows()[0].name, world.requests()[0].name], [name, name]);
});

test('the log grows past its last row', () => {
  const world = createWorld();
  world.log().maxRows = 1;
  assert.equal(world.tap('DEMO-01', 'in').ok, true);
  assert.equal(world.logRows().length, 1);
});

test('when the log cannot be opened or written the person is told, not left guessing', () => {
  for (const id of ['', 'missing-log']) {
    assert.match(createWorld({ props: { LOG_SHEET_ID: id } }).tap('DEMO-01', 'in').message, /log could not be opened/);
  }
  const world = createWorld();
  world.failures.log = true;
  assert.equal(world.tap('DEMO-01', 'in').code, 'sheet_problem');
  world.books[LOG_ID].sheets = [];
  assert.match(world.me('DEMO-01').message, /log could not be opened/);
});

test('a missing Setup tab, a missing staff table and a doubled id are refused in plain words', () => {
  const twice = createWorld({ staff: staffWith([{}, { id: 'DEMO-01' }]) });
  assert.equal(twice.tap('DEMO-01', 'in').message, 'Two people on the Setup tab share one Employee ID.');
  const world = createWorld();
  world.tab('Setup').grid[5][2] = 'Code';
  assert.match(world.tap('DEMO-01', 'in').message, /staff table on the Setup tab/);
  world.books[BOOK_ID].sheets = world.books[BOOK_ID].sheets.filter((sheet) => sheet.name !== 'Setup');
  assert.match(world.tap('DEMO-01', 'in').message, /no Setup tab/);
});

test('joining dates are read in the spreadsheet\'s own time zone, and the Setup table may sit anywhere', () => {
  const zone = { name: 'Asia/Taipei', offsetText: '+08:00', offsetMinutes: 480 };
  const world = createWorld({ zone, setupRowsAbove: 9, setupColsBefore: 3, staff: staffWith([{ joined: '2026-12-03' }, { joined: '2026-12-04' }]) });
  assert.equal(world.tap('DEMO-01', 'in').ok, true);
  assert.equal(world.tap('DEMO-02', 'in').code, 'not_active');
});

test('me tells staff how far ahead to ask, with Setup\'s figure for three days or more', () => {
  assert.deepEqual(createWorld({ settings: [['Notice required for 3+ consecutive leave days', 15]] }).me('DEMO-01').notice, [2, 7, 15]);
  assert.deepEqual(createWorld({ settings: [] }).me('DEMO-01').notice, [2, 7, null]);
});
