import { useEffect } from "react";
import { Backdrop, InkFilters, Lockup, Out, SearchBox } from "@/components/bits";
import { interceptLinks, useLocation, to } from "@/lib/router";
import { Cli } from "@/pages/Cli";
import { Home } from "@/pages/Home";
import { Package } from "@/pages/Package";
import { Packages } from "@/pages/Packages";
import { Publish } from "@/pages/Publish";

function Nav() {
  return (
    <nav aria-label="Main" className="flex flex-wrap gap-x-6 gap-y-1 text-[#8f8f8f] [&_a:hover]:text-white">
      <a href={to("/packages")}>packages</a>
      <a href={to("/cli")}>cells cli</a>
      <a href={to("/publish")}>publish</a>
      <a href="https://blood-lang.org/">blood-lang.org</a>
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
  const home = pathname === "/";

  return (
    <>
      <Backdrop />
      <InkFilters />
      <header className="page">
        {home ? (
          <div className="flex justify-end pt-6"><Nav /></div>
        ) : (
          <div className="flex flex-wrap items-center gap-x-10 gap-y-5 pt-8">
            <Lockup size={34} />
            <SearchBox className="order-last w-full lg:order-none lg:w-auto lg:flex-1" />
            <Nav />
          </div>
        )}
      </header>
      <main className="page">
        {home ? <Home />
          : pathname === "/packages" ? <Packages />
          : pathname === "/cli" ? <Cli />
          : pathname === "/publish" ? <Publish />
          : pathname.startsWith("/p/") ? <Package id={decode(pathname.slice(3))} />
          : <NotFound />}
      </main>
      <footer className="page flex flex-wrap justify-between gap-x-10 gap-y-3 pt-10 pb-14 text-faint">
        <span>
          built by <Out href="https://github.com/R3DIANCE">R3DIANCE</Out>. packages belong to their authors.
        </span>
        <span className="flex gap-6">
          <Out href="https://github.com/R3DIANCE/cells">index on GitHub</Out>
          <Out href="https://github.com/anomalyco/blood/blob/dev/docs/guide/packages.md">package docs</Out>
        </span>
      </footer>
    </>
  );
}

export function NotFound({ what = "page" }: { what?: string }) {
  useEffect(() => { document.title = "Not found · Cells"; }, []);
  return (
    <div className="py-20">
      <h1 className="head">no such {what}</h1>
      <p className="mt-4 text-muted-foreground">
        <a className="text-primary hover:text-white" href={to("/packages")}>browse every package</a>
      </p>
    </div>
  );
}
