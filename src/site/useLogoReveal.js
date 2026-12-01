import { useCallback, useEffect, useRef } from 'react';
import { prefersStill } from './media';

// The reveal: the old roundel breaks into pearls, and the pearls settle as the
// new mark. Pearl positions are in lockup units, whose viewBox is 1092 wide.
const LOCKUP_WIDTH = 1092;
const CENTRE_X = 546;
const CENTRE_Y = 480;
const FLY_AT_S = 1.7;
const FLY_FOR_S = 1.7;
const END_S = 5.6;
// Plays a little faster than it is timed, so it ends within five seconds.
const PACE = 1.16;
const SWIRL_RADIANS = 0.55;
const FULL_TURN = Math.PI * 2;
const SHADE_SIZE = 64;

const clamp = (x) => Math.min(1, Math.max(0, x));
const smooth = (from, to, x) => { const t = clamp((x - from) / (to - from)); return t * t * (3 - 2 * t); };
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - ((-2 * t + 2) ** 3) / 2);
const easeOut = (t) => 1 - ((1 - t) ** 3);
const mix = (from, to, share) => from + (to - from) * share;

/** Reads a CSS colour token as [red, green, blue]. */
export function readColour(host, token) {
  const probe = document.createElement('span');
  probe.hidden = true;
  probe.style.color = `var(${token})`;
  host.append(probe);
  const channels = getComputedStyle(probe).color.match(/[\d.]+/g);
  probe.remove();
  return (channels ?? ['0', '0', '0']).slice(0, 3).map(Number);
}

/** A soft highlight and shadow stamped over every pearl, so flat circles read as boba. */
export function makeShade() {
  const shade = document.createElement('canvas');
  shade.width = SHADE_SIZE;
  shade.height = SHADE_SIZE;
  const ctx = shade.getContext('2d');
  if (!ctx) return null;
  const glow = ctx.createRadialGradient(22, 22, 3, 32, 32, 32);
  glow.addColorStop(0, 'rgba(255,255,255,.45)');
  glow.addColorStop(0.55, 'rgba(255,255,255,.06)');
  glow.addColorStop(1, 'rgba(0,0,0,.16)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(32, 32, 32, 0, FULL_TURN);
  ctx.fill();
  return shade;
}

/** Where one pearl is at `t` seconds, in lockup units, and how far along it is. */
function pearlAt([x0, y0, , x1, y1, , wait, bend, phase], t) {
  const progress = easeInOut(clamp((t - FLY_AT_S - wait) / FLY_FOR_S));
  const dx = x1 - x0;
  const dy = y1 - y0;
  const length = Math.hypot(dx, dy) || 1;
  const arc = Math.sin(Math.PI * progress) * bend;
  const x = x0 + dx * progress - (dy / length) * arc - CENTRE_X;
  const y = y0 + dy * progress + (dx / length) * arc - CENTRE_Y;
  const turn = SWIRL_RADIANS * Math.sin(Math.PI * progress);
  return {
    progress,
    x: CENTRE_X + x * Math.cos(turn) - y * Math.sin(turn),
    y: CENTRE_Y + x * Math.sin(turn) + y * Math.cos(turn) + Math.sin(t * 2.4 + phase) * 5 * (1 - progress),
  };
}

/**
 * Plays the old-to-new logo reveal on a canvas behind the hero.
 *
 * @param {{hero: Object, canvas: Object, logo: Object, old: Object}} refs Refs to the hero, its canvas, the
 *     box holding both logos, and the old logo's image.
 * @returns {{play: function(): Promise<void>, stop: function(): void}}
 */
function useLogoReveal({ hero, canvas, logo, old }) {
  const ticket = useRef(0);
  const stop = useCallback(() => {
    cancelAnimationFrame(ticket.current);
    const surface = canvas.current;
    surface?.getContext('2d')?.clearRect(0, 0, surface.width, surface.height);
    const parts = [old.current, ...(logo.current?.querySelectorAll('.sym, .type') ?? [])];
    parts.filter(Boolean).forEach((part) => { part.style.opacity = ''; part.style.transform = ''; });
  }, [canvas, logo, old]);

  const run = useCallback(async (ctx) => {
    const isHere = () => Boolean(canvas.current && logo.current && old.current && hero.current);
    const sym = logo.current.querySelector('.sym');
    const type = logo.current.querySelector('.type');
    // The page rests on the new logo, so the old one takes its place while the pearls load.
    old.current.style.opacity = 1;
    sym.style.opacity = 0;
    type.style.opacity = 0;

    const { pearls, oldRadius, newRadius } = await import('./pearls.json');
    if (!isHere()) return;
    await old.current.decode?.().catch(() => undefined);
    if (!isHere()) return;

    const ink = readColour(hero.current, '--logo-ink');
    const bubble = readColour(hero.current, '--logo-bubble');
    const shade = makeShade();
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const heroBox = hero.current.getBoundingClientRect();
    const logoBox = logo.current.getBoundingClientRect();
    const scale = (logoBox.width / LOCKUP_WIDTH) * ratio;
    const left = (logoBox.left - heroBox.left) * ratio;
    const top = (logoBox.top - heroBox.top) * ratio;
    canvas.current.width = Math.round(heroBox.width * ratio);
    canvas.current.height = Math.round(heroBox.height * ratio);

    const drawPearl = (pearl, t) => {
      const { progress, x, y } = pearlAt(pearl, t);
      const from = pearl[2];
      const to = pearl[5] ? bubble : ink;
      const share = smooth(0.25, 0.8, progress);
      const radius = mix(oldRadius, newRadius, progress) * scale;
      const px = left + x * scale;
      const py = top + y * scale;
      ctx.fillStyle = `rgb(${from.map((channel, i) => mix(channel, to[i], share)).join(',')})`;
      ctx.beginPath();
      ctx.arc(px, py, radius, 0, FULL_TURN);
      ctx.fill();
      ctx.drawImage(shade, px - radius, py - radius, radius * 2, radius * 2);
    };

    const draw = (t) => {
      ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      old.current.style.opacity = 1 - smooth(0.9, 1.5, t);
      old.current.style.transform = `scale(${0.965 + 0.035 * easeOut(clamp(t / 0.9))})`;
      ctx.globalAlpha = smooth(0.9, 1.4, t) * (1 - smooth(4.0, 4.7, t));
      if (ctx.globalAlpha > 0) pearls.forEach((pearl) => drawPearl(pearl, t));
      ctx.globalAlpha = 1;
      const words = smooth(4.5, 5.3, t);
      sym.style.opacity = smooth(3.7, 4.5, t);
      type.style.opacity = words;
      type.style.transform = `translateY(${(1 - words) * 14}px)`;
    };

    let started = 0;
    const tick = (now) => {
      started = started || now;
      const t = ((now - started) / 1000) * PACE;
      if (t >= END_S || !old.current) { stop(); return; }
      draw(t);
      ticket.current = requestAnimationFrame(tick);
    };
    cancelAnimationFrame(ticket.current);
    draw(0);
    ticket.current = requestAnimationFrame(tick);
  }, [canvas, hero, logo, old, stop]);

  const play = useCallback(async () => {
    stop();
    const ctx = canvas.current?.getContext('2d');
    if (!ctx || prefersStill()) return;
    try {
      await run(ctx);
    } catch {
      // The pearls did not load: leave the page on the new logo.
      stop();
    }
  }, [canvas, run, stop]);

  useEffect(() => stop, [stop]);

  return { play, stop };
}

export default useLogoReveal;
