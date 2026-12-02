'use strict';

/** In-memory spreadsheets that record every read and write. */

const DATE_TEXT = /^\d{4}-\d{2}-\d{2}( \d{2}:\d{2}:\d{2})?$/;

class FakeRange {
  constructor(sheet, row, column, rows, columns) {
    Object.assign(this, { sheet, row, column, rows, columns });
  }

  record(type) {
    const { world, name, book } = this.sheet;
    world.ops.push({ type, book: book.id, sheet: name, row: this.row, column: this.column, rows: this.rows,
      columns: this.columns, locked: world.lockHeld });
    const hook = world.hooks[type];
    if (hook) hook(this);
  }

  map(read) {
    return Array.from({ length: this.rows }, (_, r) => Array.from({ length: this.columns },
      (__, c) => read(this.row + r, this.column + c)));
  }

  getRow() { return this.row; }
  getColumn() { return this.column; }
  getValues() { this.record('read'); return this.map((r, c) => this.sheet.value(r, c)); }
  getValue() { this.record('read'); return this.sheet.value(this.row, this.column); }
  getFormula() { this.record('formula'); return this.sheet.formula(this.row, this.column); }
  getFormulas() { this.record('formula'); return this.map((r, c) => this.sheet.formula(r, c)); }
  setValue(value) { this.record('write'); this.sheet.put(this.row, this.column, value); return this; }
  setValues(rows) {
    this.record('write');
    if (this.sheet.world.failures.log && this.sheet.book.id === this.sheet.world.logId) throw new Error('Service error: Spreadsheets');
    if (this.row + this.rows - 1 > this.sheet.maxRows) throw new Error('Those rows are out of bounds.');
    rows.forEach((cells, r) => cells.forEach((value, c) => this.sheet.put(this.row + r, this.column + c, value)));
    return this;
  }
  setNumberFormat(format) { this.record('write'); this.sheet.formats.push({ range: this, format }); return this; }
  setFontWeight() { this.record('write'); return this; }
}

class FakeSheet {
  constructor(book, name, grid) {
    Object.assign(this, { book, name, world: book.world, formulas: {}, formats: [], allowed: null, maxRows: 1000 });
    this.grid = grid.map((row) => row.slice());
  }

  value(row, column) { return this.grid[row - 1]?.[column - 1] ?? ''; }
  formula(row, column) { return this.formulas[row + ',' + column] ?? ''; }
  isText(row, column) {
    return this.formats.some(({ range, format }) => format === '@' && row >= range.row && column >= range.column &&
      row < range.row + range.rows && column < range.column + range.columns);
  }

  put(row, column, value) {
    if (this.allowed && this.allowed(row, column) && !this.allowed(row, column).includes(value)) {
      throw new Error('The data you entered violates the data validation rules set on this cell.');
    }
    while (this.grid.length < row) this.grid.push([]);
    this.grid[row - 1][column - 1] = this.coerce(row, column, value);
  }

  coerce(row, column, value) {
    if (typeof value !== 'string' || this.isText(row, column)) return value;
    if (value.startsWith('=') || /^[+@-]./.test(value)) {
      this.formulas[row + ',' + column] = value;
      return '#EVALUATED';
    }
    if (value.startsWith("'")) return value.slice(1);
    if (DATE_TEXT.test(value)) return new Date(value.replace(' ', 'T').padEnd(19, 'T00:00:00') + this.book.offsetText);
    return /^\d+$/.test(value) ? Number(value) : value;
  }

  getName() { return this.name; }
  setName(name) { this.name = name; return this; }
  getLastRow() {
    for (let row = this.grid.length; row > 0; row -= 1) {
      if (this.grid[row - 1].some((cell) => cell !== '' && cell !== undefined)) return row;
    }
    return 0;
  }
  getLastColumn() { return Math.max(0, ...this.grid.map((row) => row.length)); }
  getParent() { return this.book; }
  getMaxRows() { return this.maxRows; }
  insertRowsAfter(row, count) { this.maxRows += count; this.getRange(row, 1).record('write'); return this; }
  getRange(row, column, rows = 1, columns = 1) {
    if (row < 1 || column < 1 || rows < 1 || columns < 1) throw new Error('The coordinates of the range are invalid.');
    return new FakeRange(this, row, column, rows, columns);
  }
  getDataRange() { return this.getRange(1, 1, Math.max(1, this.getLastRow()), Math.max(1, this.getLastColumn())); }
  setFrozenRows() { this.getRange(1, 1).record('write'); return this; }
  createTextFinder(text) {
    const wanted = text.toLowerCase();
    return {
      findAll: () => this.grid.flatMap((row, r) => row.flatMap((cell, c) => (
        String(cell).toLowerCase().includes(wanted) ? [new FakeRange(this, r + 1, c + 1, 1, 1)] : []))),
    };
  }
}

class FakeBook {
  constructor(world, id, grids, zone = { name: 'Asia/Kolkata', offsetText: '+05:30' }) {
    Object.assign(this, { world, id, zoneName: zone.name, offsetText: zone.offsetText });
    this.sheets = Object.entries(grids).map(([name, grid]) => new FakeSheet(this, name, grid));
  }
  getId() { return this.id; }
  getUrl() { return 'https://sheets.example/' + this.id; }
  getSheetByName(name) { return this.sheets.find((sheet) => sheet.name === name) ?? null; }
  insertSheet(name) {
    const sheet = new FakeSheet(this, name, []);
    this.sheets.push(sheet);
    this.world.ops.push({ type: 'write', book: this.id });
    return sheet;
  }
  getSheets() { return this.sheets; }
  getSpreadsheetTimeZone() { return this.zoneName; }
  setSpreadsheetTimeZone(name) { this.zoneName = name; this.world.ops.push({ type: 'write', book: this.id }); return this; }
}

module.exports = { FakeBook, FakeSheet, FakeRange };
