import React, {
  useEffect, useLayoutEffect, useRef, useState,
} from 'react';
import {
  Link, NavLink, Outlet, useLocation,
} from 'react-router-dom';
import { FACEBOOK_URL, FSSAI_LICENCE, INSTAGRAM_URL } from '../config';
import { useTheme } from '../ThemeContext';
import Icon from './Icon';
import { Mark, Word } from './Logo';
import { positionOf } from './usePageTransition';
import { warmImages } from './warmImages';

export const NAV_LINKS = Object.freeze([
  { to: '/menu', label: 'Menu' },
  { to: '/offers', label: 'Offers' },
  { to: '/new-town', label: 'New Town' },
  { to: '/story', label: 'Story' },
  { to: '/events', label: 'Events' },
  { to: '/boba-catcher', label: 'Play' },
  { to: '/visit', label: 'Visit' },
]);

function Header() {
  const { theme, toggleTheme } = useTheme();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const burger = useRef(null);

  useEffect(() => { setOpen(false); }, [pathname]);

  useEffect(() => {
    if (!open) return undefined;
    const closeOnEscape = (event) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      burger.current?.focus();
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [open]);

  return (
    <header className="nav">
      <div className="wrap">
        <Link className="brand" to="/" aria-label="Blend N Bubbles, home"><Mark /><Word /></Link>
        <nav className={open ? 'links open' : 'links'} id="links" aria-label="Main">
          {NAV_LINKS.map(({ to, label }) => (
            <NavLink key={to} to={to} data-label={label}>
              {({ isActive }) => <>{label}{isActive ? <span className="nav-mark" aria-hidden="true" /> : null}</>}
            </NavLink>
          ))}
        </nav>
        <div className="tools">
          <NavLink className="btn btn-more order-btn" to="/order">Order</NavLink>
          <button
            className="btn btn-more btn-icon"
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          >
            <span className="swap"><span className="sun"><Icon name="sun" /></span><span className="moon"><Icon name="moon" /></span></span>
          </button>
          <button
            ref={burger}
            className="btn btn-more btn-icon burger"
            type="button"
            aria-expanded={open}
            aria-controls="links"
            aria-label="Navigation"
            onClick={() => setOpen((current) => !current)}
          >
            <Icon name="menu" />
          </button>
        </div>
      </div>
    </header>
  );
}

function Footer() {
  return (
    <footer className="foot">
      <div className="wrap">
        <Link to="/" aria-label="Blend N Bubbles, home"><Word /></Link>
        <ul>
          <li><Link to="/menu">Menu</Link></li>
          <li><Link to="/order">Order</Link></li>
          {NAV_LINKS.slice(1).map(({ to, label }) => <li key={to}><Link to={to}>{label}</Link></li>)}
          <li><a href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer">Instagram</a></li>
          <li><a href={FACEBOOK_URL} target="_blank" rel="noopener noreferrer">Facebook</a></li>
        </ul>
        <small>
          © 2025 to 2026 Blend N Bubbles. FSSAI {FSSAI_LICENCE}. Shop and cup pictures are design renders; drink photos
          show the previous cup.
        </small>
      </div>
    </footer>
  );
}

/**
 * Header, footer, focus and scroll handling shared by every public page.
 *
 * @param {{arrivedBy: string}} props How the visitor got here: POP for Back, Forward and first loads.
 */
function SiteLayout({ arrivedBy }) {
  const { pathname, key } = useLocation();
  const main = useRef(null);
  const lastPath = useRef(null);

  // A new page starts at the top with focus on its heading, as a full page load
  // would; Back and Forward return to where the visitor was. Done before paint,
  // so a page transition captures the page in its place. The first page keeps
  // the browser's own focus.
  useLayoutEffect(() => {
    if (lastPath.current === pathname) return;
    const isFirst = lastPath.current === null;
    lastPath.current = pathname;
    const position = arrivedBy === 'POP' ? positionOf(key) : 0;
    if (!isFirst || position > 0) window.scrollTo(0, position);
    if (!isFirst) main.current?.querySelector('h1')?.focus({ preventScroll: true });
  }, [pathname, key, arrivedBy]);

  useEffect(() => warmImages(), []);

  const skip = (event) => {
    event.preventDefault();
    main.current?.querySelector('h1')?.focus();
  };

  return (
    <>
      <a className="skip" href="#main-content" onClick={skip}>Skip to content</a>
      <Header />
      <main id="main-content" ref={main} tabIndex={-1}><Outlet /></main>
      <Footer />
    </>
  );
}

export default SiteLayout;
