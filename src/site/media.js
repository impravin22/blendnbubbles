/** @returns {boolean} Whether the visitor asked for less motion. */
export function prefersStill() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Scrolls to an element, without animation for visitors who asked for less motion. */
export function scrollTo(element) {
  element?.scrollIntoView?.({ behavior: prefersStill() ? 'auto' : 'smooth' });
}
