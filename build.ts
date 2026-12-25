import tailwind from "bun-plugin-tailwind";
import { rm } from "node:fs/promises";
import path from "node:path";
import { writeData } from "./src/build/site";

/** Builds the static site into `dist/`. SITE_URL is where it will be served, such as https://you.github.io/cells */
const site = (process.env.SITE_URL ?? "http://localhost").replace(/\/+$/, "");
const base = new URL(site).pathname.replace(/\/$/, "");
const outdir = path.join(import.meta.dir, "dist");
await rm(outdir, { recursive: true, force: true });

await Bun.build({
  entrypoints: [path.join(import.meta.dir, "src/index.html")],
  outdir,
  // Pages live at several depths, so asset links have to be absolute.
  publicPath: `${base}/`,
  plugins: [tailwind],
  minify: true,
  target: "browser",
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
});

const registry = await writeData(outdir, base);

const CSP =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; " +
  "font-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'";
const template = (await Bun.file(path.join(outdir, "index.html")).text())
  .replace('<meta name="base" content="" />', `<meta name="base" content="${base}" />`)
  .replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`);
if (!template.includes(`name="base" content="${base}"`) || !template.includes("Content-Security-Policy")) {
  throw new Error("src/index.html no longer has the tags this script fills in");
}

/** One HTML file per page, so each has its own title, description and a 200 status. */
async function page(file: string, title: string, description?: string): Promise<void> {
  let html = template.replace(/<title>[^<]*<\/title>/, () => `<title>${Bun.escapeHTML(title)}</title>`);
  if (description) {
    html = html.replace(/(<meta name="description" content=")[^"]*/, (_, tag: string) => tag + Bun.escapeHTML(description));
  }
  await Bun.write(path.join(outdir, file), html);
}
const records = registry.all();
await Promise.all([
  page("index.html", "Cells: packages for Blood"),
  page("packages.html", "Packages · Cells"),
  page("publish.html", "Publish · Cells"),
  page("404.html", "Not found · Cells"),
  ...records.map((r) => page(`p/${r.id}.html`, `${r.id} · Cells`, r.description)),
  Bun.write(
    path.join(outdir, "sitemap.txt"),
    ["", "packages", "publish", ...records.filter((r) => !r.internal).map((r) => `p/${r.id}`)].map((p) => `${site}/${p}\n`).join(""),
  ),
]);
console.log(`built ${records.length} packages for ${site}`);
