'use client';
// Live SQL inside lessons: a runnable example box and a practice check graded on real PostgreSQL.
// Both use the same worker as the terminal and the SQL Lab (lib/pg/client.ts); nothing is simulated.
import { BarChart3, Play, RotateCcw, Send } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import type { CustomCheck } from '@/lib/learn';
import { pg } from '@/lib/pg/client';
import type { Block } from '@/lib/pg/run';
import { Btn } from '@/components/ui';
import { Output, PgStarting, ResultPre, SqlEditor, usePg } from '@/components/sql/common';
import { QueryVizLoader } from '@/components/sql/QueryViz';
import SyntaxSheet from '@/components/sql/SyntaxSheet';
import { plKind, plSkeleton } from '@/lib/skeleton';

/** A query you can run and edit, on a scratch copy of the university database shared by the lesson. */
export function SqlRunner({ sql, title, note, setup = '', rows = 5 }: { sql: string; title?: ReactNode; note?: ReactNode; setup?: string; rows?: number }) {
  const { status, error } = usePg();
  const [code, setCode] = useState(sql);
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [busy, setBusy] = useState(false);
  const [ran, setRan] = useState<string | null>(null);
  const [viz, setViz] = useState(false);
  const name = 'lesson';
  const run = async () => {
    if (busy || status !== 'ready') return;
    setBusy(true);
    try { const r = await pg.run(name, code, { expanded: false, timing: false }, { setup }); setBlocks(r.blocks); setRan(r.errors ? null : code); }
    catch (e) { setBlocks([{ kind: 'error', text: `ERROR:  ${(e as Error).message}`, code: '' }]); }
    finally { setBusy(false); }
  };
  return (
    <div className="sql-runner">
      {title && <div className="sql-runner-title">{title}</div>}
      <PgStarting status={status} error={error} />
      <SqlEditor value={code} onChange={setCode} onRun={run} minRows={rows} label="Example query" />
      <div className="sql-runner-actions">
        <Btn variant="secondary" onClick={run} disabled={busy || status !== 'ready'}><Play size={15} /> {busy ? 'Running…' : 'Run'}</Btn>
        {ran && <Btn variant="secondary" onClick={() => setViz((v) => !v)}><BarChart3 size={15} /> {viz ? 'Hide diagram' : 'Visualize'}</Btn>}
        {code !== sql && <button className="link-btn" onClick={() => setCode(sql)}><RotateCcw size={14} /> Original</button>}
        <span className="muted small">Ctrl+Enter · edit it and run again</span>
      </div>
      <Output blocks={blocks} />
      {viz && ran && <QueryVizLoader key={ran} name={name} sql={ran} setup={setup} />}
      {note && <div className="sql-runner-note">{note}</div>}
    </div>
  );
}

/** A practice item where the student writes SQL; correct when its result equals the solution's result. */
export function sqlCheck(o: { id: string; prompt: ReactNode; solution: string; explain: ReactNode; setup?: string; check?: string; ordered?: boolean; starter?: string }): CustomCheck {
  return {
    id: o.id,
    kind: 'custom',
    prompt: o.prompt,
    explain: o.explain,
    solution: <pre className="prose-code">{o.solution}</pre>,
    render: ({ submit, locked }) => <SqlCheckBox o={o} submit={submit} locked={locked} />,
  };
}

const drafts = new Map<string, string>(); // keeps what was typed when a wrong answer remounts the box

function SqlCheckBox({ o, submit, locked }: { o: Parameters<typeof sqlCheck>[0]; submit: (ok: boolean, fb?: ReactNode) => void; locked: boolean }) {
  const { status, error } = usePg();
  const [code, setCode0] = useState(drafts.get(o.id) ?? plSkeleton(o.solution) ?? o.starter ?? '');
  const setCode = (v: string) => { drafts.set(o.id, v); setCode0(v); };
  const [busy, setBusy] = useState(false);
  const go = async () => {
    if (busy || locked || status !== 'ready') return;
    setBusy(true);
    try {
      const v = await pg.grade({ id: `learn:${o.id}`, setup: o.setup ?? '', solution: o.solution, check: o.check ?? '', ordered: !!o.ordered }, code);
      submit(v.ok, v.ok ? 'Your result matches.' : (
        <>
          <b>{v.title}.</b> {v.detail.filter((d) => !d.startsWith('ERROR')).join(' ')}
          <Output blocks={v.blocks.filter((b) => b.kind === 'error')} />
          {v.got && <ResultPre fields={v.got.fields} rows={v.got.rows.slice(0, 12)} />}
        </>
      ));
    } catch (e) {
      submit(false, (e as Error).message);
    } finally { setBusy(false); }
  };
  return (
    <div className="sql-check">
      <PgStarting status={status} error={error} />
      {!locked && plKind(o.solution) && <SyntaxSheet kind={plKind(o.solution)!} />}
      <SqlEditor value={code} onChange={setCode} onRun={go} onSubmit={go} minRows={4} disabled={locked} label="Your SQL" />
      {!locked && <Btn variant="primary" onClick={go} disabled={busy || status !== 'ready'}><Send size={15} /> {busy ? 'Checking…' : 'Check my SQL'}</Btn>}
    </div>
  );
}
