// Chapter progress from the player's lesson map: interactive lessons (Learn tab), quiz sets and SQL Lab exercises count alike.
import { learnLessons } from '@/lessons';
import { labKey, type Chapter } from './course';

export function progressFrom(lessons: Record<string, { done: boolean; stars: number } | undefined>, ch: Chapter) {
  const ids = [...learnLessons(ch.id).map((l) => l.id), ...ch.sections.flatMap((s) => s.lessons.map((l) => l.id)), ...ch.labs.map((l) => labKey(ch.id, l.id))];
  const done = ids.filter((id) => lessons[id]?.done).length;
  const stars = ids.reduce((a, id) => a + (lessons[id]?.stars ?? 0), 0);
  return { done, total: ids.length, stars, maxStars: ids.length * 3 };
}

/** Solved / total SQL Lab exercises of a chapter. */
export function labProgress(lessons: Record<string, { done: boolean } | undefined>, ch: Chapter) {
  return { solved: ch.labs.filter((l) => lessons[labKey(ch.id, l.id)]?.done).length, total: ch.labs.length };
}
