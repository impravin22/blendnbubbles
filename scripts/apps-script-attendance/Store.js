/**
 * Store: Script Properties, the cache, hashing, mail and who is calling. PINs,
 * phone tokens and sessions are only ever kept as hashes.
 *
 * A caller is {role, id}. Everything about one is stored under "role:id", so a
 * partner and a member of staff never share a record, even with equal ids.
 */
const PROP_ATTENDANCE_ID = 'ATTENDANCE_SHEET_ID';
const PROP_LOG_ID = 'LOG_SHEET_ID';
const PROP_EMAILS = 'NOTIFY_EMAILS';
const PROP_PARTNERS = 'PARTNERS';
const PROP_DRY_RUN = 'DRY_RUN';
const PROP_FOR_PARTNER = 'FOR_PARTNER';
const PROP_NIGHT_TRIGGER = 'NIGHT_TRIGGER_ID';
const PREFIX_PIN = 'PIN_';
const PREFIX_TRIES = 'TRY_';
const PREFIX_PHONES = 'PHONES_';
const PREFIX_SIGN_IN_TRIES = 'SIGN_';
const PREFIX_USER = 'USER_';
const PREFIX_WARNED = 'WARNED_';
const PREFIX_SESSION = 'SESSION_';
const ROLE_STAFF = 'staff';
const ROLE_PARTNER = 'partner';
const PIN_DIGITS = new Map([['staff', 4], ['partner', 6]]);
const LOCK_MS = new Map([['staff', 15 * 60 * 1000], ['partner', 30 * 60 * 1000]]);
const SESSION_MS = 10 * 60 * 1000;
/** The cache keeps nothing longer than this; the property beside it does. */
const LONGEST_CACHE_MS = 6 * 60 * 60 * 1000;
const WARN_AGAIN_MS = LONGEST_CACHE_MS;
const MS_PER_SECOND = 1000;
const OFF_WORDS = ['', 'false', 'no', 'off', '0'];
const MAIL_NAME = 'Staff check-in';
const STACK_FRAMES_KEPT = 3;

/** @return {Date} The time now; the tests replace this. */
function now_() {
  return new Date();
}

/** @return {?string} A Script Property. */
function readProperty_(key) {
  return PropertiesService.getScriptProperties().getProperty(key);
}

/** Stores a Script Property. */
function writeProperty_(key, value) {
  PropertiesService.getScriptProperties().setProperty(key, value);
}

/** Removes a Script Property. */
function deleteProperty_(key) {
  PropertiesService.getScriptProperties().deleteProperty(key);
}

/** @return {string} The name a caller's records are kept under. */
function keyOf_(caller) {
  return caller.role + ':' + caller.id;
}

/**
 * Says whether this is a trial. Anything that is not a clear "off" counts as
 * on, so a typing slip never starts writing to the sheet.
 * @return {boolean} True while nothing may be written to the month tabs.
 */
function isTrial_() {
  return OFF_WORDS.indexOf(String(readProperty_(PROP_DRY_RUN) || '').trim().toLowerCase()) === -1;
}

/** @return {string} SHA-256 of a text, in hexadecimal. */
function digestHex_(text) {
  return bytesToHex_(Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8));
}

/** @return {string} 64 random hexadecimal characters. */
function randomHex_() {
  return digestHex_(Utilities.getUuid() + Utilities.getUuid());
}

/** @return {string} The first usable draw of random text. */
function draw_(fromHex) {
  let drawn = '';
  while (drawn === '') drawn = fromHex(randomHex_());
  return drawn;
}

/** @return {string} A new PIN of the length a role uses. */
function newPin_(role) {
  return draw_(function (hex) { return pinFromHex_(hex, PIN_DIGITS.get(role)); });
}

/** @return {Array<{id: string, name: string}>} The partners. */
function partners_() {
  return parsePartners_(readProperty_(PROP_PARTNERS));
}

/** @return {?{role: string, id: string}} Whose stored record holds a hash. */
function callerWithHash_(prefix, hash, hashesIn) {
  const all = PropertiesService.getScriptProperties().getProperties();
  const owners = Object.keys(all).filter(function (key) { return key.indexOf(prefix) === 0; })
    .map(function (key) { return { id: key.slice(prefix.length), hashes: hashesIn(all[key]) }; });
  const owner = findByHash_(owners, hash);
  return owner ? parseCaller_(owner.id) : null;
}

/** @return {?{role: string, id: string}} Whose phone a token belongs to. */
function callerOfToken_(token) {
  return callerWithHash_(PREFIX_PHONES, digestHex_(token), parsePhones_);
}

/** @return {Object<string, string>} Every user name given, by the caller it belongs to. */
function usersByCaller_() {
  const all = PropertiesService.getScriptProperties().getProperties();
  return Object.fromEntries(Object.keys(all).filter(function (key) { return key.indexOf(PREFIX_USER) === 0; })
    .map(function (key) { return [key.slice(PREFIX_USER.length), all[key]]; }));
}

/** @return {?{role: string, id: string}} Whose user name this is. */
function callerOfUser_(user) {
  const users = usersByCaller_();
  const owners = Object.keys(users).filter(function (key) { return users[key] === user; });
  return owners.length === 1 ? parseCaller_(owners[0]) : null;
}

/** @return {string} A person's user name, given the first time it is asked for. */
function userOf_(person) {
  const given = readProperty_(PREFIX_USER + keyOf_(person));
  if (given) return given;
  const users = usersByCaller_();
  const taken = Object.keys(users).map(function (key) { return users[key]; })
    .concat(partners_().map(function (partner) { return partner.id.toUpperCase(); }));
  const user = person.role === ROLE_PARTNER ? person.id.toUpperCase() : userNameFor_(person.name, person.id, taken);
  writeProperty_(PREFIX_USER + keyOf_(person), user);
  return user;
}

/** @return {Array<string>} The hashes of a caller's phones. */
function phonesOf_(caller) {
  return parsePhones_(readProperty_(PREFIX_PHONES + keyOf_(caller)));
}

/** @return {boolean} Whether a caller has a PIN. */
function hasPin_(caller) {
  return isUsablePinRecord_(readProperty_(PREFIX_PIN + keyOf_(caller)));
}

/** Stores a PIN's hash and forgets earlier wrong tries. */
function storePin_(caller, pin) {
  writeProperty_(PREFIX_PIN + keyOf_(caller), makePinRecord_(pin, randomHex_(), digestHex_));
  clearAttempts_(caller, phoneDoor_(caller));
  clearAttempts_(caller, signInDoor_());
}

/** Forgets everything kept about a caller who may no longer sign in, the user name too. */
function forgetCaller_(caller) {
  removePhones_(caller);
  deleteProperty_(PREFIX_USER + keyOf_(caller));
  clearAttempts_(caller, phoneDoor_(caller));
  clearAttempts_(caller, signInDoor_());
}

/** @return {Array<{role: string, id: string}>} Everyone with a user name, a PIN or a phone. */
function knownCallers_() {
  const prefixes = [PREFIX_USER, PREFIX_PIN, PREFIX_PHONES];
  const keys = Object.keys(PropertiesService.getScriptProperties().getProperties());
  const names = prefixes.reduce(function (all, prefix) {
    return all.concat(keys.filter(function (key) { return key.indexOf(prefix) === 0; })
      .map(function (key) { return key.slice(prefix.length); }));
  }, []);
  return names.filter(function (name, index) { return names.indexOf(name) === index; })
    .map(parseCaller_).filter(function (caller) { return caller !== null; });
}

/** @return {number} How many phones were cut off. */
function removePhones_(caller) {
  const count = phonesOf_(caller).length;
  deleteProperty_(PREFIX_PHONES + keyOf_(caller));
  // Without a new PIN they could sign straight in again.
  deleteProperty_(PREFIX_PIN + keyOf_(caller));
  return count;
}

/** @return {{session: string, untilText: string}} A new session for one phone. */
function openSession_(token, nowMs) {
  const session = randomHex_();
  const expires = nowMs + SESSION_MS;
  CacheService.getScriptCache().put(PREFIX_SESSION + digestHex_(token),
    JSON.stringify({ hash: digestHex_(session), expires: expires }), SESSION_MS / MS_PER_SECOND);
  return { session: session, untilText: kolkataNow_(new Date(expires)).timeText };
}

/** Ends the session of a phone. */
function closeSession_(token) {
  CacheService.getScriptCache().remove(PREFIX_SESSION + digestHex_(token));
}

/** @return {boolean} Whether a session was opened on this phone and is not over. */
function isInSession_(token, session, nowMs) {
  const stored = CacheService.getScriptCache().get(PREFIX_SESSION + digestHex_(token));
  return isSessionLive_(stored, digestHex_(session), nowMs);
}

/** @return {{prefix: string, lockMs: number, forgetMs: number}} The count for PINs typed on a person's own phone. */
function phoneDoor_(caller) {
  return { prefix: PREFIX_TRIES, lockMs: LOCK_MS.get(caller.role), forgetMs: FORGET_TRIES_MS };
}

/**
 * The count for signing in on a new phone. It is apart, so that a stranger who
 * guesses cannot lock the phone a person already has.
 * @return {{prefix: string, lockMs: number, forgetMs: number}} The count.
 */
function signInDoor_() {
  return { prefix: PREFIX_SIGN_IN_TRIES, lockMs: SIGN_IN_LOCK_MS, forgetMs: SIGN_IN_LOCK_MS };
}

/** @return {{fails: number, lockedUntil: number}} The stricter of cache and property. */
function readAttempts_(caller, door) {
  const key = door.prefix + keyOf_(caller);
  return strictestAttempts_(CacheService.getScriptCache().get(key), readProperty_(key));
}

/** Keeps a try count in the cache and in a property. */
function writeAttempts_(caller, door, attempts) {
  const key = door.prefix + keyOf_(caller);
  const text = JSON.stringify(attempts);
  writeProperty_(key, text);
  CacheService.getScriptCache().put(key, text, Math.min(door.lockMs, LONGEST_CACHE_MS) / MS_PER_SECOND);
}

/** Forgets wrong tries after a right PIN or a reset. */
function clearAttempts_(caller, door) {
  deleteProperty_(door.prefix + keyOf_(caller));
  CacheService.getScriptCache().remove(door.prefix + keyOf_(caller));
}

/** @return {boolean} Whether a warning about a caller is due; asking uses it up for a while. */
function isWarningDue_(caller) {
  const key = PREFIX_WARNED + keyOf_(caller);
  const cache = CacheService.getScriptCache();
  if (cache.get(key) !== null) return false;
  cache.put(key, '1', WARN_AGAIN_MS / MS_PER_SECOND);
  return true;
}

/** Sends one message. */
function sendMail_(recipients, subject, body) {
  MailApp.sendEmail({ to: recipients.join(','), subject: subject, body: body, name: MAIL_NAME });
}

/** Sends one message to the script's owner. */
function mailOwner_(subject, body) {
  sendMail_([Session.getEffectiveUser().getEmail()], subject, body);
}

/** Notes a failure for the owner: its kind and place, never its message. */
function noteFailure_(error) {
  const frames = String(error && error.stack).split('\n')
    .filter(function (line) { return /^\s+at /.test(line); })
    .slice(0, STACK_FRAMES_KEPT)
    .map(function (line) { return line.trim(); });
  Logger.log('Attendance failure: ' + [(error && error.name) || 'Error'].concat(frames).join(' | '));
}

/**
 * Stops anyone but the script's owner in the script editor. An anonymous visitor
 * has no address, so this fails closed.
 */
function requireOwner_() {
  const active = Session.getActiveUser().getEmail();
  if (!constantTimeEquals_(active, Session.getEffectiveUser().getEmail())) {
    throw new Error('Only the script's owner can run this, from the script editor.');
  }
}
