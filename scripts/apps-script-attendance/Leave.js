/**
 * Leave: deciding requests, and what a partner is told before deciding.
 */
const OFF_MARKS = ['L', 'UL'];

/** Approves a request: every day is looked at first, then every day is written. */
function approveRequest_(request, partner, batch) {
  const entry = batch.requests().find(function (other) { return other.request === request.request; });
  const span = entry ? spanOf_(entry) : null;
  if (!span) return refuse_('unknown_request');
  const usual = REQUEST_CODES.get(entry.kind);
  if (request.code !== undefined && request.code !== usual && request.code !== OTHER_CODES.get(entry.kind)) {
    return refuse_('bad_request');
  }
  if (entry.status !== STATUS_WAITING && entry.status !== STATUS_APPROVED) {
    return refuse_('already_decided', { state: entry.status });
  }
  const code = request.code || usual;
  // What was written, whatever is asked for now: a repeat changes nothing.
  if (entry.status === STATUS_APPROVED) return approvedAnswer_(batch, entry, entry.written.split(' ')[0], [], true);
  const person = personFor_(batch.staff(), entry.id, span.from);
  const days = daysToMark_(batch, person, entry.kind, span);
  const refusal = spanRefusal_(batch, entry.kind, days) || conflictRefusal_(batch, person, days, code);
  if (refusal) return refusal;
  return writeRequest_(batch, entry, person, days, code, partner);
}

/** @return {Array<Object>} The days a request marks; days off stay as they are. */
function daysToMark_(batch, person, kind, span) {
  if (kind === KIND_WORKED_OFF) return span.days;
  return span.days.filter(function (day) { return !isDayOff_(batch, person, day); });
}

/** @return {?Object} Why none of the days may be marked now, or null. */
function spanRefusal_(batch, kind, days) {
  if (days.length === 0) return refuse_('not_working_day');
  const today = batch.today;
  const isFuture = function (day) { return day.dateKey > today.dateKey; };
  if (kind === KIND_WORKED_OFF && days.some(isFuture)) return refuse_('date_future');
  const isClosed = days.some(function (day) { return !isFuture(day) && !isMonthOpen_(day, today); });
  return isClosed ? refuse_('month_closed') : null;
}

/** @return {?Object} The days that hold something a request may not replace, or null. */
function conflictRefusal_(batch, person, days, code) {
  const conflicts = days.map(function (day) {
    return judgeDay_(batch, person, day, code, POLICY_REQUEST);
  }).filter(isBlocked_);
  return conflicts.length === 0 ? null : conflictAnswer_(conflicts);
}

/** @return {boolean} Whether a verdict stops a request. */
function isBlocked_(met) {
  return met.verdict !== 'write' && met.verdict !== 'same';
}

/** @return {Object} A refusal listing the days in the way. */
function conflictAnswer_(conflicts) {
  return refuse_('conflict', { dates: conflicts.map(function (met) {
    return { date: met.day.dateKey, mark: met.old };
  }) });
}

/**
 * Writes a request's days. A day that cannot be written stops it there; the
 * days before it are logged, and approving again finishes the rest.
 */
function writeRequest_(batch, entry, person, days, code, partner) {
  for (let index = 0; index < days.length; index += 1) {
    const met = writeDay_(batch, person, days[index], code, POLICY_REQUEST);
    if (isBlocked_(met)) return conflictAnswer_([met]);
    if (met.verdict === 'write') logMark_(batch, person, ACTION_APPROVED, met, code, partner.id);
  }
  const dates = days.map(function (day) { return day.dateKey; });
  if (!batch.isTrial) settleRequest_(batch, entry, STATUS_APPROVED, partner.id, code + ' ' + dates.join(', '));
  return approvedAnswer_(batch, entry, code, dates, false);
}

/** @return {Object} The answer to an approval. */
function approvedAnswer_(batch, entry, code, dates, isRepeat) {
  return {
    ok: true,
    request: entry.request,
    state: STATUS_APPROVED,
    code: code,
    dates: dates,
    isRepeat: isRepeat,
    isTrial: batch.isTrial,
  };
}

/** Declines a request; nothing is written to the month tabs. */
function decline_(request, partner, batch) {
  const entry = batch.requests().find(function (other) { return other.request === request.request; });
  if (!entry) return refuse_('unknown_request');
  return endRequest_(batch, entry, STATUS_DECLINED, partner.id);
}

/** @return {Object} A waiting request with the warnings a partner should see. */
function requestView_(batch, entry) {
  const person = batch.staff().find(function (other) { return other.id === entry.id; });
  const facts = factsOf_(batch, entry, person || { name: entry.name, weeklyOff: '' });
  return {
    request: entry.request,
    id: entry.id,
    name: entry.name,
    kind: entry.kind,
    from: entry.from,
    to: entry.to,
    madeAt: entry.madeAt,
    days: facts.days,
    warnings: warnings_(facts).concat(facts.isUnclear ? [{ kind: 'sheet_unclear' }] : []),
  };
}

/** @return {Object} What the warnings are worked out from. */
function factsOf_(batch, entry, person) {
  const span = spanOf_(entry);
  const seen = entry.kind === KIND_WORKED_OFF ? span.days : workingDays_(span.days, person.weeklyOff);
  const looks = seen.map(function (day) { return lookAtDay_(batch, person, day); });
  const working = looks.filter(function (look) { return !look.isHoliday; });
  const known = working.filter(function (look) { return !look.isUnclear; });
  const madeOn = dateParts_(entry.madeAt.slice(0, DATE_PATTERN.length));
  return {
    kind: entry.kind,
    days: working.length,
    noticeDays: madeOn ? daysBetween_(madeOn, span.from) : 0,
    noticeRule: noticeRule_(working.length, batch.settings().noticeDays),
    balance: entry.kind === KIND_LEAVE ? balanceOf_(batch, person) : null,
    othersOff: known,
    maxOnLeave: known.length > 0 ? known[0].max : null,
    isUnclear: known.length < working.length,
  };
}

/** @return {Object} Who else is off on a day, as the month tab stands. */
function lookAtDay_(batch, person, day) {
  try {
    const month = batch.monthOf(day);
    const others = peopleOn_(batch.staff(), day.dateKey).filter(function (other) {
      return other.name !== person.name;
    });
    return {
      date: day.dateKey,
      max: month.layout.maxOnLeave,
      isHoliday: isHoliday_(month.values, month.layout, day.day),
      isUnclear: false,
      count: others.filter(function (other) {
        const staff = findStaffRow_(month.layout, other.name);
        return !staff.problem && OFF_MARKS.indexOf(knownMark_(month.values[staff.row][month.layout.dayColumns[day.day]])) !== -1;
      }).length,
    };
  } catch (error) {
    if (!error.problem) noteFailure_(error);
    return { date: day.dateKey, isHoliday: false, isUnclear: true };
  }
}
