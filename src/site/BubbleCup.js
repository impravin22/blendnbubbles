import React from 'react';
import { LOYALTY } from '../loyaltyData';

const PER_ROW = 5;
export const CUP_HOLDS = 30;
const PITCH = 22;
const ROW_HEIGHT = 20;

// Rows of five from the bottom of the cup, each shifted by half a pearl, so the
// line for the smallest balance that can be spent sits on top of a full row.
const PEARLS = Array.from({ length: CUP_HOLDS }, (_, index) => {
  const row = Math.floor(index / PER_ROW);
  const shift = row % 2 === 0 ? -PITCH / 4 : PITCH / 4;
  return { x: 120 + (index % PER_ROW - (PER_ROW - 1) / 2) * PITCH + shift, y: 264 - row * ROW_HEIGHT };
});

const LINE_Y = 264 - (LOYALTY.minToSpend / PER_ROW) * ROW_HEIGHT + ROW_HEIGHT / 2;

/**
 * A cup holding one pearl for each Bubble. The words beside it carry the number.
 *
 * @param {{count: number}} props
 */
function BubbleCup({ count }) {
  return (
    <svg className="bubble-cup" viewBox="0 0 240 300" aria-hidden="true">
      <path className="straw" d="M138 58 152 4h14l-13 54" />
      <path className="tea" d="M36 74h168l-21 206a10 10 0 0 1-10 9H67a10 10 0 0 1-10-9Z" />
      <path className="spend-line" d={`M52 ${LINE_Y}h136`} />
      {PEARLS.slice(0, count).map(({ x, y }, index) => (
        <circle key={`${x}-${y}`} className="boba" cx={x} cy={y} r="9.5" style={{ '--order': index % PER_ROW }} />
      ))}
      <path className="lid" d="M26 60h188a6 6 0 0 1 6 6v4a6 6 0 0 1-6 6H26a6 6 0 0 1-6-6v-4a6 6 0 0 1 6-6Z" />
    </svg>
  );
}

export default BubbleCup;
