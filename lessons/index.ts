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
    { slug: 'procedures-class', title: 'Procedures: the Dec 8 scripts, step by step', summary: 'Block 1 (PERFORM, FOUND), block 2 (SELECT INTO), procedure.sql, call_procedure.sql (CALL, \\prompt, current_setting).', minutes: 9, icon: 'db_function.svg', load: () => import('./sql/03c-procedures') },
  ],
  '04-triggers': [
    { slug: 'trigger-basics', title: 'Trigger functions, BEFORE and AFTER', summary: 'Write a trigger, change NEW, choose the timing, avoid the RETURN NULL bug.', minutes: 8, icon: 'db_trigger.svg', load: () => import('./sql/04a-trigger-basics') },
    { slug: 'capacity-trigger', title: 'The class capacity trigger', summary: 'Install trg_check_capacity, run the class tests, find the UPDATE hole.', minutes: 9, icon: 'db_trigger.svg', load: () => import('./sql/04b-capacity') },
    { slug: 'capacity-trigger-v2', title: 'The capacity trigger, version 2', summary: 'trg_check_capacity.sql part 2: current_count, one IF, +1, and the DELETE hole to fix.', minutes: 8, icon: 'db_trigger.svg', load: () => import('./sql/04d-capacity-v2') },
    { slug: 'integrity-constraints', title: 'Integrity constraints vs triggers', summary: 'Watt ch. 9: entity and referential integrity, FK rules, enterprise constraints.', minutes: 8, icon: 'db_trigger.svg', load: () => import('./sql/04c-integrity') },
  ],
  '05-normalization': [
    { slug: 'functional-dependencies', title: 'Functional dependencies and anomalies', summary: 'Read the Summer 2023 final\'s dependency diagram: full, partial and transitive arrows.', minutes: 8, icon: 'db_normal.svg', load: () => import('./sql/05a-fds') },
    { slug: 'nf-1nf', title: '1NF: repeating groups and the primary key', summary: 'Flatten a report, find the key from the FDs, draw the dependency diagram.', minutes: 8, icon: 'db_normal.svg', load: () => import('./sql/05d-1nf') },
    { slug: 'nf-2nf', title: '2NF: partial dependencies', summary: 'Arrows from part of the key; one table per key part. Exam-style diagrams and table building.', minutes: 10, icon: 'db_normal.svg', load: () => import('./sql/05e-2nf') },
    { slug: 'nf-3nf', title: '3NF: transitive dependencies', summary: 'Arrows from outside the key, chains, and the Summer 2023 final’s 3NF answer.', minutes: 10, icon: 'db_normal.svg', load: () => import('./sql/05f-3nf') },
    { slug: 'nf-bcnf', title: 'BCNF: every determinant a key', summary: 'The arrow that points into the key: 3NF but not BCNF, and how to split it.', minutes: 9, icon: 'db_normal.svg', load: () => import('./sql/05g-bcnf') },
    { slug: 'nf-4nf', title: '4NF: multivalued dependencies', summary: 'Two independent lists in one table, and why every combination must be stored.', minutes: 7, icon: 'db_normal.svg', load: () => import('./sql/05h-4nf') },
    { slug: 'normal-forms', title: 'Exam walkthrough: the whole ladder', summary: 'UNF → 1NF → 2NF → 3NF on five mixed tables, written the way the final wants it.', minutes: 12, icon: 'db_normal.svg', load: () => import('./sql/05b-normal-forms') },
  ],
};

const cache: Record<string, LearnLesson[]> = {};

/** Interactive lessons of a chapter, in order (empty when it has none). */
export function learnLessons(chapterId: string): LearnLesson[] {
  return (cache[chapterId] ??= (registry[chapterId] ?? []).map((m) => ({ ...m, id: learnId(chapterId, m.slug), chapterId })));
}
