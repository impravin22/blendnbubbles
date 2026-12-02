'use strict';

/** What a partner does about marks and people. */

const test = require('node:test');
const assert = require('node:assert/strict');
const { createWorld, BOOK_ID, TOKENS, PINS, sha } = require('./fakes.js');
const { STAFF } = require('./fixtures.js');

const CODES = ['P', 'HD', 'W', 'WW', 'H', 'L', 'UL', 'A'];
const staffWith = (changes) => STAFF.map((person, index) => ({ ...person, ...(changes[index] || {}) }));
const setCode = (world, date, employee, code, how) => world.partner('mark', { date, employee, code }, how);
const early = (world, date, employee) => world.partner('approve', { scope: 'person', date, employee });
const atShop = (world, date) => world.partner('approve', { scope: 'at_shop', date });

test('a partner can set every code on a blank cell, and the log says the old, the new and who', () => {
  for (const code of CODES) {
    const world = createWorld();
    assert.deepEqual(setCode(world, '2026-12-02', 'DEMO-01', code), { ok: true, name: 'Tara Moon', date: '2026-12-02', code,
      old: '', isRepeat: false, isTrial: false });
    assert.equal(world.mark('Dec', 'Tara Moon', 2), code);
    const row = world.logRows().at(-1);
    assert.deepEqual([row.timestamp, row.date, row.id, row.action, row.old, row.code, row.by], ['2026-12-03 11:52:08', '2026-12-02', 'DEMO-01', 'mark', '', code, 'P1']);
  }
});

test('a partner may replace any code, and the old one is logged', () => {
  for (const old of CODES) {
    const world = createWorld();
    world.setMark('Dec', 'Tara Moon', 3, old);
    const code = old === 'A' ? 'UL' : 'A';
    assert.equal(setCode(world, '2026-12-03', 'DEMO-01', code, { id: 'P2' }).old, old);
    assert.equal(world.mark('Dec', 'Tara Moon', 3), code);
    assert.deepEqual([world.logRows().at(-1).old, world.logRows().at(-1).code, world.logRows().at(-1).by], [old, code, 'P2']);
  }
});

test('setting the same code again writes and logs nothing', () => {
  const world = createWorld();
  setCode(world, '2026-12-03', 'DEMO-01', 'A');
  const rows = world.logRows().length;
  assert.equal(setCode(world, '2026-12-03', 'DEMO-01', 'A').isRepeat, true);
  assert.deepEqual([world.attendanceWrites().length, world.logRows().length], [1, rows]);
});

test('a formula and odd text are never replaced, not even by a partner', () => {
  const world = createWorld();
  world.setFormula('Dec', 'Tara Moon', 3, '="P"');
  world.setMark('Dec', 'Tara Moon', 3, 'P');
  world.setMark('Dec', 'Leo Pearl', 3, 'see note');
  world.setMark('Dec', 'Mina Cup', 3, ' ');
  assert.deepEqual(['DEMO-01', 'DEMO-02', 'DEMO-03'].map((id) => setCode(world, '2026-12-03', id, 'A').code), ['has_formula', 'odd_cell', 'odd_cell']);
  assert.equal(world.attendanceWrites().length, 0);
});

test('a partner may never mark a future date or a closed month', () => {
  const world = createWorld({ now: '2026-12-03T06:00:00Z' });
  for (const [date, code] of [['2026-12-04', 'date_future'], ['2027-01-01', 'date_future'], ['2026-10-31', 'month_closed'],
    ['2025-12-03', 'month_closed'], ['2026-02-30', 'bad_request']]) {
    assert.equal(setCode(world, date, 'DEMO-01', 'A').code, code, date);
    assert.equal(early(world, date, 'DEMO-01').code, code, date);
    assert.equal(atShop(world, date).code, code, date);
  }
  assert.equal(world.attendanceWrites().length, 0);
  assert.equal(setCode(world, '2026-11-30', 'DEMO-01', 'A').ok, true);
  world.later('2026-12-03T18:30:00Z');
  assert.equal(setCode(world, '2026-11-29', 'DEMO-01', 'A').code, 'month_closed');
});

test('tomorrow in UTC is still today in Kolkata, and the other way round', () => {
  const world = createWorld({ now: '2026-12-03T18:29:59Z' });
  assert.equal(setCode(world, '2026-12-04', 'DEMO-01', 'A').code, 'date_future');
  world.later('2026-12-03T18:30:00Z');
  assert.equal(setCode(world, '2026-12-04', 'DEMO-01', 'A').ok, true);
});

test('31 December can be marked until 3 January, on the spreadsheet of that year only', () => {
  const old = createWorld({ now: '2027-01-03T06:00:00Z' });
  assert.equal(setCode(old, '2026-12-31', 'DEMO-01', 'A').ok, true);
  assert.equal(old.mark('Dec', 'Tara Moon', 31), 'A');
  const next = createWorld({ now: '2027-01-03T06:00:00Z', month: { year: 2027 } });
  assert.match(setCode(next, '2026-12-31', 'DEMO-01', 'A').message, /Year on the Dec tab does not match 2026/);
  assert.equal(next.attendanceWrites().length, 0);
});

test('people are matched by id, must have joined by that date, and may have left since', () => {
  const world = createWorld({ staff: staffWith([{ status: 'Left' }, { joined: '2026-12-03' }]) });
  assert.equal(setCode(world, '2026-12-02', 'DEMO-01', 'A').ok, true);
  assert.match(setCode(world, '2026-12-02', 'DEMO-02', 'A').message, /Leo Pearl had not joined/);
  assert.match(setCode(world, '2026-12-02', 'DEMO-99', 'A').message, /not on the Setup tab/);
});

test('a missing tab, name, doubled name, wrong month number or odd weekly off is refused in plain words', () => {
  const noTab = createWorld();
  noTab.books[BOOK_ID].sheets = noTab.books[BOOK_ID].sheets.filter((sheet) => sheet.name !== 'Dec');
  const wrongMonth = createWorld();
  wrongMonth.tab('Dec').grid[2][1] = 11;
  for (const [world, words] of [[noTab, /no Dec tab/], [wrongMonth, /Month number on the Dec tab/],
    [createWorld({ month: { names: ['Leo Pearl', 'Mina Cup'] } }), /Tara Moon is not on the Dec tab/],
    [createWorld({ month: { names: ['Tara Moon', 'Leo Pearl', 'Tara Moon'] } }), /Tara Moon appears twice/],
    [createWorld({ staff: staffWith([{}, { name: 'Tara Moon' }]), month: { names: ['Tara Moon', 'Mina Cup'] } }), /Tara Moon appears twice/],
    [createWorld({ staff: staffWith([{ off: 'Someday' }]) }), /weekly off for Tara Moon/]]) {
    const reply = setCode(world, '2026-12-03', 'DEMO-01', 'A');
    assert.equal(reply.code, 'sheet_problem');
    assert.match(reply.message, words);
    assert.equal(world.attendanceWrites().length, 0);
  }
});

test('the month tab may sit lower and further right', () => {
  const world = createWorld({ month: { rowsAbove: 4, colsBefore: 2 }, setupColsBefore: 1 });
  assert.equal(setCode(world, '2026-12-03', 'DEMO-02', 'A').ok, true);
  assert.equal(world.mark('Dec', 'Leo Pearl', 3), 'A');
});

test('when the sheet refuses the mark the partner is told and nothing is logged as done', () => {
  const world = createWorld();
  world.tab('Dec').allowed = () => ['L'];
  assert.match(setCode(world, '2026-12-03', 'DEMO-01', 'A').message, /did not accept the mark for Tara Moon/);
  assert.equal(world.logRows().filter((row) => row.action === 'mark').length, 0);
});

test('DRY_RUN answers as a trial, logs it and writes nothing', () => {
  const world = createWorld({ props: { DRY_RUN: 'true' } });
  const before = world.snapshot();
  assert.equal(setCode(world, '2026-12-03', 'DEMO-01', 'A').isTrial, true);
  assert.equal(early(world, '2026-12-03', 'DEMO-02').isTrial, true);
  assert.equal(atShop(world, '2026-12-03').isTrial, true);
  assert.equal(world.snapshot(), before);
  assert.deepEqual(world.logRows().map((row) => [row.action, row.code, row.note]),
    [['mark', '', 'Trial: would write A.'], ['approved', '', 'Trial: would write P.']]);
});

test('anything that is not a clear off keeps DRY_RUN on', () => {
  for (const [value, isTrial] of [['TRUE', true], [' true ', true], ['yes', true], ['1', true], ['false', false], ['', false], ['No', false]]) {
    assert.equal(setCode(createWorld({ props: { DRY_RUN: value } }), '2026-12-03', 'DEMO-01', 'A').isTrial, isTrial, value);
  }
});

test('approving one person early writes P into a blank cell only', () => {
  const world = createWorld();
  assert.deepEqual(early(world, '2026-12-03', 'DEMO-01'), { ok: true, name: 'Tara Moon', date: '2026-12-03', isTrial: false });
  assert.equal(world.mark('Dec', 'Tara Moon', 3), 'P');
  assert.deepEqual(early(world, '2026-12-03', 'DEMO-01'), { ok: false, code: 'already_marked', mark: 'P' });
  world.setMark('Dec', 'Leo Pearl', 3, 'L');
  assert.deepEqual(early(world, '2026-12-03', 'DEMO-02'), { ok: false, code: 'already_marked', mark: 'L' });
  world.setFormula('Dec', 'Mina Cup', 3, '=""');
  assert.equal(early(world, '2026-12-03', 'DEMO-03').code, 'has_formula');
  assert.equal(world.attendanceWrites().length, 1);
});

test('a weekly off and a shop holiday are not approved as P', () => {
  const world = createWorld({ month: { holidays: { 2: 'H' } } });
  assert.equal(early(world, '2026-12-01', 'DEMO-01').code, 'not_working_day');
  assert.equal(early(world, '2026-12-02', 'DEMO-01').code, 'not_working_day');
  assert.equal(world.attendanceWrites().length, 0);
});

test('approving everyone at the shop takes only those who tapped in there, and says why others were left', () => {
  const world = createWorld({ now: '2026-12-01T06:22:08Z' });
  world.tap('DEMO-01', 'in');
  world.tap('DEMO-02', 'in');
  world.tap('DEMO-03', 'in', { distance: 900 });
  assert.deepEqual(atShop(world, '2026-12-01'), { ok: true, date: '2026-12-01', approved: ['Leo Pearl'],
    skipped: [{ name: 'Tara Moon', reason: 'not_working_day' }], isTrial: false });
  assert.deepEqual(['Tara Moon', 'Leo Pearl', 'Mina Cup'].map((name) => world.mark('Dec', name, 1)), ['', 'P', '']);
  assert.deepEqual(atShop(world, '2026-12-01').skipped.map((one) => one.reason), ['not_working_day', 'already_marked']);
});

test('one person with a problem does not stop the others', () => {
  const world = createWorld({ month: { names: ['Leo Pearl', 'Mina Cup'] } });
  ['DEMO-01', 'DEMO-02', 'DEMO-03'].forEach((id) => world.tap(id, 'in'));
  const reply = atShop(world, '2026-12-03');
  assert.deepEqual([reply.approved, reply.skipped], [['Leo Pearl', 'Mina Cup'], [{ name: 'Tara Moon', reason: 'sheet_problem' }]]);
});

test('an unknown tap and a departure are never approved by "at the shop"', () => {
  const world = createWorld();
  world.tap('DEMO-01', 'in', { distance: null });
  world.tap('DEMO-02', 'out');
  assert.deepEqual(atShop(world, '2026-12-03').approved, []);
});

test('a mark made at the last moment wins over an early approval', () => {
  const world = createWorld();
  world.hooks.formula = () => { world.hooks = {}; world.setMark('Dec', 'Tara Moon', 3, 'L'); };
  assert.equal(early(world, '2026-12-03', 'DEMO-01').code, 'already_marked');
  assert.equal(world.mark('Dec', 'Tara Moon', 3), 'L');
});

test('day lists names, taps, marks and requests for a partner, and no salary, PIN or token', () => {
  const world = createWorld({ now: '2026-12-03T06:22:08Z' });
  world.tap('DEMO-01', 'in', { distance: 1234 });
  world.later('2026-12-03T16:28:00Z');
  world.tap('DEMO-01', 'out');
  world.setMark('Dec', 'Leo Pearl', 3, 'L');
  world.setMark('Dec', 'Mina Cup', 3, 'see note');
  const { request } = world.ask('DEMO-02', { kind: 'half', from: '2026-12-10' });
  const reply = world.partner('day', { date: '2026-12-03' });
  assert.deepEqual(Object.keys(reply).sort(), ['date', 'dayText', 'isHoliday', 'isOpen', 'ok', 'people', 'problem', 'requests']);
  assert.deepEqual(reply.people, [
    { id: 'DEMO-01', name: 'Tara Moon', isWeeklyOff: false, mark: '', isOdd: false,
      inAt: '11:52 am', inWhere: 'away', inDistance: '1230', outAt: '9:58 pm', outWhere: 'at shop' },
    { id: 'DEMO-02', name: 'Leo Pearl', isWeeklyOff: false, mark: 'L', isOdd: false, inAt: '', inWhere: '', inDistance: '', outAt: '', outWhere: '' },
    { id: 'DEMO-03', name: 'Mina Cup', isWeeklyOff: false, mark: '', isOdd: true, inAt: '', inWhere: '', inDistance: '', outAt: '', outWhere: '' }]);
  assert.deepEqual(reply.requests.map((one) => [one.request, one.name, one.kind, one.from, one.to]), [[request, 'Leo Pearl', 'half', '2026-12-10', '2026-12-10']]);
  assert.deepEqual([reply.isOpen, reply.isHoliday, reply.problem], [true, false, '']);
  const text = JSON.stringify(reply);
  for (const secret of ['987654', 'see note', ...Object.values(PINS), ...Object.values(TOKENS)]) assert.equal(text.includes(secret), false, secret);
});

test('day says holiday, weekly off, closed and future, and still lists people when the tab is unreadable', () => {
  const world = createWorld({ month: { holidays: { 1: 'H' } } });
  const holiday = world.partner('day', { date: '2026-12-01' });
  assert.deepEqual([holiday.isHoliday, holiday.people[0].isWeeklyOff], [true, true]);
  assert.equal(world.partner('day', { date: '2026-10-01' }).isOpen, false);
  assert.equal(world.partner('day', { date: '2026-12-20' }).isOpen, false);
  world.tab('Dec').grid[1][1] = 2025;
  const broken = world.partner('day', { date: '2026-12-03' });
  assert.match(broken.problem, /Year on the Dec tab/);
  assert.deepEqual([broken.ok, broken.people.length, broken.people[0].mark], [true, 3, '']);
  assert.equal(world.partner('day', { date: '2026-02-30' }).code, 'bad_request');
});

test('a new PIN is only for active staff, never a partner, and gives a user to someone new', () => {
  const world = createWorld({ staff: staffWith([{}, {}, { status: 'Left' }]) });
  for (const employee of ['DEMO-03', 'DEMO-99', 'P1']) {
    assert.equal(world.partner('resetPin', { employee }).code, 'unknown_person', employee);
  }
  delete world.props['USER_staff:DEMO-02'];
  delete world.props['PIN_staff:DEMO-02'];
  const { user, pin } = world.partner('resetPin', { employee: 'DEMO-02' });
  assert.equal(user, 'BNB-LEO');
  assert.equal(world.signIn('DEMO-02', pin, user).ok, true);
});

test('resetPin gives a new PIN once, kills the old one, unlocks the name and logs no PIN', () => {
  const world = createWorld();
  for (let tries = 0; tries < 5; tries += 1) world.tap('DEMO-01', 'in', { pin: '0000' });
  const { ok, name, user, pin } = world.partner('resetPin', { employee: 'DEMO-01' });
  assert.deepEqual([ok, name, user], [true, 'Tara Moon', 'BNB-TARA']);
  assert.match(pin, /^\d{4}$/);
  if (pin !== PINS['DEMO-01']) assert.equal(world.tap('DEMO-01', 'in').code, 'wrong_pin');
  assert.equal(world.tap('DEMO-01', 'in', { pin }).ok, true);
  assert.deepEqual([world.logRows().find((row) => row.action === 'PIN reset').by, JSON.stringify(world.logs).includes(pin)], ['P1', false]);
});

test('revokePhones cuts every staff phone and the PIN at once, even for someone who left, and never a partner\'s', () => {
  const world = createWorld({ staff: staffWith([{ status: 'Left' }]) });
  assert.deepEqual(world.partner('revokePhones', { employee: 'DEMO-01' }), { ok: true, removed: 1 });
  assert.equal(world.me('DEMO-01').code, 'not_paired');
  assert.equal(world.signIn().code, 'wrong_sign_in');
  assert.equal(world.me('DEMO-02').ok, true);
  assert.deepEqual(world.partner('revokePhones', { employee: 'P2' }), { ok: true, removed: 0 });
  assert.equal(world.me('P2').ok, true);
  assert.equal(world.logRows()[0].action, 'phones removed');
});

test('every partner change happens inside the lock', () => {
  const world = createWorld();
  const { session } = world.login();
  world.ops.length = 0;
  for (const [action, fields] of [['mark', { date: '2026-12-03', employee: 'DEMO-01', code: 'A' }], ['approve', { scope: 'at_shop', date: '2026-12-03' }],
    ['approve', { scope: 'person', date: '2026-12-03', employee: 'DEMO-02' }], ['resetPin', { employee: 'DEMO-03' }]]) {
    assert.equal(world.partner(action, fields, { session }).ok, true, action);
  }
  assert.equal(world.ops.every((op) => op.locked), true);
  world.lockBusy = true;
  assert.equal(world.partner('mark', { date: '2026-12-03', employee: 'DEMO-01', code: 'P' }, { session }).code, 'busy');
  assert.equal(world.mark('Dec', 'Tara Moon', 3), 'A');
});

test('a revoked partner phone ends its session', () => {
  const world = createWorld();
  const { session } = world.login();
  world.props['PHONES_partner:P1'] = JSON.stringify([sha('another phone')]);
  assert.equal(world.partner('day', { date: '2026-12-03' }, { session }).code, 'not_paired');
});

test('a partner cannot turn an absence into paid leave', () => {
  const world = createWorld();
  world.setMark('Dec', 'Tara Moon', 2, 'A');
  assert.deepEqual(world.partner('mark', { employee: 'DEMO-01', date: '2026-12-02', code: 'L' }), { ok: false, code: 'absence_stays' });
  assert.equal(world.mark('Dec', 'Tara Moon', 2), 'A');
  assert.equal(world.partner('mark', { employee: 'DEMO-01', date: '2026-12-02', code: 'P' }).ok, true);
});

test('a worked weekly off is WW, or P when the day off was moved', () => {
  for (const [code, mark] of [[undefined, 'WW'], ['WW', 'WW'], ['P', 'P']]) {
    const world = createWorld({ now: '2026-12-01T06:30:00Z' });
    world.tap('DEMO-01', 'in');
    const { request } = world.requests()[0];
    assert.equal(world.partner('approve', { scope: 'request', request, ...(code ? { code } : {}) }).ok, true);
    assert.equal(world.mark('Dec', 'Tara Moon', 1), mark);
    for (const wrong of ['L', 'UL']) assert.equal(world.partner('approve', { scope: 'request', request, code: wrong }).code, 'bad_request');
  }
});

test('leave cannot be approved as P or WW', () => {
  const world = createWorld();
  const { request } = world.ask('DEMO-01', { kind: 'leave', from: '2026-12-10', to: '2026-12-10' });
  for (const code of ['P', 'WW']) assert.equal(world.partner('approve', { scope: 'request', request, code }).code, 'bad_request');
});

test('approving again with another code says what was written', () => {
  const world = createWorld({ now: '2026-12-01T06:30:00Z' });
  world.tap('DEMO-01', 'in');
  const { request } = world.requests()[0];
  world.partner('approve', { scope: 'request', request });
  const again = world.partner('approve', { scope: 'request', request, code: 'P' });
  assert.deepEqual([again.code, again.isRepeat, world.mark('Dec', 'Tara Moon', 1)], ['WW', true, 'WW']);
});
