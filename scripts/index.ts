/**
 * Brings `index/` up to date with the Git tags of every repository in `index/sources.json`.
 *
 *   npm run index                      index new tags
 *   npm run index add owner/repo [dir] register a repository, then index it
 *
 * `bun run` works the same.
 */
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { jsonFiles, readJson, readText, write } from "../src/build/files.ts";
import { parseCatalog, summarize, type Catalog } from "../src/shared/catalog.ts";
import { api, blobSha, byVersion, digest, latest, ownFiles, pool, raw, tree, type TreeEntry } from "../src/shared/github.ts";
import { parseManifest } from "../src/shared/manifest.ts";
import { compareVersions } from "../src/shared/semver.ts";
import type { PackageRecord, Source } from "../src/shared/types.ts";

const DIR = path.resolve(process.env.CELLS_INDEX ?? path.join(import.meta.dirname, "../index"));
const README_LIMIT = 512 * 1024;
const VERSION = /^v?(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)$/;

type State = Record<string, Record<string, string>>;
interface Tag { name: string; version: string; commit: string }

const at = (...p: string[]) => path.join(DIR, ...p);
const writeJson = (file: string, data: unknown) => write(file, `${JSON.stringify(data, null, 2)}\n`);
const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes);

async function versionTags(repo: string): Promise<Tag[]> {
  const tags: Tag[] = [];
  for (let page = 1; ; page++) {
    const batch = await api<{ name: string; commit: { sha: string } }[]>(`repos/${repo}/tags?per_page=100&page=${page}`);
    for (const t of batch) {
      const version = VERSION.exec(t.name)?.[1];
      if (version && !tags.some((x) => x.version === version)) tags.push({ name: t.name, version, commit: t.commit.sha });
    }
    if (batch.length < 100) return tags.sort(byVersion).reverse();
  }
}

/** Contents by blob SHA, so files that did not change between versions are fetched once. */
const blobs = new Map<string, Promise<Uint8Array>>();
function blob(repo: string, commit: string, entry: TreeEntry): Promise<Uint8Array> {
  let hit = blobs.get(entry.sha);
  if (!hit) {
    hit = raw(repo, commit, entry.path).then((bytes) => {
      if (blobSha(bytes) !== entry.sha) throw new Error(`${entry.path} does not match its Git hash`);
      return bytes;
    });
    blobs.set(entry.sha, hit);
  }
  return hit;
}

async function indexSource(source: Source, records: Map<string, PackageRecord>, state: State): Promise<void> {
  const { repo } = source;
  const known = (state[repo] ??= {});
  const tags = await versionTags(repo);
  const live = new Set(tags.map((t) => t.name));
  for (const t of tags) {
    if (known[t.name] && known[t.name] !== t.commit) {
      console.warn(`! ${repo}: tag ${t.name} moved to ${t.commit.slice(0, 9)}; keeping ${known[t.name]!.slice(0, 9)}`);
    }
  }
  for (const name of Object.keys(known)) if (!live.has(name)) console.warn(`! ${repo}: tag ${name} was deleted`);

  const fresh = tags.filter((t) => !known[t.name]);
  if (fresh.length === 0) return console.log(`  ${repo}: up to date`);

  const [meta, releases] = await Promise.all([
    api<{ license: { spdx_id: string } | null; description: string | null }>(`repos/${repo}`),
    api<{ tag_name: string; published_at: string | null }[]>(`repos/${repo}/releases?per_page=100`),
  ]);
  const spdx = meta.license?.spdx_id;
  const released = new Map(releases.map((r) => [r.tag_name, r.published_at]));

  for (const tag of fresh) {
    const [entries, commit] = await Promise.all([
      tree(repo, tag.commit),
      api<{ commit: { committer: { date: string } } }>(`repos/${repo}/commits/${tag.commit}`),
    ]);
    const find = (p: string) => entries.find((e) => e.type === "blob" && e.path === p);
    const listing = source.catalog ? find(source.catalog) : undefined;
    const catalog: Catalog | null = listing ? parseCatalog(text(await blob(repo, tag.commit, listing))) : null;

    const inRoots = (p: string) => !source.roots?.length || source.roots.some((r) => p.startsWith(`${r}/`));
    const manifests = entries.filter((e) => e.type === "blob" && /(^|\/)package\.blood$/.test(e.path) && inRoots(e.path));

    // Applied only once the whole version has been read, so a failure leaves nothing half-indexed.
    const staged = new Map<string, PackageRecord>();
    let changedCount = 0;
    await pool(manifests, 12, async (entry) => {
      const folder = path.posix.dirname(entry.path).replace(/^\.$/, "");
      let manifest;
      try {
        manifest = parseManifest(text(await blob(repo, tag.commit, entry)));
      } catch (e) {
        if (e instanceof Error && e.message.startsWith("GitHub")) throw e;
        return console.warn(`! ${repo}@${tag.name}: skipped ${entry.path}: ${e instanceof Error ? e.message : e}`);
      }

      const id = (source.official ? manifest.name : `@${repo.split("/")[0]}/${manifest.name}`).toLowerCase();
      const previous = records.get(id);
      if (previous && previous.source !== repo) return console.warn(`! ${id} already belongs to ${previous.source}`);

      if (staged.has(id)) return console.warn(`! ${repo}@${tag.name}: ${entry.path} reuses the name ${id}`);
      const files = ownFiles(entries, folder);
      const readme = files.find((f) => /^readme\.md$/i.test(f.path));
      let readmeText = "";
      if (readme && (readme.size ?? 0) <= README_LIMIT) {
        const bytes = await blob(repo, tag.commit, { ...readme, path: folder ? `${folder}/${readme.path}` : readme.path });
        readmeText = text(bytes);
        const stored = at("readmes", `${readme.sha}.md`);
        if ((await readText(stored)) === null) await write(stored, bytes);
      }

      const hash = digest(files);
      const older = previous?.versions.find((v) => compareVersions(v.version, tag.version) < 0);
      const changed = older?.digest !== hash;
      if (changed) changedCount++;
      const versions = [
        ...(previous?.versions ?? []),
        {
          version: tag.version,
          tag: tag.name,
          commit: tag.commit,
          publishedAt: new Date(released.get(tag.name) ?? commit.commit.committer.date).toISOString(),
          digest: hash,
          changed,
          caps: manifest.caps,
          deps: manifest.deps,
          testDeps: manifest.testDeps,
          ffi: manifest.ffi,
          files: files.length,
          bytes: files.reduce((n, f) => n + (f.size ?? 0), 0),
          readme: readmeText && readme ? readme.sha : null,
        },
      ].sort(byVersion);

      // A tag for an older release line must not overwrite what the latest version says.
      if (previous && latest(versions).version !== tag.version) {
        staged.set(id, { ...previous, versions });
        return;
      }
      const listed = catalog?.entries.get(manifest.name);
      const unaudited = [...(catalog?.unaudited ?? [])];
      staged.set(id, {
        id,
        name: manifest.name,
        source: repo,
        official: !!source.official,
        path: folder,
        description: (
          (listed?.primary && listed.description) ||
          summarize(manifest.doc) ||
          listed?.description ||
          summarize(readmeText) ||
          meta.description ||
          manifest.name
        ).replaceAll("`", ""),
        category: listed?.category ?? null,
        license: spdx && spdx !== "NOASSERTION" ? spdx : null,
        early: listed?.early ?? false,
        unaudited:
          /unaudited/i.test(manifest.doc) ||
          unaudited.some((n) => manifest.name === n || manifest.name.startsWith(`${n}.`)),
        internal: catalog ? !listed : /(^|\/)(examples?|tests?|bench(es|marks?)?|fixtures)(\/|$)/.test(folder),
        removedIn: null,
        versions,
      });
    });
    for (const [id, record] of staged) records.set(id, record);
    known[tag.name] = tag.commit;
    console.log(`+ ${repo}@${tag.name}: ${manifests.length} packages, ${changedCount} changed`);
  }

  // The first later release that a package is missing from is the one that dropped it.
  const releasesInOrder = tags.filter((t) => known[t.name] && !t.version.includes("-"));
  for (const record of records.values()) {
    if (record.source !== repo) continue;
    const last = record.versions[0]!.version;
    record.removedIn = releasesInOrder.find((t) => compareVersions(t.version, last) > 0)?.version ?? null;
  }
}

const sources = await readJson<Source[]>(at("sources.json"), []);
const [command, repo, ...roots] = process.argv.slice(2);
if (command === "add") {
  if (!repo || !/^[\w-]+\/[\w.-]+$/.test(repo)) {
    console.error("usage: npm run index add owner/repo [folder...]");
    process.exit(1);
  }
  if (sources.some((s) => s.repo.toLowerCase() === repo.toLowerCase())) {
    console.error(`${repo} is already registered`);
    process.exit(1);
  }
  sources.push({ repo, ...(roots.length && { roots }) });
} else if (command) {
  console.error(`unknown command ${command}`);
  process.exit(1);
}

await Promise.all(["packages", "readmes"].map((d) => mkdir(at(d), { recursive: true })));
const state = await readJson<State>(at("state.json"), {});
const records = new Map<string, PackageRecord>();
for (const file of await jsonFiles(at("packages"))) {
  const record = await readJson<PackageRecord>(at("packages", file), null!);
  records.set(record.id, record);
}

let failed = 0;
for (const source of sources) {
  try {
    await indexSource(source, records, state);
  } catch (e) {
    // One unreachable repository must not hold up the others. Its missing tags are retried next time.
    failed++;
    console.error(`x ${source.repo}: ${e instanceof Error ? e.message : e}`);
  }
}

if (command === "add") {
  if (failed || ![...records.values()].some((r) => r.source === repo)) {
    console.error(`${repo} has no package.blood at a version tag such as v0.1.0, so it was not added`);
    process.exit(1);
  }
  await writeJson(at("sources.json"), sources);
}
// Applied to every record, so that a changed category needs no new tag.
for (const { repo, catalog, category } of sources) {
  if (catalog) continue;
  for (const record of records.values()) if (record.source === repo) record.category = category ?? null;
}
for (const record of records.values()) await writeJson(at("packages", `${record.id}.json`), record);
await writeJson(at("state.json"), state);
console.log(`${records.size} packages in the index`);
process.exit(failed ? 1 : 0);
