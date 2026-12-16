'use client';
// Final exam practice (course.json → "finalExam"): one random paper across several chapters, laid out like the
// real exam. Section A "matching the columns": numbered terms in column A, lettered definitions in column B (with a
// few extra definitions that match nothing); the student writes a letter next to each term. Section B: multiple
// choice. Nothing is marked until the paper is submitted; then the score (1 point per item), a per-section and
// per-chapter breakdown, and every answer with its correction.
import { BookOpen, ChevronDown, Clock, RotateCcw, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { loadChapter, onFinal, shuffle, useCourse, type FinalExam as FinalT, type Question } from '@/lib/course';
import { canShuffleChoices } from '@/lib/choices';
import { completeDay, type Game } from '@/lib/store';
import { Bar, Btn, Modal, QText } from './ui';

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const XP_PER_POINT = 10;
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.max(0, s) % 60).padStart(2, '0')}`;

type MatchRow = { id: string; chapterId: string; left: string; right: string };
type MatchPart = { label: string; rows: MatchRow[]; column: string[] }; // column B: rights + extras, shuffled
type McqItem = { key: string; chapterId: string; order: number[] };
type McqPart = { label: string; items: McqItem[] };
type Paper = { match: MatchPart | null; mcq: McqPart | null };

/** Takes `count` items round-robin across chapters, so every chapter gets about the same share. */
function spread<T>(byChapter: T[][], count: number): T[] {
  const pools = byChapter.map((p) => shuffle(p));
  const out: T[] = [];
  for (let round = 0; out.length < count && pools.some((p) => p.length); round++) {
    for (const p of shuffle(pools)) {
      if (out.length >= count) break;
      const x = p.shift();
      if (x !== undefined) out.push(x);
    }
  }
  return out;
}

function drawPaper(fe: FinalT, chapters: { id: string; pairs: { left: string; right: string }[] }[], questions: Record<string, Question>): Paper {
  let match: MatchPart | null = null;
  let mcq: McqPart | null = null;
  for (const sec of fe.sections) {
    if (sec.kind === 'match' && !match) {
      // never two rows with the same term or the same definition (column B must be unambiguous)
      const seenL = new Set<string>(), seenR = new Set<string>();
      const all = chapters.map((ch) => ch.pairs.map((p, i) => ({ id: `${ch.id}#${i}`, chapterId: ch.id, left: p.left, right: p.right })).filter((p) => onFinal(fe, p.chapterId, { pair: p.left })));
      const rows: MatchRow[] = [];
      for (const r of spread(all, all.flat().length)) {
        if (rows.length >= sec.count) break;
        const l = r.left.toLowerCase(), rt = r.right.toLowerCase();
        if (seenL.has(l) || seenR.has(rt)) continue;
        seenL.add(l); seenR.add(rt); rows.push(r);
      }
      const extras = shuffle(all.flat().filter((r) => !seenR.has(r.right.toLowerCase()) && !seenL.has(r.left.toLowerCase())))
        .filter((r, i, a) => a.findIndex((x) => x.right === r.right) === i)
        .slice(0, sec.extra)
        .map((r) => r.right);
      match = { label: sec.label, rows, column: shuffle([...rows.map((r) => r.right), ...extras]) };
    }
    if (sec.kind === 'mcq' && !mcq) {
      const byCh = chapters.map((ch) => Object.values(questions).filter((q) => q.chapterId === ch.id && onFinal(fe, ch.id, { section: q.section })));
      mcq = {
        label: sec.label,
        items: spread(byCh, sec.count).map((q) => {
          const idx = q.choices.map((_, i) => i);
          return { key: q.key, chapterId: q.chapterId, order: canShuffleChoices(q) ? shuffle(idx) : idx };
        }),
      };
    }
  }
  return { match, mcq };
}

export default function FinalExamLoader({ g, onExit }: { g: Game; onExit: () => void }) {
  const course = useCourse();
  const fe = course.finalExam;
  const [questions, setQuestions] = useState<Record<string, Question> | null>(null);
  const [error, setError] = useState(false);
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (!fe) return;
    let alive = true;
    setError(false);
    Promise.all(fe.chapterIds.map((id) => loadChapter(id)))
      .then((parts) => alive && setQuestions(Object.assign({}, ...parts)))
      .catch(() => alive && setError(true));
    return () => { alive = false; };
  }, [fe, round]);
  if (!fe) return null;
  if (questions) return <Paper key={round} g={g} fe={fe} questions={questions} onExit={onExit} onRestart={() => { setRound((r) => r + 1); window.scrollTo({ top: 0 }); }} />;
  return (
    <div className="onboard">
      <div className="center-col">
        {error ? (
          <>
            <p>Couldn&apos;t load the questions. Check your connection.</p>
            <Btn variant="primary" onClick={() => setRound((r) => r + 1)}>Try again</Btn>
            <button className="link-btn" onClick={onExit}>Back</button>
          </>
        ) : <p className="muted">Printing your exam paper…</p>}
      </div>
    </div>
  );
}

function Paper({ g, fe, questions, onExit, onRestart }: { g: Game; fe: FinalT; questions: Record<string, Question>; onExit: () => void; onRestart: () => void }) {
  const course = useCourse();
  const chapters = useMemo(() => fe.chapterIds.map((id) => course.chapterMap[id]).filter(Boolean), [fe, course]);
  const [paper] = useState(() => drawPaper(fe, chapters, questions));
  const [letters, setLetters] = useState<Record<string, string>>({}); // match row id → letter
  const [picks, setPicks] = useState<Record<string, number>>({}); // question key → choice index
  const [done, setDone] = useState(false);
  const [ask, setAsk] = useState<null | 'submit' | 'quit'>(null);
  const [now, setNow] = useState(() => Date.now());
  const t0 = useRef(Date.now());
  const tEnd = useRef<number | null>(null);
  const limit = fe.minutes * 60;
  const elapsed = Math.floor(((tEnd.current ?? now) - t0.current) / 1000);

  const rows = paper.match?.rows ?? [];
  const items = paper.mcq?.items ?? [];
  const total = rows.length + items.length;
  const answered = rows.filter((r) => letters[r.id]).length + items.filter((it) => picks[it.key] !== undefined).length;
  const letterOf = (right: string) => LETTERS[paper.match?.column.indexOf(right) ?? -1];
  const rowOk = (r: MatchRow) => letters[r.id] === letterOf(r.right);
  const itemOk = (it: McqItem) => picks[it.key] === questions[it.key].answer;

  const submit = useCallback(() => {
    if (tEnd.current !== null) return;
    tEnd.current = Date.now();
    setAsk(null);
    setDone(true);
    window.scrollTo({ top: 0 });
    const points = rows.filter(rowOk).length + items.filter(itemOk).length;
    const right = items.filter(itemOk).map((it) => it.key);
    const wrong = items.filter((it) => !itemOk(it)).map((it) => it.key);
    const xp = points * XP_PER_POINT;
    g.update((s) => completeDay({
      ...s,
      xp: s.xp + xp,
      todayXp: s.todayXp + xp,
      missed: [...s.missed.filter((k) => !right.includes(k)), ...wrong.filter((k) => !s.missed.includes(k))],
      stats: { ...s.stats, correct: s.stats.correct + points, answered: s.stats.answered + total },
    }));
  }, [rows, items, letters, picks, total, g]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (done) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [done]);
  useEffect(() => { if (!done && limit > 0 && elapsed >= limit) submit(); }, [done, limit, elapsed, submit]);

  const chNum = (id: string) => course.chapterMap[id]?.number ?? '';

  if (done) {
    const points = rows.filter(rowOk).length + items.filter(itemOk).length;
    const pct = total ? Math.round((points / total) * 100) : 0;
    const bySection = [
      ...(paper.match ? [{ label: paper.match.label, right: rows.filter(rowOk).length, of: rows.length }] : []),
      ...(paper.mcq ? [{ label: paper.mcq.label, right: items.filter(itemOk).length, of: items.length }] : []),
    ];
    const byChapter = chapters.map((ch) => {
      const r = rows.filter((x) => x.chapterId === ch.id), q = items.filter((x) => x.chapterId === ch.id);
      return { label: `Ch. ${ch.number ?? ''} · ${ch.title}`, right: r.filter(rowOk).length + q.filter(itemOk).length, of: r.length + q.length };
    }).filter((x) => x.of);
    return (
      <main className="exam-review final">
        <section className="exam-score">
          <small>{fe.title}</small>
          <h1>{points} / {total}</h1>
          <p className={`exam-pct ${pct >= 70 ? 'good' : 'bad'}`}>{pct}%</p>
          <p className="muted">Time: {clock(elapsed)} · +{points * XP_PER_POINT} XP · Wrong multiple-choice answers were added to Review mistakes.</p>
          <div className="exam-groups">
            {[...bySection, ...byChapter].map((x) => (
              <div key={x.label} className="exam-group">
                <span>{x.label}</span>
                <Bar value={x.right / x.of} color={x.right === x.of ? 'var(--ex-good)' : x.right === 0 ? 'var(--ex-bad)' : undefined} />
                <b>{x.right}/{x.of}</b>
              </div>
            ))}
          </div>
          <div className="exam-actions">
            <Btn variant="primary" onClick={onRestart}><RotateCcw size={16} /> New paper</Btn>
            <Btn variant="secondary" onClick={onExit}>Back to the chapters</Btn>
          </div>
        </section>
        {paper.match && <MatchSheet part={paper.match} letters={letters} review letterOf={letterOf} chNum={chNum} />}
        {paper.mcq && <McqReview part={paper.mcq} picks={picks} questions={questions} chNum={chNum} offset={rows.length} />}
        <div className="exam-actions">
          <Btn variant="primary" onClick={onRestart}><RotateCcw size={16} /> New paper</Btn>
          <Btn variant="secondary" onClick={onExit}>Back to the chapters</Btn>
        </div>
      </main>
    );
  }

  const left = limit > 0 ? limit - elapsed : null;
  return (
    <div className="lesson exam final">
      <div className="lesson-top final-top">
        <button className="icon-btn" onClick={() => setAsk('quit')} aria-label="Leave the exam"><X size={22} /></button>
        <div className="exam-title">
          <small>{fe.title} · {answered}/{total} answered · 1 point each</small>
          <Bar value={total ? answered / total : 0} />
        </div>
        <span className={`exam-clock ${left !== null && left <= 60 ? 'low' : ''}`} title={left !== null ? 'Time left' : 'Time elapsed'}>
          <Clock size={16} /> {clock(left ?? elapsed)}
        </span>
      </div>

      <div className="lesson-body final-body">
        <header className="final-head">
          <small>Principles of Management · Chapters {chapters.map((c) => c.number).join(', ')}</small>
          <h1>Final Exam</h1>
          <p className="muted">{total} points · {fe.minutes ? `${fe.minutes} minutes` : 'untimed'} · nothing is marked until you submit</p>
        </header>

        {paper.match && <MatchSheet part={paper.match} letters={letters} onPick={(id, l) => setLetters((x) => ({ ...x, [id]: l }))} letterOf={letterOf} chNum={chNum} />}

        {paper.mcq && (
          <section className="final-sec">
            <h2>{paper.mcq.label}</h2>
            <p className="muted small">Choose the best answer. {paper.mcq.items.length} points.</p>
            {paper.mcq.items.map((it, n) => {
              const q = questions[it.key];
              return (
                <article key={it.key} className="final-q">
                  <div className="q-meta"><span className="pill ghost">Q{rows.length + n + 1}</span><span className="pill ghost">Ch. {chNum(it.chapterId)}</span></div>
                  <div className="q-stem"><QText text={q.question} /></div>
                  <div className="options">
                    {it.order.map((i, d) => (
                      <button key={i} className={`opt ${picks[it.key] === i ? 'sel' : ''}`} onClick={() => setPicks((p) => ({ ...p, [it.key]: i }))} aria-pressed={picks[it.key] === i}>
                        <span className="opt-key">{LETTERS[d]}</span>
                        <span className="opt-text">{q.choices[i]}</span>
                      </button>
                    ))}
                  </div>
                </article>
              );
            })}
          </section>
        )}
      </div>

      <footer className="lesson-foot">
        <div className="foot-inner">
          <span className="foot-note">{answered} of {total} answered</span>
          <Btn variant="primary" className="check-btn" onClick={() => setAsk('submit')}>Submit paper</Btn>
        </div>
      </footer>

      <Modal open={ask === 'submit'} onClose={() => setAsk(null)} title="Submit the paper?">
        <div className="center-col">
          <p>You answered <b>{answered} of {total}</b>.{answered < total && ' Blank answers score zero.'}</p>
          <Btn variant="primary" block onClick={submit}>Submit and see my score</Btn>
          <Btn variant="ghost" block onClick={() => setAsk(null)}>Keep working</Btn>
        </div>
      </Modal>
      <Modal open={ask === 'quit'} onClose={() => setAsk(null)} title="Leave the exam?">
        <div className="center-col">
          <p>Your answers won&apos;t be saved or marked.</p>
          <Btn variant="primary" block onClick={() => setAsk(null)}>Keep going</Btn>
          <Btn variant="ghost" block onClick={onExit}>Leave</Btn>
        </div>
      </Modal>
    </div>
  );
}

/** Section A as on paper: column A (numbered terms, each with a letter box) and column B (lettered definitions). */
function MatchSheet({ part, letters, onPick, review, letterOf, chNum }: {
  part: MatchPart; letters: Record<string, string>; onPick?: (id: string, letter: string) => void; review?: boolean; letterOf: (right: string) => string; chNum: (id: string) => number | string;
}) {
  const opts = part.column.map((_, i) => LETTERS[i]);
  return (
    <section className="final-sec">
      <h2>{part.label}</h2>
      <p className="muted small">Write the letter of the matching item from column B next to each term in column A. Column B has {part.column.length - part.rows.length} extra {part.column.length - part.rows.length === 1 ? 'item' : 'items'} that match nothing. {part.rows.length} points.</p>
      <div className="match-sheet">
        <div className="match-col-a">
          <h3>Column A</h3>
          <ol>
            {part.rows.map((r, i) => {
              const mine = letters[r.id];
              const right = letterOf(r.right);
              const ok = mine === right;
              return (
                <li key={r.id} className={review ? (ok ? 'ok' : 'bad') : ''}>
                  <span className="ms-n">{i + 1}.</span>
                  {review ? (
                    <span className={`ms-box ${ok ? 'ok' : 'bad'}`}>{mine || '–'}</span>
                  ) : (
                    <select className="ms-box" value={mine ?? ''} onChange={(e) => onPick?.(r.id, e.target.value)} aria-label={`Letter for ${r.left}`}>
                      <option value="">–</option>
                      {opts.map((l) => <option key={l} value={l}>{l}</option>)}
                    </select>
                  )}
                  <span className="ms-term">{r.left}<small> · Ch. {chNum(r.chapterId)}</small>
                    {review && !ok && <em className="ms-fix">Answer: {right}. {r.right}</em>}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
        <div className="match-col-b">
          <h3>Column B</h3>
          <ol>
            {part.column.map((d, i) => <li key={d}><b>{LETTERS[i]}.</b> {d}</li>)}
          </ol>
        </div>
      </div>
    </section>
  );
}

function McqReview({ part, picks, questions, chNum, offset }: { part: McqPart; picks: Record<string, number>; questions: Record<string, Question>; chNum: (id: string) => number | string; offset: number }) {
  const [open, setOpen] = useState<Set<string>>(new Set());
  return (
    <section className="final-sec">
      <h2>{part.label}</h2>
      {part.items.map((it, n) => {
        const q = questions[it.key];
        const mine = picks[it.key];
        const ok = mine === q.answer;
        const show = open.has(it.key);
        return (
          <article key={it.key} className={`exam-item final-q ${ok ? 'good' : 'bad'}`}>
            <div className="q-meta">
              <span className={`pill exam-mark ${ok ? 'good' : 'bad'}`}>Q{offset + n + 1} · {ok ? 'Correct' : mine === undefined ? 'Not answered' : 'Wrong'}</span>
              <span className="pill ghost">Ch. {chNum(it.chapterId)}</span>
            </div>
            <div className="q-stem"><QText text={q.question} /></div>
            <div className="options">
              {it.order.map((i, d) => (
                <div key={i} className={`opt ${i === q.answer ? 'right' : i === mine ? 'bad' : 'dim'}`}>
                  <span className="opt-key">{LETTERS[d]}</span>
                  <span className="opt-text">{q.choices[i]}{i === mine && <em className="exam-yours"> · your answer</em>}</span>
                </div>
              ))}
            </div>
            {q.explanation && (
              <>
                <button className="sol-toggle" onClick={() => setOpen((o) => { const s = new Set(o); if (s.has(it.key)) s.delete(it.key); else s.add(it.key); return s; })} aria-expanded={show}>
                  <BookOpen size={14} /> {show ? 'Hide' : 'Show'} the explanation <ChevronDown size={14} style={{ transform: show ? 'rotate(180deg)' : undefined }} />
                </button>
                {show && <pre className="solution">{q.explanation}</pre>}
              </>
            )}
          </article>
        );
      })}
    </section>
  );
}
