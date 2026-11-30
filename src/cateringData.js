// ─── BlendNBubbles private & celebration catering data ───────
// Drives the "Celebrations" half of the /events page: birthdays, weddings,
// college fests and house parties.
//
// Kept separate from corporateData.js because the two halves sell to
// different people. A parent booking a birthday wants to know it will be fun;
// a facilities head wants to know you can invoice them.

export const CATERING_STEPS = Object.freeze([
  { id: 'tell-us', title: 'Tell us about your event', body: 'The form below takes under two minutes.' },
  { id: 'we-reply', title: 'We call you back', body: 'Within 24 hours, with a menu and a quote.' },
  { id: 'we-pour', title: 'We pour, you party', body: 'Freshly shaken at your venue or ours.' },
]);

export const CATERING_PACKAGES = Object.freeze([
  {
    id: 'mini-fest',
    name: 'The Mini Fest',
    guests: 'Up to 50 guests',
    cups: '50',
    includes: ['2 signature flavours', '2 toppings of your choice', '2-hour live counter'],
    popular: false,
  },
  {
    id: 'crowd-pleaser',
    name: 'The Crowd Pleaser',
    guests: '80 to 120 guests',
    cups: '100',
    includes: ['3 signature flavours', '3 toppings of your choice', '3-hour live counter and crew'],
    popular: true,
  },
  {
    id: 'grand-affair',
    name: 'The Grand Affair',
    guests: '150 guests or more',
    cups: '200',
    includes: ['5 signature flavours, 4 toppings', '4-hour live counter and full crew', 'Bespoke flavour for your event'],
    popular: false,
  },
]);

/** Every cup poured at an event, whichever package is booked. */
export const CUP_SIZE_ML = 250;
