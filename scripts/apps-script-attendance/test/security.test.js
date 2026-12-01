'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const security = require('../Security.js');

const digestHex = (text) => crypto.createHash('sha256').update(text, 'utf8').digest('hex');
const MINUTE = 60 * 1000;

test('constantTimeEquals_ is true only for identical non-empty strings', () => {
  assert.equal(security.constantTimeEquals_('abc', 'abc'), true);
  assert.equal(security.constantTimeEquals_('abc', 'abd'), false);
  assert.equal(security.constantTimeEquals_('abc', 'abcd'), false);
  assert.equal(security.constantTimeEquals_('', ''), false);
  assert.equal(security.constantTimeEquals_(null, null), false);
  assert.equal(security.constantTimeEquals_('abc', undefined), false);
});

test('constantTimeEquals_ looks at every character even after a difference', () => {
  let reads = 0;
  class Counting extends String {
    charCodeAt(index) { reads += 1; return super.charCodeAt(index); }
  }
  const compare = (left, right) => { reads = 0; security.compareCodes_(new Counting(left), right); return reads; };
  assert.equal(compare('xbcdefgh', 'abcdefgh'), compare('abcdefgx', 'abcdefgh'));
});

test('bytesToHex_ copes with the signed bytes Apps Script returns', () => {
  assert.equal(security.bytesToHex_([0, 15, 127, -128, -1]), '000f7f80ff');
});

test('hashPin_ depends on the PIN, the salt and the number of rounds', () => {
  const base = security.hashPin_('4821', 'salt-a', 5, digestHex);
  assert.match(base, /^[0-9a-f]{64}$/);
  assert.equal(security.hashPin_('4821', 'salt-a', 5, digestHex), base);
  assert.notEqual(security.hashPin_('4822', 'salt-a', 5, digestHex), base);
  assert.notEqual(security.hashPin_('4821', 'salt-b', 5, digestHex), base);
  assert.notEqual(security.hashPin_('4821', 'salt-a', 6, digestHex), base);
});

test('hashPin_ really runs the digest the stated number of times', () => {
  let calls = 0;
  security.hashPin_('4821', 'salt', 25, (text) => { calls += 1; return digestHex(text); });
  assert.equal(calls, 25);
});

test('a PIN record verifies the right PIN, rejects others and holds no PIN', () => {
  const record = security.makePinRecord_('4821', 'salt-a', digestHex);
  assert.equal(security.verifyPin_('4821', record, digestHex), true);
  assert.equal(security.verifyPin_('4820', record, digestHex), false);
  assert.equal(record.includes('4821'), false);
  assert.equal(JSON.parse(record).iterations, security.PIN_HASH_ITERATIONS);
  assert.ok(security.PIN_HASH_ITERATIONS >= 1000);
});

test('verifyPin_ refuses a missing, broken or weakened record', () => {
  for (const record of [null, '', 'not json', '{}', '[]', 'null', '{"salt":"s","iterations":0,"hash":""}',
    '{"salt":"s","iterations":1e9,"hash":"aa"}']) {
    assert.equal(security.verifyPin_('4821', record, digestHex), false, String(record));
  }
});

test('isUsablePinRecord_ tells a real record from rubbish', () => {
  assert.equal(security.isUsablePinRecord_(security.makePinRecord_('4821', 's', digestHex)), true);
  assert.equal(security.isUsablePinRecord_('{"salt":"s"}'), false);
  assert.equal(security.isUsablePinRecord_(null), false);
});

test('pinFromHex_ gives the digits asked for, spreads evenly and refuses easy PINs', () => {
  const tail = '0'.repeat(56);
  assert.deepEqual([security.pinFromHex_('000012d5' + tail, 4), security.pinFromHex_('000012d5' + tail, 6)], ['4821', '004821']);
  assert.equal(security.pinFromHex_('ffffffff' + tail, 4), '');
  assert.equal(security.pinFromHex_('ffffffff' + tail, 6), '');
  assert.equal(security.pinFromHex_('000004d2' + tail, 4), '');
  assert.equal(security.pinFromHex_('0001e240' + tail, 6), '');
  for (const easy of ['0000', '777777', '123456', '7777', '1234', '3456', '4321', '9876', '0123']) {
    assert.equal(security.isEasyPin_(easy), true, easy);
  }
  assert.equal(security.isEasyPin_('4821'), false);
  assert.equal(security.isEasyPin_('1235'), false);
});

test('five wrong tries lock for fifteen minutes and the count is right on the way', () => {
  const start = 1000000;
  let attempts = { fails: 0, lockedUntil: 0 };
  const left = [];
  for (let tries = 0; tries < 4; tries += 1) {
    attempts = security.registerFailure_(attempts, start, 15 * MINUTE, 60 * MINUTE);
    left.push(security.lockState_(attempts, start, 60 * MINUTE).triesLeft);
  }
  assert.deepEqual(left, [4, 3, 2, 1]);
  attempts = security.registerFailure_(attempts, start, 15 * MINUTE, 60 * MINUTE);
  assert.equal(security.lockState_(attempts, start, 60 * MINUTE).locked, true);
  assert.equal(security.lockState_(attempts, start + 15 * MINUTE - 1, 60 * MINUTE).locked, true);
  const after = security.lockState_(attempts, start + 15 * MINUTE, 60 * MINUTE);
  assert.deepEqual([after.locked, after.triesLeft], [false, 5]);
});

test('the length of the lock is the caller\'s: a partner waits thirty minutes', () => {
  const locked = security.registerFailure_({ fails: 4, lockedUntil: 0 }, 1000, 30 * MINUTE);
  assert.equal(security.lockState_(locked, 1000 + 30 * MINUTE - 1, 60 * MINUTE).locked, true);
  assert.equal(security.lockState_(locked, 1000 + 30 * MINUTE, 60 * MINUTE).locked, false);
});

test('a wrong try after a lock has run out starts a fresh count', () => {
  const locked = { fails: 5, lockedUntil: 2000 };
  const next = security.registerFailure_(locked, 3000, 15 * MINUTE, 60 * MINUTE);
  assert.deepEqual(next, { fails: 1, lockedUntil: 0, lastAt: 3000 });
});

test('wrong tries are forgotten after a quiet hour, never before', () => {
  const four = { fails: 4, lockedUntil: 0, lastAt: 1000 };
  const soon = 1000 + 60 * MINUTE - 1;
  assert.equal(security.lockState_(four, soon, 60 * MINUTE).triesLeft, 1);
  assert.equal(security.registerFailure_(four, soon, 15 * MINUTE, 60 * MINUTE).fails, 5);
  assert.equal(security.lockState_(four, soon + 1, 60 * MINUTE).triesLeft, 5);
  assert.equal(security.registerFailure_(four, soon + 1, 15 * MINUTE, 60 * MINUTE).fails, 1);
});

test('registerFailure_ does not change the record it was given', () => {
  const before = Object.freeze({ fails: 2, lockedUntil: 0 });
  assert.equal(security.registerFailure_(before, 1, 15 * MINUTE, 60 * MINUTE).fails, 3);
  assert.equal(before.fails, 2);
});

test('strictestAttempts_ takes the worse of the cache and the property', () => {
  const merged = security.strictestAttempts_(
    JSON.stringify({ fails: 1, lockedUntil: 0 }), JSON.stringify({ fails: 5, lockedUntil: 900, lastAt: 7 }));
  assert.deepEqual(merged, { fails: 5, lockedUntil: 900, lastAt: 7 });
  assert.deepEqual(security.strictestAttempts_(null, null), { fails: 0, lockedUntil: 0, lastAt: 0 });
  assert.deepEqual(security.strictestAttempts_('rubbish', '{"fails":"x"}'), { fails: 0, lockedUntil: 0, lastAt: 0 });
});

test('logCell_ makes formulas inert, strips control characters and caps length', () => {
  assert.equal(security.logCell_('=HYPERLINK("x")'), "'=HYPERLINK(\"x\")");
  for (const lead of ['+', '-', '@', '\t=', '\r\n=', ' =']) {
    assert.match(security.logCell_(lead + '1'), /^'[=+\-@]/, JSON.stringify(lead));
  }
  assert.equal(security.logCell_('Tara\nMoon'), 'Tara Moon');
  assert.equal(security.logCell_(null), '');
  assert.equal(security.logCell_('a'.repeat(500)).length, 200);
  assert.equal(security.logCell_('P'), 'P');
});

test('validEmails_ keeps plain addresses only', () => {
  assert.deepEqual(security.validEmails_(' a@example.com, b@example.org '), ['a@example.com', 'b@example.org']);
  assert.deepEqual(security.validEmails_('a@example.com,a@example.com'), ['a@example.com']);
  assert.deepEqual(security.validEmails_('nobody, x@y, a@example.com\nBcc: z@example.com'), []);
  assert.deepEqual(security.validEmails_(null), []);
});

test('codeFromHex_ draws eight clear characters', () => {
  const code = security.codeFromHex_('00'.repeat(32));
  assert.equal(code, '2'.repeat(8));
  assert.match(security.codeFromHex_(digestHex('anything')), /^[2-9A-HJKMNP-Z]{8}$/);
  assert.equal(security.codeFromHex_('ff'.repeat(32)), '');
});

test('findByHash_ returns the one owner of a hash and nothing for a stranger', () => {
  const owners = [{ id: 'A', hashes: ['aa', 'bb'] }, { id: 'B', hashes: ['cc'] }];
  assert.equal(security.findByHash_(owners, 'bb').id, 'A');
  assert.equal(security.findByHash_(owners, 'cc').id, 'B');
  assert.equal(security.findByHash_(owners, 'dd'), null);
  assert.equal(security.findByHash_(owners, ''), null);
});

test('parsePhones_ keeps only well formed hashes and parseSession_ only a live record', () => {
  const hash = digestHex('x');
  assert.deepEqual(security.parsePhones_(JSON.stringify([hash, 'short', 7])), [hash]);
  for (const bad of [null, '', 'x', '{}', '"a"']) assert.deepEqual(security.parsePhones_(bad), []);
  const live = JSON.stringify({ hash, expires: 5000 });
  assert.deepEqual(security.parseSession_(live, 4999), { hash, expires: 5000 });
  assert.equal(security.parseSession_(live, 5000), null);
  for (const bad of [null, 'x', '{}', JSON.stringify({ hash: 'x', expires: 9e9 })]) assert.equal(security.parseSession_(bad, 1), null);
});

test('parsePartners_ reads ids and display names and drops anything odd', () => {
  assert.deepEqual(security.parsePartners_('P1=First Partner, P2 = Second Partner'), [{ id: 'P1', name: 'First Partner' }, { id: 'P2', name: 'Second Partner' }]);
  assert.deepEqual(security.parsePartners_('P1=A, P1=B, =C, P3=, rubbish, __proto__=x'), []);
  assert.deepEqual(security.parsePartners_(null), []);
});

test('parseCaller_ splits a stored key into role and id, and refuses an unknown role', () => {
  assert.deepEqual(security.parseCaller_('staff:DEMO-01'), { role: 'staff', id: 'DEMO-01' });
  assert.deepEqual(security.parseCaller_('partner:P1'), { role: 'partner', id: 'P1' });
  assert.deepEqual(security.parseCaller_('staff:partner:P1'), null);
  for (const bad of ['admin:P1', 'P1', 'staff:', ':x', '']) assert.equal(security.parseCaller_(bad), null, bad);
});

test('isSessionLive_ needs the right hash, before its time', () => {
  const stored = JSON.stringify({ hash: digestHex('s'), expires: 5000 });
  assert.equal(security.isSessionLive_(stored, digestHex('s'), 4999), true);
  assert.equal(security.isSessionLive_(stored, digestHex('s'), 5000), false);
  assert.equal(security.isSessionLive_(stored, digestHex('t'), 1), false);
  for (const bad of [null, '', '{}', 'x']) assert.equal(security.isSessionLive_(bad, digestHex('s'), 1), false);
});

test('userNameFor_ is BNB- and a first name, or the id when that is taken or cannot be typed', () => {
  assert.equal(security.userNameFor_('Tara Moon', 'BB-01', []), 'BNB-TARA');
  assert.equal(security.userNameFor_('  tara ', 'BB-01', []), 'BNB-TARA');
  assert.equal(security.userNameFor_('Tara Cup', 'BB-04', ['BNB-TARA']), 'BNB-BB-04');
  assert.equal(security.userNameFor_('टारा', 'BB 05', []), 'BNB-BB-05');
  assert.equal(security.userNameFor_("O'Neil Z", 'BB-06', []), 'BNB-O-NEIL');
  assert.equal(security.userNameFor_('Tara', 'BB-04', ['BNB-TARA', 'BNB-BB-04']), 'BNB-BB-04-2');
  assert.equal(security.userNameFor_('A'.repeat(60), 'BB-07', []).length, 34);
});
