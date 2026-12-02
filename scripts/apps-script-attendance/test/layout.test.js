'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const layout = require('../Layout.js');
const { monthGrid, setupGrid, summaryGrid } = require('./fixtures.js');

const today = { year: 2026, month: 12, day: 1, tab: 'Dec' };
const HEADER_ROW = 5;

test('masterColumns_ finds the five columns it may read and never the salary', () => {
  const header = setupGrid()[5];
  const columns = layout.masterColumns_(header);
  assert.deepEqual(columns, { name: 1, id: 2, joined: 3, weeklyOff: 4, status: 7 });
  assert.equal(Object.values(columns).includes(6), false);
});

test('masterColumns_ ignores case and spacing and refuses a missing or doubled header', () => {
  assert.ok(layout.masterColumns_([' employee  name', 'EMPLOYEE ID', 'Date joined', 'Weekly off', 'status ']));
  assert.equal(layout.masterColumns_(['Employee Name', 'Employee ID', 'Date Joined', 'Weekly Off']), null);
  assert.equal(layout.masterColumns_(['Employee Name', 'Employee ID', 'Date Joined', 'Weekly Off', 'Status', 'Status']), null);
});

test('columnRuns_ groups neighbours and never spans a column that was not asked for', () => {
  assert.deepEqual(layout.columnRuns_([1, 2, 3, 4, 7]), [{ first: 1, count: 4 }, { first: 7, count: 1 }]);
  assert.deepEqual(layout.columnRuns_([7, 2]), [{ first: 2, count: 1 }, { first: 7, count: 1 }]);
  assert.deepEqual(layout.columnRuns_([]), []);
});

test('findMonthLayout_ finds the header, the day columns and the staff rows', () => {
  const found = layout.findMonthLayout_(monthGrid({ month: 12 }), today);
  assert.equal(found.problem, undefined);
  assert.equal(found.headerRow, HEADER_ROW);
  assert.equal(found.dayColumns[1], 2);
  assert.equal(found.dayColumns[31], 32);
  assert.deepEqual(found.staffRows.map((row) => row.name), ['Tara Moon', 'Leo Pearl', 'Mina Cup']);
});

test('findMonthLayout_ copes with rows above and columns before', () => {
  const found = layout.findMonthLayout_(monthGrid({ month: 12, rowsAbove: 3, colsBefore: 2 }), today);
  assert.equal(found.headerRow, HEADER_ROW + 3);
  assert.equal(found.dayColumns[1], 4);
  assert.equal(found.staffRows[0].row, HEADER_ROW + 3 + 3);
});

test('findMonthLayout_ accepts numbers typed as text', () => {
  const grid = monthGrid({ month: 12 }).map((row) => row.map((cell) => (typeof cell === 'number' ? String(cell) : cell)));
  assert.equal(layout.findMonthLayout_(grid, today).dayColumns[1], 2);
});

test('findMonthLayout_ refuses the wrong year and the wrong month', () => {
  assert.equal(layout.findMonthLayout_(monthGrid({ year: 2025, month: 12 }), today).problem, 'year_mismatch');
  assert.equal(layout.findMonthLayout_(monthGrid({ month: 11 }), today).problem, 'month_mismatch');
});

test('findMonthLayout_ refuses a blank year, a blank month or no such rows', () => {
  for (const [row, problem] of [[1, 'year_mismatch'], [2, 'month_mismatch']]) {
    const blanked = monthGrid({ month: 12 });
    blanked[row][1] = '';
    assert.equal(layout.findMonthLayout_(blanked, today).problem, problem);
    const gone = monthGrid({ month: 12 });
    gone[row][0] = '';
    assert.equal(layout.findMonthLayout_(gone, today).problem, problem);
  }
});

test('findMonthLayout_ refuses a missing header and a missing or doubled day', () => {
  const noHeader = monthGrid({ month: 12 });
  noHeader[HEADER_ROW][0] = 'Person';
  assert.equal(layout.findMonthLayout_(noHeader, today).problem, 'header_missing');
  const november = { year: 2026, month: 11, day: 31, tab: 'Nov' };
  assert.equal(layout.findMonthLayout_(monthGrid({ month: 11 }), november).problem, 'day_missing');
  const doubled = monthGrid({ month: 12 });
  doubled[HEADER_ROW][10] = 1;
  assert.equal(layout.findMonthLayout_(doubled, today).problem, 'day_missing');
});

test('findMonthLayout_ never takes a total column for a day', () => {
  const grid = monthGrid({ month: 12 });
  grid[HEADER_ROW][2] = '';
  grid[HEADER_ROW][40] = 1;
  assert.equal(layout.findMonthLayout_(grid, today).problem, 'day_missing');
});

test('findMonthLayout_ on an empty tab says the header is missing', () => {
  assert.equal(layout.findMonthLayout_([['']], today).problem, 'header_missing');
});

test('findStaffRow_ matches the exact trimmed name once', () => {
  const found = layout.findMonthLayout_(monthGrid({ month: 12, names: [' Tara Moon ', 'Leo Pearl'] }), today);
  assert.equal(layout.findStaffRow_(found, 'Tara Moon').row, HEADER_ROW + 3);
  assert.equal(layout.findStaffRow_(found, 'tara moon').problem, 'name_missing');
  assert.equal(layout.findStaffRow_(found, 'Tara').problem, 'name_missing');
  assert.equal(layout.findStaffRow_(found, '').problem, 'name_missing');
});

test('findStaffRow_ refuses a name that appears twice', () => {
  const found = layout.findMonthLayout_(monthGrid({ month: 12, names: ['Tara Moon', 'Leo Pearl', 'Tara Moon'] }), today);
  assert.equal(layout.findStaffRow_(found, 'Tara Moon').problem, 'name_twice');
});

test('the Day, Shop holiday and footer rows are never staff', () => {
  const found = layout.findMonthLayout_(monthGrid({ month: 12 }), today);
  for (const label of ['Day', 'Shop holiday', 'Staff on leave', 'Staff on duty']) {
    assert.equal(layout.findStaffRow_(found, label).problem, 'name_missing', label);
  }
});

test('countFilledAfter_ counts only staff cells after the given day, and not leave marked ahead', () => {
  const grid = monthGrid({ month: 12 });
  const found = layout.findMonthLayout_(grid, today);
  grid[HEADER_ROW + 3][2] = 'P';
  grid[HEADER_ROW + 3][3] = 'P';
  grid[HEADER_ROW + 4][32] = 'A';
  grid[HEADER_ROW + 4][31] = 'L';
  grid[HEADER_ROW + 4][30] = 'HD';
  grid[HEADER_ROW + 3][35] = 4;
  grid[HEADER_ROW + 2][6] = 'H';
  assert.equal(layout.countFilledAfter_(grid, found, 1), 2);
  assert.equal(layout.countFilledAfter_(grid, found, 0), 3);
  assert.equal(layout.countFilledAfter_(grid, found, 31), 0);
});

test('the Shop holiday row and the leave maximum are found', () => {
  const grid = monthGrid({ month: 12, holidays: { 25: 'H' } });
  const found = layout.findMonthLayout_(grid, today);
  assert.equal(found.maxOnLeave, 1);
  assert.equal(layout.isHoliday_(grid, found, 25), true);
  assert.equal(layout.isHoliday_(grid, found, 24), false);
});

test('a holiday cell counts whatever it says, but not when it says no', () => {
  for (const [value, expected] of [['H', true], ['Holi', true], [true, true], [1, true], ['', false], [' ', false], [false, false],
    [0, false], ['no', false], ['FALSE', false]]) {
    const grid = monthGrid({ month: 12, holidays: { 1: value } });
    assert.equal(layout.isHoliday_(grid, layout.findMonthLayout_(grid, today), 1), expected, String(value));
  }
});

test('without a Shop holiday row or a maximum there are no holidays and the maximum is unknown', () => {
  const grid = monthGrid({ month: 12, holidays: { 1: 'H' } });
  grid[4][0] = '';
  grid[HEADER_ROW + 2][0] = '';
  const found = layout.findMonthLayout_(grid, today);
  assert.equal(found.maxOnLeave, null);
  assert.equal(layout.isHoliday_(grid, found, 1), false);
});

test('findSettings_ reads the notice rule and the cap above the staff table', () => {
  const rows = setupGrid().slice(0, 5);
  assert.deepEqual(layout.findSettings_(rows), { noticeDays: 7, leaveCap: 24 });
  assert.deepEqual(layout.findSettings_([]), { noticeDays: null, leaveCap: null });
  assert.deepEqual(layout.findSettings_([['Notice (days)', 'soon'], ['Escape hatch', 3], ['Leave cap', 12], ['Maximum balance', 24]]),
    { noticeDays: null, leaveCap: null });
});

test('summaryColumns_ finds the three columns it may read in the Monthly Summary', () => {
  assert.deepEqual(layout.summaryColumns_(summaryGrid()[1]), { month: 0, name: 1, closing: 5 });
  assert.equal(layout.summaryColumns_(['Month', 'Employee']), null);
  assert.equal(layout.summaryColumns_(['Month', 'Employee', 'Closing Balance', 'Closing Balance']), null);
  assert.ok(layout.summaryColumns_(['month', 'Employee Name', 'closing  balance']));
});

test('columnLetter_ names columns the way the sheet does', () => {
  assert.deepEqual([1, 26, 27, 43].map(layout.columnLetter_), ['A', 'Z', 'AA', 'AQ']);
});
