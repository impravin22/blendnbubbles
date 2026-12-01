import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { longDate } from '../longDate';
import { LOYALTY } from '../loyaltyData';
import { COMBOS, COMBOS_CHECKED_ON, PLATFORM_OFFERS } from '../offersData';
import Icon from './Icon';
import usePageMeta from './usePageMeta';

const COPIED_FOR_MS = 1600;

/** A coupon code that copies itself, and says so to screen readers through onStatus. */
function CodeButton({ code, onStatus }) {
  const [copied, setCopied] = useState(false);
  const ticket = useRef(0);
  useEffect(() => () => clearTimeout(ticket.current), []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      onStatus(`Could not copy. The code is ${code}.`);
      return;
    }
    onStatus(`Copied ${code}`);
    setCopied(true);
    clearTimeout(ticket.current);
    ticket.current = setTimeout(() => setCopied(false), COPIED_FOR_MS);
  };

  return (
    <button className="btn btn-more code" type="button" onClick={copy} aria-label={`Copy code ${code}`}>
      {copied ? 'Copied' : code}<Icon name="copy" />
    </button>
  );
}

function Platform({ platform, isMain, onStatus }) {
  return (
    <div className="deal">
      <div className="who">
        <img className="app" data-morph={`app-${platform.id}`} src={`/apps/${platform.id}.webp`} alt="" width="160" height="160" />
        <div><h2>{platform.name}</h2><p className="sm quiet">{platform.note}</p></div>
      </div>
      <ul>
        {platform.offers.map(({ id, headline, cap, terms, code }) => (
          <li key={id}>
            <div><b>{headline}</b>{cap ? <span>{cap}</span> : null}</div>
            <p className="quiet">{terms}</p>
            {code ? <CodeButton code={code} onStatus={onStatus} /> : null}
          </li>
        ))}
      </ul>
      <a className={isMain ? 'btn btn-main' : 'btn btn-more'} href={platform.link} target="_blank" rel="noopener noreferrer">
        Order on {platform.name}
      </a>
    </div>
  );
}

function Offers() {
  const [status, setStatus] = useState({ text: '', count: 0 });
  // A new key each time, so copying the same code again is announced again.
  const announce = (text) => setStatus(({ count }) => ({ text, count: count + 1 }));
  usePageMeta({
    title: 'Offers | Blend N Bubbles, Barrackpore',
    description: 'Current Blend N Bubbles offers on Zomato and Swiggy, with coupon codes to copy, and combo prices.',
    path: '/offers',
  });
  return (
    <div className="page">
      <div className="wrap">
        <div className="top">
          <h1 tabIndex={-1}>Same boba, smaller bill</h1>
          <p className="lead">Offers on the apps can change, so checkout always has the last word.</p>
        </div>
        <span className="sr" role="status"><span key={status.count}>{status.text}</span></span>
        <div className="deals">
          {PLATFORM_OFFERS.map((platform, index) => (
            <Platform key={platform.id} platform={platform} isMain={index === 0} onStatus={announce} />
          ))}
        </div>
        <div className="combos">
          <div><h2>Combos</h2><p className="quiet">The same price at the counter, on Zomato and on Swiggy.</p></div>
          <ul>{COMBOS.map(({ id, name, price }) => <li key={id}><span>{name}</span><b>₹{price}</b></li>)}</ul>
        </div>
        <p className="sec club-note">
          At the counter, every ₹{LOYALTY.spend} earns {LOYALTY.earn} Bubbles towards a later drink, on bills of ₹{LOYALTY.minBill} or more.
          {' '}<Link to="/loyalty">See the loyalty club</Link>
        </p>
        <p className="sm quiet sec">
          {PLATFORM_OFFERS.map(({ name, checkedOn }) => `${name} offers checked on ${longDate(checkedOn)}.`).join(' ')}
          {` Combos checked on ${longDate(COMBOS_CHECKED_ON)}.`}
        </p>
      </div>
    </div>
  );
}

export default Offers;
