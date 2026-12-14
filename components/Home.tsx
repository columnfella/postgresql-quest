'use client';
import { m } from 'framer-motion';
import { Calculator, CalendarDays, GraduationCap, Moon, Settings, Star, Sun, SquareTerminal } from 'lucide-react';
import { useCourse, type Chapter } from '@/lib/course';
import { learnLessons } from '@/lessons';
import { labProgress, progressFrom } from '@/lib/progress';
import { sfx } from '@/lib/sound';
import { useTheme } from '@/lib/theme';
import { levelInfo, type Game } from '@/lib/store';
import type { PanelId } from './Game';
import { Asset, Bar, Btn } from './ui';

export function TopBar({ g, openPanel, onHome }: { g: Game; openPanel: (p: PanelId) => void; onHome: () => void }) {
  const course = useCourse();
  const s = g.state;
  const lv = levelInfo(s.xp);
  const theme = useTheme();
  const dark = theme.shown === 'dark';
  return (
    <header className="topbar">
      <div className="topbar-left">
        <button className="me-chip" onClick={() => { sfx.tap(); openPanel('profile'); }} title="Profile & badges">
          <span className="me-avatar">
            <Asset name={g.profile?.avatar ?? course.mascot} size={36} />
            <span className="lv-badge">{lv.level}</span>
          </span>
          <span className="me-name">
            <b>{g.profile?.name}</b>
            <small className="me-title">{lv.title}</small>
            <span className="lv-bar"><Bar value={lv.into / lv.span} height={5} color="var(--cyan)" /></span>
          </span>
        </button>
        <button className="brand" onClick={onHome} title="All chapters">{course.title}</button>
      </div>
      <div className="stats">
        <button className="icon-btn term-btn" onClick={() => { sfx.tap(); openPanel('terminal'); }} aria-label="psql terminal" title="psql terminal">
          <SquareTerminal size={20} />
        </button>
        <span className="stat" title={`${s.streak}-day streak`}>
          <Asset name="fire_3d.png" size={30} />
          <b>{s.streak}</b>
        </span>
        <span className="stat" title="Coins (spend on hints)">
          <Asset name="coin_3d.png" size={30} />
          <b>{s.gems}</b>
        </span>
        {course.calculator && (
          <button className="icon-btn" onClick={() => openPanel('calc')} aria-label="Calculator" title="Calculator">
            <Calculator size={20} />
          </button>
        )}
        <button className="icon-btn theme-btn" onClick={() => { sfx.tap(); theme.setMode(dark ? 'light' : 'dark'); }} aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'} title={dark ? 'Light mode' : 'Dark mode'}>
          {dark ? <Sun size={20} /> : <Moon size={20} />}
        </button>
        <button className="icon-btn" onClick={() => openPanel('settings')} aria-label="Settings" title="Settings">
          <Settings size={20} />
        </button>
      </div>
    </header>
  );
}

export const chapterProgress = (g: Game, ch: Chapter) => progressFrom(g.state.lessons, ch);

function ChapterCard({ ch, i, g, onOpen }: { ch: Chapter; i: number; g: Game; onOpen: () => void }) {
  const course = useCourse();
  const p = chapterProgress(g, ch);
  const missed = ch.questionKeys.filter((k) => g.state.missed.includes(k)).length;
  const learn = learnLessons(ch.id).length;
  const lab = labProgress(g.state.lessons, ch);
  return (
    <m.button
      className="ch-card"
      style={{ ['--c' as string]: ch.color }}
      onClick={() => { sfx.tap(); onOpen(); }}
      initial={{ opacity: 0, y: 40, rotate: -3 }}
      animate={{ opacity: 1, y: 0, rotate: 0 }}
      transition={{ type: 'spring', stiffness: 300, damping: 18, delay: i * 0.06 }}
      whileHover={{ scale: 1.02 }}
      whileTap={{ filter: 'brightness(0.92)' }}
    >
      <span className="ch-num">{ch.number ?? i + 1}</span>
      <Asset name={ch.icon} size={72} className="ch-icon" />
      <span className="ch-body">
        <small>{ch.number !== null ? `Chapter ${ch.number}` : 'Chapter'}</small>
        <b>{ch.title}</b>
        {ch.tagline && <em>{ch.tagline}</em>}
      </span>
      <span className="ch-foot">
        <span className="ch-meta">
          {learn > 0 && <span className="ch-learn">{learn} lessons</span>}
          {lab.total > 0 && <span className="ch-lab">{lab.solved}/{lab.total} SQL labs</span>}
          {course.parts.length > 1
            ? course.parts.map((pt) => {
                const n = ch.questionKeys.filter((k) => course.questions[k].part === pt.id).length;
                return n ? <span key={pt.id}>{n} {pt.label.toLowerCase()}</span> : null;
              })
            : <span>{ch.questionKeys.length} questions</span>}
          <span className="ch-stars"><Star size={14} fill="#c9962f" stroke="none" /> {p.stars}/{p.maxStars}</span>
          {missed > 0 && <span className="ch-missed">{missed} to review</span>}
        </span>
        <Bar value={p.total ? p.done / p.total : 0} height={5} color="var(--c)" />
      </span>
    </m.button>
  );
}

export default function Home({ g, onOpen, openPanel, onFinal }: { g: Game; onOpen: (chapterId: string) => void; openPanel: (p: PanelId) => void; onFinal?: () => void }) {
  const course = useCourse();
  const s = g.state;
  const totalDone = course.allLessons.filter((l) => s.lessons[l.id]?.done).length;
  return (
    <main className="home">
      <div className="col-main">
        <div className="home-head">
          <h1 className="sc"><span className="prompt-mark">university=#</span> SELECT * FROM chapters;</h1>
          <p>{course.subtitle || course.tagline}</p>
        </div>
        {course.finalExam && onFinal && (
          <section className="exam-card final-card">
            <Asset name="graduation_cap_3d.png" size={54} />
            <div className="exam-card-text">
              <h2>{course.finalExam.title}</h2>
              <p>{course.finalExam.blurb}</p>
              {course.finalExam.when && <small><CalendarDays size={13} style={{ verticalAlign: -2 }} /> {course.finalExam.when}</small>}
            </div>
            <div className="exam-card-actions">
              <Btn variant="primary" onClick={() => { sfx.tap(); onFinal(); }}><GraduationCap size={18} /> Start final exam</Btn>
            </div>
          </section>
        )}
        <div className="ch-grid">
          {course.chapters.map((ch, i) => <ChapterCard key={ch.id} ch={ch} i={i} g={g} onOpen={() => onOpen(ch.id)} />)}
        </div>
        {course.chapters.length === 0 && <p className="lb-empty">No chapters yet. Add JSON files to content/chapters/.</p>}
      </div>
      <aside className="side">
        <button className="card term-card" onClick={() => { sfx.tap(); openPanel('terminal'); }}>
          <span className="term-card-screen" aria-hidden>
            <span>university=# \dt</span>
            <span>university=# SELECT count(*) FROM enroll;</span>
            <span className="cursor">university=# </span>
          </span>
          <b>Open the psql terminal</b>
          <small>Real PostgreSQL in your browser, loaded with the class university database. No autocomplete.</small>
        </button>
        <div className="card">
          <h3>SQL Lab</h3>
          {(() => {
            const all = course.chapters.flatMap((c) => c.labs.map((l) => ({ l, done: !!s.lessons[`lab:${c.id}/${l.id}`]?.done })));
            return (
              <>
                <p className="muted">{all.filter((x) => x.done).length} of {all.length} exercises solved</p>
                <div className="lab-diffs">
                  {Object.keys(course.difficulties).map((d) => {
                    const of = all.filter((x) => x.l.difficulty === d);
                    if (!of.length) return null;
                    const dd = course.diff(d);
                    return (
                      <div key={d} className="lab-diff-row">
                        <span style={{ color: dd.color }}>{dd.label}</span>
                        <Bar value={of.filter((x) => x.done).length / of.length} height={6} color={dd.color} />
                        <small>{of.filter((x) => x.done).length}/{of.length}</small>
                      </div>
                    );
                  })}
                </div>
              </>
            );
          })()}
        </div>
        <div className="card">
          <div className="card-row">
            <Asset name="hundred_points_3d.png" size={44} />
            <div style={{ flex: 1 }}>
              <h3>Daily target</h3>
              <p className="muted">{Math.min(s.todayXp, s.dailyGoal)} / {s.dailyGoal} XP today</p>
            </div>
          </div>
          <Bar value={s.todayXp / s.dailyGoal} height={8} color="var(--yellow)" />
          <div className="card-row" style={{ marginTop: 4 }}>
            <Asset name="trophy_3d.png" size={44} />
            <div style={{ flex: 1 }}>
              <h3>Course progress</h3>
              <p className="muted">{totalDone} of {course.allLessons.length} quiz sets · {s.achievements.length} badges</p>
            </div>
          </div>
          <Bar value={course.allLessons.length ? totalDone / course.allLessons.length : 0} height={8} color="var(--green)" />
        </div>
      </aside>
    </main>
  );
}
