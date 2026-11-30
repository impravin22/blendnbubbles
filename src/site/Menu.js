import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  DRINK_CATEGORIES, DRINK_COUNT, LIMITED_EDITION, SIDES, TOPPINGS, photoSlug,
} from '../menuData';
import Icon from './Icon';
import { scrollTo } from './media';
import usePageMeta from './usePageMeta';

const CATEGORY_ORDER = ['milk-tea', 'fruit-tea', 'soda', 'coffee', 'smoothie', 'matcha', 'chocolate'];
const SERVED = Object.freeze([
  { value: 'all', label: 'All' },
  { value: 'hot', label: 'Hot', icon: 'flame' },
  { value: 'cold', label: 'Iced', icon: 'snowflake' },
]);
const SUGAR = Object.freeze([['No sugar', '0%'], ['Light', '25%'], ['Half, our pick', '50%'], ['Less', '75%'], ['Full', '100%']]);
const ICE = Object.freeze([['No ice', '0%'], ['Light', '30%'], ['Regular, our pick', '70%'], ['Extra', '100%']]);

// A category counts as current once its top passes this line below the header.
const CURRENT_LINE_PX = 140;

/** The menu's sections in page order, limited edition first. */
export function menuSections() {
  const byId = new Map(DRINK_CATEGORIES.map((category) => [category.id, category]));
  const ordered = [
    ...CATEGORY_ORDER.filter((id) => byId.has(id)).map((id) => byId.get(id)),
    ...DRINK_CATEGORIES.filter((category) => !CATEGORY_ORDER.includes(category.id)),
  ];
  return [
    { id: 'limited', title: 'Limited edition', items: LIMITED_EDITION },
    ...ordered.map(({ id, title, items }) => ({ id, title, items })),
  ];
}

/**
 * @param {Object} item A drink from menuSections().
 * @param {{served: string, words: string[]}} filter What the visitor asked for.
 * @param {string} sectionTitle The drink's section, searchable too.
 * @returns {boolean} Whether the drink fits the filter.
 */
export function fitsFilter(item, { served, words }, sectionTitle) {
  if (served !== 'all' && item[served] == null) return false;
  const text = `${item.name} ${item.desc ?? ''} ${sectionTitle}`.toLowerCase();
  return words.every((word) => text.includes(word));
}

function Price({ label, amount }) {
  return <span>{label ? <><span className="sm quiet">{label}</span> </> : null}₹{amount}</span>;
}

function DrinkCard({ item }) {
  if (item.price != null) {
    return <li className="card only"><h3>{item.name}</h3><div className="price"><Price amount={item.price} /></div></li>;
  }
  return (
    <li className="card">
      <img src={`/menu-photos/${photoSlug(item.name)}.webp`} alt="" width="600" height="750" loading="lazy" />
      <h3>{item.name}</h3>
      <p>{item.desc}</p>
      <div className="price">
        {item.hot != null ? <Price label="Hot" amount={item.hot} /> : null}
        {item.cold != null ? <Price label="Iced" amount={item.cold} /> : null}
      </div>
    </li>
  );
}

function Pairs({ rows }) {
  return <ul className="pairs">{rows.map(([label, value]) => <li key={label}><span>{label}</span><span>{value}</span></li>)}</ul>;
}

function Extras() {
  const priced = (items) => items.map(({ name, price }) => [name, `₹${price}`]);
  return (
    <div className="extras">
      <div>
        <h2>Toppings</h2><Pairs rows={priced(TOPPINGS)} />
        <h2 className="more">On the side</h2><Pairs rows={priced(SIDES)} />
      </div>
      <div>
        <h2>Sugar and ice</h2>
        <dl className="levels">
          <div><dt>Sugar</dt><dd><Pairs rows={SUGAR} /></dd></div>
          <div><dt>Ice</dt><dd><Pairs rows={ICE} /></dd></div>
        </dl>
      </div>
    </div>
  );
}

/** Follows the scroll and reports which of the shown sections is being read. */
function useCurrentSection(shownIds) {
  const [current, setCurrent] = useState(shownIds[0]);
  const key = shownIds.join(' ');
  useEffect(() => {
    const ids = key.split(' ').filter(Boolean);
    const read = () => {
      const passed = ids.filter((id) => document.getElementById(`cat-${id}`)?.getBoundingClientRect().top < CURRENT_LINE_PX);
      setCurrent(passed[passed.length - 1] ?? ids[0]);
    };
    read();
    window.addEventListener('scroll', read, { passive: true });
    return () => window.removeEventListener('scroll', read);
  }, [key]);
  return current;
}

function emptyText(typed, served) {
  const kind = { all: '', hot: 'hot ', cold: 'iced ' }[served];
  return typed ? `No ${kind}drinks match “${typed}”.` : `No ${kind}drinks.`;
}

function Menu() {
  const [typed, setTyped] = useState('');
  const [served, setServed] = useState('all');
  const search = useRef(null);
  usePageMeta({
    title: 'Menu | Blend N Bubbles, Barrackpore',
    description: `All ${DRINK_COUNT} drinks at Blend N Bubbles with prices: milk tea, fruit tea, soda, coffee, smoothies, matcha and chocolate, hot or iced, plus toppings.`,
    path: '/menu',
  });

  const sections = useMemo(() => {
    const words = typed.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return menuSections().map((section) => ({
      ...section,
      shown: section.items.filter((item) => fitsFilter(item, { served, words }, section.title)),
    }));
  }, [typed, served]);
  const filled = sections.filter((section) => section.shown.length > 0);
  const total = filled.reduce((sum, section) => sum + section.shown.length, 0);
  const current = useCurrentSection(filled.map((section) => section.id));

  const reset = () => {
    setTyped('');
    setServed('all');
    search.current?.focus();
  };

  return (
    <div className="page">
      <div className="wrap">
        <div className="top">
          <h1 tabIndex={-1}>Menu</h1>
          <p className="lead">{DRINK_COUNT} drinks. Counter prices; app prices can differ.</p>
        </div>
        <div className="menu-grid">
          <div className="side">
            <div className="field find">
              <label htmlFor="find">Find a drink</label>
              <Icon name="search" />
              <input
                id="find" ref={search} type="search" autoComplete="off" placeholder="Try mango" maxLength={60}
                value={typed} onChange={(event) => setTyped(event.target.value)}
              />
            </div>
            <fieldset className="seg">
              <legend className="sr">Served</legend>
              {SERVED.map(({ value, label, icon }) => (
                <label key={value}>
                  <input type="radio" name="served" value={value} checked={served === value} onChange={() => setServed(value)} />
                  <span>{icon ? <Icon name={icon} /> : null}{label}</span>
                </label>
              ))}
            </fieldset>
            <nav className="cats" aria-label="Drinks by kind">
              {sections.map(({ id, title, shown }) => (
                <button
                  key={id} type="button" disabled={shown.length === 0} aria-current={current === id ? 'true' : undefined}
                  onClick={() => scrollTo(document.getElementById(`cat-${id}`))}
                >
                  {title}<span>{shown.length}</span>
                </button>
              ))}
            </nav>
          </div>
          <div>
            <span className="sr" role="status">{`${total} ${total === 1 ? 'drink' : 'drinks'} shown`}</span>
            {filled.map(({ id, title, shown }) => (
              <section key={id} className="cat" id={`cat-${id}`} aria-labelledby={`t-${id}`}>
                <h2 id={`t-${id}`}>{title}</h2>
                <ul className={id === 'limited' ? 'cards few' : 'cards'}>
                  {shown.map((item) => <DrinkCard key={item.name} item={item} />)}
                </ul>
              </section>
            ))}
            {total === 0 ? (
              <div className="empty">
                <p>{emptyText(typed.trim(), served)}</p>
                <button className="btn btn-more" type="button" onClick={reset}>Show all drinks</button>
              </div>
            ) : null}
            <Extras />
          </div>
        </div>
      </div>
    </div>
  );
}

export default Menu;
