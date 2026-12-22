import React, { Suspense, useEffect } from 'react';
import { BorderItem } from '../types/game.ts';
import { LeafletMap } from './LeafletMap.tsx';
import { formatCoordinates } from '../utils/geo.ts';

const RevealMap = React.lazy(() => import('./RevealMap.tsx'));

interface MapCanvasProps {
  theme: 'light' | 'dark';
  mode: 'daily' | 'practice';
  border: BorderItem;
  unlockedHints: number;
  lockedCountry: string | null;
  guessedCountries: string[];
  isGameOver: boolean;
  isWon: boolean;
  onNextPractice?: () => void;
}

export const MapCanvas: React.FC<MapCanvasProps> = ({
  theme,
  mode,
  border,
  unlockedHints,
  lockedCountry,
  guessedCountries,
  isGameOver,
  isWon,
  onNextPractice,
}) => {
  // Warm up the lazy WebGL reveal map chunk & OpenFreeMap style in the background
  useEffect(() => {
    if (isGameOver) return;
    const timer = window.setTimeout(() => {
      import('./RevealMap.tsx')
        .then((mod) => mod.prefetchRevealStyle(theme))
        .catch(() => {});
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [isGameOver, theme]);

  return (
    <div className="w-full h-full flex flex-col gap-2.5">
      <div className="relative isolate w-full h-[300px] sm:h-[400px] lg:h-auto lg:flex-1 min-h-[300px] sm:min-h-[400px] lg:min-h-[460px] rounded-lg border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
        {isGameOver ? (
          <Suspense
            fallback={
              <div className="w-full h-full flex items-center justify-center">
                <span className="text-xs text-[var(--muted)]">Loading map…</span>
              </div>
            }
          >
            <RevealMap
              key={`reveal-${mode}-${border.id}`}
              theme={theme}
              border={border}
              unlockedHints={unlockedHints}
              isWon={isWon}
            />
          </Suspense>
        ) : (
          <LeafletMap
            key={`${mode}-${border.id}`}
            theme={theme}
            border={border}
            unlockedHints={unlockedHints}
            lockedCountry={lockedCountry}
            guessedCountries={guessedCountries}
          />
        )}
      </div>

      <div className="flex items-center justify-between gap-4 px-0.5 text-xs text-[var(--muted)]">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#c92a2a]" />
            Coast
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[var(--ink)]" />
            Tripoint
          </span>
        </div>

        {isGameOver ? (
          <span className="font-mono text-[11px]">{formatCoordinates(border.midpoint)}</span>
        ) : mode === 'practice' && onNextPractice ? (
          <button
            type="button"
            onClick={onNextPractice}
            className="text-xs text-[var(--muted)] hover:text-[var(--ink)] transition-colors cursor-pointer"
          >
            New border →
          </button>
        ) : null}
      </div>
    </div>
  );
};
