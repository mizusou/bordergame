import React from 'react';
import { GuessResult } from '../types/game.ts';
import { Check, ArrowUp } from 'lucide-react';

interface GuessHistoryProps {
  guesses: GuessResult[];
  maxGuesses?: number;
}

export const GuessHistory: React.FC<GuessHistoryProps> = ({
  guesses,
  maxGuesses = 6,
}) => {
  const slots = Array.from({ length: maxGuesses }, (_, i) => guesses[i] || null);

  return (
    <div className="w-full flex flex-col gap-1.5">
      {slots.map((guess, index) => {
        if (!guess) {
          return (
            <div
              key={`empty-${index}`}
              className="h-11 px-3 rounded-md border border-[var(--border)]/70 flex items-center text-xs font-mono text-[var(--muted)]/50 select-none"
            >
              {index + 1}
            </div>
          );
        }

        const {
          country1,
          country2,
          isCorrect,
          halfMatchCountry,
          distanceKm,
          bearingDeg,
          compassDirection,
        } = guess;

        const isC1Half = Boolean(
          halfMatchCountry && country1.toLowerCase() === halfMatchCountry.toLowerCase()
        );
        const isC2Half = Boolean(
          halfMatchCountry && country2.toLowerCase() === halfMatchCountry.toLowerCase()
        );

        return (
          <div
            key={`guess-${index}`}
            className={`min-h-11 px-3 py-2 rounded-md border flex items-center justify-between gap-3 animate-fade-in ${
              isCorrect
                ? 'border-emerald-700 bg-emerald-700 text-white'
                : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink)]'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className={`font-mono text-xs shrink-0 ${
                  isCorrect ? 'text-white/75' : 'text-[var(--muted)]'
                }`}
              >
                {index + 1}
              </span>
              <div className="text-sm font-medium truncate">
                <span
                  className={
                    !isCorrect && isC1Half
                      ? 'text-emerald-700 dark:text-emerald-400 underline underline-offset-2 decoration-1'
                      : ''
                  }
                >
                  {country1}
                </span>
                <span className={isCorrect ? 'text-white/60 mx-1.5' : 'text-[var(--muted)] mx-1.5'}>
                  —
                </span>
                <span
                  className={
                    !isCorrect && isC2Half
                      ? 'text-emerald-700 dark:text-emerald-400 underline underline-offset-2 decoration-1'
                      : ''
                  }
                >
                  {country2}
                </span>
              </div>
            </div>

            {isCorrect ? (
              <Check className="w-4 h-4 shrink-0" strokeWidth={2.5} aria-label="Correct" />
            ) : (
              <div className="flex items-center gap-2 shrink-0 font-mono text-xs">
                <span className="text-[var(--ink)]">{distanceKm.toLocaleString()} km</span>
                <span
                  className="inline-flex items-center gap-0.5 text-[var(--accent)] min-w-[2.75rem] justify-end"
                  title={`${bearingDeg}° ${compassDirection}`}
                >
                  <ArrowUp
                    className="w-3 h-3 shrink-0"
                    strokeWidth={2.5}
                    style={{ transform: `rotate(${bearingDeg}deg)` }}
                  />
                  <span>{compassDirection}</span>
                </span>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
