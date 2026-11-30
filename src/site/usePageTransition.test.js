import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BrowserRouter } from 'react-router-dom';
import { ThemeProvider } from '../ThemeContext';
import SiteRoutes from './SiteRoutes';
import { nameShared, positionOf } from './usePageTransition';
import { canFetchAhead, warmImages } from './warmImages';

const show = (path) => {
  window.history.pushState({ idx: 0, key: 'first' }, '', path);
  return render(<ThemeProvider><BrowserRouter><SiteRoutes /></BrowserRouter></ThemeProvider>);
};
const go = (label) => userEvent.click(within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', { name: label }));
const heading = () => screen.getByRole('heading', { level: 1 }).textContent;
const goBack = async () => {
  const arrived = new Promise((resolve) => window.addEventListener('popstate', resolve, { once: true }));
  await act(async () => { window.history.back(); await arrived; });
};

/** Stands in for the browser's view transitions: the update runs on the next turn, as it does there. */
function fakeTransitions() {
  const started = [];
  document.startViewTransition = jest.fn((update) => {
    let finish;
    const transition = {
      ready: Promise.resolve(),
      finished: new Promise((resolve) => { finish = resolve; }),
      skipTransition: jest.fn(() => finish()),
      travel: document.documentElement.dataset.travel,
      finish: () => finish(),
      run: () => update(),
    };
    started.push(transition);
    return transition;
  });
  return started;
}

let scrollTo;
beforeEach(() => {
  window.sessionStorage.clear();
  scrollTo = jest.spyOn(window, 'scrollTo').mockImplementation((_left, top) => { window.scrollY = top; });
  window.scrollY = 0;
});

afterEach(() => {
  delete document.startViewTransition;
  delete document.documentElement.dataset.travel;
  jest.restoreAllMocks();
  window.history.pushState({}, '', '/');
});

describe('moving between pages', () => {
  test('without view transitions the new page is there at once', () => {
    show('/menu');
    go('Story');
    expect(heading()).toBe('From Taiwan to Kolkata');
  });

  test('keeps the old page until the browser has taken its picture, then shows the new one', async () => {
    const started = fakeTransitions();
    show('/menu');
    go('Story');
    expect(heading()).toBe('Menu');
    expect(started[0].travel).toBe('forward');
    act(() => started[0].run());
    expect(heading()).toBe('From Taiwan to Kolkata');
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus();
    await act(async () => started[0].finish());
    expect(document.documentElement.dataset.travel).toBeUndefined();
  });

  test('Back travels the other way', async () => {
    const started = fakeTransitions();
    show('/menu');
    go('Story');
    act(() => started[0].run());
    await act(async () => started[0].finish());
    await goBack();
    expect(started[1].travel).toBe('back');
  });

  test('a second move overtakes the first', () => {
    const started = fakeTransitions();
    show('/menu');
    go('Story');
    go('Visit');
    act(() => started[0].run());
    expect(heading()).not.toBe('From Taiwan to Kolkata');
    act(() => started[1].run());
    expect(heading()).toBe('Come by for a cup');
  });

  test('a click during the move finishes it and reaches what was clicked', async () => {
    const started = fakeTransitions();
    const target = document.createElement('button');
    target.click = jest.fn();
    document.elementFromPoint = jest.fn(() => target);
    show('/menu');
    go('Story');
    act(() => started[0].run());
    await act(async () => { document.documentElement.dispatchEvent(new MouseEvent('click', { clientX: 5, clientY: 6, bubbles: true })); });
    expect(started[0].skipTransition).toHaveBeenCalledTimes(1);
    expect(document.elementFromPoint).toHaveBeenCalledWith(5, 6);
    expect(target.click).toHaveBeenCalledTimes(1);
    delete document.elementFromPoint;
  });

  test('visitors who asked for less motion get no movement', () => {
    fakeTransitions();
    jest.spyOn(window, 'matchMedia').mockImplementation((media) => ({
      matches: media.includes('reduce'), addEventListener: () => {}, removeEventListener: () => {},
    }));
    show('/menu');
    go('Story');
    expect(document.startViewTransition).not.toHaveBeenCalled();
    expect(heading()).toBe('From Taiwan to Kolkata');
  });

  test('a redirect moves without animation', () => {
    fakeTransitions();
    show('/nail');
    expect(document.startViewTransition).not.toHaveBeenCalled();
    expect(window.location.pathname).toBe('/p/oh-nails');
  });
});

describe('scroll', () => {
  test('a new page starts at the top, and Back returns to where the visitor was', async () => {
    show('/menu');
    window.scrollY = 840;
    go('Story');
    expect(scrollTo).toHaveBeenLastCalledWith(0, 0);
    await goBack();
    expect(heading()).toBe('Menu');
    expect(scrollTo).toHaveBeenLastCalledWith(0, 840);
  });

  test('the browser is asked to leave the scroll alone, and given it back after', () => {
    window.history.scrollRestoration = 'auto';
    const { unmount } = show('/menu');
    expect(window.history.scrollRestoration).toBe('manual');
    unmount();
    expect(window.history.scrollRestoration).toBe('auto');
  });

  test('leaving the site remembers the place', () => {
    show('/menu');
    window.scrollY = 120;
    window.dispatchEvent(new Event('pagehide'));
    expect(Object.values(JSON.parse(window.sessionStorage.getItem('bnb-scroll')))).toEqual([120]);
  });

  test.each([['not json'], ['null'], ['{"k":"9"}']])('a stored value of %s opens the page at its top', (stored) => {
    window.sessionStorage.setItem('bnb-scroll', stored);
    expect(positionOf('k')).toBe(0);
  });

  test('works when storage is blocked', () => {
    jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    show('/menu');
    go('Story');
    expect(heading()).toBe('From Taiwan to Kolkata');
  });
});

describe('shared pictures', () => {
  const placed = [];
  const place = (name, top, width = 100) => {
    const element = document.createElement('div');
    element.dataset.morph = name;
    element.getBoundingClientRect = () => ({ top, bottom: top + 100, width });
    document.body.append(element);
    placed.push(element);
    return element;
  };

  afterEach(() => placed.splice(0).forEach((element) => element.remove()));

  test('names only what is on screen, each name once', () => {
    const seen = place('shop', 200);
    const twin = place('shop', 300);
    const below = place('cup', 5000);
    const hidden = place('mascot', 200, 0);
    expect([...nameShared()]).toEqual(['shop']);
    expect([seen, twin, below, hidden].map((e) => e.style.viewTransitionName || '')).toEqual(['shared-shop', '', '', '']);
  });

  test('keeps to the names the old page had, and clears them after', () => {
    const shop = place('shop', 200);
    const cup = place('cup', 200);
    nameShared(new Set(['cup']));
    expect([shop, cup].map((e) => e.style.viewTransitionName || '')).toEqual(['', 'shared-cup']);
    nameShared(new Set());
    expect(cup.style.viewTransitionName || '').toBe('');
  });
});

describe('fetching the next pictures', () => {
  test.each([
    [undefined, true], [{ effectiveType: '4g' }, true], [{ saveData: true, effectiveType: '4g' }, false],
    [{ effectiveType: '3g' }, false], [{ effectiveType: 'slow-2g' }, false],
  ])('on %j is allowed: %s', (connection, expected) => expect(canFetchAhead(connection)).toBe(expected));

  test('waits until the browser is idle, and can be called off', () => {
    const made = [];
    jest.spyOn(window, 'Image').mockImplementation(function FakeImage() { made.push(this); });
    window.requestIdleCallback = jest.fn(() => 7);
    window.cancelIdleCallback = jest.fn();
    const stop = warmImages();
    expect(made).toHaveLength(0);
    window.requestIdleCallback.mock.calls[0][0]();
    expect(made.map((image) => image.src)).toContain('/site/store-night.webp');
    stop();
    expect(window.cancelIdleCallback).toHaveBeenCalledWith(7);
    delete window.requestIdleCallback;
    delete window.cancelIdleCallback;
  });

  test('uses a timer where there is no idle callback', () => {
    jest.useFakeTimers('modern');
    const made = [];
    jest.spyOn(window, 'Image').mockImplementation(function FakeImage() { made.push(this); });
    const stop = warmImages();
    stop();
    jest.advanceTimersByTime(5000);
    expect(made).toHaveLength(0);
    warmImages();
    jest.advanceTimersByTime(5000);
    expect(made.length).toBeGreaterThan(5);
    jest.useRealTimers();
  });
});
