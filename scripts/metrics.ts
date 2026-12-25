/**
 * Reads usage and download numbers from GitHub into `data/metrics.json`.
 *
 * Uses: Blood Watch lists the public repositories that contain Blood. Each `package.lock` at the root
 * of one names every package it pulls in, with its repository, folder and tag.
 * Downloads: GitHub counts them for the archives in this repository's releases.
 */
import { write } from "../src/build/files.ts";
import { INDEX_DIR, METRICS_FILE } from "../src/build/site.ts";
import { readRecords } from "../src/build/registry.ts";
import { api, graphql, pool, releases, RELEASES_REPO } from "../src/shared/github.ts";
import { countUses } from "../src/shared/lock.ts";
import type { Metrics } from "../src/shared/types.ts";

const WATCH = "https://raw.githubusercontent.com/anomalyco/blood-watch/HEAD/data/latest.json";
const BATCH = 50;

const watch = (await (await fetch(WATCH, { signal: AbortSignal.timeout(30_000) })).json()) as { repos: { name: string }[] };
const repos = watch.repos.map((r) => r.name).filter((n) => /^[\w.-]+\/[\w.-]+$/.test(n));
if (repos.length === 0) throw new Error("Blood Watch lists no repositories");

const batches = Array.from({ length: Math.ceil(repos.length / BATCH) }, (_, i) => repos.slice(i * BATCH, (i + 1) * BATCH));
const locks: { repo: string; text: string }[] = [];
await pool(batches, 6, async (batch) => {
  const fields = batch.map((repo, i) => {
    const [owner, name] = repo.split("/");
    return `r${i}: repository(owner: "${owner}", name: "${name}") { object(expression: "HEAD:package.lock") { ... on Blob { text } } }`;
  });
  // Repositories deleted since the list was made come back as null.
  const data = await graphql<Record<string, { object: { text?: string | null } | null } | null>>(`{ ${fields.join("\n")} }`);
  batch.forEach((repo, i) => {
    const text = data[`r${i}`]?.object?.text;
    if (text) locks.push({ repo, text });
  });
});

const records = await readRecords(INDEX_DIR);
const metrics: Metrics = {
  capturedAt: new Date().toISOString(),
  lockfiles: locks.length,
  uses: countUses(locks, records),
  archives: {},
};

const names = new Map(records.map((r) => [`${r.source}#${r.name}`, r.id]));
for (const release of await releases()) {
  const assets = await api<{ name: string; browser_download_url: string; download_count: number }[]>(
    `repos/${RELEASES_REPO}/releases/${release.id}/assets?per_page=100`, { all: true },
  );
  for (const asset of assets) {
    const file = asset.name.replace(/\.tar\.gz$/, "");
    const version = release.tag.version;
    const id = file.endsWith(`-${version}`) ? names.get(`${release.tag.source}#${file.slice(0, -version.length - 1)}`) : undefined;
    if (id) (metrics.archives[id] ??= {})[version] = { url: asset.browser_download_url, downloads: asset.download_count };
  }
}

await write(METRICS_FILE, JSON.stringify(metrics));
console.log(`${locks.length} of ${repos.length} repositories have a lockfile; ${Object.keys(metrics.uses).length} packages are in use`);
console.log(`${Object.values(metrics.archives).reduce((n, a) => n + Object.keys(a).length, 0)} archives`);
