// SQL Lab grading: runs the player's SQL and the reference solution on two fresh copies of the database and compares
// the RESULTS, never the SQL text. Pure logic over a Db (see run.ts), shared by the worker and scripts/check-sql.ts.
import type { Cell, Field } from './format.ts';
import { runScript, type Block, type Db } from './run.ts';

/** What the grader needs from an exercise (the rest of LabExercise is for display). */
export type Gradable = {
  setup: string; // SQL run first on both copies (extra tables, sample data…)
  solution: string;
  check: string; // optional: SQL run after the script; its LAST result is compared (for DDL, functions, triggers)
  ordered: boolean; // row order matters (the task asks for ORDER BY)
};

export type ResultSet = { fields: Field[]; rows: Cell[][] };

export type Verdict = {
  ok: boolean;
  title: string; // "Accepted", "Wrong answer", "Error"…
  detail: string[];
  blocks: Block[]; // what the player's script printed
  got: ResultSet | null;
  expected: ResultSet | null;
};

/**
 * Helper installed in the grading copies only (schema pgq, outside the search path): runs a statement and returns
 * 'ok' or 'error <SQLSTATE>', so a check can test that a trigger blocks a row without failing the whole check.
 */
export const HELPERS = `
CREATE SCHEMA IF NOT EXISTS pgq;
CREATE OR REPLACE FUNCTION pgq.try(stmt text) RETURNS text LANGUAGE plpgsql AS $pgq$
BEGIN
  EXECUTE stmt;
  RETURN 'ok';
EXCEPTION WHEN OTHERS THEN
  RETURN 'error ' || SQLSTATE;
END $pgq$;`;

const NUM = /^-?\d+(\.\d+)?(e[-+]?\d+)?$/i;
/** Values compare as text, except numbers (3.50 = 3.5) and char(n) padding (trailing spaces ignored). */
export function norm(v: Cell): string {
  if (v === null) return '∅NULL';
  const s = v.replace(/\s+$/, '');
  if (NUM.test(s)) {
    const n = Number(s);
    if (Number.isFinite(n)) return 'n:' + (Math.round(n * 1e6) / 1e6).toString();
  }
  return 's:' + s;
}
const rowKey = (r: Cell[]) => r.map(norm).join('\u0001');
const show = (r: Cell[]) => '(' + r.map((v) => (v === null ? 'NULL' : v)).join(', ') + ')';

export function compare(expected: ResultSet, got: ResultSet, ordered: boolean): { ok: boolean; detail: string[] } {
  const detail: string[] = [];
  if (got.fields.length !== expected.fields.length) {
    detail.push(`Expected ${expected.fields.length} column${expected.fields.length === 1 ? '' : 's'} (${expected.fields.map((f) => f.name).join(', ')}), your query returned ${got.fields.length} (${got.fields.map((f) => f.name).join(', ')}).`);
    return { ok: false, detail };
  }
  if (got.rows.length !== expected.rows.length) detail.push(`Expected ${expected.rows.length} row${expected.rows.length === 1 ? '' : 's'}, your query returned ${got.rows.length}.`);
  if (ordered) {
    for (let i = 0; i < Math.max(got.rows.length, expected.rows.length); i++) {
      const e = expected.rows[i], g = got.rows[i];
      if (!e || !g || rowKey(e) !== rowKey(g)) {
        detail.push(`First difference at row ${i + 1}: expected ${e ? show(e) : 'no row'}, got ${g ? show(g) : 'no row'}.`);
        // same rows in another order?
        const se = expected.rows.map(rowKey).sort().join('\n'), sg = got.rows.map(rowKey).sort().join('\n');
        if (se === sg) detail.push('The rows are right but in the wrong order: check your ORDER BY.');
        return { ok: false, detail };
      }
    }
    return { ok: !detail.length, detail };
  }
  const count = new Map<string, { n: number; row: Cell[] }>();
  for (const r of expected.rows) { const k = rowKey(r); count.set(k, { n: (count.get(k)?.n ?? 0) + 1, row: r }); }
  const extra: Cell[][] = [];
  for (const r of got.rows) {
    const k = rowKey(r), c = count.get(k);
    if (c && c.n > 0) c.n--; else extra.push(r);
  }
  const missing = [...count.values()].filter((c) => c.n > 0).map((c) => c.row);
  if (missing.length) detail.push(`Missing ${missing.length} expected row${missing.length === 1 ? '' : 's'}, e.g. ${show(missing[0])}.`);
  if (extra.length) detail.push(`${extra.length} unexpected row${extra.length === 1 ? '' : 's'}, e.g. ${show(extra[0])}.`);
  return { ok: !missing.length && !extra.length, detail };
}

const SETTINGS = { expanded: false, timing: false };

/** Runs setup + script (+ check) on `db` and returns the result set that gets compared. */
export async function outcome(db: Db, ex: Gradable, script: string): Promise<{ result: ResultSet | null; blocks: Block[]; error: string | null; checkError: string | null }> {
  await db.exec(HELPERS);
  if (ex.setup.trim()) await db.exec(ex.setup);
  const run = await runScript(db, script, SETTINGS, { stopOnError: true, final: true });
  const err = run.blocks.find((b) => b.kind === 'error');
  if (err) return { result: null, blocks: run.blocks, error: err.text, checkError: null };
  if (!ex.check.trim()) return { result: run.last, blocks: run.blocks, error: null, checkError: null };
  const chk = await runScript(db, ex.check, SETTINGS, { stopOnError: true, final: true });
  const cerr = chk.blocks.find((b) => b.kind === 'error');
  return { result: chk.last, blocks: run.blocks, error: null, checkError: cerr ? cerr.text : null };
}

/** Grades `script` given the expected outcome (computed once from the solution on another fresh copy). */
export async function grade(db: Db, ex: Gradable, script: string, expected: ResultSet): Promise<Verdict> {
  if (!script.replace(/--[^\n]*/g, '').trim()) return { ok: false, title: 'Nothing to run', detail: ['Write your SQL in the editor first.'], blocks: [], got: null, expected };
  const o = await outcome(db, ex, script);
  if (o.error) return { ok: false, title: 'Error', detail: ['PostgreSQL rejected your SQL:'], blocks: o.blocks, got: null, expected };
  if (o.checkError) return { ok: false, title: 'Check failed', detail: ['Your SQL ran, but the test queries that check it failed. Usually an object is missing or named differently than asked:', o.checkError], blocks: o.blocks, got: null, expected };
  if (!o.result) return { ok: false, title: 'No result', detail: [ex.check ? 'The check query returned nothing.' : 'Your script did not return any rows. The last statement must be a query (SELECT…).'], blocks: o.blocks, got: null, expected };
  const c = compare(expected, o.result, ex.ordered);
  return { ok: c.ok, title: c.ok ? 'Accepted' : 'Wrong answer', detail: c.detail, blocks: o.blocks, got: o.result, expected };
}
