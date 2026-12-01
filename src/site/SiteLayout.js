import React, {
  useEffect, useLayoutEffect, useRef, useState,
} from 'react';
import {
  Link, NavLink, Outlet, useLocation,
} from 'react-router-dom';
import {
  FACEBOOK_URL, FSSAI_LICENCE, INSTAGRAM_URL, PHONE_DISPLAY, PHONE_HREF, SHOP_ADDRESS_SHORT, SHOP_MAPS_URL, WHATSAPP_URL,
} from '../config';
import { HOURS_LABEL } from '../openingHours';
import { useTheme } from '../ThemeContext';
import Icon from './Icon';
import { Mark, Word } from './Logo';
import { positionOf } from './scrollMemory';
import { warmImages } from './warmImages';
import WhatsAppLogo from './WhatsAppLogo';

export const NAV_LINKS = Object.freeze([
  { to: '/menu', label: 'Menu' },
  { to: '/offers', label: 'Offers' },
  { to: '/loyalty', label: 'Loyalty' },
  { to: '/stores', label: 'Stores' },
  { to: '/story', label: 'Story' },
  { to: '/events', label: 'Events' },
  { to: '/boba-catcher', label: 'Play' },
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

const SOCIAL = Object.freeze([
  { icon: 'instagram', label: 'Instagram', link: INSTAGRAM_URL },
  { icon: 'facebook', label: 'Facebook', link: FACEBOOK_URL },
]);

const FOOT_LINKS = Object.freeze([...NAV_LINKS, { to: '/order', label: 'Order' }]);

function Footer() {
  return (
    <footer className="foot">
      <div className="wrap">
        <div className="foot-who">
          <Link className="foot-word" to="/" aria-label="Blend N Bubbles, home"><Word /></Link>
          <p>Taiwanese bubble tea, made to order in Barrackpore.</p>
          {/* Safari drops list semantics when list-style is none. */}
          {/* eslint-disable-next-line jsx-a11y/no-redundant-roles */}
          <ul className="foot-social" role="list">
            {SOCIAL.map(({ icon, label, link }) => (
              <li key={icon}><a href={link} target="_blank" rel="noopener noreferrer" aria-label={label}><Icon name={icon} /></a></li>
            ))}
          </ul>
        </div>
        <nav aria-label="Footer">
          {/* eslint-disable-next-line jsx-a11y/no-redundant-roles */}
          <ul className="foot-links" role="list">{FOOT_LINKS.map(({ to, label }) => <li key={to}><Link className="btn" to={to}>{label}</Link></li>)}</ul>
        </nav>
        <address className="foot-visit">
          <a className="btn" href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer"><WhatsAppLogo />Message us on WhatsApp</a>
          <a className="btn" href={PHONE_HREF}><Icon name="phone" />Call {PHONE_DISPLAY}</a>
          <a className="btn" href={SHOP_MAPS_URL} target="_blank" rel="noopener noreferrer"><Icon name="navigation" />Get directions</a>
          <p>{SHOP_ADDRESS_SHORT}<br />Every day, {HOURS_LABEL}</p>
        </address>
        <small>© 2025 to 2026 Blend N Bubbles. FSSAI {FSSAI_LICENCE}</small>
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
