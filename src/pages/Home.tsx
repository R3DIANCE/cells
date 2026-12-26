import { useEffect, useMemo } from "react";
import { Failure, PackageList } from "@/components/bits";
import { Filters, GROUPS } from "@/components/filters";
import { AddYourOwn, Frame } from "@/components/frame";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useIndex } from "@/lib/api";
import { ago, plural } from "@/lib/format";
import { navigate, to, useLocation } from "@/lib/router";
import { TITLES } from "@/shared/seo";
import { parseQuery, search } from "@/shared/search";
import type { SiteIndex } from "@/shared/types";

const LISTS = { popular: "popular", downloads: "downloads", newest: "newest", updated: "updated", name: "name" };

/** What "popular" means, on one line at any width. */
function Counted({ index }: { index: SiteIndex | null }) {
  return index?.capturedAt && (
    <>
      popular ranks by use in {index.lockfiles.toLocaleString("en")} <span className="@max-[570px]:hidden">public </span>lockfiles
      <span className="@max-[570px]:hidden"> on GitHub</span><span className="@max-[345px]:hidden"> · <span className="@max-[570px]:hidden">counted </span>{ago(index.capturedAt)}</span>
    </>
  );
}

/** Every package. The address holds the search, the filters and the order. */
export function Home() {
  const url = useLocation();
  const { data: index, error, retry } = useIndex();
  const data = useMemo(() => index && search(index.packages, parseQuery(new URLSearchParams(url.search))), [index, url.search]);
  const q = url.searchParams.get("q")?.trim();
  const narrowed = !!q || GROUPS.some((g) => url.searchParams.has(g.key));
  useEffect(() => { document.title = q ? `${q} · Cells` : TITLES.home; }, [q]);

  const usual = q ? "relevance" : "popular";
  const lists = Object.entries(q ? { relevance: "best match", ...LISTS } : LISTS);
  const order = (list: string) => {
    const next = new URL(url);
    if (list === usual) next.searchParams.delete("sort");
    else next.searchParams.set("sort", list);
    navigate(next.pathname + next.search, { replace: true, keepScroll: true });
  };
  const sort = data?.sort ?? usual;
  const tab = lists.some(([l]) => l === sort) ? sort : "popular";

  return (
    <Frame
      home
      side={<Filters facets={data?.facets} url={url} />}
      note={(
        <div className="@container">
          <p aria-live="polite" className="min-h-[18px] text-center text-[11px] leading-[18px] whitespace-nowrap text-faint @[570px]:text-[12px]">
            {narrowed && data
              ? <><span className="text-white">{plural(data.total, "package")}</span> found · <a className="text-primary hover:text-white" href={to("/")}>show all</a></>
              : <Counted index={index} />}
          </p>
        </div>
      )}
      below={<AddYourOwn />}
    >
      <h1 className="sr-only">Cells: packages for Blood</h1>
      <Tabs className="pane flex-1" value={tab} onValueChange={order}>
        <TabsList aria-label="Order" className="gap-4 sm:gap-5">
          {lists.map(([l, label]) => <TabsTrigger key={l} value={l}>{label}</TabsTrigger>)}
        </TabsList>
        <TabsContent value={tab} className="pane flex-1 pt-2.5">
          {error ? <Failure message={error} retry={retry} />
            : !data ? <div className="min-h-[500px]" aria-busy="true" />
            : data.total === 0 ? <p className="text-muted-foreground">nothing matches{q && <> <strong className="text-white">{q}</strong></>}.</p>
            : <PackageList key={url.search} items={data.items} when={data.sort === "newest" ? "createdAt" : "updatedAt"} />}
        </TabsContent>
      </Tabs>
    </Frame>
  );
}
