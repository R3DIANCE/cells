import type { Metrics, PackageRecord } from "./types.ts";

export interface Locked { repo: string; path: string; tag: string | null }

/** Packages named in a `package.lock`, one per `LockedDep`. */
export function parseLock(text: string): Locked[] {
  return text.split(/\bLockedDep\s*\{/).slice(1).flatMap((block) => {
    const field = (name: string) => new RegExp(`^\\s*${name}:\\s*"([^"]*)"`, "m").exec(block)?.[1];
    const repo = /^https:\/\/github\.com\/([^/]+\/[^/]+?)(?:\.git)?\/?$/i.exec(field("url") ?? "")?.[1];
    if (!repo) return [];
    return [{ repo: repo.toLowerCase(), path: field("path") ?? "", tag: /^refs\/tags\/(.+)$/.exec(field("ref") ?? "")?.[1] ?? null }];
  });
}

/** Counts each repository once per package and version. A package's own repository does not count. */
export function countUses(locks: { repo: string; text: string }[], records: PackageRecord[]): Metrics["uses"] {
  const byPath = new Map(records.map((r) => [`${r.source.toLowerCase()}#${r.path}`, r]));
  const uses: Metrics["uses"] = {};
  for (const lock of locks) {
    const seen = new Set<string>();
    const once = (key: string) => !seen.has(key) && !!seen.add(key);
    for (const dep of parseLock(lock.text)) {
      const record = byPath.get(`${dep.repo}#${dep.path}`);
      if (!record || dep.repo === lock.repo.toLowerCase()) continue;
      const entry = (uses[record.id] ??= { total: 0, versions: {} });
      if (once(record.id)) entry.total++;
      const version = record.versions.find((v) => v.tag === dep.tag)?.version;
      if (version && once(`${record.id}@${version}`)) entry.versions[version] = (entry.versions[version] ?? 0) + 1;
    }
  }
  return uses;
}
