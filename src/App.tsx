import { useState, useEffect, useMemo, useCallback } from 'react';
import confetti from 'canvas-confetti';
import { BorderItem, GuessResult, GameStatus, DailyGameState, GameStats } from './types/game.ts';
import {
  getDailyBorder,
  getRandomPracticeBorder,
  getTodayDateString,
  getMsUntilMidnight,
} from './utils/daily.ts';
import {
  calculateDistanceKm,
  calculateBearingDeg,
  bearingToCardinal,
} from './utils/geo.ts';
import { getGuessedPairMidpoint, loadBorderGeometry } from './utils/neighbors.ts';
import {
  loadDailyState,
  saveDailyState,
  loadGameStats,
  recordGameResult,
  hasSeenTutorial,
  setSeenTutorial,
} from './utils/storage.ts';

import { Header } from './components/Header.tsx';
import { MapCanvas } from './components/MapCanvas.tsx';
import { GuessInput } from './components/GuessInput.tsx';
import { GuessHistory } from './components/GuessHistory.tsx';
import { HintBar } from './components/HintBar.tsx';
import { ResultsPanel } from './components/ResultsPanel.tsx';
import { StatsModal } from './components/StatsModal.tsx';
import { HelpModal } from './components/HelpModal.tsx';

function readInitialTheme(): 'light' | 'dark' {
  try {
    const saved = localStorage.getItem('frontier_theme');
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // Ignore storage errors
  }
  return 'dark';
}

export default function App() {
  const [todayStr, setTodayStr] = useState<string>(() => getTodayDateString());
  const daily = useMemo(() => getDailyBorder(todayStr), [todayStr]);

  const [theme, setTheme] = useState<'light' | 'dark'>(readInitialTheme);

  useEffect(() => {
    try {
      localStorage.setItem('frontier_theme', theme);
    } catch {
      // Ignore storage errors
    }
    const isDark = theme === 'dark';
    const bg = isDark ? '#0e0f11' : '#f6f5f2';
    document.documentElement.classList.toggle('dark', isDark);

    let metaTheme = document.querySelector('meta[name="theme-color"]');
    if (!metaTheme) {
      metaTheme = document.createElement('meta');
      metaTheme.setAttribute('name', 'theme-color');
      document.head.appendChild(metaTheme);
    }
    metaTheme.setAttribute('content', bg);
  }, [theme]);

  const handleToggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const [mode, setMode] = useState<'daily' | 'practice'>('daily');

  const [dailyState, setDailyState] = useState<DailyGameState>(() => {
    const saved = loadDailyState(todayStr);
    if (saved && saved.borderId === daily.border.id) {
      return { ...saved, dayNumber: daily.dayNumber };
    }
    return {
      dateStr: todayStr,
      dayNumber: daily.dayNumber,
      borderId: daily.border.id,
      guesses: [],
      status: 'playing',
      lockedCountry: null,
    };
  });

  const [stats, setStats] = useState<GameStats>(() => loadGameStats());

  const [practiceBorder, setPracticeBorder] = useState<BorderItem>(() =>
    getRandomPracticeBorder(daily.border.id)
  );
  const [practiceGuesses, setPracticeGuesses] = useState<GuessResult[]>([]);
  const [practiceStatus, setPracticeStatus] = useState<GameStatus>('playing');
  const [practiceLockedCountry, setPracticeLockedCountry] = useState<string | null>(null);

  const currentBorder = mode === 'daily' ? daily.border : practiceBorder;
  const currentGuesses = mode === 'daily' ? dailyState.guesses : practiceGuesses;
  const currentStatus = mode === 'daily' ? dailyState.status : practiceStatus;
  const currentLockedCountry =
    mode === 'daily' ? dailyState.lockedCountry : practiceLockedCountry;

  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [isStatsOpen, setIsStatsOpen] = useState(false);

  useEffect(() => {
    if (!hasSeenTutorial()) {
      setIsHelpOpen(true);
      setSeenTutorial(true);
    }
  }, []);

  useEffect(() => {
    saveDailyState(dailyState);
  }, [dailyState]);

  // Prefetch the initial practice border in the background for instant tab switching
  useEffect(() => {
    const id = window.setTimeout(() => {
      loadBorderGeometry(practiceBorder.key).catch(() => {});
    }, 600);
    return () => window.clearTimeout(id);
  }, [practiceBorder.key]);

  // Roll over automatically at midnight Eastern Time using a single scheduled timer
  useEffect(() => {
    const checkRollover = () => {
      const current = getTodayDateString();
      if (current === todayStr) return false;
      setTodayStr(current);
      const nextDaily = getDailyBorder(current);
      const saved = loadDailyState(current);
      if (saved && saved.borderId === nextDaily.border.id) {
        setDailyState({ ...saved, dayNumber: nextDaily.dayNumber });
      } else {
        setDailyState({
          dateStr: current,
          dayNumber: nextDaily.dayNumber,
          borderId: nextDaily.border.id,
          guesses: [],
          status: 'playing',
          lockedCountry: null,
        });
      }
      return true;
    };

    const delayMs = getMsUntilMidnight() + 250;
    const timeoutId = window.setTimeout(checkRollover, delayMs);

    window.addEventListener('focus', checkRollover);
    document.addEventListener('visibilitychange', checkRollover);
    return () => {
      window.clearTimeout(timeoutId);
      window.removeEventListener('focus', checkRollover);
      document.removeEventListener('visibilitychange', checkRollover);
    };
  }, [todayStr]);

  const triggerWinConfetti = useCallback(() => {
    try {
      confetti({
        particleCount: 80,
        spread: 68,
        origin: { y: 0.65 },
        colors: ['#15803d', '#22c55e', '#c92a2a', '#141414', '#e5e7eb'],
        scalar: 0.85,
      });
    } catch {
      // Ignore confetti errors
    }
  }, []);

  const wrongGuessesCount = useMemo(
    () => currentGuesses.filter((g) => !g.isCorrect).length,
    [currentGuesses]
  );

  const handleMakeGuess = useCallback(
    (c1Input: string, c2Input: string) => {
      if (currentStatus !== 'playing') return;

      const nameA = currentBorder.countryA.name;
      const nameB = currentBorder.countryB.name;
      const g1 = c1Input.trim();
      const g2 = c2Input.trim();
      const g1l = g1.toLowerCase();
      const g2l = g2.toLowerCase();
      const aL = nameA.toLowerCase();
      const bL = nameB.toLowerCase();

      const isExact = (g1l === aL && g2l === bL) || (g1l === bL && g2l === aL);

      let halfMatch: 'none' | 'A' | 'B' = 'none';
      let halfMatchCountry: string | undefined;

      if (!isExact) {
        if (g1l === aL || g2l === aL) {
          halfMatch = 'A';
          halfMatchCountry = nameA;
        } else if (g1l === bL || g2l === bL) {
          halfMatch = 'B';
          halfMatchCountry = nameB;
        }
      }

      const guessMidpoint = getGuessedPairMidpoint(g1, g2);
      const distanceKm = calculateDistanceKm(guessMidpoint, currentBorder.midpoint);
      const bearingDeg = calculateBearingDeg(guessMidpoint, currentBorder.midpoint);
      const compassDirection = bearingToCardinal(bearingDeg);

      const newGuess: GuessResult = {
        country1: g1,
        country2: g2,
        isCorrect: isExact,
        halfMatch,
        halfMatchCountry,
        distanceKm,
        bearingDeg,
        compassDirection,
      };

      const nextGuesses = [...currentGuesses, newGuess];
      const isWon = isExact;
      const isLost = !isWon && nextGuesses.length >= 6;
      const nextStatus: GameStatus = isWon ? 'won' : isLost ? 'lost' : 'playing';
      const nextLockedCountry = currentLockedCountry || halfMatchCountry || null;

      if (mode === 'daily') {
        setDailyState((prev) => ({
          ...prev,
          guesses: nextGuesses,
          status: nextStatus,
          lockedCountry: nextLockedCountry,
        }));
        if (isWon || isLost) {
          setStats(recordGameResult(isWon, nextGuesses.length, dailyState.dateStr));
        }
      } else {
        setPracticeGuesses(nextGuesses);
        setPracticeStatus(nextStatus);
        setPracticeLockedCountry(nextLockedCountry);
      }

      if (isWon) {
        triggerWinConfetti();
      }
    },
    [
      currentStatus,
      currentBorder,
      currentGuesses,
      currentLockedCountry,
      mode,
      dailyState.dateStr,
      triggerWinConfetti,
    ]
  );

  const handleStartPractice = useCallback(() => {
    setMode('practice');
    setPracticeBorder((prev) => getRandomPracticeBorder(prev.id));
    setPracticeGuesses([]);
    setPracticeStatus('playing');
    setPracticeLockedCountry(null);
  }, []);

  const alreadyGuessedPairs: Array<[string, string]> = useMemo(
    () => currentGuesses.map((g) => [g.country1, g.country2]),
    [currentGuesses]
  );

  const guessedCountriesList = useMemo(() => {
    const list: string[] = [];
    for (const g of currentGuesses) {
      if (g.isCorrect) {
        list.push(currentBorder.countryA.name, currentBorder.countryB.name);
      } else if (g.halfMatchCountry) {
        list.push(g.halfMatchCountry);
      }
    }
    return Array.from(new Set(list));
  }, [currentGuesses, currentBorder.countryA.name, currentBorder.countryB.name]);

  const handleOpenStats = useCallback(() => {
    setStats(loadGameStats());
    setIsStatsOpen(true);
  }, []);

  return (
    <div className="min-h-dvh bg-[var(--bg)] text-[var(--ink)] transition-colors duration-150">
      <div className="mx-auto w-full max-w-[1280px] min-h-dvh px-4 sm:px-6 lg:px-8 pb-6 sm:pb-8 flex flex-col gap-5">
        <Header
          mode={mode}
          dayNumber={daily.dayNumber}
          theme={theme}
          onToggleTheme={handleToggleTheme}
          onSetMode={setMode}
          onOpenHelp={() => setIsHelpOpen(true)}
          onOpenStats={handleOpenStats}
        />

        <main className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-8 items-start lg:items-stretch">
          {/* Map */}
          <div className="lg:col-span-7 flex flex-col lg:min-h-[540px] lg:max-h-[calc(100dvh-112px)]">
            <MapCanvas
              theme={theme}
              mode={mode}
              border={currentBorder}
              unlockedHints={wrongGuessesCount}
              lockedCountry={currentLockedCountry}
              guessedCountries={guessedCountriesList}
              isGameOver={currentStatus !== 'playing'}
              isWon={currentStatus === 'won'}
              onNextPractice={handleStartPractice}
            />
          </div>

          {/* Controls, history, hints */}
          <div className="lg:col-span-5 flex flex-col gap-5">
            {currentStatus === 'playing' ? (
              <GuessInput
                key={`${mode}-${currentBorder.id}`}
                lockedCountry={currentLockedCountry}
                onMakeGuess={handleMakeGuess}
                disabled={false}
                alreadyGuessedPairs={alreadyGuessedPairs}
              />
            ) : (
              <ResultsPanel
                border={currentBorder}
                guesses={currentGuesses}
                isWon={currentStatus === 'won'}
                isDaily={mode === 'daily'}
                dayNumber={daily.dayNumber}
                stats={stats}
                onStartPractice={handleStartPractice}
              />
            )}

            <GuessHistory guesses={currentGuesses} maxGuesses={6} />

            <HintBar
              border={currentBorder}
              wrongGuessesCount={wrongGuessesCount}
              isGameOver={currentStatus !== 'playing'}
            />
          </div>
        </main>
      </div>

      <StatsModal isOpen={isStatsOpen} onClose={() => setIsStatsOpen(false)} stats={stats} />
      <HelpModal isOpen={isHelpOpen} onClose={() => setIsHelpOpen(false)} />
    </div>
  );
}
