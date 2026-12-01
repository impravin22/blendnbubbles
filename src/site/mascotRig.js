import { PARTS } from './mascotParts';

const { armR, ballAt, box } = PARTS;
const RAD = Math.PI / 180;

// Everything stands on this point, so squashing and swaying start at the feet.
export const GROUND = Object.freeze([ballAt[0], box[3] - 2]);

// How far the left arm hangs below the designer's pose, which held a suitcase.
export const HANG = -24;

// Where the right hand holds the cup, standing.
export const CUP_AT = Object.freeze([
  armR.at[0] + armR.length * Math.cos(armR.turn * RAD),
  armR.at[1] + armR.length * Math.sin(armR.turn * RAD),
]);

// How the suitcase stands beside the mascot when nobody pulls it.
export const CASE_UP = Object.freeze({ x: 14, turn: -PARTS.caseTilt });
