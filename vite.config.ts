import path from "node:path";
import tailwind from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { writeData } from "./src/build/site.ts";

const root = import.meta.dirname;
const devData = path.join(root, ".cache/site");

/** Without this, the dev server would answer a missing data file with the home page. */
const missingData: Plugin = {
  name: "missing-data",
  configureServer: (server) => () => {
    server.middlewares.use((req, res, next) => {
      if (!req.originalUrl?.startsWith("/data/")) return next();
      res.statusCode = 404;
      res.end();
    });
  },
};

/** `vite` is the development server. The published site is written by build.ts. */
export default defineConfig(async ({ command }) => {
  if (command === "serve") await writeData(devData, "");
  return {
    root: path.join(root, "src"),
    publicDir: command === "serve" ? devData : (false as const),
    plugins: [react(), tailwind(), missingData],
    resolve: { alias: { "@": path.join(root, "src") } },
    server: { port: Number(process.env.PORT ?? 3000) },
    build: { outDir: path.join(root, "dist"), emptyOutDir: true },
  };
});
