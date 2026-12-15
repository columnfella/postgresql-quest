'use client';
// Normalization lesson widgets: dependency diagrams instead of SQL (the finals draw diagrams, they don't run queries).
import { useState, type ReactNode } from 'react';
import type { CustomCheck } from '@/lib/learn';
import { decomposition, gradeTables, normalForm, type NormSpec } from '@/lib/norm';
import { Presets, Seg, Viz } from '@/components/learn/kit';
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

// ---------- more examples, mixed across the lessons ----------
const spec = (table: string, attrs: string[], pk: string[], deps: [string[], string[]][]): NormSpec =>
  ({ table, attrs, pk, deps: deps.map(([from, to]) => ({ from, to })), tasks: ['classify', 'nf', '2nf', '3nf'] });

export const PIZZA = spec('ORDER_LINE', ['Order_ID', 'Pizza_Code', 'Order_Date', 'Cust_Phone', 'Cust_Address', 'Pizza_Name', 'Base_Price', 'Qty'], ['Order_ID', 'Pizza_Code'],
  [[['Order_ID'], ['Order_Date', 'Cust_Phone']], [['Pizza_Code'], ['Pizza_Name', 'Base_Price']], [['Cust_Phone'], ['Cust_Address']]]);
export const GYM = spec('SESSION', ['Member_ID', 'Class_ID', 'Member_Name', 'Plan', 'Plan_Fee', 'Class_Name', 'Trainer_ID', 'Trainer_Name', 'Attended'], ['Member_ID', 'Class_ID'],
  [[['Member_ID'], ['Member_Name', 'Plan']], [['Plan'], ['Plan_Fee']], [['Class_ID'], ['Class_Name', 'Trainer_ID']], [['Trainer_ID'], ['Trainer_Name']]]);
export const ASSIGN = spec('ASSIGNMENT', ['Proj_Num', 'Proj_Name', 'Emp_Num', 'Emp_Name', 'Job_Class', 'Chg_Hour', 'Hours'], ['Proj_Num', 'Emp_Num'],
  [[['Proj_Num'], ['Proj_Name']], [['Emp_Num'], ['Emp_Name', 'Job_Class']], [['Job_Class'], ['Chg_Hour']]]);
export const ADVISEE = spec('STUDENT', ['Std_ID', 'Std_Name', 'Advisor_ID', 'Advisor_Name', 'Advisor_Office'], ['Std_ID'],
  [[['Advisor_ID'], ['Advisor_Name', 'Advisor_Office']]]);
export const CLASS_STAFF: NormSpec = { ...spec('ENROLLMENT', ['Stu_ID', 'Staff_ID', 'Class_Code', 'Enroll_Grade'], ['Stu_ID', 'Staff_ID'], [[['Class_Code'], ['Staff_ID']]]), tasks: ['bcnf'] };
export const TUTOR: NormSpec = { ...spec('TUTORING', ['Student', 'Subject', 'Tutor'], ['Student', 'Subject'], [[['Tutor'], ['Subject']]]), tasks: ['bcnf'] };
export const ADVISOR: NormSpec = { ...spec('ST_MAJ_ADV', ['Student_ID', 'Major', 'Advisor'], ['Student_ID', 'Major'], [[['Advisor'], ['Major']]]), tasks: ['bcnf'] };

/** The ladder with an example picker: same steps, different tables. */
export function ExampleLadder({ title, examples, steps }: { title: string; examples: { label: string; spec: NormSpec }[]; steps?: ('1nf' | '2nf' | '3nf' | 'bcnf')[] }) {
  const [i, setI] = useState(0);
  return (
    <>
      <Presets items={examples.map((e, j) => ({ label: e.label, onClick: () => setI(j), active: i === j }))} />
      <LadderViz key={i} spec={examples[i].spec} title={`${title}: ${examples[i].label}`} steps={steps} />
    </>
  );
}

/** Unnormalized → 1NF: a repeating group becomes one row per value, and the key grows. */
export function RepeatingGroupViz() {
  const [flat, setFlat] = useState(false);
  const rows: [string, string, string, [string, string, string][]][] = [
    ['2201', 'Salma Idrissi', 'CS', [['CSC 3326', 'Database Systems', 'A'], ['CSC 3351', 'Operating Systems', 'B+']]],
    ['2204', 'Youssef Amrani', 'EE', [['EGR 2302', 'Engineering Economics', 'B']]],
    ['2210', 'Ines Berrada', 'CS', [['CSC 3326', 'Database Systems', 'A-'], ['MTH 2301', 'Linear Algebra', 'B'], ['CSC 3351', 'Operating Systems', 'A']]],
  ];
  return (
    <Viz title="Unnormalized → 1NF" caption={flat ? <>1NF: one value per cell. The key is now (<u>Student_ID</u>, <u>Course_Code</u>), and the redundancy is visible: names and titles repeat.</> : <>Unnormalized: each student row holds a <b>repeating group</b> of courses. No single key identifies a grade.</>}>
      <Seg label="Form" options={[{ v: 'unf', label: 'Unnormalized' }, { v: '1nf', label: '1NF' }]} value={flat ? '1nf' : 'unf'} onChange={(v) => setFlat(v === '1nf')} />
      <div className="nf-scroll">
        <table className="nf-table">
          <thead><tr><th><u>Student_ID</u></th><th>Student_Name</th><th>Major</th><th>{flat ? <u>Course_Code</u> : 'Course_Code'}</th><th>Course_Title</th><th>Grade</th></tr></thead>
          <tbody>
            {flat ? rows.flatMap(([id, n, m, cs]) => cs.map(([c, t, g]) => <tr key={id + c}><td>{id}</td><td>{n}</td><td>{m}</td><td>{c}</td><td>{t}</td><td>{g}</td></tr>))
              : rows.map(([id, n, m, cs]) => (
                <tr key={id}><td>{id}</td><td>{n}</td><td>{m}</td>
                  {[0, 1, 2].map((k) => <td key={k} className="nf-group">{cs.map((c) => <div key={c[0]}>{c[k]}</div>)}</td>)}
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </Viz>
  );
}

/** 4NF: two independent multivalued facts in one table force every combination to be stored. */
export function MvdViz() {
  const [skills, setSkills] = useState(['SQL', 'Java']);
  const [langs, setLangs] = useState(['Arabic', 'French', 'English']);
  const [split, setSplit] = useState(false);
  const moreSkills = ['Python', 'Linux', 'Excel'];
  const moreLangs = ['Spanish', 'German'];
  return (
    <Viz title="Employee 101: skills and languages" tryThis={['Add a skill and watch how many rows one table needs.', 'Switch to 4NF: the two facts no longer multiply.']}
      caption={split ? <>4NF: {skills.length} + {langs.length} = <b>{skills.length + langs.length}</b> rows. Each multivalued fact has its own table.</> : <>One table: {skills.length} × {langs.length} = <b>{skills.length * langs.length}</b> rows, because Emp →→ Skill and Emp →→ Language are independent. Leave one combination out and the data says something false.</>}>
      <Seg label="Design" options={[{ v: 'one', label: 'EMP_SKILL_LANG' }, { v: 'two', label: '4NF split' }]} value={split ? 'two' : 'one'} onChange={(v) => setSplit(v === 'two')} />
      <Presets items={[
        ...(skills.length < 5 ? [{ label: `+ skill ${moreSkills[skills.length - 2]}`, onClick: () => setSkills((s) => [...s, moreSkills[s.length - 2]]) }] : []),
        ...(langs.length < 5 ? [{ label: `+ language ${moreLangs[langs.length - 3]}`, onClick: () => setLangs((l) => [...l, moreLangs[l.length - 3]]) }] : []),
        { label: 'Reset', onClick: () => { setSkills(['SQL', 'Java']); setLangs(['Arabic', 'French', 'English']); } },
      ]} />
      <div className="nf-scroll nf-row">
        {split ? (
          <>
            <table className="nf-table"><thead><tr><th><u>Emp_ID</u></th><th><u>Skill</u></th></tr></thead><tbody>{skills.map((s) => <tr key={s}><td>101</td><td>{s}</td></tr>)}</tbody></table>
            <table className="nf-table"><thead><tr><th><u>Emp_ID</u></th><th><u>Language</u></th></tr></thead><tbody>{langs.map((l) => <tr key={l}><td>101</td><td>{l}</td></tr>)}</tbody></table>
          </>
        ) : (
          <table className="nf-table"><thead><tr><th><u>Emp_ID</u></th><th><u>Skill</u></th><th><u>Language</u></th></tr></thead>
            <tbody>{skills.flatMap((s) => langs.map((l) => <tr key={s + l}><td>101</td><td>{s}</td><td>{l}</td></tr>))}</tbody></table>
        )}
      </div>
    </Viz>
  );
}
