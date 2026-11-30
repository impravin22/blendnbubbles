import { useEffect, useState } from 'react';
import { openStatus, shopClock } from '../openingHours';

const REFRESH_MS = 60000;

/** @returns {{status: string, today: number}} The shop's status now, and today's day of the week in Kolkata. */
function useOpenStatus() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const ticket = setInterval(() => setNow(new Date()), REFRESH_MS);
    return () => clearInterval(ticket);
  }, []);
  return { status: openStatus(now), today: shopClock(now).day };
}

export default useOpenStatus;
