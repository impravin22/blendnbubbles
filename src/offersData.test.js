import {
  BOGO_FRUIT_TEAS, COMBOS, COMBOS_CHECKED_ON, ORDER_APPS, ORDER_LINKS, PLATFORM_OFFERS, appLink,
} from './offersData';
import { longDate } from './longDate';
import { MENU } from './menuData';

const zomato = PLATFORM_OFFERS.find((p) => p.id === 'zomato');
const swiggy = PLATFORM_OFFERS.find((p) => p.id === 'swiggy');
const allOffers = PLATFORM_OFFERS.flatMap((p) => p.offers);

describe('offersData', () => {
  it('covers both platforms that run offers', () => {
    expect(PLATFORM_OFFERS.map((p) => p.id)).toEqual(['zomato', 'swiggy']);
  });

  it('gives every offer a unique id and the fields the page renders', () => {
    expect(new Set(allOffers.map((o) => o.id)).size).toBe(allOffers.length);
    allOffers.forEach((offer) => {
      expect(offer.headline.length).toBeGreaterThan(0);
      expect(offer.terms.length).toBeGreaterThan(0);
    });
  });

  it('only puts coupon codes on Swiggy, since Zomato applies its own', () => {
    zomato.offers.forEach((offer) => expect(offer.code).toBeUndefined());
    swiggy.offers.forEach((offer) => expect(offer.code).toMatch(/^[A-Z0-9]+$/));
  });

  it('dates every platform and the combos, so a stale list is visible', () => {
    [...PLATFORM_OFFERS.map((p) => p.checkedOn), COMBOS_CHECKED_ON].forEach((day) => {
      expect(day).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(Number.isNaN(Date.parse(day))).toBe(false);
    });
  });

  it('points each platform at its own https storefront', () => {
    PLATFORM_OFFERS.forEach(({ id, link }) => expect(link).toMatch(new RegExp(`^https://www\\.${id}\\.com/`)));
  });

  it('prices every combo as a positive number', () => {
    COMBOS.forEach(({ price }) => expect(price).toBeGreaterThan(0));
  });
});

describe('the Zomato line-up as read from the partner dashboard on 30 November 2026', () => {
  it('runs these three offers', () => {
    expect(zomato.checkedOn).toBe('2026-11-30');
    expect(zomato.offers.map(({ headline, cap, terms }) => [headline, cap, terms])).toEqual([
      ['30% off', 'up to ₹75', 'Everyone, from ₹159, excludes MRP items'],
      ['40% off', 'up to ₹80', 'Your first order, from ₹149, excludes MRP items'],
      ['Free Loaded Nachos', undefined, 'Any order above ₹249'],
    ]);
  });

  it('no longer lists the passionfruit discount, which ended on 16 October', () => {
    expect(JSON.stringify(PLATFORM_OFFERS)).not.toMatch(/passionfruit|16 october/i);
  });
});

describe('the Swiggy line-up as read from the partner portal on 30 November 2026', () => {
  it('runs these four codes', () => {
    expect(swiggy.checkedOn).toBe('2026-11-30');
    expect(swiggy.offers.map(({ code, headline, cap, terms }) => [code, headline, cap, terms])).toEqual([
      ['BUY1GET1', 'Buy 1 Get 1', undefined, 'All seven fruit teas'],
      ['TRYNEW', '30% off', 'up to ₹75', 'New to us, from ₹179'],
      ['SWIGGYIT', '15% off', 'up to ₹45', 'Ordering again, from ₹179'],
      ['MISSEDYOU', '15% off', 'up to ₹45', 'Been a while, from ₹179'],
    ]);
  });

  it('carries TRYNEW at 30% capped at ₹75, cut from 50% on 16 September', () => {
    // The 50% version spent ₹2,897 over three months for 29 first orders and
    // zero repeats. If anyone restores it, this test is the tripwire.
    expect(swiggy.offers.find((o) => o.id === 's-trynew')).toMatchObject({ headline: '30% off', cap: 'up to ₹75' });
  });

  it('names seven fruit teas in the Buy 1 Get 1, all of them on the menu', () => {
    const fruitTeas = MENU.find((c) => c.id === 'fruit-tea').items.map((i) => i.name);
    expect(new Set(BOGO_FRUIT_TEAS).size).toBe(7);
    BOGO_FRUIT_TEAS.forEach((tea) => expect(fruitTeas).toContain(tea));
    expect(swiggy.offers[0]).toMatchObject({ code: 'BUY1GET1', items: BOGO_FRUIT_TEAS });
  });
});

describe('ordering apps', () => {
  it('lists the three apps PetPooja has mapped to the shop, and not Toing', () => {
    expect(ORDER_APPS.map((app) => app.id)).toEqual(['zomato', 'swiggy', 'ownly']);
    ORDER_APPS.forEach(({ id, link }) => {
      expect(link).toBe(ORDER_LINKS[id]);
      expect(link).toMatch(/^https:\/\//);
    });
  });
});

test.each([
  ['ownly', 'Mozilla/5.0 (Linux; Android 14)', ORDER_LINKS.ownlyAndroid],
  ['ownly', 'Mozilla/5.0 (iPhone)', ORDER_LINKS.ownly],
  ['zomato', 'Mozilla/5.0 (Linux; Android 14)', ORDER_LINKS.zomato],
])('%s on %s opens %s', (id, userAgent, expected) => {
  expect(appLink(ORDER_APPS.find((app) => app.id === id), userAgent)).toBe(expected);
});

test.each([['2026-11-30', '30 November 2026'], ['2026-09-21', '21 September 2026'], ['2026-01-01', '1 January 2026'], ['', ''], ['soon', 'soon']])(
  'writes %s as %s', (iso, expected) => expect(longDate(iso)).toBe(expected),
);
