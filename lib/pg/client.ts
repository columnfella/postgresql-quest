'use client';
// Page-side handle on the PostgreSQL worker (lib/pg/worker.ts). Every call has a time limit: a query that runs
// longer (an endless loop in a function, a runaway recursive CTE…) restarts the worker, like cancelling it in psql.
import type { ResultSet, Verdict } from './grade';
import type { Viz } from './visualize';
import type { RunOutput, Settings } from './run';
import type { Field, Cell } from './format';

export type SchemaTable = { table: string; columns: { name: string; type: string; pk: boolean; fk: string | null; notNull: boolean }[]; count: number; fields: Field[]; rows: Cell[][] };
export type FkInfo = { from_table: string; from_cols: string; to_table: string; to_cols: string; name: string; rules: string };
export type ExerciseRef = { id: string; setup: string; solution: string; check: string; ordered: boolean };
type Open = { persist?: string };

export const RUN_TIMEOUT = 15_000;
export class TimeoutError extends Error {}

type Pending = { resolve: (v: unknown) => void; reject: (e: Error) => void; timer: ReturnType<typeof setTimeout> };

let worker: Worker | null = null;
let seq = 0;
const pending = new Map<number, Pending>();
const listeners = new Set<() => void>();
/** Called after the worker restarted (a timeout): in-memory databases were lost. */
export const onRestart = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };

function spawn(): Worker {
  const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  w.onmessage = (e: MessageEvent<{ id: number; ok: boolean; value?: unknown; error?: string }>) => {
    const p = pending.get(e.data.id);
    if (!p) return;
    pending.delete(e.data.id);
    clearTimeout(p.timer);
    if (e.data.ok) p.resolve(e.data.value); else p.reject(new Error(e.data.error));
  };
  w.onerror = (e) => { console.error('[pg worker]', e.message); };
  return w;
}

function restart() {
  worker?.terminate();
  worker = null;
  for (const [, p] of pending) { clearTimeout(p.timer); p.reject(new Error('The database was restarted.')); }
  pending.clear();
  listeners.forEach((fn) => fn());
}

function call<T>(msg: Record<string, unknown>, timeout = RUN_TIMEOUT): Promise<T> {
  worker ??= spawn();
  const id = ++seq;
  const w = worker;
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new TimeoutError(`canceling statement due to statement timeout (${Math.round(timeout / 1000)} s)`));
      if (worker === w) restart();
    }, timeout);
    pending.set(id, { resolve: resolve as (v: unknown) => void, reject, timer });
    w.postMessage({ ...msg, id });
  });
}

export const pg = {
  /** Starts PostgreSQL and builds the university database (first visit: a few seconds; then cached). */
  init: () => call<boolean>({ op: 'init' }, 120_000),
  run: (name: string, sql: string, settings: Settings, opts: { open?: Open; setup?: string } = {}) => call<RunOutput>({ op: 'run', name, sql, settings, ...opts }),
  reset: (name: string, open?: Open) => call<boolean>({ op: 'reset', name, open }, 120_000),
  close: (name: string) => call<boolean>({ op: 'close', name }),
  schema: (name: string, tables: string[], opts: { open?: Open; setup?: string } = {}) => call<SchemaTable[]>({ op: 'schema', name, tables, ...opts }, 60_000),
  expected: (ex: ExerciseRef) => call<ResultSet | null>({ op: 'expected', ex }, 60_000),
  visualize: (name: string, sql: string, opts: { open?: Open; setup?: string } = {}) => call<Viz>({ op: 'visualize', name, sql, ...opts }),
  reference: (name: string, open?: Open) => call<{ tables: string[]; fks: FkInfo[] }>({ op: 'reference', name, open }, 60_000),
  grade: (ex: ExerciseRef, sql: string) => call<Verdict>({ op: 'grade', ex, sql }, 25_000),
};
