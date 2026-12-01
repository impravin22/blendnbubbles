/**
 * Staff check-in: the web address the shop's website talks to.
 *
 * A phone sends JSON as text/plain, so the browser sends no preflight, and
 * reads JSON back. Anyone on the internet can call doPost: nothing is read
 * from a sheet until a phone's token or a person's PIN is recognised, and every
 * action says which role may use it and what it must prove. Setting up
 * and undoing: README.md.
 */
const LIVENESS_TEXT = 'Staff check-in is running.';
const LOCK_WAIT_MS = 20000;
const ROLE_ANY = 'any';
const PROOF_NONE = 'none';
const PROOF_PIN = 'pin';
const PROOF_SESSION = 'session';
const ACTION_LOCKED = 'locked';
const ACTION_PHONE = 'phone added';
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
    return parsed.request.action === 'signIn' ? signIn_(parsed.request) : dispatch_(parsed.request);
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
    ['revokePhones', rule(change, revokePhones_)],
    ['resetPin', rule(change, resetPin_)],
  ]);
}

/** @return {Object} The answer to any action but signing in. */
function dispatch_(request) {
  const caller = callerOfToken_(request.token);
  if (!caller) return refuse_('not_paired');
  const rule = accessRules_().get(request.action);
  if (!rule || (rule.role !== ROLE_ANY && rule.role !== caller.role)) return refuse_('not_allowed');
  const lockedOut = rule.proof === PROOF_PIN ? lockedOut_(caller, phoneDoor_(caller)) : null;
  if (lockedOut) return lockedOut;
  if (!rule.isChange) return admit_(rule, request, caller);
  return withLock_(function () {
    // The phone may have been cut off while this call waited its turn.
    return callerOfToken_(request.token) ? admit_(rule, request, caller) : refuse_('not_paired');
  });
}

/** @return {?Object} A refusal for a locked name, found without any lock or sheet. */
function lockedOut_(caller, door) {
  const state = lockState_(readAttempts_(caller, door), now_().getTime(), door.forgetMs);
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
  const refusal = rule.proof === PROOF_PIN ? checkPin_(person, request.pin, batch, phoneDoor_(person)) : null;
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

/**
 * Signs a person in on a new phone. Nothing is read from the attendance sheet
 * until the PIN is right, and an unknown user, a wrong PIN and a locked user all
 * look the same.
 */
function signIn_(request) {
  const caller = callerOfUser_(request.user);
  if (!caller) return refuse_('wrong_sign_in');
  // Before the lock, so nobody can hold it with a name that cannot sign in anyway.
  if (!hasPin_(caller) || lockedOut_(caller, signInDoor_())) return refuse_('wrong_sign_in');
  return withLock_(function () {
    const batch = newBatch_();
    const refusal = checkPin_(Object.assign({ name: '' }, caller), request.pin, batch, signInDoor_());
    if (refusal) return refuse_('wrong_sign_in');
    const person = personOf_(caller, batch);
    return person ? addPhone_(caller, person, batch) : refuse_('not_active');
  });
}

/** @return {Object} The token of a new phone, or why there is none. */
function addPhone_(caller, person, batch) {
  const phones = phonesOf_(caller);
  const most = MAX_PHONES.get(caller.role);
  if (phones.length >= most) return refuse_('too_many_phones');
  const token = randomHex_();
  writeProperty_(PREFIX_PHONES + keyOf_(caller), JSON.stringify(phones.concat(digestHex_(token))));
  const note = 'Phone ' + (phones.length + 1) + ' of ' + most;
  tryToLog_(batch, person, ACTION_PHONE, { note: note });
  tryToMail_('New phone signed in', userOf_(person) + ' signed in on a new phone at ' + batch.today.timestamp + '. ' + note +
    '. If nobody meant to, remove their phones and give them a new PIN.');
  return { ok: true, token: token, role: caller.role, name: person.name };
}

/** @return {?Object} Null when the PIN is right, otherwise a refusal. */
function checkPin_(person, pin, batch, door) {
  const attempts = readAttempts_(person, door);
  const state = lockState_(attempts, batch.nowMs, door.forgetMs);
  if (state.locked) return lockedRefusal_(state.lockedUntil);
  if (!hasPin_(person)) return refuse_('no_pin');
  if (verifyPin_(pin, readProperty_(PREFIX_PIN + keyOf_(person)), digestHex_)) {
    if (attempts.fails > 0) clearAttempts_(person, door);
    return null;
  }
  const next = registerFailure_(attempts, batch.nowMs, door.lockMs, door.forgetMs);
  writeAttempts_(person, door, next);
  const nextState = lockState_(next, batch.nowMs, door.forgetMs);
  if (!nextState.locked) return refuse_('wrong_pin', { triesLeft: nextState.triesLeft });
  tryToLog_(batch, person, ACTION_LOCKED, { note: NOTE_LOCKED });
  const isStranger = door.prefix === PREFIX_SIGN_IN_TRIES;
  if (isStranger || person.role === ROLE_PARTNER) warnOfLock_(person, batch, isStranger);
  return lockedRefusal_(nextState.lockedUntil);
}

/** Tells the script's owner that someone is guessing a PIN, a few times a day at most. */
function warnOfLock_(person, batch, isStranger) {
  if (!isWarningDue_(person)) return;
  const place = isStranger ? ' from a phone that is not signed in' : ' on their own phone';
  tryToMail_('PIN locked', 'Five wrong PINs were typed for ' + userOf_(person) + place + ' at ' + batch.today.timestamp +
    '. If that was not them, give them a new PIN.');
}

/** Sends the script's owner a message whose failure must not undo anything. */
function tryToMail_(subject, body) {
  try {
    mailOwner_(subject, body);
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
