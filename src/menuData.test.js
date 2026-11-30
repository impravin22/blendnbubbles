import fs from 'fs';
import path from 'path';
import {
  DRINK_CATEGORIES, DRINK_COUNT, LIMITED_EDITION, MENU, SIDES, TOPPINGS, photoSlug,
} from './menuData';

describe('MENU data', () => {
  test('has categories with unique ids', () => {
    expect(MENU.length).toBeGreaterThan(0);
    const ids = MENU.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  test('every category has a title, a known type and items', () => {
    for (const cat of MENU) {
      expect(cat.title.length).toBeGreaterThan(0);
      expect(['temp', 'single']).toContain(cat.type);
      expect(cat.items.length).toBeGreaterThan(0);
    }
  });

  test('temp items offer at least one temperature with a valid price and a description', () => {
    const temp = MENU.filter((c) => c.type === 'temp');
    for (const cat of temp) {
      for (const item of cat.items) {
        const offered = [item.hot, item.cold].filter((p) => p != null);
        expect(offered.length).toBeGreaterThan(0); // not both unavailable
        for (const p of offered) {
          expect(Number.isInteger(p)).toBe(true);
          expect(p).toBeGreaterThan(0);
        }
        expect(typeof item.desc).toBe('string');
        expect(item.desc.length).toBeGreaterThan(0);
      }
    }
  });

  test('single items have a positive integer price', () => {
    const single = MENU.filter((c) => c.type === 'single');
    for (const cat of single) {
      for (const item of cat.items) {
        expect(Number.isInteger(item.price)).toBe(true);
        expect(item.price).toBeGreaterThan(0);
      }
    }
  });

  test('matches the printed board on key items', () => {
    const soda = MENU.find((c) => c.id === 'soda');
    expect(soda.items).toHaveLength(10);

    const choc = MENU.find((c) => c.id === 'chocolate');
    const cocoa = choc.items.find((i) => i.name === 'Hot Cocoa Cloud');
    expect(cocoa).toMatchObject({ hot: 199, cold: null });

    const coffee = MENU.find((c) => c.id === 'coffee');
    const brew = coffee.items.find((i) => i.name === 'Classic Boba Brew');
    expect(brew).toMatchObject({ hot: 119, cold: null });
  });
});

describe('derived menu lists', () => {
  test('counts 39 photographed drinks and 3 limited edition ones', () => {
    expect(DRINK_CATEGORIES.flatMap((c) => c.items)).toHaveLength(39);
    expect(LIMITED_EDITION).toHaveLength(3);
    expect(DRINK_COUNT).toBe(42);
  });

  test('every photographed drink has its photo', () => {
    DRINK_CATEGORIES.flatMap((c) => c.items).forEach(({ name }) => {
      expect(fs.existsSync(path.join(__dirname, '..', 'public', 'menu-photos', `${photoSlug(name)}.webp`))).toBe(true);
    });
  });

  test('leaves the billing line for packing out of the toppings', () => {
    expect(TOPPINGS.map((t) => t.name)).not.toContain('Packing');
    expect(TOPPINGS).toHaveLength(13);
  });

  test('carries the PetPooja counter prices of 30 November 2026', () => {
    expect(LIMITED_EDITION.map((i) => i.price)).toEqual([210, 210, 210]);
    expect(SIDES).toEqual([{ name: 'Loaded Nachos', price: 89 }, { name: 'Pudding', price: 50 }]);
  });
});
