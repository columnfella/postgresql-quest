'use client';
// The SQL Lab tab of a chapter: a LeetCode-style problem list grouped by topic, with status and difficulty.
import { CheckCircle2, Circle, CircleDot } from 'lucide-react';
import { useMemo, useState } from 'react';
import { labKey, useCourse, type Chapter, type LabMeta } from '@/lib/course';
import type { Game } from '@/lib/store';

export function DiffPill({ k }: { k: string }) {
  const course = useCourse();
  const d = course.diff(k);
  return <span className="diff-pill" style={{ ['--d' as string]: d.color }}>{d.label}</span>;
}

export function LabList({ chapter, g, onOpen }: { chapter: Chapter; g: Game; onOpen: (l: LabMeta) => void }) {
  const course = useCourse();
  const [filter, setFilter] = useState<string>('all');
  const solved = (l: LabMeta) => g.state.lessons[labKey(chapter.id, l.id)];
  const done = chapter.labs.filter((l) => solved(l)?.done).length;
  const diffs = Object.keys(course.difficulties);
  const counts = useMemo(() => Object.fromEntries(diffs.map((d) => [d, chapter.labs.filter((l) => l.difficulty === d)])), [chapter, diffs]);
  let n = 0;
  return (
    <section className="sec lab-list">
      <div className="sec-head">
        {chapter.labs.every((l) => l.kind === 'norm') ? (
          <>
            <h2>Normalization Lab</h2>
            <p>Exam-style dependency diagrams: label the dependencies, name the normal form, then write the 2NF, 3NF and BCNF tables. {done}/{chapter.labs.length} solved.</p>
          </>
        ) : (
          <>
            <h2>SQL Lab</h2>
            <p>Write real PostgreSQL against the class university database. Your result set is compared with the expected one, row by row. {done}/{chapter.labs.length} solved.</p>
          </>
        )}
      </div>
      <div className="lab-filter" role="tablist" aria-label="Difficulty">
        <button role="tab" aria-selected={filter === 'all'} className={filter === 'all' ? 'on' : ''} onClick={() => setFilter('all')}>All <small>{chapter.labs.length}</small></button>
        {diffs.filter((d) => counts[d].length).map((d) => {
          const s = counts[d].filter((l) => solved(l)?.done).length;
          return (
            <button key={d} role="tab" aria-selected={filter === d} className={filter === d ? 'on' : ''} style={{ ['--d' as string]: course.diff(d).color }} onClick={() => setFilter(d)}>
              {course.diff(d).label} <small>{s}/{counts[d].length}</small>
            </button>
          );
        })}
      </div>
      {chapter.labSections.map((sec) => {
        const list = chapter.labs.filter((l) => l.section === sec.name && (filter === 'all' || l.difficulty === filter));
        if (!list.length) return null;
        return (
          <div key={sec.name} className="lab-group">
            <h3>{sec.name}</h3>
            {sec.blurb && <p className="muted small">{sec.blurb}</p>}
            <table className="lab-table">
              <tbody>
                {list.map((l) => {
                  const p = solved(l);
                  n++;
                  return (
                    <tr key={l.id} className={p?.done ? 'done' : ''} onClick={() => { onOpen(l); }}>
                      <td className="lab-st" aria-label={p?.done ? 'Solved' : p?.plays ? 'Attempted' : 'Not started'}>
                        {p?.done ? <CheckCircle2 size={18} /> : p?.plays ? <CircleDot size={18} /> : <Circle size={18} />}
                      </td>
                      <td className="lab-title"><button onClick={(e) => { e.stopPropagation(); onOpen(l); }}>{chapter.labs.indexOf(l) + 1}. {l.title}</button></td>
                      <td className="lab-stars" aria-label={`${p?.stars ?? 0} of 3 stars`}>{'★'.repeat(p?.stars ?? 0)}<span>{'★'.repeat(3 - (p?.stars ?? 0))}</span></td>
                      <td className="lab-diff"><DiffPill k={l.difficulty} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        );
      })}
      {n === 0 && <p className="muted">No exercises at this level.</p>}
    </section>
  );
}
