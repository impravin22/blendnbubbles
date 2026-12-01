import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BOARD, KINDS, ROUND_SECONDS, clampCup, newRound, posedRound, stepRound,
} from './bobaRound';
import { MARK } from './logoPaths';
import { makeShade, readColour } from './useLogoReveal';
import usePageMeta from './usePageMeta';

const FULL_TURN = Math.PI * 2;
const ARROW_KEYS = Object.freeze({ ArrowLeft: -1, ArrowRight: 1 });
const POINTS = Object.freeze([
  { className: 'boba', label: 'Boba', worth: '1 point' },
  { className: 'tapioca', label: 'Tapioca', worth: '2 points' },
  { className: 'golden', label: 'Golden boba', worth: '5 points' },
  { className: 'ice', label: 'Ice', worth: 'Freezes you' },
]);

const rgb = (host, token) => `rgb(${readColour(host, token).join(',')})`;

/** Everything the board is drawn with, read once from the page's colours. */
function makePaint(host) {
  return {
    shade: makeShade(),
    kinds: KINDS.map(({ token }) => rgb(host, token)),
    cup: rgb(host, '--band'),
    mark: rgb(host, '--band-ink'),
    bubble: rgb(host, '--sw-spice'),
    leaves: new Path2D(MARK.leaves),
    bubblePath: new Path2D(MARK.bubble),
  };
}

/** Adds a rounded box to the path; Safari before 16 has no roundRect, so it gets square corners. */
function addBox(ctx, x, y, width, height, radius) {
  if (ctx.roundRect) ctx.roundRect(x, y, width, height, radius);
  else ctx.rect(x, y, width, height);
}

function drawItem(ctx, paint, { x, y, kind }) {
  const { radius, freezes } = KINDS[kind];
  ctx.fillStyle = paint.kinds[kind];
  ctx.beginPath();
  if (freezes) {
    addBox(ctx, x - radius, y - radius, radius * 2, radius * 2, 6);
    ctx.fill();
    return;
  }
  ctx.arc(x, y, radius, 0, FULL_TURN);
  ctx.fill();
  ctx.drawImage(paint.shade, x - radius, y - radius, radius * 2, radius * 2);
}

function drawCup(ctx, paint, { cupX, frozen }) {
  const { height } = BOARD;
  ctx.globalAlpha = frozen > 0 ? 0.5 : 1;
  ctx.fillStyle = paint.cup;
  ctx.beginPath();
  ctx.moveTo(cupX - 48, height - 120);
  ctx.lineTo(cupX + 48, height - 120);
  ctx.lineTo(cupX + 36, height - 24);
  ctx.quadraticCurveTo(cupX, height - 14, cupX - 36, height - 24);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  addBox(ctx, cupX - 54, height - 130, 108, 12, 6);
  ctx.fill();
  // The mark, scaled from lockup units onto the front of the cup.
  ctx.save();
  ctx.translate(cupX - 27.8, height - 112);
  ctx.scale(0.098, 0.098);
  ctx.translate(-516, -206);
  ctx.fillStyle = paint.mark;
  ctx.fill(paint.leaves);
  ctx.fillStyle = paint.bubble;
  ctx.fill(paint.bubblePath);
  ctx.restore();
  ctx.globalAlpha = 1;
}

/** Runs the round on a canvas and reports the score and clock to React when they change. */
function useBobaRound(canvas) {
  const round = useRef(null);
  round.current = round.current ?? posedRound();
  const paint = useRef(null);
  const direction = useRef(0);
  const ticket = useRef(0);
  const [view, setView] = useState({ phase: 'ready', score: 0, secondsLeft: ROUND_SECONDS });

  const draw = useCallback(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) return;
    paint.current = paint.current ?? makePaint(canvas.current.parentElement);
    ctx.clearRect(0, 0, BOARD.width, BOARD.height);
    round.current.items.forEach((item) => drawItem(ctx, paint.current, item));
    drawCup(ctx, paint.current, round.current);
  }, [canvas]);

  const fit = useCallback(() => {
    const surface = canvas.current;
    const ctx = surface?.getContext('2d');
    const box = surface?.getBoundingClientRect();
    if (!ctx || !box.width) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    surface.width = box.width * ratio;
    surface.height = box.height * ratio;
    ctx.setTransform(surface.width / BOARD.width, 0, 0, surface.height / BOARD.height, 0, 0);
    draw();
  }, [canvas, draw]);

  useEffect(() => {
    const watcher = new ResizeObserver(fit);
    watcher.observe(canvas.current);
    return () => {
      watcher.disconnect();
      cancelAnimationFrame(ticket.current);
    };
  }, [canvas, fit]);

  const start = useCallback(() => {
    cancelAnimationFrame(ticket.current);
    round.current = newRound();
    direction.current = 0;
    let last = performance.now();
    const tick = (now) => {
      round.current = stepRound(round.current, { seconds: (now - last) / 1000, direction: direction.current, random: Math.random });
      last = now;
      draw();
      const { score, left } = round.current;
      const next = { phase: left > 0 ? 'playing' : 'over', score, secondsLeft: Math.ceil(left) };
      // React skips the render when the same object comes back, which is most frames.
      setView((shown) => (Object.keys(next).every((key) => next[key] === shown[key]) ? shown : next));
      if (left > 0) ticket.current = requestAnimationFrame(tick);
    };
    setView({ phase: 'playing', score: 0, secondsLeft: ROUND_SECONDS });
    canvas.current?.focus();
    ticket.current = requestAnimationFrame(tick);
  }, [canvas, draw]);

  const moveTo = useCallback((event) => {
    if (round.current.frozen > 0) return;
    const box = canvas.current.getBoundingClientRect();
    round.current = { ...round.current, cupX: clampCup(((event.clientX - box.left) / box.width) * BOARD.width) };
    draw();
  }, [canvas, draw]);

  const holdKey = useCallback((event) => {
    if (!ARROW_KEYS[event.key]) return;
    direction.current = ARROW_KEYS[event.key];
    event.preventDefault();
  }, []);

  const releaseKey = useCallback((event) => {
    if (ARROW_KEYS[event.key] === direction.current) direction.current = 0;
  }, []);

  const letGo = useCallback(() => { direction.current = 0; }, []);

  return {
    view,
    start,
    handlers: {
      onPointerDown: moveTo, onPointerMove: moveTo, onKeyDown: holdKey, onKeyUp: releaseKey, onBlur: letGo,
    },
  };
}

const pointsLabel = (score) => `${score} ${score === 1 ? 'point' : 'points'}`;

function roundStatus({ phase, score }) {
  if (phase === 'playing') return 'Round started';
  return phase === 'over' ? `Round over, ${pointsLabel(score)}` : '';
}

/** A 20 second taste of Boba Catcher; the full game at /play checks you are at the shop. */
function BobaTaste() {
  const canvas = useRef(null);
  const { view, start, handlers } = useBobaRound(canvas);
  usePageMeta({
    title: 'Boba Catcher | Blend N Bubbles',
    description: 'Catch the boba: a 20 second round of the Blend N Bubbles game. The full game and its weekly leaderboard run at the shop.',
    path: '/boba-catcher',
  });
  return (
    <div className="page">
      <div className="wrap play-grid">
        <div className="stackd">
          <h1 tabIndex={-1}>Boba Catcher</h1>
          <p className="lead">Slide the cup, catch the boba. This is a {ROUND_SECONDS} second taste; the full game and its weekly leaderboard run at the shop.</p>
          <ul className="points">
            {POINTS.map(({ className, label, worth }) => <li key={label}><i className={className} /><span>{label}</span><span>{worth}</span></li>)}
          </ul>
          <div className="row"><Link className="btn btn-more" to="/stores/barrackpore">Find the shop</Link></div>
        </div>
        <div className="board">
          <canvas ref={canvas} tabIndex={0} aria-label="Boba Catcher. Move the cup with the left and right arrow keys." {...handlers} />
          <div className="hud"><span>{pointsLabel(view.score)}</span><span>{view.secondsLeft} s</span></div>
          {view.phase === 'playing' ? null : (
            <button className="btn btn-main" type="button" onClick={start}>{view.phase === 'over' ? 'Play again' : 'Start the round'}</button>
          )}
          <span className="sr" role="status">{roundStatus(view)}</span>
        </div>
      </div>
    </div>
  );
}

export default BobaTaste;
