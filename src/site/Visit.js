import React from 'react';
import { Link } from 'react-router-dom';
import {
  NEW_TOWN_ADDRESS, PHONE_DISPLAY, PHONE_HREF, SHOP_ADDRESS, SHOP_EMAIL, SHOP_MAPS_URL, WHATSAPP_URL,
} from '../config';
import {
  CLOSING_HOUR, EARLIEST_OPENING_HOUR, WEEK, hoursLabel, openingHour,
} from '../openingHours';
import Icon from './Icon';
import ShopFront from './ShopFront';
import useOpenStatus from './useOpenStatus';
import usePageMeta from './usePageMeta';

/** How far into the longest day the shop opens, as a share of the hours bar. */
function openingShare(day) {
  return ((openingHour(day) - EARLIEST_OPENING_HOUR) / (CLOSING_HOUR - EARLIEST_OPENING_HOUR)) * 100;
}

function Week({ today }) {
  return (
    <ul className="week" aria-label="Opening hours">
      {WEEK.map(({ day, name }) => (
        <li key={day} className={day === today ? 'day today' : 'day'} aria-current={day === today ? 'date' : undefined}>
          <span>{name}</span>
          <span className="track" aria-hidden="true"><i style={{ '--from': `${openingShare(day)}%` }} /></span>
          <span>{hoursLabel(day)}</span>
        </li>
      ))}
    </ul>
  );
}

function Visit() {
  const { status, today } = useOpenStatus();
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
            <h2>Barrackpore</h2>
            <div className="facts">
              <p className="fact"><Icon name="map-pin" /><span>{SHOP_ADDRESS}</span></p>
              <p className="fact"><Icon name="phone" /><a href={PHONE_HREF}>{PHONE_DISPLAY}</a></p>
              <p className="fact"><Icon name="mail" /><a href={`mailto:${SHOP_EMAIL}`}>{SHOP_EMAIL}</a></p>
            </div>
            <div className="row">
              <a className="btn btn-main" href={SHOP_MAPS_URL} target="_blank" rel="noopener noreferrer"><Icon name="navigation" />Get directions</a>
              <a className="btn btn-more" href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer"><Icon name="message-circle" />WhatsApp</a>
            </div>
            <Week today={today} />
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
