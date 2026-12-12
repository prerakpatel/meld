import { useEffect, useState, useSyncExternalStore } from 'react';
import {
  canPromptInstall, dismissNudge, installPlatform, isStandalone,
  markInstalled, nudgeAllowed, snoozeNudge, onInstallChange, promptInstall,
} from '../lib/install';
import { track } from '../lib/analytics';

const DELAY_MS = 5000;
// Left alone, it tucks itself away so it never sits over the ledger for
// long; it may return on a later day.
const LINGER_MS = 15000;

// iOS share glyph (square with an up arrow), drawn to sit inline with text.
const ShareGlyph = () => (
  <svg width="13" height="15" viewBox="0 0 13 15" fill="none" aria-hidden="true" className="inline-block align-[-2px] mx-0.5">
    <path d="M6.5 9V1.2M6.5 1.2 3.9 3.8M6.5 1.2l2.6 2.6M4.3 6H2.6a1 1 0 0 0-1 1v5.8a1 1 0 0 0 1 1h7.8a1 1 0 0 0 1-1V7a1 1 0 0 0-1-1H8.7" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

// The MELD tile (same drawing as favicon.svg), inline so the wordmark font
// renders and it stays sharp at any size.
const MeldTile = () => (
  <svg viewBox="2 4 59 57" aria-hidden="true" className="shrink-0 block w-[46px] h-[46px] max-[340px]:w-[40px] max-[340px]:h-[40px]">
    <rect x="9" y="13" width="50" height="46" rx="13" style={{ fill: 'var(--color-line)' }} />
    <rect x="4" y="6" width="50" height="46" rx="13" fill="#F8704E" stroke="#1a1a1a" strokeWidth="4" />
    <line x1="29" y1="8" x2="29" y2="50" stroke="#c24d34" strokeWidth="2.5" />
    <text x="29" y="41" textAnchor="middle" fontFamily="'Alfa Slab One','Rockwell','Zilla Slab',serif" fontWeight="900" fontSize="30" fill="#1a1a1a">M</text>
  </svg>
);

const AddGlyph = () => (
  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true" className="inline-block align-[-2px] mx-0.5">
    <rect x="1" y="1" width="12" height="12" rx="3" stroke="currentColor" strokeWidth="1.6" />
    <path d="M7 4.3v5.4M4.3 7h5.4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
  </svg>
);

// A small floating card, in the game's letterpress style, that reminds
// phone players they can keep MELD on their Home Screen. It waits a few
// seconds into a visit, steps aside while a modal is open, never shows once
// MELD runs from the Home Screen, and each "not now" snoozes it for longer.
export default function HomeScreenNudge({ paused }) {
  const [platform] = useState(installPlatform);
  const canPrompt = useSyncExternalStore(onInstallChange, canPromptInstall, () => false);
  const eligible = !!platform && !isStandalone() && nudgeAllowed()
    && (platform === 'ios' || canPrompt);

  const [due, setDue] = useState(false);
  const [closed, setClosed] = useState(false);

  // The delay counts only time spent looking at the board itself.
  useEffect(() => {
    if (!eligible || paused || due) return;
    const t = setTimeout(() => setDue(true), DELAY_MS);
    return () => clearTimeout(t);
  }, [eligible, paused, due]);

  const visible = eligible && due && !paused && !closed;

  useEffect(() => {
    if (!visible) return;
    track('home_nudge_shown', { platform });
    const t = setTimeout(() => { snoozeNudge(); setClosed(true); }, LINGER_MS);
    return () => clearTimeout(t);
  }, [visible, platform]);

  const dismiss = () => {
    dismissNudge();
    setClosed(true);
    track('home_nudge_dismissed', { platform });
  };

  const add = async () => {
    const accepted = await promptInstall();
    track('home_nudge_add', { platform, accepted });
    if (accepted) markInstalled(); else dismissNudge();
    setClosed(true);
  };

  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-label="Add MELD to your Home Screen"
      className="fixed left-1/2 -translate-x-1/2 w-[calc(100%-24px)] max-w-[400px] z-40 animate-flyin-slow"
      style={{ bottom: 'calc(12px + env(safe-area-inset-bottom))' }}
    >
      <div className="flex items-center gap-3 max-[340px]:gap-2 bg-tile border-2 border-line rounded-2xl pl-3 pr-1.5 py-2.5 shadow-[3px_4px_0_var(--color-line)]">
        <MeldTile />

        <div className="min-w-0 flex-1">
          <p className="font-slab text-[15px] max-[340px]:text-[14px] font-bold leading-tight text-charcoal m-0">
            Add MELD as an app
          </p>
          {platform === 'ios' ? (
            <p className="text-[12px] leading-snug text-ink-soft m-0 mt-1">
              <span className="whitespace-nowrap"><ShareGlyph /><b className="text-ink">Share</b></span> <span className="text-muted">›</span> <span className="whitespace-nowrap"><AddGlyph /><b className="text-ink">Add to Home Screen</b></span>
            </p>
          ) : (
            <p className="text-[12px] leading-snug text-ink-soft m-0 mt-1">
              One tap to today’s puzzle.
            </p>
          )}
        </div>

        {platform !== 'ios' && (
          <button
            className="shrink-0 font-slab font-bold text-[15px] text-on-coral bg-coral rounded-lg border-2 border-line px-3.5 max-[340px]:px-3 py-1 shadow-[2px_3px_0_var(--color-line)] transition-[transform,box-shadow] duration-100 active:translate-x-[2px] active:translate-y-[3px] active:shadow-none cursor-pointer"
            onClick={add}
          >
            Add
          </button>
        )}

        <button
          className="shrink-0 -ml-1 w-8 max-[340px]:w-7 h-8 flex items-center justify-center rounded-full bg-transparent border-none text-[22px] leading-none text-muted cursor-pointer hover:text-ink active:scale-90"
          onClick={dismiss}
          aria-label="Not now"
        >
          &times;
        </button>
      </div>
    </div>
  );
}
