'use client';
import confetti from '@/lib/confetti';
import { AnimatePresence, m, useAnimationControls } from 'framer-motion';
import { useState } from 'react';
import { sfx } from '@/lib/sound';
import { Asset } from './ui';

export type CrateTier = 'common' | 'rare' | 'epic' | 'legendary';
export type Loot = { icon: string; amount: number; label: string; rare?: boolean };

export const TIER_NAME: Record<CrateTier, string> = { common: 'Silver Briefcase', rare: 'Emerald Briefcase', epic: 'Sapphire Briefcase', legendary: 'Gold Briefcase' };
// accent (trim, clasp, glow) per tier: silver, emerald, sapphire and gold
const TIER_COL: Record<CrateTier, string> = { common: '#a9b2c0', rare: '#3f9a72', epic: '#4a76c0', legendary: '#c9962f' };

/** A leather executive briefcase with trim in its tier colour; the top half swings open on its hinge. */
function CrateArt({ tier, open }: { tier: CrateTier; open: boolean }) {
  const c = TIER_COL[tier];
  const id = `case-${tier}`;
  return (
    <svg width="180" height="180" viewBox="0 0 180 180" aria-hidden style={{ overflow: 'visible' }}>
      <defs>
        <linearGradient id={`${id}-body`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2a3550" /><stop offset="1" stopColor="#151c2e" /></linearGradient>
        <linearGradient id={`${id}-lid`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#33405f" /><stop offset="1" stopColor="#1f2940" /></linearGradient>
        <radialGradient id={`${id}-glow`} cx="0.5" cy="0.5" r="0.5"><stop offset="0" stopColor={c} stopOpacity="0.55" /><stop offset="1" stopColor={c} stopOpacity="0" /></radialGradient>
      </defs>
      <ellipse cx="90" cy="170" rx="76" ry="9" fill="#000" opacity="0.45" />
      <circle cx="90" cy="110" r="88" fill={`url(#${id}-glow)`} opacity={open ? 0.9 : 0.35} />
      {open && (
        <m.g initial={{ scale: 0.2, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} style={{ transformBox: 'fill-box', transformOrigin: '50% 100%' }}>
          {[-48, -24, 0, 24, 48].map((a) => (
            <rect key={a} x="86" y="-6" width="8" height="78" rx="4" fill={c} opacity="0.5" transform={`rotate(${a} 90 84)`} />
          ))}
        </m.g>
      )}
      {/* bottom half */}
      <rect x="20" y="96" width="140" height="68" rx="12" fill={`url(#${id}-body)`} stroke={c} strokeOpacity="0.7" strokeWidth="2" />
      <path d="M20 112 H160" stroke={c} strokeOpacity="0.35" strokeWidth="2" />
      {/* corner caps */}
      {[[26, 152], [146, 152]].map(([x, y]) => <rect key={x} x={x} y={y} width="8" height="8" rx="2" fill={c} opacity="0.7" />)}
      {/* stitched band */}
      <path d="M30 140 H150" stroke={c} strokeOpacity="0.45" strokeWidth="1.5" strokeDasharray="4 4" />
      {/* top half (lid) with handle and clasps */}
      <m.g
        style={{ transformBox: 'fill-box', transformOrigin: '50% 100%' }}
        initial={false}
        animate={open ? { scaleY: -0.55, y: -10 } : { scaleY: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 240, damping: 14 }}
      >
        <path d="M70 62 V52 a8 8 0 0 1 8 -8 H102 a8 8 0 0 1 8 8 V62" fill="none" stroke="#0d1322" strokeWidth="9" strokeLinecap="round" />
        <path d="M70 62 V52 a8 8 0 0 1 8 -8 H102 a8 8 0 0 1 8 8 V62" fill="none" stroke={c} strokeOpacity="0.8" strokeWidth="3" strokeLinecap="round" />
        <rect x="20" y="60" width="140" height="38" rx="12" fill={`url(#${id}-lid)`} stroke={c} strokeOpacity="0.7" strokeWidth="2" />
        <rect x="46" y="88" width="16" height="14" rx="3" fill={c} style={{ filter: `drop-shadow(0 0 5px ${c})` }} />
        <rect x="118" y="88" width="16" height="14" rx="3" fill={c} style={{ filter: `drop-shadow(0 0 5px ${c})` }} />
        <rect x="80" y="86" width="20" height="10" rx="3" fill="#0d1322" stroke={c} strokeWidth="1.5" />
      </m.g>
    </svg>
  );
}

export default function Crate({ tier, loot, onOpen }: { tier: CrateTier; loot: Loot[]; onOpen?: () => void }) {
  const [open, setOpen] = useState(false);
  const [flash, setFlash] = useState(false);
  const ctl = useAnimationControls();

  const doOpen = async () => {
    if (open) return;
    sfx.tap();
    await ctl.start({ rotate: [0, -6, 6, -9, 9, -4, 0], scaleX: [1, 1.08, 0.94, 1.12, 0.92, 1.15, 1], scaleY: [1, 0.92, 1.06, 0.88, 1.08, 0.85, 1], transition: { duration: 0.6 } });
    setFlash(true);
    setTimeout(() => setFlash(false), 160);
    setOpen(true);
    sfx.chest();
    try {
      confetti({ particleCount: tier === 'legendary' ? 170 : 90, spread: 85, startVelocity: 40, origin: { y: 0.45 }, colors: [TIER_COL[tier], '#ffffff', '#34d399', '#e8b04b'], disableForReducedMotion: true });
    } catch { /* noop */ }
    onOpen?.();
  };

  return (
    <div className="chest-stage">
      <m.button
        className="chest-btn"
        onClick={doOpen}
        aria-label={open ? TIER_NAME[tier] : `Open the ${TIER_NAME[tier]}`}
        initial={{ y: -280, rotate: 20, scale: 0.5 }}
        animate={{ y: 0, rotate: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 320, damping: 12, delay: 0.25 }}
        whileTap={!open ? { filter: 'brightness(0.9)' } : undefined}
      >
        <m.div animate={ctl}>
          <div className={open ? '' : 'loop-hop'}>
            <CrateArt tier={tier} open={open} />
          </div>
        </m.div>
      </m.button>
      <span className={`chest-label tier-${tier}`}>{TIER_NAME[tier]}</span>
      {!open && (
        <span className="chest-tap loop-pulse">Tap to open</span>
      )}
      {open && (
        <div className="loot">
          {loot.map((l, i) => (
            <m.div
              key={l.label}
              className={`loot-card ${l.rare ? 'rare' : ''}`}
              initial={{ y: -90, scale: 0, rotate: -25, opacity: 0 }}
              animate={{ y: 0, scale: 1, rotate: i % 2 ? 3 : -3, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 340, damping: 13, delay: 0.15 + i * 0.22 }}
              onAnimationStart={() => setTimeout(() => sfx.coin(), 150 + i * 220)}
            >
              <m.span animate={{ rotate: [0, -12, 12, 0] }} transition={{ delay: 0.5 + i * 0.22, duration: 0.5 }}>
                <Asset name={l.icon} size={46} />
              </m.span>
              <b>+{l.amount}</b>
              <small>{l.label}</small>
            </m.div>
          ))}
        </div>
      )}
      <AnimatePresence>{flash && <m.div className="flash" initial={{ opacity: 0.9 }} animate={{ opacity: 0.9 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }} />}</AnimatePresence>
    </div>
  );
}
