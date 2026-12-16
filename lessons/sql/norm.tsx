'use client';
// Normalization lesson widgets: dependency diagrams instead of SQL (the finals draw diagrams, they don't run queries).
import { useState, type ReactNode } from 'react';
import type { CustomCheck } from '@/lib/learn';
import { allDeps, classify, closure, decomposition, gradeTables, KIND_LABEL, normalForm, type DepKind, type NormSpec } from '@/lib/norm';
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
  const label = { '1nf': 'Start', '2nf': '2NF', '3nf': '3NF', bcnf: 'BCNF' };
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

// ---------- exam-style practice items: find the key, label every arrow ----------
const keyDrafts = new Map<string, string[]>();

/** Given only the FDs (as on the exam), pick the attributes of the primary key. */
export function keyCheck(o: { id: string; spec: NormSpec; prompt: ReactNode; explain: ReactNode; note?: string }): CustomCheck {
  return {
    id: o.id, kind: 'custom', prompt: o.prompt, explain: o.explain,
    solution: <p>Primary key: ({o.spec.pk.join(', ')})</p>,
    render: ({ submit, locked }) => <KeyBox o={o} submit={submit} locked={locked} />,
  };
}
function KeyBox({ o, submit, locked }: { o: Parameters<typeof keyCheck>[0]; submit: (ok: boolean, fb?: ReactNode) => void; locked: boolean }) {
  const [pick, set0] = useState<string[]>(keyDrafts.get(o.id) ?? []);
  const set = (v: string[]) => { keyDrafts.set(o.id, v); set0(v); };
  const s = o.spec;
  const go = () => {
    const ok = pick.length === s.pk.length && pick.every((a) => s.pk.includes(a));
    if (ok) return submit(true, 'That is the key.');
    const c = closure(pick, allDeps(s));
    const miss = s.attrs.filter((a) => !c.includes(a));
    submit(false, miss.length ? `Not a key: it doesn’t determine ${miss.join(', ')}.` : 'It determines everything but isn’t minimal: drop what the others already determine.');
  };
  return (
    <div>
      <div className="norm-fds">
        <b>{s.table}({s.attrs.join(', ')})</b>
        <ul>{s.deps.map((d, i) => <li key={i}><code>{d.from.join(', ')} → {d.to.join(', ')}</code></li>)}</ul>
        {o.note && <p className="small muted">{o.note}</p>}
      </div>
      <div className="tb-chips">
        {s.attrs.map((a) => (
          <button key={a} className={`tb-chip ${pick.includes(a) ? 'key' : ''}`} disabled={locked} aria-pressed={pick.includes(a)}
            onClick={() => set(pick.includes(a) ? pick.filter((x) => x !== a) : [...pick, a])}>{a}</button>
        ))}
      </div>
      <div className="norm-actions"><Btn variant="primary" onClick={go} disabled={locked || !pick.length}>Check</Btn></div>
    </div>
  );
}

const clsDrafts = new Map<string, (DepKind | '')[]>();
/** The diagram with numbered arrows; label each one partial / transitive / non-key → key. */
export function classifyCheck(o: { id: string; spec: NormSpec; prompt: ReactNode; explain: ReactNode; bcnf?: boolean }): CustomCheck {
  return {
    id: o.id, kind: 'custom', prompt: o.prompt, explain: o.explain,
    solution: <ul>{o.spec.deps.map((d, i) => <li key={i}>{i + 1}. {d.from.join(', ')} → {d.to.join(', ')}: <b>{KIND_LABEL[classify(d, o.spec.pk)]}</b></li>)}</ul>,
    render: ({ submit, locked }) => <ClassifyBox o={o} submit={submit} locked={locked} />,
  };
}
function ClassifyBox({ o, submit, locked }: { o: Parameters<typeof classifyCheck>[0]; submit: (ok: boolean, fb?: ReactNode) => void; locked: boolean }) {
  const s = o.spec;
  const [picks, set0] = useState<(DepKind | '')[]>(clsDrafts.get(o.id) ?? s.deps.map(() => ''));
  const set = (v: (DepKind | '')[]) => { clsDrafts.set(o.id, v); set0(v); };
  const kinds: DepKind[] = o.bcnf ? ['partial', 'transitive', 'nonkey-key'] : ['partial', 'transitive'];
  const go = () => {
    const wrong = s.deps.map((d, i) => (picks[i] === classify(d, s.pk) ? null : i + 1)).filter((x): x is number => x !== null);
    submit(!wrong.length, wrong.length ? `Arrow${wrong.length > 1 ? 's' : ''} ${wrong.join(', ')} ${wrong.length > 1 ? 'are' : 'is'} wrong. Look at where each arrow starts.` : 'All arrows labelled correctly.');
  };
  return (
    <div>
      <DepDiagram attrs={s.attrs} pk={s.pk} deps={s.deps} name={s.table} numbered compact />
      <div className="mq-list">
        {s.deps.map((d, i) => (
          <div key={i} className="mq-row">
            <span className="mq-letter">{i + 1}</span>
            <span className="mq-text"><code>{d.from.join(', ')} → {d.to.join(', ')}</code></span>
            <span className="mq-btns wide" role="radiogroup" aria-label={`Kind of arrow ${i + 1}`}>
              {kinds.map((k) => (
                <button key={k} role="radio" aria-checked={picks[i] === k} className={picks[i] === k ? 'on' : ''} disabled={locked}
                  onClick={() => set(picks.map((x, j) => (j === i ? k : x)))}>{KIND_LABEL[k]}</button>
              ))}
            </span>
          </div>
        ))}
      </div>
      <div className="norm-actions"><Btn variant="primary" onClick={go} disabled={locked || picks.some((p) => !p)}>Check</Btn></div>
    </div>
  );
}

// more exam-style tables (fresh names, same shapes as the finals)
export const REG = spec('REGISTRATION', ['Student_ID', 'Section_ID', 'Student_Name', 'Student_Email', 'Section_Room', 'Section_Time', 'Grade'], ['Student_ID', 'Section_ID'],
  [[['Student_ID'], ['Student_Name', 'Student_Email']], [['Section_ID'], ['Section_Room', 'Section_Time']]]);
export const EMPCHAIN = spec('EMPLOYEE', ['Emp_ID', 'Emp_Name', 'Dept_ID', 'Dept_Name', 'Manager_ID', 'Manager_Name'], ['Emp_ID'],
  [[['Dept_ID'], ['Dept_Name', 'Manager_ID']], [['Manager_ID'], ['Manager_Name']]]);
export const LIBRARY = spec('LOAN', ['Member_ID', 'Member_Name', 'Member_Type', 'Book_ISBN', 'Book_Title', 'Publisher_ID', 'Publisher_Phone', 'Due_Date'], ['Member_ID', 'Book_ISBN'],
  [[['Member_ID'], ['Member_Name', 'Member_Type']], [['Book_ISBN'], ['Book_Title', 'Publisher_ID']], [['Publisher_ID'], ['Publisher_Phone']]]);
export const ORDER1NF = spec('ORDER_LINE', ['Order_ID', 'Order_Date', 'Cust_ID', 'Cust_Name', 'Prod_ID', 'Prod_Desc', 'Qty'], ['Order_ID', 'Prod_ID'],
  [[['Order_ID'], ['Order_Date', 'Cust_ID']], [['Cust_ID'], ['Cust_Name']], [['Prod_ID'], ['Prod_Desc']]]);
export const THERAPY: NormSpec = { ...spec('SESSION', ['Patient_ID', 'Therapy', 'Therapist', 'Sessions_Left'], ['Patient_ID', 'Therapy'], [[['Therapist'], ['Therapy']]]), tasks: ['bcnf'] };

// ---------- "does this FD hold?" on a small real table ----------
const FD_COLS = ['Student_ID', 'Student_Name', 'Course_Code', 'Course_Title', 'Grade'] as const;
const FD_ROWS: string[][] = [
  ['2201', 'Salma', 'CSC 3326', 'Database Systems', 'A'],
  ['2201', 'Salma', 'CSC 3351', 'Operating Systems', 'B+'],
  ['2204', 'Youssef', 'CSC 3326', 'Database Systems', 'B'],
  ['2210', 'Salma', 'MTH 2301', 'Linear Algebra', 'B'],
  ['2210', 'Salma', 'CSC 3326', 'Database Systems', 'A-'],
];
const FD_TESTS: { left: number[]; right: number; label: string }[] = [
  { left: [0], right: 1, label: 'Student_ID → Student_Name' },
  { left: [1], right: 0, label: 'Student_Name → Student_ID' },
  { left: [2], right: 3, label: 'Course_Code → Course_Title' },
  { left: [2], right: 4, label: 'Course_Code → Grade' },
  { left: [0, 2], right: 4, label: 'Student_ID, Course_Code → Grade' },
];
const GROUP_COLORS = ['var(--cyan)', 'var(--purple)', 'var(--orange)', 'var(--green)', 'var(--red)'];

/** Pick an FD: rows are grouped by the left side; it holds when every group has one right-side value. */
export function FdTableViz() {
  const [i, setI] = useState(0);
  const t = FD_TESTS[i];
  const keyOf = (r: string[]) => t.left.map((c) => r[c]).join(' + ');
  const groups = [...new Set(FD_ROWS.map(keyOf))];
  const broken = groups.filter((g) => new Set(FD_ROWS.filter((r) => keyOf(r) === g).map((r) => r[t.right])).size > 1);
  const holds = broken.length === 0;
  return (
    <Viz title="Does the rule hold?" tryThis={['Rows with the same colour have the same left side. The rule holds only if each colour has ONE value on the right.']}
      caption={holds
        ? <>✓ <b>{t.label}</b> holds: every {t.left.map((c) => FD_COLS[c]).join(' + ')} value always comes with the same {FD_COLS[t.right]}.</>
        : <>✗ <b>{t.label}</b> does not hold: {broken[0]} comes with different {FD_COLS[t.right]} values.</>}>
      <Presets items={FD_TESTS.map((x, j) => ({ label: x.label, onClick: () => setI(j), active: i === j }))} />
      <div className="nf-scroll">
        <table className="nf-table">
          <thead><tr>{FD_COLS.map((c, k) => <th key={c} className={t.left.includes(k) ? 'fd-left' : k === t.right ? 'fd-right' : ''}>{c}</th>)}</tr></thead>
          <tbody>
            {FD_ROWS.map((r, ri) => {
              const g = groups.indexOf(keyOf(r));
              const bad = broken.includes(keyOf(r));
              return (
                <tr key={ri} style={{ ['--gc' as string]: GROUP_COLORS[g % GROUP_COLORS.length] }} className="fd-row">
                  {r.map((v, k) => <td key={k} className={t.left.includes(k) ? 'fd-left' : k === t.right ? (bad ? 'fd-right bad' : 'fd-right') : ''}>{v}</td>)}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Viz>
  );
}
