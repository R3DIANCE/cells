import path from "node:path";
import index from "./index.html";
import { archive } from "./server/archive";
import { Registry, type Query } from "./server/registry";
import { Stats } from "./server/stats";
import type { Sort } from "./shared/types";

const root = path.join(import.meta.dir, "..");
const data = process.env.CELLS_DATA ?? path.join(root, "data");
const indexDir = process.env.CELLS_INDEX ?? path.join(root, "index");
const dist = path.join(root, "dist");
const production = process.env.NODE_ENV === "production";

const stats = new Stats(path.join(data, "stats.sqlite"));
const registry = await Registry.load(indexDir, stats.counts);

// Picks up a pulled index without a restart.
const stateFile = path.join(indexDir, "state.json");
let modified = Bun.file(stateFile).lastModified;
setInterval(async () => {
  const now = Bun.file(stateFile).lastModified;
  if (now === modified) return;
  try {
    await registry.reload();
    modified = now;
  } catch (e) {
    console.error("could not reload the index", e);
  }
}, 30_000).unref();

const error = (status: number, message: string) => Response.json({ error: message }, { status });

function visitor(req: Request, server: Bun.Server<undefined>) {
  // Only a proxy you run can be trusted to set this header.
  const forwarded = process.env.TRUST_PROXY === "1" ? req.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() : null;
  return { ip: forwarded || server.requestIP(req)?.address || "", agent: req.headers.get("user-agent") ?? "" };
}

function query(url: URL): Query {
  const p = url.searchParams;
  const list = (key: string) => p.getAll(key).filter(Boolean).slice(0, 30);
  return {
    q: (p.get("q") ?? "").slice(0, 200),
    category: list("category"),
    cap: list("cap"),
    status: list("status"),
    source: list("source"),
    sort: p.get("sort") as Sort | null,
    page: Number.parseInt(p.get("page") ?? "1", 10) || 1,
  };
}

/** Package named by the rest of the path, which may hold a slash: `/api/packages/@owner/name`. */
function named(url: URL, prefix: string) {
  try {
    return registry.get(decodeURIComponent(url.pathname.slice(prefix.length)));
  } catch {
    return undefined;
  }
}

const CSP =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self' data:; " +
  "object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";

/** The built app, with the title and description of the requested page filled in for crawlers and link previews. */
async function page(url: URL): Promise<Response> {
  let title = "Cells: packages for Blood";
  let description = "Search packages for the Blood language by category, capability, version, downloads and visits.";
  let status = 200;
  if (url.pathname.startsWith("/p/")) {
    const record = named(url, "/p/");
    if (record) [title, description] = [`${record.id} · Cells`, record.description];
    else [title, status] = ["Not found · Cells", 404];
  } else if (!["/", "/packages", "/publish"].includes(url.pathname)) [title, status] = ["Not found · Cells", 404];
  const html = (await Bun.file(path.join(dist, "index.html")).text())
    .replace(/<title>[^<]*<\/title>/, () => `<title>${Bun.escapeHTML(title)}</title>`)
    .replace(/(<meta name="description" content=")[^"]*/, (_, tag: string) => tag + Bun.escapeHTML(description));
  return new Response(html, {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "content-security-policy": CSP,
      "x-content-type-options": "nosniff",
      "referrer-policy": "strict-origin-when-cross-origin",
    },
  });
}

async function asset(url: URL, gzip: boolean): Promise<Response | null> {
  const file = path.join(dist, path.posix.normalize(url.pathname));
  if (!file.startsWith(dist + path.sep) || /\.(map|html)$/.test(file)) return null;
  const body = Bun.file(file);
  if (!(await body.exists())) return null;
  // Bun puts a content hash in the names of everything it bundles.
  const headers = {
    "content-type": body.type,
    "cache-control": "public, max-age=31536000, immutable",
    "x-content-type-options": "nosniff",
    vary: "accept-encoding",
  };
  if (!gzip || !/\.(js|css|svg)$/.test(file)) return new Response(body, { headers });
  let small = compressed.get(file);
  if (!small) compressed.set(file, (small = Bun.gzipSync(await body.bytes())));
  return new Response(small, { headers: { ...headers, "content-encoding": "gzip" } });
}
const compressed = new Map<string, Uint8Array<ArrayBuffer>>();

/** The production site: built files, or the app for every other path. */
async function serveBuilt(req: Request): Promise<Response> {
  if (req.method !== "GET" && req.method !== "HEAD") return error(405, "method not allowed");
  const url = new URL(req.url);
  return (await asset(url, /\bgzip\b/.test(req.headers.get("accept-encoding") ?? ""))) ?? page(url);
}

const server = Bun.serve({
  port: Number(process.env.PORT ?? 3000),
  routes: {
    "/api/stats": () => Response.json(registry.stats()),
    "/api/packages": (req) => Response.json(registry.search(query(new URL(req.url)))),
    "/api/packages/*": async (req) => {
      const url = new URL(req.url);
      const record = named(url, "/api/packages/");
      if (!record) return error(404, "no such package");
      const version = registry.version(record, url.searchParams.get("version"));
      return version ? Response.json(await registry.detail(record, version)) : error(404, "no such version");
    },
    "/api/visits/*": {
      POST(req, server) {
        const record = named(new URL(req.url), "/api/visits/");
        if (!record) return error(404, "no such package");
        return Response.json({ counted: stats.record("visit", record.id, "", visitor(req, server)) });
      },
    },
    "/api/download/*": {
      async GET(req, server) {
        const url = new URL(req.url);
        const record = named(url, "/api/download/");
        if (!record) return error(404, "no such package");
        const version = registry.version(record, url.searchParams.get("version"));
        if (!version) return error(404, "no such version");
        let file: string;
        try {
          file = await archive(path.join(data, "archives"), record, version);
        } catch (e) {
          console.error(e);
          return error(502, "could not build the archive from GitHub, try again later");
        }
        stats.record("download", record.id, version.version, visitor(req, server));
        return new Response(Bun.file(file), {
          headers: {
            "content-type": "application/gzip",
            "content-disposition": `attachment; filename="${record.name}-${version.version}.tar.gz"`,
          },
        });
      },
    },
    "/api/*": () => error(404, "no such endpoint"),
    "/*": production ? serveBuilt : index,
  },
  development: !production && { hmr: true, console: true },
});

console.log(`cells is running at ${server.url}`);
