/**
 * Opening hours are repeated in the SEO shell (public/index.html: structured
 * data, answers and the text for visitors without scripting). These tests
 * guard every occurrence against drift and against malformed structured data,
 * which would silently break Google rich results.
 *
 * The shop opens every day from 12:00 to 22:00.
 */
import fs from 'fs';
import path from 'path';
import {
  CLOSING_HOUR, HOURS_LABEL, OPENING_HOUR, openStatus,
} from './openingHours';

const HTML = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const blocks = [...HTML.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((match) => JSON.parse(match[1]));

describe('public/index.html', () => {
  test('structured data gives one set of hours for all seven days', () => {
    const { openingHoursSpecification } = blocks.find((block) => block.openingHoursSpecification);
    expect(openingHoursSpecification).toHaveLength(1);
    expect(openingHoursSpecification[0]).toMatchObject({
      dayOfWeek: DAYS, opens: `${OPENING_HOUR}:00`, closes: `${CLOSING_HOUR}:00`,
    });
  });

  test.each([
    'is open every day from 12:00 PM to 10:00 PM',
    'Open every day from 12:00 PM to 10:00 PM',
    'Open every day, 12:00 PM to 10:00 PM',
    'Every day, 12:00 PM to 10:00 PM',
  ])('says "%s"', (text) => expect(HTML).toContain(text));

  test('no earlier hours remain', () => {
    expect(HTML).not.toMatch(/4:00 PM|16:00|11:00|9:00 PM|21:00|Tuesday to Sunday/);
  });
});

describe('src/openingHours.js', () => {
  // Times are UTC; Kolkata is 5 h 30 min ahead. 30 November 2026 is a Monday.
  test.each([
    ['2026-11-30T06:29:00Z', 'Opens at 12 noon today'],
    ['2026-11-30T06:30:00Z', 'Open now, until 10 pm'],
    ['2026-11-30T16:29:00Z', 'Open now, until 10 pm'],
    ['2026-11-30T16:30:00Z', 'Opens at 12 noon tomorrow'],
    ['2026-11-30T18:30:00Z', 'Opens at 12 noon today'],
    ['2026-12-06T08:00:00Z', 'Open now, until 10 pm'],
  ])('at %s it says "%s"', (moment, expected) => expect(openStatus(new Date(moment))).toBe(expected));

  test('the label agrees with the hours', () => {
    expect([OPENING_HOUR, CLOSING_HOUR, HOURS_LABEL]).toEqual([12, 22, '12 noon to 10 pm']);
  });
});
