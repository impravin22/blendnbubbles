import { useEffect, useState } from 'react';
import { prefersStill } from './media';

/** @returns {boolean} Whether the visitor asked for less motion, kept up to date while the page is open. */
function useStill() {
  const [isStill, setStill] = useState(prefersStill);
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setStill(query.matches);
    query.addEventListener?.('change', update);
    return () => query.removeEventListener?.('change', update);
  }, []);
  return isStill;
}

export default useStill;
