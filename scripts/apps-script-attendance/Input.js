/**
 * Input: pure reading of what the website sends. Every value is hostile until
 * it has passed here. No Google services, so plain Node can test it.
 */

const MAX_BODY_LENGTH = 1000;
const BODY_TYPE = 'text/plain';
const CODE_SHAPE = /^[2-9A-HJKMNP-Z]{8}$/;
const USER_SHAPE = /^[A-Z0-9][A-Z0-9._\/-]{0,39}$/;
const MAX_TYPED_USER = 60;
const EMPLOYEE_ID_SHAPE = /^[A-Za-z0-9][A-Za-z0-9 ._\/-]{0,39}$/;

/** How near the shop counts as at the shop: wide enough for indoor GPS. */
const AT_SHOP_RADIUS_M = 150;
const DISTANCE_STEP_M = 10;
/** Half way round the world; nobody can be further. */
const MAX_DISTANCE_M = 20100000;
const WHERE_SHOP = 'at shop';
const WHERE_AWAY = 'away';
const WHERE_UNKNOWN = 'unknown';

/** @return {function(*): (string|undefined)} Keeps text of exactly one shape. */
function shaped_(shape) {
  return function (value) {
    // An employee id may hold a space, but not at its end.
    return typeof value === 'string' && shape.test(value) && !/\s$/.test(value) ? value : undefined;
  };
}

/** @return {function(*): (string|undefined)} Keeps only the listed words. */
function oneOf_(words) {
  return function (value) { return words.indexOf(value) === -1 ? undefined : value; };
}

/** @return {string|undefined} A typed user name: capitals, single spaces as hyphens. */
function userText_(value) {
  if (typeof value !== 'string' || value.length > MAX_TYPED_USER) return undefined;
  const user = value.trim().toUpperCase().replace(/\s+/g, '-');
  return USER_SHAPE.test(user) ? user : undefined;
}

/** @return {number|null|undefined} Metres, or null when not shared. */
function cleanDistance_(value) {
  if (value === null) return null;
  return Number.isFinite(value) && value >= 0 && value <= MAX_DISTANCE_M ? value : undefined;
}

/** @return {boolean} Whether a value could be an employee id. */
function isValidEmployeeId_(value) {
  return shaped_(EMPLOYEE_ID_SHAPE)(value) !== undefined;
}

/** @return {Object} A cleaner for every field name. */
function fieldCleaners_() {
  const date = shaped_(/^\d{4}-\d{2}-\d{2}$/);
  const hex = shaped_(/^[0-9a-f]{64}$/);
  return {
    token: hex, session: hex, anyPin: shaped_(/^([0-9]{4}|[0-9]{6})$/), staffPin: shaped_(/^[0-9]{4}$/),
    partnerPin: shaped_(/^[0-9]{6}$/), user: userText_, tapKind: oneOf_(['in', 'out']),
    distance: cleanDistance_, date: date, request: shaped_(CODE_SHAPE), employee: shaped_(EMPLOYEE_ID_SHAPE),
    mark: oneOf_(['P', 'HD', 'W', 'WW', 'H', 'L', 'UL', 'A']), decisionCode: oneOf_(['L', 'UL', 'WW', 'P']),
  };
}

/** @return {Map<string, Object>} What each action takes: field to cleaner. */
function shapes_() {
  const clean = fieldCleaners_();
  const staff = { token: clean.token, pin: clean.staffPin };
  const partner = { token: clean.token, session: clean.session };
  const about = Object.assign({ employee: clean.employee }, partner);
  const word = function (text) { return oneOf_([text]); };
  return new Map([
    ['signIn', { user: clean.user, pin: clean.anyPin }],
    ['me', { token: clean.token }],
    ['tap', Object.assign({ kind: clean.tapKind, distance: clean.distance }, staff)],
    ['request half', Object.assign({ kind: word('half'), from: clean.date }, staff)],
    ['request leave', Object.assign({ kind: word('leave'), from: clean.date, to: clean.date }, staff)],
    ['cancel', Object.assign({ request: clean.request }, staff)],
    ['session', { token: clean.token, pin: clean.partnerPin }],
    ['day', Object.assign({ date: clean.date }, partner)],
    ['signOut', partner],
    ['approve request', Object.assign({ scope: word('request'), request: clean.request, code: clean.decisionCode }, partner)],
    ['approve person', Object.assign({ scope: word('person'), date: clean.date }, about)],
    ['approve at_shop', Object.assign({ scope: word('at_shop'), date: clean.date }, partner)],
    ['decline', Object.assign({ request: clean.request }, partner)],
    ['mark', Object.assign({ date: clean.date, code: clean.mark }, about)],
    ['revokePhones', about],
    ['resetPin', about],
  ]);
}

/** Fields a request may leave out. */
const OPTIONAL_FIELDS = ['tap distance', 'approve request code'];

/** @return {string} The name of the shape a body asks for. */
function shapeName_(value) {
  if (value.action === 'approve') return 'approve ' + value.scope;
  if (value.action === 'request') return 'request ' + value.kind;
  return typeof value.action === 'string' && value.action.indexOf(' ') === -1 ? value.action : '';
}

/** @return {?Object} A clean request with only known fields, or null. */
function cleanRequest_(value) {
  const name = shapeName_(value);
  const shape = shapes_().get(name);
  if (!shape) return null;
  const fields = Object.keys(shape);
  const given = Object.keys(value);
  const isExact = given.every(function (key) { return key === 'action' || fields.indexOf(key) !== -1; });
  if (!isExact) return null;
  const cleaned = fields.filter(function (field) {
    return given.indexOf(field) !== -1 || OPTIONAL_FIELDS.indexOf(name + ' ' + field) === -1;
  }).map(function (field) { return [field, shape[field](value[field])]; });
  const isClean = cleaned.every(function (pair) { return pair[1] !== undefined; });
  return isClean ? Object.assign({ action: value.action }, Object.fromEntries(cleaned)) : null;
}

/** @return {?Object} The parsed object, or null. */
function parseObject_(text) {
  try {
    const value = JSON.parse(text);
    const isObject = value !== null && typeof value === 'object' && !Array.isArray(value);
    return isObject ? value : null;
  } catch (error) {
    return null;
  }
}

/**
 * Reads a POST body.
 * @param {*} postData The event's postData: {contents, length, type}.
 * @return {{request: Object}|{code: string}} A clean request, or why not.
 */
function parseInput_(postData) {
  const data = postData || {};
  if (typeof data.contents !== 'string') return { code: 'bad_request' };
  if (data.contents.length > MAX_BODY_LENGTH || data.length > MAX_BODY_LENGTH) return { code: 'too_large' };
  if (String(data.type).indexOf(BODY_TYPE) !== 0) return { code: 'bad_request' };
  const value = parseObject_(data.contents);
  const request = value ? cleanRequest_(value) : null;
  return request ? { request: request } : { code: 'bad_request' };
}

/**
 * Says where a tap came from.
 * @param {?number} distance Metres from the shop, null when not shared.
 * @return {string} "at shop", "away" or "unknown".
 */
function whereFor_(distance) {
  if (distance === null) return WHERE_UNKNOWN;
  return distance <= AT_SHOP_RADIUS_M ? WHERE_SHOP : WHERE_AWAY;
}

/** @return {number|string} Metres to the nearest ten, or blank. */
function roundDistance_(distance) {
  return distance === null ? '' : Math.round(distance / DISTANCE_STEP_M) * DISTANCE_STEP_M;
}

if (typeof module !== 'undefined') {
  module.exports = {
    AT_SHOP_RADIUS_M, USER_SHAPE, isValidEmployeeId_, whereFor_, roundDistance_, parseInput_,
  };
}
