// The loyalty club as it is set up in PetPooja (Marketing, Loyalty). When a rule
// changes there, change it here and release.

export const LOYALTY = Object.freeze({
  // Earned for every SPEND rupees of a bill, before tax and charges.
  earn: 5,
  spend: 100,
  // Rupees off for each Bubble.
  value: 1,
  minBill: 150,
  minToSpend: 25,
  profileBonus: 50,
  feedbackBonus: 5,
  expiryDays: 90,
  redemptionsPerDay: 2,
  checkedOn: '2026-12-01',
});

/**
 * @param {number} bill A bill in rupees, before tax.
 * @returns {number} The Bubbles it earns: none below the smallest bill that earns.
 */
export function bubblesFor(bill) {
  return bill < LOYALTY.minBill ? 0 : Math.floor((bill * LOYALTY.earn) / LOYALTY.spend);
}

/**
 * @param {number} bill A bill in rupees, before tax.
 * @returns {number} How many bills of that size reach the smallest balance that can be spent.
 */
export function billsToSpend(bill) {
  const bubbles = bubblesFor(bill);
  return bubbles > 0 ? Math.ceil(LOYALTY.minToSpend / bubbles) : Infinity;
}

export const JOIN_STEPS = Object.freeze([
  { id: 'number', title: 'Give your number when you pay', text: 'At the counter. There is no app and no card.' },
  { id: 'bill', title: 'Open the bill we send on WhatsApp', text: 'Your balance is on it, with a link to your Bubbles.' },
  { id: 'profile', title: 'Fill in your profile', text: `Do it once and ${LOYALTY.profileBonus} Bubbles are yours.` },
]);

export const RULES = Object.freeze([
  {
    id: 'earn',
    title: 'Earning',
    lines: [
      `${LOYALTY.earn} Bubbles for every ₹${LOYALTY.spend}, before tax and charges.`,
      `Bills of ₹${LOYALTY.minBill} or more, any day.`,
      `${LOYALTY.feedbackBonus} more each time you rate an order.`,
    ],
  },
  {
    id: 'spend',
    title: 'Spending',
    lines: [
      `Each Bubble is ₹${LOYALTY.value} off your bill.`,
      `From ${LOYALTY.minToSpend} Bubbles, on bills of ₹${LOYALTY.minBill} or more.`,
      `At the shop, with a code sent to your number, up to ${LOYALTY.redemptionsPerDay} times a day.`,
      'Not together with another offer.',
    ],
  },
  {
    id: 'keep',
    title: 'Keeping them',
    lines: [`They last ${LOYALTY.expiryDays} days from your last order.`, 'Each new order renews them all.'],
  },
]);
