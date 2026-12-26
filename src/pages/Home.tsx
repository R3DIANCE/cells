import { useEffect, useMemo, useState } from "react";
import { Failure, PackageList } from "@/components/bits";
import { CategoryRail } from "@/components/categories";
import { AddYourOwn, Frame } from "@/components/frame";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useIndex } from "@/lib/api";
import { ago, plural } from "@/lib/format";
import { to } from "@/lib/router";
import { TITLES } from "@/shared/seo";
import { parseQuery, search } from "@/shared/search";
import type { SiteIndex } from "@/shared/types";

const LISTS = ["popular", "downloads", "newest", "updated"] as const;
type List = (typeof LISTS)[number];

function Top({ sort }: { sort: List }) {
  const { data: index, error, retry } = useIndex();
  const items = useMemo(() => index && search(index.packages, parseQuery(new URLSearchParams({ sort }))).items, [index, sort]);
  if (error) return <Failure message={error} retry={retry} />;
  if (!items) return <div className="min-h-[500px]" aria-busy="true" />;
  return <PackageList items={items} when={sort === "newest" ? "createdAt" : "updatedAt"} />;
}

/** What "popular" means, on one line at any width. */
function Counted({ index }: { index: SiteIndex | null }) {
  return (
    <div className="@container">
      <p className="min-h-[18px] text-center text-[11px] leading-[18px] whitespace-nowrap text-faint @[570px]:text-[12px]">
        {index?.capturedAt && (
          <>
            popular ranks by use in {index.lockfiles.toLocaleString("en")} <span className="@max-[570px]:hidden">public </span>lockfiles
            <span className="@max-[570px]:hidden"> on GitHub</span><span className="@max-[345px]:hidden"> · <span className="@max-[570px]:hidden">counted </span>{ago(index.capturedAt)}</span>
          </>
        )}
      </p>
    </div>
  );
}

export function Home() {
  const [list, setList] = useState<List>("popular");
  const { data: index } = useIndex();
  useEffect(() => { document.title = TITLES.home; }, []);

  return (
    <Frame
      intro={(
        <>
          <h1 className="sr-only">Cells: packages for Blood</h1>
          <p className="text-[13px] leading-[1.75] [&>span]:block">
            <span><a className="stamp" href={to("/packages")}>{index ? plural(index.packages.length, "package") : "packages"}</a> for Blood.</span>
            <span>each version is a <a className="stamp" href={to("/publish")}>Git tag</a>.</span>
            <span>see <a className="stamp" href={to("/packages?cap=None")}>what they can access</a>.</span>
          </p>
        </>
      )}
      side={<CategoryRail />}
      note={<Counted index={index} />}
      below={<AddYourOwn />}
    >
      <Tabs className="pane flex-1" value={list} onValueChange={(v) => setList(v as List)}>
        <TabsList aria-label="Package lists">
          {LISTS.map((l) => <TabsTrigger key={l} value={l}>{l}</TabsTrigger>)}
        </TabsList>
        <TabsContent value={list} className="pane flex-1 pt-2.5"><Top key={list} sort={list} /></TabsContent>
      </Tabs>
    </Frame>
  );
}
