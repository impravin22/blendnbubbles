import { PARTS } from './mascotParts';

// Every move starts and ends in the standing pose, so any move can follow any
// other. A frame is [when, pose]: when runs from 0 to 1, and a pose gives the
// shift (x, y), the turn in degrees, the size (sx, sy) and how solid it is.
const SMOOTH = 'cubic-bezier(0.45, 0.05, 0.35, 1)';
const RISE = 'cubic-bezier(0.2, 0.6, 0.45, 1)';
const FALL = 'cubic-bezier(0.55, 0, 0.8, 0.4)';

const STAND = Object.freeze({});

// The two lines beside a raised cup, out and lit.
const NEAR = Object.freeze({ x: -24, y: 10 });
const LIT = Object.freeze({ x: -16, y: 4, solid: 1 });

/** The same pose and its mirror, one after the other, between two moments. */
function swing(from, to, times, one, other) {
  const step = (to - from) / times;
  return Array.from({ length: times }, (unused, index) => [from + step * (index + 0.5), index % 2 ? other : one]);
}

/** An arm reaching past its own length carries its hand with it. */
function reach(side, frames) {
  const { length } = side === 'L' ? PARTS.armL : PARTS.armR;
  return {
    [`line${side}`]: frames.map(([when, size]) => [when, { sx: size }]),
    [`hand${side}`]: frames.map(([when, size]) => [when, { x: length * (size - 1) }]),
  };
}

const degrees = (radians) => (radians * 180) / Math.PI;

/**
 * Where the right arm and cup go for the straw to meet the mouth.
 *
 * @param {{x: number, y: number}} face How far the face has shifted.
 * @param {number} lean How far the cup leans from where it stands, in degrees.
 * @param {number} size The cup's size.
 */
function sipPose(face, lean, size) {
  const { armR, ballAt, mouth, tip } = PARTS;
  const angle = Math.atan2(tip[1], tip[0]) + (lean * Math.PI) / 180;
  const straw = Math.hypot(...tip) * size;
  const handX = ballAt[0] + mouth[0] + face.x - straw * Math.cos(angle) - armR.at[0];
  const handY = ballAt[1] + mouth[1] + face.y - straw * Math.sin(angle) - armR.at[1];
  const turn = degrees(Math.atan2(handY, handX)) - armR.turn;
  return { turn, reach: Math.hypot(handX, handY) / armR.length, cup: { turn: lean - turn, sx: size, sy: size } };
}

const SIP_FACE = Object.freeze({ x: 13, y: 10 });
const SIP = sipPose(SIP_FACE, -58, 0.9);
const PURSED = Object.freeze({ sx: 0.3, sy: 0.35 });

// The right hand stays behind the cup, and shows under it only while sipping.
const TUCKED = Object.freeze({ x: -8, y: -30 });
const GRIP = Object.freeze([
  [0.02, TUCKED],
  [0.03, { ...TUCKED, solid: 1 }],
  [0.2, { solid: 1 }],
  [0.82, { solid: 1 }],
  [0.94, { ...TUCKED, solid: 1 }],
  [0.95, TUCKED],
]);

/** A pearl climbing the straw from the bottom of the cup. */
function climb(index, start) {
  const [x, y] = PARTS.pearlAt[index];
  const { straw, tip } = PARTS;
  return [
    [start, STAND, RISE],
    [start + 0.005, { solid: 1 }],
    [start + 0.09, { x: straw[0] - x, y: straw[1] - y + 12, solid: 1 }],
    [start + 0.17, { x: tip[0] - x - 2, y: tip[1] - y + 8, solid: 1 }],
    [start + 0.2, { x: tip[0] - x - 1, y: tip[1] - y + 3, sx: 0.2, sy: 0.2, solid: 0 }],
    [start + 0.201, STAND],
  ];
}

// Where a thrown pearl leaves the straw, and where the left hand catches it.
const { armL, armR, pearlAt, tip } = PARTS;
const CUP_AT = [armR.at[0] + armR.length * Math.cos((armR.turn * Math.PI) / 180), armR.at[1] + armR.length * Math.sin((armR.turn * Math.PI) / 180)];
const OUT = [CUP_AT[0] + tip[0], CUP_AT[1] + tip[1] - 4];
const CATCH = [armL.at[0] - 40, armL.at[1] - 48];
const PEAK = 14;

/** One pearl thrown from the cup to the left hand and back, over the leaves. */
function thrown(index, start) {
  const inCup = [CUP_AT[0] + pearlAt[index][0], CUP_AT[1] + pearlAt[index][1]];
  const at = (offset) => start + offset;
  return {
    [`show${index}`]: [[at(0), STAND], [at(0.005), { solid: 1 }], [at(0.555), { solid: 1 }], [at(0.56), STAND]],
    [`across${index}`]: [
      [0, { x: inCup[0] }],
      [at(0), { x: inCup[0] }],
      [at(0.07), { x: OUT[0] }, 'linear'],
      [at(0.24), { x: CATCH[0] }],
      [at(0.31), { x: CATCH[0] }, 'linear'],
      [at(0.48), { x: OUT[0] }],
      [at(0.56), { x: inCup[0] }],
      [1, { x: inCup[0] }],
    ],
    [`up${index}`]: [
      [0, { y: inCup[1] }],
      [at(0), { y: inCup[1] }],
      [at(0.07), { y: OUT[1] }, RISE],
      [at(0.155), { y: PEAK }, FALL],
      [at(0.24), { y: CATCH[1] }],
      [at(0.31), { y: CATCH[1] }, RISE],
      [at(0.395), { y: PEAK }, FALL],
      [at(0.48), { y: OUT[1] }],
      [at(0.56), { y: inCup[1] }],
      [1, { y: inCup[1] }],
    ],
  };
}

export const MOVES = Object.freeze({
  wave: {
    length: 3600,
    parts: {
      armL: [[0.16, { turn: 80 }], ...swing(0.2, 0.8, 6, { turn: 58 }, { turn: 96 }), [0.84, { turn: 78 }]],
      ...reach('L', [[0.16, 1.5], [0.84, 1.5]]),
      trunk: [[0.18, { turn: 4 }], [0.82, { turn: 4 }]],
      face: [[0.2, { x: -8, y: 2 }], [0.8, { x: -8, y: 2 }]],
      leaf: swing(0.16, 0.88, 6, { turn: -7 }, { turn: 5 }),
    },
  },
  sip: {
    length: 4600,
    parts: {
      armR: [[0.2, { turn: SIP.turn }], [0.82, { turn: SIP.turn }]],
      ...reach('R', [[0.2, SIP.reach], [0.82, SIP.reach]]),
      lineR: [[0.2, { sx: SIP.reach * 0.84 }], [0.82, { sx: SIP.reach * 0.84 }]],
      grip: GRIP,
      smile: [[0.1, STAND], [0.2, PURSED], [0.82, PURSED], [0.92, STAND]],
      cup: [[0.2, SIP.cup], [0.82, SIP.cup]],
      face: [[0.2, SIP_FACE], [0.82, SIP_FACE]],
      sip0: [...climb(0, 0.23), ...climb(0, 0.5)],
      sip1: [...climb(1, 0.32), ...climb(1, 0.59)],
      sip2: climb(2, 0.41),
      trunk: [[0.2, { turn: 3 }], ...swing(0.36, 0.8, 6, { turn: 3, sx: 1.015, sy: 0.985 }, { turn: 3, sx: 0.992, sy: 1.012 }), [0.84, { turn: 2 }]],
      armL: [[0.22, { turn: -14 }], [0.8, { turn: -14 }]],
      leaf: [[0.24, { turn: 6 }], [0.5, { turn: 2 }], [0.78, { turn: 6 }]],
    },
  },
  shake: {
    length: 3600,
    parts: {
      armR: [[0.14, { turn: -20 }], ...swing(0.16, 0.8, 8, { turn: -30 }, { turn: -14 }), [0.84, { turn: -18 }]],
      ...reach('R', [[0.14, 1.25], [0.84, 1.25]]),
      cup: [[0.14, { turn: 10 }], ...swing(0.16, 0.8, 8, { turn: 2 }, { turn: 22 }), [0.84, { turn: 10 }]],
      pearls: swing(0.18, 0.82, 8, { x: -3, y: -12 }, { x: 4, y: -4 }),
      sparks: [[0.12, NEAR], [0.2, LIT], [0.78, LIT], [0.88, NEAR]],
      trunk: swing(0.16, 0.84, 8, { turn: -2 }, { turn: 2 }),
      armL: [[0.16, { turn: 26 }], ...swing(0.2, 0.8, 8, { turn: 34 }, { turn: 18 })],
      leaf: swing(0.16, 0.84, 8, { turn: 5 }, { turn: -5 }),
    },
  },
  cheers: {
    length: 3600,
    parts: {
      stage: [[0.1, { sx: 1.03, sy: 0.96 }], [0.24, { y: -20, sx: 0.985, sy: 1.02 }, FALL], [0.36, { sx: 1.03, sy: 0.965 }], [0.46, STAND]],
      armR: [[0.08, { turn: 10 }], [0.26, { turn: -34 }], [0.5, { turn: -30 }], [0.74, { turn: -34 }]],
      ...reach('R', [[0.08, 1], [0.26, 1.75], [0.74, 1.75]]),
      cup: [[0.08, { turn: -6 }], [0.26, { turn: 36 }], [0.5, { turn: 30 }], [0.74, { turn: 36 }]],
      sparks: [[0.2, NEAR], [0.3, LIT], [0.7, LIT], [0.82, NEAR]],
      armL: [[0.08, { turn: -10 }], [0.26, { turn: 96 }], [0.5, { turn: 84 }], [0.74, { turn: 96 }]],
      ...reach('L', [[0.08, 1], [0.26, 1.25], [0.74, 1.25]]),
      face: [[0.26, { y: -7 }], [0.74, { y: -7 }]],
      legL: [[0.1, STAND], [0.24, { turn: 12 }], [0.36, STAND]],
      legR: [[0.1, STAND], [0.24, { turn: -12 }], [0.36, STAND]],
      leaf: [[0.12, { turn: 6 }], [0.26, { turn: -8 }], [0.4, { turn: 7 }], [0.6, { turn: -4 }]],
    },
  },
  hop: {
    length: 3200,
    parts: {
      stage: [
        [0.1, { sx: 1.05, sy: 0.93 }, RISE],
        [0.24, { y: -26, sx: 0.97, sy: 1.03 }, FALL],
        [0.36, { sx: 1.05, sy: 0.93 }, RISE],
        [0.5, { y: -26, sx: 0.97, sy: 1.03 }, FALL],
        [0.62, { sx: 1.05, sy: 0.93 }],
        [0.74, { sx: 0.985, sy: 1.015 }],
        [0.86, { sx: 1.006, sy: 0.995 }],
      ],
      legL: [[0.1, STAND], [0.24, { turn: 20 }], [0.36, STAND], [0.5, { turn: 20 }], [0.62, STAND]],
      legR: [[0.1, STAND], [0.24, { turn: -22 }], [0.36, STAND], [0.5, { turn: -22 }], [0.62, STAND]],
      armL: [[0.1, { turn: -16 }], [0.26, { turn: 58 }], [0.38, { turn: -12 }], [0.52, { turn: 58 }], [0.66, { turn: -8 }]],
      armR: [[0.1, { turn: 12 }], [0.26, { turn: -24 }], [0.38, { turn: 10 }], [0.52, { turn: -24 }], [0.66, { turn: 6 }]],
      cup: [[0.1, { turn: -6 }], [0.26, { turn: 14 }], [0.38, { turn: -6 }], [0.52, { turn: 14 }], [0.66, { turn: -3 }]],
      leaf: [[0.12, { turn: 5, sy: 0.94 }], [0.26, { turn: -5, sy: 1.06 }], [0.38, { turn: 6, sy: 0.92 }], [0.52, { turn: -5, sy: 1.06 }], [0.66, { turn: 5, sy: 0.94 }], [0.8, { turn: -2 }]],
    },
  },
  dance: {
    length: 4400,
    parts: {
      trunk: [...swing(0.04, 0.96, 6, { x: -9, turn: -7 }, { x: 9, turn: 7 })],
      face: [...swing(0.05, 0.97, 6, { x: -7 }, { x: 7 })],
      legL: [...swing(0.04, 0.96, 6, { turn: 22 }, { turn: -6 })],
      legR: [...swing(0.04, 0.96, 6, { turn: 6 }, { turn: -24 })],
      armL: [...swing(0.04, 0.96, 6, { turn: 70 }, { turn: -6 })],
      armR: [...swing(0.04, 0.96, 6, { turn: 10 }, { turn: -24 })],
      cup: [...swing(0.04, 0.96, 6, { turn: -8 }, { turn: 16 })],
      leaf: [...swing(0.07, 0.99, 6, { turn: 9 }, { turn: -9 })],
    },
  },
  roll: {
    length: 3600,
    parts: {
      stage: [
        [0.14, { sx: 1.06, sy: 0.92 }, RISE],
        [0.36, { y: -42, sx: 0.88, sy: 0.88 }, 'linear'],
        [0.44, { y: -42, sx: 0.88, sy: 0.88 }, FALL],
        [0.64, { sx: 1.06, sy: 0.92 }],
        [0.78, { sx: 0.985, sy: 1.02 }],
        [0.9, { sx: 1.005, sy: 0.995 }],
      ],
      spin: [[0.14, STAND, 'cubic-bezier(0.4, 0.1, 0.5, 0.95)'], [0.62, { turn: 360 }], [0.62, STAND]],
      legL: [[0.14, STAND], [0.28, { turn: 26, sx: 0.8, sy: 0.8 }], [0.5, { turn: 26, sx: 0.8, sy: 0.8 }], [0.64, STAND]],
      legR: [[0.14, STAND], [0.28, { turn: -26, sx: 0.8, sy: 0.8 }], [0.5, { turn: -26, sx: 0.8, sy: 0.8 }], [0.64, STAND]],
      armL: [[0.14, { turn: -20 }], [0.3, { turn: 24 }], [0.5, { turn: 24 }], [0.68, { turn: 30 }]],
      armR: [[0.14, { turn: 10 }], [0.3, { turn: 14 }], [0.5, { turn: 14 }], [0.68, { turn: -10 }]],
      cup: [[0.14, { turn: -5 }], [0.3, { turn: -12 }], [0.5, { turn: -12 }], [0.68, { turn: 8 }]],
      leaf: [[0.14, { turn: 6 }], [0.36, { turn: -16 }], [0.54, { turn: -10 }], [0.68, { turn: 9 }], [0.82, { turn: -4 }]],
    },
  },
  toss: {
    length: 5200,
    parts: {
      ...thrown(0, 0.06),
      ...thrown(1, 0.19),
      ...thrown(2, 0.32),
      armL: [
        [0.16, { turn: 62 }],
        ...[0.06, 0.19, 0.32].flatMap((start) => [[start + 0.2, { turn: 70 }], [start + 0.255, { turn: 56 }], [start + 0.3, { turn: 78 }]]).sort((a, b) => a[0] - b[0]),
        [0.8, { turn: 62 }],
      ],
      armR: [[0.1, { turn: -8 }], ...swing(0.12, 0.88, 6, { turn: 4 }, { turn: -8 })],
      cup: [[0.1, { turn: 8 }], ...swing(0.12, 0.88, 6, { turn: -4 }, { turn: 8 })],
      trunk: swing(0.08, 0.92, 4, { turn: 2 }, { turn: -2 }),
      face: [[0.2, { x: 6, y: -8 }], [0.36, { x: -8, y: -8 }], [0.52, { x: 6, y: -8 }], [0.68, { x: -8, y: -8 }], [0.84, { x: 5, y: -5 }]],
      leaf: swing(0.1, 0.94, 6, { turn: -3 }, { turn: 3 }),
    },
  },
  march: {
    length: 4200,
    parts: {
      legL: swing(0.04, 0.96, 8, { turn: 30 }, { turn: -26 }),
      legR: swing(0.04, 0.96, 8, { turn: 18 }, { turn: -32 }),
      trunk: swing(0.04, 0.96, 8, { y: -5, turn: -2.5 }, { y: -5, turn: 2.5 }),
      armL: swing(0.04, 0.96, 8, { turn: -14 }, { turn: 34 }),
      armR: swing(0.04, 0.96, 8, { turn: -14 }, { turn: 8 }),
      cup: swing(0.04, 0.96, 8, { turn: 8 }, { turn: -6 }),
      leaf: swing(0.06, 0.98, 8, { turn: 6 }, { turn: -6 }),
    },
  },
});

export const MOVE_NAMES = Object.freeze(Object.keys(MOVES));

/** One part's frames, ready for the browser to play. */
export function keyframes(frames) {
  const first = frames[0]?.[0] === 0 ? [] : [[0, STAND]];
  const last = frames.length && frames[frames.length - 1][0] === 1 ? [] : [[1, STAND]];
  const fades = frames.some(([, pose]) => 'solid' in pose);
  return [...first, ...frames, ...last].map(([offset, pose, easing = SMOOTH]) => {
    const { x = 0, y = 0, turn = 0, sx = 1, sy = 1, solid = 0, share } = pose;
    // A share moves a box by part of its own width, so it holds when the page is resized.
    const transform = share === undefined
      ? `translate(${x}px, ${y}px) rotate(${turn}deg) scale(${sx}, ${sy})`
      : `translateX(${share}%)`;
    const frame = { offset, easing, transform };
    return fades ? { ...frame, opacity: solid } : frame;
  });
}

/**
 * Deals the moves in a fresh order each round, never the same one twice running.
 *
 * @param {readonly string[]} names
 * @param {() => number} random
 * @returns {() => string}
 */
export function createDealer(names, random = Math.random) {
  let waiting = [];
  let last;
  return () => {
    if (waiting.length === 0) {
      waiting = names.map((name) => [random(), name]).sort((a, b) => a[0] - b[0]).map(([, name]) => name);
      if (waiting[0] === last && waiting.length > 1) waiting = [...waiting.slice(1), waiting[0]];
    }
    [last, ...waiting] = waiting;
    return last;
  };
}

// How long the mascot stands between two moves.
export const PAUSE_MS = 1800;
const FIRST_PAUSE_MS = 900;

// The answer to a press while something else is playing: the story can take half a minute.
const NOD = Object.freeze([
  { transform: 'none', easing: RISE },
  { transform: 'translateY(-6%)', easing: FALL },
  { transform: 'none' },
]);
const NOD_MS = 420;

/** One of the nine moves, ready for the show. */
export function createMove(name) {
  return { name, ...MOVES[name] };
}

/** How long until the idle sway next passes through the standing pose. */
function untilCalm(root) {
  const sway = root.querySelector('.m-sway')?.getAnimations?.()[0];
  const { duration } = sway?.effect?.getTiming() ?? {};
  if (!duration || sway.currentTime === null) return 0;
  return duration - (Number(sway.currentTime) % duration);
}

/**
 * Plays piece after piece on a drawing, with a breath between them.
 *
 * @param {Element} root Holds every part that moves.
 * @param {() => {name: string, length: number, parts: Object}} next Gives the next piece.
 * @param {{onStart: (Function|undefined), onEnd: (Function|undefined)}} events Told of each piece.
 * @returns {{play: () => void, setStill: (isStill: boolean) => void, end: () => void}}
 */
export function createShow(root, next, { onStart, onEnd } = {}) {
  let running = [];
  let isMoving = false;
  let isWanted = false;
  let isStill = false;
  // A finish already on its way when the show ends must not start another move.
  let isOver = false;

  const run = (id, tracks, length, then) => {
    const before = running;
    const parts = Object.entries(tracks).flatMap(([part, frames]) => (
      [...root.querySelectorAll(`[data-part="${part}"]`)].map((element) => element.animate(keyframes(frames), { duration: length, id, fill: 'both' }))
    ));
    const clock = root.animate([], { duration: length, id });
    clock.onfinish = () => { if (!isOver) then(); };
    running = [...parts, clock];
    // The last piece lets go only once this one holds, so nothing falls back between them.
    before.forEach((animation) => animation.cancel());
    if (isStill) running.forEach((animation) => animation.pause());
  };
  const stand = (length) => {
    isMoving = false;
    run('mascot-stand', {}, length, () => perform());
  };
  const start = (piece) => {
    onStart?.(piece);
    run(`mascot-${piece.name}`, piece.parts, piece.length, () => {
      onEnd?.(piece);
      if (isWanted) perform();
      else stand(PAUSE_MS);
    });
  };
  const perform = () => {
    const piece = next();
    isMoving = true;
    isWanted = false;
    const wait = piece.isCalm ? untilCalm(root) : 0;
    if (wait > 0) run('mascot-stand', {}, wait, () => start(piece));
    else start(piece);
  };
  stand(FIRST_PAUSE_MS);

  return {
    play() {
      if (isMoving) {
        isWanted = true;
        root.querySelector('.m-play')?.animate(NOD, { duration: NOD_MS, id: 'mascot-nod' });
        return;
      }
      perform();
    },
    setStill(still) {
      if (still === isStill) return;
      isStill = still;
      running.forEach((animation) => (still ? animation.pause() : animation.play()));
    },
    end() {
      isOver = true;
      running.forEach((animation) => animation.cancel());
      running = [];
    },
  };
}
