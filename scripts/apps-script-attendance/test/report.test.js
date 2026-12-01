'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const report = require('../Report.js');
const { timeTextFromTimestamp_ } = require('../Dates.js');

const today = { tab: 'Dec', dateKey: '2026-12-01', dayText: 'Tuesday 1 December', year: 2026 };
const entry = (id, action, extra) => ({ id, name: 'Name ' + id, action, code: '', timestamp: '2026-12-01 11:52:08', ...extra });

test('every problem has a plain message that a partner can act on', () => {
  for (const name of report.PROBLEM_NAMES) {
    const message = report.problemMessage_(name, { tab: 'Dec', year: 2026, name: 'Tara Moon', day: 1, code: 'P' });
    assert.ok(message.length > 20 && message.length < 130, name);
    assert.doesNotMatch(message, /undefined|null|exception|stack|_|property|script/i, name);
    assert.match(message, /\.$/, name);
  }
});

test('an unknown problem gets the general message and never its own name', () => {
  assert.equal(report.problemMessage_('TypeError: x of y', {}), report.problemMessage_('sheet_unavailable', {}));
  assert.equal(report.problemMessage_('constructor', {}), report.problemMessage_('sheet_unavailable', {}));
});

test('findTap_ finds the first tap of a kind, whatever was decided', () => {
  const first = entry('A', 'in', { decision: 'Pending' });
  assert.equal(report.findTap_([entry('A', 'locked'), first, entry('A', 'in')], 'in'), first);
  assert.equal(report.findTap_([first], 'out'), undefined);
});

test('missingOuts_ lists people with an in and no out, once each', () => {
  const entries = [entry('A', 'in', { code: 'P' }), entry('B', 'in', { code: 'P' }), entry('B', 'out'),
    entry('A', 'in', { code: 'P' }), entry('C', 'out'), entry('D', 'refused')];
  assert.deepEqual(report.missingOuts_(entries, timeTextFromTimestamp_), [{ name: 'Name A', timeText: '11:52 am' }]);
});

test('buildNightEmail_ is null when there is nothing to report', () => {
  assert.equal(report.buildNightEmail_(today, { byDefault: [], awayTaps: [], noOut: [], waiting: [], problems: [] }, false), null);
});

test('buildNightEmail_ has one section for each thing a partner should see', () => {
  const mail = report.buildNightEmail_(today, {
    byDefault: ['Tara Moon'], awayTaps: ['Ana Leaf, in at 12:04 pm, 2310 m away'], noOut: [{ name: 'Leo Pearl', timeText: '11:52 am' }],
    waiting: ['Mina Cup, leave, 2026-12-10 to 2026-12-12'], problems: ['The Dec tab is odd.'],
  }, false);
  assert.equal(mail.subject, 'Attendance, Tuesday 1 December: 5 to look at');
  assert.match(mail.body, /Marked present without a check-in:\n- Tara Moon\n/);
  assert.match(mail.body, /Marked present, but checked in away from the shop:\n- Ana Leaf, in at 12:04 pm, 2310 m away\n/);
  assert.match(mail.body, /Checked in but not out:\n- Leo Pearl, in at 11:52 am\n/);
  assert.match(mail.body, /Requests waiting for a partner:\n- Mina Cup, leave, 2026-12-10 to 2026-12-12\n/);
  assert.match(mail.body, /Needs fixing in the sheet:\n- The Dec tab is odd\.\n/);
  assert.doesNotMatch(mail.body, /trial|DRY_RUN/i);
});

test('buildNightEmail_ leaves out empty sections and says when it is a trial', () => {
  const mail = report.buildNightEmail_(today, { byDefault: ['Tara Moon'], awayTaps: [], noOut: [], waiting: [], problems: [] }, true);
  assert.doesNotMatch(mail.body, /Checked in but not out|Requests/);
  assert.match(mail.subject, /^Trial: /);
  assert.match(mail.body, /DRY_RUN is on/);
});

test('buildNightEmail_ keeps a hostile name on one line and out of the subject', () => {
  const mail = report.buildNightEmail_(today, { byDefault: ['Eve\r\nBcc: x@example.com'], awayTaps: [], noOut: [], waiting: [], problems: [] }, false);
  assert.doesNotMatch(mail.subject, /Eve|\n|\r/);
  assert.match(mail.body, /- Eve Bcc: x@example\.com\n/);
});

test('setupReport_ turns findings into lines and keeps names out', () => {
  const text = report.setupReport_([['Sheet opened', 'yes'], ['Future days already filled in', '4, clear these first']]);
  assert.equal(text, 'Sheet opened: yes\nFuture days already filled in: 4, clear these first');
});
