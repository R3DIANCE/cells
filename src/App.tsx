import { useEffect } from "react";
import { Backdrop, InkFilters, Scrollbar } from "@/components/bits";
import { CategoryRail } from "@/components/categories";
import { Footer, Frame } from "@/components/frame";
import { interceptLinks, useLocation, to } from "@/lib/router";
import { startScrolling } from "@/lib/scroller";
import { TITLES } from "@/shared/seo";
import { Home } from "@/pages/Home";
import { Package } from "@/pages/Package";
import { Packages } from "@/pages/Packages";
import { Publish } from "@/pages/Publish";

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

  return (
    <>
      <Backdrop />
      <Scrollbar />
      <InkFilters />
      {pathname === "/" ? <Home />
        : pathname === "/packages" ? <Packages />
        : pathname === "/publish" ? <Publish />
        : pathname.startsWith("/p/") ? <Package id={decode(pathname.slice(3))} />
        : <NotFound />}
      <Footer />
    </>
  );
}

export function NotFound({ what = "page" }: { what?: string }) {
  useEffect(() => { document.title = TITLES.missing; }, []);
  return (
    <Frame side={<CategoryRail />}>
      <div className="scroller">
        <h1 className="head">no such {what}</h1>
        <p className="mt-2 text-muted-foreground">
          <a className="text-primary hover:text-white" href={to("/packages")}>browse every package</a>
        </p>
      </div>
    </Frame>
  );
}
