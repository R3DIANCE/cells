import { afterAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { highlight, renderReadme } from "../src/server/readme";
import { installCommands, Registry, type Query } from "../src/server/registry";
import { Stats } from "../src/server/stats";
import { parseCatalog, summarize } from "../src/shared/catalog";
import { digest, latest, ownFiles } from "../src/shared/github";
import { parseManifest } from "../src/shared/manifest";
import type { PackageRecord, PackageVersion } from "../src/shared/types";

const version = (over: Partial<PackageVersion> = {}): PackageVersion => ({
  version: "0.1.0", tag: "v0.1.0", commit: "c".repeat(40), publishedAt: "2026-01-01T00:00:00.000Z", digest: "d", changed: true,
  caps: [], deps: [], testDeps: [], ffi: false, files: 1, bytes: 10, readme: null, ...over,
});
const record = (over: Partial<PackageRecord> = {}): PackageRecord => ({
  id: "csv", name: "csv", source: "anomalyco/blood", official: true, path: "pkg/csv", description: "CSV reading", category: "Data formats",
  license: "MIT", early: false, unaudited: false, internal: false, removedIn: null, versions: [version()], ...over,
});

describe("manifest", () => {
  test("reads docs, capabilities, dependencies and C use", () => {
    const m = parseManifest(`/// \`app\`: does things.
// a plain comment
Package {
    name: "app.core" // trailing
    caps: [.Fs, .Net]
    ffi: .Some { value: Ffi { symbols: ["x_*"] } }
    deps: [
        Dep { name: "csv", source: .Blood }
        Dep { name: "slug", source: .Git { url: "https://github.com/me/slug.git", tag: "v1.0.0", path: "lib" } },
    ]
    test_deps: [Dep { name: "verify" }]
}`);
    expect(m).toEqual({
      name: "app.core", doc: "`app`: does things.", caps: ["Fs", "Net"], ffi: true,
      deps: [{ name: "csv" }, { name: "slug", git: { url: "https://github.com/me/slug.git", ref: "v1.0.0", path: "lib" } }],
      testDeps: [{ name: "verify" }],
    });
  });
  test("tells no limit from no access", () => {
    expect(parseManifest(`Package { name: "a" }`).caps).toBeNull();
    expect(parseManifest(`Package { name: "a", caps: [] }`).caps).toEqual([]);
  });
  test.each([`Package { name: "../evil" }`, `Package { name: "a/b" }`, `Package {}`, `Workspace { members: [] }`, `Package { name: "a"`, `Package { name: "a" } x`])(
    "refuses %s", (src) => expect(() => parseManifest(src)).toThrow(),
  );
});

test("catalog supplies categories, early marks and warnings", () => {
  const c = parseCatalog("> **Warning:** unaudited: `tls`.\n## Net\n- `http`: servers\n- `mcp`, `mcp.stdio` (early): MCP\nplain `x`: no");
  expect([...c.entries.keys()]).toEqual(["http", "mcp", "mcp.stdio"]);
  expect(c.entries.get("mcp.stdio")).toEqual({ category: "Net", description: "MCP", early: true, primary: false });
  expect([...c.unaudited]).toEqual(["tls"]);
});

test("summary skips headings and warnings", () => {
  expect(summarize("EARLY and UNAUDITED.\n\n`x`: Parses v1.2 files. Then more.")).toBe("Parses v1.2 files");
  expect(summarize("# title\n\nReal text")).toBe("Real text");
});

test("a package leaves out the packages nested inside it", () => {
  const f = (p: string) => ({ path: p, mode: "100644", type: "blob", sha: p });
  const files = ownFiles(["pkg/ui/package.blood", "pkg/ui/a.blood", "pkg/ui/web/package.blood", "pkg/ui/web/b.blood", "pkg/uix/c.blood"].map(f), "pkg/ui");
  expect(files.map((x) => x.path)).toEqual(["a.blood", "package.blood"]);
  expect(digest(files)).not.toBe(digest(files.slice(1)));
});

test("latest prefers a stable version", () => {
  expect(latest([version({ version: "2.0.0-rc.1" }), version({ version: "1.0.0" })]).version).toBe("1.0.0");
  expect(latest([version({ version: "2.0.0-rc.1" })]).version).toBe("2.0.0-rc.1");
});

test("install commands", () => {
  const old = version({ version: "0.0.1", tag: "v0.0.1" });
  const official = record({ versions: [version(), old] });
  expect(installCommands(official, official.versions[0]!)).toEqual(["blood pkg add csv"]);
  expect(installCommands(official, old)).toEqual(["blood toolchain use 0.0.1", "blood pkg add csv"]);
  const mine = record({ id: "@me/slug", name: "slug", source: "me/libs", official: false, path: "pkg/slug" });
  expect(installCommands(mine, mine.versions[0]!)).toEqual(["blood pkg add github:me/libs@v0.1.0 --path pkg/slug"]);
});

describe("readme", () => {
  const render = (md: string) => renderReadme(md, {
    title: "csv", repo: "o/r", commit: "abc", folder: "pkg/csv", packageAt: (f) => (f === "pkg/ui" ? "ui" : null),
  });
  test("lets no active content through", () => {
    const html = render(`<script>alert(1)</script>\n\n<img src=x onerror=alert(1)>\n\n[a](javascript:alert(1)) [b](JaVaScRiPt:alert(1)) [c](data:text/html,x) [d](//evil.test) ![i](javascript:x)\n\n[e](java&#115;cript:alert(1))`);
    expect(html).not.toMatch(/<script|<img|href="\s*(java|data|\/\/)/i);
  });
  test("escapes code, highlighted or not", () => {
    const html = render('```blood\nlet x = "<script>"\n```\n\n```\n<script>\n```');
    expect(html).not.toContain("<script>");
    expect(html).toContain('<i class="tk-k">let</i>');
    expect(highlight("a<b")).toBe("a&lt;b");
    expect(highlight('r#"{"a": 1}"#')).toBe('<i class="tk-s">r#&quot;{&quot;a&quot;: 1}&quot;#</i>');
  });
  test("shows GitHub alerts as labels", () => {
    expect(render("> [!WARNING]\n> careful")).toContain('<strong class="alert">warning.</strong> careful');
  });
  test("points relative links at the right commit, or at an indexed package", () => {
    const html = render("# csv\n\n[x](docs/a.md#top) [ui](../ui/README.md) [up](../../../../etc) ![p](p.png) [h](#use)");
    expect(html).not.toContain("<h1");
    expect(html).toContain("https://github.com/o/r/blob/abc/pkg/csv/docs/a.md#top");
    expect(html).toContain('href="/p/ui"');
    expect(html).not.toContain("etc");
    expect(html).toContain("https://raw.githubusercontent.com/o/r/abc/pkg/csv/p.png");
    expect(html).toContain('href="#readme-use"');
  });
});

describe("stats", () => {
  const a = { ip: "1.1.1.1", agent: "Mozilla/5.0" };
  test("counts a visitor once a day and ignores bots", () => {
    const s = new Stats(":memory:");
    expect(s.record("visit", "csv", "", a)).toBe(true);
    expect(s.record("visit", "csv", "", a)).toBe(false);
    expect(s.record("visit", "csv", "", { ...a, ip: "2.2.2.2" })).toBe(true);
    expect(s.record("visit", "csv", "", { ip: "3.3.3.3", agent: "Googlebot/2.1" })).toBe(false);
    expect(s.record("download", "csv", "0.1.0", a)).toBe(true);
    expect(s.record("download", "csv", "0.2.0", a)).toBe(true);
    expect(s.counts().get("csv")).toEqual({ visits: 2, visits30: 2, downloads: 2, downloads30: 2 });
    s.close();
  });
});

describe("registry", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "cells-"));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  const all = [
    record({ versions: [version({ version: "0.2.0", publishedAt: "2026-02-01T00:00:00.000Z", changed: false }), version()] }),
    record({ id: "http", name: "http", path: "pkg/http", description: "HTTP servers, also csv", category: "Networking", versions: [version({ caps: ["Net", "Fs"], deps: [{ name: "csv" }], publishedAt: "2026-03-01T00:00:00.000Z" })] }),
    record({ id: "http.tests", name: "http.tests", path: "pkg/http/tests", internal: true, versions: [version({ deps: [{ name: "csv" }] })] }),
    record({
      id: "@me/csv", name: "csv", source: "me/csv", official: false, path: "", category: null, description: "another one",
      versions: [version({ caps: null, deps: [{ name: "http", git: { url: "https://github.com/anomalyco/blood.git", path: "pkg/http" } }] })],
    }),
  ];
  const q = (over: Partial<Query> = {}): Query => ({ q: "", category: [], cap: [], status: [], source: [], sort: null, page: 1, ...over });
  const load = async (counts = new Map()) => {
    for (const r of all) await Bun.write(path.join(dir, "packages", `${r.id}.json`), JSON.stringify(r));
    return Registry.load(dir, () => counts);
  };
  const ids = (r: Registry, over: Partial<Query>) => r.search(q(over)).items.map((p) => p.id);

  test("search ranks names over descriptions and hides internal packages", async () => {
    const r = await load();
    expect(ids(r, { q: "csv" })).toEqual(["csv", "@me/csv", "http"]);
    expect(ids(r, { q: "csv server" })).toEqual(["http"]);
    expect(ids(r, { q: "nope" })).toEqual([]);
    expect(ids(r, { q: "c+(" })).toEqual([]);
    expect(r.search(q()).total).toBe(3);
  });
  test("ignores unknown sorts", async () => {
    const r = await load();
    expect(r.search(q({ sort: "constructor" as never })).sort).toBe("popular");
  });
  test("filters", async () => {
    const r = await load();
    expect(ids(r, { cap: ["Net", "Fs"] })).toEqual(["http"]);
    expect(ids(r, { cap: ["Net", "Db"] })).toEqual([]);
    expect(ids(r, { cap: ["None"] })).toEqual(["csv"]);
    expect(ids(r, { cap: ["Unlimited"] })).toEqual(["@me/csv"]);
    expect(ids(r, { category: ["Networking", "Data formats"], sort: "name" })).toEqual(["csv", "http"]);
    expect(r.search(q({ category: ["Networking"] })).facets.category).toHaveLength(3);
  });
  test("sorting", async () => {
    const none = { downloads: 0, downloads30: 0, visits: 0, visits30: 0 };
    const r = await load(new Map([["@me/csv", { ...none, downloads: 9, downloads30: 9 }], ["http", { ...none, visits: 5, visits30: 5 }]]));
    expect(ids(r, { sort: "downloads" })[0]).toBe("@me/csv");
    expect(ids(r, { sort: "visits" })[0]).toBe("http");
    expect(ids(r, { sort: "newest" })[0]).toBe("http");
    expect(ids(r, {})[0]).toBe("@me/csv");
    // csv 0.2.0 has the same contents as 0.1.0, so it does not count as an update.
    expect(r.search(q({ q: "csv" })).items.find((p) => p.id === "csv")!.updatedAt).toStartWith("2026-01-01");
  });
  test("links dependencies both ways, across repositories", async () => {
    const r = await load();
    const csv = r.get("CSV")!;
    expect((await r.detail(csv, r.version(csv)!)).dependents.map((d) => d.id)).toEqual(["http"]);
    const mine = r.get("@me/csv")!;
    expect((await r.detail(mine, r.version(mine)!)).deps[0]!.id).toBe("http");
    expect(r.version(csv, "9.9.9")).toBeUndefined();
  });
});

test("the committed index is consistent", async () => {
  const dir = path.join(import.meta.dir, "../index");
  const sources = new Set((await Bun.file(path.join(dir, "sources.json")).json()).map((s: { repo: string }) => s.repo));
  const problems: string[] = [];
  for (const file of new Bun.Glob("**/*.json").scanSync(path.join(dir, "packages"))) {
    const r: PackageRecord = await Bun.file(path.join(dir, "packages", file)).json();
    if (file.replaceAll("\\", "/") !== `${r.id}.json`) problems.push(`${file}: id ${r.id}`);
    if (!sources.has(r.source)) problems.push(`${r.id}: ${r.source} is not registered`);
    if (!r.description) problems.push(`${r.id}: no description`);
    if (new Set(r.versions.map((v) => v.version)).size !== r.versions.length || !r.versions.length) problems.push(`${r.id}: versions`);
    for (const v of r.versions) {
      if (v.readme && !(await Bun.file(path.join(dir, "readmes", `${v.readme}.md`)).exists())) problems.push(`${r.id}@${v.version}: README`);
    }
  }
  expect(problems).toEqual([]);
});
