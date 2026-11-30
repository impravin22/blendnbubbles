import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useLocation, useNavigationType } from 'react-router-dom';
import { prefersStill } from './media';

const SCROLL_KEY = 'bnb-scroll';
const HEADER_HEIGHT = 64;

function readPositions() {
  try {
    return JSON.parse(window.sessionStorage.getItem(SCROLL_KEY)) ?? {};
  } catch {
    return {}; // Storage blocked or unreadable: pages open at their top.
  }
}

function savePosition(key) {
  try {
    window.sessionStorage.setItem(SCROLL_KEY, JSON.stringify({ ...readPositions(), [key]: window.scrollY }));
  } catch {
    // Storage blocked: Back opens the page at its top.
  }
}

/** Where the visitor left a history entry, or the top. */
export function positionOf(key) {
  const saved = readPositions()[key];
  return Number.isFinite(saved) ? saved : 0;
}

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
  const index = useRef(historyIndex());

  // The page is put back to its place by SiteLayout, once it is on screen.
  useEffect(() => {
    const before = window.history.scrollRestoration;
    window.history.scrollRestoration = 'manual';
    const keep = () => savePosition(latest.current.key);
    window.addEventListener('pagehide', keep);
    return () => {
      window.history.scrollRestoration = before;
      window.removeEventListener('pagehide', keep);
    };
  }, []);

  useLayoutEffect(() => {
    if (location === latest.current) return;
    savePosition(latest.current.key);
    const root = document.documentElement;
    const isBack = arrivedBy === 'POP' && historyIndex() < index.current;
    index.current = historyIndex();
    const isSamePage = location.pathname === latest.current.pathname;
    latest.current = location;
    // A newer move may overtake this one while it is prepared; only the latest is shown.
    const show = () => { if (latest.current === location) setShown({ location, arrivedBy }); };

    if (isSamePage || arrivedBy === 'REPLACE' || !document.startViewTransition || prefersStill()) {
      show();
      return;
    }
    root.dataset.travel = isBack ? 'back' : 'forward';
    const shared = nameShared();
    const transition = document.startViewTransition(() => {
      flushSync(show);
      nameShared(shared);
    });
    // The browser lets nothing be clicked while it draws a transition. A click
    // then means the visitor is ahead of it: finish at once and pass the click on.
    const passOn = (event) => {
      if (event.target !== root) return;
      transition.skipTransition();
      transition.finished.then(() => document.elementFromPoint(event.clientX, event.clientY)?.click?.());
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
