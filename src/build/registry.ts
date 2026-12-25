import path from "node:path";
import { latest } from "../shared/github";
import type {
  Dependency, Metrics, PackageDetail, PackageRecord, PackageSummary, PackageVersion, ResolvedDependency, SiteIndex,
} from "../shared/types";
import { renderReadme } from "./readme";

export const NO_METRICS: Metrics = { capturedAt: null, lockfiles: 0, uses: {}, archives: {} };

export async function readRecords(dir: string): Promise<PackageRecord[]> {
  const files = [...new Bun.Glob("packages/**/*.json").scanSync(dir)].sort();
  return Promise.all(files.map((f) => Bun.file(path.join(dir, f)).json()));
}

const repoOf = (url: string) => /github\.com[/:]([^/]+\/[^/]+?)(?:\.git)?\/?$/.exec(url)?.[1]?.toLowerCase();

export class Registry {
  private records = new Map<string, PackageRecord>();
  private byPath = new Map<string, PackageRecord>();
  private dependents = new Map<string, Set<string>>();

  /** `base` is the path the site is served under, such as `/cells`. */
  constructor(records: PackageRecord[], private dir: string, private metrics = NO_METRICS, private base = "") {
    this.records = new Map(records.map((r) => [r.id, r]));
    this.byPath = new Map(records.map((r) => [`${r.source}/${r.path}`.toLowerCase().replace(/\/$/, ""), r]));
    for (const r of records) {
      if (r.internal) continue;
      for (const d of latest(r.versions).deps) {
        const id = this.resolve(r, d).id;
        if (!id) continue;
        if (!this.dependents.has(id)) this.dependents.set(id, new Set());
        this.dependents.get(id)!.add(r.id);
      }
    }
  }

  all(): PackageRecord[] {
    return [...this.records.values()];
  }

  get(id: string): PackageRecord | undefined {
    return this.records.get(id.toLowerCase());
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

  summary(r: PackageRecord): PackageSummary {
    const current = latest(r.versions);
    return {
      uses: this.metrics.uses[r.id]?.total ?? 0,
      downloads: Object.values(this.metrics.archives[r.id] ?? {}).reduce((n, a) => n + a.downloads, 0),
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
            packageAt: (folder) => {
              const id = this.byPath.get(`${record.source}/${folder}`.toLowerCase())?.id;
              return id ? `${this.base}/p/${id}` : null;
            },
          })
        : null,
      install: installCommands(record, current),
      usage: Object.fromEntries(
        record.versions.map(({ version }) => {
          const archive = this.metrics.archives[record.id]?.[version];
          const uses = this.metrics.uses[record.id]?.versions[version] ?? 0;
          return [version, { uses, downloads: archive?.downloads ?? 0, archive: archive?.url ?? null }];
        }),
      ),
      links: {
        repository,
        source: root,
        manifest: [repository, "blob", current.commit, record.path, "package.blood"].filter(Boolean).join("/"),
      },
    };
  }

  site(): SiteIndex {
    const packages = this.all().filter((r) => !r.internal).map((r) => this.summary(r));
    return {
      versions: packages.reduce((n, p) => n + p.versionCount, 0),
      lockfiles: this.metrics.lockfiles,
      capturedAt: this.metrics.capturedAt,
      packages,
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
