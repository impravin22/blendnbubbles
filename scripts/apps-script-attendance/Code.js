/**
 * Staff check-in: the web address the shop's website talks to.
 *
 * A phone sends JSON as text/plain, so the browser sends no preflight, and
 * reads JSON back. Anyone on the internet can call doPost: nothing is read
 * from a sheet until a phone's token or a live pairing code is recognised, and
 * every action says which role may use it and what it must prove. Setting up
 * and undoing: README.md.
 */
const LIVENESS_TEXT = 'Staff check-in is running.';
const LOCK_WAIT_MS = 20000;
const ROLE_ANY = 'any';
const PROOF_NONE = 'none';
const PROOF_PIN = 'pin';
const PROOF_SESSION = 'session';
const ACTION_LOCKED = 'locked';
const ACTION_PAIRED = 'paired';
const NOTE_LOCKED = 'Five wrong PINs';

/**
 * Says the service is up. It answers nothing else, whatever is asked.
 * @return {TextOutput} One line.
 */
function doGet() {
  return ContentService.createTextOutput(LIVENESS_TEXT).setMimeType(ContentService.MimeType.TEXT);
}

/**
 * Answers the website.
 * @param {Object} event The POST event.
 * @return {TextOutput} JSON, {ok: true, ...} or {ok: false, code, ...}.
 */
function doPost(event) {
  return ContentService.createTextOutput(JSON.stringify(answer_(event)))
    .setMimeType(ContentService.MimeType.JSON);
}

/** @return {Object} A refusal the page understands. */
function refuse_(code, details) {
  return Object.assign({ ok: false, code: code }, details || {});
}

/**
 * Runs work while no other change or check is running.
 * @param {function(): *} work What to run.
 * @return {*} Its result, or a "busy" refusal.
 */
function withLock_(work) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(LOCK_WAIT_MS)) return refuse_('busy');
  try {
    return work();
  } finally {
    lock.releaseLock();
  }
}

/** @return {Object} The answer to a POST; a failure becomes a plain refusal. */
function answer_(event) {
  try {
    const parsed = parseInput_(event && event.postData);
    if (!parsed.request) return refuse_(parsed.code);
    return parsed.request.action === 'pair' ? pair_(parsed.request) : dispatch_(parsed.request);
  } catch (error) {
    return refuse_('sheet_problem', { message: tellable_(error) });
  }
}

/**
 * Says who may use each action, what they prove, and whether it changes things.
 * Built on demand: the files may load in any order.
 * @return {Map<string, Object>} Rules by action. No rule, no access.
 */
function accessRules_() {
  const anyone = { role: ROLE_ANY, proof: PROOF_NONE };
  const staff = { role: ROLE_STAFF, proof: PROOF_PIN, isChange: true };
  const signIn = { role: ROLE_PARTNER, proof: PROOF_PIN, isChange: true };
  const look = { role: ROLE_PARTNER, proof: PROOF_SESSION };
  const change = { role: ROLE_PARTNER, proof: PROOF_SESSION, isChange: true };
  const rule = function (access, run) { return Object.assign({ run: run }, access); };
  return new Map([
    ['me', rule(anyone, me_)],
    ['tap', rule(staff, tap_)],
    ['request', rule(staff, request_)],
    ['cancel', rule(staff, cancel_)],
    ['session', rule(signIn, session_)],
    ['day', rule(look, day_)],
    ['signOut', rule(look, signOut_)],
    ['approve', rule(change, approve_)],
    ['decline', rule(change, decline_)],
    ['mark', rule(change, mark_)],
    ['issuePairing', rule(change, issuePairing_)],
    ['revokePhones', rule(change, revokePhones_)],
    ['resetPin', rule(change, resetPin_)],
  ]);
}

/** @return {Object} The answer to any action but pairing. */
function dispatch_(request) {
  const caller = callerOfToken_(request.token);
  if (!caller) return refuse_('not_paired');
  const rule = accessRules_().get(request.action);
  if (!rule || (rule.role !== ROLE_ANY && rule.role !== caller.role)) return refuse_('not_allowed');
  const lockedOut = rule.proof === PROOF_PIN ? lockedOut_(caller) : null;
  if (lockedOut) return lockedOut;
  if (!rule.isChange) return admit_(rule, request, caller);
  return withLock_(function () {
    // The phone may have been cut off while this call waited its turn.
    return callerOfToken_(request.token) ? admit_(rule, request, caller) : refuse_('not_paired');
  });
}

/** @return {?Object} A refusal for a locked name, found without any lock or sheet. */
function lockedOut_(caller) {
  const state = lockState_(readAttempts_(caller), now_().getTime());
  return state.locked ? lockedRefusal_(state.lockedUntil) : null;
}

/** @return {Object} The action's answer, once the caller has proved enough. */
function admit_(rule, request, caller) {
  const batch = newBatch_();
  if (rule.proof === PROOF_SESSION && !isInSession_(request.token, request.session, batch.nowMs)) {
    return refuse_('session_expired');
  }
  const person = personOf_(caller, batch);
  if (!person || !canAct_(person, batch)) return refuse_('not_active');
  const refusal = rule.proof === PROOF_PIN ? checkPin_(person, request.pin, batch) : null;
  return refusal || rule.run(request, person, batch);
}

/** @return {?Object} Who a caller is now: an active person or a listed partner. */
function personOf_(caller, batch) {
  if (caller.role === ROLE_STAFF) return activePerson_(batch.staff(), caller.id);
  const partner = partners_().find(function (other) { return other.id === caller.id; });
  return partner ? Object.assign({ role: ROLE_PARTNER }, partner) : null;
}

/** @return {boolean} Whether a person may act today; staff must have joined. */
function canAct_(person, batch) {
  return person.role === ROLE_PARTNER || hasJoined_(person.joined, batch.today.dateKey);
}

/** Pairs a phone with the person a one-time code was issued for. */
function pair_(request) {
  // Outside the lock first, so guessing codes cannot hold up real taps.
  const early = callerOfCode_(request.code, now_().getTime());
  if (!early) return refuse_('bad_code');
  const lockedOut = lockedOut_(early);
  if (lockedOut) return lockedOut;
  return withLock_(function () {
    const batch = newBatch_();
    const caller = callerOfCode_(request.code, batch.nowMs);
    if (!caller) return refuse_('bad_code');
    const person = personOf_(caller, batch);
    if (!person) return refuse_('not_active');
    const refusal = checkPin_(person, request.pin, batch);
    if (refusal) return refusal;
    const phones = phonesOf_(caller);
    if (phones.length >= MAX_PHONES) return refuse_('too_many_phones');
    const token = randomHex_();
    deleteProperty_(PREFIX_PAIRING + keyOf_(caller));
    writeProperty_(PREFIX_PHONES + keyOf_(caller), JSON.stringify(phones.concat(digestHex_(token))));
    tryToLog_(batch, person, ACTION_PAIRED, { note: 'Phone ' + (phones.length + 1) + ' of ' + MAX_PHONES });
    return { ok: true, token: token, role: caller.role, name: person.name };
  });
}

/** @return {?Object} Null when the PIN is right, otherwise a refusal. */
function checkPin_(person, pin, batch) {
  const attempts = readAttempts_(person);
  const state = lockState_(attempts, batch.nowMs);
  if (state.locked) return lockedRefusal_(state.lockedUntil);
  if (!hasPin_(person)) return refuse_('no_pin');
  if (verifyPin_(pin, readProperty_(PREFIX_PIN + keyOf_(person)), digestHex_)) {
    if (attempts.fails > 0) clearAttempts_(person);
    return null;
  }
  const next = registerFailure_(attempts, batch.nowMs, LOCK_MS.get(person.role));
  writeAttempts_(person, next);
  const nextState = lockState_(next, batch.nowMs);
  if (!nextState.locked) return refuse_('wrong_pin', { triesLeft: nextState.triesLeft });
  tryToLog_(batch, person, ACTION_LOCKED, { note: NOTE_LOCKED });
  if (person.role === ROLE_PARTNER) warnOfPartnerLock_(person, batch);
  return lockedRefusal_(nextState.lockedUntil);
}

/** Tells the shop account that someone is guessing a partner's PIN. */
function warnOfPartnerLock_(person, batch) {
  try {
    mailShop_('Partner PIN locked', 'Five wrong PINs were typed for partner ' + person.id + ' at ' +
      batch.today.timestamp + '. If that was not the partner, run revokePartnerPhones for them.');
  } catch (error) {
    noteFailure_(error);
  }
}

/** @return {Object} A refusal that says when the name opens again. */
function lockedRefusal_(lockedUntil) {
  return refuse_('locked', { untilText: kolkataNow_(new Date(lockedUntil)).timeText });
}

/** Ends a partner's session. */
function signOut_(request) {
  closeSession_(request.token);
  return { ok: true };
}

/** Opens a partner's session; the PIN has been checked. */
function session_(request, partner, batch) {
  return Object.assign({ ok: true, name: partner.name }, openSession_(request.token, batch.nowMs));
}
