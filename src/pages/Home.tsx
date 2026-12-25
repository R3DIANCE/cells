import { useEffect, useState } from "react";
import { Command, Failure, Lockup, PackageList, SearchBox } from "@/components/bits";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useApi } from "@/lib/api";
import { plural } from "@/lib/format";
import type { RegistryStats, SearchResult } from "@/shared/types";

const LISTS = ["popular", "newest", "updated", "downloads", "visits"] as const;
type List = (typeof LISTS)[number];

function Top({ sort }: { sort: List }) {
  const { data, error, retry } = useApi<SearchResult>(`/api/packages?sort=${sort}`);
  if (error) return <Failure message={error} retry={retry} />;
  if (!data) return <div className="min-h-[640px]" aria-busy="true" />;
  return (
    <>
      <PackageList items={data.items.slice(0, 8)} when={sort === "newest" ? "createdAt" : "updatedAt"} />
      <p className="mt-6"><a className="text-primary hover:text-white" href={`/packages?sort=${sort}`}>all {data.total} packages</a></p>
    </>
  );
}

export function Home() {
  const [list, setList] = useState<List>("popular");
  const { data: stats } = useApi<RegistryStats>("/api/stats");
  useEffect(() => { document.title = "Cells: packages for Blood"; }, []);

  return (
    <>
      <section className="pt-14 pb-10">
        <Lockup size={64} />
        <h1 className="sr-only">Cells: packages for Blood</h1>
        <p className="mt-10 max-w-[68ch] leading-[1.75]">
          <a className="stamp" href="/packages">{stats ? plural(stats.packages, "package") : "packages"}</a> for the Blood language.<br />
          every version comes from a <a className="stamp" href="/publish">Git tag</a>.<br />
          each one lists <a className="stamp" href="/packages?cap=None">what it can access</a> before you add it.
        </p>
        <SearchBox className="mt-8 max-w-[810px]" />
      </section>

      <section className="band">
        <div className="rail">
          <h2 className="head">packages</h2>
          <p className="text-muted-foreground">
            popular ranks by downloads and visits over the last 30 days, then by how many packages depend on it.
          </p>
        </div>
        <Tabs value={list} onValueChange={(v) => setList(v as List)}>
          <TabsList aria-label="Package lists">
            {LISTS.map((l) => <TabsTrigger key={l} value={l}>{l}</TabsTrigger>)}
          </TabsList>
          <TabsContent value={list}><Top key={list} sort={list} /></TabsContent>
        </Tabs>
      </section>

      <section className="band">
        <div className="rail">
          <h2 className="head">categories</h2>
          <p className="text-muted-foreground">taken from Blood's own package list.</p>
        </div>
        <ul className="grid gap-x-14 sm:grid-cols-2">
          {stats?.categories.toSorted((a, b) => b.count - a.count).map((c) => (
            <li key={c.value}>
              <a className="flex justify-between gap-6 border-b py-3 transition-colors hover:border-primary" href={`/packages?category=${encodeURIComponent(c.value)}`}>
                <span>{c.value}</span><span className="text-faint">{c.count}</span>
              </a>
            </li>
          ))}
        </ul>
      </section>

      <section className="band">
        <div className="rail">
          <h2 className="head">add your own</h2>
          <p className="text-muted-foreground">tag a release, then register the repository once. new tags are picked up every hour.</p>
          <a className="text-primary hover:text-white" href="/publish">how to publish</a>
        </div>
        <div className="max-w-[810px]"><Command lines={["git tag v0.1.0 && git push --tags"]} /></div>
      </section>
    </>
  );
}
