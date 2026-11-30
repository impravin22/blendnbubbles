import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseItemWiseSalesReport, summariseForDigest } from '../src/petpooja-report.js';
import { billwiseWorkbook, salesWorkbook } from './petpooja-workbooks.js';

const sales = async () => parseItemWiseSalesReport(await salesWorkbook());
const billwise = async () => parseItemWiseSalesReport(await billwiseWorkbook());

test('the sales layout gives its date range, restaurant, grand totals and items', async () => {
  const report = await sales();
  assert.equal(report.template, 'sales');
  assert.equal(report.dateRange, '2026-01-01 to 2026-01-31');
  assert.match(report.restaurantName, /Blend N Bubbles/);
  assert.equal(report.grandTotalQty, 29);
  assert.equal(report.grandTotalRevenue, 3600);
  assert.equal(report.items.length, 5);
});

test('a category carries forward across its rows until Sub Total', async () => {
  const report = await sales();
  const named = (category) => report.items.filter((i) => i.category === category).map((i) => i.name);
  assert.deepEqual(named('Milk Tea'), ['Taiwan Classic Boba', 'Thai Sunset']);
  assert.deepEqual(named('Coffee'), ['Caramel Boba Coffee', 'Cafe Mocha']);
});

test('each category keeps its subtotal', async () => {
  const report = await sales();
  assert.deepEqual(report.categories, [
    { name: 'Milk Tea', qty: 10, total: 1000 },
    { name: 'Coffee', qty: 16, total: 2300 },
    { name: 'Soda', qty: 3, total: 300 },
  ]);
});

test('the summary lists the top items by quantity', async () => {
  const summary = summariseForDigest(await sales(), { topN: 3 });
  assert.deepEqual(summary.topItems.map((i) => [i.name, i.qty]), [
    ['Caramel Boba Coffee', 9], ['Cafe Mocha', 7], ['Taiwan Classic Boba', 6],
  ]);
});

test('the summary orders the top categories by revenue', async () => {
  const summary = summariseForDigest(await sales());
  assert.deepEqual(summary.topCategories.map((c) => c.name), ['Coffee', 'Milk Tea', 'Soda']);
});

test('no report gives no summary', () => {
  assert.equal(summariseForDigest(null), null);
});

test('the nightly bill layout gives its date range, totals and number of bills', async () => {
  const report = await billwise();
  assert.equal(report.template, 'billwise');
  assert.match(report.restaurantName, /Blend N Bubbles/);
  assert.equal(report.dateRange, '2026-01-05 to 2026-01-05');
  assert.equal(report.grandTotalQty, 6);
  assert.equal(report.grandTotalRevenue, 650);
  assert.equal(report.billCount, 4);
});

test('bill lines for one item are added together', async () => {
  const report = await billwise();
  const caramel = report.items.find((i) => i.name === 'Caramel Boba Coffee');
  assert.deepEqual([caramel.qty, caramel.total, caramel.category], [3, 300, 'Coffee']);
});

test('the summary of a bill report counts the bills', async () => {
  assert.equal(summariseForDigest(await billwise()).billCount, 4);
});

test('parseItemWiseSalesReport rejects a template with unexpected headers', async () => {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  const sheet = wb.addWorksheet('Sheet1');
  // Populate rows so row 6 has the wrong headers
  for (let i = 1; i < 6; i++) sheet.addRow([]);
  sheet.addRow(['Foo', 'Bar', 'Baz', 'Qux', 'Quux', 'Corge']);
  sheet.addRow(['Total', null, null, null, 5, 500]);
  const buffer = await wb.xlsx.writeBuffer();
  await assert.rejects(
    () => parseItemWiseSalesReport(buffer),
    /template mismatch/,
  );
});
