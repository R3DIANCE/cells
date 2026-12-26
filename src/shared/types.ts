/** Shapes stored in `index/` and returned by the API. */

export type Capability =
  | "Fs" | "Net" | "Process" | "Env" | "Stdio" | "Tty" | "Clock" | "Random" | "Db" | "Scheduler";

/** One line of `index/sources.json`: a Git repository whose tags are indexed. */
export interface Source {
  /** GitHub `owner/name`. */
  repo: string;
  /** Folders to look for `package.blood` in. Defaults to the whole repository. */
  roots?: string[];
  /** Blood's own packages: bare names, `blood pkg add NAME`, one version per compiler release. */
  official?: boolean;
  /** Markdown list that supplies categories and descriptions. */
  catalog?: string;
  /** Category of all its packages, when there is no catalog. */
  category?: string;
}

export interface Dependency {
  name: string;
  /** Set when the dependency comes from another Git repository. */
  git?: { url: string; ref?: string; path?: string };
}

export interface PackageVersion {
  version: string;
  tag: string;
  commit: string;
  publishedAt: string;
  /** SHA-256 over the paths and Git blob SHAs of the package's own files. */
  digest: string;
  /** False when the contents are identical to the previous version. */
  changed: boolean;
  /** `null` means the manifest sets no limit, so every capability is allowed. */
  caps: Capability[] | null;
  deps: Dependency[];
  testDeps: Dependency[];
  /** Links C code. */
  ffi: boolean;
  files: number;
  bytes: number;
  /** Git blob SHA of the README, stored in `index/readmes/`. */
  readme: string | null;
}

/** `index/packages/<id>.json` */
export interface PackageRecord {
  /** `csv` for official packages, `@owner/name` for everyone else's. */
  id: string;
  /** Name in the manifest, which is also the namespace you import. */
  name: string;
  source: string;
  official: boolean;
  /** Package folder inside the repository, empty for the root. */
  path: string;
  description: string;
  category: string | null;
  license: string | null;
  /** Marked early by the catalog. */
  early: boolean;
  /** Unaudited cryptography, according to the catalog. */
  unaudited: boolean;
  /** Test fixtures and examples: reachable by URL, left out of lists. */
  internal: boolean;
  /** First source version that no longer contains the package. */
  removedIn: string | null;
  /** Newest first. */
  versions: PackageVersion[];
}

/** `data/metrics.json`: numbers read from GitHub when the site is built. */
export interface Metrics {
  capturedAt: string | null;
  /** Public Blood repositories that commit a `package.lock`. */
  lockfiles: number;
  /** How many of them lock each package, by id and version. */
  uses: Record<string, { total: number; versions: Record<string, number> }>;
  /** Archives in this repository's GitHub releases. */
  archives: Record<string, Record<string, { url: string; downloads: number }>>;
}

export interface PackageSummary {
  /** Public repositories whose lockfile has it, directly or through another package. */
  uses: number;
  downloads: number;
  id: string;
  name: string;
  source: string;
  official: boolean;
  description: string;
  category: string | null;
  early: boolean;
  unaudited: boolean;
  version: string;
  versionCount: number;
  /** Publish date of the first indexed version. */
  createdAt: string;
  /** Publish date of the last version whose contents changed. */
  updatedAt: string;
  caps: Capability[] | null;
  ffi: boolean;
  bytes: number;
  dependents: number;
}

export const SORTS = {
  relevance: "best match",
  popular: "popular",
  uses: "most used",
  downloads: "most downloads",
  newest: "newest",
  updated: "recently updated",
  name: "name",
} as const;
export type Sort = keyof typeof SORTS;

export interface Facet { value: string; count: number }

export interface SearchResult {
  total: number;
  page: number;
  pages: number;
  sort: Sort;
  items: PackageSummary[];
  facets: { category: Facet[]; cap: Facet[]; status: Facet[]; source: Facet[] };
}

export interface ResolvedDependency {
  name: string;
  /** Set when the dependency is indexed here. */
  id: string | null;
  url: string | null;
}

export interface PackageDetail {
  summary: PackageSummary;
  record: PackageRecord;
  /** The version being shown. */
  current: PackageVersion;
  deps: ResolvedDependency[];
  testDeps: ResolvedDependency[];
  dependents: { id: string; description: string }[];
  readmeHtml: string | null;
  install: string[];
  /** Uses and archive of each version. */
  usage: Record<string, { uses: number; downloads: number; archive: string | null }>;
  links: { repository: string; source: string; manifest: string };
}

/** `data/index.json` */
export interface SiteIndex {
  versions: number;
  lockfiles: number;
  capturedAt: string | null;
  packages: PackageSummary[];
}
