'use client';
// Reference sheet of the class "university" database, read live from PostgreSQL's catalog: an ER diagram of the tables
// and foreign keys, then every table's columns, keys, referential actions and sample rows.
import { KeyRound, Link2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { pg, type FkInfo, type SchemaTable } from '@/lib/pg/client';
import { PgStarting, ResultPre, usePg } from './common';

// hand-placed so the relationship lines stay readable (column, row); other tables go to an extra row
const POS: Record<string, [number, number]> = {
  student: [0, 0], school: [1, 0], instructor: [2, 0],
  enroll: [0, 1], section: [1, 1], course: [2, 1], prerequisite: [3, 1],
  day: [0, 2], section_days: [1, 2], semester: [2, 2], term: [3, 2],
};
const W = 200, GX = 250, GY = 255, HEAD = 26, LINE = 17;

const NOTES: Record<string, string> = {
  school: 'Schools of the university; each is chaired by one instructor (ins_id).',
  instructor: 'Faculty; each belongs to a school.',
  course: 'The catalog: code, title, credits (0-4), offering school.',
  prerequisite: 'Course crs_code requires course prereq_code (a self-referencing many-to-many).',
  term: 'Semester names: 1 Spring, 2 Summer, 3 Fall.',
  semester: 'A year + term code (dates are not filled in by the class script).',
  student: 'Students with their major and school.',
  section: "A course offered in a semester: section number, type (' ' lecture, 'L' lab), times, room, capacity, instructor.",
  day: 'Day names: 0 Sunday … 6 Saturday.',
  section_days: 'Which days each section meets (one row per day: 1NF).',
  enroll: 'A student in a section, with a grade (NULL for labs and the current semester).',
};

export function DbReference({ compact }: { compact?: boolean }) {
  const { status, error } = usePg();
  const [ref, setRef] = useState<{ tables: string[]; fks: FkInfo[] } | null>(null);
  const [schema, setSchema] = useState<SchemaTable[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (status !== 'ready') return;
    let alive = true;
    (async () => {
      try {
        const r = await pg.reference('reference');
        const s = await pg.schema('reference', r.tables);
        if (alive) { setRef(r); setSchema(s); }
      } catch (e) { if (alive) setErr((e as Error).message); }
    })();
    return () => { alive = false; };
  }, [status]);

  const boxes = useMemo(() => {
    if (!schema) return [];
    let extra = 0;
    return schema.map((t) => {
      const p = POS[t.table] ?? [extra++ % 4, 3 + Math.floor((extra - 1) / 4)];
      return { t, x: p[0] * GX + 10, y: p[1] * GY + 10, h: HEAD + t.columns.length * LINE + 8 };
    });
  }, [schema]);
  const at = (name: string) => boxes.find((b) => b.t.table === name);
  const width = Math.max(...boxes.map((b) => b.x + W), 0) + 10;
  const height = Math.max(...boxes.map((b) => b.y + b.h), 0) + 10;

  if (status !== 'ready') return <PgStarting status={status} error={error} />;
  if (err) return <pre className="out-error">{err}</pre>;
  if (!ref || !schema) return <p className="out-empty"><span className="spinner small" /> Reading the catalog…</p>;

  return (
    <div className={`dbref ${compact ? 'compact' : ''}`}>
      <section>
        <h3>ER diagram</h3>
        <p className="small muted">{schema.length} tables, {ref.fks.length} foreign keys, read from the catalog of a fresh copy of the class script. A line goes from the referencing table (●) to the referenced one (▶).</p>
        <div className="erd-scroll">
          <div className="erd" style={{ width, height }}>
            <svg className="erd-lines" width={width} height={height} aria-hidden>
              <defs>
                <marker id="erd-end" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" className="erd-head" /></marker>
                <marker id="erd-start" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="6" markerHeight="6"><circle cx="5" cy="5" r="4" className="erd-head" /></marker>
              </defs>
              {ref.fks.map((f, i) => {
                const a = at(f.from_table), b = at(f.to_table);
                if (!a || !b) return null;
                let d: string;
                if (a === b) d = `M ${a.x + W} ${a.y + 34} c 36 0 36 40 0 40`;
                else if (a.x !== b.x) {
                  const sx = b.x > a.x ? a.x + W : a.x, ex = b.x > a.x ? b.x : b.x + W, sy = a.y + 13 + (i % 3) * 6, ey = b.y + 13 + (i % 3) * 6, mx = (sx + ex) / 2;
                  d = `M ${sx} ${sy} C ${mx} ${sy}, ${mx} ${ey}, ${ex} ${ey}`;
                } else {
                  const down = b.y > a.y, sx = a.x + W / 2 + ((i % 3) - 1) * 24, sy = down ? a.y + a.h : a.y, ey = down ? b.y : b.y + b.h, my = (sy + ey) / 2;
                  d = `M ${sx} ${sy} C ${sx} ${my}, ${sx} ${my}, ${sx} ${ey}`;
                }
                return (
                  <g key={i} className="erd-fk">
                    <path d={d} markerStart="url(#erd-start)" markerEnd="url(#erd-end)" />
                    <title>{`${f.name}: ${f.from_table}(${f.from_cols}) → ${f.to_table}(${f.to_cols}) ${f.rules}`}</title>
                  </g>
                );
              })}
            </svg>
            {boxes.map(({ t, x, y }) => (
              <div key={t.table} className="erd-box" style={{ left: x, top: y, width: W }}>
                <div className="erd-title">{t.table} <small>{t.count}</small></div>
                {t.columns.map((c) => (
                  <div key={c.name} className={`erd-col ${c.pk ? 'pk' : ''}`} title={`${c.type}${c.notNull ? ' not null' : ''}${c.fk ? ` → ${c.fk}` : ''}`}>
                    <span>{c.pk ? <KeyRound size={11} /> : c.fk ? <Link2 size={11} /> : <i />}{c.name}</span>
                    <small>{c.type.replace('character varying', 'varchar').replace('character', 'char').replace(' without time zone', '')}</small>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      </section>

      <section>
        <h3>Tables</h3>
        {schema.map((t) => {
          const out = ref.fks.filter((f) => f.from_table === t.table);
          const inn = ref.fks.filter((f) => f.to_table === t.table);
          return (
            <details key={t.table} className="dbref-table" open={!compact && t.table === 'section'}>
              <summary><b>{t.table}</b> <span className="muted small">{t.count} rows · {t.columns.length} columns</span>{NOTES[t.table] && <span className="dbref-note">{NOTES[t.table]}</span>}</summary>
              <table className="cols-table">
                <thead><tr><th>column</th><th>type</th><th>constraints</th></tr></thead>
                <tbody>
                  {t.columns.map((c) => (
                    <tr key={c.name}><td>{c.pk ? <b>{c.name}</b> : c.name}</td><td className="muted">{c.type}</td><td className="muted small">{[c.pk && 'PK', c.notNull && !c.pk && 'NOT NULL', c.fk && `FK → ${c.fk}`].filter(Boolean).join(' · ')}</td></tr>
                  ))}
                </tbody>
              </table>
              {out.length > 0 && <ul className="dbref-fks">{out.map((f) => <li key={f.name}><code>{f.name}</code>: ({f.from_cols}) → {f.to_table}({f.to_cols}) <span className="muted">{f.rules || 'NO ACTION'}</span></li>)}</ul>}
              {inn.length > 0 && <p className="small muted">Referenced by: {inn.map((f) => `${f.from_table} (${f.name})`).join(', ')}</p>}
              <ResultPre fields={t.fields} rows={t.rows} title={t.count > t.rows.length ? `first ${t.rows.length} of ${t.count} rows` : undefined} />
            </details>
          );
        })}
      </section>
    </div>
  );
}

export default function DbReferencePage({ onBack }: { onBack?: () => void }) {
  return (
    <main className="ref-page">
      <div className="term-top">
        {onBack && <button className="back-btn" onClick={onBack}>← Back</button>}
        <h1>Database reference <small>university</small></h1>
      </div>
      <DbReference />
    </main>
  );
}
