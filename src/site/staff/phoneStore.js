// What a paired phone remembers: whose it is, and the token that proves it. The
// PIN is never kept.
const PHONE_KEY = 'bnb-staff-phone';
const TRIAL_KEY = 'bnb-staff-trial';
const TOKEN_SHAPE = /^[0-9a-f]{64}$/;
const ROLES = Object.freeze(['staff', 'partner']);

/** @returns {?{token: string, role: string, name: string}} The paired phone, or null. */
export function readPhone() {
  try {
    const phone = JSON.parse(window.localStorage.getItem(PHONE_KEY));
    const isWhole = TOKEN_SHAPE.test(phone?.token) && ROLES.includes(phone.role) && typeof phone.name === 'string';
    return isWhole ? phone : null;
  } catch {
    return null; // Storage blocked, or not ours.
  }
}

/** @returns {boolean} Whether this browser can keep a pairing: asked before a code is used up. */
export function canRemember() {
  try {
    window.localStorage.setItem(TRIAL_KEY, '1');
    window.localStorage.removeItem(TRIAL_KEY);
    return true;
  } catch {
    return false;
  }
}

/** @returns {boolean} Whether this browser could keep the phone paired. */
export function savePhone({ token, role, name }) {
  try {
    window.localStorage.setItem(PHONE_KEY, JSON.stringify({ token, role, name }));
    return true;
  } catch {
    return false;
  }
}

/** Forgets the pairing, as when a partner has removed the phone. */
export function forgetPhone() {
  try {
    window.localStorage.removeItem(PHONE_KEY);
  } catch {
    // Storage blocked: nothing was kept.
  }
}
