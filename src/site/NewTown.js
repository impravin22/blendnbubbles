import React from 'react';
import { INSTAGRAM_URL, NEW_TOWN_ADDRESS, NEW_TOWN_MAPS_URL } from '../config';
import { useTheme } from '../ThemeContext';
import Icon from './Icon';
import { NeonMascot } from './Logo';
import ShopFront from './ShopFront';
import usePageMeta from './usePageMeta';

const LIGHT = Object.freeze([
  { value: 'light', label: 'Day', icon: 'sun' },
  { value: 'dark', label: 'Night', icon: 'moon' },
]);

const COLOURS = Object.freeze([
  { id: 'teal', name: 'Deep Teal', use: 'Canopy and sign' },
  { id: 'spice', name: 'Deep Spice', use: 'Wall tiles' },
  { id: 'meadow', name: 'Midnight Meadow', use: 'Counter' },
  { id: 'cream', name: 'Cream', use: 'Walls and cabinets' },
  { id: 'ochre', name: 'True Ochre', use: 'Lamps' },
  { id: 'toffee', name: 'Burnt Toffee', use: 'Stools' },
]);

function NewTown() {
  const { theme, setTheme } = useTheme();
  usePageMeta({
    title: 'New Town | Blend N Bubbles',
    description: 'The second Blend N Bubbles shop opens soon in Action Area 1A, New Town, Kolkata. See how it will look by day and by night.',
    path: '/new-town',
  });
  return (
    <div className="page">
      <div className="wrap">
        <div className="top">
          <h1 tabIndex={-1}>New Town is next</h1>
          <p className="lead">Our second shop opens soon. This is how it will look.</p>
        </div>
        <div className="shopfront">
          <div className="poster">
            <ShopFront
              alt="Concept render of the New Town shop: a teal canopy lettered Blend N Bubbles over a green counter and terracotta tiles"
              eager
            />
            <fieldset className="seg">
              <legend className="sr">Show the shop and the site by</legend>
              {LIGHT.map(({ value, label, icon }) => (
                <label key={value}>
                  <input type="radio" name="light" value={value} checked={theme === value} onChange={() => setTheme(value)} />
                  <span><Icon name={icon} />{label}</span>
                </label>
              ))}
            </fieldset>
          </div>
          <div className="arch"><NeonMascot /><p>Every Bubble Tells A Story</p></div>
        </div>
        <div className="where">
          <div className="facts">
            <p className="fact"><Icon name="map-pin" /><span>{NEW_TOWN_ADDRESS}, New Town</span></p>
            <p className="fact"><Icon name="calendar-days" /><span>Opening date first on Instagram</span></p>
          </div>
          <div className="row">
            <a className="btn btn-main" href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer">Follow for the date</a>
            <a className="btn btn-more" href={NEW_TOWN_MAPS_URL} target="_blank" rel="noopener noreferrer"><Icon name="navigation" />Get directions</a>
          </div>
        </div>
        <div className="sec">
          <h2>The colours inside</h2>
          <ul className="swatches">
            {COLOURS.map(({ id, name, use }) => (
              <li key={id}><i className={`sw-${id}`} /><b>{name}</b><span className="sm quiet">{use}</span></li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

export default NewTown;
