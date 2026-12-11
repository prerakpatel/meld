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
  // Safari 26 tucks Share inside its ⋯ menu; older Safari and Chrome/Firefox
  // on iOS show the Share button directly.
  const [moreMenu] = useState(() => {
    const ua = navigator.userAgent;
    const v = Number(/Version\/(\d+)/.exec(ua)?.[1] ?? 0);
    return !/CriOS|FxiOS|EdgiOS/.test(ua) && v >= 26;
  });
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
      <div className="relative flex items-center gap-2.5 bg-tile border-2 border-charcoal rounded-2xl pl-2.5 pr-8 py-2 shadow-[3px_4px_0_#1a1a1a]">
        <img src="/apple-touch-icon.png" alt="" className="w-9 h-9 rounded-[9px] shrink-0 border border-tile-edge" />

        <div className="min-w-0 flex-1">
          <p className="font-slab text-[15px] font-bold leading-tight whitespace-nowrap text-charcoal m-0">
            {platform === 'ios' ? 'Add MELD to Home Screen' : 'Play MELD like an app'}
          </p>
          {platform === 'ios' ? (
            <p className="text-[11.5px] leading-snug text-ink-soft m-0">
              Tap {moreMenu && <><b className="text-ink">⋯</b> › </>}<ShareGlyph /><b className="text-ink">Share</b> › <AddGlyph /><b className="text-ink">Add to Home Screen</b>
            </p>
          ) : (
            <p className="text-[11.5px] leading-snug text-ink-soft m-0">
              A new puzzle daily, one tap away.
            </p>
          )}
        </div>

        {platform !== 'ios' && (
          <button
            className="shrink-0 font-slab font-bold text-[15px] text-charcoal bg-coral rounded-lg border-2 border-charcoal px-3 py-0.5 shadow-[2px_3px_0_#1a1a1a] transition-[transform,box-shadow] duration-100 active:translate-x-[2px] active:translate-y-[3px] active:shadow-none cursor-pointer"
            onClick={add}
          >
            Add
          </button>
        )}

        <button
          className="absolute top-0.5 right-0.5 w-8 h-8 flex items-center justify-center rounded-full bg-transparent border-none text-[22px] leading-none text-muted cursor-pointer hover:text-ink active:scale-90"
          onClick={dismiss}
          aria-label="Not now"
        >
          &times;
        </button>
      </div>
    </div>
  );
}
