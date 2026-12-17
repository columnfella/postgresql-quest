'use client';
// Syntax cheat sheet shown next to function / procedure / trigger labs, so only the logic has to come from memory.
import { CodeBlock } from './common';
import type { PlKind } from '@/lib/skeleton';

const BLOCK = `DECLARE
  v_n   INT := 0;            -- := assigns
  v_txt TEXT;
BEGIN
  SELECT col INTO v_txt FROM t WHERE id = 1;   -- first row into variables
  PERFORM 1 FROM t WHERE id = 1;               -- run, discard the result
  IF FOUND THEN … END IF;                      -- did it find / change a row?

  IF a THEN … ELSIF b THEN … ELSE … END IF;
  IF EXISTS (SELECT 1 FROM …) THEN … END IF;
  FOR r IN SELECT * FROM course LOOP … r.crs_code … END LOOP;

  RAISE NOTICE 'id % is %', v_id, v_txt;     -- print, keep going
  RAISE EXCEPTION 'id % not found', v_id;    -- error: stops and undoes
END;`;

const ROUTINES = `CREATE OR REPLACE FUNCTION f(p_x INT)
RETURNS INT                  -- or TABLE (a INT, b TEXT) / SETOF CHAR(8)
LANGUAGE sql AS $$
  SELECT …;                  -- sql: the last query is the result
$$;

CREATE OR REPLACE FUNCTION g(p_x INT, p_y INT DEFAULT 3)
RETURNS NUMERIC
LANGUAGE plpgsql AS $$
DECLARE v NUMERIC;
BEGIN
  SELECT … INTO v FROM …;
  RETURN v;                  -- TABLE/SETOF: RETURN QUERY SELECT …;
END;
$$;

CREATE OR REPLACE PROCEDURE p(v_id INT)
LANGUAGE plpgsql
AS $$
BEGIN
  …                          -- no RETURN value
END;
$$;

SELECT f(1);  SELECT * FROM f_table('SSE');  CALL p(102);`;

const PROCEDURE = `CREATE OR REPLACE PROCEDURE get_instructor_by_id(v_ins_id INT)
LANGUAGE plpgsql
AS $$
DECLARE
  v_fname TEXT;                         -- one line per variable
  v_lname TEXT;
BEGIN
  SELECT ins_fname, ins_lname
    INTO v_fname, v_lname               -- columns land in variables, in order
    FROM instructor
   WHERE ins_id = v_ins_id;

  IF FOUND THEN
    INSERT INTO some_log VALUES (v_ins_id, 'Dr ' || v_fname || ' ' || v_lname);
    RAISE NOTICE 'The instructor with id % is Dr % %.', v_ins_id, v_fname, v_lname;
  ELSE
    RAISE NOTICE 'Instructor with id % not found.', v_ins_id;
  END IF;
END;
$$;

CALL get_instructor_by_id(102);         -- procedures: CALL, never SELECT
DROP PROCEDURE get_instructor_by_id(INT);

-- id from a setting (call_procedure.sql):
SET my.ins_id TO '102';
CALL get_instructor_by_id(CAST(current_setting('my.ins_id') AS INT));`;

const TRIGGERS = `DROP TRIGGER IF EXISTS trg_name ON table_name;   -- optional, FIRST (never last: it would delete your trigger)

CREATE OR REPLACE FUNCTION fn()
RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  -- NEW.col (INSERT, UPDATE) · OLD.col (UPDATE, DELETE)
  -- TG_OP = 'INSERT' | 'UPDATE' | 'DELETE'
  NEW.col := …;                       -- BEFORE only: change the row
  RAISE EXCEPTION '…';                -- reject
  RETURN NEW;                         -- see the table below
END;
$$;

CREATE TRIGGER trg_name
  BEFORE | AFTER | INSTEAD OF          -- INSTEAD OF: views only
  INSERT | UPDATE [OF col] | DELETE    -- combine: INSERT OR UPDATE
  ON table_name
  FOR EACH ROW | FOR EACH STATEMENT
  [WHEN (OLD.grade IS DISTINCT FROM NEW.grade)]
  EXECUTE FUNCTION fn();`;

export default function SyntaxSheet({ kind }: { kind: PlKind }) {
  return (
    <details className="syntax-sheet" open>
      <summary>Syntax sheet: copy the shape, write only the logic</summary>
      {kind === 'trigger' ? (
        <>
          <CodeBlock code={TRIGGERS} />
          <table className="syntax-table">
            <thead><tr><th>Timing</th><th>NEW / OLD</th><th>Return</th></tr></thead>
            <tbody>
              <tr><td>BEFORE row</td><td>INSERT: NEW · UPDATE: both · DELETE: OLD</td><td><code>RETURN NEW</code> keeps the row (DELETE: <code>RETURN OLD</code>) · <code>RETURN NULL</code> silently skips it</td></tr>
              <tr><td>AFTER row</td><td>same</td><td>ignored: <code>RETURN NULL</code></td></tr>
              <tr><td>STATEMENT</td><td>none</td><td><code>RETURN NULL</code></td></tr>
              <tr><td>INSTEAD OF (view)</td><td>same as row</td><td><code>RETURN NEW</code></td></tr>
            </tbody>
          </table>
          <p className="small muted">Use BEFORE to change or reject a row, AFTER to react (logs, counters). Same 5 key columns for a section: <code>sem_year, sem_code, crs_code, sec_nbr, sec_type</code>.</p>
        </>
      ) : kind === 'procedure' ? (
        <>
          <CodeBlock code={PROCEDURE} />
          <p className="small muted">A procedure has <b>no RETURNS</b> and no RETURN value. <code>||</code> glues text. Functions instead: <code>RETURNS type</code>, <code>RETURN x;</code>, called with <code>SELECT f(…)</code>.</p>
        </>
      ) : <CodeBlock code={ROUTINES} />}
      <h4>Inside BEGIN … END</h4>
      <CodeBlock code={BLOCK} />
      <p className="small muted">No row found → FOUND is false and the variables are NULL (no error). Each % in RAISE takes the next value. Test with <code>BEGIN; … ROLLBACK;</code>.</p>
    </details>
  );
}
