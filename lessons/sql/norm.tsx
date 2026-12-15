'use client';
// Normalization lesson widgets: dependency diagrams instead of SQL (the finals draw diagrams, they don't run queries).
import { useState, type ReactNode } from 'react';
import type { CustomCheck } from '@/lib/learn';
import { decomposition, gradeTables, normalForm, type NormSpec } from '@/lib/norm';
import { Seg, Viz } from '@/components/learn/kit';
import { DepDiagram, KindLegend, RelDiagrams, TableBuilder, type Draft } from '@/components/sql/DepDiagram';
import { Btn } from '@/components/ui';

/** The Summer 2023 final's table (Problem 1). */
export const COLLEGE: NormSpec = {
  table: 'STUDENT_COURSE',
  attrs: ['Student_ID', 'Student_Name', 'Student_Major', 'Course_Code', 'Course_Title', 'Faculty_ID', 'Faculty_Phone', 'Grade'],
  pk: ['Student_ID', 'Course_Code'],
  deps: [
    { from: ['Student_ID'], to: ['Student_Name', 'Student_Major'] },
    { from: ['Course_Code'], to: ['Course_Title', 'Faculty_ID'] },
    { from: ['Faculty_ID'], to: ['Faculty_Phone'] },
  ],
  tasks: ['classify', 'nf', '2nf', '3nf'],
};

/** A diagram with a "show the dependency types" toggle. */
export function DiagramViz({ spec, title, tryThis, caption }: { spec: NormSpec; title: string; tryThis?: ReactNode[]; caption?: ReactNode }) {
  const [show, setShow] = useState(false);
  return (
    <Viz title={title} tryThis={tryThis} caption={caption}>
      <Seg label="Arrows" options={[{ v: 'plain', label: 'As on the exam' }, { v: 'kinds', label: 'Colour by type' }]} value={show ? 'kinds' : 'plain'} onChange={(v) => setShow(v === 'kinds')} />
      <DepDiagram attrs={spec.attrs} pk={spec.pk} deps={spec.deps} name={spec.table} numbered kinds={show} />
      {show && <KindLegend />}
    </Viz>
  );
}

/** Step through 1NF → 2NF → 3NF (→ BCNF) and see the tables and their diagrams at each step. */
export function LadderViz({ spec, title, steps = ['1nf', '2nf', '3nf'] }: { spec: NormSpec; title: string; steps?: ('1nf' | '2nf' | '3nf' | 'bcnf')[] }) {
  const [step, setStep] = useState(steps[0]);
  const label = { '1nf': 'Start (1NF)', '2nf': '2NF', '3nf': '3NF', bcnf: 'BCNF' };
  const rels = step === '1nf' ? null : decomposition(spec, step);
  return (
    <Viz title={title} caption={step === '1nf' ? <>Highest normal form now: <b>{normalForm(spec)}</b>.</> : <>{rels!.length} tables. Each determinant became the key of its own table.</>}>
      <Seg label="Step" options={steps.map((s) => ({ v: s, label: label[s] }))} value={step} onChange={setStep} />
      {rels ? <RelDiagrams rels={rels} spec={spec} /> : <DepDiagram attrs={spec.attrs} pk={spec.pk} deps={spec.deps} name={spec.table} kinds />}
    </Viz>
  );
}

/** A practice item: write the decomposition with the table builder; graded like the Diagram Lab. */
export function normCheck(o: { id: string; spec: NormSpec; task: '2nf' | '3nf' | 'bcnf'; prompt: ReactNode; explain: ReactNode }): CustomCheck {
  return {
    id: o.id,
    kind: 'custom',
    prompt: o.prompt,
    explain: o.explain,
    solution: <RelDiagrams rels={decomposition(o.spec, o.task)} spec={o.spec} />,
    render: ({ submit, locked }) => <NormCheckBox o={o} submit={submit} locked={locked} />,
  };
}

const drafts = new Map<string, Draft[]>();

function NormCheckBox({ o, submit, locked }: { o: Parameters<typeof normCheck>[0]; submit: (ok: boolean, fb?: ReactNode) => void; locked: boolean }) {
  const [tables, set0] = useState<Draft[]>(drafts.get(o.id) ?? [{ name: '', attrs: [], pk: [] }]);
  const set = (t: Draft[]) => { drafts.set(o.id, t); set0(t); };
  const go = () => {
    const want = decomposition(o.spec, o.task);
    const r = gradeTables(tables.filter((t) => t.attrs.length), want);
    submit(r.ok, r.ok ? 'All tables and keys match.' : `${r.marks.filter(Boolean).length} of ${r.marks.length} tables right; the answer has ${want.length}.`);
  };
  return (
    <div>
      <DepDiagram attrs={o.spec.attrs} pk={o.spec.pk} deps={o.spec.deps} name={o.spec.table} compact />
      <TableBuilder attrs={o.spec.attrs} tables={tables} onChange={set} locked={locked} />
      <div className="norm-actions"><Btn variant="primary" onClick={go} disabled={locked || !tables.some((t) => t.attrs.length)}>Check</Btn></div>
    </div>
  );
}
