import { describe, expect, test } from "vitest";
import path from "node:path";
import { jsonFiles, readJson, readText } from "../src/build/files.ts";
import { highlight, renderReadme } from "../src/build/readme.ts";
import { installCommands, NO_METRICS, Registry } from "../src/build/registry.ts";
import { head, mainPages, packagePage, shorten, sitemap } from "../src/build/seo.ts";
import { scene } from "../src/lib/backdrop.ts";
import { scrollAt, thumbAt } from "../src/lib/scrollbar.ts";
import { BANDS, Ear, SILENCE } from "../src/lib/sound.ts";
import { pulse, shade } from "../src/lib/cell.ts";
import { parseCatalog, summarize } from "../src/shared/catalog.ts";
import { digest, latest, ownFiles } from "../src/shared/github.ts";
import { countUses, parseLock } from "../src/shared/lock.ts";
import { parseManifest } from "../src/shared/manifest.ts";
import { compareVersions } from "../src/shared/semver.ts";
import { search, type Query } from "../src/shared/search.ts";
import { pack, unpack } from "../src/shared/tar.ts";
import type { PackageRecord, PackageVersion, Source } from "../src/shared/types.ts";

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
  const renamed = record({ ...mine, name: "slug.core" });
  expect(installCommands(renamed, mine.versions[0]!)).toEqual(["blood pkg add github:me/libs@v0.1.0 --path pkg/slug --name slug.core"]);
  const net = version({ caps: ["Clock", "Net"], ffi: true });
  expect(installCommands(mine, net)).toEqual(["blood pkg add github:me/libs@v0.1.0 --path pkg/slug --caps Clock,Net --allow-ffi"]);
});

describe("readme", () => {
  const render = (md: string) => renderReadme(md, {
    title: "csv", repo: "o/r", commit: "abc", folder: "pkg/csv", packageAt: (f) => (f === "pkg/ui" ? "/cells/p/ui" : null),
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
    expect(html).toContain('href="/cells/p/ui"');
    expect(html).not.toContain("etc");
    expect(html).toContain("https://raw.githubusercontent.com/o/r/abc/pkg/csv/p.png");
    expect(html).toContain('href="#readme-use"');
  });
});

describe("usage", () => {
  const dep = (name: string, path: string, ref: string, repo = "anomalyco/blood") =>
    `    LockedDep {\n      name: "${name}"\n      url: "https://github.com/${repo}.git"\n      version: "9.9.9"\n      ref: "${ref}"\n      path: "${path}"\n      deps: ["x"]\n    }\n`;
  const lock = (...deps: string[]) => `Lock {\n  deps: [\n${deps.join("")}  ]\n}`;
  test("reads lockfiles", () => {
    expect(parseLock(lock(dep("csv", "pkg/csv", "refs/tags/v0.1.0")))).toEqual([{ repo: "anomalyco/blood", path: "pkg/csv", tag: "v0.1.0" }]);
    expect(parseLock("Lock { deps: [] }")).toEqual([]);
  });
  test("counts a repository once, by folder and tag, and never the package's own", () => {
    const csv = dep("csv", "pkg/csv", "refs/tags/v0.1.0");
    const uses = countUses([
      { repo: "a/a", text: lock(csv, csv) },
      { repo: "b/b", text: lock(dep("csv", "pkg/csv", "refs/heads/dev")) },
      { repo: "c/c", text: lock(dep("csv", "pkg/csv", "refs/tags/v0.1.0", "evil/blood")) },
      { repo: "Anomalyco/Blood", text: lock(csv) },
    ], [record()]);
    expect(uses).toEqual({ csv: { total: 2, versions: { "0.1.0": 1 } } });
  });
});

describe("registry", () => {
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
  const load = (metrics = NO_METRICS) => {
    const registry = new Registry(all, "", metrics);
    return { registry, packages: registry.site().packages };
  };
  const ids = (r: ReturnType<typeof load>, over: Partial<Query>) => search(r.packages, q(over)).items.map((p) => p.id);

  test("search ranks names over descriptions and hides internal packages", async () => {
    const r = load();
    expect(ids(r, { q: "csv" })).toEqual(["csv", "@me/csv", "http"]);
    expect(ids(r, { q: "csv server" })).toEqual(["http"]);
    expect(ids(r, { q: "nope" })).toEqual([]);
    expect(ids(r, { q: "c+(" })).toEqual([]);
    expect(search(r.packages, q()).total).toBe(3);
  });
  test("ignores unknown sorts", async () => {
    const r = load();
    expect(search(r.packages, q({ sort: "constructor" as never })).sort).toBe("popular");
  });
  test("filters", async () => {
    const r = load();
    expect(ids(r, { cap: ["Net", "Fs"] })).toEqual(["http"]);
    expect(ids(r, { cap: ["Net", "Db"] })).toEqual([]);
    expect(ids(r, { cap: ["None"] })).toEqual(["csv"]);
    expect(ids(r, { cap: ["Unlimited"] })).toEqual(["@me/csv"]);
    expect(ids(r, { category: ["Networking", "Data formats"], sort: "name" })).toEqual(["csv", "http"]);
    expect(search(r.packages, q({ category: ["Networking"] })).facets.category).toHaveLength(3);
  });
  test("sorting", async () => {
    const r = load({
      ...NO_METRICS,
      uses: { http: { total: 5, versions: { "0.1.0": 5 } } },
      archives: { "@me/csv": { "0.1.0": { url: "https://x.test/a", downloads: 9 } } },
    });
    expect(ids(r, { sort: "downloads" })[0]).toBe("@me/csv");
    expect(ids(r, { sort: "uses" })[0]).toBe("http");
    expect(ids(r, { sort: "newest" })[0]).toBe("http");
    expect(ids(r, {})).toEqual(["http", "@me/csv", "csv"]);
    // csv 0.2.0 has the same contents as 0.1.0, so it does not count as an update.
    expect(search(r.packages, q({ q: "csv" })).items.find((p) => p.id === "csv")!.updatedAt).toMatch(/^2026-01-01/);
  });
  test("links dependencies both ways, across repositories", async () => {
    const { registry } = load();
    const csv = registry.get("CSV")!;
    expect((await registry.detail(csv, csv.versions[0]!)).dependents.map((d) => d.id)).toEqual(["http"]);
    const mine = registry.get("@me/csv")!;
    expect((await registry.detail(mine, mine.versions[0]!)).deps[0]!.id).toBe("http");
  });
});

test("the committed index is consistent", async () => {
  const dir = path.join(import.meta.dirname, "../index");
  const sources = new Map((await readJson<Source[]>(path.join(dir, "sources.json"), [])).map((s) => [s.repo, s]));
  const problems: string[] = [];
  for (const file of await jsonFiles(path.join(dir, "packages"))) {
    const r = await readJson<PackageRecord>(path.join(dir, "packages", file), null!);
    if (file !== `${r.id}.json`) problems.push(`${file}: id ${r.id}`);
    if (!sources.has(r.source)) problems.push(`${r.id}: ${r.source} is not registered`);
    else if (!sources.get(r.source)!.catalog && r.category !== (sources.get(r.source)!.category ?? null)) problems.push(`${r.id}: category ${r.category}`);
    if (!r.description) problems.push(`${r.id}: no description`);
    if (new Set(r.versions.map((v) => v.version)).size !== r.versions.length || !r.versions.length) problems.push(`${r.id}: versions`);
    for (const v of r.versions) {
      if (v.readme && (await readText(path.join(dir, "readmes", `${v.readme}.md`))) === null) problems.push(`${r.id}@${v.version}: README`);
    }
  }
  expect(problems).toEqual([]);
});

test("the logo's cell is a disc with a dimple, whole at every angle", () => {
  expect(shade(1.2, 0, 0.5, 0)).toBe(-1);
  expect(shade(0, 0, 0, 0)).toBeGreaterThan(0);
  // Seen edge-on it is thin, seen flat it is round.
  expect(shade(0, 0.8, 0, 0)).toBeGreaterThanOrEqual(0);
  expect(shade(0, 0.8, Math.PI / 2, 0)).toBe(-1);
  for (let a = 0; a < 7; a += 0.3) expect(shade(0, 0, a, a * 2)).toBeGreaterThanOrEqual(0);
  expect(pulse(0)).toBe(0);
  expect(pulse(0.03)).toBeGreaterThan(0.5);
  expect(pulse(1.8)).toBeLessThan(0.01);
});

test("orders versions as semver does", () => {
  const sorted = ["1.0.0-alpha", "1.0.0-alpha.1", "1.0.0-alpha.beta", "1.0.0-beta.2", "1.0.0-beta.11", "1.0.0-rc.1", "1.0.0", "1.2.0", "1.10.0"];
  expect([...sorted].reverse().sort(compareVersions)).toEqual(sorted);
  expect(compareVersions("1.0.0", "1.0.0+build")).toBe(0);
});

test("archives keep their files, whatever the path length", async () => {
  const files = new Map([["a-1/x.blood", "one"], [`a-1/${"deep/".repeat(60)}é.blood`, ""], ["a-1/big", "y".repeat(200_000)]].map(([n, t]) => [n!, new TextEncoder().encode(t)]));
  const archive = await pack(files, new Date(0));
  const out = await unpack(archive);
  expect([...out.keys()]).toEqual([...files.keys()]);
  for (const [name, bytes] of files) expect(Buffer.from(out.get(name)!).equals(bytes)).toBe(true);
  expect(Buffer.from(archive).equals(await pack(files, new Date(0)))).toBe(true);
});

test("the backdrop never puts two characters in one place, at any size and time", () => {
  for (const [width, height] of [[1440, 900], [390, 844], [60, 40]] as const) {
    for (const seconds of [0, 1.3, 77, 100_000]) {
      const glyphs = scene(width, height, seconds, seconds * 10);
      expect(new Set(glyphs.map((g) => `${g.x},${g.y}`)).size).toBe(glyphs.length);
      expect(glyphs.every((g) => g.x >= 0 && g.x * 7 < width && g.y >= 0 && g.y * 12 < height && g.alpha > 0 && g.alpha <= 1 && g.char)).toBe(true);
    }
  }
  const chars = new Set(scene(1440, 900, 1).map((g) => g.char));
  for (const c of "ATGC█░·") expect(chars).toContain(c);
});

test("the scrollbar's thumb covers the whole track and leads back to the same place", () => {
  for (const page of [{ view: 900, total: 1386 }, { view: 900, total: 200_000 }, { view: 300, total: 302 }, { view: 40, total: 400 }]) {
    const end = page.total - page.view;
    const [first, last] = [thumbAt(page, 0)!, thumbAt(page, end)!];
    expect(first.top).toBe(0);
    expect(last.top + last.length).toBeCloseTo(page.view);
    expect(thumbAt(page, end + 500)).toEqual(last);
    if (first.length < page.view) for (const scroll of [0, end / 3, end]) expect(scrollAt(page, thumbAt(page, scroll)!.top)).toBeCloseTo(scroll);
    expect(scrollAt(page, -50)).toBe(0);
  }
  expect(thumbAt({ view: 900, total: 900 }, 0)).toBeNull();
  expect(scrollAt({ view: 900, total: 900 }, 10)).toBe(0);
});

describe("music", () => {
  const HZ = 48_000 / 2048;
  /** Ten seconds at two beats a second: a low thump that fades, over a steady high note. */
  const play = (volume: number, thump = 1) => {
    const ear = new Ear();
    let beats = 0, before = 0;
    for (let f = 0; f < 600; f++) {
      const spectrum = new Float32Array(1024);
      spectrum[Math.round(60 / HZ)] = volume * thump * Math.exp(-((f % 30) / 60) * 12);
      spectrum[Math.round(5000 / HZ)] = volume * 0.2;
      const { beat } = ear.hear(spectrum, HZ, 1 / 60);
      if (beat === 1 && before < 1) beats++;
      before = beat;
    }
    return { beats, sound: ear.sound };
  };
  test("finds each beat, however loud the music is", () => {
    for (const volume of [0.02, 0.2, 1]) expect(Math.abs(play(volume).beats - 20)).toBeLessThanOrEqual(1);
  });
  test("a steady note is no beat, and silence moves nothing", () => {
    expect(play(0.3, 0).beats).toBe(0);
    const { sound } = play(0);
    expect([sound.level, sound.bass, sound.beat]).toEqual([0, 0, 0]);
  });
  test("every number stays between 0 and 1, and the backdrop can draw it", () => {
    const { sound } = play(1);
    for (const n of [...sound.bands, sound.level, sound.bass, sound.beat]) expect(n >= 0 && n <= 1).toBe(true);
    const loud = { on: true, level: 1, bass: 1, beat: 1, bands: new Float32Array(BANDS).fill(1) };
    const glyphs = scene(1440, 900, 3, 0, loud);
    expect(new Set(glyphs.map((g) => `${g.x},${g.y}`)).size).toBe(glyphs.length);
    expect(glyphs.every((g) => g.alpha > 0 && g.alpha <= 1)).toBe(true);
    expect(glyphs.length).toBeGreaterThan(scene(1440, 900, 3, 0, SILENCE).length);
  });
});

describe("search engines and link previews", () => {
  const site = "https://example.org/cells";
  test("a package page describes itself, and nothing in it can break out of its tag", async () => {
    const r = record({ description: 'Reads "CSV" </script><b>' });
    const page = packagePage(site, await new Registry([r], "", NO_METRICS, "/cells").detail(r, r.versions[0]!));
    const html = head(page, site);
    expect(html).toContain(`<link rel="canonical" href="${site}/p/csv" />`);
    expect(html).toContain(`content="${site}/og.png"`);
    expect(html).not.toContain("<b>");
    const data = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map((m) => JSON.parse(m[1]!));
    expect(data.map((d) => d["@type"])).toEqual(["SoftwareSourceCode", "BreadcrumbList"]);
    expect(data[0]).toMatchObject({ description: r.description, version: "0.1.0", license: "https://spdx.org/licenses/MIT.html" });
    expect(html).toContain("index, follow, max-image");
  });
  test("a long description leaves room for the name and Blood's own command", async () => {
    const about = async (over: Partial<PackageRecord>) => {
      const r = record({ description: "word ".repeat(80), ...over });
      return shorten(packagePage(site, await new Registry([r], "").detail(r, r.versions[0]!)).description);
    };
    expect(await about({ id: "csv", name: "csv", official: true })).toContain("Blood package csv 0.1.0, MIT. Add it with blood pkg add csv");
    const community = await about({ id: "@a/thing", name: "thing", official: false });
    expect(community).toContain("Blood package @a/thing 0.1.0");
    expect(community).not.toContain("github:");
  });
  test("internal packages and missing pages stay out of results", async () => {
    const r = record({ internal: true });
    expect(head(packagePage(site, await new Registry([r], "").detail(r, r.versions[0]!)), site)).toContain("noindex");
    const missing = head(mainPages(site, [])[404], site);
    expect(missing).toContain("noindex");
    expect(missing).not.toContain("canonical");
  });
  test("descriptions fit, and the sitemap escapes its addresses", () => {
    expect(shorten("word ".repeat(80)).length).toBeLessThanOrEqual(160);
    expect(shorten(" two\n lines ")).toBe("two lines");
    expect(sitemap(site, [{ path: "p/@a/b&c", changed: "2026-01-02T03:04:05Z" }])).toContain("<loc>https://example.org/cells/p/@a/b&amp;c</loc><lastmod>2026-01-02</lastmod>");
  });
});
