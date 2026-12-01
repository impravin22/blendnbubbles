import React from 'react';
import { Link } from 'react-router-dom';
import Icon from './Icon';
import { Mark } from './Logo';
import usePageMeta from './usePageMeta';

const CHAPTERS = Object.freeze([
  {
    id: 'taiwan',
    title: 'Taiwan',
    text: 'We first tried bubble tea while living in Taiwan, and decided to bring it to India.',
  },
  {
    id: 'kolkata',
    title: 'Kolkata',
    text: 'We started in 2025 on Feeder Road, Barrackpore. New Town is our second shop.',
  },
  {
    id: 'drinks',
    title: 'The drinks',
    text: 'Our tea leaves, tapioca pearls and syrups are imported from Taiwan. You choose the sugar and the ice in every cup.',
  },
]);

function Chapter({ id, title, text }) {
  return <section aria-labelledby={`s-${id}`}><h2 id={`s-${id}`}>{title}</h2><p>{text}</p></section>;
}

function Story() {
  usePageMeta({
    title: 'Our story | Blend N Bubbles',
    description: 'Blend N Bubbles was started by three Indians living in Taiwan and a friend in Kolkata. How it began, and where the logo comes from.',
    path: '/story',
  });
  return (
    <div className="page">
      <div className="wrap">
        <div className="spread">
          <div className="stackd">
            <h1 tabIndex={-1}>From Taiwan to Kolkata</h1>
            <p className="lead">Blend N Bubbles was started by three Indians living in Taiwan and a friend in Kolkata.</p>
            <Link className="btn btn-more" to="/" state={{ replay: true }}><Icon name="rotate-ccw" />Watch the logo change</Link>
          </div>
          <div className="then">
            <figure><img src="/logo.svg" alt="The old round logo with Taipei 101" width="148" height="148" /><figcaption>Our first logo</figcaption></figure>
            <Icon name="arrow-right" />
            <figure><Mark className="mini" label="The new stacked B mark" /><figcaption>Our logo now</figcaption></figure>
          </div>
        </div>
        <div className="account">
          <div className="parts">{CHAPTERS.map((chapter) => <Chapter key={chapter.id} {...chapter} />)}</div>
          <figure>
            <img data-morph="cup" src="/site/cup-cold.webp" alt="Two cold cups of milk tea, one with the new mark and one with the mascot carrying a suitcase" width="1536" height="1024" loading="lazy" />
            <figcaption>Cold cup: the mark in front, the mascot on the back</figcaption>
          </figure>
        </div>
        <div className="account flip">
          <figure>
            <img src="/site/cup-hot.webp" alt="Cream paper cup with a teal sleeve carrying the new mark" width="1536" height="1024" loading="lazy" />
            <figcaption>Hot cup and sleeve</figcaption>
          </figure>
          <div className="parts">
            <Chapter
              id="mark"
              title="The mark"
              text="Tea leaves on one side, two Bs on the other, a spine from Taipei 101 and one bubble on top. The mascot stays."
            />
            <div className="row">
              <Link className="btn btn-main" to="/menu">See the menu</Link>
              <Link className="btn btn-more" to="/stores">Our stores</Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default Story;
