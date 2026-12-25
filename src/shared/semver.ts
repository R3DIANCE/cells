/** Orders two versions by the rules of semver.org: negative when `a` is older. */
export function compareVersions(a: string, b: string): number {
  const [x, y] = [split(a), split(b)];
  for (let i = 0; i < 3; i++) {
    const d = Number(x.core[i] ?? 0) - Number(y.core[i] ?? 0);
    if (d) return Math.sign(d);
  }
  // A release comes after its own pre-releases.
  if (!x.pre.length || !y.pre.length) return Math.sign(y.pre.length - x.pre.length);
  for (let i = 0; i < Math.max(x.pre.length, y.pre.length); i++) {
    const [p, q] = [x.pre[i], y.pre[i]];
    if (p === q) continue;
    if (p === undefined) return -1;
    if (q === undefined) return 1;
    const [n, m] = [/^\d+$/.test(p), /^\d+$/.test(q)];
    if (n && m) return Math.sign(Number(p) - Number(q));
    if (n !== m) return n ? -1 : 1;
    return p < q ? -1 : 1;
  }
  return 0;
}

function split(version: string) {
  const [, core = "", pre] = /^([^-+]*)(?:-([^+]*))?/.exec(version)!;
  return { core: core.split("."), pre: pre ? pre.split(".") : [] };
}
