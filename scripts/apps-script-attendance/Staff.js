/**
 * Staff: what a paired phone may do for its own person. Nothing here writes to
 * the attendance spreadsheet.
 */
const MAX_WAITING_REQUESTS = 10;
/** Cancelled ones count too, so nobody can push other people's requests out of sight. */
const MAX_REQUESTS_A_DAY = 10;
const NOTE_NO_CHECK_IN = 'No check-in today';

/** @return {Object} The phone's own person: today, waiting requests and balance. */
function me_(request, person, batch) {
  if (person.role === ROLE_PARTNER) return { ok: true, role: person.role, name: person.name };
  const entries = entriesToday_(batch, person);
  const arrival = findTap_(entries, TAP_IN);
  const departure = findTap_(entries, TAP_OUT);
  return {
    ok: true,
    role: person.role,
    name: person.name,
    date: batch.today.dateKey,
    dayText: batch.today.dayText,
    isIn: Boolean(arrival) && !departure,
    inAt: tapTime_(arrival),
    outAt: tapTime_(departure),
    isWeeklyOff: person.weeklyOff === batch.today.weekday,
    requests: ownRequests_(batch, person).filter(isWaiting_).map(function (entry) {
      return { request: entry.request, kind: entry.kind, from: entry.from, to: entry.to };
    }),
    balance: balanceOf_(batch, person),
    balanceMonth: lastMonth_(batch.today).tab,
    notice: [NOTICE_ONE_DAY, NOTICE_TWO_DAYS, batch.settings().noticeDays],
  };
}

/** @return {string} When a tap was made, or blank for no tap. */
function tapTime_(entry) {
  return entry ? timeTextFromTimestamp_(entry.timestamp) : '';
}

/** @return {boolean} Whether a request is still waiting. */
function isWaiting_(entry) {
  return entry.status === STATUS_WAITING;
}

/** @return {Array<Object>} A person's requests. */
function ownRequests_(batch, person) {
  return batch.requests().filter(function (entry) { return entry.id === person.id; });
}

/** Records a tap, once per kind per day. On the weekly off, "in" asks for WW. */
function tap_(request, person, batch) {
  const entries = entriesToday_(batch, person);
  const earlier = findTap_(entries, request.kind);
  const where = earlier ? earlier.where : whereFor_(distanceOf_(request));
  if (!earlier) {
    const isUnexpected = request.kind === TAP_OUT && !findTap_(entries, TAP_IN);
    logEvent_(batch, person, request.kind, {
      where: where,
      distance: roundDistance_(distanceOf_(request)),
      note: isUnexpected ? NOTE_NO_CHECK_IN : '',
    });
  }
  const isWeeklyOff = person.weeklyOff === batch.today.weekday;
  if (isWeeklyOff && request.kind === TAP_IN) askForWorkedOff_(batch, person);
  return {
    ok: true,
    kind: request.kind,
    name: person.name,
    timeText: earlier ? tapTime_(earlier) : batch.today.timeText,
    where: where,
    isRepeat: Boolean(earlier),
    isWeeklyOff: isWeeklyOff,
  };
}

/** @return {?number} The distance sent, or null when there was none. */
function distanceOf_(request) {
  return request.distance === undefined ? null : request.distance;
}

/** Asks a partner to approve WW for today, once. */
function askForWorkedOff_(batch, person) {
  const today = batch.today.dateKey;
  const isAsked = ownRequests_(batch, person).some(function (entry) {
    return entry.kind === KIND_WORKED_OFF && entry.from === today;
  });
  if (!isAsked) addRequest_(batch, person, KIND_WORKED_OFF, today, today);
}

/** Asks for a half day or for leave. */
function request_(request, person, batch) {
  const from = dateParts_(request.from);
  const to = dateParts_(request.kind === KIND_HALF ? request.from : request.to);
  if (!from || !to) return refuse_('bad_request');
  const days = dateRange_(from, to, MAX_LEAVE_DAYS + 1);
  const problem = periodProblem_(from, to, batch.today, days.length, daysBetween_(batch.today, to));
  if (problem !== '') return refuse_(problem);
  if (workingDays_(days, person.weeklyOff).length === 0) return refuse_('not_working_day');
  const own = ownRequests_(batch, person);
  const asked = { from: from.dateKey, to: to.dateKey };
  if (overlapsAny_(asked, own)) return refuse_('overlaps');
  if (own.filter(isWaiting_).length >= MAX_WAITING_REQUESTS) return refuse_('too_many_requests');
  const isFromToday = function (entry) { return entry.madeAt.indexOf(batch.today.dateKey) === 0; };
  if (own.filter(isFromToday).length >= MAX_REQUESTS_A_DAY) return refuse_('too_many_today');
  const name = addRequest_(batch, person, request.kind, asked.from, asked.to);
  return { ok: true, request: name, kind: request.kind, from: asked.from, to: asked.to };
}

/** Cancels one of the person's own requests while it waits. */
function cancel_(request, person, batch) {
  const entry = ownRequests_(batch, person).find(function (other) { return other.request === request.request; });
  if (!entry) return refuse_('unknown_request');
  return endRequest_(batch, entry, STATUS_CANCELLED, person.id);
}

/** @return {Object} A request ended without any mark, or why it cannot be. */
function endRequest_(batch, entry, status, by) {
  const isRepeat = entry.status === status;
  if (!isRepeat && !isWaiting_(entry)) return refuse_('already_decided', { state: entry.status });
  if (!isRepeat) settleRequest_(batch, entry, status, by, '');
  return { ok: true, request: entry.request, state: status, isRepeat: isRepeat };
}
