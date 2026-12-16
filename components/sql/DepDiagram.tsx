'use client';
// Dependency diagrams drawn the way the CSC 3326 finals draw them: the table as a row of boxes with the primary key
// underlined, the key's dependency bracket on top, and each partial / transitive dependency as an arrow underneath.
// Also the table builder students use to write a 2NF / 3NF / BCNF decomposition.
import { KeyRound, Plus, Trash2 } from 'lucide-react';
import { classify, depsOf, KIND_LABEL, type Dep, type DepKind, type NormSpec, type Rel } from '@/lib/norm';

const CW = 7.3; // monospace character width at 12px
const BOX_H = 30;
const KIND_COLOR: Record<DepKind, string> = { partial: 'var(--orange)', transitive: 'var(--red)', 'nonkey-key': 'var(--purple)' };
const KIND_SHORT: Record<DepKind, string> = { partial: 'partial', transitive: 'transitive', 'nonkey-key': 'non-key → key' };

export function DepDiagram({ attrs, pk, deps, kinds = false, name, numbered = false, compact = false }: {
  attrs: string[]; pk: string[]; deps: Dep[]; kinds?: boolean; name?: string; numbered?: boolean; compact?: boolean;
}) {
  const widths = attrs.map((a) => Math.max(compact ? 44 : 58, a.length * CW + 18));
  const xs: number[] = [];
  widths.reduce((x, w) => { xs.push(x + w / 2); return x + w; }, 0);
  const total = widths.reduce((a, b) => a + b, 0);
  const cx = (a: string) => xs[attrs.indexOf(a)];
  const nonKey = attrs.filter((a) => !pk.includes(a));
  const hasTop = pk.length > 0 && nonKey.length > 0;
  const PAD = 14, TOP = hasTop ? 30 : 6;
  const boxY = TOP;
  const bottom = boxY + BOX_H;
  const LV = 18;
  const H = bottom + (deps.length ? LV * deps.length + 12 : 8);
  const lineW = 1.4;
  const W = total + PAD * 2 + (kinds ? 96 : 0);
  const arrow = (x: number, y: number, up: boolean, color: string) => (
    <path d={up ? `M${x - 4},${y + 7} L${x},${y} L${x + 4},${y + 7} Z` : `M${x - 4},${y - 7} L${x},${y} L${x + 4},${y - 7} Z`} fill={color} />
  );
  const ink = 'var(--ink)';
  return (
    <figure className="dep-diagram">
      {name && <figcaption>{name}</figcaption>}
      <div className="dep-scroll">
        <svg viewBox={`${-PAD} 0 ${W} ${H}`} style={{ width: '100%', maxWidth: W, height: 'auto' }} preserveAspectRatio="xMinYMin meet" role="img"
          aria-label={`Dependency diagram of ${name ?? 'the table'}: key ${pk.join(', ')}; ${deps.map((d) => `${d.from.join(', ')} determines ${d.to.join(', ')}`).join('; ')}`}>
          {hasTop && (
            <g stroke={ink} strokeWidth={lineW} fill="none">
              <line x1={Math.min(...attrs.map(cx))} x2={Math.max(...attrs.map(cx))} y1={10} y2={10} />
              {pk.map((a) => <line key={a} x1={cx(a)} x2={cx(a)} y1={10} y2={boxY} />)}
              {nonKey.map((a) => <line key={a} x1={cx(a)} x2={cx(a)} y1={10} y2={boxY - 6} />)}
            </g>
          )}
          {hasTop && nonKey.map((a) => <g key={a}>{arrow(cx(a), boxY, false, ink)}</g>)}
          {attrs.map((a, i) => {
            const x = xs[i] - widths[i] / 2;
            const key = pk.includes(a);
            const tw = a.length * CW;
            return (
              <g key={a}>
                <rect x={x} y={boxY} width={widths[i]} height={BOX_H} className={key ? 'dep-box key' : 'dep-box'} />
                <text x={xs[i]} y={boxY + 19} textAnchor="middle" className="dep-txt" fontWeight={key ? 700 : 500}>{a}</text>
                {key && <line x1={xs[i] - tw / 2} x2={xs[i] + tw / 2} y1={boxY + 22} y2={boxY + 22} stroke={ink} strokeWidth={1.2} />}
              </g>
            );
          })}
          {deps.map((d, i) => {
            const k = classify(d, pk);
            const color = kinds ? KIND_COLOR[k] : ink;
            const y = bottom + LV * (i + 1);
            const off = ((i % 3) - 1) * 5;
            const pts = [...d.from, ...d.to].map((a) => cx(a) + off);
            const x1 = Math.min(...pts), x2 = Math.max(...pts);
            return (
              <g key={i}>
                <g stroke={color} strokeWidth={lineW} fill="none">
                  <line x1={x1} x2={x2} y1={y} y2={y} />
                  {d.from.map((a) => <line key={a} x1={cx(a) + off} x2={cx(a) + off} y1={bottom} y2={y} />)}
                  {d.to.map((a) => <line key={a} x1={cx(a) + off} x2={cx(a) + off} y1={y} y2={bottom + 6} />)}
                </g>
                {d.to.map((a) => <g key={a}>{arrow(cx(a) + off, bottom, true, color)}</g>)}
                {numbered && (
                  <g>
                    <circle cx={x1 - 9} cy={y} r={7.5} fill={color} />
                    <text x={x1 - 9} y={y + 3.5} textAnchor="middle" className="dep-num">{i + 1}</text>
                  </g>
                )}
                {kinds && <text x={x2 + 8} y={y + 4} className="dep-kind" fill={color}>{KIND_SHORT[k]}</text>}
              </g>
            );
          })}
        </svg>
      </div>
    </figure>
  );
}

/** The diagrams of a decomposition, one per table, keeping the dependencies that still apply inside it. */
export function RelDiagrams({ rels, spec, names }: { rels: Rel[]; spec: NormSpec; names?: string[] }) {
  return (
    <div className="dep-rels">
      {rels.map((r, i) => (
        <DepDiagram key={i} compact attrs={[...r.pk, ...r.attrs.filter((a) => !r.pk.includes(a))]} pk={r.pk} deps={depsOf(r, spec)} name={names?.[i] || `Table ${i + 1}`} kinds />
      ))}
    </div>
  );
}

export function KindLegend() {
  return (
    <div className="dep-legend">
      {(Object.keys(KIND_COLOR) as DepKind[]).map((k) => <span key={k}><i style={{ background: KIND_COLOR[k] }} />{KIND_LABEL[k]}</span>)}
    </div>
  );
}

export type Draft = { name: string; attrs: string[]; pk: string[] };

/** Build tables by clicking attributes: first click puts it in the table, second makes it part of the key, third removes it. */
export function TableBuilder({ attrs, tables, onChange, marks, locked }: {
  attrs: string[]; tables: Draft[]; onChange: (t: Draft[]) => void; marks?: boolean[] | null; locked?: boolean;
}) {
  const set = (i: number, t: Draft) => onChange(tables.map((x, j) => (j === i ? t : x)));
  const cycle = (t: Draft, a: string): Draft => {
    if (t.pk.includes(a)) return { ...t, attrs: t.attrs.filter((x) => x !== a), pk: t.pk.filter((x) => x !== a) };
    if (t.attrs.includes(a)) return { ...t, pk: [...t.pk, a] };
    return { ...t, attrs: [...t.attrs, a] };
  };
  return (
    <div className="tb">
      <p className="small muted">Click an attribute once to put it in the table, again to make it part of the primary key (underlined), a third time to take it out.</p>
      {tables.map((t, i) => (
        <div key={i} className={`tb-table ${marks ? (marks[i] ? 'ok' : 'bad') : ''}`}>
          <div className="tb-head">
            <input className="tb-name" value={t.name} placeholder={`TABLE_${i + 1}`} disabled={locked} aria-label={`Name of table ${i + 1}`}
              autoComplete="off" autoCorrect="off" spellCheck={false} onChange={(e) => set(i, { ...t, name: e.target.value })} />
            <code className="tb-preview">({attrs.filter((a) => t.attrs.includes(a)).sort((a, b) => Number(t.pk.includes(b)) - Number(t.pk.includes(a))).map((a, k, arr) => (
              <span key={a}>{t.pk.includes(a) ? <u>{a}</u> : a}{k < arr.length - 1 ? ', ' : ''}</span>
            ))})</code>
            {marks && <span className="tb-mark">{marks[i] ? '✓' : '✗'}</span>}
            {!locked && tables.length > 1 && (
              <button className="icon-btn" onClick={() => onChange(tables.filter((_, j) => j !== i))} aria-label={`Remove table ${i + 1}`} title="Remove this table"><Trash2 size={15} /></button>
            )}
          </div>
          <div className="tb-chips">
            {attrs.map((a) => {
              const st = t.pk.includes(a) ? 'key' : t.attrs.includes(a) ? 'in' : '';
              return (
                <button key={a} className={`tb-chip ${st}`} disabled={locked} onClick={() => set(i, cycle(t, a))}
                  aria-pressed={!!st} aria-label={`${a}: ${st === 'key' ? 'primary key' : st === 'in' ? 'in the table' : 'not in the table'}`}>
                  {st === 'key' && <KeyRound size={12} />}{a}
                </button>
              );
            })}
          </div>
        </div>
      ))}
      {!locked && <button className="link-btn" onClick={() => onChange([...tables, { name: '', attrs: [], pk: [] }])}><Plus size={15} /> Add a table</button>}
    </div>
  );
}
