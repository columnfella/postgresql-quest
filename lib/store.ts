'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CourseIndex } from './course';
import { labKey } from './course';
import { dayKey, hydrate, initialState, type GameState } from './state';

export const HINT_COST = 5;

export type { GameState, LessonProgress, Settings } from './state';
export { dayKey, initialState } from './state';

function rollDay(s: GameState): GameState {
  const t = dayKey();
  return s.today === t ? s : { ...s, today: t, todayXp: 0 };
}

export function completeDay(s: GameState): GameState {
  const t = dayKey();
  if (s.lastDay === t) return s;
  const y = new Date();
  y.setDate(y.getDate() - 1);
  return { ...s, streak: s.lastDay === dayKey(y) ? s.streak + 1 : 1, lastDay: t };
}

// ---------- levels ----------
export function levelInfo(xp: number) {
  // level n starts at 50·n·(n−1) XP: 0, 100, 300, 600, 1000…
  let n = 1;
  while (50 * (n + 1) * n <= xp) n++;
  const start = 50 * n * (n - 1);
  const next = 50 * (n + 1) * n;
  return { level: n, into: xp - start, span: next - start, title: jobTitle(n) };
}

/** The DBA career ladder: every level is a promotion. */
const TITLES = ['SQL Newbie', 'Query Writer', 'Joiner', 'Subquery Smith', 'Aggregator', 'Function Author', 'Trigger Tamer', 'Normalizer', 'Schema Architect', 'Query Optimizer', 'Senior DBA', 'Principal DBA', 'Postgres Wizard'];
export const jobTitle = (level: number) => (level <= TITLES.length ? TITLES[level - 1] : 'Elephant Whisperer');

// ---------- achievements (generic + one per chapter, generated from the course) ----------
export type Achievement = { id: string; name: string; desc: string; icon: string; test: (s: GameState) => boolean };

const labsSolved = (s: GameState) => Object.entries(s.lessons).filter(([k, l]) => k.startsWith('lab:') && l.done).length;

export function buildAchievements(course: CourseIndex): Achievement[] {
  const done = (s: GameState, ids: string[]) => ids.length > 0 && ids.every((id) => s.lessons[id]?.done);
  return [
    { id: 'first', name: 'First Clear', desc: 'Finish your first lesson', icon: 'coin_3d.png', test: (s) => Object.values(s.lessons).some((l) => l.done) },
    { id: 'combo5', name: 'On Fire', desc: 'Hit a 5-answer combo', icon: 'fire_3d.png', test: (s) => s.stats.bestCombo >= 5 },
    { id: 'combo10', name: 'Unstoppable', desc: 'Hit a 10-answer combo', icon: 'high_voltage_3d.png', test: (s) => s.stats.bestCombo >= 10 },
    { id: 'perfect', name: 'Flawless', desc: 'Finish a lesson with no mistakes', icon: 'hundred_points_3d.png', test: (s) => s.stats.perfect >= 1 },
    { id: 'speed', name: 'Speed Demon', desc: 'Clear a match game in under 30 s', icon: 'rocket_3d.png', test: (s) => s.stats.matchBest !== null && s.stats.matchBest < 30 },
    { id: 'century', name: 'Century', desc: 'Answer 100 questions correctly', icon: 'sports_medal_3d.png', test: (s) => s.stats.correct >= 100 },
    { id: 'xp1000', name: 'Four Figures', desc: 'Earn 1,000 XP', icon: 'money_bag_3d.png', test: (s) => s.xp >= 1000 },
    { id: 'streak3', name: 'Habit Forming', desc: 'Keep a 3-day streak', icon: 'glowing_star_3d.png', test: (s) => s.streak >= 3 },
    { id: 'lab1', name: 'Hello, Postgres', desc: 'Solve your first SQL Lab exercise', icon: 'db_terminal.svg', test: (s) => labsSolved(s) >= 1 },
    { id: 'lab10', name: 'Query Machine', desc: 'Solve 10 SQL Lab exercises', icon: 'db_cylinder.svg', test: (s) => labsSolved(s) >= 10 },
    { id: 'lab25', name: 'Result Set Pro', desc: 'Solve 25 SQL Lab exercises', icon: 'trophy_3d.png', test: (s) => labsSolved(s) >= 25 },
    { id: 'clean', name: 'Clean Run', desc: 'Solve a Lab exercise on the first try, no hints', icon: 'hundred_points_3d.png', test: (s) => Object.entries(s.lessons).some(([k, l]) => k.startsWith('lab:') && l.stars === 3) },
    ...course.chapters.map((c) => ({
      id: `ch:${c.id}`,
      name: c.number !== null ? `Chapter ${c.number} Cleared` : `${c.title} Cleared`,
      desc: `Finish every lesson and lab in ${c.title}`,
      icon: c.icon,
      test: (s: GameState) => done(s, [...c.sections.flatMap((x) => x.lessons.map((l) => l.id)), ...c.labs.map((l) => labKey(c.id, l.id))]),
    })),
    { id: 'all', name: 'Grand Master', desc: 'Finish every lesson and lab in the course', icon: 'crown_3d.png', test: (s) => done(s, [...course.allLessons.map((l) => l.id), ...course.chapters.flatMap((c) => c.labs.map((l) => labKey(c.id, l.id)))]) },
  ];
}

// ---------- profile: just a username, kept in this browser ----------
// No accounts, passwords or server. Each username has its own saved progress in localStorage, so several people
// can share a browser and switching back to a name restores its progress.
export type Profile = { name: string; avatar: string };

const norm = (name: string) => name.trim().toLowerCase();

export function useGame(course: CourseIndex) {
  const PKEY = `quest-${course.id}-profile`;
  const skey = useCallback((name: string) => `quest-${course.id}-state-${norm(name)}`, [course.id]);
  const achievements = useMemo(() => buildAchievements(course), [course]);

  const [state, setState] = useState<GameState>(initialState);
  const [ready, setReady] = useState(false);
  const [newBadges, setNewBadges] = useState<Achievement[]>([]);
  const [profile, setProfileState] = useState<Profile | null>(null);
  const profileRef = useRef<Profile | null>(null);
  profileRef.current = profile;

  const read = <T,>(key: string): T | null => { try { return JSON.parse(localStorage.getItem(key) || 'null') as T | null; } catch { return null; } };
  const write = (key: string, v: unknown) => { try { if (v === null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(v)); } catch { /* storage full or blocked */ } };

  useEffect(() => {
    const p = read<Profile>(PKEY);
    if (p && typeof p.name === 'string') {
      setProfileState(p);
      setState(rollDay(hydrate(read(skey(p.name)))));
    }
    setReady(true);
  }, [PKEY, skey]); // eslint-disable-line react-hooks/exhaustive-deps

  // roll the daily counter over at midnight while the tab is open
  useEffect(() => {
    const id = setInterval(() => setState((s) => rollDay(s)), 30_000);
    return () => clearInterval(id);
  }, []);

  // every change is saved at once, under the current username
  useEffect(() => {
    if (ready && profile) write(skey(profile.name), state);
  }, [state, ready, profile, skey]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Names saved in this browser (to offer "continue as …"). */
  const savedNames = useCallback((): string[] => {
    const prefix = `quest-${course.id}-state-`;
    const out: string[] = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k?.startsWith(prefix)) out.push(k.slice(prefix.length));
      }
    } catch { /* noop */ }
    return out.sort();
  }, [course.id]);

  /** Signs in as `name`: picks up that name's saved progress in this browser, or starts fresh. */
  const register = useCallback(async (name: string, avatar: string): Promise<string | null> => {
    const p: Profile = { name: name.trim(), avatar };
    write(PKEY, p);
    setState(rollDay(hydrate(read(skey(p.name)))));
    setProfileState(p);
    return null;
  }, [PKEY, skey]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Back to the start screen; the progress stays saved under the name. */
  const signOut = useCallback(() => {
    write(PKEY, null);
    setProfileState(null);
    setState(initialState());
  }, [PKEY]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Renames: the progress moves to the new name. */
  const rename = useCallback(async (newName: string): Promise<string | null> => {
    const p = profileRef.current;
    if (!p) return 'Not signed in';
    if (norm(newName) !== norm(p.name) && read(skey(newName))) return 'That name already has saved progress in this browser';
    const np: Profile = { ...p, name: newName.trim() };
    write(skey(p.name), null);
    write(PKEY, np);
    setProfileState(np);
    return null;
  }, [PKEY, skey]); // eslint-disable-line react-hooks/exhaustive-deps

  const setAvatar = useCallback((avatar: string) => {
    setProfileState((p) => {
      if (!p) return p;
      const np = { ...p, avatar };
      write(PKEY, np);
      return np;
    });
  }, [PKEY]); // eslint-disable-line react-hooks/exhaustive-deps

  const update = useCallback((fn: (s: GameState) => GameState) => {
    setState((prev) => {
      const next = fn(prev);
      const got = achievements.filter((a) => !next.achievements.includes(a.id) && a.test(next));
      if (!got.length) return next;
      setTimeout(() => setNewBadges((b) => [...b, ...got]), 0);
      return { ...next, achievements: [...next.achievements, ...got.map((a) => a.id)] };
    });
  }, [achievements]);

  const dismissBadge = useCallback(() => setNewBadges((b) => b.slice(1)), []);
  const reset = useCallback(() => setState((s) => ({ ...initialState(), settings: s.settings })), []);

  return { state, ready, update, newBadges, dismissBadge, reset, profile, register, signOut, rename, setAvatar, savedNames, achievements };
}

export type Game = ReturnType<typeof useGame>;
