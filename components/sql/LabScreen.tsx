'use client';
// One SQL Lab exercise, LeetCode style: the problem, schema and hints on the left; your editor, Run and Submit on the right.
// Run executes your SQL on your own scratch copy of the database (changes persist until you reset it).
// Submit grades it on a fresh copy: your result set is compared with the reference solution's, never the SQL text.
import { ArrowLeft, ChevronLeft, ChevronRight, Eye, Lightbulb, Play, RotateCcw, Send, Table2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { labKey, loadLabs, useCourse, type Chapter, type LabExercise, type LabMeta } from '@/lib/course';
import { onRestart, pg, type SchemaTable } from '@/lib/pg/client';
import type { ResultSet, Verdict } from '@/lib/pg/grade';
import type { Block } from '@/lib/pg/run';
import type { Game } from '@/lib/store';
import { Btn } from '../ui';
import { DiffPill } from './LabList';
import { CodeBlock, Output, PgStarting, Prose, ResultPre, SqlEditor, usePg } from './common';
import { QueryVizLoader } from './QueryViz';
import { DbReference } from './DbReference';
import { Modal } from '../ui';
import SyntaxSheet from './SyntaxSheet';
import { plKind, plSkeleton } from '@/lib/skeleton';

type LeftTab = 'problem' | 'schema' | 'solution';
type OutTab = 'run' | 'viz' | 'verdict';

/** Stars: 3 = accepted on the first submission without hints, 2 = within three submissions and at most one hint, else 1. */
const starsFor = (submissions: number, hints: number) => (submissions <= 1 && hints === 0 ? 3 : submissions <= 3 && hints <= 1 ? 2 : 1);

/** Exam mode (the final's lab evaluation): prev/next follow `sequence`, results go to `onResult`, and earlier solves don't unlock the solution. */
export type LabMode = { sequence: LabMeta[]; onResult: (ok: boolean) => void; label: string; draftTag: string };

export default function LabScreen({ g, chapter, meta, onExit, onOpen, mode }: { g: Game; chapter: Chapter; meta: LabMeta; onExit: () => void; onOpen: (l: LabMeta) => void; mode?: LabMode }) {
  const course = useCourse();
  const { status, error } = usePg();
  const [ex, setEx] = useState<LabExercise | null>(null);
  const [loadErr, setLoadErr] = useState(false);
  const key = labKey(chapter.id, meta.id);
  const user = g.profile?.name.toLowerCase() ?? 'anon';
  const DKEY = mode ? `pgq-evaldraft-${mode.draftTag}-${user}-${key}` : `pgq-draft-${user}-${key}`;
  const [sql, setSql] = useState('');
  const [left, setLeft] = useState<LeftTab>('problem');
  const [out, setOut] = useState<OutTab>('run');
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [busy, setBusy] = useState<null | 'run' | 'submit'>(null);
  const [schema, setSchema] = useState<SchemaTable[] | null>(null);
  const [expected, setExpected] = useState<ResultSet | null>(null);
  const [showExpected, setShowExpected] = useState(false);
  const [hintsShown, setHintsShown] = useState(0);
  const [subs, setSubs] = useState(0);
  const [reveal, setReveal] = useState(false);
  const [lastRun, setLastRun] = useState<string | null>(null); // SQL of the last Run, for the Visualize tab
  const [refOpen, setRefOpen] = useState(false);
  const prog = g.state.lessons[key];
  const dbName = `lab:${key}`;
  const ref = useMemo(() => (ex ? { id: ex.key, setup: ex.setup, solution: ex.solution, check: ex.check, ordered: ex.ordered } : null), [ex]);

  useEffect(() => {
    let alive = true;
    setEx(null); setVerdict(null); setBlocks([]); setSchema(null); setExpected(null); setShowExpected(false); setHintsShown(0); setSubs(0); setReveal(false); setLeft('problem'); setOut('run');
    loadLabs(chapter.id).then((all) => {
      if (!alive) return;
      const e = all[key];
      if (!e) { setLoadErr(true); return; }
      setEx(e);
      let draft: string | null = null;
      try { draft = localStorage.getItem(DKEY); } catch { /* noop */ }
      const start = plSkeleton(e.solution) ?? (e.starter ? e.starter + '\n' : '');
      const stale = !draft || !draft.trim() || draft.trim() === (e.starter ?? '').trim();
      setSql(stale ? start : draft!);
    }).catch(() => alive && setLoadErr(true));
    return () => { alive = false; };
  }, [chapter.id, key, DKEY]);

  useEffect(() => { try { if (ex) localStorage.setItem(DKEY, sql); } catch { /* noop */ } }, [sql, DKEY, ex]);
  useEffect(() => () => { void pg.close(dbName).catch(() => {}); }, [dbName]);
  useEffect(() => onRestart(() => setBlocks((b) => [...b, { kind: 'error', text: 'ERROR:  canceling statement due to statement timeout\nThe server was restarted; your scratch database was reset.', code: '57014' }])), []);

  // schema panel: real columns and sample rows of the tables this exercise uses
  useEffect(() => {
    if (status !== 'ready' || !ex || schema) return;
    const tables = ex.tables.length ? ex.tables : [];
    if (!tables.length) { setSchema([]); return; }
    pg.schema(`schema:${key}`, tables, { setup: ex.setup }).then(setSchema).catch(() => setSchema([])).finally(() => { void pg.close(`schema:${key}`).catch(() => {}); });
  }, [status, ex, schema, key]);

  const run = useCallback(async () => {
    if (!ex || busy || status !== 'ready') return;
    setBusy('run'); setOut('run');
    try {
      const r = await pg.run(dbName, sql, { expanded: false, timing: false }, { setup: ex.setup });
      setBlocks(r.blocks.length ? r.blocks : [{ kind: 'info', text: '(nothing to run)' }]);
      setLastRun(r.errors ? null : sql);
    } catch (e) {
      setBlocks([{ kind: 'error', text: `ERROR:  ${(e as Error).message}`, code: '' }]);
    } finally { setBusy(null); }
  }, [ex, busy, status, dbName, sql]);

  const submit = useCallback(async () => {
    if (!ex || !ref || busy || status !== 'ready') return;
    setBusy('submit'); setOut('verdict');
    const n = subs + 1;
    setSubs(n);
    try {
      const v = await pg.grade(ref, sql);
      setVerdict(v);
      mode?.onResult(v.ok);
      if (v.ok) {
        const stars = starsFor(n, hintsShown + (reveal ? 3 : 0));
        const xp = course.diff(ex.difficulty).xp * 2;
        g.update((s) => {
          const prev = s.lessons[key];
          const first = !prev?.done;
          const gain = first ? xp : 0;
          return {
            ...s,
            xp: s.xp + gain,
            todayXp: s.todayXp + gain,
            gems: s.gems + (first ? 10 : 0),
            lessons: { ...s.lessons, [key]: { done: true, stars: Math.max(prev?.stars ?? 0, stars), bestAcc: 1, plays: (prev?.plays ?? 0) + 1 } },
          };
        });
      } else {
        g.update((s) => {
          const prev = s.lessons[key];
          return { ...s, lessons: { ...s.lessons, [key]: { done: prev?.done ?? false, stars: prev?.stars ?? 0, bestAcc: prev?.bestAcc ?? 0, plays: (prev?.plays ?? 0) + 1 } } };
        });
      }
    } catch (e) {
      setVerdict({ ok: false, title: 'Error', detail: [(e as Error).message], blocks: [], got: null, expected: null });
    } finally { setBusy(null); }
  }, [ex, ref, busy, status, subs, sql, hintsShown, reveal, course, g, key, mode]);

  const showExpectedOutput = async () => {
    if (!ref) return;
    setShowExpected(true);
    if (!expected) setExpected(await pg.expected(ref).catch(() => null));
  };

  const resetDb = async () => {
    setBusy('run');
    try { await pg.reset(dbName); setBlocks([{ kind: 'info', text: 'Scratch database reset to the original university data' + (ex?.setup ? ' (plus this exercise\'s setup).' : '.') }]); }
    finally { setBusy(null); }
  };

  const list = mode?.sequence ?? chapter.labs;
  const idx = list.findIndex((l) => l.key === meta.key);
  const prev = list[idx - 1], next = list[idx + 1];
  const solved = mode ? !!verdict?.ok : !!prog?.done;
  const canSeeSolution = solved || (reveal && !mode);

  if (loadErr) return <main className="lab"><button className="back-btn" onClick={onExit}><ArrowLeft size={18} strokeWidth={3} /> Back</button><p>Couldn&apos;t load this exercise. Check your connection and try again.</p></main>;

  return (
    <main className="lab" style={{ ['--c' as string]: chapter.color }}>
      <div className="lab-top">
        <button className="back-btn" onClick={onExit}><ArrowLeft size={18} strokeWidth={3} /> {mode ? mode.label : chapter.title}</button>
        <span className="lab-nav">
          <button className="icon-btn" disabled={!prev} onClick={() => prev && onOpen(prev)} aria-label="Previous exercise" title={prev?.title}><ChevronLeft size={20} /></button>
          <span className="muted small">{mode ? `${mode.label} · ` : ''}{idx + 1} / {list.length}</span>
          <button className="icon-btn" disabled={!next} onClick={() => next && onOpen(next)} aria-label="Next exercise" title={next?.title}><ChevronRight size={20} /></button>
        </span>
      </div>
      <PgStarting status={status} error={error} />
      <div className="lab-split">
        <section className="lab-left card">
          <div className="lab-tabs" role="tablist">
            <button role="tab" aria-selected={left === 'problem'} className={left === 'problem' ? 'on' : ''} onClick={() => setLeft('problem')}>Description</button>
            <button role="tab" aria-selected={left === 'schema'} className={left === 'schema' ? 'on' : ''} onClick={() => setLeft('schema')}><Table2 size={14} /> Schema &amp; data</button>
            <button role="tab" aria-selected={left === 'solution'} className={left === 'solution' ? 'on' : ''} onClick={() => setLeft('solution')}>Solution</button>
          </div>
          {!ex ? <span className="spinner" /> : left === 'problem' ? (
            <div className="lab-desc">
              <h1>{idx + 1}. {ex.title}</h1>
              <div className="lab-tags"><DiffPill k={ex.difficulty} /><span className="tag">{ex.section}</span>{solved && <span className="tag ok">Solved {'★'.repeat(prog?.stars ?? 0)}</span>}</div>
              <Prose text={ex.prompt} />
              {plKind(ex.solution) && <SyntaxSheet kind={plKind(ex.solution)!} />}
              {ex.columns.length > 0 && (
                <div className="lab-expect">
                  <h3>Expected output</h3>
                  <p className="small muted">Columns, in this order{ex.ordered ? '; row order is checked' : '; any row order is accepted'}{ex.check ? '. Graded by running test queries after your SQL' : ''}:</p>
                  <code className="cols">{ex.columns.join(' | ')}</code>
                  {!showExpected ? (
                    <button className="link-btn" onClick={showExpectedOutput}><Eye size={15} /> Show the expected result</button>
                  ) : expected ? <ResultPre fields={expected.fields} rows={expected.rows} /> : <span className="spinner small" />}
                </div>
              )}
              {ex.hints.length > 0 && (
                <div className="lab-hints">
                  {ex.hints.slice(0, hintsShown).map((h, i) => <div key={i} className="hint-card"><b>Hint {i + 1}</b><Prose text={h} /></div>)}
                  {hintsShown < ex.hints.length && (
                    <Btn variant="secondary" onClick={() => { setHintsShown((n) => n + 1); }}><Lightbulb size={16} /> Show hint {hintsShown + 1}/{ex.hints.length}{!solved ? ' (lowers stars)' : ''}</Btn>
                  )}
                </div>
              )}
            </div>
          ) : left === 'schema' ? (
            <div className="lab-schema">
              <button className="link-btn" onClick={() => setRefOpen(true)}>Open the full database reference (ER diagram, all tables)</button>
              {ex.setup && <details className="setup"><summary>Setup run before your SQL</summary><CodeBlock code={ex.setup} /></details>}
              {schema === null ? <span className="spinner small" /> : schema.length === 0 ? <p className="muted small">Use <code>\dt</code> and <code>\d table</code> in Run to explore any table.</p> : schema.map((t) => (
                <div key={t.table} className="schema-table">
                  <h3>{t.table} <small>{t.count} rows</small></h3>
                  <table className="cols-table">
                    <tbody>
                      {t.columns.map((c) => (
                        <tr key={c.name}><td>{c.pk ? <b title="primary key">🔑 {c.name}</b> : c.name}</td><td className="muted">{c.type}{c.notNull && !c.pk ? ' not null' : ''}</td><td className="muted small">{c.fk ? `→ ${c.fk}` : ''}</td></tr>
                      ))}
                    </tbody>
                  </table>
                  <ResultPre fields={t.fields} rows={t.rows} title={t.count > t.rows.length ? `first ${t.rows.length} of ${t.count} rows` : undefined} />
                </div>
              ))}
            </div>
          ) : (
            <div className="lab-desc">
              {canSeeSolution ? (
                <>
                  <h3>Reference solution</h3>
                  <CodeBlock code={ex.solution} />
                  {ex.explanation && <><h3>Why it works</h3><Prose text={ex.explanation} /></>}
                  <p className="small muted">Any query that returns the same result is accepted: yours may look different.</p>
                </>
              ) : (
                <div className="center-col">
                  <p>Solve the exercise to unlock the solution and its explanation.</p>
                  {mode ? <p className="muted small">This is an evaluation: the solution unlocks once you solve it.</p> : subs >= 2 ? <Btn variant="ghost" onClick={() => setReveal(true)}>Show it anyway (1 star max)</Btn> : <p className="muted small">After two submissions you can reveal it.</p>}
                </div>
              )}
            </div>
          )}
        </section>

        <section className="lab-right">
          <div className="card lab-editor">
            <div className="lab-editor-head">
              <span className="muted small">PostgreSQL · university</span>
              {ex && plSkeleton(ex.solution) && <button className="link-btn" onClick={() => setSql(plSkeleton(ex.solution)!)} title="Replace the editor content with the syntax skeleton">Start from skeleton</button>}
              <button className="link-btn" onClick={resetDb} disabled={!!busy || status !== 'ready'} title="Undo the changes your Run made to the scratch database"><RotateCcw size={14} /> Reset data</button>
            </div>
            <SqlEditor value={sql} onChange={setSql} onRun={run} onSubmit={submit} minRows={10} />
            <div className="lab-actions">
              <span className="muted small">Ctrl+Enter run · Ctrl+Shift+Enter submit</span>
              <Btn variant="secondary" onClick={run} disabled={!!busy || status !== 'ready' || !ex}><Play size={16} /> {busy === 'run' ? 'Running…' : 'Run'}</Btn>
              <Btn variant="primary" onClick={submit} disabled={!!busy || status !== 'ready' || !ex}><Send size={16} /> {busy === 'submit' ? 'Judging…' : 'Submit'}</Btn>
            </div>
          </div>
          <div className="card lab-out">
            <div className="lab-tabs" role="tablist">
              <button role="tab" aria-selected={out === 'run'} className={out === 'run' ? 'on' : ''} onClick={() => setOut('run')}>Output</button>
              <button role="tab" aria-selected={out === 'viz'} className={out === 'viz' ? 'on' : ''} onClick={() => setOut('viz')}>Visualize</button>
              <button role="tab" aria-selected={out === 'verdict'} className={out === 'verdict' ? 'on' : ''} onClick={() => setOut('verdict')}>Submission{verdict ? (verdict.ok ? ' ✓' : ' ✗') : ''}</button>
            </div>
            {out === 'run' ? (
              <Output blocks={blocks} empty="Run your SQL to see PostgreSQL's output here." />
            ) : out === 'viz' ? (
              lastRun ? <QueryVizLoader key={lastRun} name={dbName} sql={lastRun} setup={ex?.setup} /> : <p className="out-empty">Run your SQL (without errors) to see diagrams of what it did: Venn diagrams of the rows kept and the steps PostgreSQL ran.</p>
            ) : !verdict ? (
              <p className="out-empty">Submit to have your result checked against the expected one.</p>
            ) : (
              <div className={`verdict ${verdict.ok ? 'ok' : 'bad'}`}>
                <h2>{verdict.title}</h2>
                {verdict.ok && <p>Your result set matches. {solved && prog ? `${'★'.repeat(prog.stars)} ` : ''}{subs === 1 && hintsShown === 0 ? 'First try, no hints!' : ''}</p>}
                {verdict.detail.map((d, i) => (d.startsWith('ERROR') ? <pre key={i} className="out-error">{d}</pre> : <p key={i}>{d}</p>))}
                {!verdict.ok && <Output blocks={verdict.blocks.filter((b) => b.kind === 'error')} />}
                {!verdict.ok && verdict.got && verdict.expected && (
                  <div className="verdict-cmp">
                    <div><h4>Your output</h4><ResultPre fields={verdict.got.fields} rows={verdict.got.rows.slice(0, 30)} /></div>
                    <div><h4>Expected</h4><ResultPre fields={verdict.expected.fields} rows={verdict.expected.rows.slice(0, 30)} /></div>
                  </div>
                )}
                {verdict.ok && (
                  <div className="verdict-next">
                    <Btn variant="secondary" onClick={() => setLeft('solution')}>See the explanation</Btn>
                    {next && <Btn variant="gold" onClick={() => onOpen(next)}>Next exercise <ChevronRight size={16} /></Btn>}
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      </div>
      <Modal open={refOpen} onClose={() => setRefOpen(false)} title="Database reference: university" wide>
        <DbReference compact />
      </Modal>
    </main>
  );
}
