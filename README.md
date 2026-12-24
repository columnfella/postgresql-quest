# PostgreSQL Quest

> **About this repository:** this is my own project. I built it on my personal GitHub account and migrated it here, to my professional account, with its full commit history (original dates and messages). — Saadeddine El Hajjaji
>
> **Course content is left out on purpose:** the question banks, lessons and exam material belong to the course, so they were removed from every commit. The commits, their messages and dates are unchanged. What you see here is the software: engine, UI, API, tooling and tests. It needs your own content files to run (format: [content/README.md](content/README.md)).

A practice app for **CSC 3326 Database Systems (Fall 2026)**: interactive lessons, quizzes and LeetCode-style SQL
exercises, all running on **real PostgreSQL inside your browser**, loaded with the university database used in class.
It is built on the Management Quest engine (Next.js 15, React 19, TypeScript, Framer Motion) with an IDE look (VS Code activity and status bars, JetBrains New UI colours, syntax-coloured SQL editor). No sound effects.

| Ch. | Topic | Learn | Quiz | SQL Lab |
| --- | --- | --- | --- | --- |
| 1 | Joins & set operations: INNER, CROSS, NATURAL, USING, LEFT/RIGHT/FULL, self joins, UNION, INTERSECT, EXCEPT | 2 | 27 | 17 |
| 2 | Nested queries & subqueries: scalar, IN / NOT IN, EXISTS, correlated, in SELECT and FROM, subqueries in UPDATE/DELETE, set operators, joins | 3 | 29 | 20 |
| 3 | Aggregate functions: COUNT/SUM/AVG/MIN/MAX, GROUP BY, HAVING, ROLLUP, aggregates over joins | 2 | 24 | 19 |
| 4 | SQL functions & procedures: built-ins, CASE/COALESCE, LIKE/regex, casts, SQL and PL/pgSQL functions, CALL, recursive CTEs | 2 | 27 | 19 |
| 5 | Triggers: BEFORE/AFTER, row/statement level, NEW/OLD, the class capacity trigger, INSTEAD OF, integrity constraints and FK rules | 3 | 26 | 15 |
| 6 | Normalization: FDs, keys, 1NF, 2NF, 3NF, BCNF, 4NF, lossless and dependency-preserving decomposition | 2 | 31 | 14 |

Six chapters. Lab exercises go Beginner → Intermediate → Advanced → Challenging in every chapter.

## Features

- **psql terminal** (top bar or home page): a psql session against your own copy of `university`, saved in the
  browser (IndexedDB). Multi-line statements with `university-#` continuation prompts, `\d`, `\dt`, `\d table`, `\df`,
  `\sf`, `\dv`, `\di`, `\dn`, `\l`, `\du`, `\x`, `\timing`, `\conninfo`, `\?`, history with ↑/↓, Ctrl+C, Ctrl+L,
  psql-formatted tables, errors with `LINE n:` and a caret, NOTICEs and command tags. No autocomplete, no correction.
  A runaway query (endless loop) is cancelled after 15 s. *Reset database* reloads the class data.
- **SQL Lab**: a problem list per chapter (status, stars, difficulty filter) and a split exercise view: description,
  expected columns, live schema with sample rows, hints, and a solution unlocked after solving. *Run* executes on a scratch
  copy; *Submit* grades on fresh copies by comparing **result sets**, never SQL text, and shows the row-level difference.
  DDL, function and trigger exercises are graded by test queries run after your SQL.
- **Visualize**: after a Run (Lab tab "Visualize", or the Visualize button in lessons) the app draws what your query did:
  Venn diagrams of the rows kept by joins, EXISTS / NOT EXISTS, IN / NOT IN and UNION / INTERSECT / EXCEPT (with real
  counts of each side), and the steps PostgreSQL executed (from `EXPLAIN ANALYZE`) with actual row counts, filtered
  rows and how many times a correlated subquery ran.
- **Database reference**: an ER diagram and every table's columns, keys, foreign-key rules and sample rows, read live
  from the catalog. It opens as a side panel next to whatever you are doing (a lesson keeps its step and answers), or from "Schema & data" in any exercise.
- **Terminal panel**: Ctrl+` (or the activity bar / status bar) opens a VS Code-style terminal panel on any screen for
  separate commands on your own copy of the database.
- **Learn**: hand-built lessons with editable, runnable SQL boxes and practice items graded on PostgreSQL.
- **Quiz, match games, key concepts, cheat sheet, final-exam practice, Evaluate**: kept from Management Quest.
- **Progress**: pick a username, no account or password. XP, stars, solved exercises and badges are stored in
  `localStorage` under that name and survive browser restarts. Several people can share a browser; *Switch user* in the profile.
  There is no leaderboard and no server-side storage.

## Run it

Requires Node.js 22+ (the checks run TypeScript directly; developed on Node 26).

```bash
npm install
npm run dev          # http://localhost:3000
```

Production: `npm run build && npm start`. The app is static: any host that serves Next.js works (e.g. Vercel, no
environment variables or database needed).

### Database and credentials

Nothing connects to your local PostgreSQL server, so **no password is needed or stored**. The database is
`public/db/university.sql`, a copy of the class script `small_univ_init_261015.sql` with only the psql connection lines
removed. In the browser, a Web Worker (`lib/pg/worker.ts`) starts PGlite, creates the `university` database, runs the
script once, caches a snapshot, and clones it for each run. `.env.example` explains the optional variables if you want
to dump your own database by hand; real values belong in `.env.local`, which is git-ignored.

## Tests

```bash
npm run test:sql     # every lab solution on real PostgreSQL, accept/reject cases, psql engine checks
npm run test:unit    # adaptive practice model, text rendering, choice order (inherited checks)
npm test             # both
npm run typecheck
```

## Adding content

- Quiz questions, match pairs, hints and **SQL Lab exercises**: JSON in [`content/`](content/README.md).
- Lessons: [`lessons/`](lessons/README.md).

## Credits

- Course material: CSC 3326 (N. Assem), university database script and in-class SQL; Watt & Eng, *Database Design*, 2nd ed. (ch. 9, 11, 12, 16).
- Database engine: [PGlite](https://pglite.dev) (PostgreSQL compiled to WebAssembly; Apache 2.0 / PostgreSQL License).
- UI icons: [Lucide](https://lucide.dev) (ISC). Confetti: [canvas-confetti](https://github.com/catdad/canvas-confetti) (ISC).

## License

Copyright © 2026 Saadeddine El Hajjaji. **All rights reserved.** You can read the code here, but using, copying, changing or selling it needs my written permission. See [LICENSE](LICENSE). Third-party parts keep their own licenses.
