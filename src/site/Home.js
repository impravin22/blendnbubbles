import React, { useEffect, useRef } from 'react';
import {
  Link, Navigate, useLocation, useNavigate,
} from 'react-router-dom';
import { LOYALTY } from '../loyaltyData';
import { DRINK_COUNT } from '../menuData';
import { ORDER_APPS } from '../offersData';
import BubbleCup from './BubbleCup';
import Icon from './Icon';
import { Lockup } from './Logo';
import Mascot from './Mascot';
import ShopFront from './ShopFront';
import { prefersStill } from './media';
import useLogoReveal from './useLogoReveal';
import useOpenStatus from './useOpenStatus';
import usePageMeta from './usePageMeta';

// The contact section of the old homepage is now the Barrackpore store page; printed and
// shared links still point at it.
const OLD_CONTACT_HASH = '#contact';

const TRIO = Object.freeze([
  { slug: 'thai-sunset', name: 'Thai Sunset' },
  { slug: 'kiwi-island-tea', name: 'Kiwi Island Tea' },
  { slug: 'lychee-blossom-fizz', name: 'Lychee Blossom Fizz' },
]);

// The reveal plays by itself once per visit, not on every return to the page.
let hasPlayed = false;

function Go({ children }) {
  return <span className="go">{children}<Icon name="arrow-right" /></span>;
}

function Hero({ replay }) {
  const hero = useRef(null);
  const canvas = useRef(null);
  const logo = useRef(null);
  const old = useRef(null);
  const { play } = useLogoReveal({ hero, canvas, logo, old });
  const status = useOpenStatus();

  useEffect(() => {
    if (hasPlayed && !replay) return;
    hasPlayed = true;
    play();
  }, [play, replay]);

  return (
    <div className="hero" ref={hero}>
      <canvas className="pearls" ref={canvas} aria-hidden="true" />
      <div className="wrap">
        <div className="copy">
          <h1 tabIndex={-1}>Every bubble tells a story</h1>
          <p className="lead">Taiwanese bubble tea in Barrackpore. New Town is next.</p>
          <div className="row">
            <Link className="btn btn-main" to="/order"><Icon name="shopping-bag" />Order a drink</Link>
            <Link className="btn btn-more" to="/menu">See the menu</Link>
          </div>
          <div className="facts">
            <span className="fact"><Icon name="clock" /><span>{status}</span></span>
            <span className="fact"><Icon name="map-pin" /><span>Feeder Road, Barrackpore</span></span>
          </div>
        </div>
        <div className="stage">
          <div className="logo" ref={logo}>
            <img className="old" ref={old} src="/logo.svg" alt="" width="366" height="366" />
            <Lockup />
          </div>
          {prefersStill() ? null : (
            <button className="btn btn-more replay" type="button" onClick={play}>
              <Icon name="rotate-ccw" />Replay old to new
            </button>
          )}
        </div>
      </div>
      <Mascot className="perch" />
    </div>
  );
}

function Doors() {
  return (
    <div className="doors">
      <Link className="door door-menu" to="/menu">
        <div className="say">
          <h2>{DRINK_COUNT} drinks, hot or iced</h2>
          <p className="quiet">Milk tea, fruit tea, soda, coffee, smoothies, matcha and chocolate.</p>
          <Go>See the menu</Go>
        </div>
        <div className="trio">
          {TRIO.map(({ slug, name }) => (
            <img key={slug} src={`/menu-photos/${slug}.webp`} alt={name} width="600" height="750" />
          ))}
        </div>
      </Link>
      <Link className="door door-town" to="/stores/new-town">
        <ShopFront alt="Concept render of the New Town shop" eager />
        <div className="say">
          <h2>New Town is next</h2>
          <p className="quiet">Our second shop opens soon.</p>
          <Go>See the new shop</Go>
        </div>
      </Link>
      <Link className="door door-story" to="/story">
        <div className="say">
          <div><h2>From Taiwan to Kolkata</h2><p className="quiet">How we started, and where the logo comes from.</p></div>
          <Go>Read our story</Go>
        </div>
      </Link>
      <Link className="door door-events" to="/events">
        <div className="say">
          <h2>We bring the counter to you</h2>
          <p className="quiet">50 to 200 cups for birthdays, weddings, fests and offices.</p>
          <Go>Plan an event</Go>
        </div>
      </Link>
      <Link className="door door-order" to="/order">
        <div className="say">
          <h2>Have it delivered</h2>
          <span className="app-row">
            {ORDER_APPS.map(({ id, name }) => (
              <img key={id} className="app" data-morph={`app-${id}`} src={`/apps/${id}.webp`} alt={name} width="160" height="160" />
            ))}
          </span>
          <Go>Pick an app</Go>
        </div>
      </Link>
      <Link className="door door-loyalty" to="/loyalty">
        <div className="say">
          <h2>Drinks that earn drinks</h2>
          <p className="quiet">{LOYALTY.earn} Bubbles for every ₹{LOYALTY.spend}, on bills of ₹{LOYALTY.minBill} or more. Each is ₹{LOYALTY.value} off a later drink.</p>
          <Go>See how it works</Go>
        </div>
        <BubbleCup count={LOYALTY.minToSpend} />
      </Link>
    </div>
  );
}

function Home() {
  const { hash, state } = useLocation();
  const navigate = useNavigate();
  const replay = Boolean(state?.replay);

  // Used once: without this, every return to the page through Back would replay it.
  useEffect(() => {
    if (replay) navigate('/', { replace: true, state: null });
  }, [navigate, replay]);

  usePageMeta({
    title: 'Blend N Bubbles | Taiwanese Bubble Tea in Barrackpore, Kolkata',
    description: 'Taiwanese bubble tea in Barrackpore, Kolkata: boba milk tea, fruit tea, soda, coffee, smoothies and matcha. Order on Zomato, Swiggy, Ownly or Toing, or visit the shop on Feeder Road.',
    path: '',
  });
  if (hash === OLD_CONTACT_HASH) {
    return <Navigate to="/stores/barrackpore" replace />;
  }
  return (
    <div className="page">
      <Hero replay={replay} />
      <div className="wrap"><Doors /></div>
    </div>
  );
}

export default Home;
