'use client';
// Small interactive widgets shared by the lessons: a category sorter and definition cards.
import { useState, type ReactNode } from 'react';
import { Viz } from '@/components/learn/kit';

export type Cat = { id: string; label: string; short?: string; color: string };
export type SortItem = { text: ReactNode; key: string; why: string };

/** Label each item with one category; instant right/wrong feedback per row and a running score. */
export function Sorter({ title, cats, items, tryThis }: { title: string; cats: Cat[]; items: SortItem[]; tryThis?: ReactNode[] }) {
  const [picks, setPicks] = useState<(string | null)[]>(items.map(() => null));
  const right = picks.filter((p, i) => p === items[i].key).length;
  return (
    <Viz title={title} tryThis={tryThis} caption={<>Score: <b>{right}</b> / {items.length} correct</>}>
      <div className="mq-list">
        {items.map((it, i) => {
          const p = picks[i];
          const ok = p === it.key;
          return (
            <div key={i} className={`mq-row ${p ? (ok ? 'ok' : 'bad') : ''}`}>
              <span className="mq-letter">{i + 1}</span>
              <span className="mq-text">
                {it.text}
                {p && <small>{ok ? it.why : 'Not quite: try another option.'}</small>}
              </span>
              <span className="mq-btns wide" role="radiogroup" aria-label={`Category for item ${i + 1}`}>
                {cats.map((c) => (
                  <button key={c.id} role="radio" aria-checked={p === c.id} className={p === c.id ? 'on' : ''} style={{ ['--mc' as string]: c.color }} title={c.label}
                    onClick={() => setPicks((ps) => ps.map((x, j) => (j === i ? c.id : x)))}>{c.short ?? c.label}</button>
                ))}
              </span>
            </div>
          );
        })}
      </div>
    </Viz>
  );
}

/** A labelled definition list as coloured cards (the "framework" step). */
export function Cards({ rows }: { rows: { title: string; body: ReactNode; color?: string }[] }) {
  return (
    <div className="mq-table">
      {rows.map((r) => (
        <div key={r.title} style={r.color ? { ['--mc' as string]: r.color } : undefined}><b>{r.title}</b><span>{r.body}</span></div>
      ))}
    </div>
  );
}
