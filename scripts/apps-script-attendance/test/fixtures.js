'use strict';

/** Made-up staff and sheets in the shape of the attendance spreadsheet. */

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const TOTALS = ['Days Worked', 'Week-offs Taken', 'Comp-offs Earned', 'Paid Leave Taken', 'Half Days',
  'Absent', 'Unpaid Leave', 'Shop Holidays', 'Payable Days', 'Data Check'];
const MONTH_WIDTH = 43;
const STAFF_ROWS = 10;
const SECRET_SALARY = 987654;

const STAFF = [
  { name: 'Tara Moon', id: 'DEMO-01', joined: '2026-01-05', off: 'Tue', status: 'Active' },
  { name: 'Leo Pearl', id: 'DEMO-02', joined: '2026-03-10', off: 'Wed', status: 'Active' },
  { name: 'Mina Cup', id: 'DEMO-03', joined: '2026-06-01', off: '', status: 'Active' },
];

const SETTINGS = [['Max staff on leave/day', 1], ['Leave notice (days)', 7], ['Leave balance cap (days)', 24], ['Leave earned per month', 1]];

/** Midnight on a date in a zone that is a fixed number of minutes from UTC. */
function midnight(dateKey, offsetMinutes) {
  return new Date(Date.parse(dateKey + 'T00:00:00Z') - offsetMinutes * 60000);
}

function blankRow(width) {
  return Array(width).fill('');
}

function monthGrid(options) {
  const { year = 2026, month, names = STAFF.map((person) => person.name), offs = {}, rowsAbove = 0, colsBefore = 0,
    holidays = {}, maxOnLeave = 1 } = options;
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const row = (cells) => [...blankRow(colsBefore), ...cells, ...blankRow(MONTH_WIDTH)].slice(0, MONTH_WIDTH + colsBefore);
  const numbers = Array.from({ length: 31 }, (_, index) => (index < days ? index + 1 : ''));
  const weekdays = numbers.map((day) => (day === '' ? ''
    : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(Date.UTC(year, month - 1, day)).getUTCDay()]));
  const staff = Array.from({ length: STAFF_ROWS }, (_, index) => {
    const name = names[index] || '';
    const known = STAFF.find((person) => person.name === String(name).trim());
    return row([name, name === '' ? '' : (offs[name] ?? (known ? known.off : ''))]);
  });
  return [
    ...Array.from({ length: rowsAbove }, () => row([])),
    row(['Attendance ' + MONTHS[month - 1]]),
    row(['Year:', year]),
    row(['Month number:', month]),
    row(['Days in month:', days]),
    row(['Max staff on leave/day:', maxOnLeave]),
    row(['Employee', 'Weekly Off', ...numbers, ...TOTALS]),
    row(['Day', '', ...weekdays]),
    row(['Shop holiday', '', ...numbers.map((day) => holidays[day] ?? '')]),
    ...staff,
    row(['Staff on leave']),
    row(['Staff on duty']),
    row(['Codes: P present, W week off, WW worked on week off, L leave, A absent']),
  ];
}

function setupGrid(options = {}) {
  const { staff = STAFF, rowsAbove = 4, colsBefore = 0, offsetMinutes = 330, settings = SETTINGS } = options;
  const pad = (cells) => [...blankRow(colsBefore), ...cells];
  const people = Array.from({ length: STAFF_ROWS }, (_, index) => {
    const person = staff[index];
    if (!person) return pad([index + 1, '', '', '', '', '', '', '']);
    const joined = /^\d{4}-/.test(person.joined) ? midnight(person.joined, offsetMinutes) : person.joined;
    return pad([index + 1, person.name, person.id, joined, person.off, 12, SECRET_SALARY, person.status]);
  });
  return [
    pad(['Setup', '', '', '', '', '', '', '']),
    ...Array.from({ length: rowsAbove }, (_, index) => pad([...(settings[index] || ['Setting ' + (index + 1), index]), '', '', '', '', '', ''])),
    pad(['Sl', 'Employee Name', 'Employee ID', 'Date Joined', 'Weekly Off', 'Opening Leave Balance',
      'Monthly Salary (Rs)', 'Status']),
    ...people,
  ];
}

/** One row per person per month; balances[name] is the closing balance of every month. */
function summaryGrid(options = {}) {
  const { names = STAFF.map((person) => person.name), balances = {} } = options;
  const rows = MONTHS.flatMap((month) => names.map((name) => [month, name, 4, 1, 0, balances[name] ?? 5, 30, SECRET_SALARY]));
  return [['Monthly Summary', '', '', '', '', '', '', ''],
    ['Month', 'Employee', 'Opening Balance', 'Earned', 'Leave Taken', 'Closing Balance', 'Payable Days', 'Salary Payable (Rs)'], ...rows];
}

module.exports = { MONTHS, STAFF, SECRET_SALARY, MONTH_WIDTH, STAFF_ROWS, monthGrid, setupGrid, summaryGrid, midnight };
