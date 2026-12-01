import React, { useEffect, useRef, useState } from 'react';
import { MASCOT, MASCOT_VIEWBOX } from './logoPaths';
import { prefersStill } from './media';

const NAME = 'The Blend N Bubbles mascot, a smiling fruit holding a bubble tea';

// Three of the five pearls in the cup have a twin that bubbles up.
const RISING = [0, 2, 4];

function Drawing() {
  return (
    <svg viewBox={MASCOT_VIEWBOX} aria-hidden="true">
      <g className="m-hop">
        <g className="m-sway">
          <path className="m-fill" d={MASCOT.silhouette} />
          <path d={MASCOT.outline} />
          {MASCOT.eyes.map((eye) => <path key={eye} d={eye} />)}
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

/** Whether an element is on screen, so movement nobody can see costs nothing. */
function useOnScreen(element) {
  const [isOnScreen, setOnScreen] = useState(true);
  useEffect(() => {
    if (!element.current) return undefined;
    const watcher = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting));
    watcher.observe(element.current);
    return () => watcher.disconnect();
  }, [element]);
  return isOnScreen;
}

/**
 * The mascot: drawn as a line by day and as the neon sign by night. It keeps
 * moving, so pressing it stops it and pressing again lets it move. For
 * visitors who asked for less motion it is a still picture.
 *
 * @param {{className: string}} props
 */
function Mascot({ className }) {
  const box = useRef(null);
  const [isPaused, setPaused] = useState(false);
  const isOnScreen = useOnScreen(box);

  if (prefersStill()) {
    return <span className={`mascot ${className}`} role="img" aria-label={NAME} data-morph="mascot"><Drawing /></span>;
  }
  return (
    <button
      ref={box}
      className={`mascot lively ${className}`}
      type="button"
      data-morph="mascot"
      data-still={isPaused || !isOnScreen ? '' : undefined}
      aria-label={`${NAME}. ${isPaused ? 'Let it move' : 'Pause it'}`}
      onClick={() => setPaused((current) => !current)}
    >
      <Drawing />
    </button>
  );
}

export default Mascot;
