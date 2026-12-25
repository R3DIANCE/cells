import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { compareVersions } from "./semver.ts";
import { unpack } from "./tar.ts";
import type { PackageVersion } from "./types.ts";

const API = "https://api.github.com";

export interface TreeEntry { path: string; mode: string; type: string; sha: string; size?: number }

let token: string | null | undefined;
/** `GITHUB_TOKEN`, `GH_TOKEN`, or the GitHub CLI's login. Works without one, at 60 requests an hour. */
function auth(): string | null {
  if (token !== undefined) return token;
  token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || null;
  if (!token) {
    const gh = spawnSync("gh", ["auth", "token"], { encoding: "utf8", windowsHide: true });
    token = gh.status === 0 ? gh.stdout.trim() || null : null;
  }
  return token;
}

/** Repository whose releases hold the package archives. */
export const RELEASES_REPO = process.env.GITHUB_REPOSITORY || "R3DIANCE/cells";

async function request(url: string, init: { method?: string; body?: BodyInit; type?: string } = {}): Promise<Response> {
  const key = auth();
  const res = await fetch(url, {
    method: init.method ?? "GET",
    body: init.body,
    headers: {
      accept: "application/vnd.github+json",
      "user-agent": "cells",
      ...(init.type && { "content-type": init.type }),
      ...(key && { authorization: `Bearer ${key}` }),
    },
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) throw new Error(`GitHub ${res.status} for ${url.replace(`${API}/`, "")}: ${(await res.text()).slice(0, 200)}`);
  return res;
}

/** `all` follows pagination of a list. `body` makes it a POST. */
export async function api<T>(path: string, options: { all?: boolean; body?: unknown } = {}): Promise<T> {
  const post = options.body && { method: "POST", body: JSON.stringify(options.body), type: "application/json" };
  let res = await request(`${API}/${path}`, post || {});
  if (!options.all) return res.json() as Promise<T>;
  const items = (await res.json()) as unknown[];
  for (let next; (next = /<([^>]+)>;\s*rel="next"/.exec(res.headers.get("link") ?? "")?.[1]); ) {
    res = await request(next);
    items.push(...((await res.json()) as unknown[]));
  }
  return items as T;
}

export async function graphql<T>(query: string): Promise<T> {
  const { data, errors } = await api<{ data?: T; errors?: { message: string }[] }>("graphql", { body: { query } });
  if (!data) throw new Error(`GitHub: ${errors?.[0]?.message ?? "empty answer"}`);
  return data;
}

/** `owner/repo` at `v1.0.0` becomes `owner/repo/v1.0.0`, which is a valid tag and unambiguous to read back. */
export const releaseTag = (source: string, tag: string) => `${source}/${tag}`;

export async function releases(): Promise<{ id: number; tag_name: string; tag: { source: string; version: string } }[]> {
  const list = await api<{ id: number; tag_name: string }[]>(`repos/${RELEASES_REPO}/releases?per_page=100`, { all: true });
  return list.flatMap((r) => {
    const m = /^([^/]+\/[^/]+)\/v?([^/]+)$/.exec(r.tag_name);
    return m ? [{ ...r, tag: { source: m[1]!, version: m[2]! } }] : [];
  });
}

export async function upload(release: number, name: string, bytes: Uint8Array<ArrayBuffer>): Promise<void> {
  const url = `https://uploads.github.com/repos/${RELEASES_REPO}/releases/${release}/assets?name=${encodeURIComponent(name)}`;
  await request(url, { method: "POST", body: bytes, type: "application/gzip" });
}

/** Every file of a commit, in one download. */
export async function tarball(repo: string, commit: string): Promise<Map<string, Uint8Array>> {
  const res = await fetch(`https://codeload.github.com/${repo}/tar.gz/${commit}`, { signal: AbortSignal.timeout(120_000) });
  if (!res.ok) throw new Error(`GitHub ${res.status} for the ${repo} tarball`);
  // Paths start with a "repo-commit/" folder.
  return new Map([...(await unpack(await res.bytes()))].map(([name, bytes]) => [name.slice(name.indexOf("/") + 1), bytes]));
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
  createHash("sha1").update(`blob ${bytes.length}\0`).update(bytes).digest("hex");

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
  createHash("sha256").update(files.map((f) => `${f.mode} ${f.sha} ${f.path}\n`).join("")).digest("hex");

/** Newest first. */
export const byVersion = (a: { version: string }, b: { version: string }) => compareVersions(b.version, a.version);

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
