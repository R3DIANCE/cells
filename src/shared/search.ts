import { SORTS, type Facet, type PackageSummary, type SearchResult, type Sort } from "./types.ts";

/** Runs in the browser, over the summaries in `data/index.json`. */

const PAGE_SIZE = 25;

export interface Query {
  q: string;
  category: string[];
  cap: string[];
  status: string[];
  source: string[];
  sort: string | null;
  page: number;
}

export function parseQuery(p: URLSearchParams): Query {
  const list = (key: string) => p.getAll(key).filter(Boolean);
  return {
    q: p.get("q") ?? "",
    category: list("category"),
    cap: list("cap"),
    status: list("status"),
    source: list("source"),
    sort: p.get("sort"),
    page: Number.parseInt(p.get("page") ?? "1", 10) || 1,
  };
}

/** Filters. A package has to match one value per group, except `cap`, where it has to match them all. */
const GROUPS = {
  category: (p: PackageSummary) => [p.category ?? "Other"],
  cap: (p: PackageSummary) => (p.caps === null ? ["Unlimited"] : p.caps.length ? p.caps : ["None"]),
  status: (p: PackageSummary) => [
    p.early ? "early" : "established",
    ...(p.unaudited ? ["unaudited"] : []),
    p.ffi ? "links C" : "pure Blood",
  ],
  source: (p: PackageSummary) => [p.official ? "official" : "community"],
} satisfies Record<string, (p: PackageSummary) => string[]>;
type Group = keyof typeof GROUPS;

const popular = (a: PackageSummary, b: PackageSummary) =>
  b.uses - a.uses || b.downloads - a.downloads || b.dependents - a.dependents;

export function search(packages: PackageSummary[], query: Query): SearchResult {
  const terms = query.q.toLowerCase().split(/\s+/).filter(Boolean);
  const scored = packages.map((p) => ({ p, score: score(p, terms) })).filter((x) => x.score > 0);

  const matches = (p: PackageSummary, group: Group) => {
    const wanted = query[group];
    if (wanted.length === 0) return true;
    const have = GROUPS[group](p);
    return group === "cap" ? wanted.every((w) => have.includes(w)) : wanted.some((w) => have.includes(w));
  };
  const groups = Object.keys(GROUPS) as Group[];
  const hits = scored.filter((x) => groups.every((g) => matches(x.p, g)));

  // Counts for "any of" groups ignore the group's own filter, so its other values stay reachable.
  const facet = (group: Group): Facet[] => {
    const tally = new Map<string, number>();
    const pool = group === "cap" ? hits : scored.filter((x) => groups.every((g) => g === group || matches(x.p, g)));
    for (const { p } of pool) for (const v of GROUPS[group](p)) tally.set(v, (tally.get(v) ?? 0) + 1);
    for (const v of query[group]) if (!tally.has(v)) tally.set(v, 0);
    return [...tally].map(([value, count]) => ({ value, count })).sort((a, b) => a.value.localeCompare(b.value));
  };

  const sort: Sort =
    query.sort && Object.hasOwn(SORTS, query.sort) ? (query.sort as Sort) : terms.length ? "relevance" : "popular";
  const order: Record<Sort, (a: (typeof hits)[number], b: (typeof hits)[number]) => number> = {
    relevance: (a, b) => b.score - a.score || popular(a.p, b.p),
    popular: (a, b) => popular(a.p, b.p),
    uses: (a, b) => b.p.uses - a.p.uses,
    downloads: (a, b) => b.p.downloads - a.p.downloads,
    newest: (a, b) => b.p.createdAt.localeCompare(a.p.createdAt),
    updated: (a, b) => b.p.updatedAt.localeCompare(a.p.updatedAt),
    name: () => 0,
  };
  hits.sort((a, b) => order[sort](a, b) || a.p.name.localeCompare(b.p.name) || a.p.id.localeCompare(b.p.id));

  const pages = Math.max(1, Math.ceil(hits.length / PAGE_SIZE));
  const page = Math.min(Math.max(1, query.page), pages);
  return {
    total: hits.length,
    page,
    pages,
    sort,
    items: hits.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((x) => x.p),
    facets: { category: facet("category"), cap: facet("cap"), status: facet("status"), source: facet("source") },
  };
}

/** Every term has to match somewhere. Matches in the name count the most. Zero means no match. */
function score(p: PackageSummary, terms: string[]): number {
  if (terms.length === 0) return 1;
  const name = p.name.toLowerCase();
  const text = `${p.description} ${p.category ?? ""} ${p.source}`.toLowerCase();
  let total = 0;
  for (const term of terms) {
    const t = term.replace(/^@/, "");
    if (name === t || p.id === term) total += 100;
    else if (name.startsWith(t)) total += 40;
    else if (name.split(/[._-]/).some((part) => part.startsWith(t))) total += 30;
    else if (name.includes(t)) total += 20;
    else if (text.split(/[^\p{L}\p{N}]+/u).some((word) => word.startsWith(t))) total += 8;
    else if (p.id.includes(t) || text.includes(t)) total += 3;
    else return 0;
  }
  return total;
}
