import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Icon from './Icon';
import MascotDrawing from './MascotDrawing';
import MascotShop from './MascotShop';
import { createDealer, createMove, createShow, MOVE_NAMES } from './mascotMoves';
import { createJourney } from './mascotStory';
import useStill from './useStill';

const NAME = 'The Blend N Bubbles mascot, a smiling fruit holding a bubble tea';
const SCENE_NAME = 'The Blend N Bubbles mascot, a smiling fruit that takes its suitcase to the shop for a bubble tea';
const DEFAULT_STEPS = 6;

// Kept when the mascot moves to another page: the visitor's choice, and whether
// the mascot has fetched its drink yet.
let wasPaused = false;
let hasFetched = false;

/** Whether an element is on screen, so movement nobody can see costs nothing. */
function useOnScreen(element) {
  const [isOnScreen, setOnScreen] = useState(true);
  useEffect(() => {
    if (!element.current || !window.IntersectionObserver) return undefined;
    const watcher = new IntersectionObserver((entries) => setOnScreen(entries[entries.length - 1].isIntersecting));
    watcher.observe(element.current);
    return () => watcher.disconnect();
  }, [element]);
  return isOnScreen;
}

/** Whether this browser can play the moves. Those that cannot keep the idle sway. */
function canPlay() {
  return typeof Element.prototype.animate === 'function';
}

/** How many steps the page's layout leaves between the mascot and the shop. */
function stepsIn(box) {
  return parseInt(window.getComputedStyle(box).getPropertyValue('--steps'), 10) || DEFAULT_STEPS;
}

/** Deals the nine moves for ever. */
function createMoves() {
  const deal = createDealer(MOVE_NAMES);
  return { next: () => createMove(deal()) };
}

/** Fetches a drink first, then plays a round of the moves, then fetches the next one. */
function createStory(box) {
  const deal = createDealer(MOVE_NAMES);
  let left = hasFetched ? MOVE_NAMES.length : 0;
  return {
    next() {
      if (left === 0) return createJourney(stepsIn(box), hasFetched);
      left -= 1;
      return createMove(deal());
    },
    onStart(piece) {
      if (piece.isCalm) box.setAttribute('data-story', '');
    },
    onEnd(piece) {
      if (!piece.givesCup) return;
      box.querySelector('.m-art').setAttribute('data-cup', '');
      box.removeAttribute('data-story');
      hasFetched = true;
      left = MOVE_NAMES.length;
    },
  };
}

/** Plays a programme of pieces inside a box, and holds them while it is still. */
function useShow(box, createProgramme, isStill) {
  const show = useRef(null);
  const still = useRef(isStill);
  useLayoutEffect(() => {
    still.current = isStill;
    show.current?.setStill(isStill);
  }, [isStill]);
  useLayoutEffect(() => {
    const element = box.current;
    if (!canPlay()) return undefined;
    const begin = () => {
      const { next, ...events } = createProgramme(element);
      show.current = createShow(element, next, events);
      // A show that begins again on a resize keeps the pause.
      show.current.setStill(still.current);
    };
    begin();
    // A layout with room for a different number of steps starts again from its own place.
    let steps = stepsIn(element);
    const check = () => {
      if (stepsIn(element) === steps) return;
      steps = stepsIn(element);
      show.current.end();
      element.removeAttribute('data-story');
      begin();
    };
    window.addEventListener('resize', check);
    return () => {
      window.removeEventListener('resize', check);
      show.current.end();
      show.current = null;
    };
  }, [box, createProgramme]);
  return show;
}

/** The mascot that plays, with the button that pauses it. */
function Player({ className, name, play, isPaused, setPaused, hasCup, hasCase }) {
  return (
    <div className={`mascot ${className}`}>
      <div className="m-walk" data-part="walk" data-morph="mascot">
        <button className="m-play" type="button" aria-label={`${name}. Play a move`} onClick={play}>
          <MascotDrawing hasCup={hasCup} hasCase={hasCase} />
        </button>
      </div>
      <button
        className="m-pause"
        type="button"
        aria-label={isPaused ? 'Let the mascot move' : 'Pause the mascot'}
        onClick={() => setPaused((current) => !current)}
      >
        <Icon name={isPaused ? 'play' : 'pause'} />
      </button>
    </div>
  );
}

/** What a lively mascot needs: its show, and whether it is paused. */
function usePlayer(box, createProgramme) {
  const [isPaused, setPaused] = useState(wasPaused);
  const isStill = !useOnScreen(box) || isPaused;
  const show = useShow(box, createProgramme, isStill);
  useEffect(() => { wasPaused = isPaused; }, [isPaused]);
  const play = () => {
    setPaused(false);
    show.current?.play();
  };
  return { isStill, player: { isPaused, setPaused, play } };
}

function LivelyMascot({ className }) {
  const box = useRef(null);
  const { isStill, player } = usePlayer(box, createMoves);
  return (
    <div ref={box} className="lively" data-still={isStill ? '' : undefined}>
      <Player className={className} name={NAME} hasCup {...player} />
    </div>
  );
}

function LivelyScene() {
  const box = useRef(null);
  const { isStill, player } = usePlayer(box, createStory);
  const [hasCup] = useState(() => hasFetched || !canPlay());
  return (
    <div ref={box} className="scene lively" data-still={isStill ? '' : undefined}>
      <MascotShop />
      <Player className="perch" name={SCENE_NAME} hasCup={hasCup} hasCase {...player} />
    </div>
  );
}

/**
 * The mascot: drawn as a line by day and as a neon sign by night. It sways,
 * and plays one move after another; pressing it asks for the next one, and the
 * button beside it pauses everything. For visitors who asked for less motion
 * it is a still picture.
 *
 * @param {{className: string}} props
 */
function Mascot({ className }) {
  if (useStill()) {
    return <div className={`mascot ${className}`} role="img" aria-label={NAME} data-morph="mascot"><MascotDrawing /></div>;
  }
  return <LivelyMascot className={className} />;
}

/** The mascot on the home page, where it walks to the shop for its drink between the moves. */
export function MascotScene() {
  if (useStill()) {
    return (
      <div className="scene" role="img" aria-label="The Blend N Bubbles mascot at the shop with its suitcase and a bubble tea">
        <MascotShop />
        <div className="mascot perch at-shop" data-morph="mascot"><MascotDrawing hasCase /></div>
      </div>
    );
  }
  return <LivelyScene />;
}

export default Mascot;
