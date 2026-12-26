export interface CatalogEntry { category: string; description: string; early: boolean; primary: boolean }
export interface Catalog { entries: Map<string, CatalogEntry>; unaudited: Set<string> }

/**
 * Reads a Markdown package list: `## Category` headings over
 * "- `name`, `other` (early): description" lines, plus a warning naming unaudited packages.
 */
export function parseCatalog(markdown: string): Catalog {
  const entries: Catalog["entries"] = new Map();
  const unaudited: Catalog["unaudited"] = new Set();
  let category = "";
  for (const line of markdown.split(/\r?\n/)) {
    const heading = /^##\s+(.+)$/.exec(line);
    if (heading) category = heading[1]!.trim();
    if (/^>.*unaudited/i.test(line)) for (const m of line.matchAll(/`([^`]+)`/g)) unaudited.add(m[1]!);
    const item = /^[-*]\s+((?:`[^`]+`(?:,\s*)?)+)\s*(\(early\))?\s*:\s*(.+)$/.exec(line);
    if (!item || !category) continue;
    [...item[1]!.matchAll(/`([^`]+)`/g)].forEach((m, i) =>
      entries.set(m[1]!, { category, description: item[3]!.trim(), early: !!item[2], primary: i === 0 }),
    );
  }
  return { entries, unaudited };
}

/** Markdown links as plain text. Descriptions are shown without markup. */
export const unlink = (text: string) => text.replace(/\[([^\]]+)\]\([^)\s]*\)/g, "$1");

/** First sentence that says what a package does, from its doc comment or README. */
export function summarize(text: string): string {
  const paragraph = text
    .replace(/```[\s\S]*?```/g, "")
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s+/g, " ").trim())
    .find((p) => p && !/^(#|!\[|\[!|<|>|\||[-*] )/.test(p) && !/unaudited/i.test(p));
  if (!paragraph) return "";
  const body = unlink(paragraph).replace(/^`[\w.]+`\s*:\s*/, "");
  const sentence = /^.*?[.!?](?=\s|$)/.exec(body)?.[0] ?? body;
  return sentence.length > 180 ? `${sentence.slice(0, 180).replace(/\s+\S*$/, "")}…` : sentence.replace(/\.$/, "");
}
