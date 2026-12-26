/** The page's scrollbar: a blood vessel typed in characters, open where the thumb is, with cells drifting through. The page itself still scrolls natively. */
import { noise, TONES } from "./backdrop.ts";
import { scroller } from "./scroller.ts";
import { BANDS, sound } from "./sound.ts";

/** Width of the track in CSS pixels, and the shortest thumb. */
export const TRACK = 14;
const SHORTEST = 56;
/** Height of a row of characters. */
const ROW = 8;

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

/** 0 to 1 with soft ends. */
const smooth = (n: number) => {
  const k = Math.max(0, Math.min(1, n));
  return k * k * (3 - 2 * k);
};

/** Replaces the browser's scrollbar with `canvas` until the returned function is called. */
export function startScrollbar(canvas: HTMLCanvasElement): () => void {
  // Touch screens have their own, which hides itself.
  const context = matchMedia("(hover: hover) and (pointer: fine)").matches ? canvas.getContext("2d") : null;
  if (!context) return () => {};
  const root = document.documentElement;
  root.classList.add("own-scrollbar");

  let frame = 0, last = 0, drawn = "";
  let drift = 0, beats = 0, heat = 0, open = 0, scrolled = scroller().scrollTop;
  let hover = false;
  /** Distance from the top of the thumb to the pointer that holds it. */
  let held: number | null = null;
  /** The track is as tall as the window, also when the part that scrolls is not. */
  const page = (part: HTMLElement): Page => ({ view: innerHeight, total: innerHeight + part.scrollHeight - part.clientHeight });

  const draw = (view: number, thumb: { top: number; length: number }) => {
    const dpr = devicePixelRatio || 1;
    const [w, h] = [Math.round(TRACK * dpr), Math.round(view * dpr)];
    if (canvas.width !== w || canvas.height !== h) [canvas.width, canvas.height] = [w, h];
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.clearRect(0, 0, TRACK, view);
    const put = (char: string, x: number, y: number, color: string, size = 9) => {
      context.font = `bold ${size}px "Cascadia Mono", Consolas, Menlo, "DejaVu Sans Mono", monospace`;
      context.fillStyle = color;
      context.fillText(char, x, y);
    };
    context.textAlign = "center";
    context.textBaseline = "middle";
    const middle = TRACK / 2;
    const step = Math.floor(drift / ROW);
    const pumped = Math.floor(beats * 14);

    for (let row = 0; row * ROW < view; row++) {
      const y = row * ROW + ROW / 2;
      // Which cell is passing this row. They keep their place in the blood while it flows.
      const id = (((row - step) % 997) + 997) % 997;
      const kind = noise(id);
      const inside = Math.min(y - thumb.top, thumb.top + thumb.length - y);
      const wide = smooth((inside + 4) / 14);
      if (wide < 0.3) {
        put(kind > 0.8 ? "•" : "¦", middle, y, kind > 0.8 ? TONES.red : TONES.wine, 8);
        continue;
      }
      // With music on, the vessel is its spectrum, from bass at the top to treble.
      const loud = sound.bands[Math.min(BANDS - 1, Math.max(0, Math.floor(((y - thumb.top) / thumb.length) * BANDS)))]!;
      const reach = 3.6 + wide * 1.9 + Math.min(0.9, open * 0.5 + loud * 0.6);
      const end = wide < 0.95;
      const above = y < thumb.top + thumb.length / 2;
      const bulge = (((row - pumped) % 14) + 14) % 14 < 2 || loud > 0.75;
      const wall = bulge || open > 0.5 ? TONES.red : "#a3162c";
      put(end ? (above ? "/" : "\\") : bulge ? "(" : "│", middle - reach, y, wall);
      put(end ? (above ? "\\" : "/") : bulge ? ")" : "│", middle + reach, y, wall);
      const cell = kind > 0.82 ? "@" : kind > 0.56 ? "o" : kind > 0.36 ? "°" : kind > 0.18 ? "·" : "";
      const lit = cell === "@" || heat > 0.7 || loud > 0.8;
      if (cell) put(cell, middle + (noise(id + 0.5) - 0.5) * 2.4, y, lit ? TONES.bone : cell === "·" ? "#a3162c" : TONES.red);
    }
  };

  const tick = (now: number) => {
    frame = requestAnimationFrame(tick);
    const part = scroller();
    const scroll = part.scrollTop;
    const at = page(part);
    const thumb = thumbAt(at, scroll);
    canvas.style.visibility = thumb ? "" : "hidden";
    if (!thumb) return;
    // Follow the page at every frame, but flow at the pace of the characters behind it.
    const place = `${thumb.top} ${thumb.length} ${at.view}`;
    if (place === drawn && now - last < 48) return;
    drawn = place;
    const seconds = Math.min(0.1, (now - last) / 1000);
    last = now;
    const moved = scroll - scrolled;
    scrolled = scroll;
    const ease = 1 - Math.exp(-seconds * 11);
    heat = Math.max(heat * Math.exp(-seconds * 3), Math.min(1, Math.abs(moved) / 70), sound.beat * 0.6);
    open += ((hover || held !== null ? 1 : 0) - open) * ease;
    beats += seconds * (1 + sound.level);
    drift -= seconds * (33 + open * 20 + sound.level * 60) + moved * 0.075;
    draw(at.view, thumb);
  };

  const hold = (y: number) => {
    const part = scroller();
    part.scrollTo({ top: scrollAt(page(part), y - held!), behavior: "instant" });
  };
  const down = (e: PointerEvent) => {
    const thumb = thumbAt(page(scroller()), scroller().scrollTop);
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
