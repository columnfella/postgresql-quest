// Splits psql input into SQL statements and backslash meta-commands, the way psql's lexer does:
// semicolons inside '…' strings, "…" identifiers, $tag$…$tag$ bodies, comments and parentheses don't end a statement.
// Pure (no imports): used by the terminal (to know when a statement is complete), the worker and the Node tests.

export type Piece =
  | { kind: 'sql'; text: string }
  | { kind: 'meta'; cmd: string; args: string };

/** psql's prompt marker for the unfinished part: '=' nothing pending, '-' statement continues, "'" in a string, '"' in an identifier, '$' in a dollar quote, '*' in a comment, '(' inside parentheses. */
export type Pending = '=' | '-' | "'" | '"' | '$' | '*' | '(';

export type SplitResult = { pieces: Piece[]; rest: string; pending: Pending };

/**
 * `final`: treat the end of the text as the end of input (the Lab editor), so a last statement without ';' still runs.
 * Without it (the terminal) an unfinished statement stays in `rest`, like psql waiting for more lines.
 */
export function splitSql(src: string, final = false): SplitResult {
  const pieces: Piece[] = [];
  let buf = '';
  let i = 0;
  let depth = 0;
  let mode: 'code' | 'squote' | 'dquote' | 'dollar' | 'line' | 'block' = 'code';
  let tag = '';
  let blockDepth = 0;
  let escapes = false; // E'…' string: backslash escapes

  const flush = () => {
    const text = buf.trim();
    if (text && !/^(\s|--[^\n]*\n?|\/\*[\s\S]*?\*\/)*$/.test(buf)) pieces.push({ kind: 'sql', text });
    buf = '';
    depth = 0;
  };
  const onlyComments = (s: string) => /^(\s|--[^\n]*(\n|$)|\/\*[\s\S]*?\*\/)*$/.test(s);

  while (i < src.length) {
    const c = src[i];
    const n = src[i + 1];
    if (mode === 'code') {
      if (c === '-' && n === '-') { mode = 'line'; buf += '--'; i += 2; continue; }
      if (c === '/' && n === '*') { mode = 'block'; blockDepth = 1; buf += '/*'; i += 2; continue; }
      if (c === "'") {
        const prev = buf[buf.length - 1];
        escapes = (prev === 'E' || prev === 'e') && !/[A-Za-z0-9_]/.test(buf[buf.length - 2] ?? '');
        mode = 'squote'; buf += c; i++; continue;
      }
      if (c === '"') { mode = 'dquote'; buf += c; i++; continue; }
      if (c === '$') {
        const m = /^\$([A-Za-z_][A-Za-z0-9_]*)?\$/.exec(src.slice(i));
        const prev = buf[buf.length - 1] ?? '';
        if (m && !/[A-Za-z0-9_]/.test(prev)) { tag = m[0]; mode = 'dollar'; buf += tag; i += tag.length; continue; }
      }
      if (c === '(') depth++;
      if (c === ')' && depth > 0) depth--;
      if (c === ';' && depth === 0) { buf += ';'; flush(); i++; continue; }
      if (c === '\\') {
        // a meta-command runs to the end of the line; \g and \gx also send the statement typed so far
        const end = src.indexOf('\n', i);
        const line = src.slice(i + 1, end === -1 ? src.length : end);
        if (end === -1 && !final) { buf += src.slice(i); i = src.length; break; } // the line isn't finished yet
        const m = /^(\S*)\s*([\s\S]*)$/.exec(line)!;
        const cmd = m[1];
        if ((cmd === 'g' || cmd === 'gx' || cmd === ';') && !onlyComments(buf)) {
          if (cmd === 'gx') pieces.push({ kind: 'meta', cmd: 'x-once', args: '' });
          flush();
        } else {
          // psql keeps the query buffer across other meta-commands; \r clears it
          if (cmd === 'r' || cmd === 'reset') { buf = ''; depth = 0; }
          pieces.push({ kind: 'meta', cmd, args: m[2].trim() });
        }
        i = end === -1 ? src.length : end + 1;
        continue;
      }
      buf += c; i++; continue;
    }
    if (mode === 'line') { buf += c; i++; if (c === '\n') mode = 'code'; continue; }
    if (mode === 'block') {
      if (c === '/' && n === '*') { blockDepth++; buf += '/*'; i += 2; continue; }
      if (c === '*' && n === '/') { blockDepth--; buf += '*/'; i += 2; if (!blockDepth) mode = 'code'; continue; }
      buf += c; i++; continue;
    }
    if (mode === 'squote') {
      if (escapes && c === '\\') { buf += c + (n ?? ''); i += 2; continue; }
      if (c === "'" && n === "'") { buf += "''"; i += 2; continue; }
      buf += c; i++;
      if (c === "'") mode = 'code';
      continue;
    }
    if (mode === 'dquote') {
      if (c === '"' && n === '"') { buf += '""'; i += 2; continue; }
      buf += c; i++;
      if (c === '"') mode = 'code';
      continue;
    }
    // dollar quote
    if (src.startsWith(tag, i)) { buf += tag; i += tag.length; mode = 'code'; continue; }
    buf += c; i++;
  }

  if (final) {
    flush();
    return { pieces, rest: '', pending: '=' };
  }
  if (mode === 'line') mode = 'code';
  const pending: Pending =
    mode === 'squote' ? "'" : mode === 'dquote' ? '"' : mode === 'dollar' ? '$' : mode === 'block' ? '*' : depth > 0 ? '(' : onlyComments(buf) ? '=' : '-';
  return { pieces, rest: onlyComments(buf) && mode === 'code' ? '' : buf, pending };
}
