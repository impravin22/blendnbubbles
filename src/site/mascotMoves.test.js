import { render } from '@testing-library/react';
import MascotDrawing from './MascotDrawing';
import { createDealer, createMove, createShow, keyframes, MOVE_NAMES, MOVES, PAUSE_MS } from './mascotMoves';

const STANDING = 'translate(0px, 0px) rotate(0deg) scale(1, 1)';
// Parts nobody sees until a move shows them, so they may wait where they like.
const HIDDEN = /^(sip|show|across|up|grip|sparks)\d?$/;

function partsOf(container) {
  return new Set([...container.querySelectorAll('[data-part]')].map((part) => part.dataset.part));
}

describe('the moves', () => {
  test('there are nine', () => {
    expect(MOVE_NAMES).toEqual(['wave', 'sip', 'shake', 'cheers', 'hop', 'dance', 'roll', 'toss', 'march']);
  });

  test.each(MOVE_NAMES)('%s moves only parts the drawing has, and takes its time', (name) => {
    const { container } = render(<MascotDrawing />);
    const parts = partsOf(container);
    const { length, parts: tracks } = MOVES[name];
    Object.keys(tracks).forEach((part) => expect(parts).toContain(part));
    expect(length).toBeGreaterThanOrEqual(3000);
    expect(length).toBeLessThanOrEqual(6000);
  });

  test.each(MOVE_NAMES)('%s starts and ends standing, so any move can follow it', (name) => {
    Object.entries(MOVES[name].parts).filter(([part]) => !HIDDEN.test(part)).forEach(([, frames]) => {
      const played = keyframes(frames);
      expect(played[0]).toMatchObject({ offset: 0, transform: STANDING });
      expect(played[played.length - 1]).toMatchObject({ offset: 1, transform: STANDING });
    });
  });

  test.each(MOVE_NAMES)('%s keeps its frames in order and uses no number that is not one', (name) => {
    Object.values(MOVES[name].parts).forEach((frames) => {
      const played = keyframes(frames);
      const offsets = played.map(({ offset }) => offset);
      expect(offsets).toEqual([...offsets].sort((a, b) => a - b));
      expect(offsets[offsets.length - 1]).toBe(1);
      played.forEach(({ transform }) => expect(transform).not.toMatch(/NaN|Infinity|undefined/));
    });
  });

  test.each(MOVE_NAMES)('%s fades only the parts that are hidden while standing', (name) => {
    Object.entries(MOVES[name].parts).forEach(([part, frames]) => {
      const faded = keyframes(frames).filter((frame) => 'opacity' in frame);
      if (!HIDDEN.test(part)) expect(faded).toHaveLength(0);
      if (faded.length) {
        expect(faded[0].opacity).toBe(0);
        expect(faded[faded.length - 1].opacity).toBe(0);
      }
    });
  });
});

describe('the dealer', () => {
  test('plays every move once a round and never the same one twice running', () => {
    const next = createDealer(MOVE_NAMES);
    const dealt = Array.from({ length: MOVE_NAMES.length * 60 }, next);
    dealt.slice(1).forEach((name, index) => expect(name).not.toBe(dealt[index]));
    for (let round = 0; round < 60; round += 1) {
      const start = round * MOVE_NAMES.length;
      expect(new Set(dealt.slice(start, start + MOVE_NAMES.length)).size).toBe(MOVE_NAMES.length);
    }
  });

  test('changes the order from one round to the next', () => {
    const values = [0.1, 0.2, 0.3, 0.9, 0.1, 0.5];
    const next = createDealer(['a', 'b', 'c'], () => values.shift());
    expect(Array.from({ length: 6 }, next)).toEqual(['a', 'b', 'c', 'b', 'c', 'a']);
  });

  test('one move alone still plays', () => {
    const next = createDealer(['wave']);
    expect([next(), next()]).toEqual(['wave', 'wave']);
  });
});

describe('the show', () => {
  let played;
  const clock = () => played.filter(({ frames }) => frames.length === 0).pop();
  const finish = () => clock().onfinish();

  beforeEach(() => {
    played = [];
    Element.prototype.animate = jest.fn(function animate(frames, options) {
      const animation = { element: this, frames, ...options, pause: jest.fn(), play: jest.fn(), cancel: jest.fn() };
      played.push(animation);
      return animation;
    });
  });
  afterEach(() => { delete Element.prototype.animate; });

  function start(names = ['wave', 'hop', 'sip'], events = {}) {
    const { container } = render(<MascotDrawing />);
    const queue = [...names];
    return createShow(container.querySelector('svg'), () => createMove(queue.shift()), events);
  }

  test('stands first, then plays, stands, and plays the next one', () => {
    start();
    expect(clock().id).toBe('mascot-stand');
    finish();
    expect(clock()).toMatchObject({ id: 'mascot-wave', duration: MOVES.wave.length });
    finish();
    expect(clock()).toMatchObject({ id: 'mascot-stand', duration: PAUSE_MS });
    finish();
    expect(clock().id).toBe('mascot-hop');
  });

  test('moves both halves of the right arm together', () => {
    start(['cheers']);
    finish();
    expect(played.filter(({ element }) => element.dataset.part === 'armR')).toHaveLength(2);
  });

  test('a press while standing plays at once; a press during a move plays straight after it', () => {
    const show = start();
    const standing = clock();
    show.play();
    expect(standing.cancel).toHaveBeenCalled();
    expect(clock().id).toBe('mascot-wave');
    show.play();
    expect(clock().id).toBe('mascot-wave');
    finish();
    expect(clock().id).toBe('mascot-hop');
    finish();
    expect(clock().id).toBe('mascot-stand');
  });

  test('being still holds every part, and what starts while still is held too', () => {
    const show = start();
    finish();
    const moving = played.filter(({ id }) => id === 'mascot-wave');
    show.setStill(true);
    moving.forEach((animation) => expect(animation.pause).toHaveBeenCalledTimes(1));
    show.setStill(true);
    moving.forEach((animation) => expect(animation.pause).toHaveBeenCalledTimes(1));
    show.setStill(false);
    moving.forEach((animation) => expect(animation.play).toHaveBeenCalledTimes(1));
    show.setStill(true);
    finish();
    expect(clock().pause).toHaveBeenCalled();
  });

  test('the next piece holds before the last one lets go', () => {
    start();
    finish();
    const moving = played.filter(({ id }) => id === 'mascot-wave');
    moving.filter(({ frames }) => frames.length).forEach(({ fill }) => expect(fill).toBe('both'));
    moving.forEach(({ cancel }) => cancel.mockImplementation(() => expect(clock().id).toBe('mascot-stand')));
    finish();
    moving.forEach(({ cancel }) => expect(cancel).toHaveBeenCalledTimes(1));
  });

  test('tells when a piece starts and when it ends', () => {
    const onStart = jest.fn();
    const onEnd = jest.fn();
    start(['wave', 'hop'], { onStart, onEnd });
    finish();
    expect(onStart).toHaveBeenLastCalledWith(expect.objectContaining({ name: 'wave' }));
    expect(onEnd).not.toHaveBeenCalled();
    finish();
    expect(onEnd).toHaveBeenLastCalledWith(expect.objectContaining({ name: 'wave' }));
  });

  test('a calm piece waits for the idle sway to pass through standing', () => {
    const { container } = render(<MascotDrawing />);
    container.querySelector('.m-sway').getAnimations = () => [{ currentTime: 4400, effect: { getTiming: () => ({ duration: 3400 }) } }];
    const onStart = jest.fn();
    createShow(container.querySelector('svg'), () => ({ ...createMove('hop'), isCalm: true }), { onStart });
    finish();
    expect(clock()).toMatchObject({ id: 'mascot-stand', duration: 2400 });
    expect(onStart).not.toHaveBeenCalled();
    finish();
    expect(clock().id).toBe('mascot-hop');
    expect(onStart).toHaveBeenCalledTimes(1);
  });

  test('ending stops everything', () => {
    const show = start();
    finish();
    const moving = played.filter(({ id }) => id === 'mascot-wave');
    show.end();
    moving.forEach((animation) => expect(animation.cancel).toHaveBeenCalled());
  });
});
