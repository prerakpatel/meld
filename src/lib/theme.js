import { useSyncExternalStore } from 'react';

// MELD follows the phone's own light/dark setting. CSS handles the game
// itself (see index.css); this is for things drawn in JS, like the share
// card, so they match whatever mode the player is in.
const QUERY = '(prefers-color-scheme: dark)';

function media() {
  return typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(QUERY) : null;
}

function subscribe(cb) {
  const m = media();
  if (!m) return () => {};
  m.addEventListener?.('change', cb);
  return () => m.removeEventListener?.('change', cb);
}

export function prefersDark() {
  return !!media()?.matches;
}

export function usePrefersDark() {
  return useSyncExternalStore(subscribe, prefersDark, () => false);
}
