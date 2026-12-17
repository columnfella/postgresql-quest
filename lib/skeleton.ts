// Syntax skeletons for PL/pgSQL labs: from a lab's reference solution, keep only the parts that are pure syntax
// (CREATE … headers, LANGUAGE, $$, DECLARE/BEGIN/END, the CREATE TRIGGER shape) and blank out the logic.
// Used as the editor's starting content so the student only writes the logic.

const ROUTINE = /CREATE\s+(?:OR\s+REPLACE\s+)?(FUNCTION|PROCEDURE)\b[\s\S]*?\$\$[\s\S]*?\$\$[^;]*;/gi;
const TRIGGER = /CREATE\s+TRIGGER\s+(\w+)[\s\S]*?\bON\s+(\w+)[\s\S]*?EXECUTE\s+(?:FUNCTION|PROCEDURE)\s+(\w+)\s*\(\s*\)\s*;/gi;

/** Which syntax sheet fits a lab: 'trigger', 'routine' (function / procedure), or null (plain SQL lab). */
export type PlKind = 'trigger' | 'procedure' | 'function';
export function plKind(solution: string): PlKind | null {
  if (/CREATE\s+TRIGGER/i.test(solution) || /RETURNS\s+trigger/i.test(solution)) return 'trigger';
  if (/CREATE\s+(?:OR\s+REPLACE\s+)?PROCEDURE/i.test(solution)) return 'procedure';
  if (/CREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION/i.test(solution)) return 'function';
  return null;
}

function routine(block: string): string {
  const open = block.indexOf('$$');
  const close = block.indexOf('$$', open + 2);
  const head = block.slice(0, open + 2).trimEnd();
  const tail = block.slice(close + 2).trim(); // ";" or "LANGUAGE sql;"
  const lang = (/LANGUAGE\s+(\w+)/i.exec(head + ' ' + tail)?.[1] ?? 'plpgsql').toLowerCase();
  const isProc = /^CREATE\s+(?:OR\s+REPLACE\s+)?PROCEDURE/i.test(block);
  const isTrig = /RETURNS\s+trigger/i.test(head);
  const rowsOut = /RETURNS\s+(TABLE|SETOF)/i.test(head);
  let body: string;
  if (lang === 'sql') {
    body = '\n  -- your query here (the function returns its result)\n';
  } else {
    const ret = isTrig
      ? '  RETURN NEW;   -- BEFORE: NEW keeps the row, NULL skips it · AFTER / DELETE: RETURN NULL or OLD\n'
      : isProc ? ''
      : rowsOut ? '  RETURN QUERY SELECT …;\n'
      : '  RETURN …;\n';
    const hint = isProc ? '  -- your logic here, e.g.  SELECT … INTO …;  IF FOUND THEN … ELSE … END IF;\n' : '  -- your logic here\n';
    body = '\nDECLARE\n  -- variables if you need them, e.g.  v_name TEXT;\nBEGIN\n' + hint + ret + 'END;\n';
  }
  const name = /(?:FUNCTION|PROCEDURE)\s+(\w+)/i.exec(head)?.[1] ?? 'name';
  const test = isProc ? `\n\n-- test it:  CALL ${name}(…);` : '';
  return `${head}${body}$$${tail === ';' ? ';' : ' ' + tail}${test}`;
}

function trigger(name: string, table: string, fn: string): string {
  return `CREATE TRIGGER ${name}
  BEFORE        -- pick: BEFORE | AFTER | INSTEAD OF (views)
  INSERT        -- pick: INSERT | UPDATE [OF col] | DELETE, combine with OR
  ON ${table}
  FOR EACH ROW  -- or FOR EACH STATEMENT
  -- WHEN (condition)   optional
  EXECUTE FUNCTION ${fn}();`;
}

/** Editor starting content for a PL/pgSQL lab, or null when the solution creates no function, procedure or trigger. */
export function plSkeleton(solution: string): string | null {
  const parts: string[] = [];
  for (const m of solution.matchAll(ROUTINE)) parts.push(routine(m[0]));
  for (const m of solution.matchAll(TRIGGER)) parts.push(trigger(m[1], m[2], m[3]));
  if (!parts.length) return null;
  return `-- Syntax is written for you: fill in the logic, pick the options marked "pick".\n\n${parts.join('\n\n')}\n`;
}
