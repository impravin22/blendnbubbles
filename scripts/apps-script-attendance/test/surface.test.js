'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createWorld, SCRIPT_FILES, FOLDER, BOOK_ID, PINS, TOKENS, PAIRING_CODE } = require('./fakes.js');
const { SECRET_SALARY } = require('./fixtures.js');

const read = (name) => fs.readFileSync(path.join(FOLDER, name), 'utf8');
const sources = SCRIPT_FILES.map((name) => [name, read(name)]);
const all = sources.map(([, text]) => text).join('\n');

test('only the known functions can be called from outside', () => {
  const open = [...all.matchAll(/^function (\w+)/gm)].map((match) => match[1]).filter((name) => !name.endsWith('_'));
  assert.deepEqual(open.sort(), ['checkSetup', 'createLog', 'doGet', 'doPost', 'installTrigger', 'issuePartnerPairing', 'issuePartnerPins',
    'issuePins', 'nightly', 'resetPartnerPin', 'revokePartnerPhones']);
});

test('no name is declared twice across the files that share one scope', () => {
  const names = [...all.matchAll(/^(?:function|const|let|var) (\w+)/gm)].map((match) => match[1]);
  assert.deepEqual(names.filter((name, index) => names.indexOf(name) !== index), []);
});

test('every declared helper and constant is used', () => {
  const names = [...all.matchAll(/^(?:function|const) (\w+_|[A-Z][A-Z0-9_]+)\b/gm)].map((match) => match[1]);
  const code = all.replace(/module\.exports = \{[^}]*\}/g, '');
  assert.deepEqual(names.filter((name) => code.match(new RegExp('\\b' + name + '\\b', 'g')).length < 2), []);
});

test('files stay under 400 lines, functions under 50, and nothing writes to the console', () => {
  for (const [name, text] of sources) {
    assert.ok(text.split('\n').length < 400, name);
    for (const body of text.split(/^function /m).slice(1)) {
      const end = body.split('\n').findIndex((line) => line === '}');
      assert.ok(end > 0 && end < 50, name + ': ' + body.split('(')[0]);
    }
    assert.doesNotMatch(text, /console\.|UrlFetchApp|DriveApp|GmailApp|\beval\(|new Function/, name);
  }
});

test('the pure files never name a Google service', () => {
  for (const name of ['Dates.js', 'Layout.js', 'Security.js', 'Input.js', 'Report.js', 'Rules.js']) {
    assert.doesNotMatch(read(name).replace(/\/\*\*[\s\S]*?\*\//g, ''),
      /SpreadsheetApp|PropertiesService|CacheService|LockService|Utilities|MailApp|Session\.|ScriptApp|ContentService|Logger/, name);
    assert.match(read(name), /typeof module !== 'undefined'/);
  }
});

test('the manifest asks for four scopes, runs as the owner and answers anyone', () => {
  const manifest = JSON.parse(read('appsscript.json'));
  assert.deepEqual(manifest.oauthScopes.map((scope) => scope.split('/auth/')[1]).sort(),
    ['script.scriptapp', 'script.send_mail', 'spreadsheets', 'userinfo.email']);
  assert.deepEqual(manifest.webapp, { executeAs: 'USER_DEPLOYING', access: 'ANYONE_ANONYMOUS' });
  assert.equal(manifest.timeZone, 'Asia/Kolkata');
});

test('nothing in the folder looks like a real sheet id, address or secret', () => {
  const files = [...SCRIPT_FILES, 'README.md', 'appsscript.json', ...fs.readdirSync(path.join(FOLDER, 'test')).map((name) => 'test/' + name)];
  for (const name of files) {
    const text = read(name);
    assert.doesNotMatch(text, /docs\.google\.com\/spreadsheets\/d\/[\w-]{20,}/, name);
    assert.doesNotMatch(text, /\b1[A-Za-z0-9_-]{43}\b/, name);
    assert.doesNotMatch(text, /@(?!example\.(?:com|org)\b)[a-z0-9-]+\.(?:com|in|org|net)\b/i, name);
  }
});

test('a whole day leaves no PIN, token, session, code or salary in the logs, the mail to partners or the answers', () => {
  const world = createWorld();
  world.allowPairing();
  const { session } = world.login();
  const partner = (action, fields) => world.partner(action, fields, { session });
  const answers = [world.tap('DEMO-01', 'in', { pin: '0000' }), world.tap('DEMO-01', 'in'), world.me('DEMO-01'), world.tap('DEMO-02', 'in', { distance: null }),
    world.ask('DEMO-01', { kind: 'leave', from: '2026-12-10', to: '2026-12-11' }), partner('day', { date: '2026-12-03' }),
    partner('approve', { scope: 'at_shop', date: '2026-12-03' }), partner('approve', { scope: 'request', request: world.requests()[0].request }),
    partner('mark', { date: '2026-12-02', employee: 'DEMO-02', code: 'A' }), world.tap('DEMO-01', 'out')];
  assert.equal(answers.filter((answer) => answer.ok).length, 9);
  world.later('2026-12-03T17:00:00Z');
  world.night();
  world.books = {};
  answers.push(world.tap('DEMO-01', 'in'));
  const seen = JSON.stringify([answers, world.logs, world.mails, world.propWrites]);
  for (const secret of [...Object.values(PINS), ...Object.values(TOKENS), session, PAIRING_CODE, String(SECRET_SALARY)]) {
    assert.equal(seen.includes(secret), false, secret);
  }
  assert.equal(world.logs.some((line) => /Tara|Leo|Mina|DEMO|Partner/.test(line)), false);
});

test('the salary columns of the Setup and Monthly Summary tabs are never read', () => {
  const world = createWorld({ setupColsBefore: 2, setupRowsAbove: 7 });
  world.asOwner();
  world.tap('DEMO-01', 'in');
  world.me('DEMO-01');
  world.ask('DEMO-01', { kind: 'leave', from: '2026-12-10', to: '2026-12-10' });
  world.partner('day', { date: '2026-12-03' });
  world.app.checkSetup();
  world.app.issuePins();
  for (const [tab, title] of [['Setup', 'Monthly Salary (Rs)'], ['Monthly Summary', 'Salary Payable (Rs)']]) {
    const { grid } = world.tab(tab);
    const header = grid.findIndex((row) => row.includes(title)) + 1;
    const salary = grid[header - 1].indexOf(title) + 1;
    const reads = world.ops.filter((op) => op.book === BOOK_ID && op.sheet === tab && op.row + op.rows - 1 > header);
    assert.ok(reads.length >= 3, tab);
    assert.deepEqual(reads.filter((op) => op.column <= salary && op.column + op.columns > salary), []);
  }
});

test('the files work in any order, as the editor may list them', () => {
  const world = createWorld({ files: [...SCRIPT_FILES].reverse() });
  assert.equal(world.tap('DEMO-01', 'in').ok, true);
  assert.equal(world.partner('mark', { date: '2026-12-03', employee: 'DEMO-01', code: 'HD' }).ok, true);
  assert.equal(world.mark('Dec', 'Tara Moon', 3), 'HD');
});

test('words that two files must agree on are the same', () => {
  const { peek } = createWorld();
  assert.deepEqual(peek('[TAP_IN, TAP_OUT]'), ['in', 'out']);
  assert.deepEqual(peek('[...REQUEST_CODES.keys()]').sort(), ['half', 'leave', 'worked_off']);
  assert.deepEqual(peek('[...PIN_DIGITS.keys()]'), peek('[ROLE_STAFF, ROLE_PARTNER]'));
  assert.deepEqual(peek('[...LOCK_MS.keys()]'), peek('[ROLE_STAFF, ROLE_PARTNER]'));
  assert.equal(peek('REQUEST_HEADERS[STATUS_COLUMN - 1]'), 'Status');
  assert.deepEqual(peek('[LOG_HEADERS.length, REQUEST_HEADERS.length]'), peek('[LOG_FIELDS.length, REQUEST_FIELDS.length]'));
  assert.equal(peek('KNOWN_MARKS.every((mark) => fieldCleaners_().mark(mark) === mark)'), true);
  assert.equal(peek('[ROLE_STAFF, ROLE_PARTNER].every((role) => parseCaller_(role + ":X") !== null)'), true);
  assert.equal(peek('CODE_ALPHABET.split("").every((letter) => CODE_SHAPE.test(letter.repeat(8)))'), true);
});

test('every action that can be sent has a rule, and no rule is open by mistake', () => {
  const { peek } = createWorld();
  const rules = peek('[...accessRules_()].map(([action, rule]) => [action, rule.role, rule.proof, Boolean(rule.isChange)])');
  assert.deepEqual(rules, [['me', 'any', 'none', false], ['tap', 'staff', 'pin', true], ['request', 'staff', 'pin', true],
    ['cancel', 'staff', 'pin', true], ['session', 'partner', 'pin', true], ['day', 'partner', 'session', false], ['signOut', 'partner', 'session', false],
    ['approve', 'partner', 'session', true], ['decline', 'partner', 'session', true], ['mark', 'partner', 'session', true],
    ['issuePairing', 'partner', 'session', true], ['revokePhones', 'partner', 'session', true], ['resetPin', 'partner', 'session', true]]);
  const sendable = [...new Set(peek('[...shapes_().keys()]').map((name) => name.split(' ')[0]))].filter((name) => name !== 'pair');
  assert.deepEqual(sendable.sort(), rules.map(([action]) => action).sort());
});
