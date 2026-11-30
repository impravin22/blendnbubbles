import React from 'react';
import { NavLink } from 'react-router-dom';
import { STORES } from '../storesData';

/** Moves between the shops from any shop's page. */
function StoreSwitch() {
  return (
    <nav className="switch" aria-label="Choose a store">
      {STORES.map(({ id, name, path }) => <NavLink key={id} to={path}>{name}</NavLink>)}
    </nav>
  );
}

export default StoreSwitch;
