/** What moves behind the page: a DNA double helix and drifting blood cells, all in ANSI characters. */
import { scroller } from "./scroller.ts";
import { shade } from "./cell.ts";

/** Size of a character, in CSS pixels. */
const CW = 7;
const CH = 12;
const FPS = 20;
const TAU = Math.PI * 2;

const BLOCKS = "░▒▓█";
const PAIRS = ["AT", "GC", "TA", "CG"] as const;
/** The palette of the logo. */
export const TONES = { wine: "#6b1226", red: "#dc1f3a", bone: "#ffd6d0" } as const;

export interface Glyph { x: number; y: number; char: string; tone: keyof typeof TONES; alpha: number; /** 0 is farthest away, 1 nearest. */ depth: number }

/** The same number between 0 and 1 for the same `n`. */
export const noise = (n: number) => {
  const x = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return x - Math.floor(x);
};

/** Characters on a grid, where the nearest one wins its place. */
class Grid {
  cells = new Map<number, Glyph>();
  cols: number;
  rows: number;
  constructor(width: number, height: number) {
    this.cols = Math.ceil(width / CW);
    this.rows = Math.ceil(height / CH);
  }
  /** `px` and `py` are in pixels. */
  put(px: number, py: number, char: string, tone: Glyph["tone"], alpha: number, depth: number) {
    const [x, y] = [Math.floor(px / CW), Math.floor(py / CH)];
    if (x < 0 || y < 0 || x >= this.cols || y >= this.rows) return;
    const key = y * this.cols + x;
    const old = this.cells.get(key);
    if (!old || old.depth <= depth) this.cells.set(key, { x, y, char, tone, alpha, depth });
  }
}

function helix(grid: Grid, width: number, height: number, turn: number) {
  const small = width < 700;
  const radius = small ? 58 : 98;
  const pitch = small ? 270 : 430;
  const tilt = small ? 0.22 : 0.42;
  // The axis runs from the lower left to the upper right, `s` pixels from the middle of the window.
  const [ax, ay] = [Math.sin(tilt), -Math.cos(tilt)];
  const [cx, cy] = [width * (small ? 0.7 : 0.63), height / 2];
  const reach = Math.hypot(width, height) / 2 + radius;
  const at = (s: number, side: number) => [cx + ax * s - ay * side, cy + ay * s + ax * side] as const;

  for (let s = -reach; s < reach; s += 4) {
    const angle = (s / pitch) * TAU + turn;
    for (const half of [0, Math.PI]) {
      const depth = (Math.cos(angle + half) + 1) / 2;
      const [x, y] = at(s, Math.sin(angle + half) * radius);
      const thick = 5 + depth * 9;
      for (let o = -thick; o <= thick; o += CW - 1) {
        const level = Math.min(3, Math.floor(depth * 3.4 + 0.5 - (Math.abs(o) / thick) * 1.2));
        if (level >= 0) grid.put(x + o, y, BLOCKS[level]!, depth > 0.45 ? "red" : "wine", 0.35 + 0.65 * depth, 0.2 + depth * 0.6);
      }
    }
  }
  const step = small ? 27 : 36;
  for (let i = -Math.ceil(reach / step); i * step < reach; i++) {
    const s = i * step;
    const angle = (s / pitch) * TAU + turn;
    const side = Math.sin(angle) * radius;
    const near = (Math.cos(angle) + 1) / 2;
    if (Math.abs(side) < 26) continue;
    const pair = PAIRS[Math.floor(noise(i) * 4)]!;
    // Three hydrogen bonds hold G and C together, two hold A and T.
    const bond = pair === "GC" || pair === "CG" ? "≡" : "=";
    const count = Math.floor((Math.abs(side) * 2 - 24) / CW);
    for (let k = 0; k <= count; k++) {
      const t = (k / count) * 2 - 1;
      const [x, y] = at(s, t * (Math.abs(side) - 12) * Math.sign(side));
      const depth = 0.2 + (0.5 + (near - 0.5) * t) * 0.6 - 0.02;
      const base = k === Math.floor(count * 0.3) ? pair[0]! : k === Math.ceil(count * 0.7) ? pair[1]! : null;
      grid.put(x, y, base ?? bond, base ? "bone" : "red", base ? 0.8 : 0.6, base ? depth + 0.01 : depth);
    }
  }
}

/** Blood cells drifting up along the helix, each turning at its own pace. */
function cells(grid: Grid, width: number, height: number, seconds: number, scroll: number) {
  const count = Math.max(5, Math.min(16, Math.round((width * height) / 95_000)));
  for (let i = 0; i < count; i++) {
    const [a, b, c, d] = [noise(i + 0.1), noise(i + 0.3), noise(i + 0.5), noise(i + 0.7)];
    // Near ones are larger, faster and brighter, but never as bright as the text over them.
    const near = (i + 0.5) / count;
    const r = (width < 700 ? 0.7 : 1) * (14 + near * 34);
    const track = height + r * 4;
    const y = track - ((a * track + seconds * (5 + near * 15) + scroll * near * 0.25) % track) - r * 2;
    const x = ((i * 0.618 + b * 0.1) % 1) * width + Math.sin(seconds * 0.16 + c * TAU) * 26;
    const [tilt, turn] = [0.75 + Math.sin(seconds * (0.2 + b * 0.25) + a * TAU) * 0.65, seconds * (0.12 + d * 0.25) + c * TAU];
    for (let py = Math.floor((y - r) / CH) * CH + CH / 2; py <= y + r; py += CH) {
      for (let px = Math.floor((x - r) / CW) * CW + CW / 2; px <= x + r; px += CW) {
        const light = shade((px - x) / r, (py - y) / r, tilt, turn);
        if (light < 0) continue;
        const level = Math.min(3, Math.floor(light * 4.2));
        const tone = light > 0.2 ? "red" : "wine";
        grid.put(px, py, BLOCKS[level]!, tone, 0.4 + near * 0.35, near > 0.55 ? 0.85 + near * 0.1 : near * 0.3);
      }
    }
  }
  const specks = Math.round((width * height) / 16_000);
  for (let i = 0; i < specks; i++) {
    const [a, b, c] = [noise(i + 40.2), noise(i + 40.4), noise(i + 40.6)];
    const y = height - ((a * height + seconds * (4 + c * 14) + scroll * c * 0.15) % height);
    grid.put(b * width + Math.sin(seconds * 0.3 + a * TAU) * 14, y, c > 0.8 ? "°" : c > 0.45 ? "•" : "·", c > 0.6 ? "red" : "wine", 0.4 + c * 0.6, 0.1);
  }
}

/** One frame: every character to draw, never two in one place. */
export function scene(width: number, height: number, seconds: number, scroll = 0): Glyph[] {
  const grid = new Grid(width, height);
  // Scrolling turns the helix a little further, as if the page were wound around it.
  helix(grid, width, height, seconds * 0.4 + scroll * 0.0016);
  cells(grid, width, height, seconds, scroll);
  return [...grid.cells.values()];
}

/** Animates `canvas` until the returned function is called. */
export function startBackdrop(canvas: HTMLCanvasElement): () => void {
  const context = canvas.getContext("2d")!;
  let frame = 0;
  let last = 0;
  /** Seconds of movement, which stop while the tab is hidden. */
  let time = performance.now() / 1000;

  const resize = () => {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = innerWidth * dpr;
    canvas.height = innerHeight * dpr;
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.font = `${CH - 1}px "Cascadia Mono", Consolas, Menlo, "DejaVu Sans Mono", monospace`;
    context.textAlign = "center";
    context.textBaseline = "middle";
  };
  const draw = (seconds: number, scroll: number) => {
    context.clearRect(0, 0, innerWidth, innerHeight);
    for (const g of scene(innerWidth, innerHeight, seconds, scroll)) {
      context.globalAlpha = g.alpha;
      context.fillStyle = TONES[g.tone];
      context.fillText(g.char, (g.x + 0.5) * CW, (g.y + 0.5) * CH);
    }
  };
  // Browsers pause animation frames in hidden tabs by themselves.
  const tick = (now: number) => {
    frame = requestAnimationFrame(tick);
    if (now - last < 1000 / FPS - 2) return;
    time += Math.min(0.1, (now - last) / 1000);
    last = now;
    draw(time, scroller().scrollTop);
  };
  const start = () => {
    cancelAnimationFrame(frame);
    resize();
    frame = requestAnimationFrame(tick);
  };
  start();
  addEventListener("resize", start);
  return () => {
    cancelAnimationFrame(frame);
    removeEventListener("resize", start);
  };
}
