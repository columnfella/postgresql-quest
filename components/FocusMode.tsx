'use client';
// Absolute focus: a fullscreen overlay locked to the current block of the finals schedule. It counts down to the
// block's end, warns (title flash + notification + red screen) every time you leave the tab, and only closes after
// you type a sentence. It can't stop you from leaving: it makes leaving visible and annoying.
import { useEffect, useRef, useState } from 'react';
import { DAYS, type B } from './FinalsPlan';
import { useNoise } from './StudyPlan';

const PHRASE = 'i am choosing distraction over my finals';
const toMin = (s: string) => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };

function currentBlock(now: Date): { b: B; next?: B; end: Date } | null {
  const day = DAYS.find((d) => d.date.getFullYear() === now.getFullYear() && d.date.getMonth() === now.getMonth() && d.date.getDate() === now.getDate());
  if (!day) return null;
  const mins = now.getHours() * 60 + now.getMinutes();
  const i = day.blocks.findIndex((b) => mins >= toMin(b.t) && mins < toMin(b.e));
  if (i < 0) return null;
  const b = day.blocks[i];
  const end = new Date(now); end.setHours(Math.floor(toMin(b.e) / 60), toMin(b.e) % 60, 0, 0);
  return { b, next: day.blocks[i + 1], end };
}

function notify(title: string, body: string) {
  try {
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') new Notification(title, { body, requireInteraction: true });
  } catch { /* noop */ }
}

export default function FocusMode({ onClose }: { onClose: () => void }) {
  const [now, setNow] = useState(() => new Date());
  const [leaves, setLeaves] = useState(0);
  const [away, setAway] = useState(false);
  const [quitting, setQuitting] = useState(false);
  const [typed, setTyped] = useState('');
  const [wait, setWait] = useState(30);
  const noise = useNoise();
  const flash = useRef<ReturnType<typeof setInterval> | null>(null);
  const cur = currentBlock(now);
  const lastBlock = useRef<string>('');

  useEffect(() => { const t = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(t); }, []);
  useEffect(() => {
    document.documentElement.requestFullscreen?.().catch(() => {});
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') void Notification.requestPermission();
    const onVis = () => {
      if (document.hidden) {
        setAway(true);
        setLeaves((n) => n + 1);
        notify('Get back to studying', 'You left focus mode. The timer is still running.');
        let on = false;
        flash.current = setInterval(() => { document.title = (on = !on) ? '⚠ COME BACK' : '⚠ FOCUS MODE'; }, 700);
      } else {
        if (flash.current) clearInterval(flash.current);
        document.title = 'Focus mode';
      }
    };
    const onUnload = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('beforeunload', onUnload);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('beforeunload', onUnload);
      if (flash.current) clearInterval(flash.current);
      document.title = 'PostgreSQL Quest';
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    };
  }, []);
  // block changes: notify
  useEffect(() => {
    const id = cur ? `${cur.b.t}-${cur.b.title}` : 'none';
    if (lastBlock.current && lastBlock.current !== id && cur) notify(cur.b.c === 'REST' ? 'Break time' : `Now: ${cur.b.title}`, `Until ${cur.b.e}`);
    lastBlock.current = id;
  }, [cur]);
  useEffect(() => {
    if (!quitting) return;
    setWait(30);
    const t = setInterval(() => setWait((w) => (w > 0 ? w - 1 : 0)), 1000);
    return () => clearInterval(t);
  }, [quitting]);

  const left = cur ? Math.max(0, Math.round((cur.end.getTime() - now.getTime()) / 1000)) : 0;
  const hh = Math.floor(left / 3600), mm = Math.floor((left % 3600) / 60), ss = left % 60;
  const rest = cur?.b.c === 'REST';

  return (
    <div className={`focus-mode ${away ? 'away' : ''} ${rest ? 'rest' : ''}`} role="dialog" aria-modal="true" aria-label="Absolute focus mode">
      {away && (
        <div className="fm-away">
          <h2>You left. {leaves} time{leaves === 1 ? '' : 's'} so far.</h2>
          <p>Whatever you opened can wait until the break at {cur?.b.e ?? 'the end of this block'}.</p>
          <button onClick={() => setAway(false)}>I’m back. Continue</button>
        </div>
      )}
      <div className="fm-main">
        <small>{rest ? 'Break' : cur ? cur.b.c : 'No block right now'} · {now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</small>
        <h1>{cur ? cur.b.title : 'Nothing scheduled now. Rest, or start the next block early.'}</h1>
        {cur && <div className="fm-clock">{hh > 0 ? `${hh}:` : ''}{String(mm).padStart(2, '0')}:{String(ss).padStart(2, '0')}</div>}
        {cur?.b.do && <ul>{cur.b.do.map((x) => <li key={x}>{x}</li>)}</ul>}
        {cur?.b.link?.href && <a href={cur.b.link.href} target="_blank" rel="noreferrer" className="fm-link">Open {cur.b.link.label}</a>}
        {cur?.next && <p className="fm-next">Next at {cur.next.t}: {cur.next.title}</p>}
        <div className="fm-noise">
          <button className={noise.on === 'brown' ? 'on' : ''} onClick={() => (noise.on === 'brown' ? noise.stop() : noise.start('brown'))}>Brown noise</button>
          <span>Left focus: <b>{leaves}</b></span>
        </div>
      </div>
      {!quitting ? (
        <button className="fm-quit" onClick={() => { setQuitting(true); setTyped(''); }}>quit focus mode</button>
      ) : (
        <div className="fm-quitbox">
          <p>To quit, wait {wait}s and type exactly: <b>{PHRASE}</b></p>
          <input value={typed} onChange={(e) => setTyped(e.target.value)} onPaste={(e) => e.preventDefault()} autoComplete="off" autoCorrect="off" spellCheck={false} aria-label="Type the sentence to quit" />
          <div>
            <button disabled={wait > 0 || typed.trim().toLowerCase() !== PHRASE} onClick={onClose}>Quit</button>
            <button onClick={() => setQuitting(false)}>Never mind, keep studying</button>
          </div>
        </div>
      )}
    </div>
  );
}
