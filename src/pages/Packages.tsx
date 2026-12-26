import { useEffect, useMemo } from "react";
import { Failure, PackageList } from "@/components/bits";
import { Filters, GROUPS } from "@/components/filters";
import { AddYourOwn, Frame } from "@/components/frame";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useIndex } from "@/lib/api";
import { plural } from "@/lib/format";
import { navigate, useLocation, to } from "@/lib/router";
import { TITLES } from "@/shared/seo";
import { parseQuery, search } from "@/shared/search";
import { SORTS } from "@/shared/types";

export function Packages() {
  const url = useLocation();
  const { data: index, error, retry } = useIndex();
  const data = useMemo(() => index && search(index.packages, parseQuery(new URLSearchParams(url.search))), [index, url.search]);
  const q = url.searchParams.get("q");
  const active = GROUPS.reduce((n, g) => n + url.searchParams.getAll(g.key).length, 0);
  useEffect(() => { document.title = q ? `${q} · Cells` : TITLES.packages; }, [q]);

  const href = (change: (p: URLSearchParams) => void) => {
    const next = new URL(url);
    change(next.searchParams);
    return next.pathname + next.search;
  };
  const clear = href((p) => GROUPS.forEach((g) => p.delete(g.key)));

  return (
    <Frame below={<AddYourOwn />} side={<Filters facets={data?.facets} url={url} />}>
      <section className="pane flex-1" aria-busy={!data && !error}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-x-8 gap-y-3">
          <div className="flex flex-wrap items-baseline gap-x-5">
            <h1 className="head" aria-live="polite">{data ? plural(data.total, "package") : "packages"}</h1>
            {active > 0 && <a data-keep-scroll className="text-primary hover:text-white" href={to(clear)}>clear filters</a>}
          </div>
          <Select
            value={data?.sort ?? "popular"}
            onValueChange={(v) => navigate(href((p) => { p.set("sort", v); }), { keepScroll: true })}
          >
            <SelectTrigger aria-label="Sort by" className="min-w-52 text-[14px]"><SelectValue /></SelectTrigger>
            <SelectContent align="end">
              {(Object.keys(SORTS) as (keyof typeof SORTS)[])
                .filter((s) => s !== "relevance" || q)
                .map((s) => <SelectItem key={s} value={s} className="text-[14px]">{SORTS[s]}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        {error ? <Failure message={error} retry={retry} /> : data && (
          data.total === 0 ? (
            <p className="text-muted-foreground">
              nothing matches{q && <> <strong className="text-white">{q}</strong></>}.{" "}
              <a className="text-primary hover:text-white" href={to("/packages")}>see every package</a>
            </p>
          ) : (
            <PackageList key={url.search} items={data.items} when={data.sort === "newest" ? "createdAt" : "updatedAt"} />
          )
        )}
      </section>
    </Frame>
  );
}
