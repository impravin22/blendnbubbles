/**
 * Check: a read-only look at whether everything is ready. It writes nothing,
 * sends nothing, and reports people by id only.
 */
const NONE = 'none';
/** One day a month, oldest used first, kept for two years: a cap of 24 days. */
const EXPECTED_LEAVE_CAP = 24;

/**
 * Reports on the sheets, the staff, the Log and the settings.
 * @return {string} One finding per line, also shown in the editor's log.
 */
function checkSetup() {
  requireOwner_();
  const batch = newBatch_();
  const report = setupReport_([].concat(attendanceFindings_(batch), logFindings_(), settingFindings_()));
  Logger.log(report);
  return report;
}

/** @return {Array<Array<string>>} Findings from some work, or its plain failure. */
function findings_(label, work) {
  try {
    return work();
  } catch (error) {
    return [[label, tellable_(error)]];
  }
}

/** @return {string} Ids of the people who match, or "none". */
function idsWhere_(people, test) {
  return people.filter(test).map(function (person) {
    return isValidEmployeeId_(person.id) ? person.id : '(unusable id)';
  }).join(', ') || NONE;
}

/** @return {Array<Array<string>>} The attendance spreadsheet. */
function attendanceFindings_(batch) {
  return findings_('Attendance sheet', function () {
    openAttendance_();
    return [['Attendance sheet', 'opened']].concat(
      findings_('Staff', function () { return staffFindings_(batch); }),
      findings_('Month tab', function () { return monthFindings_(batch); }),
      findings_('Leave cap', function () { return ruleFindings_(batch); }),
      findings_('Monthly Summary', function () { return summaryFindings_(batch); })
    );
  });
}

/** @return {Array<Array<string>>} The people on the Setup tab. */
function staffFindings_(batch) {
  const active = batch.staff().filter(function (person) { return person.isActive; });
  const ready = peopleOn_(active, batch.today.dateKey);
  return [
    ['Staff', active.length + ' active, ' + ready.length + ' of them can check in today'],
    ['Employee ID cannot be used', idsWhere_(active, function (person) { return !isValidEmployeeId_(person.id); })],
    ['No usable joining date', idsWhere_(active, function (person) { return person.joined === ''; })],
    ['Weekly off is not a day', idsWhere_(active, function (person) { return person.weeklyOff === null; })],
    ['No PIN yet', idsWhere_(active, function (person) { return !hasPin_(person); })],
    ['Users', usersText_(active)],
    ['Phones signed in', phonesText_(active)],
  ];
}

/** @return {string} Who has a user name; the names themselves stay out of the log. */
function usersText_(people) {
  const without = people.filter(function (person) { return !readProperty_(PREFIX_USER + keyOf_(person)); });
  return people.length - without.length + ' of ' + people.length;
}

/** @return {string} How many phones each person has. */
function phonesText_(people) {
  return people.map(function (person) { return person.id + ' ' + phonesOf_(person).length; }).join(', ') || NONE;
}

/** @return {Array<Array<string>>} This month's tab. */
function monthFindings_(batch) {
  const today = batch.today;
  const month = batch.monthOf(today);
  const column = month.layout.dayColumns[today.day];
  const people = peopleOn_(batch.staff(), today.dateKey);
  const rowOf = function (person) { return findStaffRow_(month.layout, person.name); };
  const matched = people.filter(function (person) { return !rowOf(person).problem; });
  const count = function (test) { return String(matched.filter(test).length); };
  return [
    ['Month tab', today.tab + ', year and month match'],
    ["Today's column", columnLetter_(column + 1) + ' (day ' + today.day + ')'],
    ['Shop holiday row', month.layout.holidayRow === -1 ? 'not found, so no day is a holiday' : 'found'],
    ['Max staff on leave a day', numberText_(month.layout.maxOnLeave)],
    ['Staff matched', matched.length + ' of ' + people.length],
    ['Not matched', idsWhere_(people, function (person) { return Boolean(rowOf(person).problem); })],
    ['Weekly off differs from the month tab', idsWhere_(matched, function (person) {
      return parseWeeklyOff_(rowOf(person).weeklyOff) !== person.weeklyOff;
    })],
    ["Today's cells already marked", count(function (person) { return month.values[rowOf(person).row][column] !== ''; })],
    ["Today's cells that hold a formula", count(function (person) {
      return month.sheet.getRange(rowOf(person).row + 1, column + 1).getFormula() !== '';
    })],
    ['Future days already filled in', futureText_(month, today)],
  ];
}

/** @return {string} A setting, or that it was not found. */
function numberText_(number) {
  return number === null ? 'not found' : String(number);
}

/** @return {string} How many later day cells hold something but leave, by tab. */
function futureText_(month, today) {
  const counts = [{ tab: today.tab, count: countFilledAfter_(month.values, month.layout, today.day) }]
    .concat(laterMonths_(today).map(function (later) {
      return { tab: later.tab, count: filledIn_(month.sheet.getParent(), later) };
    })).filter(function (item) { return item.count > 0; });
  const total = counts.reduce(function (sum, item) { return sum + item.count; }, 0);
  if (total === 0) return '0';
  const parts = counts.map(function (item) { return item.tab + ' ' + item.count; });
  return total + ' (' + parts.join(', ') + '). Clear these first.';
}

/** @return {Array<Object>} The first days of the months after this one. */
function laterMonths_(today) {
  return MONTH_NAMES.map(function (unused, index) {
    return dateParts_([today.year, twoDigits_(index + 1), '01'].join('-'));
  }).filter(function (day) { return day.month > today.month; });
}

/** @return {number} Filled staff cells on a later tab; 0 when it is not this year's. */
function filledIn_(book, day) {
  const sheet = book.getSheetByName(day.tab);
  if (!sheet) return 0;
  const values = sheet.getDataRange().getValues();
  const layout = findMonthLayout_(values, day);
  return layout.problem ? 0 : countFilledAfter_(values, layout, 0);
}

/** @return {Array<Array<string>>} The leave rules on the Setup tab. */
function ruleFindings_(batch) {
  const settings = batch.settings();
  const cap = settings.leaveCap;
  const advice = ', should be ' + EXPECTED_LEAVE_CAP + ' (one day a month, kept for two years)';
  const found = cap === null ? 'not found on the Setup tab' : String(cap);
  return [
    ['Leave notice (days)', numberText_(settings.noticeDays)],
    ['Leave cap', found + (cap === EXPECTED_LEAVE_CAP ? '' : advice)],
  ];
}

/** @return {Array<Array<string>>} Whether balances can be read. */
function summaryFindings_(batch) {
  batch.balances();
  const people = peopleOn_(batch.staff(), batch.today.dateKey);
  const known = people.filter(function (person) { return balanceOf_(batch, person) !== null; });
  return [['Monthly Summary', lastMonth_(batch.today).tab + ' closing balance for ' + known.length + ' of ' + people.length]];
}

/** @return {Array<Array<string>>} The Log spreadsheet. */
function logFindings_() {
  return findings_('Log', function () {
    const tabs = [[LOG_TAB, LOG_HEADERS], [REQUESTS_TAB, REQUEST_HEADERS]];
    const isSame = tabs.every(function (tab) {
      const cells = openRecords_(tab[0]).sheet.getRange(1, 1, 1, tab[1].length).getValues()[0];
      return cells.join('|') === tab[1].join('|');
    });
    return [['Log', 'opened, ' + (isSame ? 'both tabs match' : 'a header does not match')]];
  });
}

/** @return {Array<Array<string>>} The Script Properties and the trigger. */
function settingFindings_() {
  const partners = partnerCallers_();
  const isInstalled = ScriptApp.getProjectTriggers().some(function (trigger) {
    return trigger.getUniqueId() === readProperty_(PROP_NIGHT_TRIGGER);
  });
  return [
    ['Partners', idsWhere_(partners, function () { return true; })],
    ['No partner PIN yet', idsWhere_(partners, function (partner) { return !hasPin_(partner); })],
    ['Partner phones signed in', phonesText_(partners)],
    ['NOTIFY_EMAILS', String(validEmails_(readProperty_(PROP_EMAILS)).length || NONE)],
    ['Evening trigger', isInstalled ? 'installed' : 'not installed'],
    ['DRY_RUN', isTrial_() ? 'on, the month tabs are not written' : 'off'],
  ];
}
