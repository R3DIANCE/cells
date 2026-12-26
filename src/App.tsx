import { useEffect } from "react";
import { Backdrop, InkFilters, Lockup, Out, Scrollbar, SearchBox } from "@/components/bits";
import { CategoryRail } from "@/components/categories";
import { SoundButton } from "@/components/sound";
import { startScrolling } from "@/lib/scroller";
import { interceptLinks, useLocation, to } from "@/lib/router";
import { TITLES } from "@/shared/seo";
import { Home } from "@/pages/Home";
import { Package } from "@/pages/Package";
import { Packages } from "@/pages/Packages";
import { Publish } from "@/pages/Publish";

function Nav() {
  return (
    <nav aria-label="Main" className="flex flex-wrap gap-x-3.5 gap-y-1 text-[12.5px] text-[#8f8f8f] sm:gap-x-5 sm:text-[14px] [&_a:hover]:text-white">
      <a href={to("/packages")}>packages</a>
      <a href={to("/publish")}>publish</a>
      <a href="https://blood-lang.org/">blood-lang.org</a>
      <SoundButton />
    </nav>
  );
}

function decode(id: string): string {
  try {
    return decodeURIComponent(id);
  } catch {
    return id;
  }
}

export function App() {
  const { pathname } = useLocation();
  useEffect(() => {
    document.addEventListener("click", interceptLinks);
    return () => document.removeEventListener("click", interceptLinks);
  }, []);
  useEffect(startScrolling, []);
  const home = pathname === "/";
  const id = pathname.startsWith("/p/") ? decode(pathname.slice(3)) : undefined;

  return (
    <>
      <Backdrop />
      <Scrollbar />
      <InkFilters />
      <header className={home ? "page" : "page bar"}>
        {home ? (
          <div className="flex justify-end pt-3"><Nav /></div>
        ) : (
          <div className="flex flex-wrap items-center gap-x-7 gap-y-3 pt-4 pb-1">
            <Lockup size={28} />
            <SearchBox className="order-last w-full lg:order-none lg:w-auto lg:flex-1" />
            <Nav />
          </div>
        )}
      </header>
      <main className="page">
        {home ? <Home />
          : pathname === "/packages" ? <Packages />
          : (
            <div className="band split">
              <CategoryRail id={id} />
              <div className="scroller min-w-0">
                {id !== undefined ? <Package id={id} /> : pathname === "/publish" ? <Publish /> : <NotFound />}
              </div>
            </div>
          )}
      </main>
      <footer className="page flex flex-wrap justify-between gap-x-8 gap-y-1 border-t py-2.5 text-[12.5px] text-faint">
        <span>
          built by <Out href="https://github.com/R3DIANCE">R3DIANCE</Out>. packages belong to their authors.
        </span>
        <span className="flex gap-5">
          <Out href="https://github.com/R3DIANCE/cells">index on GitHub</Out>
          <Out href="https://github.com/anomalyco/blood/blob/dev/docs/guide/packages.md">package docs</Out>
        </span>
      </footer>
    </>
  );
}

export function NotFound({ what = "page" }: { what?: string }) {
  useEffect(() => { document.title = TITLES.missing; }, []);
  return (
    <div className="pb-10">
      <h1 className="head">no such {what}</h1>
      <p className="mt-2 text-muted-foreground">
        <a className="text-primary hover:text-white" href={to("/packages")}>browse every package</a>
      </p>
    </div>
  );
}
