import { useSyncExternalStore } from "react";

/** Path the site is served under, such as `/cells`. Filled in by build.ts. */
const base = document.querySelector<HTMLMetaElement>('meta[name="base"]')?.content ?? "";

/** Address of a page or data file, given its path inside the site. */
export const to = (path: string) => base + path;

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

/** Current address with the path inside the site, updated on navigation. */
export function useLocation(): URL {
  const href = useSyncExternalStore(subscribe, () => location.href.split("#")[0]!);
  const url = new URL(href);
  url.pathname = url.pathname.slice(base.length) || "/";
  return url;
}

/** Goes to a path inside the site. */
export function navigate(path: string, options: { replace?: boolean; keepScroll?: boolean } = {}): void {
  if (options.replace) history.replaceState(null, "", to(path));
  else history.pushState(null, "", to(path));
  notify();
  if (options.keepScroll) return;
  window.scrollTo(0, 0);
  // The section exists once the new page has rendered.
  const section = location.hash.slice(1);
  if (section) setTimeout(() => document.getElementById(section)?.scrollIntoView());
}

/** Turns plain clicks on same-site links into client-side navigation, including links inside READMEs. */
export function interceptLinks(event: MouseEvent): void {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const link = (event.target as Element).closest?.("a[href]") as HTMLAnchorElement | null;
  if (!link || link.target || link.hasAttribute("download") || link.origin !== location.origin) return;
  if (!`${link.pathname}/`.startsWith(`${base}/`) || link.getAttribute("href")!.startsWith("#")) return;
  event.preventDefault();
  navigate((link.pathname.slice(base.length) || "/") + link.search + link.hash, { keepScroll: link.dataset.keepScroll !== undefined });
}
