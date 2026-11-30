// The rules of the 20 second Boba Catcher round, apart from the canvas so
// they can be tested. Positions are in board units, 420 wide by 560 tall.

export const BOARD = Object.freeze({ width: 420, height: 560 });
export const ROUND_SECONDS = 20;
export const CUP_HALF_WIDTH = 54;

/** Falling kinds: colour token, points, share of 100 drops, and whether catching it freezes the cup. */
export const KINDS = Object.freeze([
  { id: 'boba', token: '--boba', points: 1, share: 50, radius: 15 },
  { id: 'tapioca', token: '--sw-toffee', points: 2, share: 28, radius: 15 },
  { id: 'golden', token: '--sw-ochre', points: 5, share: 12, radius: 18 },
  { id: 'ice', token: '--sw-cream', points: 0, share: 10, radius: 13, freezes: true },
]);

const CATCH_TOP = BOARD.height - 136;
const CATCH_BOTTOM = BOARD.height - 100;
const SPAWN_EVERY_S = 0.42;
const FREEZE_S = 1;
const CUP_SPEED = 420;
const EDGE = 30;
const MAX_STEP_S = 0.05;

/** The still picture shown before the first round. */
const POSED = [[70, 120, 0], [170, 210, 1], [300, 90, 2], [352, 260, 0], [110, 330, 3], [236, 360, 1]];

/**
 * @param {number} roll A random number from 0 up to 1.
 * @returns {number} The index in KINDS that the roll lands on.
 */
export function pickKind(roll) {
  let left = roll * 100;
  for (let index = 0; index < KINDS.length; index += 1) {
    left -= KINDS[index].share;
    if (left < 0) return index;
  }
  return KINDS.length - 1;
}

/**
 * @param {number} x A cup position.
 * @returns {number} The nearest position that keeps the cup on the board.
 */
export function clampCup(x) {
  return Math.min(BOARD.width - CUP_HALF_WIDTH, Math.max(CUP_HALF_WIDTH, x));
}

/** @returns {Object} The board before a round starts. */
export function posedRound() {
  return {
    cupX: BOARD.width / 2,
    items: POSED.map(([x, y, kind]) => ({ x, y, kind, speed: 0 })),
    score: 0,
    left: ROUND_SECONDS,
    frozen: 0,
    untilSpawn: 0,
  };
}

/** @returns {Object} The board as a round starts. */
export function newRound() {
  return { ...posedRound(), items: [] };
}

/**
 * Moves the round on by one frame.
 *
 * @param {Object} round The round so far.
 * @param {{seconds: number, direction: number, random: function(): number}} frame Time since the last frame, the
 *     held arrow key as -1, 0 or 1, and the random source.
 * @returns {Object} The next round; `left` is 0 when it is over.
 */
export function stepRound(round, { seconds, direction, random }) {
  const dt = Math.min(MAX_STEP_S, Math.max(0, seconds));
  const frozen = Math.max(0, round.frozen - dt);
  const cupX = frozen > 0 ? round.cupX : clampCup(round.cupX + direction * CUP_SPEED * dt);
  const spawns = round.untilSpawn - dt <= 0;
  const falling = spawns
    ? [...round.items, { x: EDGE + random() * (BOARD.width - EDGE * 2), y: -20, kind: pickKind(random()), speed: 170 + random() * 120 }]
    : round.items;
  const moved = falling.map((item) => ({ ...item, y: item.y + item.speed * dt }));
  const isCaught = ({ x, y }) => y > CATCH_TOP && y < CATCH_BOTTOM && Math.abs(x - cupX) < CUP_HALF_WIDTH;
  const caught = moved.filter(isCaught);
  return {
    cupX,
    items: moved.filter((item) => !isCaught(item) && item.y < BOARD.height + EDGE),
    score: round.score + caught.reduce((sum, item) => sum + KINDS[item.kind].points, 0),
    left: Math.max(0, round.left - dt),
    frozen: caught.some((item) => KINDS[item.kind].freezes) ? FREEZE_S : frozen,
    untilSpawn: spawns ? SPAWN_EVERY_S : round.untilSpawn - dt,
  };
}
