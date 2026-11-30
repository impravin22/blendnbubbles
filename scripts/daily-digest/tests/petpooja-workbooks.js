import ExcelJS from 'exceljs';

// Workbooks in PetPooja's two export layouts, with made-up figures. Real
// exports carry sales and staff names, so they never live in this repository.

const RESTAURANT = 'Blend N Bubbles [Barrackpore Branch]';

/** Category, then [item, quantity, total] rows. */
export const SALES = [
  ['Milk Tea', [['Taiwan Classic Boba', 6, 600], ['Thai Sunset', 4, 400]]],
  ['Coffee', [['Caramel Boba Coffee', 9, 900], ['Cafe Mocha', 7, 1400]]],
  ['Soda', [['Zesty Lemon Twist', 3, 300]]],
];

/** Invoice, category, item, quantity, subtotal. */
export const BILL_LINES = [
  ['101', 'Coffee', 'Caramel Boba Coffee', 1, 100],
  ['101', 'Soda', 'Zesty Lemon Twist', 2, 200],
  ['102', 'Coffee', 'Caramel Boba Coffee', 1, 100],
  ['103', 'Coffee', 'Cafe Mocha', 1, 150],
  ['104', 'Coffee', 'Caramel Boba Coffee', 1, 100],
];

const sum = (rows, column) => rows.reduce((total, row) => total + row[column], 0);

async function toBuffer(rows) {
  const workbook = new ExcelJS.Workbook();
  workbook.addWorksheet('Sheet1').addRows(rows);
  return workbook.xlsx.writeBuffer();
}

/** The "Item Wise: Sales Report" layout: one row per item, grouped by category with Sub Total rows. */
export function salesWorkbook() {
  const all = SALES.flatMap(([, items]) => items);
  const groups = SALES.flatMap(([category, items]) => [
    ...items.map(([item, quantity, total], index) => [index === 0 ? category : '', item, 'code', null, quantity, total]),
    ['Sub Total', null, null, null, sum(items, 1), sum(items, 2)],
  ]);
  return toBuffer([
    ['Date:', '2026-01-01 to 2026-01-31'],
    ['Name:', 'Item Wise: Sales Report'],
    ['Restaurant Name:', RESTAURANT],
    [],
    [],
    ['Category', 'Item', 'Code', 'Sap Code', 'Qty.', 'Total (₹)'],
    ['Total', null, null, null, sum(all, 1), sum(all, 2)],
    ['Min.', null, null, null, 3, 300],
    ['Max.', null, null, null, 9, 1400],
    ['Avg.', null, null, null, 5, 720],
    ...groups,
  ]);
}

/** The nightly "Item Wise Report With Bill No." layout: one row per bill line, with a Total row last. */
export function billwiseWorkbook() {
  return toBuffer([
    ['Date:', '2026-01-05 to 2026-01-05'],
    ['Name:', 'Item Wise Report With Bill No.'],
    ['Restaurant Name:', RESTAURANT],
    [],
    ['Date', 'Timestamp', 'Server Name', 'Table No.', 'Covers', 'Invoice No.', 'hsn_code', 'Category', 'Item', 'Variation', 'Price', 'Qty.', 'Sub Total', 'Discount', 'Tax', 'Final Total'],
    ...BILL_LINES.map(([invoice, category, item, quantity, subtotal]) => [
      '2026-01-05', '2026-01-05 18:00', 'Server', null, 1, invoice, null, category, item, null, subtotal / quantity, quantity, subtotal, 0, 0, subtotal,
    ]),
    ['Total', null, null, null, BILL_LINES.length, null, null, null, null, null, null, sum(BILL_LINES, 3), sum(BILL_LINES, 4), 0, 0, sum(BILL_LINES, 4)],
  ]);
}
