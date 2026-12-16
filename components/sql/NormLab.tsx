'use client';
// A normalization exercise in the style of the finals: no SQL, only the dependency diagram.
// Parts, in order: find the key (when only the FDs are given), label each dependency, give the highest normal form,
// then write the 2NF / 3NF / BCNF tables with their keys underlined. Each part is graded on its own.
import { ArrowLeft, Check, ChevronLeft, ChevronRight, Eye, KeyRound, Lightbulb } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { labKey, loadLabs, useCourse, type Chapter, type LabExercise, type LabMeta } from '@/lib/course';
import { classify, closure, decomposition, fmtDep, gradeTables, KIND_LABEL, normalForm, NFS, type DepKind, type NF, type NormSpec, type NormTask, type Rel } from '@/lib/norm';
import type { Game } from '@/lib/store';
import type { LabMode } from './LabScreen';
import { Btn } from '../ui';
import { DiffPill } from './LabList';
import { Prose } from './common';
import { DepDiagram, KindLegend, RelDiagrams, TableBuilder, type Draft } from './DepDiagram';

const TITLES: Record<NormTask, string> = {
  key: 'Find the primary key',
  classify: 'Label each dependency',
  nf: 'Highest normal form',
  '2nf': 'Normalize to 2NF',
  '3nf': 'Normalize to 3NF',
  bcnf: 'Normalize to BCNF',
};
const starsFor = (mistakes: number, reveals: number) => (mistakes === 0 && reveals === 0 ? 3 : mistakes <= 2 && reveals === 0 ? 2 : 1);

export default function NormLab({ g, chapter, meta, onExit, onOpen, mode }: { g: Game; chapter: Chapter; meta: LabMeta; onExit: () => void; onOpen: (l: LabMeta) => void; mode?: LabMode }) {
  const course = useCourse();
  const [ex, setEx] = useState<LabExercise | null>(null);
  const [loadErr, setLoadErr] = useState(false);
  const key = labKey(chapter.id, meta.id);
  const [done, setDone] = useState<Partial<Record<NormTask, boolean>>>({});
  const [mistakes, setMistakes] = useState(0);
  const [reveals, setReveals] = useState(0);
  const [hintsShown, setHintsShown] = useState(0);
  const prog = g.state.lessons[key];

  useEffect(() => {
    let alive = true;
    setEx(null); setDone({}); setMistakes(0); setReveals(0); setHintsShown(0);
    loadLabs(chapter.id).then((all) => {
      if (!alive) return;
      const e = all[key];
      if (!e?.norm) setLoadErr(true); else setEx(e);
    }).catch(() => alive && setLoadErr(true));
    return () => { alive = false; };
  }, [chapter.id, key]);

  const spec = ex?.norm;
  const tasks = spec?.tasks ?? [];
  const allDone = tasks.length > 0 && tasks.every((t) => done[t]);

  const solve = useCallback((t: NormTask) => setDone((d) => ({ ...d, [t]: true })), []);
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const miss = useCallback(() => { setMistakes((m) => m + 1); modeRef.current?.onResult(false); }, []);
  const solveClassify = useCallback(() => solve('classify'), [solve]);

  useEffect(() => {
    if (!allDone || !ex) return;
    modeRef.current?.onResult(reveals === 0); // a revealed answer doesn't count in the evaluation
    const stars = starsFor(mistakes, reveals + hintsShown);
    const xp = course.diff(ex.difficulty).xp * 2;
    g.update((s) => {
      const prev = s.lessons[key];
      const first = !prev?.done;
      const gain = first ? xp : 0;
      return {
        ...s, xp: s.xp + gain, todayXp: s.todayXp + gain, gems: s.gems + (first ? 10 : 0),
        lessons: { ...s.lessons, [key]: { done: true, stars: Math.max(prev?.stars ?? 0, stars), bestAcc: 1, plays: (prev?.plays ?? 0) + 1 } },
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allDone]);

  const list = mode?.sequence ?? chapter.labs;
  const idx = list.findIndex((l) => l.key === meta.key);
  const prev = list[idx - 1], next = list[idx + 1];
  const keyKnown = spec?.given !== 'fds' || !!done.key;

  if (loadErr) return <main className="lab"><button className="back-btn" onClick={onExit}><ArrowLeft size={18} strokeWidth={3} /> Back</button><p>Couldn&apos;t load this exercise. Check your connection and try again.</p></main>;

  return (
    <main className="lab norm-lab" style={{ ['--c' as string]: chapter.color }}>
      <div className="lab-top">
        <button className="back-btn" onClick={onExit}><ArrowLeft size={18} strokeWidth={3} /> {mode ? mode.label : chapter.title}</button>
        <span className="lab-nav">
          <button className="icon-btn" disabled={!prev} onClick={() => prev && onOpen(prev)} aria-label="Previous exercise" title={prev?.title}><ChevronLeft size={20} /></button>
          <span className="muted small">{mode ? `${mode.label} · ` : ''}{idx + 1} / {list.length}</span>
          <button className="icon-btn" disabled={!next} onClick={() => next && onOpen(next)} aria-label="Next exercise" title={next?.title}><ChevronRight size={20} /></button>
        </span>
      </div>
      {!ex || !spec ? <span className="spinner" /> : (
        <>
          <section className="card norm-problem">
            <h1>{idx + 1}. {ex.title}</h1>
            <div className="lab-tags"><DiffPill k={ex.difficulty} /><span className="tag">{ex.section}</span>{prog?.done && <span className="tag ok">Solved {'★'.repeat(prog.stars)}</span>}</div>
            <Prose text={ex.prompt} />
            {spec.given === 'fds' && (
              <div className="norm-fds">
                <b>{spec.table}({spec.attrs.join(', ')})</b>
                <ul>
                  {spec.deps.map((d, i) => <li key={i}><code>{fmtDep(d)}</code></li>)}
                  {fullOnly(spec).length > 0 && <li><code>{spec.pk.join(', ')} → {fullOnly(spec).join(', ')}</code></li>}
                </ul>
                {spec.note && <p className="small muted">{spec.note}</p>}
              </div>
            )}
            {keyKnown ? (
              <>
                {spec.given === 'fds' && <p className="small muted">The dependency diagram for the key you found:</p>}
                <DepDiagram attrs={spec.attrs} pk={spec.pk} deps={spec.deps} name={spec.table} numbered kinds={!!done.classify} />
                <p className="small muted">Note: this table has one candidate key = primary key. It is underlined.</p>
                {done.classify && <KindLegend />}
              </>
            ) : <p className="small muted">The dependency diagram appears once you have found the primary key.</p>}
            {ex.hints.length > 0 && (
              <div className="lab-hints">
                {ex.hints.slice(0, hintsShown).map((h, i) => <div key={i} className="hint-card"><b>Hint {i + 1}</b><Prose text={h} /></div>)}
                {hintsShown < ex.hints.length && !allDone && (
                  <Btn variant="secondary" onClick={() => setHintsShown((n) => n + 1)}><Lightbulb size={16} /> Show hint {hintsShown + 1}/{ex.hints.length}{!prog?.done ? ' (lowers stars)' : ''}</Btn>
                )}
              </div>
            )}
          </section>

          {tasks.map((t, i) => {
            const locked = t !== 'key' && !keyKnown;
            return (
              <section key={t} className={`card norm-task ${done[t] ? 'solved' : ''}`}>
                <h2><span className="norm-letter">{String.fromCharCode(97 + i)})</span> {TITLES[t]} {done[t] && <Check size={18} className="ok-ico" />}</h2>
                {locked ? <p className="muted small">Find the primary key first.</p>
                  : t === 'key' ? <KeyTask spec={spec} done={!!done.key} onSolve={() => solve('key')} onMiss={miss} />
                  : t === 'classify' ? <ClassifyTask spec={spec} done={!!done.classify} onSolve={solveClassify} onMiss={miss} />
                  : t === 'nf' ? <NfTask spec={spec} done={!!done.nf} onSolve={() => solve('nf')} onMiss={miss} />
                  : <DecomposeTask spec={spec} task={t} done={!!done[t]} onSolve={() => solve(t)} onMiss={miss} onReveal={() => setReveals((r) => r + 1)} />}
              </section>
            );
          })}

          {allDone && (
            <section className="card norm-task solved">
              <h2>All parts solved {'★'.repeat(starsFor(mistakes, reveals + hintsShown))}</h2>
              {ex.explanation && <Prose text={ex.explanation} />}
              {next && <div className="verdict-next"><Btn variant="gold" onClick={() => onOpen(next)}>Next exercise <ChevronRight size={16} /></Btn></div>}
            </section>
          )}
        </>
      )}
    </main>
  );
}

/** Non-key attributes only the whole key determines (the FD list states just these for the key). */
const fullOnly = (s: NormSpec) => s.attrs.filter((a) => !s.pk.includes(a) && !s.deps.some((d) => closure(d.from, s.deps).includes(a)));

type TaskProps = { spec: NormSpec; done: boolean; onSolve: () => void; onMiss: () => void };

function KeyTask({ spec, done, onSolve, onMiss }: TaskProps) {
  const [pick, setPick] = useState<string[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const check = () => {
    const ok = pick.length === spec.pk.length && pick.every((a) => spec.pk.includes(a));
    if (ok) { onSolve(); setMsg(null); return; }
    onMiss();
    // closure of the pick, to say whether it is too small or not minimal
    const c = closure(pick, [{ from: spec.pk, to: fullOnly(spec) }, ...spec.deps]);
    const missing = spec.attrs.filter((a) => !c.includes(a));
    setMsg(missing.length ? `Not a key: it does not determine ${missing.join(', ')}.` : 'It determines everything, but it is not minimal: drop an attribute that the others already determine.');
  };
  return (
    <>
      <p className="small muted">Select the attributes of the primary key: the smallest set that determines every other attribute.</p>
      <div className="tb-chips">
        {spec.attrs.map((a) => (
          <button key={a} className={`tb-chip ${done ? (spec.pk.includes(a) ? 'key' : '') : pick.includes(a) ? 'key' : ''}`} disabled={done}
            aria-pressed={pick.includes(a)} onClick={() => setPick((p) => (p.includes(a) ? p.filter((x) => x !== a) : [...p, a]))}>
            {(done ? spec.pk.includes(a) : pick.includes(a)) && <KeyRound size={12} />}{a}
          </button>
        ))}
      </div>
      {done ? <p className="norm-ok">Primary key: ({spec.pk.join(', ')}).</p> : (
        <div className="norm-actions"><Btn variant="primary" onClick={check} disabled={!pick.length}>Check</Btn>{msg && <span className="norm-bad">{msg}</span>}</div>
      )}
    </>
  );
}

function ClassifyTask({ spec, done, onSolve, onMiss }: TaskProps) {
  const answers = spec.deps.map((d) => classify(d, spec.pk));
  const kinds: DepKind[] = answers.includes('nonkey-key') || spec.tasks.includes('bcnf') ? ['partial', 'transitive', 'nonkey-key'] : ['partial', 'transitive'];
  const [picks, setPicks] = useState<(DepKind | null)[]>(spec.deps.map(() => null));
  const right = picks.filter((p, i) => p === answers[i]).length;
  const allRight = picks.every((p, j) => p === answers[j]);
  useEffect(() => { if (allRight && !done) onSolve(); }, [allRight, done, onSolve]);
  const pick = (i: number, k: DepKind) => {
    if (done || picks[i] === answers[i]) return;
    setPicks((ps) => ps.map((x, j) => (j === i ? k : x)));
    if (k !== answers[i]) onMiss();
  };
  const why = (i: number) => {
    const d = spec.deps[i];
    return answers[i] === 'partial' ? `${d.from.join(', ')} is only part of the key (${spec.pk.join(', ')}).`
      : answers[i] === 'transitive' ? `${d.from.join(', ')} is not part of the key: key → ${d.from.join(', ')} → ${d.to.join(', ')}.`
      : `${d.from.join(', ')} is not a candidate key, yet it determines the key attribute ${d.to.join(', ')}.`;
  };
  return (
    <>
      <p className="small muted">The numbers match the arrows under the diagram. The arrows on top (from the whole key) are the full dependencies.</p>
      <div className="mq-list">
        {spec.deps.map((d, i) => {
          const p = done ? answers[i] : picks[i];
          const ok = p === answers[i];
          return (
            <div key={i} className={`mq-row ${p ? (ok ? 'ok' : 'bad') : ''}`}>
              <span className="mq-letter">{i + 1}</span>
              <span className="mq-text"><code>{fmtDep(d)}</code>{p && <small>{ok ? why(i) : 'Not quite: look at where the arrow starts.'}</small>}</span>
              <span className="mq-btns wide" role="radiogroup" aria-label={`Kind of dependency ${i + 1}`}>
                {kinds.map((k) => (
                  <button key={k} role="radio" aria-checked={p === k} className={p === k ? 'on' : ''} onClick={() => pick(i, k)} disabled={done}>{KIND_LABEL[k]}</button>
                ))}
              </span>
            </div>
          );
        })}
      </div>
      {!done && <p className="small muted">{right} / {spec.deps.length} right</p>}
    </>
  );
}

const NF_WHY: Record<NF, string> = {
  '1NF': 'There is a partial dependency, so it is not in 2NF: it is in 1NF (a key exists and every cell holds one value).',
  '2NF': 'No partial dependency, but a transitive one remains: 2NF.',
  '3NF': 'No partial or transitive dependency, but a non-key attribute determines part of the key: 3NF, not BCNF.',
  BCNF: 'Every determinant is a candidate key: BCNF.',
};

function NfTask({ spec, done, onSolve, onMiss }: TaskProps) {
  const ans = normalForm(spec);
  const [p, setP] = useState<NF | null>(null);
  const shown = done ? ans : p;
  return (
    <>
      <div className="seg-pick" role="radiogroup" aria-label="Highest normal form">
        {NFS.map((n) => (
          <button key={n} role="radio" aria-checked={shown === n} disabled={done}
            className={shown === n ? (n === ans ? 'on ok' : 'on bad') : ''}
            onClick={() => { setP(n); if (n === ans) onSolve(); else onMiss(); }}>{n}</button>
        ))}
      </div>
      {shown && <p className={shown === ans ? 'norm-ok' : 'norm-bad'}>{shown === ans ? NF_WHY[ans] : 'Not quite. Check for partial dependencies first, then transitive ones, then non-key determinants.'}</p>}
    </>
  );
}

function DecomposeTask({ spec, task, done, onSolve, onMiss, onReveal }: TaskProps & { task: '2nf' | '3nf' | 'bcnf'; onReveal: () => void }) {
  const want = useMemo(() => decomposition(spec, task), [spec, task]);
  const [tables, setTables] = useState<Draft[]>([{ name: '', attrs: [], pk: [] }]);
  const [result, setResult] = useState<ReturnType<typeof gradeTables> | null>(null);
  const [tries, setTries] = useState(0);
  const [shown, setShown] = useState(false);
  const rels: Rel[] = tables.map((t) => ({ attrs: t.attrs, pk: t.pk }));
  const check = () => {
    const r = gradeTables(rels.filter((x) => x.attrs.length), want);
    const filled = tables.filter((t) => t.attrs.length);
    setTables(filled.length ? filled : tables);
    setResult(r);
    setTries((n) => n + 1);
    if (r.ok) onSolve(); else onMiss();
  };
  const reveal = () => {
    setShown(true); onReveal();
    setTables(want.map((w) => ({ name: '', attrs: [...w.attrs], pk: [...w.pk] })));
    setResult({ marks: want.map(() => true), missing: 0, ok: true });
    onSolve();
  };
  const rule = task === '2nf' ? 'Remove every partial dependency: each part of the key that determines something becomes the key of its own table. Transitive dependencies stay for now.'
    : task === '3nf' ? 'Start from 2NF and also remove every transitive dependency: its determinant becomes the key of a new table and stays in the old one as a foreign key.'
    : 'Every determinant must be a candidate key: the non-key determinant becomes the key of a new table with the key attribute it determines.';
  return (
    <>
      <p className="small muted">{rule} Write each table with its primary key; names are up to you.</p>
      <TableBuilder attrs={spec.attrs} tables={tables} onChange={(t) => { setTables(t); setResult(null); }} marks={result?.marks} locked={done} />
      {done ? (
        <>
          <p className="norm-ok">{shown ? 'The expected tables:' : 'Correct.'} The dependency diagram of each table:</p>
          <RelDiagrams rels={rels.length ? rels : want} spec={spec} names={tables.map((t) => t.name)} />
        </>
      ) : (
        <div className="norm-actions">
          <Btn variant="primary" onClick={check} disabled={!tables.some((t) => t.attrs.length)}>Check</Btn>
          {result && !result.ok && (
            <span className="norm-bad">
              {result.marks.filter(Boolean).length} of {result.marks.length} table{result.marks.length === 1 ? '' : 's'} right
              {result.missing ? `; the answer has ${want.length} table${want.length === 1 ? '' : 's'}` : ''}.
              {rels.some((r) => r.attrs.length && !r.pk.length) ? ' Every table needs a primary key (click an attribute twice).' : ''}
            </span>
          )}
          {tries >= 2 && <Btn variant="ghost" onClick={reveal}><Eye size={15} /> Show the answer (1 star max)</Btn>}
        </div>
      )}
    </>
  );
}
