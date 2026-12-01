/**
 * Partner: what a signed-in partner may do about marks and people. Each
 * function is reached only through accessRules_, which has checked the role,
 * the phone and the session.
 */
const ACTION_MARK = 'mark';
const ACTION_APPROVED = 'approved';
const ACTION_PAIRING = 'pairing code';
const ACTION_REVOKED = 'phones removed';
const ACTION_PIN_RESET = 'PIN reset';
const SKIP_PROBLEM = 'sheet_problem';
/** What a verdict that stops a write is called on the phone. */
const VERDICT_CODES = new Map([
  ['formula', 'has_formula'],
  ['odd', 'odd_cell'],
  ['marked', 'already_marked'],
  ['same', 'already_marked'],
]);

/** @return {string} Why a day may not be marked now, or blank. */
function dayProblem_(day, today) {
  if (!day) return 'bad_request';
  if (day.dateKey > today.dateKey) return 'date_future';
  return isMonthOpen_(day, today) ? '' : 'month_closed';
}

/** Sets a code for a person and a day, over any code but never over a formula. */
function mark_(request, partner, batch) {
  const day = dateParts_(request.date);
  const problem = dayProblem_(day, batch.today);
  if (problem !== '') return refuse_(problem);
  const person = personFor_(batch.staff(), request.employee, day);
  const met = writeDay_(batch, person, day, request.code, POLICY_PARTNER);
  if (met.verdict !== 'write' && met.verdict !== 'same') return refuse_(VERDICT_CODES.get(met.verdict));
  const isRepeat = met.verdict === 'same';
  if (!isRepeat) logMark_(batch, person, ACTION_MARK, met, request.code, partner.id);
  return {
    ok: true,
    name: person.name,
    date: day.dateKey,
    code: request.code,
    old: met.old,
    isRepeat: isRepeat,
    isTrial: batch.isTrial,
  };
}

/** Approves a request, one person's day, or everyone who tapped in at the shop. */
function approve_(request, partner, batch) {
  if (request.scope === 'request') return approveRequest_(request, partner, batch);
  const day = dateParts_(request.date);
  const problem = dayProblem_(day, batch.today);
  if (problem !== '') return refuse_(problem);
  return request.scope === 'person'
    ? approvePerson_(batch, request.employee, day, partner)
    : approveAtShop_(batch, day, partner);
}

/** Writes P for one person, only into a blank cell of a working day. */
function approvePerson_(batch, employee, day, partner) {
  const person = personFor_(batch.staff(), employee, day);
  if (isDayOff_(batch, person, day)) return refuse_('not_working_day');
  const met = writeDay_(batch, person, day, CODE_PRESENT, POLICY_BLANK);
  if (met.verdict !== 'write') {
    return refuse_(VERDICT_CODES.get(met.verdict), met.old === '' ? {} : { mark: met.old });
  }
  logMark_(batch, person, ACTION_APPROVED, met, CODE_PRESENT, partner.id);
  return { ok: true, name: person.name, date: day.dateKey, isTrial: batch.isTrial };
}

/** Writes P for everyone who tapped in at the shop that day. */
function approveAtShop_(batch, day, partner) {
  const taps = batch.log().filter(function (entry) {
    return entry.date === day.dateKey && entry.action === TAP_IN && entry.where === WHERE_SHOP;
  });
  const results = taps.map(function (tap) {
    try {
      return Object.assign({ name: tap.name }, approvePerson_(batch, tap.id, day, partner));
    } catch (error) {
      // One person's problem must not stop the others; day_ shows what it is.
      if (!error.problem) noteFailure_(error);
      return { ok: false, name: tap.name, code: SKIP_PROBLEM };
    }
  });
  return {
    ok: true,
    date: day.dateKey,
    approved: results.filter(function (result) { return result.ok; }).map(function (result) { return result.name; }),
    skipped: results.filter(function (result) { return !result.ok; }).map(function (result) {
      return { name: result.name, reason: result.code };
    }),
    isTrial: batch.isTrial,
  };
}

/** @return {Object} Names, taps, marks and waiting requests for a day. */
function day_(request, partner, batch) {
  const day = dateParts_(request.date);
  if (!day) return refuse_('bad_request');
  const view = monthView_(batch, day);
  const taps = batch.log().filter(function (entry) { return entry.date === day.dateKey; });
  return {
    ok: true,
    date: day.dateKey,
    dayText: day.dayText,
    isOpen: dayProblem_(day, batch.today) === '',
    isHoliday: view.isHoliday,
    problem: view.problem,
    people: peopleOn_(batch.staff(), day.dateKey).map(function (person) {
      return personView_(person, day, view, taps);
    }),
    requests: batch.requests().filter(isWaiting_).filter(spanOf_).map(function (entry) {
      return requestView_(batch, entry);
    }),
  };
}

/** @return {{problem: string, isHoliday: boolean, valueOf: function}} A day's column. */
function monthView_(batch, day) {
  try {
    const month = batch.monthOf(day);
    return {
      problem: '',
      isHoliday: isHoliday_(month.values, month.layout, day.day),
      valueOf: function (person) {
        const staff = findStaffRow_(month.layout, person.name);
        return staff.problem ? '' : month.values[staff.row][month.layout.dayColumns[day.day]];
      },
    };
  } catch (error) {
    return { problem: tellable_(error), isHoliday: false, valueOf: function () { return ''; } };
  }
}

/** @return {Object} One person on a partner's day. */
function personView_(person, day, view, taps) {
  const own = taps.filter(function (entry) { return entry.id === person.id; });
  const arrival = findTap_(own, TAP_IN);
  const departure = findTap_(own, TAP_OUT);
  const value = view.valueOf(person);
  const mark = knownMark_(value);
  return {
    id: person.id,
    name: person.name,
    isWeeklyOff: person.weeklyOff === day.weekday,
    mark: mark,
    isOdd: mark === '' && value !== '',
    inAt: tapTime_(arrival),
    inWhere: arrival ? arrival.where : '',
    inDistance: arrival ? arrival.distance : '',
    outAt: tapTime_(departure),
    outWhere: departure ? departure.where : '',
  };
}

/** @return {?Object} The active member of staff a partner named. */
function staffNamed_(request, batch) {
  return activePerson_(batch.staff(), request.employee);
}

/** Gives a one-time code that pairs one phone of a member of staff. */
function issuePairing_(request, partner, batch) {
  const person = staffNamed_(request, batch);
  if (!person) return refuse_('unknown_person');
  if (!hasPin_(person)) return refuse_('no_pin');
  const issued = issueCode_(person);
  tryToLog_(batch, person, ACTION_PAIRING, { by: partner.id });
  return { ok: true, name: person.name, code: issued.code, untilText: issued.untilText };
}

/** Cuts off every phone of a member of staff, whether or not they have left. */
function revokePhones_(request, partner, batch) {
  const removed = removePhones_({ role: ROLE_STAFF, id: request.employee });
  tryToLog_(batch, { id: request.employee, name: '' }, ACTION_REVOKED, { by: partner.id, note: 'Phones removed: ' + removed });
  return { ok: true, removed: removed };
}

/** Gives a member of staff a new PIN, shown to the partner once. */
function resetPin_(request, partner, batch) {
  const person = staffNamed_(request, batch);
  if (!person) return refuse_('unknown_person');
  const pin = newPin_(ROLE_STAFF);
  storePin_(person, pin);
  tryToLog_(batch, person, ACTION_PIN_RESET, { by: partner.id });
  return { ok: true, name: person.name, pin: pin };
}
