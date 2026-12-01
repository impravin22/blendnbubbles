import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App, { LoadBoundary, isStaffPath, reload } from './App';
import { PARTNERS, PARTNER_KINDS } from './partnerOrderData';

const visit = (path) => {
  window.history.pushState({}, '', path);
  return render(<App />);
};

// Loading each half for the first time is slow on a cold run; do it once, up front.
beforeAll(() => Promise.all([import('./site/SiteRoutes'), import('./StaffRoutes')]), 30000);

afterEach(() => {
  window.history.pushState({}, '', '/');
  window.localStorage.clear();
});

// Every public route through the real router, so a dropped <Route> fails here
// and not on the live site: the release workflow only checks that files exist.
test.each([
  ['/', 'Every bubble tells a story'],
  ['/menu', 'Menu'],
  ['/order', 'Order'],
  ['/offers', 'Same boba, smaller bill'],
  ['/stores', 'Choose a store'],
  ['/stores/barrackpore', 'Barrackpore'],
  ['/stores/new-town', 'New Town'],
  ['/story', 'From Taiwan to Kolkata'],
  ['/events', 'We bring the counter to you'],
  ['/boba-catcher', 'Boba Catcher'],
  ['/no-such-page', 'This page isn’t here'],
])('%s shows its own page', async (path, heading) => {
  visit(path);
  expect(await screen.findByRole('heading', { level: 1, name: heading })).toBeInTheDocument();
});

test.each([['/visit', '/stores/barrackpore'], ['/new-town', '/stores/new-town'], ['/#contact', '/stores/barrackpore']])('%s now leads to %s', async (from, to) => {
  const before = window.history.length;
  visit(from);
  await screen.findByRole('navigation', { name: 'Choose a store' });
  expect(window.location.pathname).toBe(to);
  // The old address is replaced, not left behind for Back to land on again.
  expect(window.history.length).toBe(before + 1);
});

// The headline behaviour of the season close: /play/football serves the Hall of
// Fame, not the shootout.
describe('/play/football', () => {
  test('serves the closed-season gate instead of the penalty shootout', async () => {
    visit('/play/football');
    expect(await screen.findByRole('heading', { name: /the shootout is closed/i })).toBeInTheDocument();
    expect(screen.queryByLabelText(/your name/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /start|play|shoot/i })).not.toBeInTheDocument();
  });

  test('reveals the Hall of Fame once the code has been accepted', async () => {
    window.localStorage.setItem('bnbHallOfFameUnlocked', 'true');
    visit('/play/football');
    expect(await screen.findByRole('tablist', { name: /ranking/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /hall of fame/i })).toBeInTheDocument();
  });
});

test('/reports is not on the public site: the sales dashboard is hidden', async () => {
  visit('/reports');
  expect(await screen.findByRole('heading', { level: 1, name: 'This page isn’t here' })).toBeInTheDocument();
  expect(screen.queryByText(/sales dashboard|access token/i)).not.toBeInTheDocument();
});

test('/play still serves the full shop game', async () => {
  visit('/play');
  expect(await screen.findByRole('button', { name: /start game/i })).toBeInTheDocument();
});

// Partner URLs are printed on physical coupon QRs. A dropped or renamed route
// cannot be recalled once the coupons are out, so every partner page and the
// legacy /nail QR are asserted through <App />.
describe('partner order routes', () => {
  test.each(PARTNERS.map((partner) => [partner.slug, partner]))('/p/%s serves that partner\'s order page', async (slug, partner) => {
    visit(`/p/${slug}`);
    const copy = PARTNER_KINDS[partner.kind];
    expect(await screen.findByRole('heading', { level: 1, name: `${copy.title} ${copy.titleAccent}` })).toBeInTheDocument();
    expect(screen.getByText(new RegExp(`^${partner.name} clients get 15% off bills of ₹199 and above with code ${partner.code}, until`))).toBeInTheDocument();
  });

  test('the first nail-studio QR, /nail, lands on the Oh Nails page', async () => {
    const before = window.history.length;
    visit('/nail');
    expect(await screen.findByText(/^Oh Nails clients get 15% off.*BNB-OH-NAIL/)).toBeInTheDocument();
    expect(window.location.pathname).toBe('/p/oh-nails');
    expect(window.history.length).toBe(before + 1);
  });

  test('an unknown partner link points people to the menu instead of a blank page', async () => {
    visit('/p/not-a-partner');
    expect(await screen.findByRole('heading', { name: /this offer link isn’t active/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /full menu/i })).toHaveAttribute('href', '/menu');
  });
});

describe('the two halves of the site', () => {
  test.each([
    ['/play', true], ['/play/', true], ['/Play', true], ['/play/football', true], ['/partners', true], ['/reports', false],
    ['/', false], ['/menu', false], ['/p/oh-nails', false], ['/boba-catcher', false], ['/played', false],
  ])('%s: previous styles is %s', (path, expected) => {
    expect(isStaffPath(path)).toBe(expected);
  });

  test('a page whose code cannot be fetched offers another try instead of a blank screen', () => {
    const quiet = jest.spyOn(console, 'error').mockImplementation(() => {});
    const now = jest.spyOn(reload, 'now').mockImplementation(() => {});
    const Broken = () => { throw new Error('ChunkLoadError'); };
    render(<LoadBoundary><Broken /></LoadBoundary>);
    expect(screen.getByRole('heading', { name: 'This page did not load' })).toBeInTheDocument();
    userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(now).toHaveBeenCalledTimes(1);
    now.mockRestore();
    quiet.mockRestore();
  });

  test.each([['/play', /start game/i], ['/partners', /./]])('%s is served by the half that claims it', async (path, button) => {
    visit(path);
    expect((await screen.findAllByRole('button', { name: button })).length).toBeGreaterThan(0);
    expect(screen.queryByRole('navigation', { name: 'Main' })).not.toBeInTheDocument();
  });

  test('crossing back to the public half also loads a fresh document', async () => {
    const now = jest.spyOn(reload, 'now').mockImplementation(() => {});
    visit('/play');
    await screen.findByRole('button', { name: /start game/i });
    userEvent.click(screen.getByRole('link', { name: 'View Our Menu' }));
    expect(now).toHaveBeenCalledTimes(1);
    now.mockRestore();
  });

  test('crossing from one half to the other loads a fresh document, so stylesheets never mix', async () => {
    const now = jest.spyOn(reload, 'now').mockImplementation(() => {});
    visit('/menu');
    await screen.findByRole('heading', { level: 1, name: 'Menu' });
    expect(now).not.toHaveBeenCalled();
    act(() => {
      window.history.pushState({}, '', '/play');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(now).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument();
    now.mockRestore();
  });
});
