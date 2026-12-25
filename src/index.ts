import path from "node:path";
import { writeData } from "./build/site";
import index from "./index.html";

/** Development server. The published site is static, see build.ts. */
const out = path.join(import.meta.dir, "../.cache/site");
await writeData(out, "");

const server = Bun.serve({
  port: Number(process.env.PORT ?? 3000),
  routes: {
    "/data/*": async (req) => {
      const file = path.join(out, path.posix.normalize(decodeURIComponent(new URL(req.url).pathname)));
      if (!file.startsWith(out + path.sep) || !(await Bun.file(file).exists())) return new Response(null, { status: 404 });
      return new Response(Bun.file(file));
    },
    "/*": index,
  },
  development: { hmr: true, console: true },
});
console.log(`cells is running at ${server.url}`);
