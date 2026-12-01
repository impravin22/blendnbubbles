import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BAR_COLOURS, THEME_KEY, ThemeProvider, useTheme } from './ThemeContext';

function Probe() {
  const { theme, toggleTheme } = useTheme();
  return <button type="button" onClick={toggleTheme}>{theme}</button>;
}

const show = () => render(<ThemeProvider><Probe /></ThemeProvider>);

function useDevice(isDark) {
  let listener = () => {};
  jest.spyOn(window, 'matchMedia').mockImplementation(() => ({
    matches: isDark,
    addEventListener: (_type, next) => { listener = next; },
    removeEventListener: () => {},
  }));
  return (matches) => act(() => listener({ matches }));
}

afterEach(() => {
  jest.restoreAllMocks();
  window.localStorage.clear();
  document.documentElement.removeAttribute('data-theme');
});

test.each([[true, 'dark'], [false, 'light']])('with no choice made, a device set to dark (%s) gives %s', (isDark, expected) => {
  useDevice(isDark);
  show();
  expect(screen.getByRole('button')).toHaveTextContent(expected);
  expect(document.documentElement).toHaveAttribute('data-theme', expected);
  expect(window.localStorage.getItem(THEME_KEY)).toBeNull();
});

test('follows the device when it changes, until a choice is made', () => {
  const changeDevice = useDevice(false);
  show();
  changeDevice(true);
  expect(screen.getByRole('button')).toHaveTextContent('dark');
  userEvent.click(screen.getByRole('button'));
  changeDevice(true);
  expect(screen.getByRole('button')).toHaveTextContent('light');
});

test('remembers a choice', () => {
  useDevice(false);
  show();
  userEvent.click(screen.getByRole('button'));
  expect(window.localStorage.getItem(THEME_KEY)).toBe('dark');
  expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
});

test('a choice lasts across visits while the device differs', () => {
  useDevice(true);
  window.localStorage.setItem(THEME_KEY, 'light');
  show();
  expect(screen.getByRole('button')).toHaveTextContent('light');
  expect(window.localStorage.getItem(THEME_KEY)).toBe('light');
});

test('choosing what the device already shows goes back to following the device', () => {
  const changeDevice = useDevice(true);
  show();
  userEvent.click(screen.getByRole('button'));
  expect(window.localStorage.getItem(THEME_KEY)).toBe('light');
  userEvent.click(screen.getByRole('button'));
  expect(screen.getByRole('button')).toHaveTextContent('dark');
  expect(window.localStorage.getItem(THEME_KEY)).toBeNull();
  changeDevice(false);
  expect(screen.getByRole('button')).toHaveTextContent('light');
  expect(document.documentElement).toHaveAttribute('data-theme', 'light');
});

test('a choice ends when the device comes round to it', () => {
  const changeDevice = useDevice(true);
  show();
  userEvent.click(screen.getByRole('button'));
  changeDevice(false);
  expect(screen.getByRole('button')).toHaveTextContent('light');
  expect(window.localStorage.getItem(THEME_KEY)).toBeNull();
  changeDevice(true);
  expect(screen.getByRole('button')).toHaveTextContent('dark');
});

test('a saved choice that matches the device is dropped on arrival, the previous site\'s too', () => {
  const changeDevice = useDevice(true);
  window.localStorage.setItem(THEME_KEY, 'dark');
  window.localStorage.setItem('theme', 'dark');
  show();
  expect(window.localStorage.getItem(THEME_KEY)).toBeNull();
  expect(window.localStorage.getItem('theme')).toBeNull();
  changeDevice(false);
  expect(screen.getByRole('button')).toHaveTextContent('light');
});

test('carries over a dark choice from the previous site, but not its automatic light', () => {
  useDevice(false);
  window.localStorage.setItem('theme', 'dark');
  const { unmount } = show();
  expect(screen.getByRole('button')).toHaveTextContent('dark');
  unmount();
  jest.restoreAllMocks();
  useDevice(true);
  window.localStorage.setItem('theme', 'light');
  show();
  expect(screen.getByRole('button')).toHaveTextContent('dark');
});

test('ignores a stored value that is not a theme', () => {
  useDevice(false);
  window.localStorage.setItem(THEME_KEY, '"><script>alert(1)</script>');
  show();
  expect(document.documentElement).toHaveAttribute('data-theme', 'light');
});

test('the browser bar takes the colour of the theme on show, not of the device', () => {
  useDevice(true);
  const bars = ['light', 'dark'].map((scheme) => {
    const bar = document.createElement('meta');
    bar.setAttribute('name', 'theme-color');
    bar.setAttribute('media', `(prefers-color-scheme: ${scheme})`);
    document.head.append(bar);
    return bar;
  });
  show();
  bars.forEach((bar) => expect(bar).toHaveAttribute('content', BAR_COLOURS.dark));
  userEvent.click(screen.getByRole('button'));
  bars.forEach((bar) => expect(bar).toHaveAttribute('content', BAR_COLOURS.light));
  bars.forEach((bar) => bar.remove());
});

test('works when storage is blocked', () => {
  useDevice(false);
  jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
  jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
  jest.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => { throw new Error('blocked'); });
  show();
  userEvent.click(screen.getByRole('button'));
  expect(screen.getByRole('button')).toHaveTextContent('dark');
  userEvent.click(screen.getByRole('button'));
  expect(screen.getByRole('button')).toHaveTextContent('light');
});
