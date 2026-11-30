import React from 'react';
import { MOMENTS } from '../momentsData';
import Icon from './Icon';

/** What the shop has run so far, each with its own post where there is one. */
function Moments() {
  return (
    <section className="sec" aria-labelledby="moments">
      <h2 id="moments">What we have run so far</h2>
      <ul className="moments">
        {MOMENTS.map(({ id, title, when, text, link }) => (
          <li key={id} className={`moment moment-${id}`}>
            {when ? <p className="sm">{when}</p> : null}
            <h3>{title}</h3>
            <p>{text}</p>
            {link ? (
              <a href={link} target="_blank" rel="noopener noreferrer" aria-label={`Watch on Instagram: ${title}`}>
                Watch on Instagram<Icon name="arrow-right" />
              </a>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

export default Moments;
