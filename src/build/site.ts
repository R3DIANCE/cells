import path from "node:path";
import type { Metrics } from "../shared/types";
import { NO_METRICS, readRecords, Registry } from "./registry";

const root = path.join(import.meta.dir, "../..");
export const INDEX_DIR = process.env.CELLS_INDEX ?? path.join(root, "index");
export const METRICS_FILE = path.join(root, "data/metrics.json");

/** Writes the JSON the pages load: `data/index.json`, `data/p/<id>.json` and `data/p/<id>/<version>.json`. */
export async function writeData(out: string, base: string): Promise<Registry> {
  const file = Bun.file(METRICS_FILE);
  const metrics: Metrics = (await file.exists()) ? await file.json() : NO_METRICS;
  if (!metrics.capturedAt) console.warn("no usage numbers yet: run `bun run metrics`");
  const registry = new Registry(await readRecords(INDEX_DIR), INDEX_DIR, metrics, base);
  await Bun.write(path.join(out, "data/index.json"), JSON.stringify(registry.site()));
  for (const record of registry.all()) {
    const shown = registry.summary(record).version;
    await Promise.all(
      record.versions.map(async (v) => {
        const json = JSON.stringify(await registry.detail(record, v));
        await Bun.write(path.join(out, "data/p", record.id, `${v.version}.json`), json);
        if (v.version === shown) await Bun.write(path.join(out, "data/p", `${record.id}.json`), json);
      }),
    );
  }
  return registry;
}
