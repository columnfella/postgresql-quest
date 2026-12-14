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
import Home, { TopBar } from './Home';
import Lesson, { type LessonResult } from './Lesson';
import Match from './Match';
import Onboarding from './Onboarding';
import Results from './Results';
import CalcDock from './Calc';
import { BadgeToast, ProfilePanel, RenamePanel, SettingsPanel } from './Panels';
import { Asset } from './ui';
import { ActivityBar, StatusBar, TerminalDock, type ActivityId } from './Ide';

// the SQL screens load PostgreSQL (WebAssembly) only when opened, keeping the home page light
const LabScreen = dynamic(() => import('./sql/LabScreen'), { ssr: false, loading: () => <div className="onboard"><span className="spinner" aria-label="Loading exercise" /></div> });
const DbReferencePage = dynamic(() => import('./sql/DbReference'), { ssr: false, loading: () => <div className="onboard"><span className="spinner" aria-label="Loading reference" /></div> });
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
  | { v: 'lab'; chapterId: string; lab: LabMeta }
  | { v: 'terminal'; from: Screen }
  | { v: 'reference'; from: Screen };

export type PanelId = 'profile' | 'settings' | 'calc' | 'rename' | 'terminal';

export default function Game({ course: raw }: { course: Course }) {
  const course = useCourseIndex(raw);
  const g = useGame(course);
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
  const openPanel = (p: PanelId) => (p === 'terminal' ? go({ v: 'terminal', from: screen.v === 'terminal' ? { v: 'home' } : screen }) : setPanel(p));
  const fromOf = (s: Screen): Screen => (s.v === 'terminal' || s.v === 'reference' ? s.from : s);
  const pick = (id: ActivityId) => {
    if (id === 'home') go({ v: 'home' });
    else if (id === 'reference') go({ v: 'reference', from: fromOf(screen) });
    else if (id === 'terminal') go({ v: 'terminal', from: fromOf(screen) });
    else if (id === 'dock') setDock((d) => !d);
    else setPanel(id);
  };
  const activity: ActivityId | null = screen.v === 'home' || screen.v === 'chapter' ? 'home' : screen.v === 'reference' ? 'reference' : screen.v === 'terminal' ? 'terminal' : null;
  const where = screen.v === 'home' ? 'chapters' : screen.v === 'reference' ? 'database reference' : screen.v === 'terminal' ? 'psql' : 'chapterId' in screen ? `${course.chapterMap[screen.chapterId]?.title ?? ''}${screen.v === 'lab' ? ` › ${screen.lab.title}` : ''}` : screen.v === 'chapter' ? course.chapterMap[screen.id]?.title ?? '' : screen.v === 'learn' ? screen.lesson.title : screen.v === 'play' || screen.v === 'results' ? screen.lesson.title : '';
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
          <div className={`app ide ${dock ? 'has-dock' : ''}`}>
            <ActivityBar active={activity} dock={dock} onPick={pick} />
            {(screen.v === 'home' || screen.v === 'chapter') && (
              <div className="top-stack">
                <TopBar g={g} openPanel={openPanel} onHome={() => go({ v: 'home' })} />
              </div>
            )}
            <AnimatePresence mode="wait">
              {screen.v === 'home' && (
                <m.div key="home" initial={{ opacity: 0, x: -30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }} transition={{ duration: 0.18 }}>
                  <Home g={g} onOpen={(id) => go({ v: 'chapter', id })} openPanel={openPanel} onFinal={() => go({ v: 'final' })} />
                </m.div>
              )}
              {screen.v === 'chapter' && (
                <m.div key={'c' + screen.id} initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 40 }} transition={{ duration: 0.18 }}>
                  <ChapterView g={g} chapter={course.chapterMap[screen.id]} onBack={() => go({ v: 'home' })} onPlay={play} onQuick={(m, part) => quick(screen.id, m, part)} onLearn={(lesson) => go({ v: 'learn', lesson })} onExam={() => go({ v: 'exam', chapterId: screen.id })} onEvaluate={() => go({ v: 'evaluate', chapterId: screen.id })} onLab={(lab) => go({ v: 'lab', chapterId: screen.id, lab })} />
                </m.div>
              )}
              {screen.v === 'lab' && course.chapterMap[screen.chapterId] && (
                <m.div key={'lab' + screen.lab.key} initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
                  <LabScreen g={g} chapter={course.chapterMap[screen.chapterId]} meta={screen.lab} onExit={() => go({ v: 'chapter', id: screen.chapterId })} onOpen={(lab) => go({ v: 'lab', chapterId: screen.chapterId, lab })} />
                </m.div>
              )}
              {screen.v === 'reference' && (
                <m.div key="reference" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
                  <DbReferencePage onBack={() => go(screen.from)} />
                </m.div>
              )}
              {screen.v === 'terminal' && (
                <m.div key="terminal" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
                  <Terminal user={g.profile.name} onBack={() => go(screen.from)} />
                </m.div>
              )}
              {screen.v === 'evaluate' && course.chapterMap[screen.chapterId] && (
                <m.div key={'v' + screen.chapterId} initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 24 }}>
                  <EvaluateLoader g={g} chapter={course.chapterMap[screen.chapterId]} onExit={() => go({ v: 'chapter', id: screen.chapterId })} openCalc={toggleCalc} />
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

            {dock && <TerminalDock user={g.profile.name} onClose={() => setDock(false)} />}
            <StatusBar g={g} where={where} onDock={() => setDock((d) => !d)} />
            <ProfilePanel open={panel === 'profile'} onClose={() => setPanel(null)} g={g} onRename={() => setPanel('rename')} />
            <RenamePanel open={panel === 'rename'} onClose={() => setPanel(null)} g={g} />
            <SettingsPanel open={panel === 'settings'} onClose={() => setPanel(null)} g={g} />
            {course.calculator && <CalcDock open={panel === 'calc'} onClose={closeCalc} />}
            <BadgeToast badge={g.newBadges[0] ?? null} onDone={g.dismissBadge} />
          </div>
        )}
      </MotionConfig>
      </LazyMotion>
    </CourseProvider>
  );
}
