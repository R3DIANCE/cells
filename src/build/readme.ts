import path from "node:path";

export interface ReadmeContext {
  title: string;
  repo: string;
  commit: string;
  /** Package folder in the repository. */
  folder: string;
  /** Page of the package indexed at a folder of the same repository. */
  packageAt(folder: string): string | null;
}

const escape = (s: string) => Bun.escapeHTML(s);
const unescape = (s: string) =>
  s.replace(/&(lt|gt|quot|#39|#x27|amp);/g, (_, e: string) => ({ lt: "<", gt: ">", quot: '"', amp: "&" })[e] ?? "'");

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
    return kind ? `<i class="tk-${kind}">${escape(all)}</i>` : escape(all);
  });
}

/** Renders a README from an untrusted repository. Raw HTML is shown as text and links are limited to http(s). */
export function renderReadme(markdown: string, ctx: ReadmeContext): string {
  // The page already has the package name as its heading.
  const body = markdown.replace(/^\s*#\s+`?([^\n`]+?)`?\s*(?:\n|$)/, (all, h: string) =>
    h.toLowerCase() === ctx.title.toLowerCase() ? "" : all,
  );
  const html = Bun.markdown
    .html(body, { noHtmlBlocks: true, noHtmlSpans: true, headings: { ids: true }, autolinks: { url: true } })
    .replace(/<pre><code class="language-(?:blood|rust)[^"]*">([\s\S]*?)<\/code><\/pre>/g, (_, code: string) =>
      `<pre><code>${highlight(unescape(code))}</code></pre>`,
    )
    // GitHub alerts: > [!WARNING]
    .replace(/<blockquote>\s*<p>\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*/g, (_, kind: string) =>
      `<blockquote><p><strong class="alert">${kind.toLowerCase()}.</strong> `,
    );

  const relative = (href: string) => {
    const [file = "", hash] = href.split("#");
    const full = path.posix.normalize(path.posix.join(file.startsWith("/") ? "" : ctx.folder, file)).replace(/^\/+|\/+$/g, "");
    return full.startsWith("..") ? null : { full, hash: hash ? `#${hash}` : "" };
  };

  return new HTMLRewriter()
    .on("a", {
      element(el) {
        const href = unescape(el.getAttribute("href") ?? "").trim();
        if (href.startsWith("#")) return void el.setAttribute("href", `#readme-${href.slice(1)}`);
        if (/^https?:\/\//i.test(href)) return void el.setAttribute("rel", "nofollow noopener");
        const target = /^[a-z][\w+.-]*:|^\/\//i.test(href) ? null : relative(href);
        if (!target) return void el.removeAttribute("href");
        const page = ctx.packageAt(target.full.replace(/\/?(README\.md)?$/i, ""));
        el.setAttribute("href", page ?? `https://github.com/${ctx.repo}/blob/${ctx.commit}/${target.full}${target.hash}`);
        if (!page) el.setAttribute("rel", "nofollow noopener");
      },
    })
    .on("img", {
      element(el) {
        const src = unescape(el.getAttribute("src") ?? "").trim();
        el.setAttribute("loading", "lazy");
        if (/^https:\/\//i.test(src)) return;
        const target = /^[a-z][\w+.-]*:|^\/\//i.test(src) ? null : relative(src);
        if (!target) return void el.remove();
        el.setAttribute("src", `https://raw.githubusercontent.com/${ctx.repo}/${ctx.commit}/${target.full}`);
      },
    })
    .on("[id]", {
      // Keeps README headings from colliding with the page's own ids.
      element(el) {
        el.setAttribute("id", `readme-${el.getAttribute("id")}`);
      },
    })
    .transform(html);
}
