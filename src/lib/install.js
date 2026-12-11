// "Add MELD to your Home Screen" — the platform plumbing behind the nudge.
//
// Android / Chrome fire `beforeinstallprompt`, which we hold on to so the
// nudge can offer a one-tap Add. It can fire before React mounts, so this
// module starts listening as soon as it is imported (from main.jsx).
// iOS has no install API at all: the nudge shows the Share → Add to Home
// Screen steps instead.

const NUDGE_KEY = 'meld_home_nudge_v1';
// Each dismissal snoozes for longer; after the last one it never returns.
const SNOOZE_DAYS = [3, 14];
const DAY_MS = 24 * 60 * 60 * 1000;

let deferredPrompt = null;
const listeners = new Set();
const notify = () => listeners.forEach(fn => fn());

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    // Keep Chrome's own mini-infobar out of the way; our nudge offers it.
    e.preventDefault();
    deferredPrompt = e;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    writeNudge({ ...readNudge(), installed: true });
    notify();
  });
}

export function onInstallChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function canPromptInstall() {
  return !!deferredPrompt;
}

// Shows the browser's own install dialog. Resolves true if the player added it.
export async function promptInstall() {
  const e = deferredPrompt;
  if (!e) return false;
  deferredPrompt = null;
  notify();
  try {
    await e.prompt();
    const { outcome } = await e.userChoice;
    return outcome === 'accepted';
  } catch {
    return false;
  }
}

// Already opened from the Home Screen?
export function isStandalone() {
  if (typeof window === 'undefined') return false;
  return window.matchMedia?.('(display-mode: standalone)').matches
    || window.matchMedia?.('(display-mode: fullscreen)').matches
    || window.navigator.standalone === true;
}

// 'ios' — Safari-style manual steps; 'android' — wait for the install
// event; null — don't nudge (desktop, in-app browsers that can't add).
export function installPlatform() {
  if (typeof navigator === 'undefined') return null;
  const ua = navigator.userAgent || '';
  // Instagram, Facebook, TikTok, Snapchat, LINE etc. open links in their own
  // webviews, which have no way to add to the Home Screen.
  if (/FBAN|FBAV|Instagram|Line\/|Snapchat|TikTok|musical_ly|Twitter|LinkedInApp|GSA\//i.test(ua)) return null;
  const iPadOS = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  if (/iPhone|iPad|iPod/.test(ua) || iPadOS) return 'ios';
  if (/Android/.test(ua)) return 'android';
  return null;
}

function readNudge() {
  try {
    return JSON.parse(localStorage.getItem(NUDGE_KEY)) ?? {};
  } catch {
    return {};
  }
}

function writeNudge(value) {
  try {
    localStorage.setItem(NUDGE_KEY, JSON.stringify(value));
  } catch {
    // Best-effort: without storage the nudge just behaves like a first visit.
  }
}

export function nudgeAllowed(now = Date.now()) {
  const s = readNudge();
  if (s.installed) return false;
  const dismissals = s.dismissals ?? 0;
  if (dismissals > SNOOZE_DAYS.length) return false;
  return !s.until || now >= s.until;
}

export function dismissNudge(now = Date.now()) {
  const s = readNudge();
  const dismissals = (s.dismissals ?? 0) + 1;
  const days = SNOOZE_DAYS[dismissals - 1];
  writeNudge({ ...s, dismissals, until: days ? now + days * DAY_MS : null });
}

export function markInstalled() {
  writeNudge({ ...readNudge(), installed: true });
}

// Shown but ignored: rest until tomorrow without counting as a "not now".
export function snoozeNudge(now = Date.now()) {
  const s = readNudge();
  writeNudge({ ...s, until: Math.max(s.until ?? 0, now + DAY_MS) });
}
