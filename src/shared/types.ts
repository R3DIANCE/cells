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

export interface Counts {
  downloads: number;
  downloads30: number;
  visits: number;
  visits30: number;
}

export interface PackageSummary extends Counts {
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
  relevance: "relevance",
  popular: "popular",
  downloads: "downloads",
  visits: "visits",
  newest: "newest",
  updated: "updated",
  dependents: "dependents",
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
  links: { repository: string; source: string; manifest: string };
}

export interface RegistryStats {
  packages: number;
  versions: number;
  sources: number;
  downloads: number;
  visits: number;
  updatedAt: string;
  categories: Facet[];
}
