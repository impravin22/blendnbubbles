// Where the visitor left each history entry, kept for the tab's lifetime.

const STORAGE_KEY = 'bnb-scroll';
const MOST_ENTRIES = 100;

function read() {
  try {
    const stored = JSON.parse(window.sessionStorage.getItem(STORAGE_KEY));
    return new Map(Array.isArray(stored) ? stored.filter(([, y]) => Number.isFinite(y)) : []);
  } catch {
    return new Map(); // Storage blocked or unreadable: pages open at their top.
  }
}

let positions = read();

/** Remembers a position in memory; store() writes it for the next document. */
export function remember(key, y) {
  positions.delete(key); // So the newest entries come last.
  positions.set(key, y);
}

/** @returns {number} Where the entry was left, or its top. */
export function positionOf(key) {
  return positions.get(key) ?? 0;
}

/** Writes the newest positions, so a reload or a return from another page finds them. */
export function store() {
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify([...positions].slice(-MOST_ENTRIES)));
  } catch {
    // Storage blocked: Back from another document opens the page at its top.
  }
}

/** Reads the stored positions again; for tests, which share one document. */
export function reread() {
  positions = read();
}
