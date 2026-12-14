'use client';
// Light / dark mode, chosen per device. "system" follows the operating system setting.
// The resolved theme is written to <html data-theme="light|dark">; app/globals.css does the rest.
// THEME_SCRIPT runs in <head> before the page paints, so a dark-mode visitor never sees a white flash.
import { useEffect, useState } from 'react';

export type ThemeMode = 'system' | 'light' | 'dark';
const KEY = 'mq-theme';
const EVENT = 'mq-theme-change';
const BAR = { light: '#eef3f8', dark: '#0b1422' };

export const THEME_SCRIPT = `(function(){try{var m=localStorage.getItem('${KEY}')||'system';var d=m==='dark'||(m==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.dataset.theme=d?'dark':'light';}catch(e){document.documentElement.dataset.theme='light';}})();`;

export function getMode(): ThemeMode {
  try {
    const m = localStorage.getItem(KEY);
    return m === 'light' || m === 'dark' ? m : 'system';
  } catch { return 'system'; }
}

const systemDark = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches;
export const resolve = (m: ThemeMode): 'light' | 'dark' => (m === 'system' ? (systemDark() ? 'dark' : 'light') : m);

function apply(m: ThemeMode) {
  const t = resolve(m);
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BAR[t]);
}

export function setMode(m: ThemeMode) {
  try { if (m === 'system') localStorage.removeItem(KEY); else localStorage.setItem(KEY, m); } catch { /* private mode */ }
  apply(m);
  window.dispatchEvent(new Event(EVENT));
}

/** The chosen mode and the theme actually shown; re-renders on changes from any component or from the OS. */
export function useTheme() {
  const [mode, setState] = useState<ThemeMode>('system');
  const [shown, setShown] = useState<'light' | 'dark'>('light');
  useEffect(() => {
    const sync = () => { const m = getMode(); setState(m); setShown(resolve(m)); apply(m); };
    sync();
    const mq = matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', sync);
    window.addEventListener(EVENT, sync);
    return () => { mq.removeEventListener('change', sync); window.removeEventListener(EVENT, sync); };
  }, []);
  return { mode, shown, setMode };
}
