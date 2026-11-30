import fs from 'fs';
import path from 'path';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NEW_TOWN_ADDRESS, PHONE_HREF, SHOP_ADDRESS } from '../config';
import { ORDER_APPS } from '../offersData';
import Icon from './Icon';
import { renderRoute } from './testPage';

afterEach(() => jest.useRealTimers());

test('Order links every app, with Toing left out', () => {
  renderRoute('/order');
  ORDER_APPS.forEach(({ action, link }) => expect(screen.getByRole('link', { name: action })).toHaveAttribute('href', link));
  expect(screen.queryByText(/toing/i)).not.toBeInTheDocument();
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
  ['/menu', '/new-town', '/story', '/events', '/order'].forEach((path) => {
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

test('Visit gives the address, phone and the hours, the same every day', () => {
  jest.useFakeTimers('modern').setSystemTime(new Date('2026-11-30T10:00:00Z'));
  renderRoute('/visit');
  expect(screen.getByText(SHOP_ADDRESS)).toBeInTheDocument();
  expect(screen.getAllByRole('link').some((link) => link.getAttribute('href') === PHONE_HREF)).toBe(true);
  expect(screen.getByText('Every day, 12 noon to 10 pm')).toBeInTheDocument();
  expect(screen.getByText('Open now, until 10 pm')).toBeInTheDocument();
});

test('New Town gives the address, no opening date and no paint colours', () => {
  renderRoute('/new-town');
  expect(screen.getByText(`${NEW_TOWN_ADDRESS}, New Town`)).toBeInTheDocument();
  expect(screen.getByText('Opening date first on Instagram')).toBeInTheDocument();
  expect(screen.queryByText(/colours inside|Midnight Meadow|Burnt Toffee/)).not.toBeInTheDocument();
});

test('the mascot is on Home and New Town, once each', () => {
  const mascot = () => screen.getAllByRole('button', { name: /mascot, a smiling fruit/ });
  const { unmount } = renderRoute('/');
  expect(mascot()).toHaveLength(1);
  unmount();
  renderRoute('/new-town');
  expect(mascot()).toHaveLength(1);
});

test('the mascot keeps moving until it is pressed, and again after', () => {
  renderRoute('/');
  const mascot = screen.getByRole('button', { name: /mascot.*Pause it$/ });
  expect(mascot).toHaveClass('lively');
  expect(mascot).not.toHaveAttribute('data-still');
  userEvent.click(mascot);
  expect(mascot).toHaveAttribute('data-still');
  expect(mascot).toHaveAccessibleName(/Let it move$/);
  userEvent.click(mascot);
  expect(mascot).not.toHaveAttribute('data-still');
});

test('the mascot rests while it is off the screen', () => {
  let report;
  const real = window.IntersectionObserver;
  window.IntersectionObserver = class { constructor(callback) { report = callback; } observe() {} disconnect() {} };
  renderRoute('/');
  act(() => report([{ isIntersecting: false }]));
  expect(screen.getByRole('button', { name: /mascot/ })).toHaveAttribute('data-still');
  act(() => report([{ isIntersecting: true }]));
  expect(screen.getByRole('button', { name: /mascot/ })).not.toHaveAttribute('data-still');
  window.IntersectionObserver = real;
});

test('for visitors who asked for less motion the mascot is a still picture', () => {
  jest.spyOn(window, 'matchMedia').mockImplementation((media) => ({
    matches: media.includes('reduce'), addEventListener: () => {}, removeEventListener: () => {},
  }));
  renderRoute('/');
  expect(screen.getByRole('img', { name: /mascot/ })).not.toHaveClass('lively');
  expect(screen.queryByRole('button', { name: /mascot/ })).not.toBeInTheDocument();
  jest.restoreAllMocks();
});

test('Visit shows three photos of the Barrackpore shop, all in the build', () => {
  renderRoute('/visit');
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
