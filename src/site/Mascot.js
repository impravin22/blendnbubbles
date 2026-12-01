import React, { useEffect, useRef, useState } from 'react';
import Icon from './Icon';
import MascotDrawing from './MascotDrawing';
import { createDealer, createShow, MOVE_NAMES } from './mascotMoves';
import useStill from './useStill';

const NAME = 'The Blend N Bubbles mascot, a smiling fruit holding a bubble tea';

// The visitor's choice, kept when the mascot moves to another page.
let wasPaused = false;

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

/** Plays the mascot's moves on a drawing, and holds them while it is still. */
function useShow(drawing, isStill) {
  const show = useRef(null);
  useEffect(() => {
    // Browsers without element.animate keep the idle sway and nothing more.
    if (!drawing.current?.animate) return undefined;
    show.current = createShow(drawing.current, createDealer(MOVE_NAMES));
    return () => {
      show.current.end();
      show.current = null;
    };
  }, [drawing]);
  useEffect(() => show.current?.setStill(isStill), [isStill]);
  return show;
}

function LivelyMascot({ className }) {
  const box = useRef(null);
  const drawing = useRef(null);
  const [isPaused, setPaused] = useState(wasPaused);
  const isStill = !useOnScreen(box) || isPaused;
  const show = useShow(drawing, isStill);

  useEffect(() => { wasPaused = isPaused; }, [isPaused]);

  const playMove = () => {
    setPaused(false);
    show.current?.play();
  };
  return (
    <div ref={box} className={`mascot lively ${className}`} data-morph="mascot" data-still={isStill ? '' : undefined}>
      <button className="m-play" type="button" aria-label={`${NAME}. Play a move`} onClick={playMove}>
        <MascotDrawing ref={drawing} />
      </button>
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

export default Mascot;
