// Normalization exercises drawn as dependency diagrams (Coronel style, like the CSC 3326 finals).
// Pure functions shared by the diagram labs, the lessons and scripts/check-sql.ts:
// classify each dependency, find the highest normal form, and build the textbook 2NF / 3NF / BCNF decompositions.

/** A dependency drawn under the table. The primary key → every other attribute arrow is implied (drawn on top). */
export type Dep = { from: string[]; to: string[] };
export type NormTask = 'key' | 'classify' | 'nf' | '2nf' | '3nf' | 'bcnf';
export type NormSpec = {
  table: string;
  attrs: string[];
  pk: string[];
  deps: Dep[];
  tasks: NormTask[];
  /** 'diagram' shows the dependency diagram; 'fds' lists the dependencies as text and asks for the key first. */
  given?: 'diagram' | 'fds';
  /** Extra facts the lab states with the FDs (e.g. "Days depends on the whole key"). */
  note?: string;
};
export type DepKind = 'partial' | 'transitive' | 'nonkey-key';
export type NF = '1NF' | '2NF' | '3NF' | 'BCNF';
export type Rel = { attrs: string[]; pk: string[] };

export const KIND_LABEL: Record<DepKind, string> = { partial: 'Partial', transitive: 'Transitive', 'nonkey-key': 'Non-key → key attribute' };
export const NFS: NF[] = ['1NF', '2NF', '3NF', 'BCNF'];

const sub = (a: string[], b: string[]) => a.every((x) => b.includes(x));
const uniq = (a: string[]) => [...new Set(a)];

/** All dependencies of the table: the primary-key one plus the drawn ones. */
export function allDeps(s: { attrs: string[]; pk: string[]; deps: Dep[] }): Dep[] {
  return [{ from: s.pk, to: s.attrs.filter((a) => !s.pk.includes(a)) }, ...s.deps];
}

/** X⁺: every attribute X determines. */
export function closure(x: string[], deps: Dep[]): string[] {
  const c = new Set(x);
  for (let grew = true; grew; ) {
    grew = false;
    for (const d of deps) if (d.from.every((a) => c.has(a))) for (const a of d.to) if (!c.has(a)) { c.add(a); grew = true; }
  }
  return [...c];
}

export function classify(d: Dep, pk: string[]): DepKind {
  if (sub(d.from, pk)) return 'partial';
  return d.to.some((a) => pk.includes(a)) ? 'nonkey-key' : 'transitive';
}

export function normalForm(s: NormSpec): NF {
  const kinds = s.deps.map((d) => classify(d, s.pk));
  return kinds.includes('partial') ? '1NF' : kinds.includes('transitive') ? '2NF' : kinds.includes('nonkey-key') ? '3NF' : 'BCNF';
}

/** Dependencies that still apply inside a smaller table: determinant inside it, restricted to its attributes. */
function depsIn(r: Rel, deps: Dep[]): Dep[] {
  return deps
    .filter((d) => sub(d.from, r.attrs))
    .map((d) => ({ from: d.from, to: closure(d.from, deps).filter((a) => r.attrs.includes(a) && !d.from.includes(a)) }))
    .filter((d) => d.to.length);
}

/** 2NF: each non-key attribute moves to the table of the smallest part of the key that determines it. */
export function to2NF(s: NormSpec): Rel[] {
  const deps = allDeps(s);
  const parts: string[][] = [];
  const n = s.pk.length;
  for (let m = 1; m < (1 << n) - 1; m++) parts.push(s.pk.filter((_, i) => m & (1 << i)));
  parts.sort((a, b) => a.length - b.length);
  const groups = new Map<string, Rel>();
  const rel = (k: string[]) => {
    const id = k.join('|');
    if (!groups.has(id)) groups.set(id, { attrs: [...k], pk: [...k] });
    return groups.get(id)!;
  };
  for (const p of parts) if (s.deps.some((d) => sub(d.from, p) && sub(p, d.from))) rel(p);
  rel(s.pk);
  for (const a of s.attrs.filter((x) => !s.pk.includes(x))) {
    const home = parts.find((p) => closure(p, deps).includes(a)) ?? s.pk;
    rel(home).attrs.push(a);
  }
  return [...groups.values()];
}

/** 3NF: from the 2NF tables, move every transitive dependency (non-key → non-key) into its own table. */
export function to3NF(s: NormSpec): Rel[] {
  const deps = allDeps(s);
  const out: Rel[] = [];
  const queue = to2NF(s);
  while (queue.length) {
    const r = queue.shift()!;
    const bad = depsIn(r, deps).find((d) => !sub(r.attrs, closure(d.from, deps)) && d.to.some((a) => !r.pk.includes(a)));
    if (!bad) { out.push(r); continue; }
    const moved = bad.to.filter((a) => !r.pk.includes(a));
    queue.push({ attrs: uniq([...bad.from, ...moved]), pk: [...bad.from] }, { attrs: r.attrs.filter((a) => !moved.includes(a)), pk: r.pk });
  }
  return out;
}

/** BCNF: from 3NF, a non-key determinant of a key attribute becomes the key of its own table. */
export function toBCNF(s: NormSpec): Rel[] {
  const deps = allDeps(s);
  const out: Rel[] = [];
  const queue = to3NF(s);
  while (queue.length) {
    const r = queue.shift()!;
    const bad = depsIn(r, deps).find((d) => !sub(r.attrs, closure(d.from, deps)) && d.to.some((a) => r.pk.includes(a)));
    if (!bad) { out.push(r); continue; }
    const moved = bad.to.filter((a) => r.pk.includes(a));
    queue.push({ attrs: uniq([...bad.from, ...moved]), pk: [...bad.from] }, { attrs: r.attrs.filter((a) => !moved.includes(a)), pk: uniq([...r.pk.filter((a) => !moved.includes(a)), ...bad.from]) });
  }
  return out;
}

export function decomposition(s: NormSpec, task: '2nf' | '3nf' | 'bcnf'): Rel[] {
  return task === '2nf' ? to2NF(s) : task === '3nf' ? to3NF(s) : toBCNF(s);
}

const same = (a: string[], b: string[]) => a.length === b.length && sub(a, b);
export const sameRel = (a: Rel, b: Rel) => same(a.attrs, b.attrs) && same(a.pk, b.pk);

/** Grade a decomposition: which of the student's tables match an expected one, and how many expected ones are missing. */
export function gradeTables(got: Rel[], want: Rel[]) {
  const used = new Set<number>();
  const marks = got.map((g) => {
    const i = want.findIndex((w, j) => !used.has(j) && sameRel(g, w));
    if (i >= 0) { used.add(i); return true; }
    return false;
  });
  return { marks, missing: want.length - used.size, ok: marks.every(Boolean) && used.size === want.length };
}

/** The dependencies a smaller table keeps (for drawing the diagrams of a decomposition). */
export function depsOf(r: Rel, s: NormSpec): Dep[] {
  const deps = allDeps(s);
  return s.deps
    .filter((d) => sub(d.from, r.attrs) && !same(d.from, r.pk))
    .map((d) => ({ from: d.from, to: d.to.filter((a) => r.attrs.includes(a)) }))
    .filter((d) => d.to.length && !sub(r.attrs, closure(d.from, deps)));
}

export const fmtDep = (d: Dep) => `${d.from.join(', ')} → ${d.to.join(', ')}`;
export const fmtRel = (r: Rel, name = '') => `${name}(${r.attrs.map((a) => (r.pk.includes(a) ? `_${a}_` : a)).join(', ')})`;
