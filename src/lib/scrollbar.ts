/** The page's scrollbar: a strand of DNA that turns, with blood drifting along its track. The page itself still scrolls natively. */
import { TONES } from "./backdrop.ts";
import { BANDS, sound } from "./sound.ts";

/** Width of the track in CSS pixels, and the shortest thumb. */
export const TRACK = 14;
const SHORTEST = 56;
const TAU = Math.PI * 2;
/** Length of one turn of the strand, and height of the blocks it is made of. */
const PITCH = 40;
const BLOCK = 2;

export interface Page { view: number; total: number }

/** Where the thumb is, or null when there is nothing to scroll. */
export function thumbAt({ view, total }: Page, scroll: number): { top: number; length: number } | null {
  if (total <= view + 1) return null;
  const length = Math.min(view, Math.max(SHORTEST, (view * view) / total));
  const share = Math.min(1, Math.max(0, scroll / (total - view)));
  return { top: share * (view - length), length };
}

/** How far the page is scrolled when the thumb starts at `top`. */
export function scrollAt(page: Page, top: number): number {
  const thumb = thumbAt(page, 0);
  if (!thumb || thumb.length >= page.view) return 0;
  return Math.min(1, Math.max(0, top / (page.view - thumb.length))) * (page.total - page.view);
}

/** Replaces the browser's scrollbar with `canvas` until the returned function is called. */
export function startScrollbar(canvas: HTMLCanvasElement): () => void {
  // Touch screens have their own, which hides itself.
  const context = matchMedia("(hover: hover) and (pointer: fine)").matches ? canvas.getContext("2d") : null;
  if (!context) return () => {};
  const root = document.documentElement;
  root.classList.add("own-scrollbar");

  let frame = 0, last = 0, drawn = "";
  let turn = 0, drift = 0, heat = 0, open = 0, scrolled = scrollY;
  let hover = false;
  /** Distance from the top of the thumb to the pointer that holds it. */
  let held: number | null = null;
  const page = (): Page => ({ view: innerHeight, total: root.scrollHeight });

  const draw = (view: number, thumb: { top: number; length: number }) => {
    const dpr = devicePixelRatio || 1;
    const [w, h] = [Math.round(TRACK * dpr), Math.round(view * dpr)];
    if (canvas.width !== w || canvas.height !== h) [canvas.width, canvas.height] = [w, h];
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.clearRect(0, 0, TRACK, view);
    const block = (x: number, y: number, width: number, color: string, alpha: number, height = BLOCK) => {
      context.globalAlpha = alpha;
      context.fillStyle = color;
      context.fillRect(x, y, width, height);
    };

    // Blood in the track, carried along by scrolling.
    for (let i = 0; i < view / 26; i++) {
      const near = (i * 0.618) % 1;
      const y = (((i * 26 + drift * (0.4 + near)) % view) + view) % view;
      const size = near > 0.6 ? 2 : 1;
      block(2 + ((i * 7) % 10), Math.round(y), size, near > 0.75 ? TONES.red : TONES.wine, 0.35 + near * 0.45 + heat * 0.2, size);
    }

    // The strand is thin at rest and opens under the pointer.
    const reach = 2.6 + open * 2.4;
    const middle = TRACK / 2;
    const glow = context.createLinearGradient(0, thumb.top, 0, thumb.top + thumb.length);
    glow.addColorStop(0, "#dc1f3a00");
    glow.addColorStop(0.5, "#dc1f3a");
    glow.addColorStop(1, "#dc1f3a00");
    context.globalAlpha = 0.1 + open * 0.16 + heat * 0.3;
    context.fillStyle = glow;
    context.fillRect(0, thumb.top, TRACK, thumb.length);

    const base = Math.max(open * 0.7, heat);
    for (let y = 0; y < thumb.length; y += BLOCK) {
      // Both ends taper to a point.
      const end = Math.min(1, Math.min(y + BLOCK, thumb.length - y) / 14);
      const angle = (y / PITCH) * TAU + turn;
      // With music on, the strand is its spectrum, from bass at the top to treble.
      const loud = sound.bands[Math.floor((y / thumb.length) * BANDS)]!;
      const side = Math.sin(angle) * Math.min(5.4, reach + loud * 3) * end;
      const lit = Math.max(base, loud * 0.8);
      const top = Math.round(thumb.top) + y;
      if (y % 8 === 4 && Math.abs(side) > 1.6) block(middle - Math.abs(side), top, Math.abs(side) * 2, TONES.bone, 0.28 + lit * 0.3);
      const front = Math.cos(angle) >= 0 ? 1 : -1;
      block(Math.round(middle - side * front) - 1, top, 2, lit > 0.5 ? TONES.red : TONES.wine, 0.95);
      block(Math.round(middle + side * front) - 1, top, 2, TONES.red, 1);
      if (lit > 0.02) block(Math.round(middle + side * front) - 1, top, 2, TONES.bone, lit * 0.85);
    }
  };

  const tick = (now: number) => {
    frame = requestAnimationFrame(tick);
    const at = page();
    const thumb = thumbAt(at, scrollY);
    canvas.style.visibility = thumb ? "" : "hidden";
    if (!thumb) return;
    // Follow the page at every frame, but turn at the pace of the characters behind it.
    const place = `${thumb.top} ${thumb.length} ${at.view}`;
    if (place === drawn && now - last < 48) return;
    drawn = place;
    const seconds = Math.min(0.1, (now - last) / 1000);
    last = now;
    const moved = scrollY - scrolled;
    scrolled = scrollY;
    const ease = 1 - Math.exp(-seconds * 11);
    heat = Math.max(heat * Math.exp(-seconds * 3), Math.min(1, Math.abs(moved) / 70), sound.beat * 0.6);
    open += ((hover || held !== null ? 1 : 0) - open) * ease;
    turn -= seconds * (1.7 + open * 2 + sound.level * 5) + moved * 0.012;
    drift -= seconds * 9 + moved * 0.05;
    draw(at.view, thumb);
  };

  const hold = (y: number) => scrollTo({ top: scrollAt(page(), y - held!), behavior: "instant" });
  const down = (e: PointerEvent) => {
    const thumb = thumbAt(page(), scrollY);
    if (e.button !== 0 || !thumb) return;
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    const inside = e.clientY - thumb.top;
    // A click beside the thumb brings its middle there, ready to drag.
    held = inside >= 0 && inside <= thumb.length ? inside : thumb.length / 2;
    hold(e.clientY);
  };
  const move = (e: PointerEvent) => { if (held !== null) hold(e.clientY); };
  const up = () => { held = null; };
  const enter = () => { hover = true; };
  const leave = () => { hover = false; };
  const events = { pointerdown: down, pointermove: move, pointerup: up, pointercancel: up, lostpointercapture: up, pointerenter: enter, pointerleave: leave };
  for (const [name, on] of Object.entries(events)) canvas.addEventListener(name, on as EventListener);
  frame = requestAnimationFrame(tick);
  return () => {
    cancelAnimationFrame(frame);
    root.classList.remove("own-scrollbar");
    for (const [name, on] of Object.entries(events)) canvas.removeEventListener(name, on as EventListener);
  };
}
