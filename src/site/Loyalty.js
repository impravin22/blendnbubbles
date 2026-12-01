import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { longDate } from '../longDate';
import {
  JOIN_STEPS, LOYALTY, RULES, billsToSpend, bubblesFor,
} from '../loyaltyData';
import BubbleCup, { CUP_HOLDS } from './BubbleCup';
import usePageMeta from './usePageMeta';

const BILL = Object.freeze({ min: 160, max: (CUP_HOLDS * LOYALTY.spend) / LOYALTY.earn, step: 20, start: 280 });

function whenToSpend(bill) {
  const bills = billsToSpend(bill);
  return bills === 1
    ? 'Enough to spend on your next visit.'
    : `Spending starts at ${LOYALTY.minToSpend}: ${bills} bills like this, or fill in your profile for ${LOYALTY.profileBonus} more.`;
}

function Calculator() {
  const [bill, setBill] = useState(BILL.start);
  const bubbles = bubblesFor(bill);
  return (
    <div className="club-try">
      <BubbleCup count={bubbles} />
      <div className="stackd">
        <div className="bill-line"><label htmlFor="club-bill">Your bill before tax</label><b aria-hidden="true">₹{bill}</b></div>
        <input
          id="club-bill"
          type="range"
          min={BILL.min}
          max={BILL.max}
          step={BILL.step}
          value={bill}
          aria-valuetext={`A ₹${bill} bill earns ${bubbles} Bubbles. ${whenToSpend(bill)}`}
          onChange={(event) => setBill(Number(event.target.value))}
        />
        <p className="earned">{bubbles} Bubbles</p>
        <p>Worth ₹{bubbles * LOYALTY.value} off. {whenToSpend(bill)}</p>
        <p className="sm quiet">The dotted line on the cup is {LOYALTY.minToSpend}.</p>
      </div>
    </div>
  );
}

function Loyalty() {
  usePageMeta({
    title: 'Loyalty club | Blend N Bubbles, Barrackpore',
    description: `Earn ${LOYALTY.earn} Bubbles for every ₹${LOYALTY.spend} at Blend N Bubbles and spend them on later drinks: 1 Bubble is ₹${LOYALTY.value}. Free to join at the counter.`,
    path: '/loyalty',
  });
  return (
    <div className="page">
      <div className="wrap">
        <div className="club">
          <div className="stackd">
            <h1 tabIndex={-1}>Drinks that earn drinks</h1>
            <p className="lead">{LOYALTY.earn} Bubbles for every ₹{LOYALTY.spend}, on bills of ₹{LOYALTY.minBill} or more. Each Bubble is ₹{LOYALTY.value} off a later drink.</p>
            <div className="row">
              <Link className="btn btn-main" to="/stores/barrackpore">Join at the shop</Link>
              <Link className="btn btn-more" to="/menu">See the menu</Link>
            </div>
          </div>
          <Calculator />
        </div>
        <div className="combos">
          <div><h2>Join in one order</h2><p className="quiet">Free, for anyone with a phone number.</p></div>
          {/* Safari drops list semantics when list-style is none. */}
          {/* eslint-disable-next-line jsx-a11y/no-redundant-roles */}
          <ol className="club-steps" role="list">
            {JOIN_STEPS.map(({ id, title, text }) => <li key={id}><h3>{title}</h3><p className="quiet">{text}</p></li>)}
          </ol>
        </div>
        <div className="club-rules">
          {RULES.map(({ id, title, lines }) => (
            <div key={id}>
              <h2>{title}</h2>
              {/* eslint-disable-next-line jsx-a11y/no-redundant-roles */}
              <ul role="list">{lines.map((line) => <li key={line}>{line}</li>)}</ul>
            </div>
          ))}
        </div>
        <p className="sm quiet">Rules checked on {longDate(LOYALTY.checkedOn)}.</p>
      </div>
    </div>
  );
}

export default Loyalty;
