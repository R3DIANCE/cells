import path from "node:path";
import { latest } from "../shared/github";
import type {
  Counts, Dependency, Facet, PackageDetail, PackageRecord, PackageSummary, PackageVersion, ResolvedDependency,
  SearchResult, Sort,
} from "../shared/types";
import { SORTS } from "../shared/types";
import { renderReadme } from "./readme";

const PAGE_SIZE = 25;
const ZERO: Counts = { downloads: 0, downloads30: 0, visits: 0, visits30: 0 };

export interface Query {
  q: string;
  category: string[];
  cap: string[];
  status: string[];
  source: string[];
  sort: Sort | null;
  page: number;
}

/** Filters. A package has to match one value per group, except `cap`, where it has to match them all. */
const GROUPS = {
  category: (p: PackageSummary) => [p.category ?? "Other"],
  cap: (p: PackageSummary) => (p.caps === null ? ["Unlimited"] : p.caps.length ? p.caps : ["None"]),
  status: (p: PackageSummary) => [
    ...(p.early ? ["early"] : ["established"]),
    ...(p.unaudited ? ["unaudited"] : []),
    p.ffi ? "links C" : "pure Blood",
  ],
  source: (p: PackageSummary) => [p.official ? "official" : "community"],
} satisfies Record<string, (p: PackageSummary) => string[]>;
type Group = keyof typeof GROUPS;

const repoOf = (url: string) => /github\.com[/:]([^/]+\/[^/]+?)(?:\.git)?\/?$/.exec(url)?.[1]?.toLowerCase();

export class Registry {
  private records = new Map<string, PackageRecord>();
  private byPath = new Map<string, PackageRecord>();
  private dependents = new Map<string, Set<string>>();
  updatedAt = "";

  private constructor(private dir: string, private counts: () => Map<string, Counts>) {}

  static async load(dir: string, counts: () => Map<string, Counts>): Promise<Registry> {
    const registry = new Registry(dir, counts);
    await registry.reload();
    return registry;
  }

  async reload(): Promise<void> {
    const dir = path.join(this.dir, "packages");
    const files = [...new Bun.Glob("**/*.json").scanSync(dir)];
    const all: PackageRecord[] = await Promise.all(files.map((f) => Bun.file(path.join(dir, f)).json()));
    this.records = new Map(all.map((r) => [r.id, r]));
    this.byPath = new Map(all.map((r) => [`${r.source}/${r.path}`.toLowerCase().replace(/\/$/, ""), r]));
    this.dependents = new Map();
    this.updatedAt = "";
    for (const r of all) {
      const current = latest(r.versions);
      if (current.publishedAt > this.updatedAt) this.updatedAt = current.publishedAt;
      if (r.internal) continue;
      for (const d of current.deps) {
        const id = this.resolve(r, d).id;
        if (!id) continue;
        if (!this.dependents.has(id)) this.dependents.set(id, new Set());
        this.dependents.get(id)!.add(r.id);
      }
    }
  }

  get(id: string): PackageRecord | undefined {
    return this.records.get(id.toLowerCase());
  }

  version(record: PackageRecord, version?: string | null): PackageVersion | undefined {
    return version ? record.versions.find((v) => v.version === version) : latest(record.versions);
  }

  private listed(): PackageRecord[] {
    return [...this.records.values()].filter((r) => !r.internal);
  }

  private resolve(from: PackageRecord, dep: Dependency): ResolvedDependency {
    if (dep.git) {
      const repo = repoOf(dep.git.url);
      const hit = repo && this.byPath.get([repo, dep.git.path?.toLowerCase()].filter(Boolean).join("/"));
      return { name: dep.name, id: hit ? hit.id : null, url: /^https:\/\//.test(dep.git.url) ? dep.git.url : null };
    }
    // Workspace siblings come first, then Blood's own packages.
    const sibling = this.get(from.official ? dep.name : `${from.id.split("/")[0]}/${dep.name}`);
    const hit = sibling?.source === from.source ? sibling : this.get(dep.name);
    return { name: dep.name, id: hit?.id ?? null, url: null };
  }

  summary(r: PackageRecord, counts = this.counts()): PackageSummary {
    const current = latest(r.versions);
    return {
      ...(counts.get(r.id) ?? ZERO),
      id: r.id,
      name: r.name,
      source: r.source,
      official: r.official,
      description: r.description,
      category: r.category,
      early: r.early,
      unaudited: r.unaudited,
      version: current.version,
      versionCount: r.versions.length,
      createdAt: r.versions.at(-1)!.publishedAt,
      updatedAt: (r.versions.find((v) => v.changed) ?? current).publishedAt,
      caps: current.caps,
      ffi: current.ffi,
      bytes: current.bytes,
      dependents: this.dependents.get(r.id)?.size ?? 0,
    };
  }

  search(query: Query): SearchResult {
    const counts = this.counts();
    const terms = query.q.toLowerCase().split(/\s+/).filter(Boolean);
    const scored = this.listed()
      .map((r) => ({ p: this.summary(r, counts), score: score(r, terms) }))
      .filter((x) => x.score > 0);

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

    const sort = query.sort && Object.hasOwn(SORTS, query.sort) ? query.sort : terms.length ? "relevance" : "popular";
    const popular = (a: PackageSummary, b: PackageSummary) =>
      b.downloads30 - a.downloads30 || b.visits30 - a.visits30 || b.dependents - a.dependents;
    const order: Record<Sort, (a: (typeof hits)[number], b: (typeof hits)[number]) => number> = {
      relevance: (a, b) => b.score - a.score || popular(a.p, b.p),
      popular: (a, b) => popular(a.p, b.p),
      downloads: (a, b) => b.p.downloads - a.p.downloads,
      visits: (a, b) => b.p.visits - a.p.visits,
      newest: (a, b) => b.p.createdAt.localeCompare(a.p.createdAt),
      updated: (a, b) => b.p.updatedAt.localeCompare(a.p.updatedAt),
      dependents: (a, b) => b.p.dependents - a.p.dependents,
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

  async detail(record: PackageRecord, current: PackageVersion): Promise<PackageDetail> {
    const repository = `https://github.com/${record.source}`;
    const file = current.readme ? Bun.file(path.join(this.dir, "readmes", `${current.readme}.md`)) : null;
    const root = [repository, "tree", current.commit, record.path].filter(Boolean).join("/");
    return {
      summary: this.summary(record),
      record,
      current,
      deps: current.deps.map((d) => this.resolve(record, d)),
      testDeps: current.testDeps.map((d) => this.resolve(record, d)),
      dependents: [...(this.dependents.get(record.id) ?? [])]
        .sort()
        .map((id) => ({ id, description: this.records.get(id)!.description })),
      readmeHtml: file && (await file.exists())
        ? renderReadme(await file.text(), {
            title: record.name,
            repo: record.source,
            commit: current.commit,
            folder: record.path,
            packageAt: (folder) => this.byPath.get(`${record.source}/${folder}`.toLowerCase())?.id ?? null,
          })
        : null,
      install: installCommands(record, current),
      links: {
        repository,
        source: root,
        manifest: [repository, "blob", current.commit, record.path, "package.blood"].filter(Boolean).join("/"),
      },
    };
  }

  stats() {
    const listed = this.listed();
    const counts = this.counts();
    const categories = new Map<string, number>();
    for (const r of listed) categories.set(r.category ?? "Other", (categories.get(r.category ?? "Other") ?? 0) + 1);
    const sum = (key: keyof Counts) => listed.reduce((n, r) => n + (counts.get(r.id)?.[key] ?? 0), 0);
    return {
      packages: listed.length,
      versions: listed.reduce((n, r) => n + r.versions.length, 0),
      sources: new Set(listed.map((r) => r.source)).size,
      downloads: sum("downloads"),
      visits: sum("visits"),
      updatedAt: this.updatedAt,
      categories: [...categories].map(([value, count]) => ({ value, count })),
    };
  }
}

/** Blood's own packages follow the compiler version, so an older one needs an older toolchain pin. */
export function installCommands(record: PackageRecord, version: PackageVersion): string[] {
  if (record.official) {
    const add = `blood pkg add ${record.name}`;
    return version.version === latest(record.versions).version && !record.removedIn
      ? [add]
      : [`blood toolchain use ${version.version}`, add];
  }
  const folder = record.path ? ` --path ${record.path}` : "";
  return [`blood pkg add github:${record.source}@${version.tag}${folder}`];
}

/** Every term has to match somewhere. Matches in the name count the most. Zero means no match. */
function score(r: PackageRecord, terms: string[]): number {
  if (terms.length === 0) return 1;
  const name = r.name.toLowerCase();
  const text = `${r.description} ${r.category ?? ""} ${r.source}`.toLowerCase();
  let total = 0;
  for (const raw of terms) {
    const t = raw.replace(/^@/, "");
    if (name === t || r.id === raw) total += 100;
    else if (name.startsWith(t)) total += 40;
    else if (name.split(/[._-]/).some((part) => part.startsWith(t))) total += 30;
    else if (name.includes(t)) total += 20;
    else if (new RegExp(`\\b${RegExp.escape(t)}`).test(text)) total += 8;
    else if (r.id.includes(t) || text.includes(t)) total += 3;
    else return 0;
  }
  return total;
}
