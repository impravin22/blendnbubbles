import fs from 'fs';
import path from 'path';
import { render } from '@testing-library/react';
import MascotDrawing from './MascotDrawing';
import MascotShop from './MascotShop';
import { keyframes } from './mascotMoves';
import { PARTS } from './mascotParts';
import { GROUND } from './mascotRig';
import { createJourney, SERVED, STEP_PERCENT, walkPose } from './mascotStory';

const STANDING = 'translate(0px, 0px) rotate(0deg) scale(1, 1)';
const RAD = Math.PI / 180;

/** A part's pose at a moment, holding the last frame before it. */
function poseAt(piece, part, moment) {
  const frames = piece.parts[part] ?? [[0, {}]];
  return [...frames].reverse().find(([when]) => when * piece.length <= moment + 0.01)[1];
}

const isSeen = (piece, part, moment) => (poseAt(piece, part, moment).solid ?? 0) === 1;
const phase = (piece, name, index = 0) => piece.phases.filter((each) => each.name === name)[index];

describe.each([['for the first time', false], ['with the last cup in hand', true]])('the story %s', (title, hasCup) => {
  const piece = createJourney(6, hasCup);

  test('tells its phases in order, one straight after another', () => {
    const order = ['stand', 'pack', 'lift', 'out', 'set', 'order', 'serve', 'sip', 'cheers', 'lift', 'turn', 'back', 'turn', 'set', 'stand'];
    expect(piece.phases.map(({ name }) => name)).toEqual(hasCup ? order : order.filter((name) => name !== 'pack'));
    piece.phases.slice(1).forEach(({ start }, index) => expect(start).toBe(piece.phases[index].end));
    expect(piece.phases[0].start).toBe(0);
    expect(piece.phases[piece.phases.length - 1].end).toBe(piece.length);
    piece.phases.forEach(({ start, end }) => expect(end).toBeGreaterThan(start));
  });

  test('moves only parts the scene has', () => {
    const { container } = render(<div><MascotShop /><div data-part="walk" /><MascotDrawing hasCase /></div>);
    Object.keys(piece.parts).forEach((part) => expect(container.querySelector(`[data-part="${part}"]`)).not.toBeNull());
  });

  test('keeps its frames in order and uses no number that is not one', () => {
    Object.values(piece.parts).forEach((frames) => {
      const played = keyframes(frames);
      const offsets = played.map(({ offset }) => offset);
      expect(offsets).toEqual([...offsets].sort((a, b) => a - b));
      expect([offsets[0], offsets[offsets.length - 1]]).toEqual([0, 1]);
      played.forEach(({ transform }) => expect(transform).not.toMatch(/NaN|Infinity|undefined/));
    });
  });

  test('gives it the cup at the counter and not before', () => {
    const serve = phase(piece, 'serve');
    expect(piece.swap).toBeGreaterThan(serve.start);
    expect(piece.swap).toBeLessThan(serve.end);
    const bare = hasCup ? phase(piece, 'pack').end : 0;
    for (let moment = bare; moment < piece.swap; moment += 40) expect(isSeen(piece, 'held', moment)).toBe(false);
    for (let moment = piece.swap + 2; moment <= piece.length; moment += 40) expect(isSeen(piece, 'held', moment)).toBe(true);
    expect(isSeen(piece, 'held', 0)).toBe(hasCup);
  });

  test('hands the cup over with one cup to be seen, never two or none', () => {
    const serve = phase(piece, 'serve');
    for (let moment = serve.start + 40; moment < serve.end; moment += 10) {
      const seen = [isSeen(piece, 'served', moment), isSeen(piece, 'held', moment)].filter(Boolean);
      if (Math.abs(moment - piece.swap) > 2) expect(seen).toHaveLength(1);
    }
  });

  test('sends the cup up from behind the counter', () => {
    const first = piece.parts.served.find(([, pose]) => pose.solid === 1);
    const top = SERVED.y + first[1].y - 150 * first[1].sy;
    expect(top).toBeGreaterThan(SERVED.y);
    expect(SERVED.x + first[1].x).toBeGreaterThan(0);
  });

  test('a hand is there whenever the cup is not', () => {
    for (let moment = 0; moment <= piece.length; moment += 40) {
      expect(isSeen(piece, 'hand', moment) || isSeen(piece, 'held', moment)).toBe(true);
    }
  });

  test('walks out facing the shop and home facing home', () => {
    const facing = (moment) => poseAt(piece, 'yaw', moment).sx ?? 1;
    const out = phase(piece, 'out');
    const back = phase(piece, 'back');
    for (let moment = out.start; moment <= out.end; moment += 60) expect(facing(moment)).toBe(1);
    for (let moment = back.start; moment <= back.end; moment += 60) expect(facing(moment)).toBe(-1);
    const shares = piece.parts.walk.map(([when, { share }]) => [when * piece.length, share]);
    shares.slice(1).forEach(([when, share], index) => {
      const moved = share - shares[index][1];
      if (moved > 0.001) expect(when).toBeLessThanOrEqual(out.end);
      if (moved < -0.001) expect(when).toBeGreaterThan(back.start);
    });
    expect(Math.max(...shares.map(([, share]) => share))).toBeCloseTo(6 * STEP_PERCENT, 3);
  });

  test('ends where it began, standing at home', () => {
    ['stage', 'trunk', 'legL', 'legR', 'footL', 'footR', 'armL', 'lineL', 'handL', 'armR', 'lineR', 'handR', 'face', 'cheeks', 'leaf', 'yaw', 'cup', 'smile'].forEach((part) => {
      const played = keyframes(piece.parts[part]);
      expect(played[played.length - 1].transform).toBe(STANDING);
    });
    expect(piece.parts.walk[piece.parts.walk.length - 1][1].share).toBeCloseTo(0, 6);
    expect(piece.parts.case[0][1]).toEqual(piece.parts.case[piece.parts.case.length - 1][1]);
  });

  test('takes its time, and not too long', () => {
    expect(piece.length).toBeGreaterThan(24000);
    expect(piece.length).toBeLessThan(45000);
  });
});

test('a longer way takes more steps and more time', () => {
  expect(createJourney(12, false).length).toBeGreaterThan(createJourney(6, false).length);
});

describe('walking', () => {
  const ankle = (side, { leg }) => {
    const { at, ankle: [x, y] } = PARTS.legs[side];
    const turn = leg.turn * RAD;
    return [at[0] + x * Math.cos(turn) - y * Math.sin(turn), at[1] + leg.y + x * Math.sin(turn) + y * Math.cos(turn)];
  };

  test.each([0, 1, 2, 3])('the planted foot of step %i stays where it is', (step) => {
    const planted = 1 - (step % 2);
    const places = [0, 0.1, 0.25, 0.5, 0.75, 0.9, 0.999].map((u) => {
      const { poses } = walkPose(step + u);
      return ankle(planted, poses[planted])[0] + (step + u) * (STEP_PERCENT / 100) * PARTS.box[2];
    });
    places.forEach((place) => expect(place).toBeCloseTo(places[0], 4));
  });

  test('the planted foot lies flat on the ground', () => {
    [[27.2, -60], [21.4, 28]].forEach(([high, flat], planted) => {
      [0.05, 0.4, 0.8].forEach((u) => {
        const { poses, ride } = walkPose((planted === 1 ? 0 : 1) + u);
        expect(ankle(planted, poses[planted])[1] + ride + high).toBeCloseTo(GROUND[1], 4);
        expect(poses[planted].leg.turn + poses[planted].foot.turn).toBeCloseTo(flat, 4);
      });
    });
  });

  test('the other foot is off the ground between its landings', () => {
    const { poses } = walkPose(0.5);
    const still = walkPose(1.5).poses[0];
    expect(poses[0].leg.y).toBeLessThan(still.leg.y - 10);
  });
});

// jsdom paints nothing, so this holds the rule itself. The suitcase stands partly
// outside the mascot's box, and Safari leaves that part behind when the box is
// given a layer only as the walk starts.
test('the mascot that walks keeps a layer of its own', () => {
  const css = fs.readFileSync(path.join(__dirname, 'site.css'), 'utf8');
  expect(css).toMatch(/\.scene\.lively \.m-walk \{[^}]*will-change: transform;/);
});
