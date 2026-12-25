import { useSyncExternalStore } from "react";

const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  window.addEventListener("popstate", notify);
  return () => {
    listeners.delete(l);
    if (listeners.size === 0) window.removeEventListener("popstate", notify);
  };
};

/** Current path and query string, updated on navigation. */
export function useLocation(): URL {
  const href = useSyncExternalStore(subscribe, () => location.href.split("#")[0]!);
  return new URL(href);
}

export function navigate(to: string, options: { replace?: boolean; keepScroll?: boolean } = {}): void {
  if (options.replace) history.replaceState(null, "", to);
  else history.pushState(null, "", to);
  notify();
  if (!options.keepScroll) window.scrollTo(0, 0);
}

/** Turns plain clicks on same-site links into client-side navigation, including links inside READMEs. */
export function interceptLinks(event: MouseEvent): void {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const link = (event.target as Element).closest?.("a[href]") as HTMLAnchorElement | null;
  if (!link || link.target || link.hasAttribute("download") || link.origin !== location.origin) return;
  if (link.pathname.startsWith("/api/") || link.getAttribute("href")!.startsWith("#")) return;
  event.preventDefault();
  navigate(link.href, { keepScroll: link.dataset.keepScroll !== undefined });
}
