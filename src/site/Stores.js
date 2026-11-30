import React from 'react';
import { Link } from 'react-router-dom';
import { NEW_TOWN_ADDRESS, SHOP_ADDRESS_SHORT } from '../config';
import { STORES } from '../storesData';
import Icon from './Icon';
import ShopFront from './ShopFront';
import useOpenStatus from './useOpenStatus';
import usePageMeta from './usePageMeta';

const CARDS = Object.freeze({
  barrackpore: {
    address: SHOP_ADDRESS_SHORT,
    picture: (
      <div className="front" data-morph="barrackpore">
        <img src="/site/barrackpore-counter.webp" alt="" width="1600" height="1200" />
      </div>
    ),
  },
  'new-town': { address: NEW_TOWN_ADDRESS, picture: <ShopFront eager /> },
});

function Stores() {
  const status = useOpenStatus();
  usePageMeta({
    title: 'Stores | Blend N Bubbles',
    description: 'Choose a Blend N Bubbles store: Barrackpore, open every day from 12 noon to 10 pm, or New Town, opening soon.',
    path: '/stores',
  });
  return (
    <div className="page">
      <div className="wrap">
        <div className="top"><h1 tabIndex={-1}>Choose a store</h1><p className="lead">One open, one on the way.</p></div>
        <ul className="store-cards">
          {STORES.map(({ id, name, path, isOpen }) => (
            <li key={id}>
              <Link className="store-card" to={path}>
                {CARDS[id].picture}
                <div className="say">
                  <h2>{name}</h2>
                  <p className="fact"><Icon name={isOpen ? 'clock' : 'store'} /><span>{isOpen ? status : 'Opening soon'}</span></p>
                  <p className="fact"><Icon name="map-pin" /><span>{CARDS[id].address}</span></p>
                  <span className="go">See {name}<Icon name="arrow-right" /></span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export default Stores;
