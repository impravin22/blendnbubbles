// Pictures the next page is likely to open on, fetched once the first page has
// settled so that moving to them never shows an empty frame.
const NEXT = [
  '/site/store-day.webp', '/site/store-night.webp', '/site/cup-cold.webp', '/site/cup-hot.webp',
  '/apps/zomato.webp', '/apps/swiggy.webp', '/apps/ownly.webp', '/apps/toing.webp',
  '/menu-photos/indian-boba-fusion.webp', '/menu-photos/taiwan-classic-boba.webp',
  '/menu-photos/thai-sunset.webp', '/menu-photos/royal-taro-mist.webp',
];
const SLOW = ['slow-2g', '2g', '3g'];

/**
 * @param {{saveData: (boolean|undefined), effectiveType: (string|undefined)}|undefined} connection The browser's
 *     report of the connection, where it has one.
 * @returns {boolean} Whether fetching ahead is fair on the visitor's data.
 */
export function canFetchAhead(connection) {
  return !connection?.saveData && !SLOW.includes(connection?.effectiveType);
}

/** Starts fetching the pictures when the browser is idle; returns a function that cancels it. */
export function warmImages() {
  if (!canFetchAhead(navigator.connection)) return () => undefined;
  const fetchAll = () => NEXT.forEach((source) => {
    const image = new Image();
    image.fetchPriority = 'low';
    image.src = source;
  });
  if (window.requestIdleCallback) {
    const ticket = window.requestIdleCallback(fetchAll, { timeout: 4000 });
    return () => window.cancelIdleCallback(ticket);
  }
  const ticket = setTimeout(fetchAll, 2000);
  return () => clearTimeout(ticket);
}
