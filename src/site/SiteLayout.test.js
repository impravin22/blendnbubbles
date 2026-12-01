import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NAV_LINKS } from './SiteLayout';
import { renderRoute } from './testPage';

const mainNav = () => screen.getByRole('navigation', { name: 'Main' });

beforeEach(() => {
  window.localStorage.clear();
  document.documentElement.removeAttribute('data-theme');
});

test('links every public page, and marks the one being read', () => {
  renderRoute('/offers');
  NAV_LINKS.forEach(({ to, label }) => expect(within(mainNav()).getByRole('link', { name: label })).toHaveAttribute('href', to));
  expect(within(mainNav()).getByRole('link', { name: 'Offers' })).toHaveAttribute('aria-current', 'page');
  expect(within(mainNav()).getByRole('link', { name: 'Menu' })).not.toHaveAttribute('aria-current');
});

test('only the current link carries the mark, and every link keeps room for its bold form', () => {
  renderRoute('/story');
  const links = within(mainNav()).getAllByRole('link');
  // eslint-disable-next-line testing-library/no-node-access
  expect(links.filter((link) => link.querySelector('.nav-mark')).map((link) => link.textContent)).toEqual(['Story']);
  links.forEach((link) => expect(link).toHaveAttribute('data-label', link.textContent));
});

test('moving to a page starts at its top with focus on its heading', () => {
  const scrollTo = jest.spyOn(window, 'scrollTo').mockImplementation(() => {});
  renderRoute('/');
  expect(scrollTo).not.toHaveBeenCalled();
  userEvent.click(within(mainNav()).getByRole('link', { name: 'Story' }));
  expect(screen.getByRole('heading', { level: 1, name: 'From Taiwan to Kolkata' })).toHaveFocus();
  expect(scrollTo).toHaveBeenCalledWith(0, 0);
  expect(document.title).toBe('Our story | Blend N Bubbles');
  scrollTo.mockRestore();
});

test('a dead link asks search engines to skip it, and the next page asks them back', () => {
  const robots = document.createElement('meta');
  robots.name = 'robots';
  document.head.append(robots);
  renderRoute('/no-such-page');
  expect(robots.content).toBe('noindex');
  userEvent.click(screen.getByRole('link', { name: 'See the menu' }));
  expect(robots.content).toBe('index, follow');
  robots.remove();
});

test('Stores stays marked while one of the stores is being read', () => {
  renderRoute('/stores/new-town');
  expect(within(mainNav()).getByRole('link', { name: 'Stores' })).toHaveClass('active');
});

test('the skip link moves focus to the page heading', () => {
  renderRoute('/stores/barrackpore');
  userEvent.click(screen.getByRole('link', { name: 'Skip to content' }));
  expect(screen.getByRole('heading', { level: 1 })).toHaveFocus();
});

test('the phone menu opens, closes on Escape and returns focus, and closes after a choice', () => {
  renderRoute('/');
  const button = screen.getByRole('button', { name: 'Navigation' });
  expect(button).toHaveAttribute('aria-expanded', 'false');
  userEvent.click(button);
  expect(button).toHaveAttribute('aria-expanded', 'true');
  expect(mainNav()).toHaveClass('open');
  userEvent.keyboard('{esc}');
  expect(mainNav()).not.toHaveClass('open');
  expect(button).toHaveFocus();
  userEvent.click(button);
  userEvent.click(within(mainNav()).getByRole('link', { name: 'Menu' }));
  expect(mainNav()).not.toHaveClass('open');
});

test('the theme button and the New Town day and night control are one state', () => {
  renderRoute('/stores/new-town');
  expect(screen.getByLabelText('Day')).toBeChecked();
  userEvent.click(screen.getByLabelText('Night'));
  expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
  userEvent.click(screen.getByRole('button', { name: 'Switch to light theme' }));
  expect(screen.getByLabelText('Day')).toBeChecked();
});

test('every outside link opens safely', () => {
  ['/', '/order', '/offers', '/stores', '/stores/barrackpore', '/stores/new-town', '/events'].forEach((path) => {
    const { unmount } = renderRoute(path);
    screen.getAllByRole('link').filter((link) => link.getAttribute('target') === '_blank').forEach((link) => {
      expect(link).toHaveAttribute('rel', expect.stringContaining('noopener'));
      expect(link.getAttribute('href')).toMatch(/^https:\/\//);
    });
    unmount();
  });
});

test.each(['/', '/menu', '/order', '/offers', '/stores', '/stores/barrackpore', '/stores/new-town', '/story', '/events', '/boba-catcher', '/p/oh-nails'])(
  '%s has one main heading and a title of its own', (path) => {
    renderRoute(path);
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(document.title).toMatch(/Blend N Bubbles/);
  },
);
