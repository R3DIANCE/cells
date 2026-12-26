import { CheckIcon } from "lucide-react";
import { useMemo } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { useIndex } from "@/lib/api";
import { navigate, to } from "@/lib/router";
import { FILTERS, parseQuery, search } from "@/shared/search";
import type { Facet, SearchResult } from "@/shared/types";

export const GROUPS = [
  { key: "category", title: "category" },
  { key: "cap", title: "can access" },
  { key: "status", title: "status" },
  { key: "source", title: "source" },
] as const;
type Group = (typeof GROUPS)[number];

const CAP_LABELS: Record<string, string> = {
  None: "nothing", Unlimited: "no limit set", Fs: "files", Net: "network", Process: "processes", Env: "environment",
  Stdio: "standard I/O", Tty: "terminal", Clock: "clock", Random: "randomness", Db: "databases", Scheduler: "scheduler",
};
export const capLabel = (cap: string) => CAP_LABELS[cap] ?? cap;

/** A line of a group: a box, a name and a number of packages. */
const OPTION = "group flex cursor-pointer items-center gap-2 py-[3px] text-[12px] leading-[18px] whitespace-nowrap text-[#c8c8c8] transition-colors hover:text-white";
const TITLE = "mb-1 text-[12px] text-faint";

function Name({ group, facet }: { group: Group; facet: Facet }) {
  return (
    <>
      <span className="min-w-0 flex-1 truncate">{group.key === "cap" ? capLabel(facet.value) : facet.value}</span>
      <span className="text-faint">{facet.count}</span>
    </>
  );
}

/** All groups in large windows. In small ones they open on a click, where `chosen` says what is ticked. */
function Panel({ facets, chosen, children }: { facets?: SearchResult["facets"]; chosen?: React.ReactNode; children: (group: Group, facets: Facet[]) => React.ReactNode }) {
  const groups = facets && GROUPS.map((g) => children(g, facets[g.key]));
  return (
    <section aria-label="Filters">
      <details className="frame:hidden">
        <summary className="cursor-pointer text-primary">filters{chosen && <span className="text-faint"> · {chosen}</span>}</summary>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">{groups}</div>
      </details>
      <div className="hidden gap-4 frame:grid">{groups}</div>
    </section>
  );
}

/** Narrows down the package list at `url`. */
export function Filters({ facets, url }: { facets?: SearchResult["facets"]; url: URL }) {
  const active = GROUPS.reduce((n, g) => n + url.searchParams.getAll(g.key).length, 0);
  return (
    <Panel facets={facets} chosen={active > 0 && active}>
      {(group, values) => {
        const on = url.searchParams.getAll(group.key);
        if (values.length < 2 && on.length === 0) return null;
        const toggle = (value: string, checked: boolean) => {
          const next = new URL(url);
          next.searchParams.delete(group.key);
          for (const v of checked ? [...on, value] : on.filter((x) => x !== value)) next.searchParams.append(group.key, v);
          navigate(next.pathname + next.search, { keepScroll: true });
        };
        return (
          <fieldset key={group.key} className="min-w-0">
            <legend className={TITLE}>{group.title}</legend>
            {values.map((f) => (
              <label key={f.value} className={`${OPTION} has-data-[state=checked]:text-white`}>
                <Checkbox className="size-3.5 [&_svg]:size-3" checked={on.includes(f.value)} onCheckedChange={(c) => toggle(f.value, c === true)} />
                <Name group={group} facet={f} />
              </label>
            ))}
          </fieldset>
        );
      }}
    </Panel>
  );
}

/** The same filters on every other page, where each leads to the package list. `id` ticks what applies to that package. */
export function FilterLinks({ id }: { id?: string }) {
  const { data: index } = useIndex();
  const facets = useMemo(() => index?.packages && search(index.packages, parseQuery(new URLSearchParams())).facets, [index]);
  const own = index?.packages.find((p) => p.id === id?.toLowerCase());
  return (
    <Panel facets={facets} chosen={own && (own.category ?? "Other")}>
      {(group, values) => {
        const ticked = own ? FILTERS[group.key](own) : [];
        return (
          <div key={group.key} className="min-w-0">
            <h2 className={TITLE}>{group.title}</h2>
            <ul>
              {values.map((f) => {
                const on = ticked.includes(f.value);
                return (
                  <li key={f.value}>
                    <a className={`${OPTION} ${on ? "text-white" : ""}`} aria-current={on ? "true" : undefined} href={to(`/packages?${new URLSearchParams({ [group.key]: f.value })}`)}>
                      <span aria-hidden="true" className={`grid size-3.5 shrink-0 place-content-center border transition-colors ${on ? "border-primary bg-primary text-primary-foreground" : "border-input bg-input/30 group-hover:border-primary"}`}>
                        {on && <CheckIcon className="size-3" />}
                      </span>
                      <Name group={group} facet={f} />
                    </a>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      }}
    </Panel>
  );
}
