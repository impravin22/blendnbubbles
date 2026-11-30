import React from 'react';
import { Link } from 'react-router-dom';
import {
  NEW_TOWN_ADDRESS, PHONE_DISPLAY, PHONE_HREF, SHOP_ADDRESS, SHOP_EMAIL, SHOP_MAPS_URL, WHATSAPP_URL,
} from '../config';
import { HOURS_LABEL } from '../openingHours';
import Icon from './Icon';
import ShopFront from './ShopFront';
import useOpenStatus from './useOpenStatus';
import usePageMeta from './usePageMeta';

// The shop's own photos, from its Google Maps listing.
const SNAPS = Object.freeze([
  { file: 'barrackpore-counter', alt: 'The Barrackpore counter lit up at night, with the Boba tea neon on the wall', width: 1600, height: 1200 },
  { file: 'barrackpore-neon', alt: 'The Boba tea neon sign inside the shop', width: 800, height: 600 },
  { file: 'barrackpore-hot-cup', alt: 'A hot cup held up at the counter', width: 800, height: 600 },
]);

function Visit() {
  const status = useOpenStatus();
  usePageMeta({
    title: 'Visit | Blend N Bubbles, Barrackpore',
    description: 'Blend N Bubbles is at Shop 6, 68/16 Feeder Road, Barrackpore, Kolkata 700120. Opening hours, phone, WhatsApp and directions.',
    path: '/visit',
  });
  return (
    <div className="page">
      <div className="wrap">
        <div className="top"><h1 tabIndex={-1}>Come by for a cup</h1><p className="lead">{status}</p></div>
        <div className="shops">
          <div className="stackd">
            <div className="snaps">
              {SNAPS.map(({ file, alt, width, height }) => (
                <img key={file} src={`/site/${file}.webp`} alt={alt} width={width} height={height} />
              ))}
            </div>
            <h2>Barrackpore</h2>
            <div className="facts">
              <p className="fact"><Icon name="clock" /><span>Every day, {HOURS_LABEL}</span></p>
              <p className="fact"><Icon name="map-pin" /><span>{SHOP_ADDRESS}</span></p>
              <p className="fact"><Icon name="phone" /><a href={PHONE_HREF}>{PHONE_DISPLAY}</a></p>
              <p className="fact"><Icon name="mail" /><a href={`mailto:${SHOP_EMAIL}`}>{SHOP_EMAIL}</a></p>
            </div>
            <div className="row">
              <a className="btn btn-main" href={SHOP_MAPS_URL} target="_blank" rel="noopener noreferrer"><Icon name="navigation" />Get directions</a>
              <a className="btn btn-more" href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer"><Icon name="message-circle" />WhatsApp</a>
            </div>
          </div>
          <div className="soon">
            <ShopFront alt="Concept render of the New Town shop" />
            <div className="stackd">
              <h2>New Town</h2>
              <div className="facts">
                <p className="fact"><Icon name="store" /><span>Opening soon</span></p>
                <p className="fact"><Icon name="map-pin" /><span>{NEW_TOWN_ADDRESS}</span></p>
              </div>
              <Link className="btn btn-more" to="/new-town">See the new shop</Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default Visit;
