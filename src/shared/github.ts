import type { PackageVersion } from "./types";

const API = "https://api.github.com";

export interface TreeEntry { path: string; mode: string; type: string; sha: string; size?: number }

let token: string | null | undefined;
/** `GITHUB_TOKEN`, `GH_TOKEN`, or the GitHub CLI's login. Works without one, at 60 requests an hour. */
function auth(): string | null {
  if (token !== undefined) return token;
  token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || null;
  if (!token && Bun.which("gh")) {
    const gh = Bun.spawnSync(["gh", "auth", "token"], { stderr: "ignore" });
    token = gh.success ? gh.stdout.toString().trim() || null : null;
  }
  return token;
}

export async function api<T>(path: string): Promise<T> {
  const key = auth();
  const res = await fetch(`${API}/${path}`, {
    headers: {
      accept: "application/vnd.github+json",
      "user-agent": "cells",
      ...(key && { authorization: `Bearer ${key}` }),
    },
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`GitHub ${res.status} for ${path}`);
  return res.json() as Promise<T>;
}

export async function raw(repo: string, commit: string, path: string): Promise<Uint8Array> {
  const file = path.split("/").map(encodeURIComponent).join("/");
  const res = await fetch(`https://raw.githubusercontent.com/${repo}/${commit}/${file}`, {
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`GitHub ${res.status} for ${repo}/${path}`);
  return res.bytes();
}

export async function tree(repo: string, ref: string): Promise<TreeEntry[]> {
  const res = await api<{ tree: TreeEntry[]; truncated: boolean }>(
    `repos/${repo}/git/trees/${encodeURIComponent(ref)}?recursive=1`,
  );
  if (res.truncated) throw new Error(`${repo} is too large to list at ${ref}`);
  return res.tree;
}

/** Git's own content address, used to verify what we download. */
export const blobSha = (bytes: Uint8Array) =>
  new Bun.CryptoHasher("sha1").update(`blob ${bytes.length}\0`).update(bytes).digest("hex");

const MANIFEST = "package.blood";

/** Files of the package at `path`, relative to it, leaving out packages nested below. */
export function ownFiles(entries: TreeEntry[], path: string): TreeEntry[] {
  const prefix = path ? `${path}/` : "";
  const inside = entries
    .filter((e) => e.type === "blob" && e.path.startsWith(prefix))
    .map((e) => ({ ...e, path: e.path.slice(prefix.length) }));
  const nested = inside
    .filter((e) => e.path.endsWith(`/${MANIFEST}`))
    .map((e) => e.path.slice(0, -MANIFEST.length));
  return inside
    .filter((e) => !nested.some((n) => e.path.startsWith(n)))
    .sort((a, b) => (a.path < b.path ? -1 : 1));
}

export const digest = (files: TreeEntry[]) =>
  new Bun.CryptoHasher("sha256").update(files.map((f) => `${f.mode} ${f.sha} ${f.path}\n`).join("")).digest("hex");

/** Newest first. */
export const byVersion = (a: { version: string }, b: { version: string }) => Bun.semver.order(b.version, a.version);

/** Newest stable version, or the newest pre-release if there is nothing else. */
export const latest = (versions: PackageVersion[]): PackageVersion =>
  versions.find((v) => !v.version.includes("-")) ?? versions[0]!;

export async function pool<T, R>(items: T[], size: number, run: (item: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(size, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await run(items[i]!);
      }
    }),
  );
  return out;
}
