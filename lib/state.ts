// The player's game state: its shape and `hydrate`, which turns anything read from localStorage into a valid state.
// Pure (no React or Node imports): shared by the browser (lib/store.ts) and the tests.
// Progress lives only in this browser (localStorage), under the player's username; there is no server.

import { cleanMasteryMap, type MasteryState } from './mastery.ts';

export type LessonProgress = { done: boolean; stars: number; bestAcc: number; plays: number };
/** Per-player settings (none at the moment: sound effects were removed). Kept so saved states stay compatible. */
export type Settings = Record<string, never>;
export type GameState = {
  xp: number;
  gems: number;
  streak: number;
  lastDay: string | null;
  todayXp: number;
  today: string;
  dailyGoal: number;
  lessons: Record<string, LessonProgress>;
  missed: string[]; // question keys answered wrong and not yet answered right since
  stats: { correct: number; answered: number; bestCombo: number; perfect: number; matchBest: number | null };
  achievements: string[];
  settings: Settings;
  mastery: Record<string, MasteryState>; // Evaluate progress per chapter (lib/mastery.ts)
};

export const dayKey = (d = new Date()) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;

export const initialState = (): GameState => ({
  xp: 0,
  gems: 50,
  streak: 0,
  lastDay: null,
  todayXp: 0,
  today: dayKey(),
  dailyGoal: 50,
  lessons: {},
  missed: [],
  stats: { correct: 0, answered: 0, bestCombo: 0, perfect: 0, matchBest: null },
  achievements: [],
  settings: {},
  mastery: {},
});

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const n = (v: unknown, fallback = 0, max = 1e9) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(-max, Math.min(max, v)) : fallback);
const nn = (v: unknown, fallback = 0, max = 1e9) => Math.max(0, n(v, fallback, max));
const strs = (v: unknown, max = 2000) => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && x.length <= 200))].slice(0, max) : []);
const day = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{1,2}-\d{1,2}$/.test(v) ? v : null);

function lesson(v: unknown): LessonProgress | null {
  if (!isObj(v)) return null;
  return { done: v.done === true, stars: Math.round(nn(v.stars, 0, 3)), bestAcc: nn(v.bestAcc, 0, 1), plays: Math.round(nn(v.plays, 0, 1e6)) };
}
function lessons(v: unknown): Record<string, LessonProgress> {
  const out: Record<string, LessonProgress> = {};
  if (!isObj(v)) return out;
  for (const [k, x] of Object.entries(v).slice(0, 2000)) {
    const l = k.length <= 200 ? lesson(x) : null;
    if (l) out[k] = l;
  }
  return out;
}

/** Turns any saved value (older versions, partial, or hostile) into a valid GameState. */
export function hydrate(v: unknown): GameState {
  const base = initialState();
  if (!isObj(v)) return base;
  const st = isObj(v.stats) ? v.stats : {};
  const set = isObj(v.settings) ? v.settings : {};
  return {
    xp: Math.floor(nn(v.xp)),
    gems: Math.floor(nn(v.gems, base.gems)),
    streak: Math.floor(nn(v.streak, 0, 10000)),
    lastDay: day(v.lastDay),
    todayXp: Math.floor(nn(v.todayXp)),
    today: day(v.today) ?? base.today,
    dailyGoal: Math.floor(nn(v.dailyGoal, base.dailyGoal, 10000)) || base.dailyGoal,
    lessons: lessons(v.lessons),
    missed: strs(v.missed),
    stats: {
      correct: Math.floor(nn(st.correct)),
      answered: Math.floor(nn(st.answered)),
      bestCombo: Math.floor(nn(st.bestCombo)),
      perfect: Math.floor(nn(st.perfect)),
      matchBest: typeof st.matchBest === 'number' && Number.isFinite(st.matchBest) && st.matchBest >= 0 ? st.matchBest : null,
    },
    achievements: strs(v.achievements, 500),
    settings: {},
    mastery: cleanMasteryMap(v.mastery),
  };
}
