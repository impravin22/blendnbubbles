'use strict';

/** Deciding requests: half days, leave and worked weekly offs. */

const test = require('node:test');
const assert = require('node:assert/strict');
const { createWorld } = require('./fakes.js');
const { STAFF } = require('./fixtures.js');

const staffWith = (changes) => STAFF.map((person, index) => ({ ...person, ...(changes[index] || {}) }));
const approve = (world, request, extra = {}) => world.partner('approve', { scope: 'request', request, ...extra });
const decline = (world, request) => world.partner('decline', { request });
const leave = (world, from, to = from, id = 'DEMO-01') => world.ask(id, { kind: 'leave', from, to }).request;
const half = (world, from, id = 'DEMO-01') => world.ask(id, { kind: 'half', from }).request;
const marks = (world, tab, days, name = 'Tara Moon') => days.map((day) => world.mark(tab, name, day));
const statusOf = (world, request) => world.requests().find((row) => row.request === request).status;
const waitingRow = (extra) => ({ request: 'ABCD2345', madeAt: '2026-11-20 10:00:00', id: 'DEMO-01', name: 'Tara Moon', kind: 'leave',
  from: '2026-12-10', to: '2026-12-10', status: 'waiting', ...extra });

test('approved leave writes L on each future day and leaves the weekly off alone', () => {
  const world = createWorld();
  const request = leave(world, '2026-12-07', '2026-12-09');
  assert.deepEqual(approve(world, request), { ok: true, request, state: 'approved', code: 'L', dates: ['2026-12-07', '2026-12-09'],
    isRepeat: false, isTrial: false });
  assert.deepEqual(marks(world, 'Dec', [7, 8, 9]), ['L', '', 'L']);
  const row = world.requests()[0];
  assert.deepEqual([row.status, row.decidedAt, row.decidedBy, row.written], ['approved', '2026-12-03 11:52:08', 'P1', 'L 2026-12-07, 2026-12-09']);
  assert.deepEqual(world.logRows().map((one) => [one.action, one.date, one.old, one.code, one.by]),
    [['approved', '2026-12-07', '', 'L', 'P1'], ['approved', '2026-12-09', '', 'L', 'P1']]);
});

test('a W already on the weekly off, and a shop holiday, stay as they are', () => {
  const world = createWorld({ month: { holidays: { 9: 'H' } } });
  world.setMark('Dec', 'Tara Moon', 8, 'W');
  approve(world, leave(world, '2026-12-07', '2026-12-10'));
  assert.deepEqual(marks(world, 'Dec', [7, 8, 9, 10]), ['L', 'W', '', 'L']);
});

test('leave over a month end writes on both tabs', () => {
  const world = createWorld({ now: '2026-11-20T06:00:00Z' });
  assert.equal(approve(world, leave(world, '2026-11-29', '2026-12-02')).ok, true);
  assert.deepEqual([...marks(world, 'Nov', [28, 29, 30]), ...marks(world, 'Dec', [1, 2, 3])], ['', 'L', 'L', '', 'L', '']);
});

test('leave to 31 December works; January waits for its own spreadsheet and nothing is half written', () => {
  const world = createWorld();
  assert.equal(approve(world, leave(world, '2026-12-30', '2026-12-31')).ok, true);
  assert.deepEqual(marks(world, 'Dec', [30, 31]), ['L', 'L']);
  const january = leave(world, '2027-01-04', '2027-01-05');
  const before = world.snapshot();
  assert.match(approve(world, january).message, /Year on the Jan tab does not match 2027/);
  assert.deepEqual([world.snapshot(), statusOf(world, january)], [before, 'waiting']);
});

test('leave replaces a default P and blank cells, and nothing else', () => {
  const world = createWorld();
  world.setMark('Dec', 'Tara Moon', 10, 'P');
  assert.equal(approve(world, leave(world, '2026-12-10', '2026-12-11')).ok, true);
  assert.deepEqual(marks(world, 'Dec', [10, 11]), ['L', 'L']);
  assert.equal(world.logRows()[0].old, 'P');
  for (const mark of ['HD', 'A', 'H', 'UL', 'W', 'WW']) {
    const other = createWorld();
    other.setMark('Dec', 'Tara Moon', 11, mark);
    const request = leave(other, '2026-12-10', '2026-12-11');
    assert.deepEqual(approve(other, request), { ok: false, code: 'conflict', dates: [{ date: '2026-12-11', mark }] });
    assert.deepEqual([other.attendanceWrites().length, statusOf(other, request)], [0, 'waiting']);
  }
});

test('a formula or odd text anywhere in the range stops the whole approval', () => {
  const formula = createWorld();
  formula.setFormula('Dec', 'Tara Moon', 11, '=""');
  const odd = createWorld();
  odd.setMark('Dec', 'Tara Moon', 11, 'maybe');
  for (const world of [formula, odd]) {
    assert.deepEqual(approve(world, leave(world, '2026-12-10', '2026-12-11')).dates, [{ date: '2026-12-11', mark: '' }]);
    assert.equal(world.attendanceWrites().length, 0);
  }
});

test('a partner may approve leave as UL, and only leave', () => {
  const world = createWorld();
  assert.equal(approve(world, leave(world, '2026-12-10'), { code: 'UL' }).code, 'UL');
  assert.equal(world.mark('Dec', 'Tara Moon', 10), 'UL');
  assert.equal(approve(world, half(world, '2026-12-11'), { code: 'UL' }).code, 'bad_request');
  assert.equal(world.mark('Dec', 'Tara Moon', 11), '');
});

test('an approved half day writes HD over a blank, over a default P, today and later', () => {
  const world = createWorld();
  world.setMark('Dec', 'Tara Moon', 3, 'P');
  assert.equal(approve(world, half(world, '2026-12-03')).ok, true);
  assert.equal(approve(world, half(world, '2026-12-10')).ok, true);
  assert.deepEqual(marks(world, 'Dec', [3, 10]), ['HD', 'HD']);
});

test('a half day asked for today and approved tomorrow replaces the P the evening check wrote', () => {
  const world = createWorld();
  const request = half(world, '2026-12-03');
  world.later('2026-12-03T17:00:00Z');
  world.night();
  assert.equal(world.mark('Dec', 'Tara Moon', 3), 'P');
  world.later('2026-12-04T06:00:00Z');
  assert.equal(approve(world, request).ok, true);
  assert.equal(world.mark('Dec', 'Tara Moon', 3), 'HD');
});

test('a half day on a day that has become a holiday or weekly off is refused', () => {
  const world = createWorld({ month: { holidays: { 10: 'H' } } });
  assert.equal(approve(world, half(world, '2026-12-10')).code, 'not_working_day');
  assert.equal(world.attendanceWrites().length, 0);
});

test('a worked weekly off is WW once approved, over a blank or the W of the evening check', () => {
  for (const isNightFirst of [false, true]) {
    const world = createWorld({ now: '2026-12-01T06:22:08Z' });
    world.tap('DEMO-01', 'in');
    if (isNightFirst) {
      world.later('2026-12-01T17:00:00Z');
      world.night();
      assert.equal(world.mark('Dec', 'Tara Moon', 1), 'W');
    }
    world.later('2026-12-02T06:00:00Z');
    assert.equal(approve(world, world.requests()[0].request).code, 'WW');
    assert.equal(world.mark('Dec', 'Tara Moon', 1), 'WW');
  }
});

test('a worked weekly off that a partner has marked otherwise is a conflict', () => {
  const world = createWorld({ now: '2026-12-01T06:22:08Z' });
  world.tap('DEMO-01', 'in');
  world.setMark('Dec', 'Tara Moon', 1, 'L');
  assert.equal(approve(world, world.requests()[0].request).code, 'conflict');
});

test('a past day can be approved only while its month is open', () => {
  const world = createWorld({ now: '2026-12-03T06:00:00Z', requests: [waitingRow({ from: '2026-11-30', to: '2026-12-02' })] });
  assert.equal(approve(world, 'ABCD2345').ok, true);
  assert.deepEqual([...marks(world, 'Nov', [30]), ...marks(world, 'Dec', [1, 2])], ['L', '', 'L']);
  const late = createWorld({ now: '2026-12-04T06:00:00Z', requests: [waitingRow({ from: '2026-11-30', to: '2026-12-02' })] });
  assert.equal(approve(late, 'ABCD2345').code, 'month_closed');
  assert.equal(late.attendanceWrites().length, 0);
});

test('approving twice, or after it was declined or cancelled, changes nothing', () => {
  const world = createWorld();
  const request = leave(world, '2026-12-10');
  approve(world, request);
  world.setMark('Dec', 'Tara Moon', 10, 'A');
  assert.equal(approve(world, request).isRepeat, true);
  assert.equal(world.mark('Dec', 'Tara Moon', 10), 'A');
  assert.deepEqual(decline(world, request), { ok: false, code: 'already_decided', state: 'approved' });
  const other = leave(world, '2026-12-14');
  assert.deepEqual(decline(world, other), { ok: true, request: other, state: 'declined', isRepeat: false });
  assert.equal(decline(world, other).isRepeat, true);
  assert.equal(approve(world, other).code, 'already_decided');
  const third = leave(world, '2026-12-16');
  world.cancel('DEMO-01', third);
  assert.deepEqual(approve(world, third), { ok: false, code: 'already_decided', state: 'cancelled' });
  assert.equal(world.mark('Dec', 'Tara Moon', 16), '');
});

test('unknown requests are refused, and a row someone broke by hand is not acted on', () => {
  const world = createWorld({ requests: [waitingRow({ kind: 'holiday' }), waitingRow({ request: 'BBBB2222', from: 'soon' }),
    waitingRow({ request: 'CCCC2222', from: '2026-12-12', to: '2026-12-10' }), waitingRow({ request: 'DDDD2222', to: '2027-12-10' })] });
  for (const request of ['ZZZZ2222', 'ABCD2345', 'BBBB2222', 'CCCC2222', 'DDDD2222']) {
    assert.equal(approve(world, request).code, 'unknown_request', request);
  }
  assert.equal(world.attendanceWrites().length, 0);
});

test('a worked weekly off can never be approved for a future date, even if the row says so', () => {
  const world = createWorld({ requests: [waitingRow({ kind: 'worked_off', from: '2026-12-08', to: '2026-12-08' })] });
  assert.equal(approve(world, 'ABCD2345').code, 'date_future');
  assert.equal(world.mark('Dec', 'Tara Moon', 8), '');
});

test('someone gone from the Setup tab, or not joined by the first day, is refused', () => {
  const gone = createWorld({ requests: [waitingRow({ id: 'DEMO-99' })] });
  assert.match(approve(gone, 'ABCD2345').message, /not on the Setup tab/);
  const early = createWorld({ requests: [waitingRow()], staff: staffWith([{ joined: '2026-12-11' }]) });
  assert.match(approve(early, 'ABCD2345').message, /had not joined/);
});

test('DRY_RUN writes nothing and leaves the request waiting for the real approval', () => {
  const world = createWorld({ props: { DRY_RUN: 'true' } });
  const request = leave(world, '2026-12-07', '2026-12-09');
  const before = world.snapshot();
  const reply = approve(world, request);
  assert.deepEqual([reply.ok, reply.isTrial, reply.dates], [true, true, ['2026-12-07', '2026-12-09']]);
  assert.deepEqual([world.snapshot(), statusOf(world, request)], [before, 'waiting']);
  assert.equal(world.logRows().at(-1).note, 'Trial: would write L.');
  world.props.DRY_RUN = 'false';
  assert.equal(approve(world, request).isTrial, false);
  assert.deepEqual(marks(world, 'Dec', [7, 9]), ['L', 'L']);
});

test('if the sheet refuses one day half way, the days written are logged and approving again finishes', () => {
  const world = createWorld();
  const request = leave(world, '2026-12-10', '2026-12-11');
  const bad = world.cell('Dec', 'Tara Moon', 11);
  world.tab('Dec').allowed = (row, column) => (column === bad.column ? ['P'] : null);
  assert.match(approve(world, request).message, /did not accept/);
  assert.deepEqual(marks(world, 'Dec', [10, 11]), ['L', '']);
  assert.deepEqual(world.logRows().map((row) => [row.date, row.code]), [['2026-12-10', 'L']]);
  assert.equal(statusOf(world, request), 'waiting');
  world.tab('Dec').allowed = null;
  assert.deepEqual(approve(world, request).dates, ['2026-12-10', '2026-12-11']);
  assert.deepEqual(marks(world, 'Dec', [10, 11]), ['L', 'L']);
});

test('a mark made between the look and the write stops there and is kept', () => {
  const world = createWorld();
  const request = leave(world, '2026-12-10');
  let looks = 0;
  world.hooks.formula = () => { looks += 1; if (looks === 2) world.setMark('Dec', 'Tara Moon', 10, 'A'); };
  assert.equal(approve(world, request).code, 'conflict');
  assert.deepEqual([world.mark('Dec', 'Tara Moon', 10), statusOf(world, request)], ['A', 'waiting']);
});

test('the partner is warned about others off, short notice and a low balance, and can still approve', () => {
  const world = createWorld({ summary: { balances: { 'Tara Moon': 1 } } });
  approve(world, leave(world, '2026-12-07', '2026-12-07', 'DEMO-03'));
  const request = leave(world, '2026-12-07', '2026-12-09');
  const { requests } = world.partner('day', { date: '2026-12-03' });
  assert.deepEqual(requests, [{ request, id: 'DEMO-01', name: 'Tara Moon', kind: 'leave', from: '2026-12-07', to: '2026-12-09',
    madeAt: '2026-12-03 11:52:08', days: 2, warnings: [{ kind: 'others_off', date: '2026-12-07', count: 1, max: 1 },
      { kind: 'short_notice', days: 4, rule: 7 }, { kind: 'low_balance', balance: 1, days: 2, suggest: 'UL' }] }]);
  assert.equal(approve(world, request).ok, true);
});

test('only L and UL of other active people count as off, against the sheet\'s own maximum', () => {
  const warn = (mark, options = {}) => {
    const world = createWorld(options);
    world.setMark('Dec', 'Leo Pearl', 10, mark);
    leave(world, '2026-12-10');
    return world.partner('day', { date: '2026-12-03' }).requests[0].warnings.filter((one) => one.kind === 'others_off').length;
  };
  assert.deepEqual(['L', 'UL', 'P', 'HD', 'W', 'A', ''].map((mark) => warn(mark)), [1, 1, 0, 0, 0, 0, 0]);
  assert.equal(warn('L', { month: { maxOnLeave: 2 } }), 0);
  assert.equal(warn('L', { staff: staffWith([{}, { status: 'Left' }]) }), 0);
});

test('notice of exactly the rule is enough, and an unknown rule or balance is said, not guessed', () => {
  const enough = createWorld();
  leave(enough, '2026-12-10');
  assert.deepEqual(enough.partner('day', { date: '2026-12-03' }).requests[0].warnings, []);
  const unknown = createWorld({ settings: [['Max staff on leave/day', 1]] });
  unknown.tab('Monthly Summary').name = 'Other';
  leave(unknown, '2026-12-05');
  assert.deepEqual(unknown.partner('day', { date: '2026-12-03' }).requests[0].warnings, [{ kind: 'balance_unknown' }]);
});

test('one day needs two days of notice, two a week, and more the figure on Setup', () => {
  const settings = [['Maximum staff on leave on the same day', 1], ['Notice required for 3+ consecutive leave days', 15]];
  const noticeOf = (from, to) => {
    const world = createWorld({ settings, summary: { balances: { 'Tara Moon': 30 } } });
    leave(world, from, to);
    return world.partner('day', { date: '2026-12-03' }).requests[0].warnings.filter((warning) => warning.kind === 'short_notice');
  };
  assert.deepEqual(noticeOf('2026-12-04', '2026-12-04'), [{ kind: 'short_notice', days: 1, rule: 2 }]);
  assert.deepEqual(noticeOf('2026-12-05', '2026-12-05'), []);
  assert.deepEqual(noticeOf('2026-12-09', '2026-12-10'), [{ kind: 'short_notice', days: 6, rule: 7 }]);
  assert.deepEqual(noticeOf('2026-12-10', '2026-12-11'), []);
  assert.deepEqual(noticeOf('2026-12-17', '2026-12-20'), [{ kind: 'short_notice', days: 14, rule: 15 }]);
  assert.deepEqual(noticeOf('2026-12-18', '2026-12-21'), []);
});

test('notice is counted from when the request was made', () => {
  const world = createWorld({ requests: [waitingRow({ madeAt: '2026-12-01 10:00:00', from: '2026-12-09', to: '2026-12-09' })] });
  assert.equal(world.partner('day', { date: '2026-12-03' }).requests[0].warnings.length, 0);
});

test('a request on a tab that cannot be read is still listed, with a warning', () => {
  const world = createWorld();
  leave(world, '2027-01-11');
  const [one] = world.partner('day', { date: '2026-12-03' }).requests;
  assert.deepEqual([one.from, one.warnings], ['2027-01-11', [{ kind: 'sheet_unclear' }]]);
});
