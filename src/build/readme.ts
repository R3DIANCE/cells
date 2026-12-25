import path from "node:path";
import MarkdownIt, { type Token } from "markdown-it";

export interface ReadmeContext {
  title: string;
  repo: string;
  commit: string;
  /** Package folder in the repository. */
  folder: string;
  /** Page of the package indexed at a folder of the same repository. */
  packageAt(folder: string): string | null;
}

const ENTITIES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#x27;" };
export const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ENTITIES[c]!);

const KEYWORDS = new Set(
  ("as assert break const continue defer else enum export fail fails false fn for grants if impl import in is let loop match move mut " +
    "namespace needs none or priv provide pub return self spawn struct test trait true try type union unsafe use where while").split(" "),
);
const BLOOD = /(\/\/[^\n]*)|(r(#+)"[\s\S]*?"\3|"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)')|(@?[A-Za-z_]\w*)|(\b\d[\w.]*)|([\s\S])/g;

/** Colours Blood source the way blood-lang.org does. */
export function highlight(code: string): string {
  return code.replace(BLOOD, (all, comment, string, _hashes, word, number) => {
    const kind = comment ? "c" : string || number ? "s"
      : word ? (KEYWORDS.has(word) ? "k" : word.startsWith("@") ? "a" : /^[A-Z]|^([ui](8|16|32|64)|usize|str|bool|f(32|64))$/.test(word) ? "t" : null)
      : null;
    return kind ? `<i class="tk-${kind}">${escapeHtml(all)}</i>` : escapeHtml(all);
  });
}

const EXTERNAL = "nofollow noopener";
const hasScheme = (href: string) => /^[a-z][\w+.-]*:|^\/\//i.test(href);

/** Resolves a link relative to the package folder. Null when it leaves the repository. */
function inRepository(href: string, ctx: ReadmeContext) {
  const [file = "", hash] = href.split("#");
  const full = path.posix.normalize(path.posix.join(file.startsWith("/") ? "" : ctx.folder, file)).replace(/^\/+|\/+$/g, "");
  return full.startsWith("..") ? null : { full, hash: hash ? `#${hash}` : "" };
}

/** Attributes of a link. Without an `href`, it is not one that may be followed. */
function linkTo(href: string, ctx: ReadmeContext): [string, string][] {
  if (href.startsWith("#")) return [["href", `#readme-${href.slice(1)}`]];
  if (/^https?:\/\//i.test(href)) return [["href", href], ["rel", EXTERNAL]];
  const target = hasScheme(href) ? null : inRepository(href, ctx);
  if (!target) return [];
  const page = ctx.packageAt(target.full.replace(/\/?(README\.md)?$/i, ""));
  return page
    ? [["href", page]]
    : [["href", `https://github.com/${ctx.repo}/blob/${ctx.commit}/${target.full}${target.hash}`], ["rel", EXTERNAL]];
}

function imageAt(src: string, ctx: ReadmeContext): string | null {
  if (/^https:\/\//i.test(src)) return src;
  const target = hasScheme(src) ? null : inRepository(src, ctx);
  return target && `https://raw.githubusercontent.com/${ctx.repo}/${ctx.commit}/${target.full}`;
}

/** What the rules know about the README being rendered. */
type Env = { ctx: ReadmeContext; ids: Map<string, number> };
const text = (token: Token, name: string) => String(token.attrGet(name) ?? "").trim();

// `html: false` prints raw HTML as text. The rules below decide every link, image and id.
const md = new MarkdownIt({ html: false, linkify: true });
md.linkify.set({ fuzzyLink: false, fuzzyEmail: false });

md.renderer.rules.link_open = (tokens, i, options, env, self) => {
  const token = tokens[i]!;
  const title = token.attrGet("title");
  token.attrs = linkTo(text(token, "href"), (env as Env).ctx);
  if (title) token.attrSet("title", title);
  return self.renderToken(tokens, i, options);
};
const image = md.renderer.rules.image!;
md.renderer.rules.image = (tokens, i, options, env, self) => {
  const src = imageAt(text(tokens[i]!, "src"), (env as Env).ctx);
  if (!src) return "";
  tokens[i]!.attrSet("src", src);
  tokens[i]!.attrSet("loading", "lazy");
  return image(tokens, i, options, env, self);
};
md.renderer.rules.heading_open = (tokens, i, options, env, self) => {
  const { ids } = env as Env;
  const title = (tokens[i + 1]!.children ?? []).map((t) => (t.type === "text" || t.type === "code_inline" ? t.content : "")).join("");
  const slug = title.toLowerCase().trim().replace(/[^\p{L}\p{N}\s_-]/gu, "").replace(/\s/g, "-");
  const seen = ids.get(slug) ?? 0;
  ids.set(slug, seen + 1);
  // The prefix keeps README headings from colliding with the page's own ids.
  tokens[i]!.attrSet("id", `readme-${slug}${seen ? `-${seen}` : ""}`);
  return self.renderToken(tokens, i, options);
};
md.renderer.rules.fence = (tokens, i) => {
  const { info, content } = tokens[i]!;
  return `<pre><code>${/^\s*(blood|rust)/.test(info) ? highlight(content) : escapeHtml(content)}</code></pre>\n`;
};

/** Renders a README from an untrusted repository. Raw HTML is shown as text and links are limited to http(s). */
export function renderReadme(markdown: string, ctx: ReadmeContext): string {
  // The page already has the package name as its heading.
  const body = markdown.replace(/^\s*#\s+`?([^\n`]+?)`?\s*(?:\n|$)/, (all, h: string) =>
    h.toLowerCase() === ctx.title.toLowerCase() ? "" : all,
  );
  const env: Env = { ctx, ids: new Map() };
  // GitHub alerts: > [!WARNING]
  return md.render(body, env).replace(/<blockquote>\s*<p>\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*/g, (_, kind: string) =>
    `<blockquote><p><strong class="alert">${kind.toLowerCase()}.</strong> `,
  );
}
