/**
 * Opening-hours consistency tests.
 *
 * Business hours are duplicated across the SEO shell (public/index.html:
 * JSON-LD structured data + FAQ answers + the visible "Visit" section) and the
 * pages (src/openingHours.js). These tests guard every occurrence
 * against accidental drift and against malformed JSON-LD, which would silently
 * break Google rich results without any visible error.
 *
 * Canonical hours: Tuesday-Sunday 12:00-22:00, Monday 16:00-22:00.
 */
import fs from 'fs';
import path from 'path';
import {
  CLOSING_HOUR, WEEK, hoursLabel, openStatus, openingHour,
} from './openingHours';

const INDEX_HTML = fs.readFileSync(
  path.join(__dirname, '..', 'public', 'index.html'),
  'utf8',
);

/** Extract and parse every <script type="application/ld+json"> block. */
function parseJsonLdBlocks(html) {
  const blocks = [];
  const re =
    /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match;
  while ((match = re.exec(html)) !== null) {
    blocks.push(JSON.parse(match[1]));
  }
  return blocks;
}

/** The opening-hours array from whichever JSON-LD block declares it. */
function openingHoursSpecs(blocks) {
  const spec = blocks
    .map((block) => block.openingHoursSpecification)
    .find((value) => Array.isArray(value));
  if (!spec) {
    throw new Error(
      'No array-valued openingHoursSpecification found in any JSON-LD block',
    );
  }
  return spec;
}

describe('public/index.html JSON-LD structured data', () => {
  let blocks;

  beforeAll(() => {
    blocks = parseJsonLdBlocks(INDEX_HTML);
  });

  test('every JSON-LD block is valid JSON', () => {
    // parseJsonLdBlocks runs JSON.parse in beforeAll and throws on malformed
    // JSON, which would fail this whole suite at setup. Reaching this point
    // means every block parsed; assert each is a usable object for clarity.
    expect(blocks.length).toBeGreaterThan(0);
    blocks.forEach((block) => {
      expect(typeof block).toBe('object');
      expect(block).not.toBeNull();
    });
  });

  test('LocalBusiness exposes exactly two opening-hours specifications', () => {
    const specs = openingHoursSpecs(blocks);
    expect(specs).toBeDefined();
    expect(specs).toHaveLength(2);
  });

  test('Tuesday-Sunday specification is 12:00-22:00 and excludes Monday', () => {
    const weekday = openingHoursSpecs(blocks).find((spec) =>
      spec.dayOfWeek.includes('Tuesday'),
    );
    expect(weekday).toMatchObject({ opens: '12:00', closes: '22:00' });
    expect(weekday.dayOfWeek).toEqual([
      'Tuesday',
      'Wednesday',
      'Thursday',
      'Friday',
      'Saturday',
      'Sunday',
    ]);
    expect(weekday.dayOfWeek).not.toContain('Monday');
  });

  test('Monday specification is 16:00-22:00', () => {
    const monday = openingHoursSpecs(blocks).find((spec) =>
      spec.dayOfWeek.includes('Monday'),
    );
    expect(monday).toMatchObject({ opens: '16:00', closes: '22:00' });
    expect(monday.dayOfWeek).toEqual(['Monday']);
  });

  test('no stale 11:00/21:00 times remain in structured data', () => {
    const serialised = JSON.stringify(openingHoursSpecs(blocks));
    expect(serialised).not.toContain('11:00');
    expect(serialised).not.toContain('21:00');
  });
});

describe('public/index.html human-readable copy', () => {
  test('visible Hours paragraph shows the new split hours', () => {
    expect(INDEX_HTML).toContain(
      'Tuesday to Sunday, 12:00 PM to 10:00 PM; Monday, 4:00 PM to 10:00 PM',
    );
  });

  test('detailed FAQ answer reflects the new split hours', () => {
    expect(INDEX_HTML).toContain(
      'open Tuesday to Sunday from 12:00 PM to 10:00 PM, and Monday from 4:00 PM to 10:00 PM',
    );
  });

  test('boba-store FAQ answer reflects the new split hours', () => {
    expect(INDEX_HTML).toContain(
      'Open Tuesday to Sunday from 12:00 PM to 10:00 PM, and Monday from 4:00 PM to 10:00 PM',
    );
  });

  test('WebPage description (Google snippet) reflects the new split hours', () => {
    // Phrased without "from" and without the comma after Sunday, so this
    // substring targets only the WebPage description, not the FAQ answers.
    expect(INDEX_HTML).toContain(
      'Open Tuesday to Sunday 12:00 PM to 10:00 PM, and Monday 4:00 PM to 10:00 PM',
    );
  });

  test('no stale "11:00 AM" / "9:00 PM" / "11 AM to 9 PM" copy remains', () => {
    expect(INDEX_HTML).not.toContain('11:00 AM');
    expect(INDEX_HTML).not.toContain('9:00 PM');
    expect(INDEX_HTML).not.toContain('11 AM to 9 PM');
  });
});

describe('src/openingHours.js', () => {
  // 30 November 2026 is a Monday. Times below are UTC; Kolkata is 5 h 30 min ahead.
  test.each([
    ['2026-11-30T10:29:00Z', 'Opens at 4 pm today'],
    ['2026-11-30T10:30:00Z', 'Open now, until 10 pm'],
    ['2026-11-30T16:29:00Z', 'Open now, until 10 pm'],
    ['2026-11-30T16:30:00Z', 'Opens at 12 noon tomorrow'],
    ['2026-12-01T06:29:00Z', 'Opens at 12 noon today'],
    ['2026-12-01T06:30:00Z', 'Open now, until 10 pm'],
    ['2026-12-06T16:30:00Z', 'Opens at 4 pm tomorrow'],
    ['2026-11-30T18:30:00Z', 'Opens at 12 noon today'],
  ])('at %s it says "%s"', (moment, expected) => {
    expect(openStatus(new Date(moment))).toBe(expected);
  });

  test('lists every day once, with Monday opening late', () => {
    expect(WEEK.map(({ day }) => day).sort()).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(hoursLabel(1)).toBe('4 pm to 10 pm');
    WEEK.filter(({ day }) => day !== 1).forEach(({ day }) => expect(hoursLabel(day)).toBe('12 noon to 10 pm'));
  });

  test('agrees with the hours search engines are given', () => {
    const specs = openingHoursSpecs(parseJsonLdBlocks(INDEX_HTML));
    WEEK.forEach(({ day, name }) => {
      const spec = specs.find(({ dayOfWeek }) => dayOfWeek.includes(name));
      expect(spec).toMatchObject({ opens: `${openingHour(day)}:00`, closes: `${CLOSING_HOUR}:00` });
    });
  });
});
