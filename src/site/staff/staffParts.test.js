import fs from 'fs';
import path from 'path';
import { SHOP_POSITION } from '../../config';
import { dayAfter, shopToday } from './PartnerDay';
import { forgetPhone, readPhone, savePhone } from './phoneStore';
import { distanceFromShop, metresBetween } from './shopDistance';
import { dateText, kindText, MARKS, refusalText, spanText, warningText, whereText } from './staffText';

const PHONE = { token: 'ab'.repeat(32), role: 'staff', name: 'Tara Moon' };

afterEach(() => {
  jest.restoreAllMocks();
  window.localStorage.clear();
});

describe('the phone', () => {
  test('is remembered and forgotten, without its PIN', () => {
    expect(readPhone()).toBeNull();
    expect(savePhone({ ...PHONE, pin: '4821' })).toBe(true);
    expect(readPhone()).toEqual(PHONE);
    expect(JSON.stringify({ ...window.localStorage })).not.toContain('4821');
    forgetPhone();
    expect(readPhone()).toBeNull();
  });

  test.each(['not json', '{}', JSON.stringify({ ...PHONE, token: 'short' }), JSON.stringify({ ...PHONE, role: 'owner' }), JSON.stringify({ ...PHONE, name: 5 })])('ignores what is not whole: %s', (kept) => {
    window.localStorage.setItem('bnb-staff-phone', kept);
    expect(readPhone()).toBeNull();
  });

  test('copes with blocked storage', () => {
    ['getItem', 'setItem', 'removeItem'].forEach((name) => jest.spyOn(Storage.prototype, name).mockImplementation(() => { throw new Error('blocked'); }));
    expect(readPhone()).toBeNull();
    expect(savePhone(PHONE)).toBe(false);
    expect(() => forgetPhone()).not.toThrow();
  });
});

describe('the distance', () => {
  const at = (coords) => ({ getCurrentPosition: (found) => found({ coords }) });

  test('is measured from the place search engines are given', () => {
    const html = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'public', 'index.html'), 'utf8');
    expect(html).toContain(`<meta name="geo.position" content="${SHOP_POSITION.latitude};${SHOP_POSITION.longitude}" />`);
  });

  test('is right to a metre or so', async () => {
    expect(metresBetween(SHOP_POSITION, SHOP_POSITION)).toBe(0);
    // A thousandth of a degree of latitude is about 111 metres.
    expect(await distanceFromShop(at({ ...SHOP_POSITION, latitude: SHOP_POSITION.latitude + 0.001 }))).toBe(111);
  });

  test.each([
    ['refused', { getCurrentPosition: (found, failed) => failed(new Error('denied')) }],
    ['nonsense', at({ latitude: NaN, longitude: 88 })],
    ['not there', null],
  ])('is nothing when the location is %s', async (title, geolocation) => {
    expect(await distanceFromShop(geolocation)).toBeNull();
  });

  test('is nothing when the phone never answers', async () => {
    jest.useFakeTimers();
    const asked = distanceFromShop({ getCurrentPosition: () => {} });
    jest.advanceTimersByTime(16000);
    expect(await asked).toBeNull();
    jest.useRealTimers();
  });
});

describe('the words', () => {
  test('dates, spans and places', () => {
    expect(dateText('2026-12-03')).toBe('Thu 3 Dec');
    expect(dateText('nonsense')).toBe('nonsense');
    expect(spanText('2026-12-03', '2026-12-03')).toBe('Thu 3 Dec');
    expect(spanText('2026-12-03', '2026-12-05')).toBe('Thu 3 Dec to Sat 5 Dec');
    expect(whereText('at shop', 20)).toBe('at the shop');
    expect(whereText('away', 340)).toBe('340 m away');
    expect(whereText('away', 2310)).toBe('2.3 km away');
    expect(whereText('unknown', '')).toBe('no location');
    expect(kindText('worked_off')).toBe('Worked on weekly off');
  });

  test('refusals say what to do next', () => {
    expect(refusalText({ code: 'wrong_pin', triesLeft: 1 })).toBe('Wrong PIN. 1 try left.');
    expect(refusalText({ code: 'wrong_pin', triesLeft: 4 })).toBe('Wrong PIN. 4 tries left.');
    expect(refusalText({ code: 'locked', untilText: '1:30 pm' })).toBe('Too many wrong PINs. Try again after 1:30 pm.');
    expect(refusalText({ code: 'already_marked', mark: 'L' })).toBe('Already marked Paid leave.');
    expect(refusalText({ code: 'conflict', dates: [{ date: '2026-12-03', mark: 'A' }] })).toBe('Already marked: Thu 3 Dec Absent.');
    expect(refusalText({ code: 'sheet_problem', message: 'The tab is missing.' })).toBe('The tab is missing.');
    expect(refusalText({ code: 'something new' })).toBe('That did not work. Try again.');
  });

  test('warnings', () => {
    expect(warningText({ kind: 'others_off', date: '2026-12-03', count: 1 })).toBe('Someone is already off on Thu 3 Dec.');
    expect(warningText({ kind: 'short_notice', days: 2, rule: 7 })).toBe('Asked 2 days ahead; the rule is 7 days.');
    expect(warningText({ kind: 'low_balance', balance: 1, days: 3 })).toBe('Balance is 1 day, this takes 3 days.');
  });

  test('the eight codes of the sheet', () => {
    expect(Object.keys(MARKS)).toEqual(['P', 'HD', 'W', 'WW', 'H', 'L', 'UL', 'A']);
  });
});

test('the shop\'s day turns over in Kolkata, and days step over a month end', () => {
  expect(shopToday(new Date('2026-12-01T18:29:00Z'))).toBe('2026-12-01');
  expect(shopToday(new Date('2026-12-01T18:31:00Z'))).toBe('2026-12-02');
  expect(dayAfter('2026-12-31', 1)).toBe('2027-01-01');
  expect(dayAfter('2026-12-01', -1)).toBe('2026-11-30');
});
