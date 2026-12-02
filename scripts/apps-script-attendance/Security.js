/**
 * Security: pure user name, PIN, phone and lockout rules. No Google
 * services, so plain Node can test it. The digest is passed in.
 */

/**
 * Rounds of SHA-256 per PIN check. A four digit PIN has 10,000 values, so no
 * hash can protect it once Script Properties leak: the lockout is the real
 * guard. The rounds only make a leaked property less than plain text.
 */
const PIN_HASH_ITERATIONS = 1000;
const MAX_PIN_HASH_ITERATIONS = 20000;
const MAX_WRONG_TRIES = 5;
const FORGET_TRIES_MS = 60 * 60 * 1000;
const MAX_LOG_CELL_LENGTH = 200;
const DRAW_SPACE = Math.pow(2, 32);

const MAX_PHONES = new Map([['staff', 2], ['partner', 6]]);
/** Guessing from a phone nobody has signed in on is locked for longer than a slip on one's own. */
const SIGN_IN_LOCK_MS = 24 * 60 * 60 * 1000;
const USER_PREFIX = 'BNB-';
/** Short enough that the whole name still fits what may be typed. */
const MAX_USER_NAME = 30;
/** No 0, 1, I, L or O, so a code survives being read out. */
const CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const CODE_LENGTH = 8;
/** Largest multiple of the alphabet in a byte: values above it would favour some letters. */
const CODE_REJECT_FROM = Math.floor(256 / CODE_ALPHABET.length) * CODE_ALPHABET.length;
const HASH_SHAPE = /^[0-9a-f]{64}$/;
const EMAIL_SHAPE = /^[^\s@,<>"]+@[^\s@,<>"]+\.[^\s@,<>"]+$/;

/** @return {boolean} Whether every character matches, reading all of them. */
function compareCodes_(left, right) {
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return difference === 0;
}

/**
 * Compares two secrets without stopping at the first difference.
 * @param {*} left One value.
 * @param {*} right The other value.
 * @return {boolean} True only for identical, non-empty strings.
 */
function constantTimeEquals_(left, right) {
  if (typeof left !== 'string' || typeof right !== 'string') return false;
  if (left.length === 0 || left.length !== right.length) return false;
  return compareCodes_(left, right);
}

/**
 * Turns the signed bytes Apps Script returns into hexadecimal.
 * @param {Array<number>} bytes Values from -128 to 255.
 * @return {string} Lower case hexadecimal.
 */
function bytesToHex_(bytes) {
  return bytes.map(function (byte) {
    const unsigned = (byte + 256) % 256;
    return (unsigned < 16 ? '0' : '') + unsigned.toString(16);
  }).join('');
}

/**
 * Hashes a PIN with a salt, many times over.
 * @param {string} pin Four digits.
 * @param {string} salt Random text kept with the hash.
 * @param {number} iterations How many digests to run.
 * @param {function(string): string} digestHex SHA-256 to hexadecimal.
 * @return {string} 64 hexadecimal characters.
 */
function hashPin_(pin, salt, iterations, digestHex) {
  let hash = digestHex(salt + ':' + pin);
  for (let round = 1; round < iterations; round += 1) {
    hash = digestHex(salt + ':' + hash);
  }
  return hash;
}

/**
 * Builds the text stored for a PIN.
 * @param {string} pin Four digits.
 * @param {string} salt Random text.
 * @param {function(string): string} digestHex SHA-256 to hexadecimal.
 * @return {string} JSON holding the salt, the rounds and the hash, never the PIN.
 */
function makePinRecord_(pin, salt, digestHex) {
  return JSON.stringify({
    salt: salt,
    iterations: PIN_HASH_ITERATIONS,
    hash: hashPin_(pin, salt, PIN_HASH_ITERATIONS, digestHex),
  });
}

/** @return {?{salt: string, iterations: number, hash: string}} Null when unusable. */
function parsePinRecord_(text) {
  const record = parseJson_(text);
  const rounds = record.iterations;
  const isSound = typeof record.salt === 'string' && record.salt !== '' &&
    Number.isInteger(rounds) && rounds >= 1 && rounds <= MAX_PIN_HASH_ITERATIONS &&
    typeof record.hash === 'string' && record.hash.length === 64;
  return isSound ? record : null;
}

/** @return {boolean} Whether the stored text can verify a PIN. */
function isUsablePinRecord_(text) {
  return parsePinRecord_(text) !== null;
}

/**
 * Checks a PIN against its stored record.
 * @param {string} pin What was typed.
 * @param {?string} recordText What is stored.
 * @param {function(string): string} digestHex SHA-256 to hexadecimal.
 * @return {boolean} False for a missing or broken record.
 */
function verifyPin_(pin, recordText, digestHex) {
  const record = parsePinRecord_(recordText);
  if (!record) return false;
  return constantTimeEquals_(hashPin_(pin, record.salt, record.iterations, digestHex), record.hash);
}

/** @return {boolean} Whether a PIN is all one digit or a straight run. */
function isEasyPin_(pin) {
  const steps = pin.split('').slice(1).map(function (digit, index) {
    return Number(digit) - Number(pin[index]);
  });
  const isConstant = steps.every(function (step) { return step === steps[0]; });
  return isConstant && Math.abs(steps[0]) <= 1;
}

/**
 * Takes a PIN from random hexadecimal.
 * @param {string} hex At least 8 random hexadecimal characters.
 * @param {number} digits How long the PIN is.
 * @return {string} The PIN, or blank when the caller must draw again.
 */
function pinFromHex_(hex, digits) {
  const space = Math.pow(10, digits);
  const value = parseInt(hex.slice(0, 8), 16);
  // Values above the largest multiple of the space would favour low PINs.
  if (!(value < Math.floor(DRAW_SPACE / space) * space)) return '';
  const pin = String(value % space).padStart(digits, '0');
  return isEasyPin_(pin) ? '' : pin;
}

/**
 * Makes the user name a person signs in with: BNB- and their first name.
 * @param {string} name The name on the Setup tab.
 * @param {string} id The employee id, for a name that is taken or cannot be typed.
 * @param {Array<string>} taken User names already given.
 * @return {string} A user name.
 */
function userNameFor_(name, id, taken) {
  const plain = function (text) {
    return String(text).toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, MAX_USER_NAME);
  };
  const names = [plain(String(name).trim().split(/\s+/)[0]), plain(id), plain(id) + '-2', plain(id) + '-3'];
  const free = names.map(function (one) { return USER_PREFIX + one; }).find(function (user) {
    return user !== USER_PREFIX && taken.indexOf(user) === -1;
  });
  return free || USER_PREFIX + plain(id);
}

/**
 * Takes a short name for a request from random hexadecimal.
 * @param {string} hex 64 random hexadecimal characters.
 * @return {string} Eight characters, or blank when the caller must draw again.
 */
function codeFromHex_(hex) {
  const bytes = hex.match(/../g).map(function (pair) { return parseInt(pair, 16); });
  const letters = bytes.filter(function (byte) { return byte < CODE_REJECT_FROM; })
    .slice(0, CODE_LENGTH)
    .map(function (byte) { return CODE_ALPHABET[byte % CODE_ALPHABET.length]; });
  return letters.length === CODE_LENGTH ? letters.join('') : '';
}

/** @return {boolean} Whether a value is 64 lower case hexadecimal characters. */
function isHash_(value) {
  return typeof value === 'string' && value.length === 64 && HASH_SHAPE.test(value);
}

/**
 * Finds whose stored hash matches, comparing every one in constant time.
 * @param {Array<{id: string, hashes: Array<string>}>} owners Everyone's hashes.
 * @param {string} hash The hash of what was sent.
 * @return {?Object} The owner, or null.
 */
function findByHash_(owners, hash) {
  return owners.reduce(function (found, owner) {
    const isOwner = owner.hashes.filter(function (stored) {
      return constantTimeEquals_(stored, hash);
    }).length > 0;
    return isOwner ? owner : found;
  }, null);
}

/** @return {Array<string>} The stored hashes of a person's phones. */
function parsePhones_(text) {
  const value = parseJson_(text);
  return Array.isArray(value) ? value.filter(isHash_) : [];
}

/** @return {?{hash: string, expires: number}} A session record that is still live. */
function parseSession_(text, nowMs) {
  const record = parseJson_(text);
  const isLive = isHash_(record.hash) && Number.isFinite(record.expires) && nowMs < record.expires;
  return isLive ? { hash: record.hash, expires: record.expires } : null;
}

/**
 * Reads the partners, such as "P1=First name, P2=Second name".
 * @param {?string} text The PARTNERS property.
 * @return {Array<{id: string, name: string}>} Only clear entries, no id twice.
 */
function parsePartners_(text) {
  const pairs = String(text || '').split(',').map(function (part) {
    const match = /^\s*([A-Za-z0-9-]{1,20})\s*=\s*([^=]{1,40}?)\s*$/.exec(part);
    return match ? { id: match[1], name: match[2] } : null;
  }).filter(Boolean);
  return pairs.filter(function (pair) {
    return pairs.filter(function (other) { return other.id === pair.id; }).length === 1;
  });
}

/** @return {?{role: string, id: string}} Who a stored key belongs to. */
function parseCaller_(key) {
  const match = /^(staff|partner):([^:]+)$/.exec(key);
  return match ? { role: match[1], id: match[2] } : null;
}

/** @return {boolean} Whether a stored session has this hash and is not over. */
function isSessionLive_(text, hash, nowMs) {
  const record = parseSession_(text, nowMs);
  return record !== null && constantTimeEquals_(record.hash, hash);
}

/** @return {Object} The parsed object, or an empty one. */
function parseJson_(text) {
  try {
    const value = JSON.parse(text);
    return value !== null && typeof value === 'object' ? value : {};
  } catch (error) {
    return {};
  }
}

/**
 * Merges the cached and the stored try counts, keeping the stricter of each,
 * so losing either one never unlocks a name.
 * @param {?string} cached JSON from the cache.
 * @param {?string} stored JSON from the property.
 * @return {{fails: number, lockedUntil: number, lastAt: number}} The stricter record.
 */
function strictestAttempts_(cached, stored) {
  const records = [parseJson_(cached), parseJson_(stored)];
  const worst = function (field) {
    return Math.max.apply(null, records.map(function (record) {
      return Number.isFinite(record[field]) ? record[field] : 0;
    }));
  };
  return { fails: worst('fails'), lockedUntil: worst('lockedUntil'), lastAt: worst('lastAt') };
}

/** @return {number} Wrong tries that still count: none after a lock or a long enough quiet. */
function liveFails_(attempts, nowMs, forgetMs) {
  const isQuiet = nowMs - attempts.lastAt >= forgetMs;
  const isLockOver = attempts.lockedUntil > 0 && nowMs >= attempts.lockedUntil;
  return isQuiet || isLockOver ? 0 : attempts.fails;
}

/**
 * Says whether a name is locked and how many tries are left.
 * @param {{fails: number, lockedUntil: number}} attempts The record.
 * @param {number} nowMs The time now.
 * @param {number} forgetMs The quiet after which wrong tries no longer count.
 * @return {{locked: boolean, triesLeft: number, lockedUntil: number}} The state.
 */
function lockState_(attempts, nowMs, forgetMs) {
  if (nowMs < attempts.lockedUntil) {
    return { locked: true, triesLeft: 0, lockedUntil: attempts.lockedUntil };
  }
  return { locked: false, triesLeft: MAX_WRONG_TRIES - liveFails_(attempts, nowMs, forgetMs), lockedUntil: 0 };
}

/**
 * Counts one wrong PIN.
 * @param {{fails: number, lockedUntil: number}} attempts The record so far.
 * @param {number} nowMs The time now.
 * @param {number} lockMs How long the last wrong try locks for.
 * @param {number} forgetMs The quiet after which wrong tries no longer count.
 * @return {{fails: number, lockedUntil: number, lastAt: number}} A new record.
 */
function registerFailure_(attempts, nowMs, lockMs, forgetMs) {
  const fails = liveFails_(attempts, nowMs, forgetMs) + 1;
  return { fails: fails, lockedUntil: fails >= MAX_WRONG_TRIES ? nowMs + lockMs : 0, lastAt: nowMs };
}

/**
 * Makes a value safe for a Log cell: one line, capped, and never a formula.
 * Sheets runs a leading =, +, - or @ as a formula; a leading quote makes it text.
 * @param {*} value Anything.
 * @return {string} Inert text.
 */
function logCell_(value) {
  if (value === null || value === undefined) return '';
  const text = String(value).replace(/[\u0000-\u001f\u007f]+/g, ' ').trim()
    .slice(0, MAX_LOG_CELL_LENGTH);
  return /^[=+\-@]/.test(text) ? "'" + text : text;
}

/**
 * Reads a comma separated list of addresses.
 * @param {?string} text The NOTIFY_EMAILS property.
 * @return {Array<string>} Unique plain addresses.
 */
function validEmails_(text) {
  const parts = String(text || '').split(',').map(function (part) {
    return part.replace(/^ +| +$/g, '');
  });
  return parts.filter(function (part, index) {
    return EMAIL_SHAPE.test(part) && parts.indexOf(part) === index;
  });
}

if (typeof module !== 'undefined') {
  module.exports = {
    PIN_HASH_ITERATIONS, compareCodes_, constantTimeEquals_, bytesToHex_, hashPin_,
    makePinRecord_, isUsablePinRecord_, verifyPin_, isEasyPin_, pinFromHex_, codeFromHex_,
    userNameFor_, findByHash_, parsePhones_, parseSession_, parsePartners_, parseCaller_,
    isSessionLive_, strictestAttempts_, lockState_, registerFailure_, logCell_, validEmails_,
  };
}
