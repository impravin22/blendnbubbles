import React from 'react';
import { MASCOT, MASCOT_VIEWBOX } from './logoPaths';

// Three of the five pearls in the cup have a twin that bubbles up.
const RISING = [0, 2, 4];

/**
 * The mascot: drawn as a line by day and as the neon sign by night. It moves
 * for a few seconds when it appears, and again when pointed at.
 *
 * @param {{className: (string|undefined), isLively: (boolean|undefined)}} props
 */
function Mascot({ className = '', isLively = false }) {
  return (
    <svg
      className={`mascot ${isLively ? 'lively' : ''} ${className}`.replace(/\s+/g, ' ').trim()}
      viewBox={MASCOT_VIEWBOX}
      role="img"
      aria-label="The Blend N Bubbles mascot, a smiling fruit holding a bubble tea"
      data-morph="mascot"
    >
      <g className="m-land">
        <g className="m-breathe">
          <path className="m-fill" d={MASCOT.silhouette} />
          <path d={MASCOT.outline} />
          {MASCOT.eyes.map((eye) => <path key={eye} className="m-eye" d={eye} />)}
          <path d={MASCOT.smile} />
          {MASCOT.cheeks.map((cheek) => <path key={cheek} className="m-pearl" d={cheek} />)}
          {MASCOT.boba.map((pearl) => <path key={pearl} className="m-pearl" d={pearl} />)}
          {RISING.map((index, order) => (
            <path key={index} className="m-pearl m-rise" style={{ '--order': order }} d={MASCOT.boba[index]} />
          ))}
        </g>
      </g>
    </svg>
  );
}

export default Mascot;
