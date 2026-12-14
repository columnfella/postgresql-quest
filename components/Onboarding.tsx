'use client';
// Start screen: pick a username (and an avatar). No password, no account: progress is saved in this browser under the name.
import { m } from 'framer-motion';
import { useEffect, useState } from 'react';
import { AVATARS } from '@/lib/avatars';
import { useCourse } from '@/lib/course';
import { sfx } from '@/lib/sound';
import { NAME_MAX, validateName } from '@/lib/username';
import { Asset, Btn } from './ui';

export default function Onboarding({ register, savedNames }: {
  register: (name: string, avatar: string) => Promise<string | null>;
  savedNames: () => string[];
}) {
  const course = useCourse();
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState<string>(AVATARS[0]);
  const [saved, setSaved] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setAvatar(AVATARS[Math.floor(Math.random() * AVATARS.length)]);
    setSaved(savedNames());
  }, [savedNames]);
  const err = name.trim() ? validateName(name) : null;
  const returning = saved.includes(name.trim().toLowerCase());

  const go = async (n: string) => {
    if (busy || validateName(n)) return;
    setBusy(true);
    await register(n, avatar);
    sfx.complete();
  };

  return (
    <div className="onboard">
      <form className="onboard-card" onSubmit={(e) => { e.preventDefault(); void go(name); }}>
        <m.div className="logo" initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 16 }}>
          <div className="loop-float">
            <Asset name={course.mascot} size={104} alt="" eager />
          </div>
          <h1 className="sc">{course.title}</h1>
          {course.subtitle && <p className="logo-sub">{course.subtitle}</p>}
          <p>{course.tagline}</p>
          <pre className="onboard-psql" aria-hidden>{`psql -d university -U you\nuniversity=# SELECT 'ready' AS status;`}</pre>
        </m.div>

        {saved.length > 0 && (
          <div className="card saved-names">
            <span className="field-label">Continue as</span>
            <div className="saved-list">
              {saved.map((n) => <button type="button" key={n} className="saved-name" onClick={() => void go(n)} disabled={busy}>{n}</button>)}
            </div>
          </div>
        )}

        <m.div className="card" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 220, damping: 20, delay: 0.1 }}>
          <label className="field-label" htmlFor="uname">{saved.length ? 'Or a new username' : 'Choose a username'}</label>
          <input
            id="uname"
            className={`name-input ${err ? 'bad' : ''}`}
            value={name}
            maxLength={NAME_MAX}
            autoComplete="off"
            spellCheck={false}
            placeholder="e.g. query_ninja"
            onChange={(e) => setName(e.target.value.replace(/\s/g, '_'))}
            autoFocus
          />
          <p className={`name-hint ${err ? 'bad' : ''}`}>{err ?? (returning ? 'Welcome back: your saved progress will load.' : '3–16 letters, numbers or _. Your progress is saved in this browser under this name.')}</p>

          <span className="field-label">Pick an avatar</span>
          <div className="avatar-grid" role="radiogroup" aria-label="Avatar">
            {AVATARS.map((a) => (
              <button type="button" key={a} role="radio" aria-checked={avatar === a} className={`avatar-opt ${avatar === a ? 'on' : ''}`} onClick={() => { setAvatar(a); sfx.tap(); }}>
                <Asset name={a} size={48} alt={a.replace(/_3d\.png$/, '').replace(/_/g, ' ')} />
              </button>
            ))}
          </div>

          <Btn type="submit" variant="gold" block disabled={busy || !!err || !name.trim()}>
            {returning ? 'Continue' : 'Start'}
          </Btn>
        </m.div>
      </form>
    </div>
  );
}
