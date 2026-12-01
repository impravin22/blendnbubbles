import { MOVES } from './mascotMoves';
import { PARTS } from './mascotParts';
import { CASE_UP, CUP_AT, GROUND, HANG } from './mascotRig';

// The story: out with the suitcase to the shop, a cup over the counter, and home
// again. It is one long piece, so nothing starts or stops between its phases.
// Times are in milliseconds and lengths in the drawing's own units.

const { armL, armR, caseAt, caseGrip, legs, tip } = PARTS;
const STAND = Object.freeze({});
const HERE = Object.freeze({ solid: 1 });
// The free hand drawn in to the thickness of the arm, where it can come and go unseen.
const SLEEVED = Object.freeze({ x: -18, sx: 0.36, sy: 0.36 });
const RAD = Math.PI / 180;

/** How far the cup leans in the hand. */
export const CUP_LEAN = Math.atan2(tip[0], -tip[1]) / RAD;

/** The end of the shop's shelf, where the cup is handed over. */
export const SERVED = Object.freeze({ x: -34, y: 262 });

// Walking. A step is 72 units, a fifth of the mascot's box, so the box moves
// 20% of its own width while the planted foot goes from one end of it to the other.
const HALF_STEP = 36;
export const STEP_PERCENT = (2 * HALF_STEP * 100) / PARTS.box[2];
const STEP_MS = 460;
const START_STOP_MS = 520;
const SAMPLE_MS = 56;
const LIFT = 18;
const LEG_LENGTH = legs.map(({ ankle }) => Math.hypot(...ankle));
const LEG_LEAN = legs.map(({ ankle }) => Math.atan2(...ankle) / RAD);
// What turns each drawn foot flat, and how high its ankle then is.
const FLAT = [-60, 28];
const ANKLE_HIGH = [27.2, 21.4];
// The left leg is drawn shorter, so its hip drops until both reach the ground.
const HIP_DROP = [14.5, 0];

const smooth = (u) => u * u * (3 - 2 * u);
const mix = (a, b, u) => a + (b - a) * u;

/** How far along a walk is at a moment, from 0 to 1: it gathers pace and slows down. */
function pace(u, ramp) {
  const speed = 1 / (1 - ramp);
  if (u < ramp) return (speed * u * u) / (2 * ramp);
  if (u < 1 - ramp) return speed * (u - ramp / 2);
  return 1 - (speed * (1 - u) * (1 - u)) / (2 * ramp);
}

/** How a leg stands when its ankle is so far in front of its hip. */
function legPose(side, ahead, lift, footTurn) {
  const angle = Math.asin(ahead / LEG_LENGTH[side]) / RAD;
  const turn = LEG_LEAN[side] - angle;
  return {
    leg: { y: HIP_DROP[side] - lift, turn },
    foot: { turn: FLAT[side] + footTurn - turn },
  };
}

/** How high the body rides on a planted leg. */
function rideHeight(side, ahead) {
  const angle = Math.asin(ahead / LEG_LENGTH[side]);
  const hip = GROUND[1] - legs[side].at[1] - HIP_DROP[side];
  return hip - LEG_LENGTH[side] * Math.cos(angle) - ANKLE_HIGH[side];
}

/** The whole body after so many steps. Even steps swing the left leg. */
export function walkPose(steps) {
  const count = Math.floor(steps);
  const u = steps - count;
  const swinging = count % 2;
  const planted = 1 - swinging;
  const ahead = HALF_STEP * (1 - 2 * u);
  const swung = HALF_STEP * (2 * smooth(u) - 1);
  const lift = LIFT * Math.sin(Math.PI * u);
  // The toe trails as the foot leaves the ground and lifts before it lands.
  const footTurn = 34 * Math.sin(Math.PI * Math.min(1, u * 2)) * (u < 0.5 ? 1 : 0) - 16 * Math.sin(Math.PI * Math.max(0, u * 2 - 1));
  const poses = [];
  poses[planted] = legPose(planted, ahead, 0, 0);
  poses[swinging] = legPose(swinging, swung, lift, footTurn);
  return { poses, ride: rideHeight(planted, ahead), sway: Math.sin(Math.PI * steps) };
}

/** Where the left arm points and reaches for its hand to be at a place, with the body moved. */
function reachFor([x, y], rise = 0, lean = 0) {
  const a = -lean * RAD;
  const dx = x - GROUND[0];
  const dy = y - rise - GROUND[1];
  const px = GROUND[0] + dx * Math.cos(a) - dy * Math.sin(a) - armL.at[0];
  const py = GROUND[1] + dx * Math.sin(a) + dy * Math.cos(a) - armL.at[1];
  let turn = Math.atan2(py, px) / RAD - (armL.turn + HANG);
  while (turn > 180) turn -= 360;
  while (turn < -180) turn += 360;
  const size = Math.hypot(px, py) / armL.length;
  return { arm: { turn }, line: { sx: size }, hand: { x: armL.length * (size - 1) } };
}

/** Where the suitcase's grip is for a pose of the case. */
function gripAt({ x = 0, turn = 0 }) {
  const c = Math.cos(turn * RAD);
  const s = Math.sin(turn * RAD);
  return [caseAt[0] + x + caseGrip[0] * c - caseGrip[1] * s, caseAt[1] + caseGrip[0] * s + caseGrip[1] * c];
}

// The face seen from the other side: the same slope, the other way.
const FACE_BACK = Object.freeze({ x: -47.6, y: -11.3, turn: 26.8 });
const CHEEKS_BACK = Object.freeze({ x: 36 });

/** Collects each part's poses on one clock. */
function createTimeline() {
  const tracks = {};
  const add = (part, when, pose, easing) => {
    tracks[part] = [...(tracks[part] ?? []), [when, pose, easing]];
  };
  return {
    tracks,
    add,
    /** Puts one of the nine moves on the clock. */
    addMove(name, start) {
      const { length, parts } = MOVES[name];
      Object.entries(parts).forEach(([part, frames]) => {
        if (frames[0][0] !== 0) add(part, start, STAND);
        frames.forEach(([when, pose, easing]) => add(part, start + when * length, pose, easing));
        if (frames[frames.length - 1][0] !== 1) add(part, start + length, STAND);
      });
      return length;
    },
  };
}

/** Both ways of writing an arm that has reached somewhere. */
function addReach(add, when, { arm, line, hand }, easing) {
  add('armL', when, arm, easing);
  add('lineL', when, line, easing);
  add('handL', when, hand, easing);
}

const REST = Object.freeze({ arm: STAND, line: STAND, hand: STAND });

/** Takes hold of the standing case and tips it, or sets it down and lets go. */
function addCase(timeline, start, length, isLifting) {
  const { add } = timeline;
  const held = reachFor(gripAt(STAND));
  const reached = reachFor(gripAt(CASE_UP), 0, -5);
  const times = isLifting ? [0, 0.42, 1] : [1, 0.58, 0];
  const at = times.map((u) => start + u * length);
  const order = isLifting ? [0, 1, 2] : [2, 1, 0];
  const arm = [REST, reached, held];
  const trunk = [STAND, { turn: -5 }, STAND];
  const box = [CASE_UP, CASE_UP, STAND];
  // Between the two poses the hand stays on the grip, so both are sampled together.
  const samples = 8;
  order.forEach((index, place) => {
    if (place > 0 && Math.min(index, order[place - 1]) === 1) {
      const from = order[place - 1];
      for (let i = 1; i < samples; i += 1) {
        const u = smooth(i / samples);
        const pose = { x: mix(box[from].x ?? 0, box[index].x ?? 0, u), turn: mix(box[from].turn ?? 0, box[index].turn ?? 0, u) };
        const lean = mix(trunk[from].turn ?? 0, trunk[index].turn ?? 0, u);
        const when = mix(at[from], at[index], i / samples);
        addReach(add, when, reachFor(gripAt(pose), 0, lean), 'linear');
        add('case', when, pose, 'linear');
        add('trunk', when, { turn: lean }, 'linear');
      }
    }
    const easing = place < 2 && Math.min(index, order[place + 1]) === 1 ? 'linear' : undefined;
    addReach(add, at[index], arm[index], easing);
    add('case', at[index], box[index], easing);
    add('trunk', at[index], trunk[index], easing);
  });
}

/** Walks, feet planted, pulling the case. The box moves from one share of its width to another. */
function addWalk(timeline, start, steps, from, to) {
  const { add } = timeline;
  const settle = 260;
  const length = steps * STEP_MS + START_STOP_MS;
  const ramp = Math.min(0.3, 700 / length);
  const hasCupNow = from !== 0;
  add('walk', start, { share: from }, 'linear');
  ['legL', 'legR', 'footL', 'footR', 'stage', 'trunk', 'leaf'].forEach((part) => add(part, start, STAND));
  addReach(add, start, reachFor(gripAt(STAND)));
  if (!hasCupNow) add('armR', start, STAND);
  const samples = Math.round(length / SAMPLE_MS);
  for (let i = 0; i <= samples; i += 1) {
    const u = i / samples;
    const done = steps * pace(u, ramp);
    const { poses, ride, sway } = walkPose(Math.min(done, steps - 1e-6));
    const when = start + settle + u * length;
    const lean = sway * 1.2;
    add('walk', when, { share: mix(from, to, done / steps) }, 'linear');
    add('legL', when, poses[0].leg, 'linear');
    add('footL', when, poses[0].foot, 'linear');
    add('legR', when, poses[1].leg, 'linear');
    add('footR', when, poses[1].foot, 'linear');
    add('stage', when, { y: ride }, 'linear');
    add('trunk', when, { turn: lean }, 'linear');
    add('leaf', when, { turn: -sway * 4 }, 'linear');
    const held = reachFor(gripAt(STAND), ride, lean);
    addReach(add, when, held, 'linear');
    if (!hasCupNow) add('armR', when, { turn: sway * 12 }, 'linear');
  }
  const end = start + settle + length;
  ['legL', 'legR', 'footL', 'footR', 'stage', 'trunk', 'leaf'].forEach((part) => add(part, end + settle, STAND));
  addReach(add, end + settle, reachFor(gripAt(STAND)));
  if (!hasCupNow) add('armR', end + settle, STAND);
  add('walk', end + settle, { share: to });
  return length + 2 * settle;
}

/** Turns round in a little hop, off the ground while the feet change sides. */
function addTurn(timeline, start, length, isBack) {
  const { add } = timeline;
  const at = (u) => start + u * length;
  const [from, to] = isBack ? [1, -1] : [-1, 1];
  add('stage', at(0), STAND);
  add('stage', at(0.18), { sx: 1.04, sy: 0.95 }, 'cubic-bezier(0.2, 0.6, 0.45, 1)');
  add('stage', at(0.5), { y: -24 }, 'cubic-bezier(0.55, 0, 0.8, 0.4)');
  add('stage', at(0.8), { sx: 1.03, sy: 0.965 });
  add('stage', at(1), STAND);
  // The case comes up with the hand that holds it.
  add('case', at(0), STAND);
  add('case', at(0.18), STAND, 'cubic-bezier(0.2, 0.6, 0.45, 1)');
  add('case', at(0.5), { y: -24 }, 'cubic-bezier(0.55, 0, 0.8, 0.4)');
  add('case', at(0.8), STAND);
  add('yaw', at(0), { sx: from });
  add('yaw', at(0.22), { sx: from });
  add('yaw', at(0.78), { sx: to });
  add('yaw', at(1), { sx: to });
  add('face', at(0), isBack ? STAND : FACE_BACK);
  add('face', at(0.16), isBack ? STAND : FACE_BACK);
  add('face', at(0.8), isBack ? FACE_BACK : STAND);
  add('face', at(1), isBack ? FACE_BACK : STAND);
  add('cheeks', at(0.16), isBack ? STAND : CHEEKS_BACK);
  add('cheeks', at(0.8), isBack ? CHEEKS_BACK : STAND);
  ['legL', 'legR'].forEach((part, side) => {
    add(part, at(0), STAND);
    add(part, at(0.5), { turn: side ? -14 : 14 });
    add(part, at(0.8), STAND);
  });
}

/** Throws the cup over its head into the suitcase. */
function addPack(timeline, start, length) {
  const { add } = timeline;
  const at = (u) => start + u * length;
  const landing = { x: caseAt[0] - 8 - CUP_AT[0], y: caseAt[1] - 24 - CUP_AT[1] };
  add('held', at(0), HERE);
  add('held', at(0.25), HERE, 'steps(1, end)');
  add('held', at(0.251), STAND);
  add('flown', at(0.249), STAND, 'steps(1, end)');
  add('flown', at(0.25), HERE);
  // Across and up on separate clocks, so it goes over the head and drops straight in.
  add('flyerX', at(0.25), STAND, 'cubic-bezier(0.25, 0.45, 0.6, 1)');
  add('flyerX', at(0.64), { x: landing.x });
  add('flyer', at(0.25), STAND, 'cubic-bezier(0.2, 0.6, 0.45, 1)');
  add('flyer', at(0.46), { y: -214, turn: -190, sx: 0.72, sy: 0.72 }, 'linear');
  add('flyer', at(0.5), { y: -214, turn: -226, sx: 0.68, sy: 0.68 }, 'cubic-bezier(0.5, 0, 0.8, 0.6)');
  add('flyer', at(0.64), { y: -120, turn: -356, sx: 0.58, sy: 0.58 }, 'linear');
  add('flyer', at(0.78), { y: landing.y, turn: -360 - CUP_LEAN, sx: 0.56, sy: 0.56 });
  add('flown', at(1), HERE, 'steps(1, end)');
  add('flown', at(1) + 1, STAND);
  add('cup', at(0), STAND);
  add('cup', at(0.3), STAND);
  add('hand', at(0), SLEEVED);
  add('hand', at(0.1), { ...SLEEVED, solid: 1 });
  add('hand', at(0.22), HERE);
  add('armR', at(0), STAND);
  add('armR', at(0.14), { turn: 16 });
  add('armR', at(0.25), STAND);
  add('armR', at(0.4), { turn: -46 });
  add('armR', at(0.7), STAND);
  add('case', at(0.76), CASE_UP);
  add('case', at(0.82), { ...CASE_UP, sy: 0.95, sx: 1.03 });
  add('case', at(0.94), CASE_UP);
  add('face', at(0.1), STAND);
  add('face', at(0.45), { x: -10, y: -8 });
  add('face', at(0.8), { x: -20, y: 4 });
  add('face', at(1), STAND);
}

/** The counter sends a cup up and along the shelf, and the mascot takes it. */
function addServing(timeline, start) {
  const { add } = timeline;
  const below = { x: 190, y: 100, sx: 0.56, sy: 0.56 };
  add('served', 0, below);
  add('served', start, below);
  add('served', start + 10, { ...below, solid: 1 });
  add('served', start + 1300, { x: 190, y: 0, solid: 1 });
  add('served', start + 1500, { x: 190, y: 0, solid: 1 });
  add('served', start + 3100, { solid: 1 });
  const take = start + 3300;
  const at = (ms) => take + ms;
  const spot = [PARTS.box[2] + SERVED.x, SERVED.y];
  const dx = spot[0] - armR.at[0];
  const dy = spot[1] - armR.at[1];
  const turn = Math.atan2(dy, dx) / RAD - armR.turn;
  const size = Math.hypot(dx, dy) / armR.length;
  add('armR', start + 2500, STAND);
  add('lineR', start + 2500, STAND);
  add('handR', start + 2500, STAND);
  const touch = at(0);
  add('armR', touch, { turn });
  add('lineR', touch, { sx: size });
  add('handR', touch, { x: armR.length * (size - 1) });
  add('armR', at(160), { turn });
  add('lineR', at(160), { sx: size });
  add('handR', at(160), { x: armR.length * (size - 1) });
  // The shelf's cup becomes the hand's cup in the same place at the same moment.
  const swap = at(80);
  add('served', swap, HERE, 'steps(1, end)');
  add('served', swap + 1, STAND);
  add('held', swap, STAND, 'steps(1, end)');
  add('held', swap + 1, HERE);
  add('cup', swap - 400, { turn: -CUP_LEAN - turn });
  add('cup', at(160), { turn: -CUP_LEAN - turn });
  add('hand', swap, HERE);
  add('hand', at(300), HERE);
  add('hand', at(820), { ...SLEEVED, solid: 1 });
  add('hand', at(821), SLEEVED);
  const home = at(1100);
  add('cup', home, STAND);
  add('armR', home, STAND);
  add('lineR', home, STAND);
  add('handR', home, STAND);
  add('trunk', start, STAND);
  add('trunk', start + 700, { turn: 2 });
  add('trunk', touch, { turn: 0 });
  add('trunk', home, STAND);
  add('face', start, { x: 10 });
  add('face', start + 1400, { x: 12, y: -8 });
  add('face', start + 3000, { x: 13, y: 6 });
  add('face', home, STAND);
  return { length: home - start, swap };
}

/** Asks for a drink: two waves over the counter. */
function addOrder(timeline, start, length) {
  const { add } = timeline;
  const at = (u) => start + u * length;
  add('armR', at(0), STAND);
  [0.22, 0.4, 0.58, 0.76].forEach((u, index) => add('armR', at(u), { turn: index % 2 ? -14 : -44 }));
  add('armR', at(1), STAND);
  add('lineR', at(0), STAND);
  add('handR', at(0), STAND);
  [0.22, 0.76].forEach((u) => {
    add('lineR', at(u), { sx: 1.8 });
    add('handR', at(u), { x: armR.length * 0.8 });
  });
  add('lineR', at(1), STAND);
  add('handR', at(1), STAND);
  add('trunk', at(0), STAND);
  add('trunk', at(0.4), { turn: 3 });
  add('trunk', at(0.8), { turn: 3 });
  add('trunk', at(1), STAND);
  add('face', at(0), STAND);
  add('face', at(0.3), { x: 10 });
  add('face', at(1), { x: 10 });
}

/**
 * The whole story as one piece.
 *
 * @param {number} steps How many steps to the shop. Even, so it ends on the foot it began with.
 * @param {boolean} hasCup Whether the mascot still holds the last cup, and packs it first.
 * @returns {{name: string, length: number, parts: Object, phases: Array<{name: string, start: number, end: number}>}}
 */
export function createJourney(steps, hasCup) {
  const timeline = createTimeline();
  const { add } = timeline;
  const phases = [];
  let now = 0;
  const phase = (name, length, write) => {
    const taken = write(now) ?? length;
    phases.push({ name, start: now, end: now + taken });
    now += taken;
  };
  const far = steps * STEP_PERCENT;
  add('case', 0, CASE_UP);
  add('yaw', 0, STAND);
  add('walk', 0, { share: 0 });
  if (!hasCup) {
    add('held', 0, STAND);
    add('hand', 0, HERE);
  }
  phase('stand', 500, () => undefined);
  if (hasCup) phase('pack', 3000, (start) => { addPack(timeline, start, 3000); });
  phase('lift', 1200, (start) => { addCase(timeline, start, 1200, true); });
  phase('out', 0, (start) => addWalk(timeline, start, steps, 0, far));
  phase('set', 1200, (start) => { addCase(timeline, start, 1200, false); });
  phase('order', 2200, (start) => { addOrder(timeline, start, 2200); });
  let swap = 0;
  phase('serve', 0, (start) => {
    const served = addServing(timeline, start);
    swap = served.swap;
    return served.length;
  });
  phase('sip', 0, (start) => timeline.addMove('sip', start));
  phase('cheers', 0, (start) => timeline.addMove('cheers', start));
  phase('lift', 1200, (start) => { addCase(timeline, start, 1200, true); });
  phase('turn', 1000, (start) => { addTurn(timeline, start, 1000, true); });
  phase('back', 0, (start) => addWalk(timeline, start, steps, far, 0));
  phase('turn', 1000, (start) => { addTurn(timeline, start, 1000, false); });
  phase('set', 1200, (start) => { addCase(timeline, start, 1200, false); });
  phase('stand', 300, () => undefined);
  add('held', now, HERE);
  add('hand', now, SLEEVED);
  const parts = Object.fromEntries(Object.entries(timeline.tracks).map(([part, frames]) => {
    const sorted = frames.map((frame, index) => [...frame, index]).sort((a, b) => a[0] - b[0] || a[3] - b[3]);
    const open = sorted[0][0] > 0 ? [[0, sorted[0][1]]] : [];
    const last = sorted[sorted.length - 1];
    const close = last[0] < now ? [[now, last[1]]] : [];
    return [part, [...open, ...sorted, ...close].map(([when, pose, easing]) => [Math.min(1, when / now), pose, easing])];
  }));
  return { name: 'journey', length: now, parts, phases, swap, isCalm: true, givesCup: true };
}
