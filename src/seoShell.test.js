/**
 * public/index.html repeats the menu and the founding story for search
 * engines and for visitors without scripting. These tests stop the copy there
 * drifting from the pages.
 */
import fs from 'fs';
import path from 'path';
import {
  DRINK_CATEGORIES, DRINK_COUNT, LIMITED_EDITION, TOPPINGS,
} from './menuData';

const PUBLIC = path.join(__dirname, '..', 'public');
const HTML = fs.readFileSync(path.join(PUBLIC, 'index.html'), 'utf8');
const blocks = [...HTML.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((match) => JSON.parse(match[1]));
const restaurant = blocks.find((block) => block['@type'] === 'Restaurant');

const pricesOf = ({ hot, cold, price }) => [hot, cold, price].filter((value) => value != null);
const drinks = [...DRINK_CATEGORIES.flatMap((category) => category.items), ...LIMITED_EDITION];

test('structured data lists every drink at its menu price, and nothing else', () => {
  const listed = restaurant.hasMenu.hasMenuSection.flatMap((section) => section.hasMenuItem);
  expect(listed).toHaveLength(DRINK_COUNT);
  drinks.forEach((drink) => {
    const { offers } = listed.find(({ name }) => name === drink.name);
    const prices = pricesOf(drink);
    const given = offers.price ? [Number(offers.price)] : [Number(offers.lowPrice), Number(offers.highPrice)];
    expect(given).toEqual([...new Set([Math.min(...prices), Math.max(...prices)])]);
  });
});

test('price range matches the cheapest and dearest drink', () => {
  const all = drinks.flatMap(pricesOf);
  expect(restaurant.priceRange).toBe(`₹${Math.min(...all)} - ₹${Math.max(...all)}`);
});

test('the answers give the real number of drinks and toppings', () => {
  expect(HTML).toContain(`${DRINK_COUNT} drinks: `);
  expect(HTML).toContain(`${TOPPINGS.length} toppings.`);
});

test('every topping is priced for visitors without scripting', () => {
  TOPPINGS.forEach(({ name, price }) => expect(HTML).toContain(`${name} ₹${price}`));
});

test('the founding story stays factual: no students, hardship or self-praise', () => {
  expect(HTML).not.toMatch(/student|master's degree|developer|homesick|money|widely regarded|\bbest\b|premier/i);
  expect(HTML).toContain('started by three Indians living in Taiwan and a friend in Kolkata');
});

test('sets the theme before first paint with the keys the app uses', () => {
  expect(HTML).toContain("localStorage.getItem('bnb-theme')");
  expect(HTML.indexOf('data-theme')).toBeLessThan(HTML.indexOf('rel="stylesheet"'));
});

test('every icon, share image and app icon it names exists', () => {
  const names = [...HTML.matchAll(/(?:%PUBLIC_URL%|https:\/\/blendnbubbles\.com)\/([\w-]+\.(?:svg|png|json))/g)].map((match) => match[1]);
  expect(names.length).toBeGreaterThan(3);
  names.forEach((name) => expect(fs.existsSync(path.join(PUBLIC, name))).toBe(true));
  ['zomato', 'swiggy', 'ownly', 'toing'].forEach((app) => expect(fs.existsSync(path.join(PUBLIC, 'apps', `${app}.webp`))).toBe(true));
});

test('the build publishes a page for every public route', () => {
  const { scripts } = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
  ['menu', 'order', 'offers', 'loyalty', 'new-town', 'story', 'events', 'visit', 'stores', 'stores/barrackpore', 'stores/new-town', 'boba-catcher', 'play', 'partners', 'nail'].forEach((route) => {
    expect(scripts.postbuild).toContain(`cp index.html ${route}/index.html`);
    expect(scripts.postbuild).toMatch(new RegExp(`mkdir -p [^&]*\\b${route}\\b`));
  });
  expect(scripts.postbuild).not.toMatch(/reports/);
});

describe('search engines are sent to pages that exist', () => {
  const PAGES = ['', '/menu', '/order', '/offers', '/loyalty', '/stores', '/stores/barrackpore', '/stores/new-town', '/story', '/events', '/boba-catcher'];
  const pathOf = (url) => new URL(url).pathname.replace(/\/$/, '');

  test('the sitemap lists every public page and nothing that has moved', () => {
    const sitemap = fs.readFileSync(path.join(PUBLIC, 'sitemap.xml'), 'utf8');
    const listed = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => pathOf(match[1]));
    expect([...listed].sort()).toEqual([...PAGES].sort());
  });

  test('the breadcrumbs point at public pages', () => {
    const { itemListElement } = blocks.find((block) => block['@type'] === 'BreadcrumbList');
    itemListElement.forEach(({ item }) => expect(PAGES).toContain(pathOf(item)));
  });
});
