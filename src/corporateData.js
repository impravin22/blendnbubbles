// ─── BlendNBubbles corporate & campus event data ─────────────
// Drives the corporate half of the /events page, which pitches a live bubble
// tea counter to HR, admin and facilities teams at offices, campuses and tech
// parks. A facilities head asking about vendor onboarding needs different
// reassurance from someone booking a birthday, so the wording differs.

import { FSSAI_LICENCE } from './config';

export const BOOKING_OPTIONS = Object.freeze([
  {
    id: 'guests-pay',
    tag: 'Zero budget',
    name: 'Guests pay',
    cost: '₹0 to host',
    body: 'We set up the counter and bill each guest directly. No budget approval, no purchase order, no invoice.',
  },
  {
    id: 'sponsored',
    tag: 'Fully hosted',
    name: 'You sponsor',
    cost: 'Per cup or package',
    body: 'You pick the headcount and flavours, we serve your people free at the counter. One clean invoice at the end.',
  },
]);

export const PACKAGES = Object.freeze([
  { id: 'small', cups: '50', fits: 'Small team or floor', detail: '2 flavours, 2-hour counter' },
  { id: 'medium', cups: '100', fits: 'Department or town hall', detail: '3 flavours, 3-hour counter' },
  { id: 'large', cups: '200+', fits: 'Campus-wide festival', detail: '5 flavours, 4-hour counter' },
]);

export const TRUST_MARKERS = Object.freeze([
  { id: 'fssai', label: 'FSSAI licence', detail: FSSAI_LICENCE },
  { id: 'veg', label: '100% vegetarian', detail: 'no alcohol' },
]);
