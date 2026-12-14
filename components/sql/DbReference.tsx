'use client';
// Reference sheet of the class "university" database, read live from PostgreSQL's catalog: an ER diagram of the tables
// and foreign keys, then every table's columns, keys, referential actions and sample rows.
import { KeyRound, Link2, Maximize2, Minus, Plus } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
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
  const width = Math.max(...boxes.map((b) => b.x + W), 0) + 40;
  const height = Math.max(...boxes.map((b) => b.y + b.h), 0) + 10;

  // zoom: fits the available width by default (never above 100%); −/+ step from there, Fit goes back
  const scroller = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(1);
  const [zoom, setZoom] = useState<number | null>(null); // null = follow fit
  useEffect(() => {
    const el = scroller.current;
    if (!el || !width) return;
    // measure the outer box (its width does not depend on the diagram's scrollbars), round, and ignore tiny changes:
    // otherwise resizing the diagram toggles a scrollbar, which changes the width, which resizes the diagram again
    const box = el.parentElement ?? el;
    const ro = new ResizeObserver(() => {
      const next = Math.floor(Math.min(1, (box.getBoundingClientRect().width - 24) / width) * 100) / 100;
      setFit((f) => (Math.abs(f - next) >= 0.02 ? next : f));
    });
    ro.observe(box);
    return () => ro.disconnect();
  }, [width, boxes.length]);
  const z = zoom ?? fit;

  // right-angled connectors from the FK column to the referenced column, running through the gaps between columns
  const lines = useMemo(() => {
    if (!ref) return [];
    const rowY = (bx: (typeof boxes)[number], col: string) => {
      const i = Math.max(0, bx.t.columns.findIndex((c) => c.name === col));
      return bx.y + HEAD + i * LINE + LINE / 2 + 1;
    };
    const lanes = new Map<number, number>();
    const lane = (gx: number) => { const n = lanes.get(gx) ?? 0; lanes.set(gx, n + 1); return ((n % 5) - 2) * 7; };
    return ref.fks.flatMap((f) => {
      const a = boxes.find((b) => b.t.table === f.from_table), b = boxes.find((b2) => b2.t.table === f.to_table);
      if (!a || !b) return [];
      const sy = rowY(a, f.from_cols.split(', ')[0]), ey = rowY(b, f.to_cols.split(', ')[0]);
      let d: string;
      if (a === b) { const x0 = a.x + W; d = `M ${x0} ${sy} H ${x0 + 16} V ${ey} H ${x0}`; }
      else if (b.x > a.x) { const g = b.x - (GX - W) / 2; const gx = g + lane(g); d = `M ${a.x + W} ${sy} H ${gx} V ${ey} H ${b.x}`; }
      else if (b.x < a.x) { const g = b.x + W + (GX - W) / 2; const gx = g + lane(g); d = `M ${a.x} ${sy} H ${gx} V ${ey} H ${b.x + W}`; }
      else { const g = a.x + W + 14; const gx = g + lane(g) + 14; d = `M ${a.x + W} ${sy} H ${gx} V ${ey} H ${b.x + W}`; }
      return [{ d, f }];
    });
  }, [ref, boxes]);

  if (status !== 'ready') return <PgStarting status={status} error={error} />;
  if (err) return <pre className="out-error">{err}</pre>;
  if (!ref || !schema) return <p className="out-empty"><span className="spinner small" /> Reading the catalog…</p>;

  return (
    <div className={`dbref ${compact ? 'compact' : ''}`}>
      <section>
        <h3>ER diagram</h3>
        <p className="small muted">{schema.length} tables, {ref.fks.length} foreign keys, read from the catalog of a fresh copy of the class script. Each line runs from a foreign-key column (●) to the key it references (▶). Hover a line for its rule.</p>
        <div className="erd-zoom" role="group" aria-label="Zoom">
          <button className="icon-btn" onClick={() => setZoom(Math.max(0.3, Math.round((z - 0.1) * 10) / 10))} aria-label="Zoom out" title="Zoom out"><Minus size={14} /></button>
          <span className="small muted">{Math.round(z * 100)}%</span>
          <button className="icon-btn" onClick={() => setZoom(Math.min(1.6, Math.round((z + 0.1) * 10) / 10))} aria-label="Zoom in" title="Zoom in"><Plus size={14} /></button>
          <button className="link-btn" onClick={() => setZoom(null)} title="Fit the width"><Maximize2 size={13} /> Fit</button>
        </div>
        <div className="erd-scroll" ref={scroller}>
          <div style={{ width: width * z, height: height * z }}>
          <div className="erd" style={{ width, height, transform: `scale(${z})`, transformOrigin: '0 0' }}>
            <svg className="erd-lines" width={width} height={height} aria-hidden>
              <defs>
                <marker id="erd-end" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 1 L10 5 L0 9 z" className="erd-head" /></marker>
                <marker id="erd-start" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5"><circle cx="5" cy="5" r="4" className="erd-head" /></marker>
              </defs>
              {lines.map(({ d, f }, i) => (
                <g key={i} className="erd-fk">
                  <path d={d} markerStart="url(#erd-start)" markerEnd="url(#erd-end)" />
                  <title>{`${f.name}: ${f.from_table}(${f.from_cols}) → ${f.to_table}(${f.to_cols}) ${f.rules}`}</title>
                </g>
              ))}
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
