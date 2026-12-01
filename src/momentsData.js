// Things the shop has run for customers. Dates and details come from the
// shop's own Instagram posts, which `link` points at; an entry without a post
// says only what the owners told us.

const POST = 'https://www.instagram.com/blendnbubbles/reel/';

export const MOMENTS = Object.freeze([
  {
    id: 'matcha',
    title: 'Craft your own matcha',
    when: '27 June 2026',
    text: 'Twenty seats. Guests picked a flavour and whisked their own cup.',
    link: `${POST}DZ_zzhsR8Lk/`,
  },
  {
    id: 'faces',
    title: 'Who’s behind the bubbles?',
    when: 'September 2026',
    text: 'Customers drew their own face on our board.',
    link: `${POST}Dd4P7G9AnMa/`,
  },
  {
    id: 'flip',
    title: 'Bottle flip',
    text: 'A challenge we ran for customers.',
  },
  {
    id: 'doodles',
    title: 'The doodle board',
    when: 'October 2026',
    text: 'Anyone who comes in can add a doodle.',
    link: `${POST}DePC-7bpUn-/`,
  },
  {
    id: 'amiphoria',
    title: 'Amiphoria 2026',
    when: 'March 2026',
    text: 'Our stall at the Amity University Kolkata fest.',
    link: `${POST}DWJiWYIkSAE/`,
  },
]);
