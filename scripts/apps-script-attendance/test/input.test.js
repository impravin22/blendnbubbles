'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const input = require('../Input.js');

const TOKEN = 'ab12'.repeat(16);
const SESSION = 'cd34'.repeat(16);
const GOOD = [
  { action: 'signIn', user: 'BNB-TARA', pin: '4821' },
  { action: 'signIn', user: 'BNB-PARTNER', pin: '482193' },
  { action: 'me', token: TOKEN },
  { action: 'tap', token: TOKEN, pin: '4821', kind: 'in', distance: 37.4 },
  { action: 'request', token: TOKEN, pin: '4821', kind: 'half', from: '2026-12-10' },
  { action: 'request', token: TOKEN, pin: '4821', kind: 'leave', from: '2026-12-10', to: '2026-12-12' },
  { action: 'cancel', token: TOKEN, pin: '4821', request: 'ABCD2345' },
  { action: 'session', token: TOKEN, pin: '482193' },
  { action: 'day', token: TOKEN, session: SESSION, date: '2026-12-03' },
  { action: 'approve', token: TOKEN, session: SESSION, scope: 'request', request: 'ABCD2345' },
  { action: 'approve', token: TOKEN, session: SESSION, scope: 'request', request: 'ABCD2345', code: 'UL' },
  { action: 'approve', token: TOKEN, session: SESSION, scope: 'person', date: '2026-12-03', employee: 'DEMO-01' },
  { action: 'approve', token: TOKEN, session: SESSION, scope: 'at_shop', date: '2026-12-03' },
  { action: 'decline', token: TOKEN, session: SESSION, request: 'ABCD2345' },
  { action: 'mark', token: TOKEN, session: SESSION, date: '2026-12-03', employee: 'DEMO-01', code: 'HD' },
  { action: 'revokePhones', token: TOKEN, session: SESSION, employee: 'DEMO-01' },
  { action: 'resetPin', token: TOKEN, session: SESSION, employee: 'DEMO-01' },
];
const body = (value, type = 'text/plain;charset=utf-8') => {
  const contents = typeof value === 'string' ? value : JSON.stringify(value);
  return { contents, length: contents.length, type };
};
const codeFor = (value, type) => input.parseInput_(body(value, type)).code;

test('every action parses to exactly its own fields', () => {
  for (const value of GOOD) assert.deepEqual(input.parseInput_(body(value)).request, value);
  assert.equal(input.parseInput_(body({ action: 'signIn', user: '  bnb tara ', pin: '4821' })).request.user, 'BNB-TARA');
});

test('leaving out any one field, or adding any other, is refused', () => {
  for (const value of GOOD) {
    for (const field of Object.keys(value)) {
      const rest = Object.fromEntries(Object.entries(value).filter(([name]) => name !== field));
      const isOptional = (value.action === 'tap' && field === 'distance') || (field === 'code' && value.scope === 'request');
      assert.equal(codeFor(rest), isOptional ? undefined : 'bad_request', value.action + ' without ' + field);
    }
    for (const extra of [{ role: 'partner' }, { lat: 22.7 }, { employeeId: 'DEMO-02' }]) {
      assert.equal(codeFor({ ...value, ...extra }), 'bad_request', value.action);
    }
  }
  assert.equal(codeFor('{"action":"me","token":"' + TOKEN + '","__proto__":{"role":"partner"}}'), 'bad_request');
});

test('a wrong type or shape in any field is refused', () => {
  const bad = { token: [TOKEN.toUpperCase(), TOKEN.slice(1), '', 5, null, [TOKEN]], session: [SESSION + '0', '', null, {}],
    pin: ['482', '48211', '4821\n', '४८२१', 4821, null], code: ['=1', '', null, 'p', 'XX', 7], user: ['', ' ', '=1+1', '__proto__', 7, null, ['BNB-TARA'], 'a'.repeat(41), 'BNB\u0000TARA', 'टारा'], date: ['3/12/2026', '2026-12-3', '', null, 20261203],
    from: ['tomorrow', null], to: ['2026-12-3', 9], employee: ['', '=1+1', '__proto__', 7, null, 'a'.repeat(41)],
    request: ['ABCD234', 'ABCD234O', 12345678, null], kind: ['IN', 'L', 'toString', null], scope: ['all', 'constructor', null, 1],
    distance: ['5', -1, 1e12, true, [5]], action: ['list', 'constructor', 'approve request', '', 5, ['me']] };
  for (const value of GOOD) {
    for (const [field, wrongs] of Object.entries(bad)) {
      if (!(field in value)) continue;
      for (const wrong of wrongs) assert.equal(codeFor({ ...value, [field]: wrong }), 'bad_request', value.action + ' ' + field + ' ' + String(wrong));
    }
  }
});

test('staff PINs have four digits and partner PINs six, and neither fits the other', () => {
  assert.equal(codeFor({ ...GOOD[3], pin: '482193' }), 'bad_request');
  assert.equal(codeFor({ ...GOOD[7], pin: '4821' }), 'bad_request');
});

test('a half day has no end and a leave must have one', () => {
  assert.equal(codeFor({ ...GOOD[4], to: '2026-12-11' }), 'bad_request');
  assert.equal(codeFor({ ...GOOD[5], kind: 'half' }), 'bad_request');
});

test('only the eight codes can be marked, and only L, UL, WW or P approved', () => {
  for (const code of ['P', 'HD', 'W', 'WW', 'H', 'L', 'UL', 'A']) assert.equal(codeFor({ ...GOOD[14], code }), undefined, code);
  for (const code of ['HD', 'A', 'W', 'H']) assert.equal(codeFor({ ...GOOD[10], code }), 'bad_request', code);
});

test('too much, too little and the wrong type are refused', () => {
  assert.equal(codeFor('{"action":"me","token":"' + 'a'.repeat(2000) + '"}'), 'too_large');
  assert.equal(input.parseInput_({ contents: '{}', length: 5000, type: 'text/plain' }).code, 'too_large');
  for (const text of ['{"action":', '', 'null', '7', '[]', '{}']) assert.equal(codeFor(text), 'bad_request', text);
  for (const nothing of [null, undefined, {}, { contents: 5 }]) assert.equal(input.parseInput_(nothing).code, 'bad_request');
  assert.equal(codeFor(GOOD[2], 'application/json'), 'bad_request');
});

test('whereFor_ and roundDistance_ turn a distance into what the log keeps', () => {
  const radius = input.AT_SHOP_RADIUS_M;
  assert.deepEqual([null, 0, radius, radius + 1].map(input.whereFor_), ['unknown', 'at shop', 'at shop', 'away']);
  assert.deepEqual([null, 0, 4.9, 37.4, 1234].map(input.roundDistance_), ['', 0, 0, 40, 1230]);
  assert.equal(codeFor({ ...GOOD[3], distance: null }), undefined);
});
