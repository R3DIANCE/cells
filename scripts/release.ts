/**
 * Publishes package archives as GitHub releases of this repository, where GitHub counts their downloads.
 * Handles the newest incomplete source version, or as many as RELEASE_LIMIT says, so a run stays short.
 * Packages without a known license are left out, since the archives redistribute their code.
 */
import { INDEX_DIR } from "../src/build/site.ts";
import { readRecords } from "../src/build/registry.ts";
import {
  api, blobSha, digest, ownFiles, pool, raw, releases, releaseTag, RELEASES_REPO, tarball, tree, upload,
} from "../src/shared/github.ts";
import { pack } from "../src/shared/tar.ts";
import type { PackageRecord, PackageVersion } from "../src/shared/types.ts";

const LEGAL = /^(LICEN[CS]E|COPYING|NOTICE|THIRD-PARTY-NOTICES|UNICODE-LICENSE)([.-][\w.-]+)?$/i;
const limit = Number(process.env.RELEASE_LIMIT || 1);

type Item = { record: PackageRecord; version: PackageVersion };
const groups = new Map<string, Item[]>();
for (const record of await readRecords(INDEX_DIR)) {
  if (record.internal || !record.license) continue;
  for (const version of record.versions) {
    const tag = releaseTag(record.source, version.tag);
    groups.set(tag, [...(groups.get(tag) ?? []), { record, version }]);
  }
}
const existing = new Map((await releases()).map((r) => [r.tag_name, r.id]));
const assetName = ({ record, version }: Item) => `${record.name}-${version.version}.tar.gz`;

let done = 0;
const newestFirst = [...groups].sort((a, b) => b[1][0]!.version.publishedAt.localeCompare(a[1][0]!.version.publishedAt));
for (const [tag, items] of newestFirst) {
  if (done >= limit) break;
  let id = existing.get(tag);
  const have = new Set(
    id ? (await api<{ name: string }[]>(`repos/${RELEASES_REPO}/releases/${id}/assets?per_page=100`, { all: true })).map((a) => a.name) : [],
  );
  const missing = items.filter((i) => !have.has(assetName(i)));
  if (missing.length === 0) continue;
  done++;

  const { source } = missing[0]!.record;
  const { commit, tag: sourceTag } = missing[0]!.version;
  const [entries, contents] = await Promise.all([tree(source, commit), tarball(source, commit)]);
  const read = async (path: string, sha: string): Promise<Uint8Array> => {
    let bytes = contents.get(path);
    // Git attributes can change or leave out files in GitHub's tarballs.
    if (!bytes || blobSha(bytes) !== sha) bytes = await raw(source, commit, path);
    if (blobSha(bytes) !== sha) throw new Error(`${path} does not match its Git hash`);
    return bytes;
  };
  const legal = entries.filter((e) => e.type === "blob" && LEGAL.test(e.path));

  id ??= (
    await api<{ id: number }>(`repos/${RELEASES_REPO}/releases`, {
      body: {
        tag_name: tag,
        name: `${source} ${sourceTag}`,
        body: `Package archives from [${source}@${sourceTag}](https://github.com/${source}/tree/${commit}), built from that commit. Each includes the repository's license.`,
        make_latest: "false",
      },
    })
  ).id;
  await pool(missing, 4, async (item) => {
    const { record, version } = item;
    const files = ownFiles(entries, record.path);
    if (digest(files) !== version.digest) throw new Error(`${record.id}@${version.version} does not match the index`);
    const root = `${record.name}-${version.version}`;
    const out = new Map<string, Uint8Array>();
    for (const f of legal) out.set(`${root}/${f.path}`, await read(f.path, f.sha));
    for (const f of files) {
      if (f.mode === "120000") continue;
      out.set(`${root}/${f.path}`, await read(record.path ? `${record.path}/${f.path}` : f.path, f.sha));
    }
    await upload(id!, assetName(item), await pack(out, new Date(version.publishedAt)));
  });
  console.log(`+ ${tag}: ${missing.length} archives`);
}
if (done === 0) console.log("every version has its archives");
