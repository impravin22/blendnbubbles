import {
  COMBOS, COMBOS_CHECKED_ON, ORDER_APPS, ORDER_LINKS, PLATFORM_OFFERS, appLink,
} from './offersData';
import { longDate } from './longDate';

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

describe('the Zomato line-up as read from the partner dashboard on 1 January 2027', () => {
  it('runs these three offers', () => {
    expect(zomato.checkedOn).toBe('2027-01-01');
    expect(zomato.offers.map(({ headline, cap, terms }) => [headline, cap, terms])).toEqual([
      ['30% off', 'up to ₹75', 'Everyone, from ₹159, excludes MRP items'],
      ['40% off', 'up to ₹80', 'Your first order, from ₹149, excludes MRP items'],
      ['Free Pudding', undefined, 'Any order above ₹299'],
    ]);
  });

  it('no longer lists the passionfruit discount, which ended on 16 October', () => {
    expect(JSON.stringify(PLATFORM_OFFERS)).not.toMatch(/passionfruit|16 october/i);
  });

  it('no longer lists Free Fries, which Free Pudding replaced', () => {
    expect(JSON.stringify(zomato.offers)).not.toMatch(/Free Fries|z-free-fries/i);
  });
});

describe('the Swiggy line-up as read from the partner portal on 1 January 2027', () => {
  it('runs these three codes', () => {
    expect(swiggy.checkedOn).toBe('2027-01-01');
    expect(swiggy.offers.map(({ code, headline, cap, terms }) => [code, headline, cap, terms])).toEqual([
      ['FLATDEAL', 'Flat ₹50 off', undefined, 'Everyone, above ₹499'],
      ['TRYNEW', '25% off', 'up to ₹65', 'New to us, from ₹179'],
      ['MISSEDYOU', '15% off', 'up to ₹45', 'Been a while, from ₹179, starting 27 December'],
    ]);
  });

  it('carries TRYNEW at 25% capped at ₹65, cut from 30% on 26 December', () => {
    // The 50% version spent ₹2,897 over three months for 29 first orders and
    // zero repeats. If anyone restores a richer first-order deal, this test
    // is the tripwire.
    expect(swiggy.offers.find((o) => o.id === 's-trynew')).toMatchObject({ headline: '25% off', cap: 'up to ₹65' });
  });

  it('no longer lists BUY1GET1 or SWIGGYIT, which are not active', () => {
    expect(JSON.stringify(swiggy.offers)).not.toMatch(/BUY1GET1|SWIGGYIT|Buy 1 Get 1/i);
  });
});

describe('ordering apps', () => {
  it('lists the four apps that bring the shop orders', () => {
    expect(ORDER_APPS.map((app) => app.id)).toEqual(['zomato', 'swiggy', 'ownly', 'toing']);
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
