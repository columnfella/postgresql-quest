// A tiny SQL tokenizer for syntax colouring (editor overlay and code blocks). Display only: it never changes,
// completes or validates what the student types. Pure, no imports.

export type Tok = { t: 'kw' | 'fn' | 'str' | 'num' | 'cmt' | 'id' | 'op' | 'meta' | 'ty' | 'ws' | 'plain'; v: string };

const KW = new Set(`select from where and or not in exists between like ilike is null true false as on join inner left right full outer cross natural using
group by having order asc desc limit offset distinct all any some union intersect except case when then else end
insert into values update set delete create table view function procedure trigger replace returns return returning language
begin commit rollback declare if elsif loop for each row statement before after instead of execute perform raise notice exception
found strict primary key foreign references constraint check unique default cascade restrict drop alter add column do call
with recursive filter over partition window rollup cube grouping index schema sequence truncate grant revoke cast
similar to escape lateral only temp temporary unlogged deferrable initially deferred immediate action no
setof record trigger security definer immutable stable volatile`.split(/\s+/));

const TY = new Set(`int integer smallint bigint serial bigserial numeric decimal real double precision float char character varchar
varying text boolean bool date time timestamp timestamptz interval json jsonb uuid bytea void`.split(/\s+/));

export function tokenize(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  const push = (t: Tok['t'], v: string) => { if (v) out.push({ t, v }); };
  while (i < src.length) {
    const rest = src.slice(i);
    let m: RegExpExecArray | null;
    if ((m = /^--[^\n]*/.exec(rest)) || (m = /^\/\*[\s\S]*?(\*\/|$)/.exec(rest))) { push('cmt', m[0]); i += m[0].length; continue; }
    if ((m = /^(\$[A-Za-z_]*\$)/.exec(rest))) { push('str', m[0]); i += m[0].length; continue; } // $$ / $tag$ delimiters
    if ((m = /^[Ee]?'(?:[^']|'')*'?/.exec(rest))) { push('str', m[0]); i += m[0].length; continue; }
    if ((m = /^"(?:[^"]|"")*"?/.exec(rest))) { push('id', m[0]); i += m[0].length; continue; }
    if ((m = /^\\[^\s]*/.exec(rest)) && (i === 0 || src[i - 1] === '\n')) { push('meta', m[0]); i += m[0].length; continue; }
    if ((m = /^\s+/.exec(rest))) { push('ws', m[0]); i += m[0].length; continue; }
    if ((m = /^\d+(\.\d+)?/.exec(rest))) { push('num', m[0]); i += m[0].length; continue; }
    if ((m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(rest))) {
      const w = m[0], lw = w.toLowerCase();
      const call = /^\s*\(/.test(src.slice(i + w.length));
      push(KW.has(lw) && !(call && !['in', 'exists', 'any', 'values', 'over', 'filter', 'using', 'cast'].includes(lw)) ? 'kw' : TY.has(lw) ? 'ty' : call ? 'fn' : 'plain', w);
      i += w.length;
      continue;
    }
    if ((m = /^(::|<>|<=|>=|!=|\|\||[-+*/%=<>;,.()[\]])/.exec(rest))) { push('op', m[0]); i += m[0].length; continue; }
    push('plain', src[i]);
    i++;
  }
  return out;
}
