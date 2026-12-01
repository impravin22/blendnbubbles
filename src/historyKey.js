/**
 * Gives the current history entry a key of its own. React Router calls every
 * first entry of a tab "default", and scroll positions are kept by key, so one
 * landing's position would be used for another.
 */
export function ensureHistoryKey() {
  if (window.history.state?.key) return;
  const key = Math.random().toString(36).slice(2, 10);
  window.history.replaceState({ ...window.history.state, key }, '');
}
