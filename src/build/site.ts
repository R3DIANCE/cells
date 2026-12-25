import path from "node:path";
import { readJson, write } from "./files.ts";
import type { Metrics } from "../shared/types.ts";
import { NO_METRICS, readRecords, Registry } from "./registry.ts";

const root = path.join(import.meta.dirname, "../..");
export const INDEX_DIR = process.env.CELLS_INDEX ?? path.join(root, "index");
export const METRICS_FILE = path.join(root, "data/metrics.json");

/** Writes the JSON the pages load: `data/index.json`, `data/p/<id>.json` and `data/p/<id>/<version>.json`. */
export async function writeData(out: string, base: string): Promise<Registry> {
  const metrics = await readJson<Metrics>(METRICS_FILE, NO_METRICS);
  if (!metrics.capturedAt) console.warn("no usage numbers yet: run the `metrics` script");
  const registry = new Registry(await readRecords(INDEX_DIR), INDEX_DIR, metrics, base);
  await write(path.join(out, "data/index.json"), JSON.stringify(registry.site()));
  for (const record of registry.all()) {
    const shown = registry.summary(record).version;
    await Promise.all(
      record.versions.map(async (v) => {
        const json = JSON.stringify(await registry.detail(record, v));
        await write(path.join(out, "data/p", record.id, `${v.version}.json`), json);
        if (v.version === shown) await write(path.join(out, "data/p", `${record.id}.json`), json);
      }),
    );
  }
  return registry;
}
