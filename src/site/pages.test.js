import fs from 'fs';
import path from 'path';
import {
  act, fireEvent, render, screen, within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NEW_TOWN_ADDRESS, PHONE_HREF, SHOP_ADDRESS } from '../config';
import { JOIN_STEPS, RULES } from '../loyaltyData';
import { MOMENTS } from '../momentsData';
import { ORDER_APPS } from '../offersData';
import { STORES } from '../storesData';
import { createJourney } from './mascotStory';
import Icon from './Icon';
import { renderRoute } from './testPage';

afterEach(() => jest.useRealTimers());

test('Order links every app', () => {
  renderRoute('/order');
  ORDER_APPS.forEach(({ action, link }) => expect(screen.getByRole('link', { name: action })).toHaveAttribute('href', link));
  expect(screen.getByRole('link', { name: 'Get Toing' })).toBeInTheDocument();
});

test('Loyalty works out a bill, and says how many like it reach the first spend', () => {
  renderRoute('/loyalty');
  const slider = screen.getByRole('slider', { name: 'Your bill before tax' });
  expect(slider).toHaveValue('280');
  expect(slider).toHaveAttribute('aria-valuetext', 'A ₹280 bill earns 14 Bubbles. Spending starts at 25: 2 bills like this, or fill in your profile for 50 more.');
  expect(screen.getByText('14 Bubbles')).toBeInTheDocument();
  expect(document.querySelectorAll('.club-try .boba')).toHaveLength(14);
  fireEvent.change(slider, { target: { value: '600' } });
  expect(screen.getByText('30 Bubbles')).toBeInTheDocument();
  expect(screen.getByText(/Enough to spend on your next visit/)).toBeInTheDocument();
  expect(document.querySelectorAll('.club-try .boba')).toHaveLength(30);
});

test('Loyalty gives the steps in order, the rules and the day they were checked', () => {
  renderRoute('/loyalty');
  const steps = within(document.querySelector('ol.club-steps')).getAllByRole('listitem').map((step) => step.querySelector('h3').textContent);
  expect(steps).toEqual(JOIN_STEPS.map(({ title }) => title));
  RULES.flatMap(({ lines }) => lines).forEach((line) => expect(screen.getByText(line)).toBeInTheDocument());
  expect(screen.getByText('Rules checked on 1 December 2026.')).toBeInTheDocument();
  expect(document.title).toMatch(/^Loyalty club/);
});

test.each(['/', '/offers'])('%s leads to the loyalty club from its own page', (path) => {
  renderRoute(path);
  const main = screen.getByRole('main');
  expect(within(main).getAllByRole('link').some((link) => link.getAttribute('href') === '/loyalty')).toBe(true);
});

test('Story is plain: no students, hardship or quotes', () => {
  renderRoute('/story');
  const text = screen.getByRole('main').textContent;
  expect(text).not.toMatch(/yaar|student|money|seva|magical|homesick|mother|dream|developer|[“”]/i);
  expect(text).toContain('started by three Indians living in Taiwan and a friend in Kolkata');
});

test('Home shows live opening status and sends people to the other pages', () => {
  jest.useFakeTimers('modern').setSystemTime(new Date('2026-12-01T10:00:00Z'));
  renderRoute('/');
  expect(screen.getByText('Open now, until 10 pm')).toBeInTheDocument();
  ['/menu', '/stores/new-town', '/story', '/events', '/order', '/loyalty'].forEach((path) => {
    expect(screen.getAllByRole('link').some((link) => link.getAttribute('href') === path)).toBe(true);
  });
  expect(screen.getByRole('button', { name: 'Replay old to new' })).toBeInTheDocument();
});

test('Home hides the replay for visitors who asked for less motion', () => {
  jest.spyOn(window, 'matchMedia').mockImplementation((media) => ({
    matches: media.includes('reduce'), addEventListener: () => {}, removeEventListener: () => {},
  }));
  renderRoute('/');
  expect(screen.queryByRole('button', { name: 'Replay old to new' })).not.toBeInTheDocument();
  jest.restoreAllMocks();
});

test('Barrackpore gives the address, phone and the hours, the same every day', () => {
  jest.useFakeTimers('modern').setSystemTime(new Date('2026-11-30T10:00:00Z'));
  renderRoute('/stores/barrackpore');
  expect(screen.getByText(SHOP_ADDRESS)).toBeInTheDocument();
  expect(screen.getAllByRole('link').some((link) => link.getAttribute('href') === PHONE_HREF)).toBe(true);
  expect(within(screen.getByRole('main')).getByText('Every day, 12 noon to 10 pm')).toBeInTheDocument();
  expect(screen.getByText('Open now, until 10 pm')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'WhatsApp' }).querySelector('svg')).toHaveClass('whatsapp');
});

test('New Town gives the address, no opening date and no paint colours', () => {
  renderRoute('/stores/new-town');
  expect(screen.getByText(`${NEW_TOWN_ADDRESS}, New Town`)).toBeInTheDocument();
  expect(screen.getByText('Opening date first on Instagram')).toBeInTheDocument();
  expect(screen.queryByText(/colours inside|Midnight Meadow|Burnt Toffee/)).not.toBeInTheDocument();
});

test('Stores offers both shops, and says which is open', () => {
  jest.useFakeTimers('modern').setSystemTime(new Date('2026-11-30T10:00:00Z'));
  renderRoute('/stores');
  const [barrackpore, newTown] = STORES.map(({ name }) => screen.getByRole('link', { name: new RegExp(`See ${name}`) }));
  expect(barrackpore).toHaveAttribute('href', '/stores/barrackpore');
  expect(barrackpore).toHaveTextContent('Open now, until 10 pm');
  expect(newTown).toHaveAttribute('href', '/stores/new-town');
  expect(newTown).toHaveTextContent('Opening soon');
});

test.each(STORES.map(({ path: route, name }) => [route, name]))('%s can switch to the other store', (route, name) => {
  renderRoute(route);
  const choice = within(screen.getByRole('navigation', { name: 'Choose a store' }));
  expect(choice.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual(STORES.map((store) => store.path));
  expect(choice.getByRole('link', { name })).toHaveAttribute('aria-current', 'page');
  const other = STORES.find((store) => store.name !== name);
  userEvent.click(choice.getByRole('link', { name: other.name }));
  expect(screen.getByRole('heading', { level: 1, name: other.name })).toBeInTheDocument();
});

test('Events shows what the shop has run, with its own posts', () => {
  renderRoute('/events');
  MOMENTS.forEach(({ title, when, text, link }) => {
    const tile = screen.getByRole('heading', { level: 3, name: title }).closest('li'); // eslint-disable-line testing-library/no-node-access
    expect(tile).toHaveTextContent(`${when ?? ''}${title}${text}`);
    const posts = within(tile).queryAllByRole('link', { name: `Watch on Instagram: ${title}` });
    expect(posts.map((post) => post.getAttribute('href'))).toEqual(link ? [link] : []);
  });
  MOMENTS.filter(({ link }) => link).forEach(({ link }) => expect(link).toMatch(/^https:\/\/www\.instagram\.com\/blendnbubbles\/reel\/[\w-]+\/$/));
});

test('the mascot is on Home and New Town, once each', () => {
  const mascot = () => screen.getAllByRole('button', { name: /mascot, a smiling fruit/ });
  const { container, unmount } = renderRoute('/');
  expect(mascot()).toHaveLength(1);
  expect(container.querySelectorAll('.m-shop, .m-case')).toHaveLength(2);
  unmount();
  const newTown = renderRoute('/stores/new-town').container;
  expect(mascot()).toHaveLength(1);
  expect(newTown.querySelectorAll('.m-shop, .m-case')).toHaveLength(0);
});

test('the mascot moves until it is paused, and again after', () => {
  const { container } = renderRoute('/');
  const mascot = container.querySelector('.lively');
  expect(mascot).not.toHaveAttribute('data-still');
  const pause = screen.getByRole('button', { name: 'Pause the mascot' });
  userEvent.click(pause);
  expect(mascot).toHaveAttribute('data-still');
  expect(pause).toHaveAccessibleName('Let the mascot move');
  userEvent.click(pause);
  expect(mascot).not.toHaveAttribute('data-still');
});

test('a browser that cannot play the story shows the mascot with its cup', () => {
  const { container } = renderRoute('/');
  expect(container.querySelector('.m-art')).toHaveAttribute('data-cup');
});

describe('the mascot with animations', () => {
  const realObserver = window.IntersectionObserver;
  let made;
  let report;

  beforeEach(() => {
    made = [];
    Element.prototype.animate = jest.fn((frames, options) => {
      const animation = { id: options.id, duration: options.duration, isClock: frames.length === 0, pause: jest.fn(), play: jest.fn(), cancel: jest.fn() };
      made.push(animation);
      return animation;
    });
    window.IntersectionObserver = class { constructor(callback) { report = callback; } observe() {} disconnect() {} };
  });
  afterEach(() => {
    delete Element.prototype.animate;
    window.IntersectionObserver = realObserver;
  });

  const pauseButton = () => screen.getByRole('button', { name: 'Pause the mascot' });
  const resumeButton = () => screen.getByRole('button', { name: 'Let the mascot move' });
  const running = () => made.filter(({ cancel }) => cancel.mock.calls.length === 0);
  const clock = () => made.filter(({ isClock }) => isClock).pop();
  const finish = () => act(() => clock().onfinish());

  // This one comes first: the mascot fetches its drink once for the whole visit.
  test('on Home it fetches its drink first, and has it from then on', () => {
    const { container, unmount } = renderRoute('/');
    const drawing = container.querySelector('.m-art');
    const scene = container.querySelector('.scene');
    expect(drawing).not.toHaveAttribute('data-cup');
    expect(clock().id).toBe('mascot-stand');
    finish();
    expect(clock().id).toBe('mascot-journey');
    expect(scene).toHaveAttribute('data-story');
    // Everything the story moves is really on the page, the walk above all.
    [false, true].forEach((hasCup) => Object.keys(createJourney(6, hasCup).parts).forEach((part) => {
      expect(scene.querySelector(`[data-part="${part}"]`)).not.toBeNull();
    }));
    expect(Element.prototype.animate.mock.contexts ?? Element.prototype.animate.mock.instances).toContain(container.querySelector('.m-walk'));

    userEvent.click(pauseButton());
    running().forEach(({ pause }) => expect(pause).toHaveBeenCalled());
    userEvent.click(resumeButton());
    expect(drawing).not.toHaveAttribute('data-cup');

    finish();
    expect(drawing).toHaveAttribute('data-cup');
    expect(scene).not.toHaveAttribute('data-story');
    const round = [];
    for (let move = 0; move < 9; move += 1) {
      expect(clock().id).toBe('mascot-stand');
      finish();
      round.push(clock().id);
      finish();
    }
    expect(new Set(round).size).toBe(9);
    expect(round).not.toContain('mascot-journey');
    finish();
    expect(clock().id).toBe('mascot-journey');
    unmount();

    const again = renderRoute('/').container;
    expect(again.querySelector('.m-art')).toHaveAttribute('data-cup');
    finish();
    expect(clock().id).not.toBe('mascot-journey');
  });

  test('leaving in the middle of the story ends it', () => {
    const { unmount } = renderRoute('/');
    for (let turn = 0; turn < 40 && clock().id !== 'mascot-journey'; turn += 1) finish();
    expect(clock().id).toBe('mascot-journey');
    const last = clock();
    unmount();
    expect(running()).toHaveLength(0);
    const before = made.length;
    last.onfinish();
    expect(made).toHaveLength(before);
  });

  test('New Town keeps the plain mascot, with its cup and no story', () => {
    const { container } = renderRoute('/stores/new-town');
    expect(container.querySelector('.m-art')).toHaveAttribute('data-cup');
    const names = new Set();
    for (let turn = 0; turn < 44; turn += 1) {
      finish();
      names.add(clock().id);
    }
    expect(names).not.toContain('mascot-journey');
    expect(names.size).toBe(10);
  });

  test('a layout with another number of steps starts the show again from home', () => {
    let steps = '12';
    const real = window.getComputedStyle;
    jest.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => (
      element.classList.contains('scene') ? { getPropertyValue: () => steps } : real(element, pseudo)
    ));
    renderRoute('/');
    finish();
    const before = made.length;
    act(() => { window.dispatchEvent(new Event('resize')); });
    expect(made).toHaveLength(before);
    steps = '6';
    act(() => { window.dispatchEvent(new Event('resize')); });
    expect(running()).toHaveLength(1);
    expect(clock().id).toBe('mascot-stand');
    expect(clock().pause).not.toHaveBeenCalled();
    userEvent.click(pauseButton());
    steps = '12';
    act(() => { window.dispatchEvent(new Event('resize')); });
    expect(resumeButton()).toBeInTheDocument();
    running().forEach(({ pause }) => expect(pause).toHaveBeenCalled());
    userEvent.click(resumeButton());
    window.getComputedStyle.mockRestore();
  });

  test('pressing it in the middle of a move nods at once, and the next move follows', () => {
    renderRoute('/stores/new-town');
    finish();
    const first = clock().id;
    expect(first).not.toBe('mascot-stand');
    userEvent.click(screen.getByRole('button', { name: /mascot.*Play a move$/ }));
    expect(made[made.length - 1].id).toBe('mascot-nod');
    finish();
    expect(clock().id).not.toBe('mascot-stand');
  });

  test('pressing it plays a move, and wakes it when it is paused', () => {
    const { container, unmount } = renderRoute('/');
    expect(new Set(made.map(({ id }) => id))).toEqual(new Set(['mascot-stand']));
    userEvent.click(pauseButton());
    userEvent.click(screen.getByRole('button', { name: /mascot.*Play a move$/ }));
    expect(made.some(({ id }) => id !== 'mascot-stand')).toBe(true);
    expect(container.querySelector('.lively')).not.toHaveAttribute('data-still');
    unmount();
  });

  test('the pause button holds every animation, and releases it', () => {
    renderRoute('/');
    expect(running().length).toBeGreaterThan(0);
    userEvent.click(pauseButton());
    running().forEach(({ pause }) => expect(pause).toHaveBeenCalled());
    running().forEach(({ play }) => play.mockClear());
    userEvent.click(resumeButton());
    running().forEach(({ play }) => expect(play).toHaveBeenCalled());
  });

  test('it rests while it is off the screen', () => {
    const { container } = renderRoute('/');
    act(() => report([{ isIntersecting: true }, { isIntersecting: false }]));
    expect(container.querySelector('.lively')).toHaveAttribute('data-still');
    running().forEach(({ pause }) => expect(pause).toHaveBeenCalled());
    act(() => report([{ isIntersecting: true }]));
    expect(container.querySelector('.lively')).not.toHaveAttribute('data-still');
  });

  test('leaving the page ends every animation, and starts no more', () => {
    const { unmount } = renderRoute('/');
    unmount();
    expect(running()).toHaveLength(0);
    const before = made.length;
    made.forEach((animation) => animation.onfinish?.());
    expect(made).toHaveLength(before);
  });

  test('a pause is kept on the next page', () => {
    const first = renderRoute('/');
    userEvent.click(pauseButton());
    first.unmount();
    const { container } = renderRoute('/stores/new-town');
    expect(container.querySelector('.lively')).toHaveAttribute('data-still');
    userEvent.click(resumeButton());
    expect(container.querySelector('.lively')).not.toHaveAttribute('data-still');
  });
});

test('a browser without IntersectionObserver still shows the mascot', () => {
  const real = window.IntersectionObserver;
  delete window.IntersectionObserver;
  try {
    renderRoute('/');
    expect(screen.getByRole('button', { name: 'Pause the mascot' })).toBeInTheDocument();
  } finally {
    window.IntersectionObserver = real;
  }
});

test('asking for less motion while the page is open stills the mascot', () => {
  let change;
  const query = { matches: false, addEventListener: (name, listener) => { change = listener; }, removeEventListener: () => {} };
  jest.spyOn(window, 'matchMedia').mockImplementation((media) => (
    media.includes('reduce') ? query : { matches: false, addEventListener: () => {}, removeEventListener: () => {} }
  ));
  renderRoute('/');
  expect(screen.getByRole('button', { name: 'Pause the mascot' })).toBeInTheDocument();
  query.matches = true;
  act(() => change());
  expect(screen.getByRole('img', { name: /mascot/ })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /mascot/i })).not.toBeInTheDocument();
  jest.restoreAllMocks();
});

test('for visitors who asked for less motion the mascot is a still picture', () => {
  jest.spyOn(window, 'matchMedia').mockImplementation((media) => ({
    matches: media.includes('reduce'), addEventListener: () => {}, removeEventListener: () => {},
  }));
  const { container } = renderRoute('/');
  const still = screen.getByRole('img', { name: /mascot at the shop with its suitcase and a bubble tea/ });
  expect(still).not.toHaveClass('lively');
  expect(container.querySelector('.at-shop .m-art')).toHaveAttribute('data-cup');
  expect(container.querySelectorAll('.m-shop, .m-case')).toHaveLength(2);
  expect(screen.queryByRole('button', { name: /mascot/ })).not.toBeInTheDocument();
  jest.restoreAllMocks();
});

test('Barrackpore shows three photos of the shop, all in the build', () => {
  renderRoute('/stores/barrackpore');
  const photos = screen.getAllByRole('img').map((image) => image.getAttribute('src')).filter((source) => /barrackpore/.test(source ?? ''));
  expect(photos).toHaveLength(3);
  photos.forEach((source) => expect(fs.existsSync(path.join(__dirname, '..', '..', 'public', source))).toBe(true));
});

test('Boba Catcher starts without a canvas and explains the keys', () => {
  renderRoute('/boba-catcher');
  expect(screen.getByRole('button', { name: 'Start the round' })).toBeInTheDocument();
  expect(screen.getByLabelText(/left and right arrow keys/)).toBeInTheDocument();
});

test('an unknown icon fails loudly instead of rendering nothing', () => {
  const quiet = jest.spyOn(console, 'error').mockImplementation(() => {});
  expect(() => render(<Icon name="no-such-icon" />)).toThrow('Unknown icon: no-such-icon');
  quiet.mockRestore();
});
