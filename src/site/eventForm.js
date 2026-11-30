// The event request form's fields and checks, apart from the page so they can
// be tested without rendering it.

export const EVENT_TYPES = Object.freeze([
  'Birthday party',
  'Corporate or office event',
  'College fest',
  'Wedding or reception',
  'Brand collab or pop-up',
  'Other',
]);

export const GUEST_BANDS = Object.freeze(['Under 25', '25 to 50', '50 to 100', '100 to 250', 'Over 250']);

/** Every key the webhook accepts; the page leaves the ones it does not ask for blank. */
export const EMPTY_FORM = Object.freeze({
  name: '', org: '', email: '', phone: '', social: '', eventType: '', eventDate: '', guests: '', message: '', brochure: '', hp: '',
});

const REQUIRED = Object.freeze({
  name: 'Enter your name.',
  phone: 'Enter a phone number.',
  email: 'Enter an email address, so we can reply.',
  eventType: 'Choose an event type.',
  eventDate: 'Choose a date.',
  guests: 'Choose a guest count.',
});

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PHONE_DIGITS = 8;

/** @returns {string} Today as YYYY-MM-DD in the visitor's own time zone. */
export function localTodayIso() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

/**
 * @param {Object<string, string>} form Field values.
 * @returns {Object<string, string>} One message per bad field, in page order; empty when the form is ready.
 */
export function validateEventForm(form) {
  const errors = {};
  Object.entries(REQUIRED).forEach(([key, message]) => {
    const value = form[key].trim();
    if (!value) {
      errors[key] = message;
    } else if (key === 'email' && !EMAIL_PATTERN.test(value)) {
      errors.email = 'Enter a full email address, such as name@example.com.';
    } else if (key === 'phone' && value.replace(/\D/g, '').length < MIN_PHONE_DIGITS) {
      errors.phone = 'Enter the whole phone number.';
    } else if (key === 'eventDate' && value < localTodayIso()) {
      // YYYY-MM-DD strings compare correctly as plain strings.
      errors.eventDate = 'Choose a date from today onwards.';
    }
  });
  return errors;
}
