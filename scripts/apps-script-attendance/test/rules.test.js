'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const rules = require('../Rules.js');

const CODES = ['P', 'HD', 'W', 'WW', 'H', 'L', 'UL', 'A'];
const day = (dateKey, weekday = 'Thu') => ({ dateKey, weekday, year: Number(dateKey.slice(0, 4)) });

test('a cell is blank only when it is truly empty', () => {
  const judge = (value, formula) => rules.judgeCell_('P', value, formula, 'blank');
  assert.equal(judge('', ''), 'write');
  assert.equal(judge('', '=""'), 'formula');
  assert.equal(judge('P', '="P"'), 'formula');
  for (const odd of [' ', 0, false, 'x', null]) assert.equal(judge(odd, ''), 'odd', JSON.stringify(odd));
});

test('automated writes go into blank cells only', () => {
  for (const code of ['P', 'W', 'H']) {
    for (const mark of CODES) assert.equal(rules.judgeCell_(code, mark, '', 'blank'), mark === code ? 'same' : 'marked');
  }
});

test('approved requests go into blank or default cells only', () => {
  const taken = (code) => CODES.filter((mark) => rules.judgeCell_(code, mark, '', 'request') === 'write');
  assert.deepEqual([taken('L'), taken('UL'), taken('HD'), taken('WW')], [['P'], ['P'], ['P'], ['W']]);
  for (const code of ['L', 'UL', 'HD', 'WW']) {
    assert.equal(rules.judgeCell_(code, '', '', 'request'), 'write');
    assert.equal(rules.judgeCell_(code, code, '', 'request'), 'same');
    assert.equal(rules.judgeCell_(code, 'P', '="P"', 'request'), 'formula');
  }
});

test('a partner may replace any code, but never a formula or odd text', () => {
  for (const mark of CODES) assert.equal(rules.judgeCell_('A', mark, '', 'partner'), mark === 'A' ? 'same' : 'write');
  assert.equal(rules.judgeCell_('A', '', '', 'partner'), 'write');
  assert.equal(rules.judgeCell_('A', 'P', '=1', 'partner'), 'formula');
  assert.equal(rules.judgeCell_('A', 'see note', '', 'partner'), 'odd');
});

test('an unknown policy writes nothing', () => {
  for (const policy of [undefined, '', 'constructor']) assert.equal(rules.judgeCell_('A', 'P', '', policy), 'marked');
});

test('the default is H on a shop holiday, then W on the weekly off, then P', () => {
  assert.deepEqual([rules.defaultCode_(true, true), rules.defaultCode_(true, false), rules.defaultCode_(false, true), rules.defaultCode_(false, false)],
    ['H', 'H', 'W', 'P']);
});

test('knownMark_ returns the sheet codes and hides anything else', () => {
  for (const code of CODES) assert.equal(rules.knownMark_(' ' + code + ' '), code);
  for (const odd of ['<b>hi</b>', 42, 'constructor', '']) assert.equal(rules.knownMark_(odd), '');
});

test('periodProblem_ refuses the past, the wrong way round, too long, too far and across a year', () => {
  const today = day('2026-12-03');
  const problem = (from, to, count = 1, ahead = 5) => rules.periodProblem_(day(from), day(to), today, count, ahead);
  assert.equal(problem('2026-12-03', '2026-12-03'), '');
  assert.equal(problem('2026-12-02', '2026-12-04'), 'date_past');
  assert.equal(problem('2026-12-05', '2026-12-04', 0), 'bad_request');
  assert.equal(problem('2026-12-05', '2027-01-20', 32), 'crosses_year');
  assert.equal(problem('2026-12-31', '2027-01-01', 2), 'crosses_year');
  assert.equal(problem('2027-03-01', '2027-04-05', 32), 'range_too_long');
  assert.equal(problem('2027-12-25', '2027-12-25', 1, 387), 'too_far');
});

test('overlapping requests are found only among live ones of the same kind of day', () => {
  const asked = { from: '2026-12-10', to: '2026-12-12' };
  const other = (extra) => ({ kind: 'leave', status: 'waiting', from: '2026-12-12', to: '2026-12-14', ...extra });
  assert.equal(rules.overlapsAny_(asked, [other()]), true);
  assert.equal(rules.overlapsAny_(asked, [other({ status: 'approved' })]), true);
  assert.equal(rules.overlapsAny_(asked, [other({ from: '2026-12-13' })]), false);
  for (const extra of [{ status: 'declined' }, { status: 'cancelled' }, { kind: 'worked_off' }]) {
    assert.equal(rules.overlapsAny_(asked, [other(extra)]), false, JSON.stringify(extra));
  }
});

test('workingDays_ leaves out the weekly off', () => {
  const days = [day('2026-12-07', 'Mon'), day('2026-12-08', 'Tue'), day('2026-12-09', 'Wed')];
  assert.deepEqual(rules.workingDays_(days, 'Tue').map((item) => item.dateKey), ['2026-12-07', '2026-12-09']);
  assert.equal(rules.workingDays_(days, '').length, 3);
});

test('warnings_ tells the partner about others off, short notice and a low balance, and nothing else', () => {
  const facts = { kind: 'leave', days: 3, noticeDays: 2, noticeRule: 7, balance: 1.5, othersOff: [{ date: '2026-12-10', count: 1 }, { date: '2026-12-11', count: 0 }], maxOnLeave: 1 };
  assert.deepEqual(rules.warnings_(facts), [
    { kind: 'others_off', date: '2026-12-10', count: 1, max: 1 },
    { kind: 'short_notice', days: 2, rule: 7 },
    { kind: 'low_balance', balance: 1.5, days: 3, suggest: 'UL' }]);
  assert.deepEqual(rules.warnings_({ ...facts, noticeDays: 7, balance: 3, othersOff: [] }), []);
});

test('warnings_ warns at the maximum, assumes one when it is unknown, and says when the balance is unknown', () => {
  const facts = { kind: 'leave', days: 1, noticeDays: 9, noticeRule: null, balance: 5, othersOff: [{ date: 'd', count: 1 }], maxOnLeave: 2 };
  assert.deepEqual(rules.warnings_(facts), []);
  assert.equal(rules.warnings_({ ...facts, maxOnLeave: null })[0].kind, 'others_off');
  assert.deepEqual(rules.warnings_({ ...facts, balance: null }), [{ kind: 'balance_unknown' }]);
});

test('a half day and worked weekly off are not checked against notice or balance', () => {
  const facts = { days: 1, noticeDays: 0, noticeRule: 7, balance: 0, othersOff: [], maxOnLeave: 1 };
  assert.deepEqual([rules.warnings_({ ...facts, kind: 'half' }), rules.warnings_({ ...facts, kind: 'worked_off' })], [[], []]);
});

test('an absence never becomes paid leave, whoever asks, though a slip can be put right', () => {
  for (const policy of ['partner', 'request', 'blank']) assert.equal(rules.judgeCell_('L', 'A', '', policy), 'absence');
  for (const code of ['P', 'HD', 'UL', 'W']) assert.equal(rules.judgeCell_(code, 'A', '', 'partner'), 'write', code);
});
