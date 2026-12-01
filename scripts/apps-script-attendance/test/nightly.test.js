'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createWorld, BOOK_ID, MAIL_TO, NIGHT_UID } = require('./fakes.js');
const { STAFF, STAFF_ROWS } = require('./fixtures.js');

// 1 December 2026 is a Tuesday: Tara's weekly off. 22:30 in Kolkata is 17:00 UTC.
const TUESDAY_NIGHT = '2026-12-01T17:00:00Z';
const THURSDAY_NIGHT = '2026-12-03T17:00:00Z';
const NAMES = STAFF.map((person) => person.name);
const staffWith = (changes) => STAFF.map((person, index) => ({ ...person, ...(changes[index] || {}) }));
const marks = (world, tab, day) => NAMES.map((name) => world.mark(tab, name, day));
const fill = (world, tab, day, names = NAMES) => names.forEach((name) => world.setMark(tab, name, day, 'L'));
const tapLog = (id, name, action = 'in') => ['2026-12-03 11:00:00', '2026-12-03', id, name, action, 'at shop', 20];

test('blank cells get P, or W on the weekly off, and the log calls them default', () => {
  const world = createWorld({ now: TUESDAY_NIGHT });
  world.night();
  assert.deepEqual(marks(world, 'Dec', 1), ['W', 'P', 'P']);
  assert.deepEqual(world.logRows().map((row) => [row.id, row.action, row.date, row.old, row.code, row.by]), [
    ['DEMO-01', 'default', '2026-12-01', '', 'W', ''], ['DEMO-02', 'default', '2026-12-01', '', 'P', ''], ['DEMO-03', 'default', '2026-12-01', '', 'P', '']]);
});

test('a shop holiday gives everyone H, weekly off or not', () => {
  const world = createWorld({ now: TUESDAY_NIGHT, month: { holidays: { 1: 'H' } } });
  world.night();
  assert.deepEqual(marks(world, 'Dec', 1), ['H', 'H', 'H']);
  assert.deepEqual(world.mails, []);
});

test('a mark, a formula and odd text are never touched; the last two are reported', () => {
  const world = createWorld({ now: THURSDAY_NIGHT });
  world.setMark('Dec', 'Tara Moon', 3, 'HD');
  world.setFormula('Dec', 'Leo Pearl', 3, '=""');
  world.setMark('Dec', 'Mina Cup', 3, ' ');
  world.night();
  assert.deepEqual(marks(world, 'Dec', 3), ['HD', '', ' ']);
  assert.equal(world.attendanceWrites().length, 0);
  assert.match(world.mails[0].body, /The cell for Leo Pearl on 2026-12-03 holds something other than a code\./);
  assert.match(world.mails[0].body, /The cell for Mina Cup on 2026-12-03/);
  assert.doesNotMatch(world.mails[0].body, /Tara/);
});

test('every code is left alone, so a second run writes nothing', () => {
  const world = createWorld({ now: TUESDAY_NIGHT });
  world.night();
  const before = world.snapshot();
  world.night();
  assert.deepEqual([world.snapshot(), world.attendanceWrites().length, world.logRows().length], [before, 3, 3]);
});

test('a mark a partner makes while the check runs is kept', () => {
  const world = createWorld({ now: THURSDAY_NIGHT });
  world.hooks.formula = () => { world.hooks = {}; world.setMark('Dec', 'Tara Moon', 3, 'A'); };
  world.night();
  assert.deepEqual(marks(world, 'Dec', 3), ['A', 'P', 'P']);
});

test('nothing to look at means no email', () => {
  const marked = createWorld({ now: THURSDAY_NIGHT });
  fill(marked, 'Dec', 3);
  marked.night();
  const tapped = createWorld({ now: THURSDAY_NIGHT, log: STAFF.flatMap((one) => [tapLog(one.id, one.name), tapLog(one.id, one.name, 'out')]) });
  tapped.night();
  assert.deepEqual([marked.mails.length, tapped.mails.length], [0, 0]);
  assert.deepEqual(marks(tapped, 'Dec', 3), ['P', 'P', 'P']);
});

test('one email names who was marked present without a tap, and not those off', () => {
  const world = createWorld({ now: TUESDAY_NIGHT });
  world.night();
  assert.deepEqual(world.mails.map((mail) => [mail.to, mail.subject]), [[MAIL_TO, 'Attendance, Tuesday 1 December: 2 to look at']]);
  assert.match(world.mails[0].body, /^Marked present without a check-in:\n- Leo Pearl\n- Mina Cup\n/);
  assert.doesNotMatch(world.mails[0].body, /Tara/);
});

test('someone who tapped in is present without comment, and is named if they never tapped out', () => {
  const world = createWorld({ now: THURSDAY_NIGHT, log: [tapLog('DEMO-01', 'Tara Moon'), tapLog('DEMO-02', 'Leo Pearl'), tapLog('DEMO-02', 'Leo Pearl', 'out')] });
  world.night();
  assert.match(world.mails[0].body, /without a check-in:\n- Mina Cup\n/);
  assert.match(world.mails[0].body, /Checked in but not out:\n- Tara Moon, in at 11:00 am\n/);
  assert.doesNotMatch(world.mails[0].body, /Leo/);
});

test('only a departure is not a check-in', () => {
  const world = createWorld({ now: THURSDAY_NIGHT, log: [tapLog('DEMO-01', 'Tara Moon', 'out')] });
  world.night();
  assert.match(world.mails[0].body, /without a check-in:\n- Tara Moon\n/);
});

test('requests still waiting are listed until they are decided or their month closes', () => {
  const row = (request, extra) => ({ request, madeAt: '2026-11-20 10:00:00', id: 'DEMO-01', name: 'Tara Moon', kind: 'leave',
    from: '2026-12-10', to: '2026-12-12', status: 'waiting', ...extra });
  const requests = [row('AAAA2222'), row('BBBB2222', { kind: 'half', to: '2026-12-10' }), row('CCCC2222', { kind: 'worked_off', from: '2026-11-24', to: '2026-11-24' }),
    row('DDDD2222', { status: 'approved' }), row('EEEE2222', { status: 'declined' }), row('FFFF2222', { from: 'soon' })];
  const world = createWorld({ now: THURSDAY_NIGHT, requests });
  fill(world, 'Dec', 3);
  world.night();
  assert.match(world.mails[0].body, /^Requests waiting for a partner:\n- Tara Moon, leave, 2026-12-10 to 2026-12-12\n- Tara Moon, half day, 2026-12-10\n- Tara Moon, worked on the weekly off, 2026-11-24\n/);
  const later = createWorld({ now: '2026-12-04T17:00:00Z', requests });
  fill(later, 'Dec', 4);
  later.night();
  assert.doesNotMatch(later.mails[0].body, /weekly off/);
});

test('a worked weekly off still waiting gets the default W and can become WW later', () => {
  const world = createWorld({ now: '2026-12-01T06:22:08Z' });
  world.tap('DEMO-01', 'in');
  world.later(TUESDAY_NIGHT);
  world.night();
  assert.equal(world.mark('Dec', 'Tara Moon', 1), 'W');
  assert.match(world.mails[0].body, /worked on the weekly off, 2026-12-01/);
});

test('inactive people and people who have not joined are left alone', () => {
  const world = createWorld({ now: THURSDAY_NIGHT, staff: staffWith([{ status: 'Left' }, { joined: '2026-12-04' }]) });
  world.night();
  assert.deepEqual(marks(world, 'Dec', 3), ['', '', 'P']);
});

test('the day turns at midnight in Kolkata, on the right tab at month end and on 31 December', () => {
  for (const [iso, tab, day] of [['2026-11-30T18:29:00Z', 'Nov', 30], ['2026-11-30T18:30:00Z', 'Dec', 1], ['2026-12-31T17:00:00Z', 'Dec', 31]]) {
    const world = createWorld({ now: iso });
    world.night();
    assert.equal(world.attendanceWrites().every((op) => op.sheet === tab), true);
    assert.equal(world.mark(tab, 'Mina Cup', day), 'P', iso);
  }
});

test('the wrong year, month number or a missing tab is reported once and nothing is written', () => {
  for (const [spoil, words] of [[(world) => { world.tab('Dec').grid[1][1] = 2025; }, /Year on the Dec tab/g],
    [(world) => { world.tab('Dec').grid[2][1] = 11; }, /Month number on the Dec tab/g],
    [(world) => { world.tab('Dec').name = 'December'; }, /no Dec tab/g]]) {
    const world = createWorld({ now: TUESDAY_NIGHT });
    spoil(world);
    world.night();
    assert.equal(world.attendanceWrites().length, 0);
    assert.equal(world.mails[0].body.match(words).length, 1);
  }
});

test('1 January on last year\'s spreadsheet writes nothing and says so', () => {
  const world = createWorld({ now: '2027-01-01T17:00:00Z' });
  world.night();
  assert.equal(world.attendanceWrites().length, 0);
  assert.match(world.mails[0].body, /Year on the Jan tab does not match 2027/);
});

test('a missing name, a bad weekly off, an odd id and a bad joining date are reported and the rest still filled', () => {
  const world = createWorld({ now: THURSDAY_NIGHT, month: { names: ['Tara Moon', 'Mina Cup'] },
    staff: [...staffWith([{}, {}, { off: 'Someday' }]), { name: 'Pip Straw', id: '=1', joined: '2026-01-01', off: 'Tue', status: 'Active' },
      { name: 'Ola Lid', id: 'DEMO-05', joined: 'soon', off: 'Tue', status: 'Active' }] });
  world.night();
  assert.equal(world.mark('Dec', 'Tara Moon', 3), 'P');
  for (const words of [/Leo Pearl is not on the Dec tab/, /weekly off for Mina Cup/, /Employee ID for Pip Straw/, /joining date for Ola Lid/]) {
    assert.match(world.mails[0].body, words);
  }
});

test('when the sheet refuses one mark the others are still filled', () => {
  const world = createWorld({ now: THURSDAY_NIGHT });
  const { row } = world.cell('Dec', 'Leo Pearl', 3);
  world.tab('Dec').allowed = (at) => (at === row ? ['L'] : null);
  world.night();
  assert.deepEqual(marks(world, 'Dec', 3), ['P', '', 'P']);
  assert.match(world.mails[0].body, /did not accept the mark for Leo Pearl/);
});

test('DRY_RUN writes no mark, logs what it would do once, and says so in the email', () => {
  const world = createWorld({ now: TUESDAY_NIGHT, props: { DRY_RUN: 'true' } });
  const before = world.snapshot();
  world.night();
  world.night();
  assert.equal(world.snapshot(), before);
  assert.deepEqual(world.logRows().map((row) => [row.action, row.code, row.note]),
    [['default', '', 'Trial: would write W.'], ['default', '', 'Trial: would write P.'], ['default', '', 'Trial: would write P.']]);
  assert.match(world.mails[0].subject, /^Trial: /);
  assert.match(world.mails[0].body, /- Leo Pearl/);
});

test('without the log nothing is filled, because nobody could tell afterwards', () => {
  const world = createWorld({ now: TUESDAY_NIGHT, props: { LOG_SHEET_ID: '' } });
  world.night();
  assert.equal(world.attendanceWrites().length, 0);
  assert.match(world.mails[0].body, /check-in log could not be opened/);
});

test('a broken Setup tab or attendance sheet is reported, beside what is waiting', () => {
  const world = createWorld({ now: THURSDAY_NIGHT, requests: [{ request: 'AAAA2222', madeAt: '2026-11-20 10:00:00', id: 'DEMO-01', name: 'Tara Moon',
    kind: 'half', from: '2026-12-10', to: '2026-12-10', status: 'waiting' }] });
  world.tab('Setup').grid[5][2] = 'Code';
  world.night();
  assert.match(world.mails[0].body, /half day, 2026-12-10/);
  assert.match(world.mails[0].body, /staff table on the Setup tab/);
  const gone = createWorld({ now: THURSDAY_NIGHT, props: { ATTENDANCE_SHEET_ID: 'gone' } });
  gone.night();
  assert.match(gone.mails[0].body, /attendance sheet could not be opened/);
});

test('with nobody to write to, or no lock, it fails loudly so Google tells the owner', () => {
  const nobody = createWorld({ now: TUESDAY_NIGHT, props: { NOTIFY_EMAILS: 'not an address' } });
  assert.throws(() => nobody.night(), /NOTIFY_EMAILS/);
  assert.deepEqual(marks(nobody, 'Dec', 1), ['W', 'P', 'P']);
  const busy = createWorld({ now: TUESDAY_NIGHT });
  busy.lockBusy = true;
  assert.throws(() => busy.night(), /running/);
  assert.equal(busy.attendanceWrites().length, 0);
});

test('only its own trigger, or the script's owner in the editor, may run it', () => {
  const world = createWorld({ now: TUESDAY_NIGHT });
  for (const event of [undefined, {}, { triggerUid: 'x' }, { triggerUid: '' }]) {
    assert.throws(() => world.app.nightly(event), /Only the script's owner/);
  }
  delete world.props.NIGHT_TRIGGER_ID;
  assert.throws(() => world.app.nightly({}), /Only the script's owner/);
  assert.equal(world.ops.length, 0);
  world.props.NIGHT_TRIGGER_ID = NIGHT_UID;
  world.app.nightly({ triggerUid: NIGHT_UID });
  assert.equal(world.mails.length, 1);
  world.asOwner();
  world.setMark('Dec', 'Leo Pearl', 1, '');
  world.app.nightly();
  assert.equal(world.mark('Dec', 'Leo Pearl', 1), 'P');
});

test('all reads and writes happen inside the lock and the salary is never among them', () => {
  const world = createWorld({ now: TUESDAY_NIGHT });
  world.night();
  assert.equal(world.ops.every((op) => op.locked), true);
  const setup = world.tab('Setup').grid;
  const header = setup.findIndex((row) => row.includes('Monthly Salary (Rs)'));
  const salary = setup[header].indexOf('Monthly Salary (Rs)') + 1;
  const touched = world.ops.filter((op) => op.book === BOOK_ID && op.sheet === 'Setup' && op.row + op.rows - 1 > header + 1);
  assert.ok(touched.length > 0);
  assert.equal(touched.some((op) => op.column <= salary && op.column + op.columns > salary), false);
  assert.ok(touched.every((op) => op.rows <= STAFF_ROWS));
});

test('a check-in from away, or without a location, does not hide an absence', () => {
  const world = createWorld();
  world.tap('DEMO-01', 'in', { distance: 5200 });
  world.tap('DEMO-01', 'out', { distance: 5200 });
  world.tap('DEMO-02', 'in', { distance: null });
  world.tap('DEMO-02', 'out', { distance: null });
  world.tap('DEMO-03', 'in', { distance: 30 });
  world.tap('DEMO-03', 'out', { distance: 30 });
  world.later('2026-12-03T17:00:00Z');
  world.night();
  const [mail] = world.mails;
  assert.match(mail.body, /Marked present, but checked in away from the shop:\n- Tara Moon, in at [^\n]+, 5200 m away\n- Leo Pearl, in at [^\n]+, no location\n/);
  assert.doesNotMatch(mail.body, /Mina Cup/);
});

test('a day a partner has already marked is not reported as away', () => {
  const world = createWorld();
  world.tap('DEMO-01', 'in', { distance: 5200 });
  world.tap('DEMO-01', 'out', { distance: 5200 });
  world.partner('mark', { employee: 'DEMO-01', date: '2026-12-03', code: 'A' });
  world.later('2026-12-03T17:00:00Z');
  world.night();
  assert.doesNotMatch(world.mails.map((mail) => mail.body).join(), /away from the shop/);
});

test('the evening check signs out anyone who has left, and nobody else', () => {
  const world = createWorld({ staff: STAFF.map((person, index) => ({ ...person, status: index === 0 ? 'Left' : person.status })), props: { PARTNERS: 'P2=Second Partner' } });
  world.later('2026-12-03T17:00:00Z');
  world.night();
  const kept = Object.keys(world.props).filter((key) => /^(USER|PIN|PHONES|TRY|SIGN)_/.test(key));
  assert.deepEqual(kept.filter((key) => /DEMO-01|partner:P1$/.test(key)), []);
  for (const id of ['DEMO-02', 'DEMO-03']) assert.equal(world.me(id).ok, true, id);
  assert.equal(world.login('P2').ok, true);
  assert.deepEqual(world.logRows().filter((row) => row.action === 'phones removed').map((row) => row.id).sort(), ['DEMO-01', 'P1']);
});

test('a staff table that is empty or cannot be read signs nobody out', () => {
  for (const spoil of [(world) => { world.tab('Setup').name = 'Other'; }, (world) => { world.tab('Setup').grid = world.tab('Setup').grid.slice(0, 6); }]) {
    const world = createWorld();
    spoil(world);
    const before = Object.keys(world.props).sort();
    world.later('2026-12-03T17:00:00Z');
    world.night();
    assert.deepEqual(Object.keys(world.props).sort(), before);
  }
});

test('a new person on a reused row gets no old phone or user', () => {
  const left = createWorld({ staff: STAFF.map((person, index) => ({ ...person, status: index === 0 ? 'Left' : person.status })) });
  left.later('2026-12-03T17:00:00Z');
  left.night();
  assert.equal(left.me('DEMO-01').code, 'not_paired');
  assert.equal(left.props['USER_staff:DEMO-01'], undefined);
});
