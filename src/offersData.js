// ─── BlendNBubbles live delivery-platform offers ─────────────
// Single source of truth for the /offers page and the links on /order.
//
// These mirror what is configured in the Zomato Restaurant Partner dashboard
// and the Swiggy Partner portal. When an offer is created, paused or stopped
// on either platform, update this file and release.
//
// Field notes:
//   headline   the number or phrase that carries the offer (largest type)
//   cap        optional "up to ₹X" qualifier that follows the headline
//   terms      who it is for and the minimum order, in customer words
//   code       Swiggy coupon code; Zomato applies its offers automatically
//   items      optional list of the exact drinks an offer is limited to
//   checkedOn  the day the platform's offers were last read from its dashboard

export const ORDER_LINKS = Object.freeze({
  zomato: 'https://www.zomato.com/kolkata/blend-n-bubbles-barrackpore/order',
  swiggy: 'https://www.swiggy.com/city/kolkata/blend-n-bubbles-barrackpore-rest1401296',
  ownly: 'https://apps.apple.com/in/app/ownly-food-delivery-app/id6747476494',
  ownlyAndroid: 'https://play.google.com/store/apps/details?id=com.ownly.customer',
  toing: 'https://www.toingit.com/',
});

// The apps that bring the shop orders in PetPooja, read on 1 December 2026. Toing
// is Swiggy's app: its orders are counted under Swiggy in PetPooja's order reports.
export const ORDER_APPS = Object.freeze([
  { id: 'zomato', name: 'Zomato', note: 'Offers apply on their own at checkout', action: 'Order on Zomato', link: ORDER_LINKS.zomato },
  { id: 'swiggy', name: 'Swiggy', note: 'Offer codes go in at checkout', action: 'Order on Swiggy', link: ORDER_LINKS.swiggy },
  { id: 'ownly', name: 'Ownly', note: 'Search Blend N Bubbles in the app', action: 'Get Ownly', link: ORDER_LINKS.ownly },
  { id: 'toing', name: 'Toing', note: 'Search Blend N Bubbles in the app', action: 'Get Toing', link: ORDER_LINKS.toing },
]);

/**
 * Ownly is reached through its app, so its link depends on the phone.
 *
 * @param {{id: string, link: string}} app One of ORDER_APPS.
 * @param {string} userAgent The browser's user agent.
 * @returns {string} The link for that phone.
 */
export function appLink(app, userAgent) {
  return app.id === 'ownly' && /android/i.test(userAgent) ? ORDER_LINKS.ownlyAndroid : app.link;
}

// The seven Fruit Teas exactly as Swiggy's item picker lists them. Kept here
// rather than derived from menuData so the offer stays truthful even if the
// menu is reorganised.
export const BOGO_FRUIT_TEAS = Object.freeze([
  'Taiwan Pink Guava Splash',
  'Raw Mango Mist Pop',
  'Tropical Pineapple Pop',
  'Passion Fruit Rush',
  'Orange Ginger Spark',
  'Mango Jade Splash',
  'Kiwi Island Tea',
]);

export const PLATFORM_OFFERS = Object.freeze([
  {
    id: 'zomato',
    name: 'Zomato',
    note: 'Applied at checkout, no code needed',
    link: ORDER_LINKS.zomato,
    checkedOn: '2026-11-30',
    offers: [
      { id: 'z-everyone', headline: '30% off', cap: 'up to ₹75', terms: 'Everyone, from ₹159, excludes MRP items' },
      { id: 'z-first-order', headline: '40% off', cap: 'up to ₹80', terms: 'Your first order, from ₹149, excludes MRP items' },
      { id: 'z-free-nachos', headline: 'Free Loaded Nachos', terms: 'Any order above ₹249' },
    ],
  },
  {
    id: 'swiggy',
    name: 'Swiggy',
    note: 'Copy a code, paste it at checkout',
    link: ORDER_LINKS.swiggy,
    checkedOn: '2026-11-30',
    offers: [
      { id: 's-b1g1', headline: 'Buy 1 Get 1', terms: 'All seven fruit teas', code: 'BUY1GET1', items: BOGO_FRUIT_TEAS },
      { id: 's-trynew', headline: '30% off', cap: 'up to ₹75', terms: 'New to us, from ₹179', code: 'TRYNEW' },
      { id: 's-swiggyit', headline: '15% off', cap: 'up to ₹45', terms: 'Ordering again, from ₹179', code: 'SWIGGYIT' },
      { id: 's-missedyou', headline: '15% off', cap: 'up to ₹45', terms: 'Been a while, from ₹179', code: 'MISSEDYOU' },
    ],
  },
]);

// The same price at the counter, on Zomato and on Swiggy (PetPooja areas, 30 November 2026).
export const COMBOS = Object.freeze([
  { id: 'nachos-boba', name: 'Nachos and boba', price: 299 },
  { id: 'boba-soda', name: 'Boba and soda', price: 329 },
  { id: 'flavoured-boba-soda', name: 'Taro, Thai or vanilla, and soda', price: 329 },
]);

export const COMBOS_CHECKED_ON = '2026-11-30';
