import { copyFile, readFile } from "node:fs/promises";
import path from "node:path";
import { build } from "vite";
import { write } from "./src/build/files.ts";
import { escapeHtml } from "./src/build/readme.ts";
import { writeData } from "./src/build/site.ts";

/** Builds the static site into `dist/`. SITE_URL is where it will be served, such as https://you.github.io/cells */
const site = (process.env.SITE_URL ?? "http://localhost").replace(/\/+$/, "");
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

/** One HTML file per page, so each has its own title, description and a 200 status. */
async function page(file: string, title: string, description?: string): Promise<void> {
  let html = template.replace(/<title>[^<]*<\/title>/, () => `<title>${escapeHtml(title)}</title>`);
  if (description) {
    html = html.replace(/(<meta name="description" content=")[^"]*/, (_, tag: string) => tag + escapeHtml(description));
  }
  await write(path.join(outdir, file), html);
}
// Served next to the pages, for `irm <site>/install.ps1 | iex`.
await copyFile(path.join(import.meta.dirname, "cli/install.ps1"), path.join(outdir, "install.ps1"));

const records = registry.all();
await Promise.all([
  page("index.html", "Cells: packages for Blood"),
  page("packages.html", "Packages · Cells"),
  page("cli.html", "Command line · Cells", "A package manager for the Blood language, written in Blood. Search, add and update packages from the terminal."),
  page("publish.html", "Publish · Cells"),
  page("404.html", "Not found · Cells"),
  ...records.map((r) => page(`p/${r.id}.html`, `${r.id} · Cells`, r.description)),
  write(
    path.join(outdir, "sitemap.txt"),
    ["", "packages", "cli", "publish", ...records.filter((r) => !r.internal).map((r) => `p/${r.id}`)].map((p) => `${site}/${p}\n`).join(""),
  ),
]);
console.log(`built ${records.length} packages for ${site}`);
