/**
 * @param {string} isoDate A date such as '2026-11-30'.
 * @returns {string} The date as people write it, such as '30 November 2026'; the text itself when it is not a date.
 */
export function longDate(isoDate) {
  const date = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return isoDate;
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(date);
}
