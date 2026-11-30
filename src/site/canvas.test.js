/**
 * The drawn parts, with a stand-in for the 2D context that jsdom lacks and
 * with frames run by hand. The pixels themselves are checked in a browser.
 */
import { act, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readColour } from './useLogoReveal';
import { renderRoute } from './testPage';

let frames;
let drawn;
let realGetContext;

function fakeContext(canvas) {
  const gradient = { addColorStop: () => {} };
  const ctx = { canvas, createRadialGradient: () => gradient, globalAlpha: 1 };
  ['clearRect', 'beginPath', 'arc', 'fill', 'roundRect', 'moveTo', 'lineTo', 'quadraticCurveTo', 'closePath', 'save',
    'restore', 'translate', 'scale', 'setTransform'].forEach((name) => { ctx[name] = () => {}; });
  ctx.drawImage = () => { drawn += 1; };
  return ctx;
}

/** Runs queued frames until `seconds` have passed since `from`, in milliseconds. */
function runFrames(from, seconds, step = 50) {
  for (let now = from; now <= from + seconds * 1000; now += step) {
    const queued = frames;
    frames = [];
    queued.forEach((callback) => callback(now));
  }
}

beforeEach(() => {
  frames = [];
  drawn = 0;
  realGetContext = HTMLCanvasElement.prototype.getContext;
  const contexts = new WeakMap();
  HTMLCanvasElement.prototype.getContext = function getContext() {
    if (!contexts.has(this)) contexts.set(this, fakeContext(this));
    return contexts.get(this);
  };
  global.Path2D = class Path2D {};
  jest.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => frames.push(callback));
  jest.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => { frames = []; });
  jest.spyOn(performance, 'now').mockReturnValue(0);
  jest.spyOn(Math, 'random').mockReturnValue(0.5);
  jest.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    left: 0, top: 0, width: 420, height: 560, right: 420, bottom: 560,
  });
});

afterEach(() => {
  jest.restoreAllMocks();
  HTMLCanvasElement.prototype.getContext = realGetContext;
  delete global.Path2D;
});

describe('Boba Catcher', () => {
  const board = () => screen.getByLabelText(/left and right arrow keys/);

  // Every drop falls on the middle of the board, where the cup waits, so the round scores.
  test('runs a round to the end, scores and offers another', () => {
    renderRoute('/boba-catcher');
    userEvent.click(screen.getByRole('button', { name: 'Start the round' }));
    expect(board()).toHaveFocus();
    expect(screen.getByText('Round started')).toBeInTheDocument();
    act(() => runFrames(0, 5));
    expect(screen.getByText('15 s')).toBeInTheDocument();
    expect(drawn).toBeGreaterThan(0);
    act(() => runFrames(5050, 16));
    expect(screen.getByRole('button', { name: 'Play again' })).toBeInTheDocument();
    expect(screen.getByText(/^Round over, [1-9]\d* points$/)).toBeInTheDocument();
    expect(frames).toHaveLength(0);
  });

  test('arrow keys and the pointer move the cup without scrolling the page', () => {
    renderRoute('/boba-catcher');
    expect(fireEvent.keyDown(board(), { key: 'ArrowLeft' })).toBe(false);
    expect(fireEvent.keyDown(board(), { key: 'Tab' })).toBe(true);
    fireEvent.keyUp(board(), { key: 'ArrowLeft' });
    fireEvent.pointerMove(board(), { clientX: 10 });
    expect(drawn).toBeGreaterThan(0);
  });

  test('an arrow key held while focus moves away does not carry on', () => {
    renderRoute('/boba-catcher');
    userEvent.click(screen.getByRole('button', { name: 'Start the round' }));
    fireEvent.keyDown(board(), { key: 'ArrowLeft' });
    fireEvent.blur(board());
    act(() => runFrames(0, 19));
    act(() => runFrames(19050, 3));
    expect(screen.getByText(/^Round over, [1-9]\d* points$/)).toBeInTheDocument();
  });

  test('draws square corners where the browser has no rounded ones', () => {
    const { getContext } = HTMLCanvasElement.prototype;
    let boxes = 0;
    HTMLCanvasElement.prototype.getContext = function withoutRoundRect() {
      const ctx = getContext.call(this);
      delete ctx.roundRect;
      ctx.rect = () => { boxes += 1; };
      return ctx;
    };
    renderRoute('/boba-catcher');
    fireEvent.pointerDown(board(), { clientX: 10 });
    expect(boxes).toBeGreaterThan(0);
  });

  test('leaving the page stops the round', () => {
    renderRoute('/boba-catcher');
    userEvent.click(screen.getByRole('button', { name: 'Start the round' }));
    act(() => runFrames(0, 1));
    userEvent.click(screen.getByRole('link', { name: 'Find the shop' }));
    expect(frames).toHaveLength(0);
  });
});

describe('logo reveal', () => {
  const settle = () => act(async () => { await import('./pearls.json'); await Promise.resolve(); await Promise.resolve(); });
  // eslint-disable-next-line testing-library/no-node-access
  const lettering = () => screen.getByRole('img', { name: /established 2025/ }).querySelector('.type');

  test('replays from the old logo to the new one, then leaves the page as it was', async () => {
    renderRoute('/');
    await settle();
    userEvent.click(screen.getByRole('button', { name: 'Replay old to new' }));
    await settle();
    act(() => runFrames(1000, 3));
    expect(drawn).toBeGreaterThan(600);
    expect(lettering().style.opacity).toBe('0');
    act(() => runFrames(4050, 4));
    expect(lettering().style.opacity).toBe('');
    expect(frames).toHaveLength(0);
  });

  test('the story page asks for a replay', async () => {
    renderRoute('/story');
    userEvent.click(screen.getByRole('link', { name: 'Watch the logo change' }));
    await settle();
    act(() => runFrames(1000, 3));
    expect(drawn).toBeGreaterThan(600);
  });

  test('does nothing for visitors who asked for less motion', async () => {
    jest.spyOn(window, 'matchMedia').mockImplementation((media) => ({
      matches: media.includes('reduce'), addEventListener: () => {}, removeEventListener: () => {},
    }));
    renderRoute('/story');
    userEvent.click(screen.getByRole('link', { name: 'Watch the logo change' }));
    await settle();
    expect(frames).toHaveLength(0);
  });

  test('uses the colours of the theme it plays in, not the one before', async () => {
    const read = jest.spyOn(window, 'getComputedStyle');
    const colourReads = () => read.mock.calls.filter(([element]) => element.tagName === 'SPAN' && element.hidden).length;
    renderRoute('/');
    await settle();
    const before = colourReads();
    userEvent.click(screen.getByRole('button', { name: 'Switch to dark theme' }));
    expect(colourReads()).toBe(before);
    userEvent.click(screen.getByRole('button', { name: 'Replay old to new' }));
    await settle();
    expect(colourReads()).toBe(before + 2);
    window.localStorage.clear();
  });

  test('a replay asked for by the story page happens once', async () => {
    renderRoute('/story');
    userEvent.click(screen.getByRole('link', { name: 'Watch the logo change' }));
    await settle();
    act(() => runFrames(1000, 7));
    drawn = 0;
    userEvent.click(within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', { name: 'Menu' }));
    userEvent.click(screen.getAllByRole('link', { name: 'Blend N Bubbles, home' })[0]);
    await settle();
    act(() => runFrames(9000, 3));
    expect(drawn).toBe(0);
  });

  test('leaving mid-way stops drawing', async () => {
    renderRoute('/story');
    userEvent.click(screen.getByRole('link', { name: 'Watch the logo change' }));
    await settle();
    act(() => runFrames(1000, 2));
    userEvent.click(screen.getByRole('link', { name: 'See the menu' }));
    expect(frames).toHaveLength(0);
  });
});

test('reads a colour token as numbers, and black when there is none', () => {
  jest.spyOn(window, 'getComputedStyle').mockReturnValueOnce({ color: 'rgb(1, 22, 333)' }).mockReturnValueOnce({ color: '' });
  expect(readColour(document.body, '--ink')).toEqual([1, 22, 333]);
  expect(readColour(document.body, '--none')).toEqual([0, 0, 0]);
});
