import path from "node:path";
import { blobSha, digest, ownFiles, pool, raw, tree } from "../shared/github";
import type { PackageRecord, PackageVersion } from "../shared/types";

const LIMIT = 64 * 1024 * 1024;
const building = new Map<string, Promise<string>>();

/**
 * Path of a `.tar.gz` with the package's own files, built from GitHub on first use.
 * Every file is checked against its Git hash and the whole set against the digest in the index.
 */
export function archive(dir: string, record: PackageRecord, version: PackageVersion): Promise<string> {
  // The name inside the archive carries the version, so equal contents still get their own file.
  const file = path.join(dir, `${record.id.replace("/", "+")}-${version.version}-${version.digest.slice(0, 16)}.tar.gz`);
  let job = building.get(file);
  if (!job) {
    job = build(file, record, version).finally(() => building.delete(file));
    building.set(file, job);
  }
  return job;
}

async function build(file: string, record: PackageRecord, version: PackageVersion): Promise<string> {
  if (await Bun.file(file).exists()) return file;
  if (version.bytes > LIMIT) throw new Error(`${record.id} is too large to archive`);
  const files = ownFiles(await tree(record.source, version.commit), record.path);
  if (digest(files) !== version.digest) throw new Error(`${record.id}@${version.version} does not match the index`);
  const root = `${record.name}-${version.version}`;
  const contents = await pool(files.filter((f) => f.mode !== "120000"), 16, async (f) => {
    const bytes = await raw(record.source, version.commit, record.path ? `${record.path}/${f.path}` : f.path);
    if (blobSha(bytes) !== f.sha) throw new Error(`${f.path} does not match its Git hash`);
    return [`${root}/${f.path}`, bytes] as const;
  });
  await Bun.write(file, await new Bun.Archive(Object.fromEntries(contents), { compress: "gzip" }).bytes());
  return file;
}
