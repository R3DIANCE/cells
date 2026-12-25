/**
 * The logo's red blood cell: a biconcave disc turning in space, printed in ordered dots.
 * Drawn on a 2D canvas, a few thousand dots at a time.
 */

/** Side of the canvas in logo heights. The room around the cell is for the ring a click sends out. */
export const SPAN = 5;
const FPS = 24;
const BEAT = 1.9;
const RING = 0.9;

const RED = [220, 31, 58] as const;
const WINE = [92, 14, 32] as const;
const BONE = [255, 214, 208] as const;

/** 8×8 ordered dither thresholds, in (0, 1). */
const BAYER = (() => {
  let m = [[0]];
  while (m.length < 8) {
    const n = m.length;
    m = Array.from({ length: n * 2 }, (_, y) =>
      Array.from({ length: n * 2 }, (_, x) => 4 * m[y % n]![x % n]! + [[0, 2], [3, 1]][y < n ? 0 : 1]![x < n ? 0 : 1]!));
  }
  return Float32Array.from(m.flat(), (v) => (v + 0.5) / 64);
})();

/** Half the thickness of the disc at squared radius `r2`, for a disc of radius 1. */
const thickness = (r2: number) => (r2 >= 1 ? 0 : Math.sqrt(1 - r2) * (0.06 + 0.78 * r2 - 0.34 * r2 * r2));

/** Heartbeat, "lub-dub", as a swelling between 0 and 1. */
export function pulse(t: number): number {
  const hit = (at: number, strength: number) => (t < at ? 0 : strength * Math.exp(-(t - at) * 9) * Math.min(1, (t - at) * 40));
  return hit(0, 1) + hit(0.24, 0.6);
}

/** Light on the cell at (x, y), or -1 outside it. Marches along the view axis through the tilted disc. */
export function shade(x: number, y: number, tilt: number, turn: number): number {
  if (x * x + y * y > 1.02) return -1;
  const ct = Math.cos(tilt), st = Math.sin(tilt), cr = Math.cos(turn), sr = Math.sin(turn);
  // Rotate about the view axis, then lean the disc back. The disc lies in its own xy plane.
  const px = x * cr + y * sr, qy = -x * sr + y * cr;
  const inside = (z: number) => {
    const py = qy * ct + z * st, pz = -qy * st + z * ct;
    return Math.abs(pz) - thickness(px * px + py * py);
  };
  let near = 1.05;
  let hit = Number.NaN;
  for (let z = near - 0.06; z > -1.06; z -= 0.06) {
    if (inside(z) < 0) {
      let far = z;
      for (let i = 0; i < 5; i++) {
        const mid = (near + far) / 2;
        if (inside(mid) < 0) far = mid;
        else near = mid;
      }
      hit = far;
      break;
    }
    near = z;
  }
  if (Number.isNaN(hit)) return -1;
  const py = qy * ct + hit * st, pz = -qy * st + hit * ct;
  const e = 0.02, r2 = px * px + py * py, side = Math.sign(pz) || 1;
  const slope = (thickness(Math.min(0.97, r2 + e)) - thickness(Math.max(0, Math.min(0.97, r2) - e))) / (2 * e);
  let nx = -slope * 2 * px, ny = -slope * 2 * py, nz: number = side;
  if (r2 > 0.97) { nx = px; ny = py; nz = side * 0.2; }
  const len = Math.hypot(nx, ny, nz);
  nx /= len; ny /= len; nz /= len;
  // Back to the screen, lit from the upper left and slightly in front.
  const sy = ny * ct - nz * st, vz = ny * st + nz * ct;
  const vx = nx * cr - sy * sr, vy = nx * sr + sy * cr;
  // The dimple sits in its own shade, which is what makes the shape read at this size.
  const open = 0.3 + 0.7 * Math.min(1, r2 / 0.42);
  return Math.max(0, (vx * -0.5 + vy * -0.62 + vz * 0.6) * open);
}

/** Starts drawing. `height` is the logo's in CSS pixels. Returns the control for clicks and a stop function. */
export function startCell(canvas: HTMLCanvasElement, height: number, onBeat: (size: number) => void) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return { kick() {}, stop() {} };
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  // Whole device pixels per dot keep the pattern crisp at any zoom.
  const dot = Math.max(1, Math.round((height * devicePixelRatio) / 38));
  const n = Math.ceil((height * SPAN * devicePixelRatio) / dot);
  canvas.width = canvas.height = n;
  canvas.style.width = canvas.style.height = `${(n * dot) / devicePixelRatio}px`;
  const image = ctx.createImageData(n, n);
  const radius = n / SPAN / 2;

  let frame = 0, last = -1, beatAt = 0, ringAt = -99, visible = true;

  const draw = (now: number) => {
    const t = now / 1000;
    const age = t - ringAt;
    if (!still.matches && t - beatAt > BEAT) beatAt = t;
    const swell = still.matches ? pulse(age) : pulse(t - beatAt);
    const r = radius * (0.93 + 0.07 * swell);
    const tilt = still.matches ? 0.5 : 0.62 + 0.42 * Math.sin(t * 0.7);
    const turn = still.matches ? 0.5 : t * 0.55;
    const front = radius * (1 + (SPAN - 1) * (1 - (1 - Math.min(1, age / RING)) ** 2));
    const fade = age < RING ? 1 - age / RING : 0;
    const data = image.data;
    data.fill(0);
    const reach = fade ? n / 2 : Math.ceil(radius * 1.1);
    const from = Math.max(0, Math.floor(n / 2 - reach)), to = Math.min(n, Math.ceil(n / 2 + reach));
    for (let j = from; j < to; j++) {
      for (let i = from; i < to; i++) {
        const dx = i + 0.5 - n / 2, dy = j + 0.5 - n / 2;
        const threshold = BAYER[(j & 7) * 8 + (i & 7)]!;
        let ink: readonly [number, number, number] | null = null;
        const light = shade(dx / r, dy / r, tilt, turn);
        if (light >= 0) {
          const k = light + 0.18 * swell;
          ink = (k - 0.8) * 3 > threshold ? BONE : 0.12 + k * 1.75 > threshold ? RED : WINE;
        } else if (fade) {
          const off = Math.hypot(dx, dy) - front;
          // A crisp crest with dots thinning out behind it.
          const cover = off > 0 ? Math.exp(-off * 1.4) : Math.exp((off / radius) * 2.2) * 0.75;
          if (cover * fade > threshold) ink = off > -1.5 && fade > 0.55 ? BONE : RED;
        }
        if (!ink) continue;
        const at = (j * n + i) * 4;
        data[at] = ink[0]; data[at + 1] = ink[1]; data[at + 2] = ink[2]; data[at + 3] = 255;
      }
    }
    ctx.putImageData(image, 0, 0);
    onBeat(swell);
  };

  const loop = (now: number) => {
    frame = 0;
    if (now - last >= 1000 / FPS - 2) {
      last = now;
      draw(now);
    }
    schedule();
  };
  const schedule = () => {
    if (!frame && visible && (!still.matches || performance.now() / 1000 - ringAt < BEAT)) frame = requestAnimationFrame(loop);
  };
  const seen = new IntersectionObserver(([entry]) => {
    visible = entry!.isIntersecting;
    schedule();
  });
  const motion = () => {
    draw(performance.now());
    schedule();
  };

  seen.observe(canvas);
  still.addEventListener("change", motion);
  motion();
  return {
    /** One extra beat, with a ring. Asked for, so it plays even where the logo otherwise holds still. */
    kick() {
      beatAt = ringAt = performance.now() / 1000;
      schedule();
    },
    stop() {
      cancelAnimationFrame(frame);
      visible = false;
      seen.disconnect();
      still.removeEventListener("change", motion);
    },
  };
}
