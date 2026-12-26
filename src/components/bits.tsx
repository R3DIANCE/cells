import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { startCell } from "@/lib/cell";
import { ago, count, date, plural } from "@/lib/format";
import { startBackdrop } from "@/lib/backdrop";
import { startScrollbar } from "@/lib/scrollbar";
import { cn } from "@/lib/utils";
import { left, navigate, useLocation, to } from "@/lib/router";
import { pane } from "@/lib/scroller";
import type { PackageSummary } from "@/shared/types";

/** Displacement filters behind the rough ink edges. */
export function InkFilters() {
  const stamps = [7, 19, 31];
  return (
    <svg width="0" height="0" className="absolute" aria-hidden="true">
      <filter id="ink" x="-6%" y="-6%" width="112%" height="112%" colorInterpolationFilters="sRGB">
        <feTurbulence type="fractalNoise" baseFrequency="0.025 0.0325" numOctaves="2" seed="3" result="n" />
        <feDisplacementMap in="SourceGraphic" in2="n" scale="2.4" xChannelSelector="R" yChannelSelector="G" />
      </filter>
      {stamps.map((seed, i) => (
        <filter key={seed} id={`stamp-${i + 1}`} x="-12%" y="-25%" width="124%" height="150%" colorInterpolationFilters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency="0.055 0.085" numOctaves="2" seed={seed} result="n" />
          <feDisplacementMap in="SourceGraphic" in2="n" scale="3.4" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      ))}
    </svg>
  );
}

/** The helix and cells behind every page. */
export function Backdrop() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => startBackdrop(canvas.current!), []);
  return <canvas ref={canvas} className="backdrop" aria-hidden="true" />;
}

/** For the pointer only: keys, wheel and touch scroll the page as always. */
export function Scrollbar() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => startScrollbar(canvas.current!), []);
  return <canvas ref={canvas} className="scrollbar" aria-hidden="true" />;
}

export function Lockup({ size }: { size: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const word = useRef<HTMLSpanElement>(null);
  const cell = useRef<ReturnType<typeof startCell>>(null);
  useEffect(() => {
    cell.current = startCell(canvas.current!, size, (swell) => {
      word.current!.style.transform = swell > 0.01 ? `scale(${1 + 0.02 * swell})` : "";
    });
    return () => cell.current?.stop();
  }, [size]);
  return (
    <a
      href={to("/")}
      className="lockup"
      style={{ "--cap": `${size}px` } as React.CSSProperties}
      aria-label="Cells home"
      onPointerDown={() => cell.current?.kick()}
    >
      <span className="mark" aria-hidden="true"><canvas ref={canvas} /></span>
      <span className="word" ref={word} aria-hidden="true">CELLS</span>
    </a>
  );
}

export function Out({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a className="out" href={href} rel="noopener">
      {children}
      <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
        <path d="M2.25 9.75 9.5 2.5M4.25 2.25h5.5v5.5" />
      </svg>
    </a>
  );
}

/** Command that copies itself when clicked. `compact` is plain text after a prompt. */
export function Command({ lines, compact = false }: { lines: string[]; compact?: boolean }) {
  const [state, setState] = useState<"copy" | "copied" | "failed">("copy");
  useEffect(() => {
    if (state === "copy") return;
    const t = setTimeout(() => setState("copy"), 1600);
    return () => clearTimeout(t);
  }, [state]);
  return (
    <button
      type="button"
      aria-label={`Copy: ${lines.join(" && ")}`}
      className={cn("group flex w-full justify-between text-left transition-colors", compact ? "items-baseline gap-3 text-[#c8c8c8] hover:text-white" : "items-end gap-5 bg-secondary px-4 py-2.5 hover:bg-accent")}
      onClick={() => navigator.clipboard.writeText(lines.join("\n")).then(() => setState("copied"), () => setState("failed"))}
    >
      <span className="min-w-0">
        {lines.map((l) => (
          <span key={l} className={cn("block [overflow-wrap:anywhere]", compact && "relative pl-[2ch]")}>
            {compact && <span className="absolute left-0 text-primary" aria-hidden="true">&gt;</span>}
            {/* Long addresses break after a slash. */}
            {l.split(/(?<=\/)(?!\/)/).map((part, i) => <Fragment key={i}>{i > 0 && <wbr />}{part}</Fragment>)}
          </span>
        ))}
      </span>
      <span aria-live="polite" className="shrink-0 text-faint group-hover:text-white">{state}</span>
    </button>
  );
}

/** Set when a search leads to the package list, which has a box of its own. */
let keepFocus = false;

export function SearchBox({ className }: { className?: string }) {
  const url = useLocation();
  const input = useRef<HTMLInputElement>(null);
  const onList = url.pathname === "/packages";
  const [value, setValue] = useState(onList ? (url.searchParams.get("q") ?? "") : "");
  const [seen, setSeen] = useState(url.href);
  if (seen !== url.href) {
    // Follow back, forward and "clear", but leave the text alone while it is being typed.
    setSeen(url.href);
    const q = onList ? (url.searchParams.get("q") ?? "") : "";
    if (q !== value.trim()) setValue(q);
  }

  useEffect(() => {
    if (keepFocus) input.current?.focus();
    keepFocus = false;
    const focus = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || (e.target as Element).closest("input, textarea, [role=listbox]")) return;
      e.preventDefault();
      input.current?.focus();
    };
    window.addEventListener("keydown", focus);
    return () => window.removeEventListener("keydown", focus);
  }, []);

  const go = (q: string, replace: boolean) => {
    const next = new URL(onList ? url.href : "/packages", location.origin);
    if (q.trim()) next.searchParams.set("q", q.trim());
    else next.searchParams.delete("q");
    keepFocus = !onList;
    navigate(next.pathname + next.search, { replace, keepScroll: replace });
  };

  return (
    <form role="search" className={className} onSubmit={(e) => { e.preventDefault(); go(value, onList); }}>
      <label className="flex items-center gap-3 bg-secondary px-4 py-2 outline-2 outline-transparent transition-colors focus-within:outline-primary">
        <span className="text-primary" aria-hidden="true">&gt;</span>
        <input
          ref={input}
          type="search"
          name="q"
          autoComplete="off"
          spellCheck={false}
          maxLength={200}
          aria-label="Search packages"
          placeholder="search packages"
          className="w-full min-w-0 bg-transparent outline-none placeholder:text-faint [&::-webkit-search-cancel-button]:hidden"
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            if (onList) go(e.target.value, true);
          }}
        />
        <kbd className="hidden font-sans text-faint sm:block" aria-hidden="true">/</kbd>
      </label>
    </form>
  );
}

export function Flags({ p }: { p: Pick<PackageSummary, "official" | "early" | "unaudited" | "source"> }) {
  return (
    <>
      {!p.official && <Badge variant="outline">community</Badge>}
      {p.early && <Badge variant="outline" className="text-muted-foreground">early</Badge>}
      {p.unaudited && <Badge variant="outline" className="border-primary/60 text-warning">unaudited</Badge>}
    </>
  );
}

export function When({ iso }: { iso: string }) {
  return <time dateTime={iso} title={date(iso)}>{ago(iso)}</time>;
}

/** Packages added to a list at a time. */
const BATCH = 25;

/**
 * Grows while it is scrolled. The headings stay in place where only the list scrolls.
 * Give it a `key` that changes with its contents, so that it starts again at the top.
 */
export function PackageList({ items, when = "updatedAt" }: { items: PackageSummary[]; when?: "updatedAt" | "createdAt" }) {
  // Going back finds the list as long as it was.
  const [shown, setShown] = useState(() => Math.max(BATCH, left()?.shown ?? 0));
  const end = useRef<HTMLDivElement>(null);
  const more = shown < items.length;
  useLayoutEffect(() => { pane()?.scrollTo(0, 0); }, []);
  useEffect(() => {
    if (!more) return;
    const watch = new IntersectionObserver(
      ([entry]) => { if (entry!.isIntersecting) setShown(shown + BATCH); },
      { root: pane(), rootMargin: "0px 0px 800px" },
    );
    watch.observe(end.current!);
    return () => watch.disconnect();
  }, [shown, more]);
  return (
    <>
      <div className="cols pb-1.5 text-faint" aria-hidden="true">
        <span>package</span>
        <span className="hidden text-right @[600px]:block">used by</span>
        <span className="hidden text-right @[600px]:block">downloads</span>
        <span className="text-right">{when === "updatedAt" ? "updated" : "added"}</span>
      </div>
      <div className="scroller">
      <ul className="packages">
        {items.slice(0, shown).map((p) => (
          <li key={p.id}>
            <a href={to(`/p/${p.id}`)} className="cols group -mx-3 px-3 py-1.5 transition-colors hover:bg-secondary">
              <span className="min-w-0">
                <span className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                  <span className="font-bold [overflow-wrap:anywhere] group-hover:text-destructive">{p.id}</span>
                  <span className="text-faint">{p.version}</span>
                  <Flags p={p} />
                </span>
                <span className="line-clamp-2 text-muted-foreground">{p.description}</span>
              </span>
              <span className="hidden text-right @[600px]:block"><span className="sr-only">used by </span>{plural(p.uses, "repo")}</span>
              <span className="hidden text-right @[600px]:block"><span className="sr-only">downloads </span>{count(p.downloads)}</span>
              <span className="text-right text-muted-foreground"><When iso={p[when]} /></span>
            </a>
          </li>
        ))}
      </ul>
      {more && <div ref={end} className="h-px" />}
      </div>
    </>
  );
}

export function Failure({ message, retry }: { message: string; retry: () => void }) {
  return (
    <p role="alert" className="text-muted-foreground">
      {message}. <button type="button" className="text-primary hover:text-white" onClick={retry}>try again</button>
    </p>
  );
}
