import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";
import { BANDS, canListen, sound, soundState, toggleSound, watchSound, type State } from "@/lib/sound";

const NOTES: Partial<Record<State, string>> = {
  asking: "pick the tab or window that plays your music, and keep “share audio” on.",
  silent: "that came without sound. try again and turn on “share audio”. if a window doesn't offer it, play the music in a browser tab.",
  failed: "this browser can't share sound. Chrome and Edge on a computer can.",
};

/** Four bars that follow the music. */
function Bars() {
  const bars = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let frame = 0;
    const tick = () => {
      frame = requestAnimationFrame(tick);
      [...bars.current!.children].forEach((b, i) => {
        const at = sound.bands[Math.floor(((i + 0.5) / 4) * BANDS * 0.8)]!;
        (b as HTMLElement).style.transform = `scaleY(${(sound.on ? 0.15 + at * 0.85 : [0.4, 0.8, 0.55, 0.3][i]!).toFixed(2)})`;
      });
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, []);
  return (
    <span ref={bars} className="flex h-[11px] items-end gap-[2px]" aria-hidden="true">
      {[0, 1, 2, 3].map((i) => <span key={i} className="h-full w-[2px] origin-bottom bg-primary" />)}
    </span>
  );
}

/** Lets the animations follow the music. */
export function SoundButton() {
  const state = useSyncExternalStore(watchSound, soundState, () => "off" as State);
  const [closed, setClosed] = useState(false);
  useEffect(() => {
    setClosed(false);
    if (state !== "silent" && state !== "failed") return;
    const t = setTimeout(() => setClosed(true), 9000);
    return () => clearTimeout(t);
  }, [state]);
  if (!canListen()) return null;
  const note = closed ? undefined : NOTES[state];
  return (
    <>
      <button
        type="button"
        aria-pressed={state === "on"}
        title="The animations follow music from one tab or window you pick. Nothing is recorded or sent."
        className={cn("inline-flex items-center gap-2 transition-colors hover:text-white", state === "on" && "text-white")}
        onClick={toggleSound}
      >
        <Bars />{state === "on" ? "stop music" : "sync music"}
      </button>
      <p role="status" className={cn("fixed bottom-5 left-1/2 z-50 w-max max-w-[min(92vw,540px)] -translate-x-1/2 border border-primary bg-secondary px-4 py-2.5 text-[13px] text-white", !note && "sr-only")}>{note}</p>
    </>
  );
}
