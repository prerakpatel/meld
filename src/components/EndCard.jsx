import { useEffect, useState } from 'react';
import { PRIMARY_BTN } from './styles';
import emberFlame from '../assets/ember.webp';
import { drawShareCard, cardBlob } from '../lib/shareCard';
import { usePrefersDark } from '../lib/theme';

const MEDAL_NAMES = { '🥇': 'Gold', '🥈': 'Silver', '🥉': 'Bronze', '🏅': 'Medal' };

// Can this browser hand an image file to the OS share sheet?
function canShareFiles() {
  if (typeof navigator === 'undefined' || !navigator.canShare || typeof File === 'undefined') return false;
  try {
    return navigator.canShare({ files: [new File([''], 'x.png', { type: 'image/png' })] });
  } catch {
    return false;
  }
}

export default function EndCard({ won, foundCount, totalWords, score, meldsLeft, stats, emberEarned, shareResult, onShare, onCopy, onClose }) {
  // Draw the share card once per result, ready for the share sheet; it
  // isn't shown on screen. It matches the mode the game is in.
  const dark = usePrefersDark();
  const [card, setCard] = useState(null); // { blob, url }
  useEffect(() => {
    let url = null;
    let cancelled = false;
    drawShareCard(document.createElement('canvas'), shareResult, { dark })
      .then(cardBlob)
      .then(blob => {
        if (cancelled) return;
        url = URL.createObjectURL(blob);
        setCard({ blob, url });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [shareResult, dark]);

  const filesOk = canShareFiles();

  return (
    <>
      <div className="fixed inset-0 bg-scrim backdrop-blur-sm z-50 animate-fade-in" onClick={onClose} />
      <div className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[92%] max-w-[380px] max-h-[94svh] overflow-y-auto pt-6 px-6 pb-6 bg-tile border border-tile-edge rounded-3xl shadow-[0_20px_40px_rgba(0,0,0,0.1),0_1px_3px_rgba(0,0,0,0.05)] text-center animate-flyin-slow z-[100]">
        <button
          className="absolute top-4 right-4 bg-transparent border-none text-[28px] text-muted cursor-pointer w-9 h-9 flex items-center justify-center rounded-full leading-none transition-all duration-200 hover:bg-ring hover:text-ink active:scale-90"
          onClick={onClose}
          aria-label="Close"
        >
          &times;
        </button>
        <h2 className="font-slab text-[30px] font-bold m-0 mb-1 text-ink">{won ? 'Melded ☕' : 'Out of melds'}</h2>
        <p className="text-[14px] text-ink-soft m-0 mb-4">
          {won
            ? meldsLeft === 4 ? 'All five, not a meld wasted.' : `All five found · ${meldsLeft} ${meldsLeft === 1 ? 'meld' : 'melds'} to spare`
            : `Found ${foundCount} of ${totalWords} — the rest are below.`}
        </p>
        {/* One hero spot: the Ember on a flawless day, otherwise the
            medal (or words found on a loss) and the day's sticker. */}
        {emberEarned ? (
          <div
            className="flex flex-col items-center mb-3 animate-flyin-slow"
            style={{ animationDelay: '450ms', animationFillMode: 'both' }}
          >
            <span className="w-12 h-12 rounded-full bg-coral-mist border border-coral-edge flex items-center justify-center">
              <img src={emberFlame} alt="" className="w-8 h-8" />
            </span>
            <span className="text-[11px] tracking-[0.16em] uppercase font-bold text-coral-deep mt-1.5">Ember earned</span>
            <span className="text-[12px] text-muted mt-0.5">Tomorrow&rsquo;s hint is free</span>
          </div>
        ) : (
          <div
            className="flex flex-col items-center mb-3 animate-flyin-slow"
            style={{ animationDelay: '450ms', animationFillMode: 'both' }}
          >
            <span className={`w-12 h-12 rounded-full bg-coral-mist border border-coral-edge flex items-center justify-center ${shareResult.medal ? 'text-[26px]' : 'text-[16px]'} leading-none font-slab font-bold text-ink`}>
              {shareResult.medal ? shareResult.medal.emoji : `${foundCount}/${totalWords}`}
            </span>
            <span className="text-[11px] tracking-[0.16em] uppercase font-bold text-coral-deep mt-1.5">
              {shareResult.medal ? `${MEDAL_NAMES[shareResult.medal.emoji]} · ${shareResult.moves} moves` : 'Words found'}
            </span>
            <span className="text-[12px] text-muted mt-0.5">
              {shareResult.sticker.emoji} {shareResult.sticker.text ?? shareResult.sticker.label}
            </span>
          </div>
        )}
        <p className="text-[13px] text-muted m-0 mb-5">
          <b className="text-ink-soft">{score}</b> pts &middot; streak <b className="text-ink-soft">{stats.currentStreak}</b> &middot; best <b className="text-ink-soft">{stats.longestStreak}</b>
        </p>
        <button className={`${PRIMARY_BTN} text-lg px-6 py-3`} onClick={() => onShare(card?.blob)}>
          {filesOk ? 'Share result' : 'Save card'}
        </button>
        {/* Phones send the card and the text together through the share
            sheet; copying is only offered where that isn't possible. */}
        {!filesOk && (
          <button
            className="mt-3 mx-auto block bg-transparent border-none cursor-pointer text-[13px] font-semibold text-muted underline underline-offset-2 hover:text-ink-soft"
            onClick={onCopy}
          >
            Copy as text
          </button>
        )}
      </div>
    </>
  );
}
