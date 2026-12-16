'use client';
// The IDE frame (VS Code × JetBrains): activity bar on the left, status bar at the bottom, and a dockable terminal
// panel (Ctrl+`) that runs separate commands on the player's own copy of the database from any screen.
import { Database, FolderTree, Moon, PanelBottom, Settings, SquareTerminal, Sun, UserRound, X } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useCourse } from '@/lib/course';
import { levelInfo, type Game } from '@/lib/store';
import { useTheme } from '@/lib/theme';

const Terminal = dynamic(() => import('./sql/Terminal'), { ssr: false, loading: () => <p className="out-empty"><span className="spinner small" /> Starting the terminal…</p> });

export type ActivityId = 'home' | 'reference' | 'terminal' | 'dock' | 'profile' | 'settings';

export function ActivityBar({ active, side, dock, onPick }: { active: ActivityId | null; side: boolean; dock: boolean; onPick: (id: ActivityId) => void }) {
  const theme = useTheme();
  const dark = theme.shown === 'dark';
  const Item = ({ id, label, children, on }: { id: ActivityId; label: string; children: React.ReactNode; on?: boolean }) => (
    <button className={`ab-item ${on ?? active === id ? 'on' : ''}`} onClick={() => onPick(id)} aria-label={label} title={label}>{children}</button>
  );
  return (
    <nav className="activity-bar" aria-label="Activity bar">
      <Item id="home" label="Explorer: chapters"><FolderTree size={22} strokeWidth={1.6} /></Item>
      <Item id="reference" label="Toggle the database reference panel (ER diagram, tables) · Alt+S" on={side}><Database size={22} strokeWidth={1.6} /></Item>
      <Item id="terminal" label="psql terminal (full screen, over the current page)"><SquareTerminal size={22} strokeWidth={1.6} /></Item>
      <Item id="dock" label="Toggle terminal panel (Ctrl+`)" on={dock}><PanelBottom size={22} strokeWidth={1.6} /></Item>
      <span className="ab-spacer" />
      <button className="ab-item" onClick={() => theme.setMode(dark ? 'light' : 'dark')} aria-label={dark ? 'Light theme' : 'Dark theme'} title={dark ? 'Light theme' : 'Dark theme'}>
        {dark ? <Sun size={20} strokeWidth={1.6} /> : <Moon size={20} strokeWidth={1.6} />}
      </button>
      <Item id="profile" label="Profile & badges"><UserRound size={22} strokeWidth={1.6} /></Item>
      <Item id="settings" label="Settings"><Settings size={22} strokeWidth={1.6} /></Item>
    </nav>
  );
}

export function StatusBar({ g, where, onDock }: { g: Game; where: string; onDock: () => void }) {
  const course = useCourse();
  const s = g.state;
  const lv = levelInfo(s.xp);
  const labs = course.chapters.flatMap((c) => c.labs.map((l) => `lab:${c.id}/${l.id}`));
  const solved = labs.filter((k) => s.lessons[k]?.done).length;
  return (
    <footer className="status-bar">
      <span className="sb-item sb-conn" title="PostgreSQL (PGlite) runs in this browser tab"><i className="sb-dot" /> PostgreSQL · university</span>
      <span className="sb-item">{g.profile?.name}</span>
      <span className="sb-item sb-where">{where}</span>
      <span className="sb-spacer" />
      <span className="sb-item" title={`${lv.into}/${lv.span} XP to the next level`}>Lv {lv.level} · {lv.title}</span>
      <span className="sb-item">{s.xp} XP</span>
      <span className="sb-item" title="Day streak">streak {s.streak}</span>
      <span className="sb-item" title="Coins (spend on quiz hints)">coins {s.gems}</span>
      <span className="sb-item">labs {solved}/{labs.length}</span>
      <button className="sb-item sb-btn" onClick={onDock} title="Toggle terminal panel (Ctrl+`)">Terminal</button>
    </footer>
  );
}

export function TerminalDock({ user, onClose }: { user: string; onClose: () => void }) {
  return (
    <section className="term-dock" aria-label="Terminal panel">
      <div className="term-dock-head">
        <span className="tdh-tab on">TERMINAL</span>
        <span className="tdh-tab">psql · university</span>
        <span className="sb-spacer" />
        <span className="muted small">your own copy, saved in this browser</span>
        <button className="icon-btn" onClick={onClose} aria-label="Close the terminal panel" title="Close (Ctrl+`)"><X size={16} /></button>
      </div>
      <Terminal user={user} docked />
    </section>
  );
}
