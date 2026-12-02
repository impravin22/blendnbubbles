// Client for staff check-in (scripts/apps-script-attendance), an Apps Script web
// app that keeps the shop's attendance sheet. Set REACT_APP_ATTENDANCE_URL to the
// deployed /exec address. Left unset, every call answers "disabled" and the page
// says check-in is not set up, so the page can ship before the script does.

// Apps Script can take several seconds to wake up.
const REQUEST_TIMEOUT_MS = 25000;

/**
 * Asks the script to do one thing. Never throws: a failure is a plain refusal,
 * in the same shape as the script's own.
 *
 * @param {string} action What to do, such as "tap".
 * @param {Object} fields What the action needs.
 * @param {{fetchImpl: (Function|undefined), timeoutMs: (number|undefined)}} options Replaced in tests.
 * @returns {Promise<{ok: boolean, code: (string|undefined)}>} The script's answer.
 */
export async function callAttendance(action, fields = {}, options = {}) {
  const { fetchImpl = fetch, timeoutMs = REQUEST_TIMEOUT_MS } = options;
  const url = process.env.REACT_APP_ATTENDANCE_URL || '';
  if (!url) return { ok: false, code: 'disabled' };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    // Plain text keeps the browser from asking first, which Apps Script cannot answer.
    const response = await fetchImpl(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action, ...fields }),
      credentials: 'omit',
      signal: controller.signal,
    });
    const answer = response.ok ? await response.json() : null;
    return typeof answer?.ok === 'boolean' ? answer : { ok: false, code: 'offline' };
  } catch {
    return { ok: false, code: 'offline' };
  } finally {
    clearTimeout(timer);
  }
}
