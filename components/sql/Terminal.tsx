'use client';
// A psql session in the browser. Every line goes to the real PostgreSQL server (PGlite) running in a Web Worker;
// nothing is simulated, completed or corrected. Like psql, a statement runs when it ends with ';' (or \g), the prompt
// changes while a statement, string or $$ body is still open, ↑/↓ walk the history, Ctrl+C clears the query buffer.
// The database is this player's own copy of "university", kept in IndexedDB across visits.
import { ArrowLeft, Eraser, RotateCcw } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { onRestart, pg } from '@/lib/pg/client';
import type { Block, Settings } from '@/lib/pg/run';
import { splitSql, type Pending } from '@/lib/pg/split';
import { Btn, Modal } from '../ui';
import { PgStarting, usePg } from './common';

type Line = { kind: 'input'; prompt: string; text: string } | Block;

const DB = 'university';
const promptFor = (p: Pending) => `${DB}${p}# `;
const HELP_TEXT = `You are using psql, the command-line interface to PostgreSQL.
Type:  \\copyright for distribution terms
       \\h for help with SQL commands
       \\? for help with psql commands
       \\g or terminate with semicolon to execute query
       \\q to quit`;

export function Terminal({ user, onBack, docked }: { user: string; onBack?: () => void; docked?: boolean }) {
  const { status, error } = usePg();
  const name = 'terminal';
  const open = { persist: `term-${user.toLowerCase()}` };
  const [lines, setLines] = useState<Line[]>([]);
  const [input, setInput] = useState('');
  const [pending, setPending] = useState<Pending>('=');
  const [busy, setBusy] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const settings = useRef<Settings>({ expanded: false, timing: false });
  const history = useRef<string[]>([]);
  const hpos = useRef(-1);
  const box = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const HKEY = `pgq-history-${user.toLowerCase()}`;

  useEffect(() => {
    try { history.current = JSON.parse(localStorage.getItem(HKEY) || '[]'); } catch { /* noop */ }
  }, [HKEY]);

  // banner, with the real server version
  useEffect(() => {
    if (status !== 'ready') return;
    let alive = true;
    pg.run(name, 'SHOW server_version;', settings.current, { open })
      .then((r) => {
        const b = r.blocks[0];
        const ver = b && b.kind === 'table' ? (b.rows[0]?.[0] ?? '') : '';
        if (alive) setLines([{ kind: 'info', text: `psql (${ver}, server PGlite ${ver} in your browser)\nType "help" for help.\n\nConnected to your own copy of the class "university" database. Changes are saved in this browser.\nTry: \\dt   \\d enroll   SELECT * FROM course;` }]);
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [status]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => onRestart(() => setLines((l) => [...l, { kind: 'error', text: 'The server was restarted after a statement timeout. Uncommitted work was lost.', code: '57014' }])), []);
  useEffect(() => { box.current?.scrollTo({ top: box.current.scrollHeight }); }, [lines]);

  // Lines are echoed at once; statements run one after another (typing during a query queues it, like psql).
  const bufRef = useRef('');
  const chain = useRef<Promise<void>>(Promise.resolve());
  const submit = useCallback((raw: string) => {
    const echo: Line[] = [];
    let buf = bufRef.current;
    for (const l of raw.split('\n')) {
      echo.push({ kind: 'input', prompt: promptFor(splitSql(buf, false).pending), text: l });
      if (!buf.trim() && /^\s*(help|quit|exit)\s*;?\s*$/i.test(l)) {
        echo.push({ kind: 'info', text: /help/i.test(l) ? HELP_TEXT : 'Use \\q to quit (here: just close the tab).' });
        continue;
      }
      buf += l + '\n';
    }
    if (raw.trim()) {
      history.current = [...history.current.filter((h) => h !== raw), raw].slice(-200);
      try { localStorage.setItem(HKEY, JSON.stringify(history.current)); } catch { /* noop */ }
    }
    hpos.current = -1;
    const { rest, pieces } = splitSql(buf, false);
    const ready = buf.slice(0, buf.length - rest.length);
    bufRef.current = rest;
    setPending(splitSql(rest, false).pending);
    setInput('');
    chain.current = chain.current.then(async () => {
      setLines((x) => [...x, ...echo]);
      if (!pieces.length) return;
      setBusy(true);
      try {
        const r = await pg.run(name, ready, settings.current, { open });
        settings.current = r.settings;
        setLines((x) => [...x, ...r.blocks]);
      } catch (e) {
        setLines((x) => [...x, { kind: 'error', text: `ERROR:  ${(e as Error).message}`, code: '' }]);
      } finally {
        setBusy(false);
      }
    });
  }, [HKEY]); // eslint-disable-line react-hooks/exhaustive-deps

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submit(input);
      return;
    }
    if (e.ctrlKey && (e.key === 'c' || e.key === 'C') && !window.getSelection()?.toString()) {
      e.preventDefault();
      setLines((x) => [...x, { kind: 'input', prompt: promptFor(pending), text: input + '^C' }]);
      setInput(''); bufRef.current = ''; setPending('=');
      return;
    }
    if (e.ctrlKey && (e.key === 'l' || e.key === 'L')) { e.preventDefault(); setLines([]); return; }
    const t = e.currentTarget;
    if (e.key === 'ArrowUp' && !t.value.slice(0, t.selectionStart).includes('\n')) {
      const h = history.current;
      if (!h.length) return;
      e.preventDefault();
      hpos.current = hpos.current < 0 ? h.length - 1 : Math.max(0, hpos.current - 1);
      setInput(h[hpos.current]);
    } else if (e.key === 'ArrowDown' && !t.value.slice(t.selectionEnd).includes('\n') && hpos.current >= 0) {
      e.preventDefault();
      const h = history.current;
      hpos.current = hpos.current + 1;
      if (hpos.current >= h.length) { hpos.current = -1; setInput(''); } else setInput(h[hpos.current]);
    }
  };

  const reset = async () => {
    setConfirmReset(false);
    setBusy(true);
    try {
      await pg.reset(name, open);
      setLines((x) => [...x, { kind: 'info', text: 'Database reset: "university" is back to the class script\'s original tables and data.' }]);
    } catch (e) {
      setLines((x) => [...x, { kind: 'error', text: `ERROR:  ${(e as Error).message}`, code: '' }]);
    } finally { setBusy(false); bufRef.current = ''; setPending('='); }
  };

  return (
    <main className={docked ? 'term-dock-body' : 'term-page'}>
      {!docked && <div className="term-top">
        {onBack && <button className="back-btn" onClick={onBack}><ArrowLeft size={18} strokeWidth={3} /> Close</button>}
        <h1>psql <small>university</small></h1>
        <span className="term-tools">
          <Btn variant="secondary" onClick={() => setLines([])} title="Clear the screen (Ctrl+L)"><Eraser size={16} /> Clear</Btn>
          <Btn variant="secondary" onClick={() => setConfirmReset(true)} disabled={status !== 'ready' || busy}><RotateCcw size={16} /> Reset database</Btn>
        </span>
      </div>}
      <PgStarting status={status} error={error} />
      <div className="terminal" ref={box} onClick={() => { if (!window.getSelection()?.toString()) field.current?.focus(); }}>
        {lines.map((l, i) =>
          l.kind === 'input'
            ? <pre key={i} className="t-in"><span className="t-prompt">{l.prompt}</span>{l.text}</pre>
            : <pre key={i} className={`out-${l.kind}`}>{l.text}</pre>,
        )}
        {status === 'ready' && (
          <div className="t-line">
            <span className="t-prompt">{promptFor(pending)}</span>
            <textarea
              ref={field}
              className="t-field"
              value={input}
              rows={Math.max(1, input.split('\n').length)}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={onKey}
              aria-busy={busy}
              autoFocus
              spellCheck={false}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              data-gramm="false"
              aria-label="psql input"
            />
          </div>
        )}
      </div>
      {!docked && <p className="term-help muted small">Enter runs the line (a statement runs once it ends with <code>;</code>) · Shift+Enter new line · ↑/↓ history · Ctrl+C cancel · Ctrl+L clear · <code>\?</code> meta-commands</p>}
      <Modal open={confirmReset} onClose={() => setConfirmReset(false)} title="Reset the database?">
        <div className="center-col">
          <p>This drops everything you created in the terminal and reloads the original university tables and data from the class script.</p>
          <Btn variant="danger" block onClick={reset}>Reset university</Btn>
          <Btn variant="ghost" block onClick={() => setConfirmReset(false)}>Cancel</Btn>
        </div>
      </Modal>
    </main>
  );
}

export default Terminal;
