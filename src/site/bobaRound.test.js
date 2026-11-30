import {
  BOARD, CUP_HALF_WIDTH, KINDS, ROUND_SECONDS, clampCup, newRound, pickKind, posedRound, stepRound,
} from './bobaRound';

const still = { seconds: 0.016, direction: 0, random: () => 0.5 };
const quiet = (changes) => ({ ...newRound(), untilSpawn: 99, ...changes });
const atCup = (kind) => ({ x: BOARD.width / 2, y: BOARD.height - 120, kind, speed: 0 });

test('kinds cover every drop out of 100', () => {
  expect(KINDS.reduce((sum, { share }) => sum + share, 0)).toBe(100);
});

test.each([[0, 'boba'], [0.499, 'boba'], [0.5, 'tapioca'], [0.779, 'tapioca'], [0.78, 'golden'], [0.9, 'ice'], [0.999, 'ice'], [1, 'ice']])(
  'a roll of %s drops %s', (roll, id) => expect(KINDS[pickKind(roll)].id).toBe(id),
);

test('the cup stays on the board', () => {
  expect(clampCup(-500)).toBe(CUP_HALF_WIDTH);
  expect(clampCup(5000)).toBe(BOARD.width - CUP_HALF_WIDTH);
  expect(clampCup(200)).toBe(200);
});

test('catching scores the kind and removes it', () => {
  KINDS.forEach(({ points, freezes }, kind) => {
    const next = stepRound(quiet({ items: [atCup(kind)] }), still);
    expect(next.items).toHaveLength(0);
    expect(next.score).toBe(points);
    expect(next.frozen > 0).toBe(Boolean(freezes));
  });
});

test('a miss falls off the board without scoring', () => {
  const next = stepRound(quiet({ items: [{ ...atCup(0), x: 0, y: BOARD.height + 29, speed: 1000 }] }), still);
  expect(next).toMatchObject({ items: [], score: 0 });
});

test('arrow keys move the cup, but not while frozen', () => {
  const right = { ...still, direction: 1 };
  expect(stepRound(quiet(), right).cupX).toBeGreaterThan(BOARD.width / 2);
  expect(stepRound(quiet({ frozen: 1 }), right).cupX).toBe(BOARD.width / 2);
});

test('a long pause counts as one short frame, so a hidden tab cannot end the round at once', () => {
  expect(stepRound(quiet(), { ...still, seconds: 60 }).left).toBeCloseTo(ROUND_SECONDS - 0.05);
});

test('the clock stops at zero', () => {
  expect(stepRound(quiet({ left: 0.01 }), still).left).toBe(0);
});

test('drops arrive, and the round object passed in is left alone', () => {
  const before = Object.freeze({ ...newRound(), items: Object.freeze([]) });
  const next = stepRound(before, still);
  expect(next.items).toHaveLength(1);
  expect(before.items).toHaveLength(0);
});

test('the board is dressed before the first round', () => {
  expect(posedRound().items.length).toBeGreaterThan(0);
  expect(newRound().items).toHaveLength(0);
});
