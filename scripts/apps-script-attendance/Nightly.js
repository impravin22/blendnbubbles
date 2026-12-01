/**
 * Nightly: the check at about 22:30. It fills blank cells with the default of
 * the day and sends the partners one email about anything worth a look.
 */
const ACTION_DEFAULT = 'default';
const KIND_WORDS = new Map([
  ['leave', 'leave'],
  ['half', 'half day'],
  ['worked_off', 'worked on the weekly off'],
]);

/**
 * Runs the evening check. Installed by installTrigger; the script's owner may
 * also run it from the editor.
 * @param {Object=} event The time event.
 */
function nightly(event) {
  if (!isOwnTrigger_(event)) requireOwner_();
  const outcome = withLock_(runNight_);
  if (outcome && outcome.code === 'busy') {
    throw new Error('The evening check could not start: something else was running.');
  }
  if (!outcome) return;
  const recipients = validEmails_(readProperty_(PROP_EMAILS));
  if (recipients.length === 0) {
    throw new Error('The evening check has something to report, but NOTIFY_EMAILS holds no address.');
  }
  sendMail_(recipients, outcome.subject, outcome.body);
}

/** @return {boolean} Whether an event came from the trigger this script installed. */
function isOwnTrigger_(event) {
  const given = event && event.triggerUid;
  return constantTimeEquals_(given === undefined ? '' : String(given), readProperty_(PROP_NIGHT_TRIGGER));
}

/** @return {?{subject: string, body: string}} The email, or null for none. */
function runNight_() {
  const batch = newBatch_();
  let taps;
  let waiting;
  try {
    taps = batch.log().filter(function (entry) { return entry.date === batch.today.dateKey; });
    waiting = batch.requests().filter(function (entry) { return isOpenRequest_(batch, entry); });
  } catch (error) {
    // Without the log nobody could tell a default from a mark, so nothing is filled.
    return buildNightEmail_(batch.today, { byDefault: [], awayTaps: [], noOut: [], waiting: [], problems: [tellable_(error)] }, batch.isTrial);
  }
  const filled = fillDay_(batch, taps);
  if (filled.people.length > 0) forgetLeavers_(batch, filled.people);
  return buildNightEmail_(batch.today, {
    byDefault: filled.byDefault,
    awayTaps: filled.awayTaps,
    noOut: missingOuts_(taps, timeTextFromTimestamp_),
    waiting: waiting.map(requestText_),
    problems: filled.problems,
  }, batch.isTrial);
}

/** @return {boolean} Whether a request waits and can still be approved. */
function isOpenRequest_(batch, entry) {
  const span = isWaiting_(entry) ? spanOf_(entry) : null;
  return span !== null && (span.to.dateKey > batch.today.dateKey || isMonthOpen_(span.to, batch.today));
}

/** @return {string} One waiting request as a line of the email. */
function requestText_(entry) {
  const dates = entry.from === entry.to ? entry.from : entry.from + ' to ' + entry.to;
  return entry.name + ', ' + KIND_WORDS.get(entry.kind) + ', ' + dates;
}

/** @return {{people: Array<Object>, byDefault: Array<string>, awayTaps: Array<string>, problems: Array<string>}} What filling today did. */
function fillDay_(batch, taps) {
  let people;
  try {
    people = batch.staff();
  } catch (error) {
    return { people: [], byDefault: [], awayTaps: [], problems: [tellable_(error)] };
  }
  const results = peopleOn_(people, batch.today.dateKey).map(function (person) {
    return fillPerson_(batch, person, taps);
  });
  const problems = staffProblems_(people).concat(results.map(function (result) { return result.problem; }));
  return {
    people: people,
    byDefault: results.filter(function (result) { return result.isByDefault; }).map(function (result) { return result.name; }),
    awayTaps: results.map(function (result) { return result.away; }).filter(function (text) { return text !== ''; }),
    problems: problems.filter(function (text, index) { return text !== '' && problems.indexOf(text) === index; }),
  };
}

/**
 * Signs out anyone who has left, so a phone or PIN never outlives its person.
 * Not run when the staff table could not be read or is empty.
 */
function forgetLeavers_(batch, people) {
  const staffIds = people.filter(function (person) { return person.isActive; }).map(function (person) { return person.id; });
  const partnerIds = partners_().map(function (partner) { return partner.id; });
  knownCallers_().filter(function (caller) {
    return (caller.role === ROLE_PARTNER ? partnerIds : staffIds).indexOf(caller.id) === -1;
  }).forEach(function (caller) {
    forgetCaller_(caller);
    tryToLog_(batch, { id: caller.id, name: '' }, ACTION_REVOKED, { note: 'Not on the list any more' });
  });
}

/** @return {{name: string, isByDefault: boolean, away: string, problem: string}} One person today. */
function fillPerson_(batch, person, taps) {
  try {
    const code = defaultFor_(batch, person);
    const met = writeDay_(batch, person, batch.today, code, POLICY_BLANK);
    if (met.verdict === 'formula' || met.verdict === 'odd') {
      throw problem_('cell_odd', { name: person.name, date: batch.today.dateKey });
    }
    const own = taps.filter(function (entry) { return entry.id === person.id; });
    if (met.verdict === 'write') logDefault_(batch, person, met, code, own);
    const isPresent = met.verdict === 'write' && code === CODE_PRESENT;
    const arrival = findTap_(own, TAP_IN);
    return {
      name: person.name,
      isByDefault: isPresent && !arrival,
      away: isPresent && arrival ? awayText_(arrival) : '',
      problem: '',
    };
  } catch (error) {
    return { name: person.name, isByDefault: false, away: '', problem: tellable_(error) };
  }
}

/** @return {string} A check-in that was not at the shop, as a line of the email; blank for one that was. */
function awayText_(tap) {
  if (tap.where === WHERE_SHOP) return '';
  const place = tap.where === WHERE_AWAY ? tap.distance + ' m away' : 'no location';
  return tap.name + ', in at ' + timeTextFromTimestamp_(tap.timestamp) + ', ' + place;
}

/** @return {string} What a person is marked today when nobody says otherwise. */
function defaultFor_(batch, person) {
  if (person.weeklyOff === null) throw problem_('weekly_off_unclear', { name: person.name });
  const month = batch.monthOf(batch.today);
  return defaultCode_(isHoliday_(month.values, month.layout, batch.today.day), person.weeklyOff === batch.today.weekday);
}

/** Logs a default once a day; a trial writes nothing, so it would come round again. */
function logDefault_(batch, person, met, code, own) {
  const isLogged = own.some(function (entry) { return entry.action === ACTION_DEFAULT; });
  if (!batch.isTrial || !isLogged) logMark_(batch, person, ACTION_DEFAULT, met, code, '');
}

/** @return {Array<string>} What is wrong with active people on the Setup tab. */
function staffProblems_(people) {
  return people.filter(function (person) { return person.isActive; }).map(function (person) {
    if (!isValidEmployeeId_(person.id)) return problemMessage_('id_invalid', person);
    return person.joined === '' ? problemMessage_('joined_unclear', person) : '';
  }).filter(function (text) { return text !== ''; });
}
