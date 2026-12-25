import { gunzipSync, gzipSync } from "node:zlib";
import tar from "tar-stream";

async function collect(stream: AsyncIterable<unknown>): Promise<Uint8Array<ArrayBuffer>> {
  const chunks: Uint8Array[] = [];
  for await (const chunk of stream) chunks.push(chunk as Uint8Array);
  return Buffer.concat(chunks);
}

/** Regular files of a .tar.gz, by path. */
export async function unpack(archive: Uint8Array): Promise<Map<string, Uint8Array>> {
  const out = new Map<string, Uint8Array>();
  const extract = tar.extract();
  extract.end(gunzipSync(archive));
  for await (const entry of extract) {
    const bytes = await collect(entry);
    if (entry.header.type === "file") out.set(entry.header.name, bytes);
  }
  return out;
}

/** A .tar.gz of these files, the same bytes every time for the same `mtime`. */
export async function pack(files: Map<string, Uint8Array>, mtime: Date): Promise<Uint8Array<ArrayBuffer>> {
  const archive = tar.pack();
  const bytes = collect(archive);
  for (const [name, data] of files) archive.entry({ name, mtime }, Buffer.from(data));
  archive.finalize();
  return gzipSync(await bytes);
}
