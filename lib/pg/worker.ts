/// <reference lib="webworker" />
// Web Worker that owns every PostgreSQL instance (PGlite = the real Postgres server compiled to WebAssembly).
// Running here keeps the page responsive, and lets lib/pg/client.ts kill a runaway query by restarting the worker
// (Postgres' own statement_timeout does not fire inside PGlite).
//
// The university database is built once from /db/university.sql (a copy of the class script) into a snapshot;
// every Lab run and grading pass starts from a fresh clone of that snapshot. The terminal keeps its own copy
// in IndexedDB so your tables survive a reload.
import { PGlite, types } from '@electric-sql/pglite';
import { grade, outcome, type Gradable, type ResultSet } from './grade.ts';
import { cellText } from './format.ts';
import { runScript, type Db, type Settings } from './run.ts';
import { visualize } from './visualize.ts';

declare const self: DedicatedWorkerGlobalScope;

const DATABASE = 'university';
const raw = (x: string) => x;
// ask for every value as Postgres' own text output, so results print exactly like psql
const parsers = Object.fromEntries((Object.values(types).filter((v) => typeof v === 'number') as number[]).map((oid) => [oid, raw]));

let snapshot: Promise<Blob> | null = null;
const dbs = new Map<string, Promise<PGlite>>();
const expected = new Map<string, Promise<ResultSet | null>>();

async function buildSnapshot(): Promise<Blob> {
  const sql = await (await fetch('/db/university.sql')).text();
  const key = `/pgquest-snapshot-${sql.length}-${hash(sql)}`;
  const cache = typeof caches !== 'undefined' ? await caches.open('pgquest').catch(() => null) : null;
  const hit = await cache?.match(key);
  if (hit) return hit.blob();
  const boot = new PGlite();
  await boot.exec(`CREATE DATABASE ${DATABASE}`);
  const empty = await boot.dumpDataDir('none');
  await boot.close();
  const db = new PGlite({ database: DATABASE, loadDataDir: empty });
  await db.exec(sql);
  const snap = await db.dumpDataDir('none');
  await db.close();
  await cache?.put(key, new Response(snap)).catch(() => {});
  return snap;
}

function hash(s: string) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

const base = () => (snapshot ??= buildSnapshot().catch((e) => { snapshot = null; throw e; }));

async function fresh(): Promise<PGlite> {
  const db = new PGlite({ database: DATABASE, loadDataDir: await base(), parsers });
  await db.waitReady;
  return db;
}

/** A persistent copy kept in IndexedDB under `key`. */
async function persistent(key: string): Promise<PGlite> {
  const dataDir = `idb://pgquest-${key}`;
  const exists = await new Promise<boolean>((res) => {
    const req = indexedDB.open(`/pglite/pgquest-${key}`);
    let created = false;
    req.onupgradeneeded = () => { created = true; };
    req.onsuccess = () => { req.result.close(); if (created) indexedDB.deleteDatabase(`/pglite/pgquest-${key}`); res(!created); };
    req.onerror = () => res(false);
  });
  const db = exists ? new PGlite(dataDir, { database: DATABASE, parsers }) : new PGlite(dataDir, { database: DATABASE, loadDataDir: await base(), parsers });
  await db.waitReady;
  return db;
}

type Open = { persist?: string };
function get(name: string, open: Open = {}): Promise<PGlite> {
  let p = dbs.get(name);
  if (!p) {
    p = open.persist ? persistent(open.persist) : fresh();
    p.catch(() => dbs.delete(name));
    dbs.set(name, p);
  }
  return p;
}

async function close(name: string) {
  const p = dbs.get(name);
  dbs.delete(name);
  if (p) await (await p).close().catch(() => {});
}

async function withFresh<T>(fn: (db: PGlite) => Promise<T>): Promise<T> {
  const db = await fresh();
  try { return await fn(db); } finally { await db.close().catch(() => {}); }
}

type Ex = Gradable & { id: string };
function expectedFor(ex: Ex): Promise<ResultSet | null> {
  const key = `${ex.id}:${hash(ex.setup + '\u0000' + ex.solution + '\u0000' + ex.check)}`;
  let p = expected.get(key);
  if (!p) {
    p = withFresh(async (db) => {
      const o = await outcome(db as unknown as Db, ex, ex.solution);
      if (o.error || o.checkError) throw new Error(`The reference solution failed: ${o.error ?? o.checkError}`);
      return o.result;
    });
    p.catch(() => expected.delete(key));
    expected.set(key, p);
  }
  return p;
}

type Msg =
  | { id: number; op: 'init' }
  | { id: number; op: 'run'; name: string; open?: Open; sql: string; settings: Settings; setup?: string }
  | { id: number; op: 'close'; name: string }
  | { id: number; op: 'reset'; name: string; open?: Open }
  | { id: number; op: 'grade'; ex: Ex; sql: string }
  | { id: number; op: 'expected'; ex: Ex }
  | { id: number; op: 'schema'; name: string; open?: Open; tables: string[]; setup?: string }
  | { id: number; op: 'visualize'; name: string; open?: Open; sql: string; setup?: string }
  | { id: number; op: 'reference'; name: string; open?: Open };

const setupDone = new Map<string, string>();

async function handle(m: Msg): Promise<unknown> {
  switch (m.op) {
    case 'init': {
      await base();
      return true;
    }
    case 'run': {
      const db = await get(m.name, m.open);
      if (m.setup && setupDone.get(m.name) !== m.setup) { await db.exec(m.setup); setupDone.set(m.name, m.setup); }
      return runScript(db as unknown as Db, m.sql, m.settings, { final: true, now: () => performance.now() });
    }
    case 'close':
      setupDone.delete(m.name);
      await close(m.name);
      return true;
    case 'reset': {
      setupDone.delete(m.name);
      await close(m.name);
      if (m.open?.persist) {
        await new Promise<void>((res) => { const r = indexedDB.deleteDatabase(`/pglite/pgquest-${m.open!.persist}`); r.onsuccess = r.onerror = r.onblocked = () => res(); });
      }
      await get(m.name, m.open);
      return true;
    }
    case 'expected':
      return expectedFor(m.ex);
    case 'grade': {
      const exp = await expectedFor(m.ex);
      if (!exp) throw new Error('The reference solution returned no result.');
      return withFresh((db) => grade(db as unknown as Db, m.ex, m.sql, exp));
    }
    case 'visualize': {
      const db = await get(m.name, m.open);
      if (m.setup && setupDone.get(m.name) !== m.setup) { await db.exec(m.setup); setupDone.set(m.name, m.setup); }
      return visualize(db as unknown as Db, m.sql);
    }
    case 'reference': {
      // every user table with its foreign keys: drives the database reference sheet and ER diagram
      const db = await get(m.name, m.open);
      const t = await db.query<{ t: string }>(`select c.relname as t from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where c.relkind in ('r', 'p') and n.nspname = 'public' order by 1`);
      const fks = await db.query<{ from_table: string; from_cols: string; to_table: string; to_cols: string; name: string; rules: string }>(
        `select conrelid::regclass::text as from_table, confrelid::regclass::text as to_table, conname as name,
                (select string_agg(attname, ', ' order by k.i) from unnest(conkey) with ordinality k(n, i) join pg_attribute a on a.attrelid = conrelid and a.attnum = k.n) as from_cols,
                (select string_agg(attname, ', ' order by k.i) from unnest(confkey) with ordinality k(n, i) join pg_attribute a on a.attrelid = confrelid and a.attnum = k.n) as to_cols,
                regexp_replace(pg_get_constraintdef(oid), '^.*\\)\\s*', '') as rules
           from pg_constraint where contype = 'f' and connamespace = 'public'::regnamespace order by 1, 3`);
      return { tables: t.rows.map((r) => r.t), fks: fks.rows };
    }
    case 'schema': {
      const db = await get(m.name, m.open);
      if (m.setup && setupDone.get(m.name) !== m.setup) { await db.exec(m.setup); setupDone.set(m.name, m.setup); }
      const out = [];
      for (const t of m.tables) {
        const cols = await db.query<{ name: string; type: string; pk: string; fk: string | null; nn: string }>(
          `select a.attname as name, format_type(a.atttypid, a.atttypmod) as type,
                  (exists (select 1 from pg_constraint c where c.conrelid = a.attrelid and c.contype = 'p' and a.attnum = any(c.conkey)))::text as pk,
                  (select confrelid::regclass::text from pg_constraint c where c.conrelid = a.attrelid and c.contype = 'f' and a.attnum = any(c.conkey) limit 1) as fk,
                  a.attnotnull::text as nn
             from pg_attribute a where a.attrelid = to_regclass($1) and a.attnum > 0 and not a.attisdropped order by a.attnum`,
          [t],
        );
        if (!cols.rows.length) continue;
        const count = await db.query<{ n: string }>(`select count(*) as n from ${t.replace(/[^a-z0-9_.]/gi, '')}`);
        const preview = await db.query(`select * from ${t.replace(/[^a-z0-9_.]/gi, '')} limit 8`, [], { rowMode: 'array' });
        out.push({
          table: t,
          columns: cols.rows.map((c) => ({ name: c.name, type: c.type, pk: c.pk === 'true', fk: c.fk, notNull: c.nn === 'true' })),
          count: Number(count.rows[0].n),
          fields: preview.fields,
          rows: (preview.rows as unknown[][]).map((r) => r.map(cellText)),
        });
      }
      return out;
    }
  }
}

self.onmessage = async (e: MessageEvent<Msg>) => {
  const m = e.data;
  try {
    self.postMessage({ id: m.id, ok: true, value: await handle(m) });
  } catch (err) {
    self.postMessage({ id: m.id, ok: false, error: (err as Error)?.message ?? String(err) });
  }
};
