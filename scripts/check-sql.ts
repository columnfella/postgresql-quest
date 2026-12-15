// Checks every SQL Lab exercise and the psql engine against real PostgreSQL (PGlite in Node):
//   * each reference solution runs on a fresh copy of the university database and returns a non-empty result;
//   * a lab's optional "tests": { "accept": [...], "reject": [...] } are graded as expected (alternative answers pass,
//     classic mistakes such as NOT IN with NULLs fail);
//   * the grader itself: column count, row order, numeric formatting, NULLs.
// Usage: node --no-warnings scripts/check-sql.ts [chapter-file-filter]
import { PGlite, types } from '@electric-sql/pglite';
import fs from 'node:fs';
import path from 'node:path';
import { compare, grade, outcome, type Gradable } from '../lib/pg/grade.ts';
import { runScript, type Db } from '../lib/pg/run.ts';
import { splitSql } from '../lib/pg/split.ts';
import { allDeps, closure, decomposition, normalForm, type NormSpec } from '../lib/norm.ts';
import { visualize } from '../lib/pg/visualize.ts';

const root = path.join(import.meta.dirname, '..');
const raw = (x: string) => x;
const parsers = Object.fromEntries((Object.values(types).filter((v) => typeof v === 'number') as number[]).map((o) => [o, raw]));
const text = (v: unknown) => (Array.isArray(v) ? v.join('\n') : typeof v === 'string' ? v : '');

let failures = 0;
const fail = (msg: string) => { failures++; console.log('  ✗ ' + msg); };

// one snapshot of the university database, cloned for every run (same as the browser worker)
const boot = new PGlite();
await boot.exec('CREATE DATABASE university');
const empty = await boot.dumpDataDir('none');
await boot.close();
const seed = new PGlite({ database: 'university', loadDataDir: empty });
await seed.exec(fs.readFileSync(path.join(root, 'public/db/university.sql'), 'utf8'));
const snap = await seed.dumpDataDir('none');
await seed.close();
const fresh = async () => { const d = new PGlite({ database: 'university', loadDataDir: snap, parsers }); await d.waitReady; return d; };
async function withDb<T>(fn: (db: Db) => Promise<T>): Promise<T> { const d = await fresh(); try { return await fn(d as unknown as Db); } finally { await d.close(); } }

// ---- engine unit checks
{
  console.log('engine');
  const s = splitSql("select 'a;b'; select $x$ ; $x$; select (1\n", false);
  if (s.pieces.length !== 2 || s.pending !== '(') fail(`splitSql: ${JSON.stringify(s)}`);
  const m = splitSql('\\dt\nselect 1', true);
  if (m.pieces[0]?.kind !== 'meta' || m.pieces[1]?.kind !== 'sql') fail('splitSql meta');
  const n = compare({ fields: [{ name: 'a', dataTypeID: 1700 }], rows: [['3.50'], ['2']] }, { fields: [{ name: 'x', dataTypeID: 1700 }], rows: [['2.00'], ['3.5']] }, false);
  if (!n.ok) fail('compare: numeric formatting / unordered');
  const o = compare({ fields: [{ name: 'a', dataTypeID: 23 }], rows: [['1'], ['2']] }, { fields: [{ name: 'a', dataTypeID: 23 }], rows: [['2'], ['1']] }, true);
  if (o.ok) fail('compare: order should matter');
  const nul = compare({ fields: [{ name: 'a', dataTypeID: 25 }], rows: [[null]] }, { fields: [{ name: 'a', dataTypeID: 25 }], rows: [['']] }, false);
  if (nul.ok) fail('compare: NULL must differ from empty string');
  await withDb(async (db) => {
    const r = await runScript(db, '\\dt\n\\d enroll\nselect count(*) from enroll;\nselec 1;\n', { expanded: false, timing: false });
    const kinds = r.blocks.map((b) => b.kind).join(',');
    if (kinds !== 'table,table,table,error') fail(`runScript blocks: ${kinds}`);
    if (!r.blocks[1].text.includes('Foreign-key constraints:')) fail('\\d enroll: no foreign keys section');
    if (!r.blocks[3].text.includes('LINE 1: selec 1;')) fail('error caret line');
    const [[db0]] = (await db.query('select current_database()', [], { rowMode: 'array' })).rows as string[][];
    if (db0 !== 'university') fail(`current_database() = ${db0}`);
  });
  await withDb(async (db) => {
    const v = await visualize(db, 'select crs_code from enroll where std_id = 1111 except select crs_code from enroll where std_id = 2222;');
    const set = v.venns[0];
    if (!set || set.op !== 'EXCEPT' || set.counts.a !== 19 || set.counts.b !== 17 || set.counts.both !== 13 || v.resultRows !== 6) fail(`visualize EXCEPT: ${JSON.stringify(set)} result ${v.resultRows}`);
    const j = await visualize(db, 'select * from section s left join instructor i on i.ins_id = s.ins_id join course c on c.crs_code = s.crs_code;');
    if (j.venns.map((x) => x.op).join() !== 'LEFT JOIN,INNER JOIN' || !j.steps) fail(`visualize joins: ${j.venns.map((x) => x.op)}`);
    const n = await visualize(db, 'select ins_id from instructor i where not exists (select 1 from section s where s.ins_id = i.ins_id);');
    if (n.venns[0]?.op !== 'NOT EXISTS' || n.venns[0].keep[0] !== 'A-only') fail('visualize NOT EXISTS');
    const d = await visualize(db, 'insert into term values (9, $$x$$);');
    if (!d.skipped) fail('visualize should skip non-queries');
  });
  console.log(failures ? '' : '  ✓ splitter, formatter, meta-commands, comparator, visualizer');
}

// ---- every lab of every chapter
const filter = process.argv[2] ?? '';
const dir = path.join(root, 'content/chapters');
let labs = 0;
for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.json') && f.includes(filter)).sort()) {
  const ch = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
  console.log(file);
  for (const l of ch.labs ?? []) {
    labs++;
    const before = failures;
    if (l.norm) {
      // dependency-diagram exercise: every attribute must exist and every asked decomposition must be lossless-shaped
      const s = l.norm as NormSpec;
      const names = new Set(s.attrs);
      if (![...s.pk, ...s.deps.flatMap((x) => [...x.from, ...x.to])].every((a) => names.has(a))) fail(`${l.id}: unknown attribute in norm`);
      for (const t of s.tasks.filter((x): x is '2nf' | '3nf' | 'bcnf' => ['2nf', '3nf', 'bcnf'].includes(x))) {
        const rels = decomposition(s, t);
        const covered = new Set(rels.flatMap((r) => r.attrs));
        if (s.attrs.some((a) => !covered.has(a))) fail(`${l.id}: ${t} loses attributes`);
        if (!rels.some((r) => s.pk.every((a) => closure(r.pk, allDeps(s)).includes(a)))) fail(`${l.id}: ${t} has no table holding the original key`);
      }
      if (failures === before) console.log(`  ✓ ${l.id} (diagram, ${normalForm(s)})`);
      continue;
    }
    const ex: Gradable = { setup: text(l.setup), solution: text(l.solution), check: text(l.check), ordered: l.ordered === true };
    const exp = await withDb((db) => outcome(db, ex, ex.solution));
    if (exp.error || exp.checkError || !exp.result) { fail(`${l.id}: reference solution failed: ${exp.error ?? exp.checkError ?? 'no result'}`); continue; }
    if (!exp.result.rows.length) fail(`${l.id}: reference result is empty (weak test)`);
    if (l.columns && l.columns.length !== exp.result.fields.length) fail(`${l.id}: "columns" lists ${l.columns.length}, solution returns ${exp.result.fields.length}`);
    if (l.columns && l.columns.join() !== exp.result.fields.map((f) => f.name).join()) fail(`${l.id}: column names ${exp.result.fields.map((f) => f.name).join()} ≠ ${l.columns.join()}`);
    for (const a of l.tests?.accept ?? []) {
      const v = await withDb((db) => grade(db, ex, text(a), exp.result!));
      if (!v.ok) fail(`${l.id}: an accepted answer was rejected (${v.title}: ${v.detail.join(' ')})\n      ${text(a).replace(/\n/g, '\n      ')}`);
    }
    for (const r of l.tests?.reject ?? []) {
      const v = await withDb((db) => grade(db, ex, text(r), exp.result!));
      if (v.ok) fail(`${l.id}: a wrong answer was accepted\n      ${text(r).replace(/\n/g, '\n      ')}`);
    }
    const n = (l.tests?.accept?.length ?? 0) + (l.tests?.reject?.length ?? 0);
    if (failures === before) console.log(`  ✓ ${l.id} (${exp.result.rows.length} row${exp.result.rows.length === 1 ? '' : 's'}${n ? `, ${n} extra case${n === 1 ? '' : 's'}` : ''})`);
  }
}
console.log(failures ? `\n${failures} problem(s)` : `\nAll ${labs} labs OK`);
process.exit(failures ? 1 : 0);
