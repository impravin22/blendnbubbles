import React from 'react';
import { PARTS } from './mascotParts';

const { ball, ballAt, leafAt, armL, armR } = PARTS;

// Everything stands on this point, so squashing and swaying start at the feet.
export const GROUND = Object.freeze([ballAt[0], PARTS.box[3] - 2]);

// How far the left arm hangs below the designer's pose, which held a suitcase.
const HANG = -24;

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

function Leg({ leg, part }) {
  return (
    <Joint at={leg.at} part={part}>
      <path className="m-limb" d={leg.line} />
      <path d={leg.foot} />
    </Joint>
  );
}

function Cup() {
  return (
    <>
      <circle className="m-grip" data-part="grip" r={10} />
      <path className="m-fill" d={PARTS.cupShape} />
      <g data-part="pearls">
        {PARTS.pearls.map((pearl) => <path key={pearl} className="m-pearl" d={pearl} />)}
        {RISING.map((index, order) => (
          <path key={index} className="m-pearl m-rise" style={{ '--order': order }} d={PARTS.pearls[index]} />
        ))}
      </g>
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
            <g className="m-tilt"><Cup /></g>
          </Joint>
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
      <RightArm />
      <path className="m-ball" d={ball} transform={move(ballAt)} />
      <Joint at={leafAt} part="leaf">
        <g className="m-flutter">
          {PARTS.leafFill.map((leaf) => <path key={leaf} className="m-leaf" d={leaf} />)}
          {PARTS.leaves.map((leaf) => <path key={leaf} fillRule="evenodd" d={leaf} />)}
          <path className="m-stem" d="M0 -2L2.5 10" />
        </g>
      </Joint>
      <Joint at={ballAt} part="face">
        {PARTS.eyes.map((eye) => <path key={eye} d={eye} />)}
        <Pivot at={PARTS.mouth} part="smile"><path d={PARTS.smile} /></Pivot>
        {PARTS.cheeks.map((cheek) => <path key={cheek} className="m-pearl" d={cheek} />)}
      </Joint>
      <LeftArm />
      <RightArm isFront />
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

/** The mascot, standing, with every joint free to move. */
const MascotDrawing = React.forwardRef(function MascotDrawing(props, ref) {
  return (
    <svg ref={ref} className="m-art" viewBox={PARTS.box.join(' ')} aria-hidden="true">
      <Pivot at={GROUND} part="stage">
        <Pivot at={ballAt} part="spin">
          <Pivot at={GROUND} className="m-sway">
            <Leg leg={PARTS.legs[0]} part="legL" />
            <Leg leg={PARTS.legs[1]} part="legR" />
            <Pivot at={GROUND} part="trunk"><Trunk /></Pivot>
          </Pivot>
        </Pivot>
      </Pivot>
    </svg>
  );
});

export default MascotDrawing;
