// Runs psql input against a real PostgreSQL (PGlite) and turns every statement into psql-style output blocks.
// SQL goes straight to Postgres; backslash meta-commands (\d, \dt, \df, \x…) are answered from the system catalogs
// the same way psql does. Used by the browser worker (lib/pg/worker.ts) and the Node tests (scripts/check-sql.ts).
import { cellText, commandTag, formatError, formatExpanded, formatTable, type Cell, type Field, type PgError } from './format.ts';
import { splitSql, type Piece } from './split.ts';

/** The part of the PGlite API we use (so tests can pass a real PGlite from Node). */
export type Db = {
  query: (sql: string, params?: unknown[], opts?: Record<string, unknown>) => Promise<{ rows: unknown[]; fields: Field[] }>;
  exec: (sql: string, opts?: Record<string, unknown>) => Promise<{ rows: unknown[]; fields: Field[]; command?: string; rowCount?: number; affectedRows?: number }[]>;
};

export type Block =
  | { kind: 'table'; fields: Field[]; rows: Cell[][]; text: string }
  | { kind: 'tag'; text: string }
  | { kind: 'notice'; text: string }
  | { kind: 'error'; text: string; code: string }
  | { kind: 'info'; text: string };

export type Settings = { expanded: boolean; timing: boolean };
export type RunOutput = { blocks: Block[]; settings: Settings; errors: number; last: { fields: Field[]; rows: Cell[][] } | null };

const ARR = { rowMode: 'array' as const };

/** Raw rows (arrays of text) for an internal catalog query. */
async function q(db: Db, sql: string, params: unknown[] = []): Promise<Cell[][]> {
  const r = await db.query(sql, params, ARR);
  return (r.rows as unknown[][]).map((row) => row.map(cellText));
}
const F = (...names: string[]): Field[] => names.map((name) => ({ name, dataTypeID: 25 }));

export type RunOpts = {
  stopOnError?: boolean; // grading: stop at the first error (psql -v ON_ERROR_STOP=1)
  final?: boolean; // run a last statement that has no ';'
  now?: () => number;
};

export async function runScript(db: Db, src: string, settings: Settings, opts: RunOpts = {}): Promise<RunOutput> {
  const { pieces } = splitSql(src, opts.final ?? true);
  return runPieces(db, pieces, settings, opts);
}

export async function runPieces(db: Db, pieces: Piece[], settings0: Settings, opts: RunOpts = {}): Promise<RunOutput> {
  const settings = { ...settings0 };
  const blocks: Block[] = [];
  let errors = 0;
  let last: RunOutput['last'] = null;
  let expandOnce = false;
  const now = opts.now ?? (() => Date.now());
  for (const p of pieces) {
    if (p.kind === 'meta') {
      if (p.cmd === 'x-once') { expandOnce = true; continue; }
      try {
        const r = await meta(db, p.cmd, p.args, settings);
        blocks.push(...r);
        if (r.some((b) => b.kind === 'error')) errors++;
      } catch (e) {
        errors++;
        blocks.push({ kind: 'error', text: formatError(e as PgError, ''), code: (e as PgError).code ?? '' });
      }
      if (errors && opts.stopOnError) break;
      continue;
    }
    const t0 = now();
    try {
      const notices: Block[] = [];
      const results = await db.exec(p.text, { ...ARR, onNotice: (n: PgError) => notices.push({ kind: 'notice', text: `${n.severity || 'NOTICE'}:  ${n.message}` }) });
      blocks.push(...notices);
      for (const r of results) {
        if (r.fields.length) {
          const rows = (r.rows as unknown[][]).map((row) => row.map(cellText));
          last = { fields: r.fields, rows };
          const text = settings.expanded || expandOnce ? formatExpanded(r.fields, rows) : formatTable(r.fields, rows);
          blocks.push({ kind: 'table', fields: r.fields, rows, text });
        } else {
          blocks.push({ kind: 'tag', text: commandTag(r.command, p.text, r.rowCount ?? r.affectedRows) });
        }
      }
    } catch (e) {
      errors++;
      const err = e as PgError;
      blocks.push({ kind: 'error', text: formatError(err, p.text), code: err.code ?? '' });
    }
    expandOnce = false;
    if (settings.timing) blocks.push({ kind: 'info', text: `Time: ${(now() - t0).toFixed(3)} ms` });
    if (errors && opts.stopOnError) break;
  }
  return { blocks, settings, errors, last };
}

// ---------------------------------------------------------------- meta-commands

const HELP = `General
  \\q                     quit psql (here: nothing to quit, just close the tab)
  \\conninfo              display information about the current connection

Informational
  (options: S = show system objects, + = additional detail)
  \\d[S+]                 list tables, views, and sequences
  \\d[S+]  NAME           describe table, view, sequence, or index
  \\df[+]  [PATTERN]      list functions and procedures
  \\di     [PATTERN]      list indexes
  \\dn                    list schemas
  \\ds     [PATTERN]      list sequences
  \\dt[+]  [PATTERN]      list tables
  \\dv     [PATTERN]      list views
  \\dy / \\dft            list trigger functions
  \\l                     list databases
  \\du                    list roles
  \\sf     FUNCNAME       show a function's definition

Formatting
  \\x [on|off]            toggle expanded output
  \\timing [on|off]       toggle timing of commands

Query Buffer
  \\g  or ;               execute query
  \\gx                    as \\g, but forces expanded output mode
  \\r                     reset (clear) the query buffer

Input/Output
  \\echo [STRING]         write string to standard output

This terminal runs PostgreSQL itself (PGlite: the real server compiled to WebAssembly)
inside your browser. SQL is never rewritten or completed for you.`;

/** psql-style LIKE pattern from a \d pattern: * → %, ? → _ (case-folded unless quoted). */
function pattern(arg: string): string | null {
  if (!arg) return null;
  const quoted = /^".*"$/.test(arg);
  const s = quoted ? arg.slice(1, -1) : arg.toLowerCase();
  return s.replace(/[%_]/g, '\\$&').replace(/\*/g, '%').replace(/\?/g, '_');
}

function onoff(arg: string, cur: boolean): boolean {
  const a = arg.toLowerCase();
  if (a === 'on' || a === 'true' || a === '1') return true;
  if (a === 'off' || a === 'false' || a === '0') return false;
  return !cur;
}

const table = (title: string, fields: Field[], rows: Cell[][]): Block => ({ kind: 'table', fields, rows, text: formatTable(fields, rows, { title }) });

async function meta(db: Db, cmd: string, args: string, s: Settings): Promise<Block[]> {
  const base = cmd.replace(/[S+]+$/, '');
  const plus = cmd.endsWith('+');
  const system = /S/.test(cmd.slice(1));
  switch (base) {
    case '?':
      return [{ kind: 'info', text: HELP }];
    case 'h':
      return [{ kind: 'info', text: 'SQL syntax help (\\h) is not built in here. See https://www.postgresql.org/docs/current/sql-commands.html' }];
    case 'q':
      return [{ kind: 'info', text: 'This is psql in a browser tab: there is no process to quit. Your work is saved in this browser.' }];
    case 'conninfo': {
      const [[dbname, user, ver]] = await q(db, 'select current_database(), current_user, version()');
      return [{ kind: 'info', text: `You are connected to database "${dbname}" as user "${user}" via PGlite (in-browser).\n${ver}` }];
    }
    case 'c':
    case 'connect':
      return [{ kind: 'info', text: 'PGlite serves one database here: you are already connected to "university".' }];
    case 'x':
      s.expanded = onoff(args, s.expanded);
      return [{ kind: 'info', text: `Expanded display is ${s.expanded ? 'on' : 'off'}.` }];
    case 'timing':
      s.timing = onoff(args, s.timing);
      return [{ kind: 'info', text: `Timing is ${s.timing ? 'on' : 'off'}.` }];
    case 'echo':
      return [{ kind: 'info', text: args.replace(/^'(.*)'$/, '$1') }];
    case 'r':
    case 'reset':
      return [{ kind: 'info', text: 'Query buffer reset (cleared).' }];
    case 'l':
    case 'list': {
      const rows = await q(db, `select datname, pg_get_userbyid(datdba), pg_encoding_to_char(encoding) from pg_database where datallowconn order by 1`);
      return [table('List of databases', F('Name', 'Owner', 'Encoding'), rows)];
    }
    case 'du':
    case 'dg': {
      const rows = await q(db, `select rolname, case when rolsuper then 'Superuser' else '' end from pg_roles where rolname !~ '^pg_' order by 1`);
      return [table('List of roles', F('Role name', 'Attributes'), rows)];
    }
    case 'dn': {
      const rows = await q(db, `select nspname, pg_get_userbyid(nspowner) from pg_namespace where ($1 or (nspname !~ '^pg_' and nspname <> 'information_schema')) order by 1`, [system]);
      return [table('List of schemas', F('Name', 'Owner'), rows)];
    }
    case 'd':
      if (args) return describe(db, args, plus);
      return listRelations(db, ['r', 'p', 'v', 'm', 'S', 'f'], '', system, plus);
    case 'dt':
      return listRelations(db, ['r', 'p'], args, system, plus);
    case 'dv':
      return listRelations(db, ['v'], args, system, plus);
    case 'dm':
      return listRelations(db, ['m'], args, system, plus);
    case 'ds':
      return listRelations(db, ['S'], args, system, plus);
    case 'di':
      return listRelations(db, ['i'], args, system, plus);
    case 'df':
    case 'dfn':
    case 'dfp':
    case 'dft':
    case 'dfa':
    case 'dy': {
      const kind = base === 'dft' || base === 'dy' ? 'trigger' : base === 'dfp' ? 'proc' : base === 'dfa' ? 'agg' : base === 'dfn' ? 'func' : '';
      const rows = await q(
        db,
        `select n.nspname, p.proname, pg_get_function_result(p.oid), pg_get_function_arguments(p.oid),
                case p.prokind when 'a' then 'agg' when 'w' then 'window' when 'p' then 'proc' else 'func' end
                ${plus ? ", l.lanname, case when p.prokind = 'p' then '' else p.provolatile::text end" : ''}
           from pg_proc p join pg_namespace n on n.oid = p.pronamespace join pg_language l on l.oid = p.prolang
          where ($1 or (n.nspname not in ('pg_catalog', 'information_schema') and pg_function_is_visible(p.oid)))
            and ($2::text is null or p.proname like $2)
            and ($3 = '' or ($3 = 'trigger' and p.prorettype = 'trigger'::regtype)
                 or ($3 = 'func' and p.prokind = 'f' and p.prorettype <> 'trigger'::regtype) or ($3 = 'proc' and p.prokind = 'p') or ($3 = 'agg' and p.prokind = 'a'))
          order by 1, 2, 4`,
        [system, pattern(args), kind],
      );
      return [table('List of functions', F('Schema', 'Name', 'Result data type', 'Argument data types', 'Type', ...(plus ? ['Language', 'Volatility'] : [])), rows.map((r) => (plus ? [...r.slice(0, 6), ({ i: 'immutable', s: 'stable', v: 'volatile' } as Record<string, string>)[r[6] ?? ''] ?? ''] : r)))];
    }
    case 'sf': {
      if (!args) return [{ kind: 'error', text: 'ERROR:  function name is required', code: '' }];
      const name = args.replace(/\(.*$/, '');
      const rows = await q(db, `select pg_get_functiondef(p.oid) from pg_proc p where p.oid = (select oid from pg_proc where proname = $1 and pg_function_is_visible(oid) limit 1)`, [name.toLowerCase()]);
      if (!rows.length) return [{ kind: 'error', text: `ERROR:  function "${args}" does not exist`, code: '42883' }];
      return [{ kind: 'info', text: (rows[0][0] ?? '').replace(/\n$/, '') }];
    }
    default:
      return [{ kind: 'error', text: `invalid command \\${cmd}\nTry \\? for help.`, code: '' }];
  }
}

const KIND_NAME: Record<string, string> = { r: 'table', p: 'partitioned table', v: 'view', m: 'materialized view', S: 'sequence', i: 'index', f: 'foreign table' };

async function listRelations(db: Db, kinds: string[], arg: string, system: boolean, plus: boolean): Promise<Block[]> {
  const rows = await q(
    db,
    `select n.nspname, c.relname, c.relkind::text, pg_get_userbyid(c.relowner)
            ${plus ? ', pg_size_pretty(pg_table_size(c.oid))' : ''}
       from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where c.relkind::text = any($1)
        and ($2 or (n.nspname not in ('pg_catalog', 'information_schema') and n.nspname !~ '^pg_toast' and pg_table_is_visible(c.oid)))
        and ($3::text is null or c.relname like $3)
      order by 1, 2`,
    [kinds, system, pattern(arg)],
  );
  if (!rows.length) return [{ kind: 'info', text: arg ? `Did not find any relation named "${arg}".` : 'Did not find any relations.' }];
  return [table('List of relations', F('Schema', 'Name', 'Type', 'Owner', ...(plus ? ['Size'] : [])), rows.map((r) => [r[0], r[1], KIND_NAME[r[2] ?? ''] ?? r[2], ...r.slice(3)]))];
}

/** \d NAME: columns, then indexes, constraints, references and triggers, like psql. */
async function describe(db: Db, arg: string, plus: boolean): Promise<Block[]> {
  const name = arg.split(/\s+/)[0];
  const found = await q(db, `select c.oid::text, n.nspname, c.relname, c.relkind::text from pg_class c join pg_namespace n on n.oid = c.relnamespace where c.oid = to_regclass($1)`, [name]);
  if (!found.length) return [{ kind: 'error', text: `Did not find any relation named "${name}".`, code: '' }];
  const [oid, nsp, rel, kind] = found[0] as string[];
  const kindTitle = ({ r: 'Table', p: 'Partitioned table', v: 'View', m: 'Materialized view', S: 'Sequence', i: 'Index', f: 'Foreign table' } as Record<string, string>)[kind] ?? 'Relation';
  const cols = await q(
    db,
    `select a.attname, format_type(a.atttypid, a.atttypmod),
            coalesce((select c.collname from pg_collation c where c.oid = a.attcollation and a.attcollation <> (select oid from pg_collation where collname = 'default')), ''),
            case when a.attnotnull then 'not null' else '' end,
            coalesce(pg_get_expr(d.adbin, d.adrelid), '')
            ${plus ? ", coalesce(col_description(a.attrelid, a.attnum), '')" : ''}
       from pg_attribute a left join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
      where a.attrelid = $1::oid and a.attnum > 0 and not a.attisdropped
      order by a.attnum`,
    [oid],
  );
  const fields = kind === 'i' || kind === 'S' ? F('Column', 'Type') : F('Column', 'Type', 'Collation', 'Nullable', 'Default', ...(plus ? ['Description'] : []));
  const rows = kind === 'i' || kind === 'S' ? cols.map((r) => r.slice(0, 2)) : cols;
  let text = formatTable(fields, rows, { title: `${kindTitle} "${nsp}.${rel}"`, footer: false });
  const extra: string[] = [];
  if (kind === 'r' || kind === 'p') {
    const idx = await q(
      db,
      `select c2.relname, coalesce(pg_get_constraintdef(con.oid, true), ''), pg_get_indexdef(i.indexrelid, 0, true), i.indisprimary::text, i.indisunique::text
         from pg_index i join pg_class c2 on c2.oid = i.indexrelid
         left join pg_constraint con on con.conindid = i.indexrelid and con.conrelid = i.indrelid and con.contype in ('p', 'u', 'x')
        where i.indrelid = $1::oid order by i.indisprimary desc, c2.relname`,
      [oid],
    );
    if (idx.length) {
      extra.push('Indexes:');
      for (const [iname, cdef, idef, , uniq] of idx) {
        const using = (idef ?? '').replace(/^.* USING /, '');
        const what = cdef ? cdef.replace(/ \(.*$/, '') : uniq === 'true' ? 'UNIQUE' : '';
        extra.push(`    "${iname}"${what ? ' ' + what + ',' : ''} ${using}`);
      }
    }
    const section = async (title: string, sql: string, fmt: (r: Cell[]) => string) => {
      const rs = await q(db, sql, [oid]);
      if (rs.length) extra.push(title, ...rs.map((r) => '    ' + fmt(r)));
    };
    await section('Check constraints:', `select conname, pg_get_constraintdef(oid, true) from pg_constraint where conrelid = $1::oid and contype = 'c' order by conname`, (r) => `"${r[0]}" ${r[1]}`);
    await section('Foreign-key constraints:', `select conname, pg_get_constraintdef(oid, true) from pg_constraint where conrelid = $1::oid and contype = 'f' order by conname`, (r) => `"${r[0]}" ${r[1]}`);
    await section('Referenced by:', `select conrelid::regclass::text, conname, pg_get_constraintdef(oid, true) from pg_constraint where confrelid = $1::oid and contype = 'f' order by 1, 2`, (r) => `TABLE "${r[0]}" CONSTRAINT "${r[1]}" ${r[2]}`);
    await section('Triggers:', `select pg_get_triggerdef(oid, true), tgenabled::text from pg_trigger where tgrelid = $1::oid and not tgisinternal order by tgname`, (r) => (r[0] ?? '').replace(/^CREATE (CONSTRAINT )?TRIGGER /, '') + (r[1] === 'D' ? ' (disabled)' : ''));
  }
  if (kind === 'v' || kind === 'm') {
    const [[def]] = await q(db, `select pg_get_viewdef($1::oid, true)`, [oid]);
    extra.push('View definition:', ...(def ?? '').replace(/\n$/, '').split('\n'));
  }
  if (extra.length) text += '\n' + extra.join('\n');
  return [{ kind: 'table', fields, rows, text }];
}
