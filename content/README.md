# Editing the course content

Everything course-specific lives in this folder. **You never need to touch the code** to add a chapter,
change a question or even swap in a completely different course.

```
content/
  course.json            ← course name, settings, difficulty levels
  chapters/
    01-goals-and-governance.json
    02-financial-markets.json
    ...                  ← one file per chapter; drop a new file in and it appears
```

Restart `npm run dev` (or just refresh) to see changes. If something is wrong in a file, the app **skips the
broken bit and keeps working**. Every problem is listed in **Settings → content warnings** and in the terminal.

## course.json

| Field | Meaning | Default |
| --- | --- | --- |
| `id` | Short id; namespaces the progress saved in the browser (localStorage) | `course` |
| `title`, `subtitle`, `tagline` | Shown on the sign-up screen, top bar and browser tab | — |
| `mascot` | Image file from `public/assets/` | `pig_face_3d.png` |
| `lessonSize` | Questions per lesson | `5` |
| `quickPracticeSize` | Questions in "Quick practice" / "Review mistakes" | `10` |
| `shuffleChoices` | Shuffle answer order each time a question is shown | `true` |
| `calculator` | `true` shows the financial calculator (chapters opt in too) | `false` |
| `difficulties` | Levels as `{ "key": { "label", "xp", "color" } }` | easy / medium / hard |
| `parts` | Tabs inside every chapter, e.g. Theory / Math: `[{ "id", "label", "tagline", "icon" }]`. Each section picks one with `"part"` | one tab |
| `credits` | Shown in Settings | — |
| `coach` | Optional pop-up character: `{ "name", "image", "lines": [...] }`. Appears after every 3 correct answers in a row and on good results. Add `"photo": true` to show `image` as a round photo (any .png/.jpg/.webp in `public/assets/`) instead of the drawn suit, or `"cutout": true` for a transparent cut-out of a person (trimmed .webp/.png) that rises from the bottom corner. The current coach is `public/assets/leo_coach.webp`, built from the original `leo_coach.png` by `npm run coach:image` (trims the border and shrinks it to a small WebP; pass other file names to convert a different picture) | none |

## A chapter file

The file name sets the order when chapters have no `number`. Only `questions` is required.

```json
{
  "number": 8,
  "title": "Risk & Return",
  "tagline": "Shown under the title",
  "icon": "chart_increasing_3d.png",
  "color": "#22c55e",
  "calculator": true,
  "lessonSize": 5,
  "sections": [
    { "name": "Basics", "blurb": "Optional description shown above the lessons.", "part": "theory" }
  ],
  "pairsTitle": "Term Match",
  "pairsMono": false,
  "pairs": [ { "left": "Beta", "right": "Sensitivity to the market" } ],
  "hints": [
    { "title": "CAPM", "topics": ["capm", "beta"], "lines": ["r = r_{f} + β(r_{m} − r_{f})"] },
    { "title": "General tips", "topics": ["*"], "lines": ["Used when no other hint matches"] }
  ],
  "questions": [
    {
      "id": "1",
      "section": "Basics",
      "difficulty": "easy",
      "topic": "Beta",
      "question": "A stock with a beta of 1.5 is…",
      "choices": ["Less risky than the market", "50% more volatile than the market", "Risk-free"],
      "answer": "B",
      "explanation": "Optional. Shown after answering.",
      "source": "Optional label, e.g. Midterm Q4",
      "hint": "Optional hint for just this question"
    }
  ]
}
```

### Question fields

- **`question`** (required): plain text. Separate paragraphs with a blank line. Wrap tables or cash-flow listings in
  triple backticks and they render in a monospace box.
- **`choices`** (required): 2 or more answers. Any number works; keys 1–9 select them.
- **`answer`** (required): a letter (`"B"`), a 0-based index (`1`), or the exact text of the right choice.
- **`difficulty`**: one of the keys in `course.json` (`easy`/`medium`/`hard` by default; `E`/`M`/`T` also work).
- **`section`**: groups questions into a section. Sections listed in `sections` come first, in that order.
  Questions without a section are grouped by difficulty.
- **`topic`**: used for lesson titles and to pick a hint. Defaults to the section name.
- `id`, `explanation`, `source`, `hint` are optional. Set `"shuffle": false` to keep a question's choice order.
  Choices that mention other letters ("Statements a and c", "All of the above") and True/False are never shuffled.
- **Tip:** keep the right answer about as long as the wrong ones; students learn to pick the longest choice.

Lessons are built automatically: each section's questions are cut into lessons of `lessonSize`.
Progress is stored per lesson, so re-ordering questions can reset a few lessons' stars. Nothing breaks.

### Parts and the cheat sheet

- Each section belongs to one **part** (a tab such as Conceptual or Practice). Set it with `"part"` in `sections`; a question can also carry `"part"`. Sections without one go to the first part. Match games use `"pairsPart"` (default: first part).
- Quick practice and Review mistakes work per part.
- Every chapter gets a free **Cheat sheet** listing all its hints and match pairs.

### Hints, match games, icons

- **Hints**: a question shows the first hint whose `topics` keyword appears in its topic or section.
  A hint with `"topics": ["*"]` is the chapter's fallback. Without any hint, the Hint button is hidden.
  `^{…}` and `_{…}` render as superscript and subscript.
- **Key concepts**: an optional `"concepts"` list in a chapter file, `[{ "title": "...", "points": ["...", "..."] }]`, shown under
  **Key concepts** next to the formula sheet. Points can use `**bold**`, `^{…}` and `_{…}`.
- **Match games** appear automatically when a chapter has 4+ `pairs` (a speed-run version unlocks at 7+).
  `pairsMono: true` shows the right side in a monospace font, which suits formulas.
- **Icons**: any PNG in `public/assets/`. Missing files fall back to a default and show a warning.

## SQL Lab exercises (`labs`)

A chapter's `"labs"` array holds LeetCode-style exercises graded on real PostgreSQL in the browser. `"labSections"`
(optional) orders and describes their groups. Any SQL or long text field may be a string or an array of lines.

```json
{
  "id": "max-credits",                 // never rename once published: progress is saved as lab:<chapter>/<id>
  "title": "Courses with the most credits",
  "section": "Scalar subqueries",
  "difficulty": "beginner",            // a key of course.json "difficulties"
  "prompt": "Text with **bold**, `code` and ``` blocks",
  "tables": ["course"],                // shown with columns and sample rows in the Schema tab
  "columns": ["crs_code", "crs_title"],// expected output columns, shown to the student
  "ordered": false,                    // true: row order is checked
  "setup": "CREATE TABLE … ;",         // optional, run before the student's SQL on every copy
  "solution": "SELECT …;",             // reference: the expected result is computed by running it
  "check": "SELECT …;",                // optional: run after the student's SQL; its LAST result is compared (DDL, functions, triggers)
  "starter": "-- optional editor content",
  "hints": ["…"], "explanation": "…",
  "tests": { "accept": ["other correct SQL"], "reject": ["a classic mistake"] }   // only used by npm run test:sql
}
```

Grading (`lib/pg/grade.ts`) runs setup + solution on one fresh copy of the university database and setup + the student's
SQL on another, then compares result sets: same number of columns, same rows (as a multiset unless `ordered`), numbers
compared by value (3.5 = 3.50), char(n) padding ignored, NULL ≠ ''. Column names are not compared. Checks can call
`pgq.try('statement')`, which returns `ok` or `error <SQLSTATE>`, to test that a trigger rejects a row.

Run `npm run test:sql` after editing: every solution must run and return rows, `columns` must match, and `tests` must grade as declared.

## Switching to another course

Replace `course.json` (with a new `id`) and the files in `chapters/`. Badges and progress are all
generated from the content, so nothing else changes.
