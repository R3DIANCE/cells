import { INSTALL, packageTitle, TITLES } from "../shared/seo.ts";
import type { PackageDetail, PackageSummary } from "../shared/types.ts";
import { escapeHtml } from "./readme.ts";

export interface Page {
  /** Path inside the site, such as `p/csv`. Empty for the home page, null for pages without an address of their own. */
  path: string | null;
  title: string;
  description: string;
  /** Left out of search results. */
  hidden?: boolean;
  /** schema.org descriptions of what the page is about. */
  data?: object[];
  /** Plain content for readers and crawlers that don't run scripts. */
  body: string;
}

/** Shows Google Search Console who owns the site. Google reads it on the home page. */
const GOOGLE = "z9pAI7_n-nUeZwmqYHJl0AWO0fFE_TfUCSQRhzc7lKY";

/** What og.png shows. */
const ALT = "Cells: packages for the Blood language, from their Git tags. blood pkg add csv";

/** Search results show about this much. */
const LONGEST = 160;
export const shorten = (text: string, most = LONGEST) => {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length <= most ? flat : `${flat.slice(0, most - 1).replace(/\s+\S*$/, "").replace(/[\s,;:.]+$/, "")}…`;
};

/** JSON inside a script element, where `<` could end it. */
const jsonLd = (data: object) => `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>`;

/** Everything in `<head>` that search engines and link previews read, apart from the title. `version` changes with
 * the picture, because apps such as Discord keep showing the one they saw first at an address. */
export function head(page: Page, site: string, version = ""): string {
  const [title, description] = [escapeHtml(page.title), escapeHtml(shorten(page.description))];
  const url = page.path === null ? null : escapeHtml(`${site}/${encodeURI(page.path)}`);
  const image = escapeHtml(`${site}/og.png${version && `?v=${version}`}`);
  return [
    `<meta name="description" content="${description}" />`,
    `<meta name="robots" content="${page.hidden ? "noindex, follow" : "index, follow, max-image-preview:large, max-snippet:-1"}" />`,
    page.path === "" && `<meta name="google-site-verification" content="${GOOGLE}" />`,
    url && `<link rel="canonical" href="${url}" />`,
    `<meta property="og:site_name" content="Cells" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:locale" content="en_US" />`,
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${description}" />`,
    url && `<meta property="og:url" content="${url}" />`,
    `<meta property="og:image" content="${image}" />`,
    `<meta property="og:image:type" content="image/png" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta property="og:image:alt" content="${ALT}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${title}" />`,
    `<meta name="twitter:description" content="${description}" />`,
    `<meta name="twitter:image" content="${image}" />`,
    `<meta name="twitter:image:alt" content="${ALT}" />`,
    ...(page.data ?? []).map((d) => jsonLd({ "@context": "https://schema.org", ...d })),
  ].filter(Boolean).join("\n    ");
}

const trail = (site: string, ...steps: [name: string, path: string][]) => ({
  "@type": "BreadcrumbList",
  itemListElement: [["Cells", ""] as const, ...steps].map(([name, path], i) => ({
    "@type": "ListItem", position: i + 1, name, item: `${site}/${encodeURI(path)}`,
  })),
});

const list = (site: string, packages: PackageSummary[]) =>
  `<ul>${packages.map((p) => `<li><a href="${escapeHtml(`${site}/p/${encodeURI(p.id)}`)}">${escapeHtml(p.id)}</a> ${escapeHtml(p.version)}: ${escapeHtml(p.description)}</li>`).join("")}</ul>`;

/** The pages that are not about one package. `packages` are the listed ones. */
export function mainPages(site: string, packages: PackageSummary[]): Record<"index" | "packages" | "publish" | "404", Page> {
  const popular = [...packages].sort((a, b) => b.uses - a.uses);
  return {
    index: {
      path: "", title: TITLES.home,
      description: `Search ${packages.length} packages for the Blood programming language, see what each one can access, and add them with blood pkg.`,
      data: [{
        "@type": "WebSite", name: "Cells", alternateName: "Cells for Blood", url: `${site}/`, inLanguage: "en",
        author: { "@type": "Person", name: "R3DIANCE", url: "https://github.com/R3DIANCE" },
        potentialAction: {
          "@type": "SearchAction",
          target: { "@type": "EntryPoint", urlTemplate: `${site}/packages?q={search_term_string}` },
          "query-input": "required name=search_term_string",
        },
      }],
      body: `<h1>Cells: packages for Blood</h1><p>${packages.length} packages for the Blood language. Every version comes from a Git tag, and each one lists what it can access before you add it.</p><h2>Install Blood</h2><p>In PowerShell. It also puts blood.exe on your PATH.</p><pre>${INSTALL}</pre><p>Then add a package:</p><pre>blood pkg add csv</pre><h2>Popular packages</h2>${list(site, popular.slice(0, 20))}`,
    },
    packages: {
      path: "packages", title: TITLES.packages,
      description: `All ${packages.length} indexed packages for the Blood language. Filter by category, capability and status, sort by usage, and add them with blood pkg.`,
      data: [trail(site, ["Packages", "packages"])],
      body: `<h1>Blood packages</h1>${list(site, popular)}`,
    },
    publish: {
      path: "publish", title: TITLES.publish,
      description: "List your Blood package on Cells: push a Git tag and register the repository once. Everyone can then find it and add it with blood pkg.",
      data: [trail(site, ["Publish", "publish"])],
      body: `<h1>Publish a Blood package</h1><p>Describe the package in package.blood, push a version tag such as v0.1.0, and add the repository to <a href="https://github.com/R3DIANCE/cells/edit/main/index/sources.json">index/sources.json</a> once.</p>`,
    },
    404: { path: null, title: TITLES.missing, description: "This page does not exist. Browse every package for the Blood language instead.", hidden: true, body: "<h1>Not found</h1>" },
  };
}

export function packagePage(site: string, d: PackageDetail): Page {
  const { record: r, current: v } = d;
  const path = `p/${r.id}`;
  const about = r.description.trim().replace(/[.\s]+$/, "");
  const access = v.caps === null ? "" : v.caps.length === 0 ? " Needs no access to files, network or anything else." : ` Can access ${v.caps.join(", ")}.`;
  // Only Blood's own packages have a command short enough to leave room for what the package does.
  const facts = `Blood package ${r.id} ${v.version}${r.license ? `, ${r.license}` : ""}.${r.official && !r.removedIn ? ` Add it with ${d.install.at(-1)}.` : ""}`;
  const summary = shorten(about, Math.max(50, LONGEST - facts.length - 2));
  return {
    path, title: packageTitle(r.id), hidden: r.internal,
    // A long summary is cut short, so that the name and the command still show.
    description: `${summary && `${summary}${summary.endsWith("…") ? "" : "."} `}${facts}${access}`,
    data: [
      {
        "@type": "SoftwareSourceCode", name: r.id, description: r.description, url: `${site}/${encodeURI(path)}`,
        codeRepository: d.links.repository, programmingLanguage: "Blood", version: v.version,
        dateCreated: r.versions.at(-1)!.publishedAt, dateModified: v.publishedAt,
        ...(r.license && { license: /^[\w.+-]+$/.test(r.license) ? `https://spdx.org/licenses/${r.license}.html` : r.license }),
        ...(r.category && { keywords: r.category }),
      },
      trail(site, ["Packages", "packages"], [r.id, path]),
    ],
    body: `<h1>${escapeHtml(r.id)} ${escapeHtml(v.version)}</h1><p>${escapeHtml(r.description)}</p><pre>${d.install.map(escapeHtml).join("\n")}</pre>${d.readmeHtml ?? ""}<p><a href="${escapeHtml(d.links.source)}">Source</a></p>`,
  };
}

/** `pages` are paths with the time they last changed, if known. */
export function sitemap(site: string, pages: { path: string; changed?: string }[]): string {
  const urls = pages.map(({ path, changed }) =>
    `  <url><loc>${escapeHtml(`${site}/${encodeURI(path)}`)}</loc>${changed ? `<lastmod>${changed.slice(0, 10)}</lastmod>` : ""}</url>\n`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("")}</urlset>\n`;
}

export const manifest = (base: string) => JSON.stringify({
  name: "Cells: packages for Blood", short_name: "Cells", description: "Package index for the Blood language.",
  start_url: `${base}/`, scope: `${base}/`, display: "minimal-ui", background_color: "#0a0a0a", theme_color: "#0a0a0a",
  icons: [192, 512].map((s) => ({ src: `${base}/icon-${s}.png`, sizes: `${s}x${s}`, type: "image/png" })),
});
