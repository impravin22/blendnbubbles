import React from 'react';
import { Link } from 'react-router-dom';
import {
  PHONE_DISPLAY, PHONE_HREF, SHOP_ADDRESS, SHOP_EMAIL, SHOP_MAPS_URL, WHATSAPP_URL,
} from '../config';
import { HOURS_LABEL } from '../openingHours';
import Icon from './Icon';
import StoreSwitch from './StoreSwitch';
import useOpenStatus from './useOpenStatus';
import usePageMeta from './usePageMeta';
import WhatsAppLogo from './WhatsAppLogo';

// The shop's own photos, from its Google Maps listing.
const SNAPS = Object.freeze([
  { file: 'barrackpore-neon', alt: 'The Boba tea neon sign inside the shop' },
  { file: 'barrackpore-hot-cup', alt: 'A hot cup held up at the counter' },
]);

function Barrackpore() {
  const status = useOpenStatus();
  usePageMeta({
    title: 'Barrackpore | Blend N Bubbles stores',
    description: 'Blend N Bubbles is at Shop 6, 68/16 Feeder Road, Barrackpore, Kolkata 700120. Open every day from 12 noon to 10 pm. Phone, WhatsApp and directions.',
    path: '/stores/barrackpore',
  });
  return (
    <div className="page">
      <div className="wrap">
        <div className="top"><StoreSwitch /><h1 tabIndex={-1}>Barrackpore</h1><p className="lead">{status}</p></div>
        <div className="store">
          <div className="snaps">
            <div className="front" data-morph="barrackpore">
              <img src="/site/barrackpore-counter.webp" alt="The Barrackpore counter lit up at night, with the Boba tea neon on the wall" width="1600" height="1200" />
            </div>
            {SNAPS.map(({ file, alt }) => <img key={file} src={`/site/${file}.webp`} alt={alt} width="800" height="600" />)}
          </div>
          <div className="stackd">
            <h2>Come by for a cup</h2>
            <div className="facts">
              <p className="fact"><Icon name="clock" /><span>Every day, {HOURS_LABEL}</span></p>
              <p className="fact"><Icon name="map-pin" /><span>{SHOP_ADDRESS}</span></p>
              <p className="fact"><Icon name="phone" /><a href={PHONE_HREF}>{PHONE_DISPLAY}</a></p>
              <p className="fact"><Icon name="mail" /><a href={`mailto:${SHOP_EMAIL}`}>{SHOP_EMAIL}</a></p>
            </div>
            <div className="row">
              <a className="btn btn-main" href={SHOP_MAPS_URL} target="_blank" rel="noopener noreferrer"><Icon name="navigation" />Get directions</a>
              <a className="btn btn-more" href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer"><WhatsAppLogo />WhatsApp</a>
              <Link className="btn btn-more" to="/order"><Icon name="shopping-bag" />Order</Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default Barrackpore;
