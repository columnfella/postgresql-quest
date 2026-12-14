// "What did my query do?": turns a query into data for diagrams, using PostgreSQL itself.
//  * steps: the real execution plan (EXPLAIN (ANALYZE, FORMAT JSON)) simplified to readable steps with actual row counts
//    (read table → filter → join → group → sort…), including how many times a correlated subquery ran;
//  * venn: for UNION / INTERSECT / EXCEPT, the real sizes of both sides and of their overlap; for joins, EXISTS / NOT
//    EXISTS and IN / NOT IN, which region of the two tables the query keeps.
// Pure over a Db (run.ts), shared by the worker and the Node tests.
import { splitSql } from './split.ts';
import type { Db } from './run.ts';

export type Step = { label: string; detail: string; rows: number; loops: number; removed: number; kind: 'scan' | 'join' | 'filter' | 'group' | 'sort' | 'set' | 'sub' | 'other'; children: Step[] };
export type Region = 'A' | 'B' | 'AB' | 'A-only' | 'B-only' | 'all' | 'product';
export type Venn = {
  kind: 'set' | 'join' | 'semi';
  op: string; // UNION, INTERSECT, EXCEPT, INNER JOIN, LEFT JOIN, EXISTS, NOT EXISTS…
  a: string; b: string; // labels
  keep: Region[]; // shaded regions
  counts: { a?: number; b?: number; both?: number; result?: number };
  note: string;
};
export type Viz = { statement: string; steps: Step | null; venns: Venn[]; resultRows: number | null; error: string | null; skipped: string | null };

const READS = new Set(['Seq Scan', 'Index Scan', 'Index Only Scan', 'Bitmap Heap Scan', 'Tid Scan', 'Function Scan', 'Values Scan', 'CTE Scan', 'Subquery Scan', 'WorkTable Scan']);
const PASS = new Set(['Hash', 'Materialize', 'Memoize', 'Bitmap Index Scan', 'Gather', 'Gather Merge', 'Result', 'Incremental Sort']);

type PlanNode = Record<string, unknown> & { Plans?: PlanNode[] };
const num = (v: unknown) => (typeof v === 'number' ? v : 0);

function simplify(n: PlanNode): Step[] {
  const type = String(n['Node Type']);
  const kids = (n.Plans ?? []).flatMap(simplify);
  const rows = Math.round(num(n['Actual Rows']) * Math.max(1, num(n['Actual Loops'])));
  const loops = num(n['Actual Loops']);
  const removed = Math.round((num(n['Rows Removed by Filter']) + num(n['Rows Removed by Join Filter'])) * Math.max(1, loops));
  const filter = [n['Filter'], n['Join Filter'], n['Hash Cond'], n['Merge Cond'], n['Index Cond'], n['Recheck Cond']].filter(Boolean).map(String).join(' · ');
  const sub = n['Parent Relationship'] === 'SubPlan' || n['Parent Relationship'] === 'InitPlan';
  if (PASS.has(type) && (!filter || type === 'Bitmap Index Scan' || type === 'Hash')) return kids;
  let s: Step;
  if (READS.has(type)) {
    const rel = String(n['Relation Name'] ?? n['CTE Name'] ?? n['Alias'] ?? n['Function Name'] ?? 'rows');
    const alias = n['Alias'] && n['Alias'] !== rel ? ` ${String(n['Alias'])}` : '';
    s = { label: type === 'Subquery Scan' ? `Derived table ${String(n['Alias'] ?? '')}` : `Read ${rel}${alias}`, detail: [type, filter].filter(Boolean).join(' · '), rows, loops, removed, kind: 'scan', children: kids };
  } else if (/Join|Nested Loop/.test(type)) {
    const jt = String(n['Join Type'] ?? 'Inner');
    s = { label: `${jt.toUpperCase()} JOIN`, detail: [type, filter].filter(Boolean).join(' · '), rows, loops, removed, kind: 'join', children: kids };
  } else if (type === 'Aggregate' || type === 'GroupAggregate' || type === 'HashAggregate') {
    const strat = String(n['Strategy'] ?? '');
    const keys = Array.isArray(n['Group Key']) ? (n['Group Key'] as string[]).join(', ') : '';
    s = { label: strat === 'Plain' ? 'Aggregate (all rows → 1)' : `GROUP BY ${keys}`.trim(), detail: filter ? `HAVING ${filter}` : strat, rows, loops, removed, kind: 'group', children: kids };
  } else if (type === 'Sort') {
    s = { label: 'ORDER BY / sort', detail: Array.isArray(n['Sort Key']) ? (n['Sort Key'] as string[]).join(', ') : '', rows, loops, removed, kind: 'sort', children: kids };
  } else if (type === 'SetOp' || type === 'HashSetOp') {
    s = { label: String(n['Command'] ?? 'Set operation').toUpperCase(), detail: type, rows, loops, removed, kind: 'set', children: kids };
  } else if (type === 'Append' || type === 'MergeAppend') {
    s = { label: 'UNION ALL (append both inputs)', detail: type, rows, loops, removed, kind: 'set', children: kids };
  } else if (type === 'Unique') {
    s = { label: 'Remove duplicates (DISTINCT / UNION)', detail: '', rows, loops, removed, kind: 'set', children: kids };
  } else if (type === 'Limit') {
    s = { label: 'LIMIT', detail: '', rows, loops, removed, kind: 'other', children: kids };
  } else if (type === 'WindowAgg') {
    s = { label: 'Window function (OVER …)', detail: '', rows, loops, removed, kind: 'group', children: kids };
  } else if (type === 'Recursive Union') {
    s = { label: 'WITH RECURSIVE (repeat until no new rows)', detail: '', rows, loops, removed, kind: 'set', children: kids };
  } else {
    s = { label: type, detail: filter, rows, loops, removed, kind: filter ? 'filter' : 'other', children: kids };
  }
  if (sub) {
    s = { ...s, kind: 'sub', label: `Subquery: ${s.label}`, detail: loops > 1 ? `runs once per outer row (${loops} times): correlated` : `runs once${s.detail ? ' · ' + s.detail : ''}` };
  }
  return [s];
}

/** Top-level set operators of a SELECT (outside parentheses and strings): returns the two sides around the first one. */
export function splitSetOp(sql: string): { op: string; left: string; right: string } | null {
  let depth = 0;
  const re = /'(?:[^']|'')*'|"(?:[^"]|"")*"|--[^\n]*|\(|\)|\b(UNION\s+ALL|UNION|INTERSECT|EXCEPT)\b/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(sql))) {
    if (m[0] === '(') depth++;
    else if (m[0] === ')') depth--;
    else if (m[1] && depth === 0) {
      const right = sql.slice(m.index + m[0].length).replace(/\b(UNION|INTERSECT|EXCEPT|ORDER\s+BY|LIMIT)\b[\s\S]*$/i, '');
      return { op: m[1].toUpperCase().replace(/\s+/, ' '), left: sql.slice(0, m.index), right };
    }
  }
  return null;
}

const strip = (s: string) => s.replace(/--[^\n]*/g, ' ').replace(/'(?:[^']|'')*'/g, "''").replace(/\s+/g, ' ').trim();

/** Join / semi-join shapes visible in the SQL text, to draw as Venn diagrams. */
export function joinShapes(sql: string): Venn[] {
  const s = strip(sql);
  const out: Venn[] = [];
  const from = /\bFROM\s+([a-z_][\w.]*)/i.exec(s);
  if (from) {
    let left = from[1];
    const re = /\b((?:NATURAL\s+)?(?:INNER\s+|LEFT\s+(?:OUTER\s+)?|RIGHT\s+(?:OUTER\s+)?|FULL\s+(?:OUTER\s+)?|CROSS\s+)?JOIN)\s+([a-z_][\w.]*)/gi;
    re.lastIndex = from.index;
    let m: RegExpExecArray | null;
    while ((m = re.exec(s))) {
      const kind = m[1].toUpperCase().replace(/\s+/g, ' ').replace(' OUTER', '');
      const a = left, b = m[2];
      const t = kind.replace('NATURAL ', '');
      const keep: Region[] = t.startsWith('LEFT') ? ['A'] : t.startsWith('RIGHT') ? ['B'] : t.startsWith('FULL') ? ['all'] : t.startsWith('CROSS') ? ['product'] : ['AB'];
      const note = t.startsWith('LEFT') ? `every ${a} row; ${b} columns are NULL when there is no match`
        : t.startsWith('RIGHT') ? `every ${b} row; ${a} columns are NULL when there is no match`
        : t.startsWith('FULL') ? 'every row of both sides, matched where possible, NULLs elsewhere'
        : t.startsWith('CROSS') ? `every ${a} row paired with every ${b} row (Cartesian product)`
        : `only the pairs of rows that match the join condition${kind.startsWith('NATURAL') ? ' (on all same-named columns)' : ''}`;
      out.push({ kind: 'join', op: kind === 'JOIN' ? 'INNER JOIN' : kind, a, b, keep, counts: {}, note });
      left = `${a} ⋈ ${b}`;
    }
  }
  const semi = /\bFROM\s+([a-z_][\w.]*)[\s\S]*?\b(NOT\s+EXISTS|EXISTS|NOT\s+IN|IN)\s*\(\s*SELECT\b[\s\S]*?\bFROM\s+([a-z_][\w.]*)/i.exec(s);
  if (semi) {
    const op = semi[2].toUpperCase().replace(/\s+/, ' ');
    const neg = op.startsWith('NOT');
    out.push({ kind: 'semi', op, a: semi[1], b: semi[3], keep: [neg ? 'A-only' : 'AB'], counts: {},
      note: neg ? `${semi[1]} rows with no matching ${semi[3]} row (anti-join)${op === 'NOT IN' ? '. Careful: one NULL in the subquery makes NOT IN return nothing' : ''}` : `${semi[1]} rows that have at least one matching ${semi[3]} row, each kept once (semi-join)` });
  }
  return out;
}

const isQuery = (s: string) => /^\s*(\(\s*)*(SELECT|WITH|VALUES|TABLE)\b/i.test(s.replace(/^(\s|--[^\n]*\n|\/\*[\s\S]*?\*\/)*/, ''));

async function count(db: Db, sql: string): Promise<number | undefined> {
  try {
    const r = await db.query(`SELECT count(*)::int AS n FROM (${sql.replace(/;\s*$/, '')}) AS _q`);
    return Number((r.rows[0] as { n: number }).n);
  } catch { return undefined; }
}

/** Analyses the LAST query of `script` on `db` (run the script first so its tables exist). */
export async function visualize(db: Db, script: string): Promise<Viz> {
  const pieces = splitSql(script, true).pieces.filter((p) => p.kind === 'sql').map((p) => (p.kind === 'sql' ? p.text : ''));
  const stmt = [...pieces].reverse().find(isQuery);
  if (!stmt) return { statement: pieces[pieces.length - 1] ?? '', steps: null, venns: [], resultRows: null, error: null, skipped: 'The last statement is not a query (SELECT / WITH), so there is no result to draw. Its effect shows in the output, e.g. "INSERT 0 1" = one row inserted.' };
  const body = stmt.replace(/;\s*$/, '');
  let steps: Step | null = null;
  let resultRows: number | null = null;
  let error: string | null = null;
  try {
    const r = await db.query(`EXPLAIN (ANALYZE, FORMAT JSON) ${body}`);
    const raw = (r.rows[0] as Record<string, unknown>)['QUERY PLAN'];
    const plan = (typeof raw === 'string' ? JSON.parse(raw) : raw) as { Plan: PlanNode }[];
    const s = simplify(plan[0].Plan);
    steps = s.length === 1 ? s[0] : { label: 'Result', detail: '', rows: 0, loops: 1, removed: 0, kind: 'other', children: s };
    resultRows = Math.round(num(plan[0].Plan['Actual Rows']));
  } catch (e) {
    error = (e as Error).message;
  }
  const venns = joinShapes(body);
  const set = splitSetOp(body);
  if (set) {
    const base = set.op.replace(' ALL', '');
    const [a, b, both] = await Promise.all([count(db, `SELECT DISTINCT * FROM (${set.left}) AS _a`), count(db, `SELECT DISTINCT * FROM (${set.right}) AS _b`), count(db, `(${set.left}) INTERSECT (${set.right})`)]);
    venns.unshift({
      kind: 'set', op: set.op, a: 'left query', b: 'right query',
      keep: base === 'UNION' ? ['all'] : base === 'INTERSECT' ? ['AB'] : ['A-only'],
      counts: { a, b, both, result: resultRows ?? undefined },
      note: base === 'UNION' ? (set.op === 'UNION ALL' ? 'all rows of both queries, duplicates kept' : 'rows in either query, duplicates removed')
        : base === 'INTERSECT' ? 'rows returned by both queries' : 'rows of the left query that the right query does not return',
    });
  }
  for (const v of venns) {
    if (v.kind === 'set') continue;
    const [a, b] = await Promise.all([v.a.includes('⋈') ? undefined : count(db, `SELECT 1 FROM ${v.a}`), count(db, `SELECT 1 FROM ${v.b}`)]);
    v.counts = { a, b, result: resultRows ?? undefined };
  }
  return { statement: stmt, steps, venns, resultRows, error, skipped: null };
}
