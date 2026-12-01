import React from 'react';
import { PARTS } from './mascotParts';
import { CASE_UP, CUP_AT, GROUND, HANG } from './mascotRig';

const { ball, ballAt, leafAt, armL, armR } = PARTS;

// Which pearls in the cup have a twin that rises, and which can be thrown.
const RISING = [0, 2, 3];
const THROWN = [0, 1, 2];

const move = ([x, y]) => `translate(${x} ${y})`;

/** A joint: its children are drawn from the joint, and the named part turns about it. */
function Joint({ at, turn = 0, part, children }) {
  return (
    <g transform={`${move(at)}${turn ? ` rotate(${turn})` : ''}`}>
      <g data-part={part}>{children}</g>
    </g>
  );
}

/** A joint whose children keep the picture's own coordinates. */
function Pivot({ at, part, className, children }) {
  return (
    <g transform={move(at)}>
      <g data-part={part} className={className}>
        <g transform={move([-at[0], -at[1]])}>{children}</g>
      </g>
    </g>
  );
}

function Leg({ leg, side }) {
  return (
    <Joint at={leg.at} part={`leg${side}`}>
      <path className="m-limb" d={leg.line} />
      <Joint at={leg.ankle} part={`foot${side}`}><path d={leg.foot} /></Joint>
    </Joint>
  );
}

function Pearls() {
  return (
    <>
      {PARTS.pearls.map((pearl) => <path key={pearl} className="m-pearl" d={pearl} />)}
      {RISING.map((index, order) => (
        <path key={index} className="m-pearl m-rise" style={{ '--order': order }} d={PARTS.pearls[index]} />
      ))}
    </>
  );
}

/** The cup alone, for when nobody holds it. */
export function LooseCup() {
  return (
    <>
      <path className="m-fill" d={PARTS.cupShape} />
      <Pearls />
      <path fillRule="evenodd" d={PARTS.cup} />
    </>
  );
}

function Cup() {
  return (
    <>
      <circle className="m-grip" data-part="grip" r={10} />
      <path className="m-fill" d={PARTS.cupShape} />
      <g data-part="pearls"><Pearls /></g>
      <path fillRule="evenodd" d={PARTS.cup} />
      {THROWN.map((index) => (
        <path key={index} className="m-pearl m-sipped" data-part={`sip${index}`} d={PARTS.pearls[index]} />
      ))}
      <g className="m-sparks" data-part="sparks">
        {PARTS.accents.map((accent) => <path key={accent} d={accent} />)}
      </g>
    </>
  );
}

/** The right arm is drawn behind the fruit and its cup in front, on the same joint. */
function RightArm({ isFront }) {
  return (
    <Joint at={armR.at} turn={armR.turn} part="armR">
      {isFront ? (
        <g data-part="handR">
          <Joint at={[armR.length, 0]} turn={-armR.turn} part="cup">
            <g className="m-held" data-part="held"><g className="m-tilt"><Cup /></g></g>
          </Joint>
          <Joint at={[armR.length, 0]}><circle className="m-hand" data-part="hand" r={armL.hand} /></Joint>
        </g>
      ) : <path className="m-limb" data-part="lineR" d={armR.line} />}
    </Joint>
  );
}

function LeftArm() {
  return (
    <Joint at={armL.at} turn={armL.turn + HANG} part="armL">
      <path className="m-limb" data-part="lineL" d={armL.line} />
      <g data-part="handL"><circle cx={armL.length} r={armL.hand} /></g>
    </Joint>
  );
}

function Trunk() {
  return (
    <>
      <Pivot at={ballAt} part="yaw"><RightArm /></Pivot>
      <path className="m-ball" d={ball} transform={move(ballAt)} />
      <Pivot at={ballAt} part="yaw">
        <Joint at={leafAt} part="leaf">
          <g className="m-flutter">
            {PARTS.leafFill.map((leaf) => <path key={leaf} className="m-leaf" d={leaf} />)}
            {PARTS.leaves.map((leaf) => <path key={leaf} fillRule="evenodd" d={leaf} />)}
            <path className="m-stem" d="M0 -2L2.5 10" />
          </g>
        </Joint>
      </Pivot>
      <Joint at={ballAt} part="face">
        {PARTS.eyes.map((eye) => <path key={eye} d={eye} />)}
        <Pivot at={PARTS.mouth} part="smile"><path d={PARTS.smile} /></Pivot>
        <g data-part="cheeks">
          {PARTS.cheeks.map((cheek) => <path key={cheek} className="m-pearl" d={cheek} />)}
        </g>
      </Joint>
      <Pivot at={ballAt} part="yaw">
        <LeftArm />
        <RightArm isFront />
      </Pivot>
      {THROWN.map((index) => (
        <g key={index} className="m-thrown" data-part={`show${index}`}>
          <g data-part={`across${index}`}>
            <circle className="m-pearl" data-part={`up${index}`} r={7} />
          </g>
        </g>
      ))}
    </>
  );
}

/** The suitcase on its wheels, and behind it the cup on its way in. */
function Suitcase() {
  return (
    <Pivot at={ballAt} part="yaw">
      <g className="m-thrown" data-part="flown"><g data-part="flyerX"><g transform={move(CUP_AT)}><g data-part="flyer"><LooseCup /></g></g></g></g>
      <Joint at={PARTS.caseAt}>
        <g className="m-case" data-part="case" style={{ transform: `translate(${CASE_UP.x}px, 0px) rotate(${CASE_UP.turn}deg) scale(1, 1)` }}>
          <path className="m-fill" d={PARTS.caseStripes} />
          <path fillRule="evenodd" d={PARTS.case} />
        </g>
      </Joint>
    </Pivot>
  );
}

/**
 * The mascot, standing, with every joint free to move.
 *
 * @param {{hasCup: (boolean|undefined), hasCase: (boolean|undefined)}} props
 */
const MascotDrawing = React.forwardRef(function MascotDrawing({ hasCup = true, hasCase = false }, ref) {
  return (
    <svg ref={ref} className="m-art" viewBox={PARTS.box.join(' ')} data-cup={hasCup ? '' : undefined} aria-hidden="true">
      <Pivot at={GROUND} part="stage">
        <Pivot at={ballAt} part="spin">
          <Pivot at={GROUND} className="m-sway">
            <Pivot at={ballAt} part="yaw">
              <Leg leg={PARTS.legs[0]} side="L" />
              <Leg leg={PARTS.legs[1]} side="R" />
            </Pivot>
            <Pivot at={GROUND} part="trunk"><Trunk /></Pivot>
          </Pivot>
        </Pivot>
      </Pivot>
      {hasCase ? <Suitcase /> : null}
    </svg>
  );
});

export default MascotDrawing;
