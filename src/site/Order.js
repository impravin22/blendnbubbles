import React from 'react';
import { Link } from 'react-router-dom';
import { PHONE_DISPLAY, PHONE_HREF, SHOP_ADDRESS_SHORT } from '../config';
import { ORDER_APPS, appLink } from '../offersData';
import Icon from './Icon';
import useOpenStatus from './useOpenStatus';
import usePageMeta from './usePageMeta';

function Order() {
  const status = useOpenStatus();
  usePageMeta({
    title: 'Order | Blend N Bubbles, Barrackpore',
    description: 'Order Blend N Bubbles on Zomato, Swiggy, Ownly or Toing, or pick it up from the shop on Feeder Road, Barrackpore.',
    path: '/order',
  });
  return (
    <div className="page">
      <div className="wrap">
        <div className="top">
          <h1 tabIndex={-1}>Order</h1>
          <p className="lead">Delivered from Barrackpore, or ready when you walk in.</p>
        </div>
        <div className="order-grid">
          <ul className="apps">
            {ORDER_APPS.map(({ id, name, note, action, ...app }, index) => (
              <li key={id}>
                <img className="app" data-morph={`app-${id}`} src={`/apps/${id}.webp`} alt="" width="160" height="160" />
                <div><h2 className="name">{name}</h2><p>{note}</p></div>
                <a className={index === 0 ? 'btn btn-main' : 'btn btn-more'} href={appLink({ id, ...app }, navigator.userAgent)} target="_blank" rel="noopener noreferrer">{action}</a>
              </li>
            ))}
          </ul>
          <div className="pick">
            <img data-morph="cup" src="/site/cup-cold.webp" alt="Two cold cups of milk tea with the new mark and the mascot" width="1536" height="1024" />
            <div className="stackd">
              <h2>Pick it up</h2>
              <div className="facts">
                <p className="fact"><Icon name="clock" /><span>{status}</span></p>
                <p className="fact"><Icon name="map-pin" /><span>{SHOP_ADDRESS_SHORT}</span></p>
              </div>
              <div className="row">
                <a className="btn btn-more" href={PHONE_HREF}><Icon name="phone" />{PHONE_DISPLAY}</a>
                <Link className="btn btn-more" to="/stores/barrackpore">Find the shop</Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default Order;
