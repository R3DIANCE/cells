import type { Capability, Dependency } from "./types.ts";

/**
 * Reader for the literal subset of Blood that `package.blood` uses:
 * `Type { field: value }`, lists, strings, `.Variant` and `.Variant { .. }`.
 */

type Value = string | number | boolean | Value[] | Node;
interface Node { type: string; fields: Record<string, Value> }

const TOKEN =
  /(\/\/\/[^\n]*)|\/\/[^\n]*|\s+|"((?:[^"\\\n]|\\.)*)"|(\.?[A-Za-z_][\w.]*)|(-?\d[\d_]*)|([{}[\]:,])|(.)/gy;

type Token = { kind: "string" | "word" | "number" | "punct"; text: string };

export interface Manifest {
  name: string;
  doc: string;
  caps: Capability[] | null;
  deps: Dependency[];
  testDeps: Dependency[];
  ffi: boolean;
}

function tokenize(src: string): { tokens: Token[]; doc: string } {
  const tokens: Token[] = [];
  const doc: string[] = [];
  for (const m of src.replace(/^\uFEFF/, "").matchAll(TOKEN)) {
    if (m[1] !== undefined) {
      if (tokens.length === 0) doc.push(m[1].slice(3).replace(/^ /, "").trimEnd());
    } else if (m[2] !== undefined) {
      tokens.push({ kind: "string", text: m[2].replace(/\\(.)/g, (_, c) => ({ n: "\n", t: "\t" })[c as string] ?? c) });
    } else if (m[3] !== undefined) tokens.push({ kind: "word", text: m[3] });
    else if (m[4] !== undefined) tokens.push({ kind: "number", text: m[4].replaceAll("_", "") });
    else if (m[5] !== undefined) tokens.push({ kind: "punct", text: m[5] });
    else if (m[6] !== undefined) throw new Error(`unexpected character ${JSON.stringify(m[6])}`);
  }
  return { tokens, doc: doc.join("\n").trim() };
}

function parse(tokens: Token[]): Node {
  let at = 0;
  const is = (p: string) => tokens[at]?.kind === "punct" && tokens[at]!.text === p;
  const expect = (p: string) => {
    if (!is(p)) throw new Error(`expected ${p}, found ${tokens[at]?.text ?? "end of file"}`);
    at++;
  };

  function value(depth: number): Value {
    if (depth > 32) throw new Error("nested too deeply");
    const t = tokens[at++];
    if (!t) throw new Error("unexpected end of file");
    if (t.kind === "string") return t.text;
    if (t.kind === "number") return Number(t.text);
    if (t.kind === "punct") {
      if (t.text !== "[") throw new Error(`unexpected ${t.text}`);
      const items: Value[] = [];
      while (!is("]")) {
        items.push(value(depth + 1));
        if (is(",")) at++;
      }
      at++;
      return items;
    }
    if (t.text === "true" || t.text === "false") return t.text === "true";
    const node: Node = { type: t.text.replace(/^\./, ""), fields: Object.create(null) };
    if (is("{")) {
      at++;
      while (!is("}")) {
        const key = tokens[at++];
        if (key?.kind !== "word") throw new Error(`expected a field name, found ${key?.text ?? "end of file"}`);
        expect(":");
        node.fields[key.text] = value(depth + 1);
        if (is(",")) at++;
      }
      at++;
    }
    return node;
  }

  const root = value(0);
  if (typeof root !== "object" || Array.isArray(root) || root.type !== "Package") {
    throw new Error("expected a Package literal");
  }
  if (at < tokens.length) throw new Error(`unexpected ${tokens[at]!.text} after the Package`);
  return root;
}

const isNode = (v: Value | undefined): v is Node => typeof v === "object" && !Array.isArray(v);

function dependencies(v: Value | undefined): Dependency[] {
  if (!Array.isArray(v)) return [];
  return v.flatMap((d) => {
    if (!isNode(d) || typeof d.fields.name !== "string") return [];
    const dep: Dependency = { name: d.fields.name };
    const src = d.fields.source;
    if (isNode(src) && src.type === "Git" && typeof src.fields.url === "string") {
      const f = src.fields;
      const ref = f.tag ?? f.branch ?? f.rev;
      dep.git = {
        url: src.fields.url,
        ...(typeof ref === "string" && { ref }),
        ...(typeof f.path === "string" && { path: f.path }),
      };
    }
    return [dep];
  });
}

const NAME = /^[A-Za-z_][\w-]*(\.[A-Za-z_][\w-]*)*$/;

export function parseManifest(src: string): Manifest {
  const { tokens, doc } = tokenize(src);
  const { fields } = parse(tokens);
  const name = fields.name;
  if (typeof name !== "string" || name.length > 128 || !NAME.test(name)) throw new Error("missing or invalid name");
  const allows = (list: Value | undefined) =>
    Array.isArray(list) && list.some((d) => isNode(d) && d.fields.allow_ffi === true);
  return {
    name,
    doc,
    caps: Array.isArray(fields.caps) ? fields.caps.filter(isNode).map((c) => c.type as Capability) : null,
    deps: dependencies(fields.deps),
    testDeps: dependencies(fields.test_deps),
    ffi: (isNode(fields.ffi) && fields.ffi.type !== "None") || allows(fields.deps),
  };
}
