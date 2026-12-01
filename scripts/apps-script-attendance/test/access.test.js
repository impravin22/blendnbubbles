'use strict';

/** Signing in, PINs, locks, sessions and who may do what. */

const test = require('node:test');
const assert = require('node:assert/strict');
const { createWorld, OWNER, TOKENS, PINS, sha } = require('./fakes.js');
const { STAFF } = require('./fixtures.js');

const MINUTE = 60000;
const STRANGER = 'f0'.repeat(32);
const staffWith = (changes) => STAFF.map((person, index) => ({ ...person, ...(changes[index] || {}) }));
const advance = (world, minutes) => { world.now = new Date(world.now.getTime() + minutes * MINUTE); };
const STAFF_ACTIONS = [{ action: 'tap', kind: 'in', distance: null }, { action: 'request', kind: 'half', from: '2026-12-10' },
  { action: 'cancel', request: 'ABCD2345' }];
const PARTNER_ACTIONS = [{ action: 'day', date: '2026-12-03' }, { action: 'approve', scope: 'request', request: 'ABCD2345' },
  { action: 'approve', scope: 'person', date: '2026-12-03', employee: 'DEMO-01' }, { action: 'approve', scope: 'at_shop', date: '2026-12-03' },
  { action: 'decline', request: 'ABCD2345' }, { action: 'mark', date: '2026-12-03', employee: 'DEMO-01', code: 'A' },
  { action: 'revokePhones', employee: 'DEMO-01' }, { action: 'resetPin', employee: 'DEMO-01' }];

test('doGet is a liveness line and nothing else, whatever is asked', () => {
  const world = createWorld();
  for (const event of [undefined, {}, { parameter: { action: 'day', token: TOKENS.P1 } }]) {
    const output = world.app.doGet(event);
    assert.deepEqual([output.text, output.mime], ['Staff check-in is running.', 'text/plain']);
  }
  assert.equal(world.ops.length, 0);
});

test('a phone that is not signed in learns nothing from any action and reads no sheet', () => {
  const world = createWorld();
  for (const body of [{ action: 'me' }, ...STAFF_ACTIONS.map((one) => ({ ...one, pin: '4821' })), { action: 'session', pin: '482193' },
    ...PARTNER_ACTIONS.map((one) => ({ ...one, session: STRANGER }))]) {
    assert.deepEqual(world.post({ ...body, token: STRANGER }), { ok: false, code: 'not_paired' }, body.action);
    assert.deepEqual(world.post({ ...body, token: sha(TOKENS.P1) }), { ok: false, code: 'not_paired' }, body.action);
  }
  assert.equal(world.ops.length, 0);
});

test('a staff token can never reach a partner action, even with a partner\'s live session', () => {
  const world = createWorld();
  const { session } = world.login('P1');
  for (const body of PARTNER_ACTIONS) {
    assert.deepEqual(world.post({ ...body, token: TOKENS['DEMO-01'], session }), { ok: false, code: 'not_allowed' }, body.action);
  }
  assert.deepEqual(world.post({ action: 'session', token: TOKENS['DEMO-01'], pin: PINS.P1 }), { ok: false, code: 'not_allowed' });
  assert.equal(world.attendanceWrites().length + world.logRows().length, 0);
});

test('a staff PIN as long as a partner\'s still opens no session', () => {
  const world = createWorld();
  world.props['PIN_staff:DEMO-01'] = world.props['PIN_partner:P1'];
  assert.equal(world.post({ action: 'session', token: TOKENS['DEMO-01'], pin: PINS.P1 }).code, 'not_allowed');
});

test('a partner token cannot tap, ask for leave or cancel as if it were staff', () => {
  const world = createWorld();
  for (const body of STAFF_ACTIONS) {
    assert.deepEqual(world.post({ ...body, token: TOKENS.P1, pin: '4821' }), { ok: false, code: 'not_allowed' }, body.action);
  }
});

test('an employee id equal to a partner id gives neither the other\'s powers', () => {
  const world = createWorld({ staff: staffWith([{ id: 'P1' }]) });
  world.props['PIN_staff:P1'] = world.props['PIN_staff:DEMO-01'];
  world.props['PHONES_staff:P1'] = JSON.stringify([sha(TOKENS['DEMO-01'])]);
  delete world.props['PHONES_staff:DEMO-01'];
  assert.equal(world.me('DEMO-01').name, 'Tara Moon');
  assert.equal(world.post({ action: 'day', token: TOKENS['DEMO-01'], session: world.login('P1').session, date: '2026-12-03' }).code, 'not_allowed');
  assert.equal(world.me('P1').role, 'partner');
});

test('every partner action needs a session, and a token alone or a made-up session is refused', () => {
  const world = createWorld();
  for (const body of PARTNER_ACTIONS) {
    assert.deepEqual(world.post({ ...body, token: TOKENS.P1, session: STRANGER }), { ok: false, code: 'session_expired' }, body.action);
    assert.equal(world.post({ ...body, token: TOKENS.P1 }).code, 'bad_request');
  }
});

test('a session lasts ten minutes from sign-in, however much it is used', () => {
  const world = createWorld();
  const { session, ok, untilText } = world.login();
  assert.deepEqual([ok, untilText], [true, '12:02 pm']);
  const look = () => world.partner('day', { date: '2026-12-03' }, { session });
  advance(world, 9);
  assert.equal(look().ok, true);
  advance(world, 0.99);
  assert.equal(look().ok, true);
  advance(world, 0.01);
  assert.deepEqual(look(), { ok: false, code: 'session_expired' });
});

test('a session is over at its time even if the cache keeps it longer', () => {
  const world = createWorld();
  const { session } = world.login();
  Object.values(world.cache).forEach((entry) => { entry.until += 60 * MINUTE; });
  advance(world, 10);
  assert.equal(world.partner('day', { date: '2026-12-03' }, { session }).code, 'session_expired');
});

test('a session belongs to one partner on one phone, and losing the cache ends it', () => {
  const world = createWorld();
  const { session } = world.login('P1');
  assert.equal(world.partner('day', { date: '2026-12-03' }, { id: 'P2', session }).code, 'session_expired');
  const { token } = world.signIn('P1');
  assert.equal(world.post({ action: 'day', token, session, date: '2026-12-03' }).code, 'session_expired');
  assert.equal(world.partner('day', { date: '2026-12-03' }, { session }).ok, true);
  world.cache = {};
  assert.equal(world.partner('day', { date: '2026-12-03' }, { session }).code, 'session_expired');
});

test('signing in again ends the earlier session of that phone', () => {
  const world = createWorld();
  const first = world.login().session;
  world.login();
  assert.equal(world.partner('day', { date: '2026-12-03' }, { session: first }).code, 'session_expired');
});

test('a session and a token are stored only as hashes', () => {
  const world = createWorld();
  const { session } = world.login();
  const stored = JSON.stringify([world.cache, world.props]);
  assert.equal(stored.includes(session) || stored.includes(TOKENS.P1), false);
  assert.equal(stored.includes(sha(session)), true);
});

test('someone taken off the PARTNERS list loses everything at once', () => {
  const world = createWorld();
  const { session } = world.login();
  world.props.PARTNERS = 'P2=Second Partner';
  assert.deepEqual(world.partner('day', { date: '2026-12-03' }, { session }), { ok: false, code: 'not_active' });
  assert.equal(world.login().code, 'not_active');
  assert.equal(world.me('P1').code, 'not_active');
});

test('people who are not active, not joined or not on the Setup tab cannot act', () => {
  const world = createWorld({ staff: staffWith([{ status: 'Left' }, { joined: '2026-12-04' }, { joined: '' }]) });
  for (const id of ['DEMO-01', 'DEMO-02', 'DEMO-03']) {
    assert.deepEqual([world.me(id).code, world.tap(id, 'in').code, world.ask(id, { kind: 'half', from: '2026-12-10' }).code],
      ['not_active', 'not_active', 'not_active']);
  }
  world.later('2026-12-03T18:30:00Z');
  assert.equal(world.tap('DEMO-02', 'in').ok, true);
  assert.equal(createWorld({ staff: STAFF.slice(1) }).tap('DEMO-01', 'in').code, 'not_active');
});

test('signing in takes a user and a PIN, however the user is typed, and stores only a hash', () => {
  const world = createWorld();
  const reply = world.signIn('DEMO-01', PINS['DEMO-01'], ' bnb tara ');
  assert.deepEqual(Object.keys(reply).sort(), ['name', 'ok', 'role', 'token']);
  assert.deepEqual([reply.name, reply.role], ['Tara Moon', 'staff']);
  const stored = JSON.stringify(world.props);
  assert.deepEqual([stored.includes(reply.token), stored.includes(sha(reply.token))], [false, true]);
  assert.equal(world.tap('DEMO-01', 'in', { token: reply.token }).ok, true);
  assert.equal(world.logRows()[0].action, 'phone added');
});

test('a partner signs in with the six digit PIN, and staff PINs are no use to them', () => {
  const world = createWorld();
  assert.equal(world.signIn('P2', PINS['DEMO-01']).code, 'wrong_sign_in');
  const reply = world.signIn('P2');
  assert.deepEqual([reply.role, reply.name], ['partner', 'Second Partner']);
  assert.equal(world.post({ action: 'session', token: reply.token, pin: PINS.P2 }).ok, true);
});

test('an unknown user and a wrong PIN look the same, and neither reads a sheet', () => {
  const world = createWorld();
  assert.deepEqual(world.signIn('DEMO-01', '0000'), { ok: false, code: 'wrong_sign_in' });
  assert.deepEqual(world.signIn('DEMO-01', '4821', 'BNB-NOBODY'), { ok: false, code: 'wrong_sign_in' });
  assert.deepEqual(world.signIn('DEMO-01', '482193'), { ok: false, code: 'wrong_sign_in' });
  delete world.props['PIN_staff:DEMO-01'];
  assert.deepEqual(world.signIn('DEMO-01'), { ok: false, code: 'wrong_sign_in' });
  assert.equal(world.ops.length, 0);
});

test('a stranger guessing PINs shuts new phones for a day, never the phone the person has', () => {
  for (const [id, wrong] of [['DEMO-01', '0000'], ['P1', '000000']]) {
    const world = createWorld();
    for (let time = 0; time < 5; time += 1) world.signIn(id, wrong);
    assert.deepEqual(world.signIn(id), { ok: false, code: 'wrong_sign_in' });
    if (id === 'DEMO-01') assert.equal(world.tap(id, 'in').ok, true);
    else assert.equal(world.login(id).ok, true);
    advance(world, 24 * 60 - 1);
    assert.equal(world.signIn(id).code, 'wrong_sign_in');
    advance(world, 1);
    assert.equal(world.signIn(id).ok, true);
  }
});

test('a locked user, an unknown user and a wrong PIN get the same answer, and a locked one takes no lock', () => {
  const world = createWorld();
  const answers = [];
  for (let time = 0; time < 7; time += 1) answers.push(world.signIn('DEMO-01', '0000'));
  world.lockBusy = true;
  answers.push(world.signIn('DEMO-01'), world.signIn('DEMO-01', '4821', 'BNB-NOBODY'));
  for (const answer of answers) assert.deepEqual(answer, { ok: false, code: 'wrong_sign_in' });
});

test('waiting an hour between guesses earns no more of them', () => {
  const world = createWorld();
  for (let hour = 0; hour < 5; hour += 1) {
    world.signIn('DEMO-01', '0000');
    advance(world, 61);
  }
  assert.equal(world.signIn('DEMO-01').code, 'wrong_sign_in');
  assert.equal(world.tap('DEMO-01', 'in').ok, true);
});

test('a partner locked again and again on their own phone is reported a few times a day at most', () => {
  const world = createWorld();
  for (let round = 0; round < 3; round += 1) {
    for (let time = 0; time < 5; time += 1) world.login('P1', '000000');
    advance(world, 31);
  }
  assert.equal(world.mails.length, 1);
});

test('a new PIN opens a shut sign-in again', () => {
  const world = createWorld();
  for (let time = 0; time < 5; time += 1) world.signIn('DEMO-01', '0000');
  const { pin } = world.partner('resetPin', { employee: 'DEMO-01' });
  assert.equal(world.signIn('DEMO-01', pin).ok, true);
});

test('losing the cache does not open a shut sign-in', () => {
  const world = createWorld();
  for (let time = 0; time < 5; time += 1) world.signIn('DEMO-01', '0000');
  world.cache = {};
  assert.equal(world.signIn('DEMO-01').code, 'wrong_sign_in');
});

test('the script's owner hears of a new phone, and of guessing once each time it shuts', () => {
  const world = createWorld();
  world.signIn('DEMO-01');
  assert.deepEqual([world.mails.length, world.mails[0].to], [1, OWNER]);
  assert.match(world.mails[0].body, /BNB-TARA signed in on a new phone/);
  for (let round = 0; round < 5; round += 1) {
    for (let time = 0; time < 5; time += 1) world.signIn('DEMO-02', '0000');
    advance(world, 61);
  }
  assert.equal(world.mails.length, 2);
  assert.match(world.mails[1].body, /Five wrong PINs were typed for BNB-LEO from a phone that is not signed in/);
  assert.equal(JSON.stringify(world.mails).includes(PINS['DEMO-01']), false);
  advance(world, 24 * 60);
  for (let time = 0; time < 5; time += 1) world.signIn('DEMO-02', '0000');
  assert.equal(world.mails.length, 3);
});

test('a mail that cannot be sent does not stop a sign-in', () => {
  const world = createWorld();
  world.failures.mail = true;
  assert.equal(world.signIn('DEMO-01').ok, true);
});

test('two sign-ins at once: the second is asked to wait', () => {
  const world = createWorld();
  let second = null;
  world.hooks.read = () => { world.hooks = {}; second = world.signIn(); };
  assert.equal(world.signIn().ok, true);
  assert.equal(second.code, 'busy');
  assert.equal(JSON.parse(world.props['PHONES_staff:DEMO-01']).length, 2);
});

test('staff have two phones and partners six', () => {
  for (const [id, most] of [['DEMO-01', 2], ['P1', 6]]) {
    const world = createWorld();
    for (let phone = 1; phone < most; phone += 1) assert.equal(world.signIn(id).ok, true);
    assert.deepEqual(world.signIn(id), { ok: false, code: 'too_many_phones' });
  }
});

test('a user name shared by mistake belongs to nobody', () => {
  const world = createWorld();
  world.props['USER_staff:DEMO-02'] = 'BNB-TARA';
  assert.equal(world.signIn('DEMO-01').code, 'wrong_sign_in');
});

test('someone who left, or was taken off the list, cannot sign in', () => {
  assert.equal(createWorld({ staff: staffWith([{ status: 'Left' }]) }).signIn().code, 'not_active');
  assert.equal(createWorld({ props: { PARTNERS: '' } }).signIn('P1').code, 'not_active');
});

test('staff: five wrong PINs lock the name for fifteen minutes, right PIN or not', () => {
  const world = createWorld();
  const wrong = () => world.tap('DEMO-01', 'in', { pin: '0000' });
  assert.deepEqual([wrong(), wrong(), wrong(), wrong()].map((reply) => reply.triesLeft), [4, 3, 2, 1]);
  assert.deepEqual(wrong(), { ok: false, code: 'locked', untilText: '12:07 pm' });
  assert.equal(world.tap('DEMO-01', 'in').code, 'locked');
  assert.equal(world.tap('DEMO-02', 'in').ok, true);
  advance(world, 14.9);
  assert.equal(world.tap('DEMO-01', 'in').code, 'locked');
  advance(world, 0.1);
  assert.equal(world.tap('DEMO-01', 'in').ok, true);
  assert.equal(world.mails.length, 0);
  assert.equal(world.logRows()[0].action, 'locked');
});

test('partner: five wrong PINs lock for thirty minutes and tell the script's owner', () => {
  const world = createWorld();
  for (let tries = 0; tries < 4; tries += 1) assert.equal(world.login('P1', '000000').code, 'wrong_pin');
  assert.deepEqual(world.login('P1', '000000'), { ok: false, code: 'locked', untilText: '12:22 pm' });
  assert.deepEqual(world.mails.map((mail) => [mail.to, mail.subject]), [[OWNER, 'PIN locked']]);
  assert.match(world.mails[0].body, /P1/);
  assert.doesNotMatch(world.mails[0].body, /000000|482193/);
  advance(world, 29.9);
  assert.equal(world.login().code, 'locked');
  advance(world, 0.1);
  assert.equal(world.login().ok, true);
});

test('a lock holds when the warning email or the log fails', () => {
  const world = createWorld();
  world.failures.mail = true;
  world.failures.log = true;
  for (let tries = 0; tries < 5; tries += 1) world.login('P1', '000000');
  assert.equal(world.login().code, 'locked');
  assert.ok(world.logs.length > 0);
});

test('a lock does not end a session that is already open, and a new one cannot start', () => {
  const world = createWorld();
  const { session } = world.login();
  for (let tries = 0; tries < 5; tries += 1) world.login('P1', '000000');
  assert.equal(world.partner('day', { date: '2026-12-03' }, { session }).ok, true);
  assert.equal(world.login().code, 'locked');
});

test('losing the cache or the property does not unlock a name', () => {
  for (const forget of [(world) => { world.cache = {}; }, (world) => { delete world.props['TRY_staff:DEMO-01']; }]) {
    const world = createWorld();
    for (let tries = 0; tries < 5; tries += 1) world.tap('DEMO-01', 'in', { pin: '0000' });
    forget(world);
    assert.equal(world.tap('DEMO-01', 'in').code, 'locked');
  }
});

test('a partner lock outlives the cache as well', () => {
  const world = createWorld();
  for (let tries = 0; tries < 5; tries += 1) world.login('P1', '000000');
  advance(world, 16);
  world.cache = {};
  assert.equal(world.login().code, 'locked');
});

test('losing the cache half way keeps the count, and a right PIN forgets it everywhere', () => {
  const world = createWorld();
  for (let tries = 0; tries < 3; tries += 1) world.tap('DEMO-01', 'in', { pin: '0000' });
  world.cache = {};
  assert.equal(world.tap('DEMO-01', 'in', { pin: '0000' }).triesLeft, 1);
  world.tap('DEMO-01', 'in');
  assert.deepEqual([world.props['TRY_staff:DEMO-01'], world.cache['TRY_staff:DEMO-01']], [undefined, undefined]);
  assert.equal(world.tap('DEMO-01', 'in', { pin: '0000' }).triesLeft, 4);
});

test('wrong PINs while tapping, asking and cancelling all count together', () => {
  const world = createWorld();
  world.tap('DEMO-01', 'out', { pin: '0000' });
  world.tap('DEMO-01', 'in', { pin: '0000' });
  world.post({ action: 'request', token: TOKENS['DEMO-01'], pin: '0000', kind: 'half', from: '2026-12-10' });
  world.post({ action: 'cancel', token: TOKENS['DEMO-01'], pin: '0000', request: 'ABCD2345' });
  assert.equal(world.tap('DEMO-01', 'in', { pin: '0000' }).code, 'locked');
});

test('someone with no PIN yet, or a broken one, is told so and it is not a wrong try', () => {
  for (const record of [null, 'broken']) {
    const world = createWorld();
    if (record === null) delete world.props['PIN_staff:DEMO-01']; else world.props['PIN_staff:DEMO-01'] = record;
    assert.deepEqual(world.tap('DEMO-01', 'in'), { ok: false, code: 'no_pin' });
    assert.equal(world.props['TRY_staff:DEMO-01'], undefined);
  }
});

test('bad requests are turned away before anything is read or written', () => {
  const world = createWorld();
  for (const body of ['', '{', '[]', 'null', { action: 'list' }, { action: 'roster', token: TOKENS.P1 }, { action: 'me' },
    { action: 'tap', token: TOKENS['DEMO-01'], pin: '4821', kind: 'in', lat: 22.7, lng: 88.3 }]) {
    assert.deepEqual(world.post(body), { ok: false, code: 'bad_request' }, JSON.stringify(body));
  }
  assert.deepEqual(world.post('x'.repeat(1001)), { ok: false, code: 'too_large' });
  assert.deepEqual(JSON.parse(world.app.doPost().text), { ok: false, code: 'bad_request' });
  assert.equal(world.ops.length + world.propWrites.length, 0);
});

test('a sheet that cannot be opened gives a plain message with no internals', () => {
  for (const id of ['missing-book', '']) {
    const world = createWorld({ props: { ATTENDANCE_SHEET_ID: id } });
    assert.deepEqual(world.tap('DEMO-01', 'in'), { ok: false, code: 'sheet_problem', message: 'The attendance sheet could not be opened.' });
  }
});

test('an unexpected failure gives a plain message and is noted without details', () => {
  const world = createWorld();
  world.app.kolkataNow_ = () => { throw new TypeError('secret internals DEMO-01 4821'); };
  assert.deepEqual(world.tap('DEMO-01', 'in'), { ok: false, code: 'sheet_problem', message: 'The attendance sheet could not be opened.' });
  assert.equal(world.logs.length, 1);
  assert.match(world.logs[0], /TypeError/);
  assert.doesNotMatch(world.logs[0], /4821|internals/);
});

test('a locked name is refused before the lock is taken or any sheet is read', () => {
  const world = createWorld();
  for (let time = 0; time < 5; time += 1) world.tap('DEMO-01', 'in', { pin: '0000' });
  world.lockBusy = true;
  world.books = {};
  assert.equal(world.tap('DEMO-01', 'in').code, 'locked');
});

test('a phone cut off while its call waits its turn does nothing', () => {
  const world = createWorld();
  const { tryLock } = world.app.LockService.getScriptLock();
  world.app.LockService.getScriptLock = () => ({ tryLock: () => { delete world.props['PHONES_staff:DEMO-01']; return tryLock(); }, releaseLock: () => { world.lockHeld = false; } });
  assert.equal(world.tap('DEMO-01', 'in').code, 'not_paired');
  assert.equal(world.logRows().length, 0);
});

test('signing out ends the session on the script', () => {
  const world = createWorld();
  const { session } = world.login();
  assert.equal(world.partner('day', { date: '2026-12-03' }, { session }).ok, true);
  assert.deepEqual(world.partner('signOut', {}, { session }), { ok: true });
  assert.equal(world.partner('day', { date: '2026-12-03' }, { session }).code, 'session_expired');
});

test('a user without a PIN is refused before the lock is taken', () => {
  const world = createWorld();
  delete world.props['PIN_staff:DEMO-01'];
  world.lockBusy = true;
  assert.equal(world.signIn('DEMO-01').code, 'wrong_sign_in');
});

test('a member of staff never gets a user that belongs to a partner', () => {
  const world = createWorld({ props: { PARTNERS: 'BNB-LEO=Partners' } });
  delete world.props['USER_staff:DEMO-02'];
  world.asOwner();
  delete world.props['PIN_staff:DEMO-02'];
  world.app.issuePins();
  assert.equal(world.props['USER_staff:DEMO-02'], 'BNB-DEMO-02');
});
