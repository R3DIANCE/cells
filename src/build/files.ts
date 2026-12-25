import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

/** Contents of a file, or null if there is none. */
export const readText = (file: string): Promise<string | null> =>
  readFile(file, "utf8").catch((e: NodeJS.ErrnoException) => {
    if (e.code === "ENOENT") return null;
    throw e;
  });

export async function readJson<T>(file: string, fallback: T): Promise<T> {
  const text = await readText(file);
  return text === null ? fallback : (JSON.parse(text) as T);
}

/** Writes a file, creating its folder. */
export async function write(file: string, data: string | Uint8Array): Promise<void> {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, data);
}

/** Every JSON file below `dir`, relative to it, with forward slashes. */
export async function jsonFiles(dir: string): Promise<string[]> {
  const files = await readdir(dir, { recursive: true });
  return files.filter((f) => f.endsWith(".json")).map((f) => f.replaceAll("\\", "/")).sort();
}
