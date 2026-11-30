// The shops, in the order the Stores page lists them.

export const STORES = Object.freeze([
  { id: 'barrackpore', name: 'Barrackpore', path: '/stores/barrackpore', isOpen: true },
  { id: 'new-town', name: 'New Town', path: '/stores/new-town', isOpen: false },
]);

/** Where each earlier address of a shop page now leads. */
export const MOVED_PATHS = Object.freeze({
  '/visit': '/stores/barrackpore',
  '/new-town': '/stores/new-town',
});
