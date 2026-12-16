'use client';
import { AnimatePresence, LazyMotion, MotionConfig, domAnimation, m } from 'framer-motion';
import dynamic from 'next/dynamic';
import { useCallback, useEffect, useState } from 'react';
import { learnLessons } from '@/lessons';
import type { LearnLesson } from '@/lib/learn';
import { CourseProvider, shuffle, useChapterQuestions, useCourseIndex, type Course, type LabMeta, type Lesson as L } from '@/lib/course';
import { useGame } from '@/lib/store';
import ChapterView from './Chapter';
import EvaluateLoader from './Evaluate';
import ExamLoader from './Exam';
import FinalExamLoader from './FinalExam';
import LabEval, { loadEval, recordEval } from './LabEval';
import StudyPlan from './StudyPlan';
import FocusMode from './FocusMode';
import FinalsPlan from './FinalsPlan';
import Home, { TopBar } from './Home';
import Lesson, { type LessonResult } from './Lesson';
import Match from './Match';
import Onboarding from './Onboarding';
import Results from './Results';
import { BadgeToast, ProfilePanel, RenamePanel, SettingsPanel } from './Panels';
import { Asset } from './ui';
import { ActivityBar, StatusBar, TerminalDock, type ActivityId } from './Ide';

// the SQL screens load PostgreSQL (WebAssembly) only when opened, keeping the home page light
const NormLab = dynamic(() => import('./sql/NormLab'), { ssr: false, loading: () => <div className="onboard"><span className="spinner" aria-label="Loading exercise" /></div> });
const LabScreen = dynamic(() => import('./sql/LabScreen'), { ssr: false, loading: () => <div className="onboard"><span className="spinner" aria-label="Loading exercise" /></div> });
const DbReference = dynamic(() => import('./sql/DbReference').then((x) => x.DbReference), { ssr: false, loading: () => <p className="out-empty"><span className="spinner small" /> Loading the reference…</p> });
const Terminal = dynamic(() => import('./sql/Terminal'), { ssr: false, loading: () => <div className="onboard"><span className="spinner" aria-label="Loading terminal" /></div> });

// interactive lessons (template + visuals) load only when one is opened, keeping the home page light
const LearnScreen = dynamic(() => import('./learn/LessonShell'), {
  ssr: false,
  loading: () => <div className="onboard"><span className="spinner" aria-label="Loading lesson" /></div>,
});

/** Loads the chapter's full questions (usually already prefetched by the chapter screen), then shows the lesson. */
function LessonLoader(props: Omit<React.ComponentProps<typeof Lesson>, 'questions'>) {
  const { questions, error, retry } = useChapterQuestions(props.lesson.chapterId);
  if (questions) return <Lesson {...props} questions={questions} />;
  return (
    <div className="onboard">
      <div className="center-col">
        {error ? (
          <>
            <p className="loading-text">Couldn&apos;t load the questions. Check your connection.</p>
            <button className="btn3d btn-gold" onClick={retry}>Try again</button>
            <button className="link-btn" onClick={props.onExit}>Back</button>
          </>
        ) : (
          <span className="spinner" aria-label="Loading questions" />
        )}
      </div>
    </div>
  );
}

type Screen =
  | { v: 'home' }
  | { v: 'chapter'; id: string }
  | { v: 'play'; lesson: L }
  | { v: 'learn'; lesson: LearnLesson }
  | { v: 'exam'; chapterId: string }
  | { v: 'final' }
  | { v: 'evaluate'; chapterId: string }
  | { v: 'results'; lesson: L; r: LessonResult }
  | { v: 'lab'; chapterId: string; lab: LabMeta; seq?: LabMeta[] }
  | { v: 'labeval' }
  | { v: 'plan' }
  | { v: 'finals' };

export type PanelId = 'profile' | 'settings' | 'calc' | 'rename' | 'terminal';

export default function Game({ course: raw }: { course: Course }) {
  const course = useCourseIndex(raw);
  const g = useGame(course);
  // Absolute focus mode: survives navigation and reloads until quit with the typed sentence
  const [focusOn, setFocusOn] = useState(false);
  useEffect(() => {
    try { if (localStorage.getItem('pgq-focus-on') === '1') setFocusOn(true); } catch { /* noop */ }
    const on = () => { setFocusOn(true); try { localStorage.setItem('pgq-focus-on', '1'); } catch { /* noop */ } };
    window.addEventListener('pgq-focus', on);
    return () => window.removeEventListener('pgq-focus', on);
  }, []);
  const [screen, setScreen] = useState<Screen>({ v: 'home' });
  const [panel, setPanel] = useState<null | PanelId>(null);
  const toggleCalc = useCallback(() => setPanel((p) => (p === 'calc' ? null : 'calc')), []);
  const closeCalc = useCallback(() => setPanel((p) => (p === 'calc' ? null : p)), []);

  useEffect(() => { if (!g.profile) setScreen({ v: 'home' }); }, [g.profile]);
  // VS Code's Ctrl+` toggles the terminal panel
  const [dock, setDock] = useState(false);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.ctrlKey && (e.key === '`' || e.code === 'Backquote')) { e.preventDefault(); setDock((d) => !d); } };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);

  // the calculator belongs to the screen it was opened on: leaving that screen (quitting or finishing a
  // lesson, going home…) closes it. Its numbers are kept for next time.
  useEffect(() => { closeCalc(); }, [screen, closeCalc]);
  const go = (s: Screen) => { setScreen(s); window.scrollTo({ top: 0 }); };
  // The database reference (side panel) and the full-screen terminal (overlay) open ON TOP of the current screen,
  // which stays mounted: a lesson, quiz or exercise keeps its progress while you look something up.
  const [side, setSide] = useState(false);
  const [full, setFull] = useState(false);
  // Alt+S peeks at the schema from anywhere, Esc closes it. Once opened the panel stays mounted (just hidden),
  // and its code is preloaded, so toggling is instant instead of rebuilding the ER diagram every time.
  const [sideMounted, setSideMounted] = useState(false);
  useEffect(() => { if (side) setSideMounted(true); }, [side]);
  useEffect(() => {
    const t = setTimeout(() => { void import('./sql/DbReference'); }, 1500);
    const k = (e: KeyboardEvent) => {
      if (e.altKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyS') { e.preventDefault(); setSide((x) => !x); }
      else if (e.key === 'Escape') setSide((x) => (x ? false : x));
    };
    window.addEventListener('keydown', k);
    return () => { clearTimeout(t); window.removeEventListener('keydown', k); };
  }, []);
  const openPanel = (p: PanelId) => (p === 'terminal' ? setFull(true) : setPanel(p));
  const pick = (id: ActivityId) => {
    if (id === 'home') { setFull(false); go({ v: 'home' }); }
    else if (id === 'reference') setSide((x) => !x);
    else if (id === 'terminal') setFull((x) => !x);
    else if (id === 'dock') setDock((d) => !d);
    else setPanel(id);
  };
  const activity: ActivityId | null = full ? 'terminal' : screen.v === 'home' || screen.v === 'chapter' ? 'home' : null;
  const where = full ? 'psql' : screen.v === 'home' ? 'chapters' : 'chapterId' in screen ? `${course.chapterMap[screen.chapterId]?.title ?? ''}${screen.v === 'lab' ? ` › ${screen.lab.title}` : ''}` : screen.v === 'chapter' ? course.chapterMap[screen.id]?.title ?? '' : screen.v === 'labeval' ? 'final evaluation (labs)' : screen.v === 'plan' ? 'tonight’s plan' : screen.v === 'finals' ? 'finals week' : screen.v === 'learn' ? screen.lesson.title : screen.v === 'play' || screen.v === 'results' ? screen.lesson.title : '';
  const play = (lesson: L) => go({ v: 'play', lesson });
  const back = (lesson: L) => go({ v: 'chapter', id: lesson.chapterId });

  /** Ad-hoc lessons built from one part of a chapter: random mix or "review mistakes". */
  const quick = (chapterId: string, mode: 'mix' | 'review', part: string) => {
    const ch = course.chapterMap[chapterId];
    const inPart = ch.questionKeys.filter((k) => !part || course.questions[k].part === part);
    const pool = mode === 'review' ? inPart.filter((k) => g.state.missed.includes(k)) : inPart;
    const keys = shuffle(pool).slice(0, course.quickPracticeSize);
    if (!keys.length) return;
    const label = course.parts.length > 1 ? course.parts.find((p) => p.id === part)?.label : '';
    play({
      id: `${mode}:${chapterId}:${part}:${Date.now()}`,
      chapterId,
      title: `${mode === 'review' ? 'Review mistakes' : 'Quick practice'}${label ? ` · ${label} questions` : ''}`,
      kind: 'quiz',
      questionKeys: keys,
      difficulty: Object.keys(course.difficulties)[1] ?? Object.keys(course.difficulties)[0],
    });
  };

  if (!g.ready) {
    return (
      <div className="onboard">
        <div className="loop-wiggle">
          <Asset name={course.mascot} size={96} alt="Loading" eager />
        </div>
      </div>
    );
  }

  return (
    <CourseProvider value={course}>
      <LazyMotion features={domAnimation} strict>
      <MotionConfig reducedMotion="always">
        {!g.profile ? (
          <Onboarding register={g.register} savedNames={g.savedNames} />
        ) : (
          <div className={`app ide ${dock ? 'has-dock' : ''} ${side ? 'has-side' : ''}`}>
            <ActivityBar active={activity} side={side} dock={dock} onPick={pick} />
            {sideMounted && (
              <aside className={`side-panel ${side ? '' : 'side-hidden'}`} aria-label="Database reference" aria-hidden={!side}>
                <div className="side-head"><span>DATABASE REFERENCE</span><span className="muted small">university · Alt+S</span><span className="sb-spacer" /><button className="icon-btn" onClick={() => setSide(false)} aria-label="Close the database reference" title="Close">✕</button></div>
                <div className="side-body"><DbReference compact /></div>
              </aside>
            )}
            {full && (
              <div className="term-overlay">
                <Terminal user={g.profile.name} onBack={() => setFull(false)} />
              </div>
            )}
            {(screen.v === 'home' || screen.v === 'chapter') && (
              <div className="top-stack">
                <TopBar g={g} openPanel={openPanel} onHome={() => go({ v: 'home' })} />
              </div>
            )}
            <AnimatePresence mode="wait">
              {screen.v === 'home' && (
                <m.div key="home" initial={{ opacity: 0, x: -30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }} transition={{ duration: 0.18 }}>
                  <Home g={g} onOpen={(id) => go({ v: 'chapter', id })} openPanel={openPanel} onFinal={() => go({ v: 'final' })} onLabEval={() => go({ v: 'labeval' })} onPlan={() => go({ v: 'plan' })} onFinals={() => go({ v: 'finals' })} />
                </m.div>
              )}
              {screen.v === 'chapter' && (
                <m.div key={'c' + screen.id} initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 40 }} transition={{ duration: 0.18 }}>
                  <ChapterView g={g} chapter={course.chapterMap[screen.id]} onBack={() => go({ v: 'home' })} onPlay={play} onQuick={(m, part) => quick(screen.id, m, part)} onLearn={(lesson) => go({ v: 'learn', lesson })} onExam={() => go({ v: 'exam', chapterId: screen.id })} onEvaluate={() => go({ v: 'evaluate', chapterId: screen.id })} onLab={(lab) => go({ v: 'lab', chapterId: screen.id, lab })} />
                </m.div>
              )}
              {screen.v === 'lab' && course.chapterMap[screen.chapterId] && (
                <m.div key={'lab' + screen.lab.key} initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
                  {(() => {
                    const seq = screen.seq;
                    const user = g.profile?.name.toLowerCase() ?? 'anon';
                    const mode = seq ? { sequence: seq, label: 'Final evaluation', draftTag: String(loadEval(user)?.started ?? 0), onResult: (ok: boolean) => recordEval(user, screen.lab.key, ok) } : undefined;
                    const props = {
                      g, chapter: course.chapterMap[screen.chapterId], meta: screen.lab, mode,
                      onExit: () => go(seq ? { v: 'labeval' } : { v: 'chapter', id: screen.chapterId }),
                      onOpen: (lab: LabMeta) => go({ v: 'lab', chapterId: lab.chapterId, lab, seq }),
                    };
                    return screen.lab.kind === 'norm' ? <NormLab {...props} /> : <LabScreen {...props} />;
                  })()}
                </m.div>
              )}
              {screen.v === 'evaluate' && course.chapterMap[screen.chapterId] && (
                <m.div key={'v' + screen.chapterId} initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 24 }}>
                  <EvaluateLoader g={g} chapter={course.chapterMap[screen.chapterId]} onExit={() => go({ v: 'chapter', id: screen.chapterId })} openCalc={toggleCalc} />
                </m.div>
              )}
              {screen.v === 'finals' && (
                <m.div key="finals" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
                  <FinalsPlan g={g} onExit={() => go({ v: 'home' })} onApp={(s) => go({ v: s })} />
                </m.div>
              )}
              {screen.v === 'plan' && (
                <m.div key="plan" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
                  <StudyPlan g={g} onExit={() => go({ v: 'home' })} onOpen={(lab) => go({ v: 'lab', chapterId: lab.chapterId, lab })} />
                </m.div>
              )}
              {screen.v === 'labeval' && (
                <m.div key="labeval" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
                  <LabEval g={g} onExit={() => go({ v: 'home' })} onOpen={(lab, seq) => go({ v: 'lab', chapterId: lab.chapterId, lab, seq })} />
                </m.div>
              )}
              {screen.v === 'final' && course.finalExam && (
                <m.div key="final" initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 24 }}>
                  <FinalExamLoader g={g} onExit={() => go({ v: 'home' })} />
                </m.div>
              )}
              {screen.v === 'exam' && course.chapterMap[screen.chapterId]?.exam && (
                <m.div key={'e' + screen.chapterId} initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 24 }}>
                  <ExamLoader g={g} chapter={course.chapterMap[screen.chapterId]} onExit={() => go({ v: 'chapter', id: screen.chapterId })} openCalc={toggleCalc} />
                </m.div>
              )}
              {screen.v === 'play' && (
                <m.div key={'p' + screen.lesson.id} initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 24 }}>
                  {screen.lesson.kind === 'match' ? (
                    <Match g={g} lesson={screen.lesson} onExit={() => back(screen.lesson)} onFinish={(r) => go({ v: 'results', lesson: screen.lesson, r })} />
                  ) : (
                    <LessonLoader g={g} lesson={screen.lesson} onExit={() => back(screen.lesson)} onFinish={(r) => go({ v: 'results', lesson: screen.lesson, r })} openCalc={toggleCalc} />
                  )}
                </m.div>
              )}
              {screen.v === 'learn' && course.chapterMap[screen.lesson.chapterId] && (
                <m.div key={'l' + screen.lesson.id} initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 24 }}>
                  <LearnScreen
                    g={g}
                    chapter={course.chapterMap[screen.lesson.chapterId]}
                    lesson={screen.lesson}
                    lessons={learnLessons(screen.lesson.chapterId)}
                    onExit={() => go({ v: 'chapter', id: screen.lesson.chapterId })}
                    onOpen={(lesson) => go({ v: 'learn', lesson })}
                    openCalc={course.calculator ? toggleCalc : undefined}
                  />
                </m.div>
              )}
              {screen.v === 'results' && (
                <m.div key="res" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                  <Results
                    g={g}
                    lesson={screen.lesson}
                    r={screen.r}
                    nextId={course.nextLessonId(screen.lesson.id)}
                    onBack={() => back(screen.lesson)}
                    onRetry={() => (course.lessonMap[screen.lesson.id] ? play(screen.lesson) : quick(screen.lesson.chapterId, screen.lesson.id.startsWith('review') ? 'review' : 'mix', screen.lesson.id.split(':')[2] ?? ''))}
                    onNext={(id) => play(course.lessonMap[id])}
                  />
                </m.div>
              )}
            </AnimatePresence>
            {focusOn && <FocusMode onClose={() => { setFocusOn(false); try { localStorage.removeItem('pgq-focus-on'); } catch { /* noop */ } }} />}

            {dock && <TerminalDock user={g.profile.name} onClose={() => setDock(false)} />}
            <StatusBar g={g} where={where} onDock={() => setDock((d) => !d)} />
            <ProfilePanel open={panel === 'profile'} onClose={() => setPanel(null)} g={g} onRename={() => setPanel('rename')} />
            <RenamePanel open={panel === 'rename'} onClose={() => setPanel(null)} g={g} />
            <SettingsPanel open={panel === 'settings'} onClose={() => setPanel(null)} g={g} />
            <BadgeToast badge={g.newBadges[0] ?? null} onDone={g.dismissBadge} />
          </div>
        )}
      </MotionConfig>
      </LazyMotion>
    </CourseProvider>
  );
}
