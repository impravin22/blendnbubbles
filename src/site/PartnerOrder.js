import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  MAX_QUANTITY_PER_LINE, ORDER_DRINKS, PARTNER_KINDS, TEMPERATURES, amountToPay, buildOrderMessage, clampQuantity,
  couponSaving, findPartner, lineKey, missingForOrder, offerFor, orderLines, orderSubtotal, whatsappOrderUrl,
} from '../partnerOrderData';
import Icon from './Icon';
import usePageMeta from './usePageMeta';

const NAME_MAX_LENGTH = 40;
const NOTE_MAX_LENGTH = 140;
const SERVED_AS = Object.freeze({ cold: 'Iced', hot: 'Hot' });

function Step({ drink, temperature, quantity, onChange }) {
  const label = `${drink.name} ${SERVED_AS[temperature].toLowerCase()}`;
  return (
    <div className="step" role="group" aria-label={label}>
      <span className="at"><span className="sm quiet">{SERVED_AS[temperature]}</span> ₹{drink[temperature]}</span>
      {/* aria-disabled, not disabled: a disabled button would drop keyboard focus. The quantity is clamped either way. */}
      <button type="button" aria-label={`Remove one ${label}`} aria-disabled={quantity === 0} onClick={() => onChange(quantity - 1)}><Icon name="minus" /></button>
      <span className="count">{quantity}</span>
      <button type="button" aria-label={`Add one ${label}`} aria-disabled={quantity === MAX_QUANTITY_PER_LINE} onClick={() => onChange(quantity + 1)}><Icon name="plus" /></button>
    </div>
  );
}

function Drink({ drink, quantities, onChange }) {
  return (
    <li>
      <img src={drink.photo} alt="" width="600" height="750" loading="lazy" />
      <div><h2 className="name">{drink.name}</h2><p className="sm quiet">{drink.desc}</p></div>
      <div className="steps">
        {TEMPERATURES.filter((temperature) => drink[temperature] != null).map((temperature) => (
          <Step
            key={temperature} drink={drink} temperature={temperature} quantity={quantities[lineKey(drink.name, temperature)] ?? 0}
            onChange={(quantity) => onChange(drink.name, temperature, quantity)}
          />
        ))}
      </div>
    </li>
  );
}

function billNote({ subtotal, saving, offer }) {
  if (subtotal === 0) return 'Pick a drink to start.';
  if (saving > 0) return `You save ₹${saving}.`;
  return `Add ₹${offer.minimumBill - subtotal} more for ${offer.percentOff}% off.`;
}

function Bill({ offer, lines }) {
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const [hasTried, setHasTried] = useState(false);
  const nameInput = useRef(null);
  const subtotal = orderSubtotal(lines);
  const saving = couponSaving(subtotal, offer);
  const missing = missingForOrder({ lines, customerName: name });
  const noName = lines.length > 0 && Boolean(missing);

  const explain = () => {
    setHasTried(true);
    if (noName) nameInput.current?.focus();
  };

  return (
    <section className="bill" aria-labelledby="bill-title">
      <h2 id="bill-title">Your bill</h2>
      <dl className="sum">
        <div><dt>Menu total</dt><dd>₹{subtotal}</dd></div>
        {saving > 0 ? <div><dt>{offer.code}, {offer.percentOff}% off</dt><dd>-₹{saving}</dd></div> : null}
        <div className="pay"><dt>You pay</dt><dd data-testid="amount-to-pay">₹{amountToPay(subtotal, offer)}</dd></div>
      </dl>
      <p className="sm quiet" role="status">{billNote({ subtotal, saving, offer })}</p>
      <div className="field">
        <label htmlFor="order-name">Your name</label>
        <input
          id="order-name" ref={nameInput} type="text" autoComplete="name" maxLength={NAME_MAX_LENGTH} value={name}
          aria-invalid={hasTried && noName ? 'true' : undefined} aria-describedby="order-problem"
          onChange={(event) => { setName(event.target.value); setHasTried(false); }}
        />
      </div>
      <div className="field">
        <label htmlFor="order-note">Note (optional)</label>
        <input
          id="order-note" type="text" autoComplete="off" maxLength={NOTE_MAX_LENGTH} placeholder="Less ice, another drink"
          value={note} onChange={(event) => setNote(event.target.value)}
        />
      </div>
      {missing ? (
        <button className="btn btn-main" type="button" onClick={explain}>Send order on WhatsApp</button>
      ) : (
        <a
          className="btn btn-main" target="_blank" rel="noopener noreferrer"
          href={whatsappOrderUrl(buildOrderMessage({ lines, customerName: name, note }, offer), offer)}
        >
          Send order on WhatsApp
        </a>
      )}
      <p className="err" id="order-problem" role="alert">{hasTried ? missing : ''}</p>
      <p className="sm quiet">Prices include GST. We confirm on WhatsApp before we make it.</p>
    </section>
  );
}

/** The order page for one partner venue. */
function PartnerOrderPage({ partner }) {
  const offer = useMemo(() => offerFor(partner), [partner]);
  const copy = PARTNER_KINDS[partner.kind];
  const [quantities, setQuantities] = useState({});
  usePageMeta({
    title: `${partner.name} order | Blend N Bubbles`,
    description: `${partner.name} clients get ${offer.percentOff}% off Blend N Bubbles on bills of ₹${offer.minimumBill} and above with code ${offer.code}. Pick your drinks and send the order on WhatsApp.`,
    path: `/p/${partner.slug}`,
  });

  const change = useCallback((name, temperature, quantity) => {
    setQuantities((current) => ({ ...current, [lineKey(name, temperature)]: clampQuantity(quantity) }));
  }, []);
  const lines = useMemo(() => orderLines(quantities, ORDER_DRINKS), [quantities]);

  return (
    <div className="page">
      <div className="wrap">
        <div className="top">
          <h1 tabIndex={-1}>{copy.title} {copy.titleAccent}</h1>
          <p className="lead">
            {partner.name} clients get {offer.percentOff}% off bills of ₹{offer.minimumBill} and above with code {offer.code}, until {offer.validUntil}.
          </p>
        </div>
        <div className="partner-grid">
          <div>
            <p className="quiet list-note">Our {ORDER_DRINKS.length} best sellers. Anything else on the <Link to="/menu">full menu</Link> can go in the note.</p>
            <ul className="lines">
              {ORDER_DRINKS.map((drink) => <Drink key={drink.name} drink={drink} quantities={quantities} onChange={change} />)}
            </ul>
          </div>
          <Bill offer={offer} lines={lines} />
        </div>
      </div>
    </div>
  );
}

/** Shown for a mistyped or retired partner link, so the visitor still reaches the menu. */
function PartnerNotFound() {
  usePageMeta({
    title: 'Offer link not active | Blend N Bubbles',
    description: 'This partner offer link is not active. The full menu is still here.',
    path: '/menu',
    isIndexed: false,
  });
  return (
    <div className="page">
      <div className="wrap">
        <div className="top">
          <h1 tabIndex={-1}>This offer link isn’t active</h1>
          <p className="lead">You can still see everything we make on the <Link to="/menu">full menu</Link>.</p>
        </div>
      </div>
    </div>
  );
}

/** Route component for /p/:slug. */
function PartnerOrder() {
  const { slug } = useParams();
  const partner = findPartner(slug);
  return partner ? <PartnerOrderPage key={partner.slug} partner={partner} /> : <PartnerNotFound />;
}

export default PartnerOrder;
