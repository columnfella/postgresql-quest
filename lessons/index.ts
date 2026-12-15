// Registry of interactive lessons, grouped by chapter id (the chapter JSON file name without .json,
// or its "id" field). Only this metadata ships with the page; each lesson's code loads when it is opened.
// To add a lesson: write a file exporting a LessonContent (see lessons/README.md) and list it here.
import { learnId, type LearnLesson, type LearnMeta } from '@/lib/learn';

const registry: Record<string, LearnMeta[]> = {
  '00-joins-and-set-operations': [
    { slug: 'join-family', title: 'The join family', summary: 'INNER, LEFT, RIGHT, FULL, CROSS, NATURAL and USING, each with its Venn diagram.', minutes: 9, icon: 'db_joins.svg', load: () => import('./sql/00a-join-family') },
    { slug: 'self-joins-and-sets', title: 'Self joins, composite keys and set operators', summary: 'Join a table to itself, match composite keys, UNION / INTERSECT / EXCEPT as Venn regions.', minutes: 9, icon: 'db_joins.svg', load: () => import('./sql/00b-self-and-sets') },
  ],
  '01-nested-queries': [
    { slug: 'subqueries', title: 'Subqueries: where and what shape', summary: 'Scalar, list and table subqueries in WHERE, FROM and SELECT, run live.', minutes: 8, icon: 'db_nested.svg', load: () => import('./sql/01a-subqueries') },
    { slug: 'exists-not-in', title: 'EXISTS, correlation and the NOT IN trap', summary: 'Semi-joins, anti-joins, and why NOT IN returns nothing when a NULL sneaks in.', minutes: 8, icon: 'db_nested.svg', load: () => import('./sql/01b-exists') },
    { slug: 'set-ops-dml', title: 'Subqueries in UPDATE/DELETE and set operators', summary: 'Watt ch. 16: DELETE … IN (SELECT …), correlated UPDATE, UNION, INTERSECT, EXCEPT.', minutes: 8, icon: 'db_nested.svg', load: () => import('./sql/01c-set-ops-dml') },
  ],
  '02-aggregates': [
    { slug: 'five-aggregates', title: 'The five aggregates and NULL', summary: 'COUNT(*) vs COUNT(col), AVG ignoring NULLs, what empty input returns.', minutes: 7, icon: 'db_sigma.svg', load: () => import('./sql/02a-aggregates') },
    { slug: 'group-having', title: 'GROUP BY and HAVING', summary: 'The Dec 1 in-class queries, the GROUP BY rule, WHERE vs HAVING.', minutes: 8, icon: 'db_sigma.svg', load: () => import('./sql/02b-group-having') },
  ],
  '03-sql-functions': [
    { slug: 'builtins', title: 'Built-in functions', summary: 'Text, numbers, times and intervals, CASE and COALESCE on university data.', minutes: 7, icon: 'db_function.svg', load: () => import('./sql/03a-builtins') },
    { slug: 'plpgsql', title: 'PL/pgSQL, functions and procedures', summary: 'DO blocks, SELECT INTO and FOUND, the class procedure, your own functions.', minutes: 10, icon: 'db_function.svg', load: () => import('./sql/03b-plpgsql') },
  ],
  '04-triggers': [
    { slug: 'trigger-basics', title: 'Trigger functions, BEFORE and AFTER', summary: 'Write a trigger, change NEW, choose the timing, avoid the RETURN NULL bug.', minutes: 8, icon: 'db_trigger.svg', load: () => import('./sql/04a-trigger-basics') },
    { slug: 'capacity-trigger', title: 'The class capacity trigger', summary: 'Install trg_check_capacity, run the class tests, find the UPDATE hole.', minutes: 9, icon: 'db_trigger.svg', load: () => import('./sql/04b-capacity') },
    { slug: 'integrity-constraints', title: 'Integrity constraints vs triggers', summary: 'Watt ch. 9: entity and referential integrity, FK rules, enterprise constraints.', minutes: 8, icon: 'db_trigger.svg', load: () => import('./sql/04c-integrity') },
  ],
  '05-normalization': [
    { slug: 'functional-dependencies', title: 'Functional dependencies and anomalies', summary: 'Read the Summer 2023 final\'s dependency diagram: full, partial and transitive arrows.', minutes: 8, icon: 'db_normal.svg', load: () => import('./sql/05a-fds') },
    { slug: 'normal-forms', title: 'All the levels: UNF → 1NF → 2NF → 3NF', summary: 'Repeating groups, partial and transitive dependencies on five mixed examples, from the Summer 2023 final to pizza orders.', minutes: 12, icon: 'db_normal.svg', load: () => import('./sql/05b-normal-forms') },
    { slug: 'bcnf-4nf', title: 'BCNF and 4NF', summary: 'Arrows into the key, the dependency-preservation trade-off, and multivalued facts.', minutes: 10, icon: 'db_normal.svg', load: () => import('./sql/05c-bcnf-4nf') },
  ],
};

const cache: Record<string, LearnLesson[]> = {};

/** Interactive lessons of a chapter, in order (empty when it has none). */
export function learnLessons(chapterId: string): LearnLesson[] {
  return (cache[chapterId] ??= (registry[chapterId] ?? []).map((m) => ({ ...m, id: learnId(chapterId, m.slug), chapterId })));
}
