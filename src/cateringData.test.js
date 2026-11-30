import { CATERING_PACKAGES, CATERING_STEPS, CUP_SIZE_ML } from './cateringData';

describe('cateringData', () => {
  it('gives every step a unique id and the fields the page renders', () => {
    expect(CATERING_STEPS.length).toBeGreaterThan(0);
    expect(new Set(CATERING_STEPS.map((s) => s.id)).size).toBe(CATERING_STEPS.length);
    CATERING_STEPS.forEach((step) => {
      expect(step.title.length).toBeGreaterThan(0);
      expect(step.body.length).toBeGreaterThan(0);
    });
  });

  it('gives every package a unique id and the fields the page renders', () => {
    expect(new Set(CATERING_PACKAGES.map((p) => p.id)).size).toBe(CATERING_PACKAGES.length);
    CATERING_PACKAGES.forEach((pack) => {
      ['name', 'guests', 'cups'].forEach((key) => expect(pack[key].length).toBeGreaterThan(0));
      expect(pack.includes.length).toBeGreaterThan(0);
    });
  });

  it('flags exactly one package as most booked', () => {
    expect(CATERING_PACKAGES.filter((p) => p.popular)).toHaveLength(1);
  });

  it('orders packages from the 50-cup minimum we actually serve to the largest', () => {
    const sizes = CATERING_PACKAGES.map((p) => Number(p.cups));
    expect(sizes[0]).toBe(50);
    expect(sizes).toEqual([...sizes].sort((a, b) => a - b));
  });

  it('pours 250 ml cups', () => {
    expect(CUP_SIZE_ML).toBe(250);
  });
});
