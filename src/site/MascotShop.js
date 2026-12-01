import React from 'react';
import { MARK, MARK_VIEWBOX } from './logoPaths';
import { LooseCup } from './MascotDrawing';
import { CUP_LEAN, SERVED } from './mascotStory';

const [markX, markY, markWidth, markHeight] = MARK_VIEWBOX.split(' ').map(Number);
const MARK_SIZE = 66;
const CANOPY = Object.freeze({ x: -16, y: -58, width: 362, height: 88 });
const PLANKS = [62, 114, 165, 216, 268];
const LAMPS = [84, 246];

/**
 * The little shop the mascot walks to, drawn with the mascot's line on the same
 * ground. Its own wall stands at 0, where the mascot's picture ends.
 */
function MascotShop() {
  const scale = MARK_SIZE / markHeight;
  const markLeft = CANOPY.x + (CANOPY.width - markWidth * scale) / 2 - markX * scale;
  const markTop = CANOPY.y + (CANOPY.height - MARK_SIZE) / 2 - markY * scale;
  return (
    <svg className="m-shop" viewBox="-50 -62 420 432" aria-hidden="true">
      <rect className="m-lamp" x="12" y="26" width="306" height="240" />
      <path className="m-line" d="M40 150H290M70 150v-22h26v22M112 150v-30h22v30M196 150v-30h22v30M234 150v-22h26v22" />
      {LAMPS.map((x) => (
        <g key={x}>
          <path className="m-line" d={`M${x} 30V66`} />
          <circle className="m-globe" cx={x} cy="82" r="17" />
        </g>
      ))}
      <path className="m-post" d="M12 30V366M318 30V366" />
      <g transform={`translate(${SERVED.x} ${SERVED.y})`}>
        <g className="m-served" data-part="served">
          <g transform={`rotate(${-CUP_LEAN})`}><LooseCup /></g>
        </g>
      </g>
      <rect className="m-panel" x="12" y="268" width="306" height="98" />
      <path className="m-line" d={PLANKS.map((x) => `M${x} 284V360`).join('')} />
      <rect className="m-shelf" x="-44" y="262" width="376" height="16" rx="8" />
      <rect className="m-canopy" x={CANOPY.x} y={CANOPY.y} width={CANOPY.width} height={CANOPY.height} rx="30" />
      <g className="m-mark" transform={`translate(${markLeft} ${markTop}) scale(${scale})`}>
        <path className="m-mark-bubble" d={MARK.bubble} />
        <path d={MARK.leaves} />
      </g>
    </svg>
  );
}

export default MascotShop;
