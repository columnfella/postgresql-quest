// psql-style text output: aligned tables, \x expanded records, command tags and error reports.
// Pure functions shared by the browser worker and the Node tests.

/** Type OIDs psql right-aligns (numbers). */
const NUMERIC = new Set([20, 21, 23, 26, 700, 701, 790, 1700]);

export type Field = { name: string; dataTypeID: number };
export type Cell = string | null;

/** Any value PGlite hands back (we ask for raw text, but arrays still arrive as JS arrays) → psql's text form. */
export function cellText(v: unknown): Cell {
  if (v === null || v === undefined) return null;
  if (Array.isArray(v)) return '{' + v.map((x) => (x === null ? 'NULL' : Array.isArray(x) ? cellText(x) : needsQuote(String(x)) ? `"${String(x).replace(/(["\\])/g, '\\$1')}"` : String(x))).join(',') + '}';
  if (v instanceof Date) return v.toISOString();
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
}
const needsQuote = (s: string) => s === '' || /[{},"\\\s]/.test(s) || s.toUpperCase() === 'NULL';

const width = (s: string) => [...s].length;
const pad = (s: string, w: number, right = false) => (right ? ' '.repeat(Math.max(0, w - width(s))) + s : s + ' '.repeat(Math.max(0, w - width(s))));
const center = (s: string, w: number) => {
  const total = Math.max(0, w - width(s));
  const left = Math.floor(total / 2);
  return ' '.repeat(left) + s + ' '.repeat(total - left);
};

/** psql's default "aligned" format, including multi-line cells (continued with '+') and the (n rows) footer. */
export function formatTable(fields: Field[], rows: Cell[][], opts: { title?: string; footer?: boolean } = {}): string {
  const cols = fields.length;
  if (!cols) return opts.footer === false ? '' : `--\n(${rows.length} row${rows.length === 1 ? '' : 's'})`;
  const cellLines = rows.map((r) => r.map((v) => (v ?? '').split('\n')));
  const w = fields.map((f, c) => Math.max(width(f.name), ...cellLines.map((r) => Math.max(...r[c].map(width)))));
  const right = fields.map((f) => NUMERIC.has(f.dataTypeID));
  const out: string[] = [];
  const totalWidth = w.reduce((a, b) => a + b, 0) + 3 * cols - 1;
  if (opts.title) out.push(center(opts.title, totalWidth).replace(/\s+$/, ''));
  out.push(' ' + fields.map((f, c) => center(f.name, w[c])).join(' | ') + ' ');
  out.push(w.map((x) => '-'.repeat(x + 2)).join('+'));
  for (const r of cellLines) {
    const h = Math.max(1, ...r.map((l) => l.length));
    for (let k = 0; k < h; k++) {
      let line = '';
      for (let c = 0; c < cols; c++) {
        const more = k < r[c].length - 1;
        const text = r[c][k] ?? '';
        line += (c === 0 ? ' ' : '') + pad(text, w[c], right[c] && r[c].length === 1) + (more ? '+' : ' ') + (c < cols - 1 ? '| ' : '');
      }
      out.push(line.replace(/\s+$/, ''));
    }
  }
  if (opts.footer !== false) out.push(`(${rows.length} row${rows.length === 1 ? '' : 's'})`);
  return out.join('\n');
}

/** \x on: one block per record. */
export function formatExpanded(fields: Field[], rows: Cell[][]): string {
  if (!rows.length) return '(0 rows)';
  const kw = Math.max(...fields.map((f) => width(f.name)));
  const vw = Math.max(1, ...rows.flatMap((r) => r.flatMap((v) => (v ?? '').split('\n').map(width))));
  const out: string[] = [];
  rows.forEach((r, i) => {
    const head = `-[ RECORD ${i + 1} ]`;
    out.push(head + '-'.repeat(Math.max(0, kw + 1 - head.length)) + '+' + '-'.repeat(vw + 1));
    fields.forEach((f, c) => {
      const lines = (r[c] ?? '').split('\n');
      lines.forEach((l, k) => out.push(`${pad(k === 0 ? f.name : '', kw)} | ${l}${k < lines.length - 1 ? '+' : ''}`.replace(/\s+$/, '')));
    });
  });
  return out.join('\n');
}

/** The command tag psql prints after a statement without a result table ("INSERT 0 1", "CREATE TABLE"…). */
export function commandTag(command: string | undefined, sql: string, rowCount: number | undefined): string {
  const cmd = (command ?? '').toUpperCase();
  const n = rowCount ?? 0;
  if (cmd === 'INSERT') return `INSERT 0 ${n}`;
  if (['UPDATE', 'DELETE', 'SELECT', 'MERGE', 'MOVE', 'FETCH', 'COPY'].includes(cmd)) return `${cmd} ${n}`;
  const words = sql
    .replace(/--[^\n]*/g, ' ')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .trim()
    .split(/\s+/)
    .map((x) => x.replace(/[;(].*$/, '').toUpperCase());
  if (cmd === 'CREATE' || cmd === 'DROP' || cmd === 'ALTER' || cmd === 'COMMENT' || words[0] === cmd) {
    const skip = new Set(['OR', 'REPLACE', 'TEMP', 'TEMPORARY', 'UNLOGGED', 'UNIQUE', 'GLOBAL', 'LOCAL', 'CONSTRAINT', 'RECURSIVE', 'TRUSTED', 'PROCEDURAL', 'DEFAULT']);
    if (cmd === 'CREATE' || cmd === 'DROP' || cmd === 'ALTER') {
      const rest = words.slice(1).filter((w, i, a) => !skip.has(w) || (w === 'DEFAULT' && a[i + 1] !== 'PRIVILEGES'));
      const obj = rest[0] === 'MATERIALIZED' || rest[0] === 'EVENT' || rest[0] === 'FOREIGN' ? `${rest[0]} ${rest[1]}` : rest[0];
      return obj ? `${cmd} ${obj}` : cmd;
    }
  }
  if (cmd === 'START') return 'START TRANSACTION';
  if (cmd === 'TRUNCATE') return 'TRUNCATE TABLE';
  if (cmd === 'END') return 'COMMIT';
  return cmd || words[0] || '';
}

export type PgError = {
  message: string;
  severity?: string;
  code?: string;
  position?: string | number;
  detail?: string;
  hint?: string;
  where?: string;
};

/** psql's error report: ERROR line, then LINE n with a caret under the position, DETAIL, HINT and CONTEXT. */
export function formatError(e: PgError, sql: string): string {
  const out = [`${e.severity || 'ERROR'}:  ${e.message}`];
  const pos = Number(e.position);
  if (pos > 0 && sql) {
    const chars = [...sql];
    const before = chars.slice(0, pos - 1).join('');
    const lineNo = before.split('\n').length;
    const lineStart = before.lastIndexOf('\n') + 1;
    const lineText = sql.slice(lineStart).split('\n')[0];
    const col = [...before.slice(lineStart)].length;
    const prefix = `LINE ${lineNo}: `;
    out.push(prefix + lineText);
    out.push(' '.repeat(prefix.length + col) + '^');
  }
  if (e.detail) out.push(`DETAIL:  ${e.detail}`);
  if (e.hint) out.push(`HINT:  ${e.hint}`);
  if (e.where) out.push(`CONTEXT:  ${e.where}`);
  return out.join('\n');
}
