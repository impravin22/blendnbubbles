import { BOOKING_OPTIONS, PACKAGES, TRUST_MARKERS } from './corporateData';

describe('corporateData', () => {
  it('offers exactly one zero-budget and one sponsored route', () => {
    expect(BOOKING_OPTIONS.map((o) => o.id)).toEqual(['guests-pay', 'sponsored']);
  });

  it('gives every booking option the fields the page renders', () => {
    BOOKING_OPTIONS.forEach((option) => {
      ['tag', 'name', 'cost', 'body'].forEach((key) => expect(option[key].length).toBeGreaterThan(0));
    });
  });

  it('gives every package a unique id and orders them by headcount', () => {
    expect(new Set(PACKAGES.map((p) => p.id)).size).toBe(PACKAGES.length);
    PACKAGES.forEach((pack) => ['cups', 'fits', 'detail'].forEach((key) => expect(pack[key].length).toBeGreaterThan(0)));
    const sizes = PACKAGES.map((p) => parseInt(p.cups, 10));
    expect(sizes).toEqual([...sizes].sort((a, b) => a - b));
  });

  it('carries the FSSAI licence number, the strongest trust marker for a food vendor', () => {
    expect(TRUST_MARKERS.find((m) => m.id === 'fssai').detail).toMatch(/^\d{14}$/);
  });
});
