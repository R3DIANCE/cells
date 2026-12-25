/**
 * Lets the animations follow music from one tab or window that the visitor picks.
 * Nothing is recorded or sent: each moment of sound becomes a few numbers and is gone.
 */

/** Frequency bands, from bass to treble. */
export const BANDS = 24;
const LOWEST = 40;
const HIGHEST = 12_000;
/** Quieter than this counts as silence. */
const FLOOR = 0.0004;

export interface Sound {
  /** Whether a tab or window is being listened to. */
  on: boolean;
  /** Loudness, low notes and beats, each between 0 and 1. A beat jumps to 1 and fades. */
  level: number; bass: number; beat: number;
  bands: Float32Array;
}
export const SILENCE: Sound = { on: false, level: 0, bass: 0, beat: 0, bands: new Float32Array(BANDS) };

/** Turns spectra into a `Sound`. Adapts to the volume, so quiet music moves as much as loud music. */
export class Ear {
  readonly sound: Sound = { ...SILENCE, on: true, bands: new Float32Array(BANDS) };
  private peaks = new Float32Array(BANDS);
  private usual = 0;
  private since = 1;

  /** `spectrum` holds the strength of each frequency, `hz` apart, and `seconds` is the time since the last one. */
  hear(spectrum: ArrayLike<number>, hz: number, seconds: number): Sound {
    const { sound, peaks } = this;
    const edge = (i: number) => LOWEST * (HIGHEST / LOWEST) ** (i / BANDS);
    const now = Array.from({ length: BANDS }, (_, i) => {
      const from = Math.min(spectrum.length - 1, Math.floor(edge(i) / hz));
      const to = Math.min(spectrum.length, Math.max(from + 1, Math.ceil(edge(i + 1) / hz)));
      let most = 0;
      for (let k = from; k < to; k++) most = Math.max(most, spectrum[k]!);
      return most;
    });
    const loudest = Math.max(...now, ...peaks);
    let sum = 0;
    for (let i = 0; i < BANDS; i++) {
      peaks[i] = Math.max(now[i]!, peaks[i]! * Math.exp(-seconds / 5));
      const share = now[i]! < FLOOR ? 0 : now[i]! / Math.max(peaks[i]!, loudest * 0.04);
      // Up at once, down gently.
      sound.bands[i] = Math.max(share ** 1.5, sound.bands[i]! * Math.exp(-seconds * 7));
      sum += sound.bands[i]!;
    }
    sound.level = sum / BANDS;
    sound.bass = (sound.bands[0]! + sound.bands[1]! + sound.bands[2]! + sound.bands[3]!) / 4;

    const low = Math.max(now[0]!, now[1]!, now[2]!, now[3]!);
    this.since += seconds;
    sound.beat *= Math.exp(-seconds * 6);
    if (low > FLOOR * 4 && low > this.usual * 1.35 && this.since > 0.24) {
      sound.beat = 1;
      this.since = 0;
    }
    this.usual += (low - this.usual) * (1 - Math.exp(-seconds * 4));
    return sound;
  }
}

/** What the animations follow right now. */
export let sound: Sound = SILENCE;

export type State = "off" | "asking" | "on" | "silent" | "failed";
let state: State = "off";
let stop = () => {};
const watchers = new Set<() => void>();
const become = (next: State) => {
  state = next;
  for (const w of watchers) w();
};
export const soundState = () => state;
export const watchSound = (w: () => void) => {
  watchers.add(w);
  return () => { watchers.delete(w); };
};

/** Phones and tablets cannot share sound. */
export const canListen = () => typeof navigator !== "undefined" && !!navigator.mediaDevices?.getDisplayMedia;

export function toggleSound() {
  if (state === "on") return stop();
  if (state !== "asking") void listen();
}

async function listen() {
  const context = new AudioContext();
  become("asking");
  let stream: MediaStream;
  try {
    // Stay on this page instead of jumping to the tab that plays.
    const controller = "CaptureController" in window ? new (window as any).CaptureController() : undefined;
    try { controller?.setFocusBehavior("no-focus-change"); } catch { /* older browsers */ }
    stream = await navigator.mediaDevices.getDisplayMedia({
      controller,
      // Browsers only share sound along with a picture, so ask for the smallest and drop it below.
      video: { displaySurface: "browser", width: 16, height: 16, frameRate: 1 },
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, suppressLocalAudioPlayback: false },
      // One tab or program only. The sound of the whole computer would bring in calls.
      systemAudio: "exclude", windowAudio: "window", monitorTypeSurfaces: "exclude", selfBrowserSurface: "exclude",
    } as DisplayMediaStreamOptions);
  } catch (e) {
    void context.close();
    // Closing the browser's dialog is an answer, not a failure.
    return become((e as Error).name === "NotAllowedError" ? "off" : "failed");
  }
  for (const t of stream.getVideoTracks()) t.stop();
  const [track] = stream.getAudioTracks();
  if (!track) {
    void context.close();
    return become("silent");
  }

  const analyser = new AnalyserNode(context, { fftSize: 2048, smoothingTimeConstant: 0 });
  const source = context.createMediaStreamSource(new MediaStream([track]));
  source.connect(analyser);
  void context.resume();
  const decibels = new Float32Array(analyser.frequencyBinCount);
  const spectrum = new Float32Array(analyser.frequencyBinCount);
  const ear = new Ear();
  let frame = 0, last = performance.now();
  const tick = (now: number) => {
    frame = requestAnimationFrame(tick);
    analyser.getFloatFrequencyData(decibels);
    for (let i = 0; i < decibels.length; i++) spectrum[i] = 10 ** (decibels[i]! / 20);
    ear.hear(spectrum, context.sampleRate / analyser.fftSize, Math.min(0.1, Math.max(0, now - last) / 1000));
    last = now;
  };
  stop = () => {
    cancelAnimationFrame(frame);
    track.stop();
    void context.close();
    sound = SILENCE;
    become("off");
  };
  // The browser's own "stop sharing", or the tab was closed.
  track.addEventListener("ended", () => stop());
  sound = ear.sound;
  frame = requestAnimationFrame(tick);
  become("on");
}
