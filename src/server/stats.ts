import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import path from "node:path";
import type { Counts } from "../shared/types";

export type Kind = "visit" | "download";
const BOT = /bot|crawl|spider|slurp|preview|headless|monitor|^$/i;
const today = () => new Date().toISOString().slice(0, 10);

/**
 * Daily totals per package. Repeats by one visitor on one day count once.
 * Visitors are known only by a hash whose salt is random, kept in memory and replaced every day.
 */
export class Stats {
  private db: Database;
  private seen = new Set<string>();
  private salt = crypto.randomUUID();
  private day = today();
  private cache: { at: number; counts: Map<string, Counts> } | null = null;

  constructor(file: string) {
    if (file !== ":memory:") mkdirSync(path.dirname(file), { recursive: true });
    this.db = new Database(file, { create: true, strict: true });
    this.db.run("PRAGMA journal_mode = WAL");
    this.db.run(`CREATE TABLE IF NOT EXISTS hits (
      day TEXT NOT NULL, kind TEXT NOT NULL, id TEXT NOT NULL, version TEXT NOT NULL, count INTEGER NOT NULL,
      PRIMARY KEY (id, kind, day, version)
    ) WITHOUT ROWID`);
  }

  /** Returns whether the hit was counted. */
  record(kind: Kind, id: string, version: string, visitor: { ip: string; agent: string }): boolean {
    // Command-line downloads are real downloads, so only visits are limited to browsers.
    if (kind === "visit" && BOT.test(visitor.agent)) return false;
    const day = today();
    if (day !== this.day || this.seen.size > 1_000_000) {
      this.day = day;
      this.salt = crypto.randomUUID();
      this.seen.clear();
    }
    const key = Bun.hash([this.salt, visitor.ip, visitor.agent, kind, id, kind === "download" ? version : ""].join("\0")).toString(36);
    if (this.seen.has(key)) return false;
    this.seen.add(key);
    this.db
      .query("INSERT INTO hits VALUES (?, ?, ?, ?, 1) ON CONFLICT DO UPDATE SET count = count + 1")
      .run(day, kind, id, version);
    this.cache = null;
    return true;
  }

  counts = (): Map<string, Counts> => {
    if (this.cache && Date.now() - this.cache.at < 60_000) return this.cache.counts;
    const since = new Date(Date.now() - 29 * 864e5).toISOString().slice(0, 10);
    const rows = this.db
      .query<{ id: string; kind: Kind; total: number; recent: number }, [string]>(
        "SELECT id, kind, SUM(count) AS total, SUM(CASE WHEN day >= ? THEN count ELSE 0 END) AS recent FROM hits GROUP BY id, kind",
      )
      .all(since);
    const counts = new Map<string, Counts>();
    for (const r of rows) {
      const c = counts.get(r.id) ?? { downloads: 0, downloads30: 0, visits: 0, visits30: 0 };
      if (r.kind === "download") [c.downloads, c.downloads30] = [r.total, r.recent];
      else [c.visits, c.visits30] = [r.total, r.recent];
      counts.set(r.id, c);
    }
    this.cache = { at: Date.now(), counts };
    return counts;
  };

  close(): void {
    this.db.close();
  }
}
