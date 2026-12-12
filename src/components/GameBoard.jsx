import { useState, useEffect, useMemo } from 'react';
import { loadGameState, saveGameState, loadStats, recordResult, shouldGreetTheme, hasEmberToday, consumeEmber, shouldRemindEmber } from '../lib/storage';
import { track } from '../lib/analytics';
import Header from './Header';
import MeldConsole from './MeldConsole';
import TileGrid from './TileGrid';
import TodaysFive from './TodaysFive';
import EndCard from './EndCard';
import { LightbulbIcon } from './icons';
import emberFlame from '../assets/ember.webp';
import { PRIMARY_BTN, SECONDARY_BTN } from './styles';
import { shareTextFor, summarizeRound } from '../lib/shareCard';

const START_MELDS = 4;
const PTS_PER_WORD = 20;
const PTS_KEYSTONE = 15;
const HINT_COST = 1;

const SHARE_URL = 'https://meld.bythesquare.app';

// Mobile browsers open the OS share sheet; desktop ones mostly don't, and
// fall back to the clipboard.
function canNativeShare() {
  return typeof navigator !== 'undefined' && typeof navigator.share === 'function';
}

// One full game of MELD. Remounted (via key) when the puzzle changes —
// entering/leaving practice or dealing a new practice puzzle.
// `ephemeral` games never save progress or touch the streak.
export default function GameBoard({ puzzle, now, ephemeral, practice, mountToast, onHelp, onWordmarkTap, onNewPractice, onEndCardChange }) {
  const saved = useMemo(
    () => (ephemeral ? null : loadGameState(puzzle.day)),
    [puzzle, ephemeral],
  );
  const [stats, setStats] = useState(() => loadStats());
  // Play the theme's settle-in shimmer only on the first view of a new day.
  const [themeShimmer] = useState(() => !ephemeral && !!puzzle.theme && shouldGreetTheme(puzzle.day));
  // The Ember: earned by a flawless day, it makes today's hint free.
  const [emberAvailable, setEmberAvailable] = useState(() => !ephemeral && hasEmberToday(now));

  // Derived puzzle state
  const { validWords, wordOrder, totalWords } = useMemo(() => {
    const validWords = {};
    const wordOrder = [];

    puzzle.words.forEach(o => {
      const k = o.a + "+" + o.b;
      validWords[k] = { word: o.w, key: !!o.key, def: o.d };
      wordOrder.push(k);
    });

    return { validWords, wordOrder, totalWords: wordOrder.length };
  }, [puzzle]);

  // An arrangement is a "giveaway" if an unfound word's two chunks sit
  // horizontally adjacent (either order) on the 4x2 board.
  const intendedPairs = useMemo(
    () => new Set(puzzle.words.flatMap(o => [o.a + '+' + o.b, o.b + '+' + o.a])),
    [puzzle],
  );
  const hasGiveaway = (arr, foundList) => {
    const foundChunks = new Set(
      puzzle.words.filter(o => foundList.includes(o.a + '+' + o.b)).flatMap(o => [o.a, o.b]),
    );
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 3; col++) {
        const x = arr[row * 4 + col];
        const y = arr[row * 4 + col + 1];
        if (intendedPairs.has(x + '+' + y) && !(foundChunks.has(x) && foundChunks.has(y))) return true;
      }
    }
    return false;
  };

  // Game state (restored from the device if today's game is in progress)
  const [slots, setSlots] = useState([null, null]);
  // Tile arrangement: shuffleable, remembered across reloads. The day's
  // starting layout is seeded by the day number (same for everyone) and,
  // like every shuffle, avoids giveaway adjacencies.
  const [order, setOrder] = useState(() => {
    const savedOrder = saved?.order;
    if (Array.isArray(savedOrder)
      && savedOrder.length === puzzle.pool.length
      && puzzle.pool.every(c => savedOrder.includes(c))) {
      return savedOrder;
    }
    let seed = puzzle.day * 2654435761 % 2147483647;
    const rand = () => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    };
    let arr = puzzle.pool;
    for (let tries = 0; tries < 60; tries++) {
      const next = [...puzzle.pool];
      for (let i = next.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [next[i], next[j]] = [next[j], next[i]];
      }
      arr = next;
      if (!hasGiveaway(arr, saved?.found ?? [])) break;
    }
    return arr;
  });
  const [found, setFound] = useState(() => saved?.found ?? []);
  const [melds, setMelds] = useState(() => saved?.melds ?? START_MELDS);
  const [score, setScore] = useState(() => saved?.score ?? 0);
  const [over, setOver] = useState(() => saved?.over ?? false);
  const [showEndCard, setShowEndCard] = useState(false);
  // Lets the app keep floating extras (the Home Screen nudge) off the result.
  useEffect(() => { onEndCardChange?.(showEndCard); }, [showEndCard, onEndCardChange]);
  const [revealed, setRevealed] = useState(() => saved?.revealed ?? []);

  // UI state
  const [toast, setToast] = useState({ show: false, msg: '', type: '' });
  const [flashChunks, setFlashChunks] = useState([]);
  const [shaking, setShaking] = useState(false);
  const [celebrating, setCelebrating] = useState(false);

  // Hints: [{ key, clue }] — a crossword-style definition of an unfound
  // word. The active clue sits in the meld console; the word's ledger seat
  // glows until it's solved.
  const [hints, setHints] = useState(() => saved?.hints ?? []);
  const activeHint = hints.find(h => !found.includes(h.key)) ?? null;

  // The round's anonymous play-by-play, for the share card: one entry per
  // event, never a word. ['w', isKeystone, ts] word found · ['x', 0, ts]
  // miss · ['h', 0, ts] paid hint · ['f', 0, ts] free (Ember) hint.
  // Games saved before this existed have no log (null); the share then
  // falls back to counts.
  const [log, setLog] = useState(() => saved ? (saved.log ?? null) : []);
  const logEvent = (type, isKey = false) =>
    setLog(l => (l ? [...l, [type, isKey ? 1 : 0, Date.now()]] : l));

  // Every meaningful change is saved immediately, so closing the tab or
  // refreshing resumes the same game (and can't be used to retry a bad day).
  useEffect(() => {
    if (ephemeral) return;
    saveGameState({ day: puzzle.day, found, melds, score, over, revealed, hints, order, log });
  }, [puzzle, ephemeral, found, melds, score, over, revealed, hints, order, log]);

  const showToast = (msg, type = '') => {
    setToast({ show: true, msg, type });
    setTimeout(() => setToast(t => ({ ...t, show: false })), 1600);
  };

  // Announce mode switches (entering/leaving practice) once on mount.
  useEffect(() => {
    if (mountToast) showToast(mountToast);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Remind about a glowing Ember on the first open of the day. The
  // once-per-day check runs inside the timeout so an unmounted (cancelled)
  // reminder never burns the day's one showing.
  useEffect(() => {
    if (ephemeral || over || !emberAvailable) return;
    const t = setTimeout(() => {
      if (shouldRemindEmber(puzzle.day)) showToast('Your Ember is glowing — today’s hint is free.');
    }, 700);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handlePick = (chunk) => {
    if (over) return;
    if (slots.some(s => s && s.txt === chunk)) return;

    const openIdx = slots.indexOf(null);
    if (openIdx < 0) return;

    const newSlots = [...slots];
    newSlots[openIdx] = { txt: chunk };
    setSlots(newSlots);
  };

  // Free re-arrangement: reveals nothing, just fresh adjacencies for the
  // eye. Redraws until no unfound word's chunks land side by side.
  const handleShuffle = () => {
    if (over) return;
    setOrder(o => {
      let next = o;
      for (let tries = 0; tries < 60; tries++) {
        const candidate = [...o];
        for (let i = candidate.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [candidate[i], candidate[j]] = [candidate[j], candidate[i]];
        }
        next = candidate;
        if (!hasGiveaway(candidate, found)) break;
      }
      return next;
    });
  };

  const handlePull = (slotIndex) => {
    if (over) return;
    const newSlots = [...slots];
    newSlots[slotIndex] = null;
    setSlots(newSlots);
  };

  const handleClear = () => {
    if (over) return;
    setSlots([null, null]);
  };

  const handleMeld = () => {
    if (over || !slots[0] || !slots[1]) return;

    const joined = slots[0].txt + slots[1].txt;
    // Accept the intended pair — or any other split that spells one of
    // today's words, so the player is never punished for being right.
    const exact = slots[0].txt + '+' + slots[1].txt;
    const k = validWords[exact] ? exact : wordOrder.find(w => validWords[w].word === joined);
    setSlots([null, null]);

    if (k && !found.includes(k)) {
      // Correct meld
      const newFound = [...found, k];
      setFound(newFound);
      logEvent('w', validWords[k].key);

      const pts = PTS_PER_WORD + (validWords[k].key ? PTS_KEYSTONE : 0) + melds;
      setScore(s => s + pts);

      setFlashChunks([slots[0].txt, slots[1].txt]);
      setTimeout(() => setFlashChunks([]), 500);

      showToast(`+${pts}  ${validWords[k].word} ✓`, 'good');

      if (newFound.length === totalWords) {
        setOver(true); // lock input immediately; the card follows the wave
        setCelebrating(true);
        setTimeout(() => setCelebrating(false), 1200);
        setTimeout(() => endGame(true, newFound), 1100);
      }
    } else if (k) {
      showToast('Already melded that.');
    } else if (puzzle.ok?.includes(joined)) {
      // A real word, just not one of today's five — honesty costs nothing
      showToast(`${joined} is a word — but not one of today's five.`);
    } else {
      // Wrong meld
      const newMelds = melds - 1;
      setMelds(newMelds);
      logEvent('x');
      setShaking(true);
      setTimeout(() => setShaking(false), 400);
      showToast('Not a word — meld spent.', 'err');

      if (newMelds <= 0) {
        setOver(true); // lock input immediately; the card follows the shake
        setTimeout(() => endGame(false, found), 500);
      }
    }
  };

  // A hint is a crossword-style clue: the definition of one unfound word
  // (falling back to its starting chunk when no definition exists). It stays
  // visible in the console until the word is solved. One clue at a time.
  const handleHint = () => {
    if (over) return;
    const rem = wordOrder.filter(k => !found.includes(k));
    if (!rem.length) return;

    if (activeHint) {
      showToast('Solve your current clue first — its seat is glowing.');
      return;
    }

    // The Ember pays for the hint instead of a meld.
    if (!emberAvailable && melds <= HINT_COST) {
      showToast('Not enough melds to hint.', 'err');
      return;
    }

    // Hint plain words first; the keystone stays the day's payoff and is
    // only hinted when it's the last word left.
    const unhinted = rem.filter(k => !hints.some(h => h.key === k));
    const target = unhinted.find(k => !validWords[k].key) ?? unhinted[0];
    const w = validWords[target];
    const clue = w.def ?? `starts with “${target.split('+')[0]}”`;

    setHints(h => [...h, { key: target, clue }]);
    logEvent(emberAvailable ? 'f' : 'h');
    if (emberAvailable) {
      setEmberAvailable(false);
      consumeEmber(now);
      showToast('Ember spent — this clue was free. 🔥');
    } else {
      setMelds(melds - HINT_COST);
      showToast('Clue revealed — 1 meld spent.');
    }
    if (!ephemeral) track('hint_used', { day: puzzle.day, ember: emberAvailable });
  };

  const endGame = (won, currentFound) => {
    setOver(true);
    setShowEndCard(true);
    setRevealed(wordOrder.filter(k => !currentFound.includes(k)));
    if (!ephemeral) {
      // `stats` still holds pre-game numbers here, so gamesPlayed === 0
      // means this device just finished its very first game.
      track('game_finished', {
        result: won ? 'won' : 'lost',
        day: puzzle.day,
        melds_left: won ? melds : 0,
        hints_used: hints.length,
        player: stats.gamesPlayed === 0 ? 'new' : 'returning',
      });
      setStats(recordResult(won, won && melds === START_MELDS, now));
    }
  };

  // What the share card and share text are made of. Spoiler-free by
  // construction: counts and flags only, never a word.
  const shareResult = useMemo(() => summarizeRound({
    day: puzzle.day,
    now,
    log,
    foundCount: found.length,
    totalWords,
    meldsLeft: melds,
    totalMelds: START_MELDS,
    hintsUsed: hints.length,
    keystoneFound: found.some(k => validWords[k].key),
    streak: stats.currentStreak,
  }), [puzzle, now, log, found, totalWords, melds, hints, validWords, stats]);

  const shareText = useMemo(() => shareTextFor(shareResult), [shareResult]);

  // Pasting plain text can't unfurl a preview, so the copied version carries
  // the link as a last line; the native share sheet passes it separately.
  const copyResult = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(`${shareText}\n${SHARE_URL}`)
        .then(() => {
          showToast('Copied!', 'good');
          if (!ephemeral) track('share', { method: 'copy', day: puzzle.day });
        })
        .catch(() => showToast('Copy failed', 'err'));
    } else {
      showToast('Copy not supported on this browser', 'err');
    }
  };

  // Desktop (and anything without file sharing): save the card as a PNG.
  const saveCard = (blob) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `meld-${puzzle.day}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    showToast('Card saved', 'good');
    if (!ephemeral) track('share', { method: 'save', day: puzzle.day });
  };

  // The OS share sheet with the card image attached — post it to Instagram,
  // drop it in a group chat, or Save Image. Where files can't be shared
  // (most desktops), the card is saved instead; with no card yet, the text
  // goes through the share sheet or the clipboard.
  const shareCard = async (blob) => {
    const file = blob && new File([blob], `meld-${puzzle.day}.png`, { type: 'image/png' });
    const withFile = file && navigator.canShare?.({ files: [file] });
    if (!withFile && blob) return saveCard(blob);
    if (!withFile && !canNativeShare()) return copyResult();
    try {
      await navigator.share(withFile
        // No link alongside the card: Messages and WhatsApp would turn it into
        // a second, link-preview image. The card itself carries the address.
        ? { files: [file], text: shareText }
        : { text: shareText, url: SHARE_URL });
      if (!ephemeral) track('share', { method: withFile ? 'image' : 'native', day: puzzle.day });
    } catch (err) {
      // Dismissing the sheet isn't a failure worth reporting.
      if (err?.name === 'AbortError') return;
      if (blob) saveCard(blob); else copyResult();
    }
  };

  return (
    <>
      <div
        className="h-full w-full max-w-[430px] mx-auto flex flex-col px-[18px]"
        style={{
          paddingTop: 'calc(10px + env(safe-area-inset-top))',
          paddingBottom: 'calc(10px + env(safe-area-inset-bottom))',
        }}
      >
        <Header
          meldsLeft={melds}
          totalMelds={START_MELDS}
          score={score}
          dayNumber={puzzle.day}
          theme={puzzle.theme}
          themeShimmer={themeShimmer}
          practice={practice}
          ember={emberAvailable && !over}
          onHelp={onHelp}
          onWordmarkTap={onWordmarkTap}
        />

        {/* Leftover height splits 1:2 above/below the play block (the console
            rides high, near the header), and the block's own rhythm scales
            with the viewport via --gap-y. */}
        <div className="flex-1 min-h-2.5" />
        <div className="flex flex-col gap-(--gap-y)">
          <MeldConsole
            slots={slots}
            clue={over ? null : activeHint?.clue}
            onPull={handlePull}
            onMeld={handleMeld}
            disabled={over || !slots[0] || !slots[1]}
            shaking={shaking}
          />

          <TileGrid
            tiles={order}
            selectedChunks={slots.filter(Boolean).map(s => s.txt)}
            flashChunks={flashChunks}
            over={over}
            celebrate={celebrating}
            onPick={handlePick}
          />

          <div className="flex gap-2 justify-center mt-1.5">
            {!over ? (
              <>
                <button className={`${SECONDARY_BTN} px-3.5 flex items-center`} onClick={handleShuffle}>
                  <span className="material-symbols-rounded text-[15px] leading-none mr-1" aria-hidden="true">shuffle</span>
                  Shuffle
                </button>
                <button className={`${SECONDARY_BTN} px-3.5 text-coral-deep border-[#e3c4be] bg-[#fdf5f3] flex items-center`} onClick={handleHint}>
                  <LightbulbIcon /> {emberAvailable ? (
                    <>Hint — free <img src={emberFlame} alt="" className="w-[15px] h-[15px] ml-1" /></>
                  ) : 'Hint (-1 meld)'}
                </button>
                <button className={`${SECONDARY_BTN} px-3.5`} onClick={handleClear}>
                  Clear
                </button>
              </>
            ) : (
              <>
                <button className={`${PRIMARY_BTN} px-6 py-2.5 text-[15px] max-w-[220px]`} onClick={() => setShowEndCard(true)}>
                  Show result
                </button>
                {practice && (
                  <button className={SECONDARY_BTN} onClick={onNewPractice}>
                    New puzzle
                  </button>
                )}
              </>
            )}
          </div>
        </div>
        <div className="flex-[2] min-h-2.5" />

        <TodaysFive
          wordOrder={wordOrder}
          validWords={validWords}
          found={found}
          revealed={revealed}
          hintedKeys={hints.map(h => h.key)}
          onSeatTap={(isKey) => showToast(isKey
            ? 'The keystone’s seat — find it for a bonus.'
            : 'One of today’s five lives here — meld it to fill the seat.')}
        />
      </div>

      {showEndCard && (
        <EndCard
          won={found.length === totalWords}
          foundCount={found.length}
          totalWords={totalWords}
          score={score}
          meldsLeft={melds}
          stats={stats}
          emberEarned={!ephemeral && found.length === totalWords && melds === START_MELDS}
          shareResult={shareResult}
          onShare={shareCard}
          onCopy={copyResult}
          onClose={() => setShowEndCard(false)}
        />
      )}

      <div
        className={`fixed left-1/2 -translate-x-1/2 text-white text-sm font-semibold px-6 py-3 rounded-xl transition-all duration-200 z-[90] ${toast.show ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-3 pointer-events-none'} ${toast.type === 'err' ? 'bg-err' : toast.type === 'good' ? 'bg-moss-deep' : 'bg-charcoal'}`}
        style={{ top: 'calc(64px + env(safe-area-inset-top))' }}
      >
        {toast.msg}
      </div>
    </>
  );
}
