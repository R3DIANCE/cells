import { useEffect } from "react";
import { Failure, PackageList } from "@/components/bits";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useApi } from "@/lib/api";
import { plural } from "@/lib/format";
import { navigate, useLocation } from "@/lib/router";
import { SORTS, type Facet, type SearchResult } from "@/shared/types";

const GROUPS = [
  { key: "category", title: "category" },
  { key: "cap", title: "can access" },
  { key: "status", title: "status" },
  { key: "source", title: "source" },
] as const;

const SORT_LABELS: Record<keyof typeof SORTS, string> = {
  relevance: "best match",
  popular: "popular",
  downloads: "most downloads",
  visits: "most visits",
  newest: "newest",
  updated: "recently updated",
  dependents: "most used",
  name: "name",
};

const CAP_LABELS: Record<string, string> = {
  None: "nothing", Unlimited: "no limit set", Fs: "files", Net: "network", Process: "processes", Env: "environment",
  Stdio: "standard I/O", Tty: "terminal", Clock: "clock", Random: "randomness", Db: "databases", Scheduler: "scheduler",
};
export const capLabel = (cap: string) => CAP_LABELS[cap] ?? cap;

function Filter({ group, facets, url }: { group: (typeof GROUPS)[number]; facets: Facet[]; url: URL }) {
  const on = url.searchParams.getAll(group.key);
  const toggle = (value: string, checked: boolean) => {
    const next = new URL(url);
    next.searchParams.delete("page");
    next.searchParams.delete(group.key);
    for (const v of checked ? [...on, value] : on.filter((x) => x !== value)) next.searchParams.append(group.key, v);
    navigate(next.pathname + next.search, { keepScroll: true });
  };
  return (
    <fieldset>
      <legend className="mb-2 text-faint">{group.title}</legend>
      {facets.map((f) => (
        <label key={f.value} className="group flex cursor-pointer items-center gap-3 py-1 text-[#c8c8c8] hover:text-white has-data-[state=checked]:text-white">
          <Checkbox checked={on.includes(f.value)} onCheckedChange={(c) => toggle(f.value, c === true)} />
          <span className="min-w-0 flex-1">{group.key === "cap" ? capLabel(f.value) : f.value}</span>
          <span className="text-faint">{f.count}</span>
        </label>
      ))}
    </fieldset>
  );
}

export function Packages() {
  const url = useLocation();
  const { data, error, retry } = useApi<SearchResult>(`/api/packages${url.search}`);
  const q = url.searchParams.get("q");
  const active = GROUPS.reduce((n, g) => n + url.searchParams.getAll(g.key).length, 0);
  useEffect(() => { document.title = q ? `${q} · Cells` : "Packages · Cells"; }, [q]);

  const href = (change: (p: URLSearchParams) => void) => {
    const next = new URL(url);
    change(next.searchParams);
    return next.pathname + next.search;
  };
  const clear = href((p) => GROUPS.forEach((g) => { p.delete(g.key); p.delete("page"); }));

  const filters = data && GROUPS
    .filter((g) => data.facets[g.key].length > 1 || url.searchParams.has(g.key))
    .map((g) => <Filter key={g.key} group={g} facets={data.facets[g.key]} url={url} />);

  return (
    <div className="band">
      <aside aria-label="Filters">
        <details className="lg:hidden">
          <summary className="cursor-pointer text-primary">filters{active > 0 && ` (${active})`}</summary>
          <div className="mt-5 grid gap-7 sm:grid-cols-2">{filters}</div>
        </details>
        <div className="hidden gap-8 lg:grid">{filters}</div>
      </aside>
      <section className="min-w-0" aria-busy={!data && !error}>
        <div className="mb-6 flex flex-wrap items-center justify-between gap-x-8 gap-y-3">
          <div className="flex flex-wrap items-baseline gap-x-5">
            <h1 className="head" aria-live="polite">{data ? plural(data.total, "package") : "packages"}</h1>
            {active > 0 && <a data-keep-scroll className="text-primary hover:text-white" href={clear}>clear filters</a>}
          </div>
          <Select
            value={data?.sort ?? "popular"}
            onValueChange={(v) => navigate(href((p) => { p.set("sort", v); p.delete("page"); }), { keepScroll: true })}
          >
            <SelectTrigger aria-label="Sort by" className="min-w-52 text-[15px]"><SelectValue /></SelectTrigger>
            <SelectContent align="end">
              {(Object.keys(SORTS) as (keyof typeof SORTS)[])
                .filter((s) => s !== "relevance" || q)
                .map((s) => <SelectItem key={s} value={s} className="text-[15px]">{SORT_LABELS[s]}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        {error ? <Failure message={error} retry={retry} /> : data && (
          data.total === 0 ? (
            <p className="text-muted-foreground">
              nothing matches{q && <> <strong className="text-white">{q}</strong></>}.{" "}
              <a className="text-primary hover:text-white" href="/packages">see every package</a>
            </p>
          ) : (
            <>
              <PackageList items={data.items} when={data.sort === "newest" ? "createdAt" : "updatedAt"} />
              {data.pages > 1 && (
                <nav aria-label="Pages" className="mt-9 flex flex-wrap gap-5">
                  {Array.from({ length: data.pages }, (_, i) => i + 1).map((n) =>
                    n === data.page
                      ? <span key={n} aria-current="page" className="stamp">{n}</span>
                      : <a key={n} className="px-[.5ch] text-muted-foreground hover:text-white" href={href((p) => p.set("page", String(n)))}>{n}</a>,
                  )}
                </nav>
              )}
            </>
          )
        )}
      </section>
    </div>
  );
}
