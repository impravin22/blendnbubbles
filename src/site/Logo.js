import React, { forwardRef } from 'react';
import {
  LOCKUP_VIEWBOX, MARK, MARK_VIEWBOX, NEON, NEON_VIEWBOX, TYPE, WORD, WORD_VIEWBOX,
} from './logoPaths';

const NAME = 'Blend N Bubbles';

function MarkPaths() {
  return (
    <>
      <path className="bub" d={MARK.bubble} />
      <path className="shine" d={MARK.shine} />
      <path className="ink" d={MARK.leaves} />
    </>
  );
}

/** The stacked B mark. Decorative unless it is given a label. */
export function Mark({ className = 'mark', label }) {
  const naming = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true };
  return <svg className={className} viewBox={MARK_VIEWBOX} {...naming}><MarkPaths /></svg>;
}

/** The wordmark, beside text that already names the shop. */
export function Word() {
  return <svg className="word" viewBox={WORD_VIEWBOX} aria-hidden="true"><path d={WORD} /></svg>;
}

/** The full lockup; the reveal fades its symbol and its lettering separately. */
export const Lockup = forwardRef(function Lockup(_props, ref) {
  return (
    <svg ref={ref} className="lockup" viewBox={LOCKUP_VIEWBOX} role="img" aria-label={`${NAME}, established 2025`}>
      <g className="sym"><MarkPaths /></g>
      <g className="type">{TYPE.map((outline, index) => <path key={index} className="ink" d={outline} />)}</g>
    </svg>
  );
});

/** The mascot as the New Town neon sign. */
export function NeonMascot() {
  return (
    <svg
      className="neon"
      viewBox={NEON_VIEWBOX}
      role="img"
      aria-label={`The ${NAME} mascot, a smiling fruit holding a bubble tea`}
    >
      {NEON.map((outline, index) => <path key={index} d={outline} />)}
    </svg>
  );
}
