'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const dates = require('../Dates.js');

const at = (iso) => dates.kolkataNow_(new Date(iso));

test('kolkataNow_ gives the Kolkata calendar day, weekday and texts', () => {
  assert.deepEqual(at('2026-12-01T06:22:08Z'), {
    year: 2026,
    month: 12,
    day: 1,
    weekday: 'Tue',
    tab: 'Dec',
    dateKey: '2026-12-01',
    timestamp: '2026-12-01 11:52:08',
    timeText: '11:52 am',
    dayText: 'Tuesday 1 December',
  });
});

test('kolkataNow_ rolls over at midnight in Kolkata, not at midnight UTC', () => {
  assert.equal(at('2026-12-01T18:29:59Z').dateKey, '2026-12-01');
  assert.equal(at('2026-12-01T18:30:00Z').dateKey, '2026-12-02');
  assert.equal(at('2026-12-02T00:00:00Z').dateKey, '2026-12-02');
});

test('kolkataNow_ crosses month end and the 29th of February correctly', () => {
  const monthEnd = at('2026-11-30T18:30:00Z');
  assert.equal(monthEnd.tab, 'Dec');
  assert.equal(monthEnd.day, 1);
  assert.equal(at('2028-02-28T20:00:00Z').dateKey, '2028-02-29');
});

test('kolkataNow_ handles 31 December in both directions', () => {
  const lastDay = at('2026-12-31T18:29:59Z');
  assert.deepEqual([lastDay.year, lastDay.tab, lastDay.day], [2026, 'Dec', 31]);
  const newYear = at('2026-12-31T18:30:00Z');
  assert.deepEqual([newYear.year, newYear.tab, newYear.day], [2027, 'Jan', 1]);
});

test('time text covers midnight, noon and single digit minutes', () => {
  assert.equal(at('2026-12-01T18:35:00Z').timeText, '12:05 am');
  assert.equal(at('2026-12-01T06:30:00Z').timeText, '12:00 pm');
  assert.equal(at('2026-12-01T16:28:00Z').timeText, '9:58 pm');
});

test('timeTextFromTimestamp_ reads a log timestamp and gives blank for rubbish', () => {
  assert.equal(dates.timeTextFromTimestamp_('2026-12-01 21:58:40'), '9:58 pm');
  assert.equal(dates.timeTextFromTimestamp_('2026-12-01 00:04:00'), '12:04 am');
  assert.equal(dates.timeTextFromTimestamp_('yesterday'), '');
  assert.equal(dates.timeTextFromTimestamp_(''), '');
});

test('parseWeeklyOff_ accepts short and long day names in any case', () => {
  assert.equal(dates.parseWeeklyOff_(' Tue '), 'Tue');
  assert.equal(dates.parseWeeklyOff_('tuesday'), 'Tue');
  assert.equal(dates.parseWeeklyOff_('SUN'), 'Sun');
});

test('parseWeeklyOff_ tells a blank from something that is not a day', () => {
  assert.equal(dates.parseWeeklyOff_(''), '');
  assert.equal(dates.parseWeeklyOff_(null), '');
  assert.equal(dates.parseWeeklyOff_('Tuna'), null);
  assert.equal(dates.parseWeeklyOff_('T'), null);
  assert.equal(dates.parseWeeklyOff_(3), null);
});

test('hasJoined_ compares date keys and refuses a missing date', () => {
  assert.equal(dates.hasJoined_('2026-12-01', '2026-12-01'), true);
  assert.equal(dates.hasJoined_('2026-12-02', '2026-12-01'), false);
  assert.equal(dates.hasJoined_('', '2026-12-01'), false);
});

test('dateParts_ reads a date key and refuses dates that do not exist', () => {
  assert.deepEqual(dates.dateParts_('2026-12-03'), { year: 2026, month: 12, day: 3, weekday: 'Thu', tab: 'Dec',
    dateKey: '2026-12-03', dayText: 'Thursday 3 December' });
  assert.equal(dates.dateParts_('2028-02-29').weekday, 'Tue');
  for (const bad of ['2026-02-29', '2026-13-01', '2026-00-10', '2026-12-32', '3/12/2026', '2026-12-3', '', null, '2026-12-03 10:00']) {
    assert.equal(dates.dateParts_(bad), null, String(bad));
  }
});

test('a month stays open to the end of the month and three days into the next', () => {
  const open = (rowDate, iso) => dates.isMonthOpen_(dates.dateParts_(rowDate), at(iso));
  assert.equal(open('2026-12-01', '2026-12-31T06:00:00Z'), true);
  assert.equal(open('2026-11-30', '2026-12-03T18:29:59Z'), true);
  assert.equal(open('2026-11-30', '2026-12-03T18:30:00Z'), false);
  assert.equal(open('2026-10-31', '2026-12-01T06:00:00Z'), false);
  assert.equal(open('2025-12-31', '2026-12-31T06:00:00Z'), false);
});

test('the grace days cross the new year', () => {
  const open = (rowDate, iso) => dates.isMonthOpen_(dates.dateParts_(rowDate), at(iso));
  assert.equal(open('2026-12-31', '2027-01-02T06:00:00Z'), true);
  assert.equal(open('2026-12-31', '2027-01-04T06:00:00Z'), false);
  assert.equal(open('2027-01-01', '2026-12-31T06:00:00Z'), false);
});

test('dateRange_ lists every day, month end and new year included, and stops at its limit', () => {
  const keys = (from, to, limit = 40) => dates.dateRange_(dates.dateParts_(from), dates.dateParts_(to), limit).map((day) => day.dateKey);
  assert.deepEqual(keys('2026-11-29', '2026-12-02'), ['2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02']);
  assert.deepEqual(keys('2026-12-31', '2027-01-01'), ['2026-12-31', '2027-01-01']);
  assert.deepEqual(keys('2026-12-03', '2026-12-03'), ['2026-12-03']);
  assert.deepEqual(keys('2026-12-04', '2026-12-03'), []);
  assert.equal(keys('2026-01-01', '2026-12-31', 5).length, 5);
});

test('daysBetween_ counts whole days', () => {
  const between = (from, to) => dates.daysBetween_(dates.dateParts_(from), dates.dateParts_(to));
  assert.deepEqual([between('2026-12-03', '2026-12-03'), between('2026-12-31', '2027-01-07'), between('2026-12-03', '2026-12-01')], [0, 7, -2]);
});

test('lastMonth_ is the last completed month, December in January', () => {
  assert.deepEqual([dates.lastMonth_(at('2026-12-31T18:00:00Z')).dateKey, dates.lastMonth_(at('2026-12-31T18:30:00Z')).dateKey],
    ['2026-11-01', '2026-12-01']);
});

test('monthOfCell_ reads a month however it is written', () => {
  for (const value of ['Nov', 'november', ' NOV 2026 ', 11, '11', 'November-26']) assert.equal(dates.monthOfCell_(value), 11, String(value));
  for (const value of ['', null, 'Total', 13, 0, 'Nova', 'No']) assert.equal(dates.monthOfCell_(value), null, String(value));
});
