/** What scrolls. In a large window only the list or text does (`.scroller`), while the rest of the page stays in place. Elsewhere it is the whole page. */

/** The same condition as the `frame` variant in index.css. */
const frame = typeof matchMedia === "undefined" ? null : matchMedia("(min-width: 64rem) and (min-height: 38.75rem)");

/** The scrolling part inside the page, or null when the whole page scrolls. */
export const pane = () => (frame?.matches ? document.querySelector<HTMLElement>(".scroller") : null);

export const scroller = (): HTMLElement => pane() ?? document.documentElement;

/** Lets the wheel and the scrolling keys work anywhere on the page, not only over the part that scrolls. */
export function startScrolling(): () => void {
  const wheel = (e: WheelEvent) => {
    const to = pane();
    const from = e.target as Element;
    if (!to || e.defaultPrevented || e.ctrlKey || e.shiftKey || to.contains(from)) return;
    // A long list of filters scrolls by itself.
    const side = from.closest(".side");
    if (side && side.scrollHeight > side.clientHeight) return;
    to.scrollTop += e.deltaY * [1, 24, to.clientHeight][e.deltaMode]!;
  };
  const key = (e: KeyboardEvent) => {
    const to = pane();
    if (!to || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    const from = e.target as Element;
    const paging = e.key === "PageDown" || e.key === "PageUp";
    if (from !== document.body && !(paging && !to.contains(from) && !from.closest("[role=listbox]"))) return;
    const page = to.clientHeight * 0.9;
    const steps: Record<string, number> = {
      ArrowDown: 40, ArrowUp: -40, PageDown: page, PageUp: -page, " ": e.shiftKey ? -page : page, End: to.scrollHeight, Home: -to.scrollHeight,
    };
    const step = steps[e.key];
    if (step === undefined) return;
    e.preventDefault();
    to.scrollTop += step;
  };
  window.addEventListener("wheel", wheel, { passive: true });
  window.addEventListener("keydown", key);
  return () => {
    window.removeEventListener("wheel", wheel);
    window.removeEventListener("keydown", key);
  };
}
