import { JOIN_STEPS, LOYALTY, RULES, billsToSpend, bubblesFor } from './loyaltyData';

test.each([[0, 0], [149, 0], [150, 7], [160, 8], [280, 14], [500, 25], [600, 30]])('a ₹%s bill earns %s Bubbles', (bill, bubbles) => {
  expect(bubblesFor(bill)).toBe(bubbles);
});

test.each([[160, 4], [280, 2], [480, 2], [500, 1], [600, 1], [100, Infinity]])('₹%s bills take %s to start spending', (bill, count) => {
  expect(billsToSpend(bill)).toBe(count);
});

test('the rules say what PetPooja is set to', () => {
  expect(LOYALTY).toMatchObject({ earn: 5, spend: 100, value: 1, minBill: 150, minToSpend: 25, profileBonus: 50, expiryDays: 90, checkedOn: '2026-12-01' });
  const words = [...RULES.flatMap((rule) => rule.lines), ...JOIN_STEPS.map((step) => step.text)].join(' ');
  ['5 Bubbles for every ₹100', 'Each Bubble is ₹1 off', 'From 25 Bubbles', '₹150 or more', '50 Bubbles are yours', '90 days'].forEach((fact) => expect(words).toContain(fact));
  expect(words).not.toMatch(/undefined|NaN/);
});
