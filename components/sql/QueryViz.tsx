'use client';
// Diagrams of what a query did (data from lib/pg/visualize.ts): Venn diagrams for joins, semi/anti-joins and set
// operators with real counts, and the execution steps PostgreSQL actually ran, read bottom-up with row counts.
import { ArrowDown, Filter, GitMerge, Layers, ListOrdered, Repeat, Sigma, Table2, Workflow } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { pg } from '@/lib/pg/client';
import type { Region, Step, Venn, Viz } from '@/lib/pg/visualize';

/** Two circles, shaded regions = what the query keeps. */
export function VennDiagram({ v }: { v: Venn }) {
  const id = useId().replace(/:/g, '');
  const has = (r: Region) => v.keep.includes(r);
  const fill = 'var(--viz-keep)';
  const A = { cx: 120, cy: 90, r: 66 }, B = { cx: 200, cy: 90, r: 66 };
  const c = v.counts;
  return (
    <figure className="venn">
      <figcaption><b>{v.op}</b> <span>{v.note}</span></figcaption>
      {has('product') ? (
        <svg viewBox="0 0 320 180" role="img" aria-label={`${v.op}: ${v.note}`}>
          {Array.from({ length: 4 }, (_, i) => Array.from({ length: 5 }, (_, j) => <rect key={`${i}-${j}`} x={70 + j * 38} y={22 + i * 36} width={32} height={30} rx={4} fill={fill} opacity={0.75} />))}
          <text x={160} y={174} className="venn-t">{v.a} × {v.b}</text>
        </svg>
      ) : (
        <svg viewBox="0 0 320 180" role="img" aria-label={`${v.op}: ${v.note}`}>
          <defs>
            <clipPath id={`${id}-b`}><circle {...B} /></clipPath>
            <mask id={`${id}-nob`}><rect width="320" height="180" fill="white" /><circle {...B} fill="black" /></mask>
            <mask id={`${id}-noa`}><rect width="320" height="180" fill="white" /><circle {...A} fill="black" /></mask>
          </defs>
          {(has('all') || has('A')) && <circle {...A} fill={fill} />}
          {(has('all') || has('B')) && <circle {...B} fill={fill} />}
          {has('AB') && <circle {...A} fill={fill} clipPath={`url(#${id}-b)`} />}
          {has('A-only') && <circle {...A} fill={fill} mask={`url(#${id}-nob)`} />}
          {has('B-only') && <circle {...B} fill={fill} mask={`url(#${id}-noa)`} />}
          <circle {...A} className="venn-o" />
          <circle {...B} className="venn-o" />
          <text x={84} y={92} className="venn-t">{v.kind === 'set' ? 'A' : short(v.a)}</text>
          <text x={236} y={92} className="venn-t">{v.kind === 'set' ? 'B' : short(v.b)}</text>
          {c.a !== undefined && <text x={84} y={110} className="venn-n">{c.a}</text>}
          {c.b !== undefined && <text x={236} y={110} className="venn-n">{c.b}</text>}
          {c.both !== undefined && <text x={160} y={95} className="venn-n">{c.both}</text>}
        </svg>
      )}
      <div className="venn-legend">
        {v.kind === 'set' ? <span>A = left query{c.a !== undefined ? ` (${c.a} distinct rows)` : ''} · B = right query{c.b !== undefined ? ` (${c.b})` : ''}{c.both !== undefined ? ` · in both: ${c.both}` : ''}</span>
          : <span>{v.a}{c.a !== undefined ? `: ${c.a} rows` : ''} · {v.b}{c.b !== undefined ? `: ${c.b} rows` : ''}</span>}
        {c.result !== undefined && <span className="venn-res">→ result: {c.result} row{c.result === 1 ? '' : 's'}</span>}
      </div>
    </figure>
  );
}
const short = (s: string) => (s.length > 14 ? s.slice(0, 13) + '…' : s);

const ICON = { scan: Table2, join: GitMerge, filter: Filter, group: Sigma, sort: ListOrdered, set: Layers, sub: Repeat, other: Workflow };

/** One step and, above it, the steps that feed it (so data flows downward to the result). */
function StepNode({ s, max }: { s: Step; max: number }) {
  const Icon = ICON[s.kind];
  return (
    <div className="flow-node">
      {s.children.length > 0 && (
        <>
          <div className={`flow-inputs ${s.children.length > 1 ? 'many' : ''}`}>
            {s.children.map((c, i) => <StepNode key={i} s={c} max={max} />)}
          </div>
          <ArrowDown className="flow-arrow" size={16} aria-hidden />
        </>
      )}
      <div className={`flow-box k-${s.kind}`}>
        <div className="flow-head"><Icon size={15} aria-hidden /> <b>{s.label}</b></div>
        {s.detail && <code className="flow-detail">{s.detail}</code>}
        <div className="flow-rows">
          <span className="flow-bar"><span style={{ width: `${Math.max(2, (s.rows / max) * 100)}%` }} /></span>
          <span>{s.rows} row{s.rows === 1 ? '' : 's'}{s.removed ? ` · ${s.removed} filtered out` : ''}{s.loops > 1 ? ` · ran ${s.loops}×` : ''}</span>
        </div>
      </div>
    </div>
  );
}

const maxRows = (s: Step): number => Math.max(s.rows, ...s.children.map(maxRows), 1);

export function QueryViz({ viz }: { viz: Viz }) {
  if (viz.skipped) return <p className="out-empty">{viz.skipped}</p>;
  return (
    <div className="qviz">
      <pre className="prose-code qviz-sql">{viz.statement}</pre>
      {viz.venns.length > 0 && (
        <section>
          <h4>Which rows are kept</h4>
          <div className="venn-grid">{viz.venns.map((v, i) => <VennDiagram key={i} v={v} />)}</div>
        </section>
      )}
      {viz.steps ? (
        <section>
          <h4>What PostgreSQL did <small>(EXPLAIN ANALYZE · read from the top: tables first, result last)</small></h4>
          <div className="flow"><StepNode s={viz.steps} max={maxRows(viz.steps)} /></div>
          <p className="small muted">The planner chooses how to run your query: a LEFT JOIN may run as a RIGHT join with the sides swapped, and NOT EXISTS as an anti-join. The rows are the same.</p>
        </section>
      ) : viz.error && <pre className="out-error">{viz.error}</pre>}
    </div>
  );
}

/** Runs the visualizer for `sql` on database `name` and shows the diagrams. */
export function QueryVizLoader({ name, sql, setup, open }: { name: string; sql: string; setup?: string; open?: { persist?: string } }) {
  const [viz, setViz] = useState<Viz | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    setViz(null); setErr(null);
    pg.visualize(name, sql, { setup, open }).then((v) => alive && setViz(v)).catch((e: Error) => alive && setErr(e.message));
    return () => { alive = false; };
  }, [name, sql, setup]); // eslint-disable-line react-hooks/exhaustive-deps
  if (err) return <pre className="out-error">{err}</pre>;
  if (!viz) return <p className="out-empty"><span className="spinner small" /> Analysing your query…</p>;
  return <QueryViz viz={viz} />;
}
