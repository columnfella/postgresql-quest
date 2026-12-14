'use client';
// Shared SQL UI: the PostgreSQL start-up hook, a plain code editor (no autocomplete, no autocorrect: you type every
// character yourself) and the psql output renderer.
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { pg } from '@/lib/pg/client';
import type { Block } from '@/lib/pg/run';
import type { Cell, Field } from '@/lib/pg/format';
import { formatTable } from '@/lib/pg/format';
import { tokenize } from '@/lib/pg/highlight';

type Status = 'starting' | 'ready' | 'error';
let started: Promise<boolean> | null = null;

/** Starts PostgreSQL in the worker once per page (first visit builds the university database: a few seconds). */
export function usePg(): { status: Status; error: string | null } {
  const [status, setStatus] = useState<Status>('starting');
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    started ??= pg.init().catch((e) => { started = null; throw e; });
    started.then(() => alive && setStatus('ready')).catch((e: Error) => { if (alive) { setStatus('error'); setError(e.message); } });
    return () => { alive = false; };
  }, []);
  return { status, error };
}

export function PgStarting({ status, error }: { status: Status; error: string | null }) {
  if (status === 'ready') return null;
  return (
    <div className={`pg-starting ${status}`} role="status">
      {status === 'starting' ? <><span className="spinner small" /> Starting PostgreSQL and loading the university database…</> : <>PostgreSQL could not start: {error}. Reload the page to try again.</>}
    </div>
  );
}

/**
 * A plain SQL editor: a textarea with line numbers. Tab indents, Ctrl/⌘+Enter runs, Ctrl/⌘+Shift+Enter submits.
 * Browser autocomplete, autocorrect, autocapitalize and spellcheck are all off.
 */
export function SqlEditor({ value, onChange, onRun, onSubmit, minRows = 8, label = 'SQL editor', disabled }: {
  value: string; onChange: (v: string) => void; onRun?: () => void; onSubmit?: () => void; minRows?: number; label?: string; disabled?: boolean;
}) {
  const ta = useRef<HTMLTextAreaElement>(null);
  const gutter = useRef<HTMLDivElement>(null);
  const hl = useRef<HTMLPreElement>(null);
  const lines = Math.max(minRows, value.split('\n').length);
  const key = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      if (e.shiftKey) onSubmit?.(); else onRun?.();
      return;
    }
    if (e.key === 'Tab' && !e.altKey && !e.ctrlKey) {
      // indentation only: inserts spaces, never completes anything
      e.preventDefault();
      const t = e.currentTarget;
      const { selectionStart: a, selectionEnd: b } = t;
      if (e.shiftKey) {
        const start = value.lastIndexOf('\n', a - 1) + 1;
        if (value.slice(start, start + 2) === '  ') {
          onChange(value.slice(0, start) + value.slice(start + 2));
          requestAnimationFrame(() => { t.selectionStart = t.selectionEnd = Math.max(start, a - 2); });
        }
        return;
      }
      onChange(value.slice(0, a) + '  ' + value.slice(b));
      requestAnimationFrame(() => { t.selectionStart = t.selectionEnd = a + 2; });
    }
  };
  return (
    <div className="sql-editor">
      <div className="sql-gutter" ref={gutter} aria-hidden>
        {Array.from({ length: lines }, (_, i) => <span key={i}>{i + 1}</span>)}
      </div>
      <div className="sql-area">
      <pre className="sql-hl" ref={hl} aria-hidden><Highlight code={value + '\n'} /></pre>
      <textarea
        ref={ta}
        className="sql-text"
        value={value}
        rows={lines}
        aria-label={label}
        disabled={disabled}
        spellCheck={false}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        data-gramm="false"
        data-enable-grammarly="false"
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={key}
        onScroll={(e) => {
          const t = e.currentTarget;
          if (gutter.current) gutter.current.scrollTop = t.scrollTop;
          if (hl.current) { hl.current.scrollTop = t.scrollTop; hl.current.scrollLeft = t.scrollLeft; }
        }}
        placeholder="-- write your SQL here"
      />
      </div>
    </div>
  );
}

/** psql output blocks, coloured by kind. */
export function Output({ blocks, empty }: { blocks: Block[]; empty?: string }) {
  if (!blocks.length) return empty ? <p className="out-empty">{empty}</p> : null;
  return (
    <div className="psql-out">
      {blocks.map((b, i) => <pre key={i} className={`out-${b.kind}`}>{b.text}</pre>)}
    </div>
  );
}

/** A result set drawn as a psql table. */
export function ResultPre({ fields, rows, title }: { fields: Field[]; rows: Cell[][]; title?: string }) {
  return <pre className="out-table">{formatTable(fields, rows, { title })}</pre>;
}

/** Text with **bold**, `code` and ``` fenced blocks (exercise prompts and explanations). */
export function Prose({ text }: { text: string }) {
  const parts = text.split(/```(?:sql)?\n?([\s\S]*?)```/g);
  return (
    <div className="prose">
      {parts.map((p, i) =>
        i % 2 ? <CodeBlock key={i} code={p.replace(/\n$/, '')} /> : p.split(/\n{2,}/).filter((x) => x.trim()).map((para, j) => <p key={`${i}-${j}`}>{inline(para)}</p>),
      )}
    </div>
  );
}

function inline(s: string) {
  return s.split(/(`[^`]+`|\*\*[^*]+\*\*)/g).map((t, i) =>
    t.startsWith('`') && t.endsWith('`') ? <code key={i}>{t.slice(1, -1)}</code> : t.startsWith('**') && t.endsWith('**') ? <b key={i}>{t.slice(2, -2)}</b> : t.split('\n').map((x, k) => (k ? [<br key={`${i}-${k}`} />, x] : x)),
  );
}

/** SQL with syntax colours (display only: never changes the text). */
export function Highlight({ code }: { code: string }) {
  return <>{tokenize(code).map((t, i) => (t.t === 'ws' || t.t === 'plain' ? t.v : <span key={i} className={`hl-${t.t}`}>{t.v}</span>))}</>;
}

/** A read-only code block with syntax colours. */
export function CodeBlock({ code, className = '' }: { code: string; className?: string }) {
  return <pre className={`prose-code ${className}`}><Highlight code={code} /></pre>;
}
