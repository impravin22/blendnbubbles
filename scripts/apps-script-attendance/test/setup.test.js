'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createWorld, BOOK_ID, OWNER, PINS, TOKENS, NIGHT_UID, sha } = require('./fakes.js');
const { STAFF } = require('./fixtures.js');

const owned = (options) => { const world = createWorld(options); world.asOwner(); return world; };
const staffWith = (changes) => STAFF.map((person, index) => ({ ...person, ...(changes[index] || {}) }));
const bodyOf = (world) => world.mails.map((mail) => mail.body).join('\n');
const codeIn = (world) => /([2-9A-Z]{4}-[2-9A-Z]{4})/.exec(bodyOf(world))[1];

test('every set-up function refuses anyone but the shop account, and changes nothing', () => {
  for (const user of ['', 'stranger@example.com', 'one@example.com']) {
    const world = createWorld();
    world.activeUser = user;
    for (const name of ['createLog', 'issuePins', 'issuePartnerPins', 'resetPartnerPin', 'issuePartnerPairing', 'revokePartnerPhones',
      'installTrigger', 'checkSetup']) {
      assert.throws(() => world.app[name]('P1'), /Only the shop account/, name);
    }
    assert.equal(world.ops.length + world.propWrites.length + world.mails.length + world.triggers.length, 0);
  }
});

test('createLog makes both tabs with headers and text columns, and everything works on them', () => {
  const world = owned({ props: { LOG_SHEET_ID: '' } });
  world.app.createLog();
  const book = world.books[world.props.LOG_SHEET_ID];
  const [log, requests] = ['Log', 'Requests'].map((name) => book.getSheetByName(name));
  assert.equal(book.getSpreadsheetTimeZone(), 'Asia/Kolkata');
  assert.deepEqual(log.grid[0], ['Timestamp', 'Date', 'ID', 'Name', 'Action', 'Where', 'Distance (m)', 'Old', 'New', 'By', 'Note']);
  assert.deepEqual(requests.grid[0], ['Request', 'Made at', 'Employee ID', 'Name', 'Kind', 'From', 'To', 'Status', 'Decided at', 'Decided by', 'Written', 'Note']);
  world.tap('DEMO-01', 'in');
  const { request } = world.ask('DEMO-01', { kind: 'half', from: '2026-12-10' });
  assert.equal(world.partner('approve', { scope: 'request', request }).ok, true);
  assert.equal(world.mark('Dec', 'Tara Moon', 10), 'HD');
  assert.deepEqual([typeof log.value(2, 2), typeof requests.value(2, 6)], ['string', 'string']);
});

test('createLog never replaces a log that is already set', () => {
  const world = owned();
  assert.throws(() => world.app.createLog(), /LOG_SHEET_ID is already set/);
  assert.equal(world.ops.length, 0);
});

test('issuePins emails only the shop account and stores only hashes', () => {
  const world = owned({ staff: staffWith([{}, { joined: '2027-01-01' }, { status: 'Left' }]) });
  ['DEMO-01', 'DEMO-02', 'DEMO-03'].forEach((id) => { delete world.props['PIN_staff:' + id]; });
  world.app.issuePins();
  assert.deepEqual(world.mails.map((mail) => mail.to), [OWNER]);
  const pins = [...bodyOf(world).matchAll(/(DEMO-0\d)\): (\d{4})\n/g)].map((match) => [match[1], match[2]]);
  assert.deepEqual(pins.map(([id]) => id), ['DEMO-01', 'DEMO-02']);
  assert.equal(world.tap('DEMO-01', 'in', { pin: pins[0][1] }).ok, true);
  assert.equal(world.props['PIN_staff:DEMO-03'], undefined);
});

test('issuePartnerPins gives each partner without one six digits', () => {
  const world = owned();
  delete world.props['PIN_partner:P2'];
  world.app.issuePartnerPins();
  const [, pin] = /P2\): (\d{6})\n/.exec(bodyOf(world));
  assert.doesNotMatch(bodyOf(world), /P1/);
  assert.equal(world.login('P2', pin).ok, true);
  assert.equal(world.login('P1').ok, true);
});

test('when everyone has a PIN nothing is sent and nothing changes', () => {
  const world = owned();
  const before = JSON.stringify(world.props);
  world.app.issuePins();
  world.app.issuePartnerPins();
  assert.deepEqual([world.mails.length, JSON.stringify(world.props)], [0, before]);
});

test('if the email fails no PIN is stored, so the next run starts clean', () => {
  const world = owned();
  delete world.props['PIN_staff:DEMO-01'];
  delete world.props['PIN_partner:P1'];
  world.failures.mail = true;
  const before = JSON.stringify(world.props);
  assert.throws(() => world.app.issuePins());
  assert.throws(() => world.app.issuePartnerPins());
  assert.throws(() => world.app.resetPartnerPin('P2'));
  assert.equal(JSON.stringify(world.props), before);
});

test('resetPartnerPin kills the old PIN, unlocks and leaves the phones alone', () => {
  const world = owned();
  for (let tries = 0; tries < 5; tries += 1) world.login('P1', '000000');
  world.mails.length = 0;
  world.app.resetPartnerPin('P1');
  const [, pin] = /P1\): (\d{6})\n/.exec(bodyOf(world));
  if (pin !== PINS.P1) assert.equal(world.login().code, 'wrong_pin');
  assert.equal(world.login('P1', pin).ok, true);
});

test('issuePartnerPairing emails a one-time code to the shop account and stores only its hash', () => {
  const world = owned();
  world.app.issuePartnerPairing('P2');
  assert.deepEqual(world.mails.map((mail) => mail.to), [OWNER]);
  assert.match(bodyOf(world), /12:07 pm/);
  assert.equal(JSON.stringify(world.props).includes(codeIn(world).replace('-', '')), false);
  assert.equal(world.pair(codeIn(world), PINS.P2).role, 'partner');
  assert.equal(world.pair(codeIn(world), PINS.P2).code, 'bad_code');
});

test('a partner needs a PIN before a pairing code', () => {
  const world = owned();
  delete world.props['PIN_partner:P1'];
  assert.throws(() => world.app.issuePartnerPairing('P1'), /PIN/);
});

test('revokePartnerPhones ends every phone, code and session of that partner, listed or not', () => {
  const world = owned();
  const { session } = world.login();
  world.allowPairing('P1');
  world.props.PARTNERS = 'P2=Second Partner';
  world.app.revokePartnerPhones('P1');
  assert.equal(world.partner('day', { date: '2026-12-03' }, { session }).code, 'not_paired');
  assert.equal(world.pair(undefined, PINS.P1).code, 'bad_code');
  assert.equal(world.login('P2').ok, true);
  assert.equal(world.logRows()[0].action, 'phones removed');
});

test('the Run button takes the id from FOR_PARTNER, once', () => {
  const world = owned({ props: { FOR_PARTNER: ' P2 ' } });
  world.app.resetPartnerPin();
  assert.match(bodyOf(world), /Second Partner \(P2\): \d{6}/);
  assert.equal(world.props.FOR_PARTNER, undefined);
  for (const name of ['resetPartnerPin', 'issuePartnerPairing', 'revokePartnerPhones']) {
    assert.throws(() => world.app[name](), /FOR_PARTNER/, name);
  }
});

test('an unlisted or odd partner id is refused, and a staff id is not a partner', () => {
  const world = owned();
  for (const id of ['P9', 'DEMO-01', '', '=1', {}]) {
    assert.throws(() => world.app.resetPartnerPin(id));
    assert.throws(() => world.app.issuePartnerPairing(id));
  }
  assert.equal(world.mails.length, 0);
});

test('installTrigger sets one evening trigger, however often it is run', () => {
  const world = owned();
  world.app.installTrigger();
  world.app.installTrigger();
  assert.deepEqual(world.triggers.map((trigger) => [trigger.handler, trigger.settings]),
    [['nightly', { hour: 22, minute: 30, days: 1, zone: 'Asia/Kolkata' }]]);
  assert.equal(world.props.NIGHT_TRIGGER_ID, world.triggers[0].uid);
});

test('checkSetup reads everything and changes nothing', () => {
  const world = owned();
  const before = [world.snapshot(), JSON.stringify(world.props), JSON.stringify(world.logRows())];
  const report = world.app.checkSetup();
  assert.deepEqual([world.snapshot(), JSON.stringify(world.props), JSON.stringify(world.logRows())], before);
  assert.equal(world.ops.filter((op) => op.type === 'write').length, 0);
  assert.deepEqual([world.propWrites.length, world.mails.length, world.triggers.length, world.flushes], [0, 0, 0, 0]);
  for (const line of ['Attendance sheet: opened', 'Month tab: Dec, year and month match', "Today's column: E (day 3)", 'Staff matched: 3 of 3',
    'Shop holiday row: found', 'Max staff on leave a day: 1', 'Future days already filled in: 0', 'Leave notice (days): 7', 'Leave cap: 24',
    'Monthly Summary: Nov closing balance for 3 of 3', 'Log: opened, both tabs match', 'Partners: P1, P2', 'DRY_RUN: off']) {
    assert.ok(report.split('\n').includes(line), line + '\n' + report);
  }
});

test('checkSetup says when the leave cap is not 24, or cannot be found', () => {
  const cap = (value) => owned({ settings: [['Leave balance cap (days)', value]] }).app.checkSetup();
  assert.match(cap(12), /Leave cap: 12, should be 24 \(one day a month, kept for two years\)/);
  assert.match(cap('none'), /Leave cap: not found on the Setup tab, should be 24/);
  assert.match(cap(24), /Leave cap: 24\n/);
});

test('checkSetup counts future days that are not leave, on this tab and the later ones', () => {
  const world = owned({ now: '2026-11-03T06:00:00Z' });
  world.setMark('Nov', 'Tara Moon', 3, 'P');
  world.setMark('Nov', 'Tara Moon', 4, 'P');
  world.setMark('Nov', 'Leo Pearl', 30, 'A');
  world.setMark('Nov', 'Leo Pearl', 29, 'L');
  world.setMark('Dec', 'Mina Cup', 9, 'P');
  world.setMark('Dec', 'Mina Cup', 10, 'HD');
  world.setMark('Oct', 'Mina Cup', 9, 'P');
  world.setFormula('Nov', 'Leo Pearl', 3, '="P"');
  const report = world.app.checkSetup();
  assert.match(report, /Future days already filled in: 3 \(Nov 2, Dec 1\)\. Clear these first\./);
  assert.match(report, /Today's cells that hold a formula: 1/);
});

test('checkSetup names problems by id, and never a name, PIN, token or salary', () => {
  const world = owned({ month: { names: ['Tara Moon', 'Mina Cup'], offs: { 'Tara Moon': 'Sun' } },
    staff: staffWith([{}, {}, { joined: 'soon' }]), props: { NOTIFY_EMAILS: '', DRY_RUN: 'true', NIGHT_TRIGGER_ID: '' } });
  delete world.props['PIN_staff:DEMO-02'];
  delete world.props['PIN_partner:P2'];
  const report = world.app.checkSetup();
  for (const words of [/Not matched: DEMO-02/, /No usable joining date: DEMO-03/, /Weekly off differs from the month tab: DEMO-01/,
    /No PIN yet: DEMO-02/, /No partner PIN yet: P2/, /DRY_RUN: on/, /NOTIFY_EMAILS: none/, /Evening trigger: not installed/]) {
    assert.match(report, words);
  }
  const everything = report + world.logs.join('\n');
  for (const secret of ['Tara', 'Leo', 'Mina', 'First Partner', '987654', TOKENS['DEMO-01'], PINS.P1, sha(TOKENS.P1)]) {
    assert.equal(everything.includes(secret), false, secret);
  }
});

test('checkSetup explains what it cannot use', () => {
  assert.match(owned({ props: { ATTENDANCE_SHEET_ID: '' } }).app.checkSetup(), /Attendance sheet: The attendance sheet could not be opened\./);
  assert.match(owned({ props: { LOG_SHEET_ID: '' } }).app.checkSetup(), /Log: The check-in log could not be opened\./);
  assert.match(owned({ props: { PARTNERS: '' } }).app.checkSetup(), /Partners: none/);
  const wrong = owned();
  wrong.tab('Dec').grid[1][1] = 2025;
  assert.match(wrong.app.checkSetup(), /Month tab: The Year on the Dec tab does not match 2026\./);
  const summary = owned();
  summary.tab('Monthly Summary').grid[1][5] = 'Balance';
  assert.match(summary.app.checkSetup(), /Monthly Summary: The closing balances could not be found/);
  const gone = owned();
  gone.books[BOOK_ID].sheets = gone.books[BOOK_ID].sheets.filter((sheet) => sheet.name !== 'Setup');
  assert.match(gone.app.checkSetup(), /Staff: The attendance sheet has no Setup tab\./);
});

test('an installed trigger is seen as installed', () => {
  const world = owned();
  world.app.installTrigger();
  assert.match(world.app.checkSetup(), /Evening trigger: installed/);
  world.props.NIGHT_TRIGGER_ID = NIGHT_UID;
  assert.match(world.app.checkSetup(), /Evening trigger: not installed/);
});

test('removing a partner\'s phones waits for whatever is running', () => {
  const world = createWorld();
  world.asOwner();
  world.lockBusy = true;
  assert.throws(() => world.app.revokePartnerPhones('P1'), /Something else was running/);
  assert.ok(world.props['PHONES_partner:P1']);
});
