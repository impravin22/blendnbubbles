/**
 * Setup: what is run in the script editor, signed in as the shop account. Each
 * function refuses everyone else. PINs and pairing codes are only ever emailed
 * to the shop account: the editor's log is kept, so it is no place for one.
 *
 * The Run button cannot pass an argument, so functions about one partner take
 * the id from the FOR_PARTNER property when they are given none.
 */
const LOG_BOOK_NAME = 'Attendance check-in log';
const SHOP_ZONE = 'Asia/Kolkata';
const LOG_ROWS = 5000;
const TEXT_FORMAT = '@';
/** Text columns, so that Sheets does not turn dates into numbers. */
const LOG_TEXT_BLOCKS = [{ first: 1, count: 6 }, { first: 8, count: 4 }];
const REQUEST_TEXT_BLOCKS = [{ first: 1, count: 12 }];
const NIGHT_HANDLER = 'nightly';
const NIGHT_HOUR = 22;
const NIGHT_MINUTE = 30;

/** Makes the Log spreadsheet in the shop account. */
function createLog() {
  requireOwner_();
  if (String(readProperty_(PROP_LOG_ID) || '').trim() !== '') {
    throw new Error('LOG_SHEET_ID is already set. Remove it first to make a new log.');
  }
  const book = SpreadsheetApp.create(LOG_BOOK_NAME);
  book.setSpreadsheetTimeZone(SHOP_ZONE);
  prepareTab_(book.getSheets()[0].setName(LOG_TAB), LOG_HEADERS, LOG_TEXT_BLOCKS);
  prepareTab_(book.insertSheet(REQUESTS_TAB), REQUEST_HEADERS, REQUEST_TEXT_BLOCKS);
  writeProperty_(PROP_LOG_ID, book.getId());
  Logger.log('Log made: ' + book.getUrl());
}

/** Lays out one tab. */
function prepareTab_(sheet, headers, textBlocks) {
  const missing = LOG_ROWS - sheet.getMaxRows();
  if (missing > 0) sheet.insertRowsAfter(sheet.getMaxRows(), missing);
  sheet.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
  textBlocks.forEach(function (block) {
    sheet.getRange(FIRST_RECORD_ROW, block.first, LOG_ROWS - FIRST_RECORD_ROW + 1, block.count).setNumberFormat(TEXT_FORMAT);
  });
  sheet.setFrozenRows(1);
}

/** Emails the shop account a PIN for every active member of staff without one. */
function issuePins() {
  requireOwner_();
  givePins_(readStaff_().filter(function (person) {
    return person.isActive && isValidEmployeeId_(person.id) && !hasPin_(person);
  }));
}

/** Emails the shop account a PIN for every partner without one. */
function issuePartnerPins() {
  requireOwner_();
  givePins_(partnerCallers_().filter(function (partner) { return !hasPin_(partner); }));
}

/**
 * Gives one partner a new PIN and unlocks them.
 * @param {string=} partnerId The id; FOR_PARTNER when left out.
 */
function resetPartnerPin(partnerId) {
  requireOwner_();
  givePins_([listedPartner_(partnerId)]);
}

/** @return {Array<Object>} The listed partners as callers. */
function partnerCallers_() {
  return partners_().map(function (partner) { return Object.assign({ role: ROLE_PARTNER }, partner); });
}

/** Emails new PINs first, then stores their hashes: a failed email stores nothing. */
function givePins_(people) {
  if (people.length === 0) {
    Logger.log('Everyone already has a PIN.');
    return;
  }
  const pins = people.map(function (person) { return newPin_(person.role); });
  const lines = people.map(function (person, index) { return nameLine_(person) + pins[index]; });
  mailShop_('Check-in PINs', lines.concat('', 'Tell each person theirs, then delete this email and empty the bin.').join('\n'));
  people.forEach(function (person, index) { storePin_(person, pins[index]); });
  Logger.log('PINs sent to the shop account: ' + people.length);
}

/** @return {string} The start of a line about a person. */
function nameLine_(person) {
  return person.name + ' (' + person.id + '): ';
}

/**
 * Emails the shop account a one-time code that pairs one of a partner's phones.
 * @param {string=} partnerId The id; FOR_PARTNER when left out.
 */
function issuePartnerPairing(partnerId) {
  requireOwner_();
  const partner = listedPartner_(partnerId);
  if (!hasPin_(partner)) throw new Error('This partner has no PIN yet. Run issuePartnerPins first.');
  const issued = issueCode_(partner);
  mailShop_('Pairing code', nameLine_(partner) + issued.code + '\n\nIt pairs one phone, once, until ' + issued.untilText + '.');
  Logger.log('Pairing code sent to the shop account.');
}

/**
 * Cuts off every phone of one partner at once, listed or not.
 * @param {string=} partnerId The id; FOR_PARTNER when left out.
 */
function revokePartnerPhones(partnerId) {
  requireOwner_();
  const id = targetId_(partnerId);
  // Inside the lock, so a pairing already under way cannot put a phone back.
  const removed = withLock_(function () { return removePhones_({ role: ROLE_PARTNER, id: id }); });
  if (typeof removed !== 'number') throw new Error('Something else was running. Run this again.');
  tryToLog_(newBatch_(), { id: id, name: '' }, ACTION_REVOKED, { note: 'Phones removed: ' + removed });
  Logger.log('Phones removed: ' + removed);
}

/** @return {string} The id given, or the one in FOR_PARTNER, which is then cleared. */
function targetId_(partnerId) {
  const isGiven = partnerId !== undefined;
  const id = isGiven ? partnerId : String(readProperty_(PROP_FOR_PARTNER) || '').trim();
  if (!isValidEmployeeId_(id)) throw new Error('Put a partner id in the FOR_PARTNER property, then run this again.');
  if (!isGiven) deleteProperty_(PROP_FOR_PARTNER);
  return id;
}

/** @return {Object} The listed partner the function is about. */
function listedPartner_(partnerId) {
  const id = targetId_(partnerId);
  const partner = partnerCallers_().find(function (other) { return other.id === id; });
  if (!partner) throw new Error('That id is not in the PARTNERS property.');
  return partner;
}

/** Installs the evening check, replacing an old one. */
function installTrigger() {
  requireOwner_();
  ScriptApp.getProjectTriggers().filter(function (trigger) {
    return trigger.getHandlerFunction() === NIGHT_HANDLER;
  }).forEach(function (trigger) { ScriptApp.deleteTrigger(trigger); });
  const night = ScriptApp.newTrigger(NIGHT_HANDLER).timeBased().atHour(NIGHT_HOUR).nearMinute(NIGHT_MINUTE)
    .everyDays(1).inTimezone(SHOP_ZONE).create();
  writeProperty_(PROP_NIGHT_TRIGGER, night.getUniqueId());
  Logger.log('The evening check is installed.');
}
