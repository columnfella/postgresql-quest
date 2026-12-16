'use client';
// Final evaluation, labs only: a random paper of lab exercises from every chapter on the final
// (SQL labs graded on real PostgreSQL, normalization labs as dependency diagrams).
// The paper and its results are kept in this browser, so you can leave and come back to it.
import { ArrowLeft, CheckCircle2, ChevronRight, Circle, Dices, Flag, XCircle } from 'lucide-react';
import { useMemo, useState } from 'react';
import { onFinal, useCourse, type LabMeta } from '@/lib/course';
import type { Game } from '@/lib/store';
import { Btn } from './ui';
import { DiffPill } from './sql/LabList';

export type EvalSession = { size: number; keys: string[]; res: Record<string, { ok: boolean; tries: number }>; started: number; finished?: number };

const KEY = (user: string) => `pgq-labeval-${user}`;
export function loadEval(user: string): EvalSession | null {
  try { const v = localStorage.getItem(KEY(user)); return v ? (JSON.parse(v) as EvalSession) : null; } catch { return null; }
}
function saveEval(user: string, s: EvalSession | null) {
  try { if (s) localStorage.setItem(KEY(user), JSON.stringify(s)); else localStorage.removeItem(KEY(user)); } catch { /* noop */ }
}
/** Called by the lab screens in exam mode: a solve sticks, a wrong attempt only counts a try. */
export function recordEval(user: string, key: string, ok: boolean) {
  const s = loadEval(user);
  if (!s || s.finished || !s.keys.includes(key)) return;
  const prev = s.res[key] ?? { ok: false, tries: 0 };
  s.res[key] = { ok: prev.ok || ok, tries: prev.tries + 1 };
  saveEval(user, s);
}

const shuffle = <T,>(a: T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };

/** `per` labs from each chapter, spread across its topics (round-robin over the lab sections, random within each). */
function pick(labsByChapter: LabMeta[][], per: number): string[] {
  return labsByChapter.flatMap((labs) => {
    // set operators (UNION / INTERSECT / EXCEPT) always get a slot: they are on every final
    const secs = shuffle([...new Set(labs.map((l) => l.section))]).sort((a, b) => Number(/set op/i.test(b)) - Number(/set op/i.test(a)));
    const groups = secs.map((sec) => shuffle(labs.filter((l) => l.section === sec)));
    const out: LabMeta[] = [];
    for (let i = 0; out.length < Math.min(per, labs.length); i++) {
      const g = groups[i % groups.length];
      if (g.length) out.push(g.shift()!);
    }
    // easiest first inside each chapter, so the paper ramps up
    const rank = ['beginner', 'intermediate', 'advanced', 'challenging'];
    return out.sort((a, b) => rank.indexOf(a.difficulty) - rank.indexOf(b.difficulty)).map((l) => l.key);
  });
}

const SIZES = [
  { per: 1, label: 'Quick', note: '1 per chapter' },
  { per: 2, label: 'Standard', note: '2 per chapter' },
  { per: 3, label: 'Full', note: '3 per chapter' },
];

export default function LabEval({ g, onExit, onOpen }: { g: Game; onExit: () => void; onOpen: (lab: LabMeta, sequence: LabMeta[]) => void }) {
  const course = useCourse();
  const user = g.profile?.name.toLowerCase() ?? 'anon';
  const [s, setS] = useState<EvalSession | null>(() => loadEval(user));
  const fe = course.finalExam;
  // only the labs on the final: a scoped chapter keeps just its matching sections (e.g. set operators, not joins)
  const chapters = (fe?.chapterIds ?? course.chapters.map((c) => c.id)).map((id) => course.chapterMap[id]).filter(Boolean)
    .map((c) => ({ ...c, title: fe?.scope[c.id]?.title || c.title, labs: fe ? c.labs.filter((l) => onFinal(fe, c.id, { section: l.section, labId: l.id })) : c.labs }))
    .filter((c) => c.labs.length);
  const metas = useMemo(() => Object.fromEntries(chapters.flatMap((c) => c.labs.map((l) => [l.key, l]))), [chapters]);
  const sequence = useMemo(() => (s ? s.keys.map((k) => metas[k]).filter(Boolean) : []), [s, metas]);
  const update = (n: EvalSession | null) => { saveEval(user, n); setS(n); };

  const start = (per: number) => update({ size: per, keys: pick(chapters.map((c) => c.labs), per), res: {}, started: Date.now() });

  if (!s) {
    return (
      <main className="lab-eval">
        <button className="back-btn" onClick={onExit}><ArrowLeft size={18} strokeWidth={3} /> Chapters</button>
        <section className="card le-intro">
          <h1>Final evaluation: labs only</h1>
          <p>A random paper of lab exercises from everything on the final: set operations (UNION, INTERSECT, EXCEPT), nested queries, aggregates, functions and procedures, triggers, and normalization diagrams. Hints are allowed; solutions stay locked until you solve each one here, and a revealed answer doesn't count.</p>
          <p className="small muted">{chapters.length} chapters · {chapters.reduce((n, c) => n + c.labs.length, 0)} labs in the pool. Every paper is drawn fresh.</p>
          <div className="le-sizes">
            {SIZES.map((z) => (
              <button key={z.per} className="le-size" onClick={() => start(z.per)}>
                <b>{z.label}</b><span>{z.per * chapters.length} labs</span><small>{z.note}</small>
              </button>
            ))}
          </div>
        </section>
      </main>
    );
  }

  const solved = sequence.filter((l) => s.res[l.key]?.ok).length;
  const pct = sequence.length ? Math.round((solved / sequence.length) * 100) : 0;
  const mins = Math.max(1, Math.round(((s.finished ?? Date.now()) - s.started) / 60000));
  const byChapter = chapters.map((c) => ({ c, labs: sequence.filter((l) => l.chapterId === c.id) })).filter((x) => x.labs.length);

  return (
    <main className="lab-eval">
      <div className="lab-top">
        <button className="back-btn" onClick={onExit}><ArrowLeft size={18} strokeWidth={3} /> Chapters</button>
        <span className="muted small">{s.finished ? `Finished in ${mins} min` : `Started ${mins} min ago`}</span>
      </div>
      <section className="card le-head">
        <div>
          <h1>Final evaluation: labs only</h1>
          <p className="muted small">Open each exercise, solve it, then come back here. A lab counts once it is accepted.</p>
        </div>
        <div className="le-score"><b>{solved}</b>/{sequence.length}<small>{pct}%</small></div>
        <div className="le-bar"><i style={{ width: `${pct}%` }} /></div>
      </section>

      {s.finished && (
        <section className="card le-result">
          <h2>Result: {solved} of {sequence.length} solved ({pct}%)</h2>
          <div className="le-chapters">
            {byChapter.map(({ c, labs }) => {
              const k = labs.filter((l) => s.res[l.key]?.ok).length;
              return <div key={c.id} className={k === labs.length ? 'ok' : k === 0 ? 'bad' : ''}><span>{c.title}</span><b>{k}/{labs.length}</b></div>;
            })}
          </div>
          {byChapter.some(({ labs }) => labs.some((l) => !s.res[l.key]?.ok)) && (
            <p className="small muted">Review first: {byChapter.filter(({ labs }) => labs.some((l) => !s.res[l.key]?.ok)).map(({ c }) => c.title).join(', ')}.</p>
          )}
        </section>
      )}

      {byChapter.map(({ c, labs }) => (
        <section key={c.id} className="card le-section">
          <h2 style={{ ['--c' as string]: c.color }}>{c.title}</h2>
          {labs.map((l) => {
            const r = s.res[l.key];
            const n = sequence.indexOf(l) + 1;
            return (
              <button key={l.key} className={`le-row ${r?.ok ? 'ok' : r ? 'bad' : ''}`} onClick={() => onOpen(l, sequence)}>
                {r?.ok ? <CheckCircle2 size={18} className="ok-ico" /> : r ? <XCircle size={18} className="bad-ico" /> : <Circle size={18} className="muted" />}
                <span className="le-n">{n}.</span>
                <span className="le-title">{l.title}</span>
                <span className="tag">{l.kind === 'norm' ? 'Diagram' : 'SQL'}</span>
                <DiffPill k={l.difficulty} />
                <span className="muted small">{r ? (r.ok ? `solved${r.tries > 1 ? ` in ${r.tries} tries` : ''}` : `${r.tries} wrong`) : ''}</span>
                <ChevronRight size={16} />
              </button>
            );
          })}
        </section>
      ))}

      <div className="le-actions">
        {!s.finished && <Btn variant="primary" onClick={() => update({ ...s, finished: Date.now() })}><Flag size={16} /> Finish and see my result</Btn>}
        <Btn variant="secondary" onClick={() => update(null)}><Dices size={16} /> New random paper</Btn>
      </div>
    </main>
  );
}
