import { createHash } from "node:crypto";
import { copyFile, readFile } from "node:fs/promises";
import path from "node:path";
import { build } from "vite";
import { readJson, write } from "./src/build/files.ts";
import { escapeHtml } from "./src/build/readme.ts";
import { head, mainPages, manifest, packagePage, sitemap, type Page } from "./src/build/seo.ts";
import { NO_METRICS } from "./src/build/registry.ts";
import { METRICS_FILE, writeData } from "./src/build/site.ts";
import { latest } from "./src/shared/github.ts";
import type { Metrics } from "./src/shared/types.ts";

/** Builds the static site into `dist/`. SITE_URL is where it will be served, such as https://you.github.io/cells */
// Parsing it also puts the host in lower case, so every page has one address.
const site = new URL(process.env.SITE_URL ?? "http://localhost").href.replace(/\/+$/, "");
const base = new URL(site).pathname.replace(/\/$/, "");
const outdir = path.join(import.meta.dirname, "dist");

// Pages live at several depths, so asset links have to be absolute.
await build({ configFile: path.join(import.meta.dirname, "vite.config.ts"), base: `${base}/`, logLevel: "warn" });

const registry = await writeData(outdir, base);

const CSP =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; " +
  "font-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'";
const template = (await readFile(path.join(outdir, "index.html"), "utf8"))
  .replace('<meta name="base" content="" />', `<meta name="base" content="${base}" />`)
  .replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`);
if (!template.includes(`name="base" content="${base}"`) || !template.includes("Content-Security-Policy")) {
  throw new Error("src/index.html no longer has the tags this script fills in");
}

const image = createHash("sha256").update(await readFile(path.join(import.meta.dirname, "src/images/og.png"))).digest("hex").slice(0, 8);
/** One HTML file per page, so each has its own title, description and a 200 status. */
async function writePage(file: string, page: Page): Promise<void> {
  const html = template
    .replace(/<title>[^<]*<\/title>/, () => `<title>${escapeHtml(page.title)}</title>`)
    .replace(/<meta name="description"[^>]*>/, () => head(page, site, image))
    .replace("</head>", () => `  <link rel="manifest" href="${base}/site.webmanifest" />\n    <link rel="apple-touch-icon" href="${base}/icon-180.png" />\n  </head>`)
    .replace("</body>", () => `  <noscript><main class="page prose">${page.body}</main></noscript>\n  </body>`);
  await write(path.join(outdir, file), html);
}
// Shows Google Search Console who owns the site. It has to stay for as long as the site is listed there.
const GOOGLE = "google5728b6513feeb661.html";
await copyFile(path.join(import.meta.dirname, "src", GOOGLE), path.join(outdir, GOOGLE));

const records = registry.all();
const listed = registry.site().packages;
const pages = mainPages(site, listed);
await Promise.all([
  ...["og.png", "icon-180.png", "icon-192.png", "icon-512.png"].map((f) => copyFile(path.join(import.meta.dirname, "src/images", f), path.join(outdir, f))),
  ...Object.entries(pages).map(([name, page]) => writePage(`${name}.html`, page)),
  // The former address of the list, see lib/router.ts. Its canonical address is the home page.
  writePage("packages.html", pages.index),
  ...records.map(async (r) => writePage(`p/${r.id}.html`, packagePage(site, await registry.detail(r, latest(r.versions))))),
  write(path.join(outdir, "site.webmanifest"), manifest(base)),
  // The next build falls back to these numbers when GitHub cannot be read, see site.yml.
  readJson<Metrics>(METRICS_FILE, NO_METRICS).then((m) => write(path.join(outdir, "data/metrics.json"), JSON.stringify(m))),
  // Crawlers only read this one when the site has a domain of its own.
  write(path.join(outdir, "robots.txt"), `User-agent: *\nAllow: /\nSitemap: ${site}/sitemap.xml\n`),
  write(path.join(outdir, "sitemap.xml"), sitemap(site, [
    ...["", "publish"].map((p) => ({ path: p })),
    ...listed.map((p) => ({ path: `p/${p.id}`, changed: p.updatedAt })),
  ])),
]);
console.log(`built ${records.length} packages for ${site}`);
