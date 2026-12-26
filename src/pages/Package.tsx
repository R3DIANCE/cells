import { useEffect } from "react";
import { NotFound } from "@/App";
import { Command, Failure, Flags, Out, When } from "@/components/bits";
import { CategoryRail } from "@/components/categories";
import { Frame } from "@/components/frame";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useApi } from "@/lib/api";
import { bytes, date, plural } from "@/lib/format";
import { navigate, useLocation, to } from "@/lib/router";
import { packageTitle } from "@/shared/seo";
import type { PackageDetail, ResolvedDependency } from "@/shared/types";
import { capLabel } from "./Packages";

const TABS = ["readme", "versions", "dependencies", "dependents"] as const;

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-5 border-b py-1">
      <dt className="shrink-0 text-faint">{label}</dt>
      <dd className="min-w-0 text-right [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

function Deps({ title, items }: { title: string; items: ResolvedDependency[] }) {
  if (items.length === 0) return null;
  return (
    <section className="mb-5">
      <h2 className="mb-1 text-faint">{title}</h2>
      <ul>
        {items.map((d) => (
          <li key={d.name} className="border-b py-1.5">
            {d.id ? <a className="hover:text-destructive" href={to(`/p/${d.id}`)}>{d.id}</a>
              : d.url ? <Out href={d.url}>{d.name}</Out> : d.name}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Versions({ d }: { d: PackageDetail }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[700px] [&_:is(th,td)+:is(th,td)]:pl-5 text-left">
        <thead className="text-faint [&_th]:pb-1.5 [&_th]:font-normal">
          <tr><th>version</th><th>published</th><th>contents</th><th className="text-right">used by</th><th className="text-right">downloads</th><th className="text-right">size</th><th className="text-right">archive</th></tr>
        </thead>
        <tbody className="[&_td]:border-b [&_td]:py-1.5">
          {d.record.versions.map((v, i, all) => (
            <tr key={v.version}>
              <td>
                <a
                  className={`hover:text-destructive ${v.version === d.current.version ? "font-bold" : ""}`}
                  aria-current={v.version === d.current.version ? "true" : undefined}
                  href={to(`/p/${d.record.id}?v=${encodeURIComponent(v.version)}`)}
                >{v.version}</a>
                {v.version === d.summary.version && <Badge variant="outline" className="ml-3">latest</Badge>}
              </td>
              <td className="text-muted-foreground"><When iso={v.publishedAt} /></td>
              <td className="text-muted-foreground">{!v.changed ? "same as before" : i === all.length - 1 ? "first indexed" : <span className="text-white">changed</span>}</td>
              <td className="text-right">{plural(d.usage[v.version]?.uses ?? 0, "repo")}</td>
              <td className="text-right">{d.usage[v.version]?.downloads ?? 0}</td>
              <td className="text-right">{bytes(v.bytes)}</td>
              <td className="text-right">
                {d.usage[v.version]?.archive ? <a className="text-primary hover:text-white" href={d.usage[v.version]!.archive!}>.tar.gz</a> : <span className="text-faint">none</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Package({ id }: { id: string }) {
  const url = useLocation();
  const version = url.searchParams.get("v");
  const name = id.toLowerCase();
  const { data, error, status, retry } = useApi<PackageDetail>(
    to(`/data/p/${encodeURI(name)}${version ? `/${encodeURIComponent(version)}` : ""}.json`),
  );
  // While another package loads, the previous one must not be shown under the new address.
  const d = data && data.record.id === name && (!version || data.current.version === version) ? data : null;

  useEffect(() => { document.title = packageTitle(id); }, [id]);

  const page = (content: React.ReactNode, aside?: React.ReactNode) => (
    <Frame side={<CategoryRail id={id} />} aside={aside}><div className="scroller">{content}</div></Frame>
  );
  if (status === 404) return <NotFound what={version ? "version" : "package"} />;
  if (error) return page(<Failure message={error} retry={retry} />);
  if (!d) return page(<div className="min-h-svh" aria-busy="true" />);

  const { record, current, summary } = d;
  const wanted = url.searchParams.get("tab");
  const tab = TABS.find((t) => t === wanted) ?? "readme";
  const counts = { readme: null, versions: record.versions.length, dependencies: d.deps.length, dependents: d.dependents.length };

  const facts = (
    <>
      <Command lines={d.install} />
      <dl className="mt-3 grid gap-x-8 text-[13px] sm:max-lg:grid-cols-2">
        <Fact label="used by">{plural(summary.uses, "public repo")}</Fact>
        <Fact label="downloads">{summary.downloads.toLocaleString("en")}</Fact>
        <Fact label="published">{date(current.publishedAt)}</Fact>
        <Fact label="can access">
          {current.caps === null ? "no limit set" : current.caps.length === 0 ? "nothing" : current.caps.map(capLabel).join(", ")}
        </Fact>
        <Fact label="code">{current.ffi ? "links C" : "pure Blood"}</Fact>
        <Fact label="size">{bytes(current.bytes)}, {plural(current.files, "file")}</Fact>
        {record.license && <Fact label="license">{record.license}</Fact>}
        {record.category && (
          <Fact label="category"><a className="hover:text-destructive" href={to(`/packages?category=${encodeURIComponent(record.category)}`)}>{record.category}</a></Fact>
        )}
      </dl>
      <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1">
        <Out href={d.links.source}>source</Out>
        <Out href={d.links.manifest}>manifest</Out>
        {d.usage[current.version]?.archive && <a className="text-primary hover:text-white" href={d.usage[current.version]!.archive!}>download .tar.gz</a>}
      </p>
    </>
  );

  return page(
    <article className="pb-7">
      <header>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h1 className="font-head text-[26px] leading-tight [overflow-wrap:anywhere]">{record.id}</h1>
          <span className="text-faint">{current.version}</span>
          <Flags p={summary} />
        </div>
        <p className="mt-0.5 max-w-[72ch] text-muted-foreground">{record.description}</p>
        {record.unaudited && (
          <p className="mt-2 max-w-[72ch] text-muted-foreground">
            <span className="text-warning">unaudited.</span> this package contains or relies on unaudited cryptography or TLS. do not use it in production.
          </p>
        )}
        {record.removedIn && (
          <p className="mt-2 text-muted-foreground"><span className="text-warning">removed.</span> not included in {record.source} since {record.removedIn}.</p>
        )}
        {current.version !== summary.version && (
          <p className="mt-2 text-muted-foreground">
            you are looking at {current.version}. <a className="text-primary hover:text-white" href={to(`/p/${record.id}`)}>go to the latest, {summary.version}</a>
          </p>
        )}
      </header>

      <div className="mt-4 mb-5 frame:hidden">{facts}</div>
      <Tabs
        className="min-w-0 frame:mt-4"
        value={tab}
        onValueChange={(t) => {
          const next = new URL(url);
          if (t === "readme") next.searchParams.delete("tab");
          else next.searchParams.set("tab", t);
          navigate(next.pathname + next.search, { replace: true, keepScroll: true });
        }}
      >
        <TabsList aria-label="Package details">
          {TABS.map((t) => <TabsTrigger key={t} value={t}>{t}{counts[t] !== null && ` [${counts[t]}]`}</TabsTrigger>)}
        </TabsList>
        <TabsContent value="readme">
          {d.readmeHtml
            // Sanitised on the server: raw HTML is escaped and only http(s) links survive.
            ? <div className="prose" dangerouslySetInnerHTML={{ __html: d.readmeHtml }} />
            : <p className="text-muted-foreground">this package has no README. its <a className="text-primary hover:text-white" href={d.links.manifest}>manifest</a> may say more.</p>}
        </TabsContent>
        <TabsContent value="versions"><Versions d={d} /></TabsContent>
        <TabsContent value="dependencies">
          <Deps title="needed to use it" items={d.deps} />
          <Deps title="needed for its tests" items={d.testDeps} />
          {d.deps.length + d.testDeps.length === 0 && <p className="text-muted-foreground">no dependencies.</p>}
        </TabsContent>
        <TabsContent value="dependents">
          {d.dependents.length === 0 && <p className="text-muted-foreground">no indexed package depends on it yet.</p>}
          <ul>
            {d.dependents.map((x) => (
              <li key={x.id} className="border-b py-1.5">
                <a className="group" href={to(`/p/${x.id}`)}>
                  <span className="group-hover:text-destructive">{x.id}</span>
                  <span className="block text-muted-foreground">{x.description}</span>
                </a>
              </li>
            ))}
          </ul>
        </TabsContent>
      </Tabs>
    </article>,
    facts,
  );
}
