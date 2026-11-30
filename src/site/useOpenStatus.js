import { useEffect, useState } from 'react';
import { openStatus } from '../openingHours';

const REFRESH_MS = 60000;

/** @returns {string} Whether the shop is open now, kept up to date. */
function useOpenStatus() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const ticket = setInterval(() => setNow(new Date()), REFRESH_MS);
    return () => clearInterval(ticket);
  }, []);
  return openStatus(now);
}

export default useOpenStatus;
