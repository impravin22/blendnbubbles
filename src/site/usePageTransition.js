import { useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useLocation, useNavigationType } from 'react-router-dom';
import { prefersStill } from './media';
import { remember, store } from './scrollMemory';

const HEADER_HEIGHT = 64;

// Until then the old page is still what the visitor sees.
const NEW_PAGE_SEEN_MS = 260;

/** The entry's place in the tab's history, which React Router keeps in its state. */
const historyIndex = () => window.history.state?.idx ?? 0;

/**
 * Names the pictures that both pages share, so each one travels to its new
 * place. Only those on screen are named: one from far off the page would fly
 * across it.
 *
 * @param {?Set<string>} allowed Names to keep to, or null to name everything on screen.
 * @returns {Set<string>} The names given.
 */
export function nameShared(allowed = null) {
  const given = new Set();
  document.querySelectorAll('[data-morph]').forEach((element) => {
    const name = element.dataset.morph;
    const { top, bottom, width } = element.getBoundingClientRect();
    const isSeen = width > 0 && bottom > HEADER_HEIGHT && top < window.innerHeight;
    const isNamed = isSeen && !given.has(name) && (!allowed || allowed.has(name));
    element.style.viewTransitionName = isNamed ? `shared-${name}` : '';
    if (isNamed) given.add(name);
  });
  return given;
}

/** Whether a click made during a transition can be passed on to what lies under it. */
function canPassOn(event, startedAt) {
  const isPlain = event.button === 0 && event.detail < 2 && !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey);
  // The header never moves; the rest is the new page once that can be seen.
  return isPlain && (event.clientY < HEADER_HEIGHT || performance.now() - startedAt > NEW_PAGE_SEEN_MS);
}

/** Keeps the scroll position of whichever entry is on screen. */
function useScrollMemory(shownKey) {
  useLayoutEffect(() => {
    const before = window.history.scrollRestoration;
    // The page is put back to its place by SiteLayout, once it is on screen.
    window.history.scrollRestoration = 'manual';
    const note = () => remember(shownKey.current, window.scrollY);
    window.addEventListener('scroll', note, { passive: true });
    window.addEventListener('pagehide', store);
    return () => {
      window.history.scrollRestoration = before;
      window.removeEventListener('scroll', note);
      window.removeEventListener('pagehide', store);
      store();
    };
  }, [shownKey]);
}

/**
 * Moves from page to page: the old page slides away as the new one slides in,
 * in the direction of travel, while the header stays put and shared pictures
 * travel. Browsers without view transitions, and visitors who asked for less
 * motion, get the new page at once.
 *
 * @returns {{location: Object, arrivedBy: string}} The location to show, which follows the address bar one step
 *     behind while a transition is prepared, and how the visitor got there.
 */
function usePageTransition() {
  const location = useLocation();
  const arrivedBy = useNavigationType();
  const [shown, setShown] = useState({ location, arrivedBy });
  const latest = useRef(location);
  const shownKey = useRef(location.key);
  const index = useRef(historyIndex());
  const browserAnimates = useRef(false);
  useScrollMemory(shownKey);

  // A swipe back is already drawn by the browser; drawing it again would show it twice.
  useLayoutEffect(() => {
    const note = (event) => { browserAnimates.current = Boolean(event.hasUAVisualTransition); };
    window.addEventListener('popstate', note, true);
    return () => window.removeEventListener('popstate', note, true);
  }, []);

  useLayoutEffect(() => {
    if (location === latest.current) return;
    // Only the entry on screen has a position; one that was overtaken does not.
    remember(shownKey.current, window.scrollY);
    const isBack = arrivedBy === 'POP' && historyIndex() < index.current;
    const isDrawn = arrivedBy === 'POP' && browserAnimates.current;
    const isSamePage = location.pathname === latest.current.pathname;
    index.current = historyIndex();
    latest.current = location;
    // A newer move may overtake this one while it is prepared; only the latest is shown.
    const show = () => {
      if (latest.current !== location) return;
      shownKey.current = location.key;
      setShown({ location, arrivedBy });
    };

    if (isSamePage || isDrawn || arrivedBy === 'REPLACE' || !document.startViewTransition || prefersStill()) {
      show();
      return;
    }
    const root = document.documentElement;
    const startedAt = performance.now();
    root.dataset.travel = isBack ? 'back' : 'forward';
    const shared = nameShared();
    const transition = document.startViewTransition(() => {
      flushSync(show);
      nameShared(shared);
    });
    // The browser lets nothing be clicked while it draws a transition. A click
    // then means the visitor is ahead of it: finish at once and pass it on.
    const passOn = (event) => {
      if (event.target !== root) return;
      const { clientX, clientY } = event;
      const isWanted = canPassOn(event, startedAt);
      transition.skipTransition();
      if (!isWanted) return;
      transition.finished.then(() => document.elementFromPoint(clientX, clientY)?.click?.(), () => undefined);
    };
    root.addEventListener('click', passOn);
    const tidy = () => {
      root.removeEventListener('click', passOn);
      if (latest.current !== location) return;
      delete root.dataset.travel;
      nameShared(new Set());
    };
    transition.ready?.catch(() => undefined); // Overtaken by a newer move.
    transition.finished.then(tidy, tidy);
  }, [location, arrivedBy]);

  return shown;
}

export default usePageTransition;
