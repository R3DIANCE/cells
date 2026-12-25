import { useEffect, useState } from "react";
import { Command, Failure, Lockup, Out, PackageList, SearchBox } from "@/components/bits";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useIndex } from "@/lib/api";
import { ago, plural } from "@/lib/format";
import { to } from "@/lib/router";
import { TITLES } from "@/shared/seo";
import { parseQuery, search } from "@/shared/search";

const LISTS = ["popular", "downloads", "newest", "updated"] as const;
type List = (typeof LISTS)[number];

function Top({ sort }: { sort: List }) {
  const { data: index, error, retry } = useIndex();
  if (error) return <Failure message={error} retry={retry} />;
  if (!index) return <div className="min-h-[500px]" aria-busy="true" />;
  const data = search(index.packages, parseQuery(new URLSearchParams({ sort })));
  return (
    <>
      <PackageList items={data.items.slice(0, 8)} when={sort === "newest" ? "createdAt" : "updatedAt"} />
      <p className="mt-3"><a className="text-primary hover:text-white" href={to(`/packages?sort=${sort}`)}>all {data.total} packages</a></p>
    </>
  );
}

/** Installs Blood and puts it on PATH, see src/install.ps1. */
const INSTALL = "irm https://r3diance.github.io/cells/install.ps1 | iex";

/** How to get Blood and add a package, beside the logo. */
function AddBox() {
  return (
    <section aria-labelledby="add-box" className="add-box">
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-2">
        <h2 id="add-box" className="font-head text-[17px] leading-tight text-white">install blood</h2>
        <a className="bg-primary px-2.5 py-0.5 text-[13px] font-bold text-[#0a0a0a] transition-colors hover:bg-[#f23652]" href="https://blood-lang.org/">other systems</a>
      </div>
      <div className="mt-2.5"><Command compact lines={[INSTALL]} /></div>
      <p className="mt-2 flex flex-wrap justify-between gap-x-5 text-[13px] text-muted-foreground">
        <span>paste it into PowerShell. it adds blood to your PATH</span>
        <Out href="https://github.com/anomalyco/blood/blob/dev/docs/guide/packages.md">all commands</Out>
      </p>
      <h2 className="mt-3 font-head text-[17px] leading-tight text-white">add a package</h2>
      <div className="mt-2"><Command compact lines={["blood pkg add csv"]} /></div>
    </section>
  );
}

export function Home() {
  const [list, setList] = useState<List>("popular");
  const { data: index } = useIndex();
  const categories = Map.groupBy(index?.packages ?? [], (p) => p.category ?? "Other");
  useEffect(() => { document.title = TITLES.home; }, []);

  return (
    <>
      <section className="pt-4 pb-5">
        <div className="grid items-center gap-x-8 gap-y-5 lg:grid-cols-[minmax(0,1fr)_390px] xl:grid-cols-[minmax(0,1fr)_520px]">
          <div className="min-w-0">
            <Lockup size={50} />
            <h1 className="sr-only">Cells: packages for Blood</h1>
            <p className="mt-4 max-w-[68ch] leading-[1.7]">
              <a className="stamp" href={to("/packages")}>{index ? plural(index.packages.length, "package") : "packages"}</a> for the Blood language.<br />
              every version comes from a <a className="stamp" href={to("/publish")}>Git tag</a>.<br />
              each one lists <a className="stamp" href={to("/packages?cap=None")}>what it can access</a> before you add it.
            </p>
          </div>
          <AddBox />
        </div>
        <SearchBox className="mx-auto mt-5 max-w-[810px]" />
      </section>

      <section className="band">
        <div className="rail">
          <h2 className="head">packages</h2>
          <p className="text-muted-foreground">
            popular ranks by use{index?.capturedAt && <>: how many of {index.lockfiles.toLocaleString("en")} public
            lockfiles on GitHub include a package. counted {ago(index.capturedAt)}</>}.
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
        <ul className="grid gap-x-8 sm:grid-cols-2 xl:grid-cols-3">
          {[...categories].sort((a, b) => b[1].length - a[1].length).map(([name, items]) => (
            <li key={name}>
              <a className="flex justify-between gap-5 border-b py-1.5 transition-colors hover:border-primary" href={to(`/packages?category=${encodeURIComponent(name)}`)}>
                <span>{name}</span><span className="text-faint">{items.length}</span>
              </a>
            </li>
          ))}
        </ul>
      </section>

      <section className="band">
        <div className="rail">
          <h2 className="head">add your own</h2>
          <p className="text-muted-foreground">tag a release, then register the repository once. new tags are picked up every hour.</p>
          <a className="text-primary hover:text-white" href={to("/publish")}>how to publish</a>
        </div>
        <div className="max-w-[810px]"><Command lines={["git tag v0.1.0 && git push --tags"]} /></div>
      </section>
    </>
  );
}
