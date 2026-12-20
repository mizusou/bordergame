import React, { useState, useEffect } from 'react';
import { BorderItem, GameStats, GuessResult } from '../types/game.ts';
import { generateShareText } from '../utils/storage.ts';
import { getTimeUntilMidnight } from '../utils/daily.ts';
import { Share2, Check, ArrowRight } from 'lucide-react';

const Countdown: React.FC = () => {
  const [countdown, setCountdown] = useState(() => getTimeUntilMidnight());

  useEffect(() => {
    const interval = setInterval(() => {
      setCountdown(getTimeUntilMidnight());
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  return (
    <span className="font-mono text-[var(--ink)]">
      {String(countdown.hours).padStart(2, '0')}:
      {String(countdown.minutes).padStart(2, '0')}:
      {String(countdown.seconds).padStart(2, '0')}
    </span>
  );
};

interface ResultsPanelProps {
  border: BorderItem;
  guesses: GuessResult[];
  isWon: boolean;
  isDaily: boolean;
  dayNumber: number;
  stats: GameStats;
  onStartPractice: () => void;
}

export const ResultsPanel: React.FC<ResultsPanelProps> = ({
  border,
  guesses,
  isWon,
  isDaily,
  dayNumber,
  stats,
  onStartPractice,
}) => {
  const [copied, setCopied] = useState<'idle' | 'copied' | 'failed'>('idle');

  const regionDisplay =
    border.countryA.region &&
    border.countryB.region &&
    border.countryA.region !== border.countryB.region
      ? `${border.countryA.region} / ${border.countryB.region}`
      : border.countryA.region || border.countryB.region || border.countryA.continent;

  const handleShare = async () => {
    const text = generateShareText(dayNumber, guesses, isWon);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        setCopied('copied');
        setTimeout(() => setCopied('idle'), 2000);
        return;
      }
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(ok ? 'copied' : 'failed');
      setTimeout(() => setCopied('idle'), 2000);
    } catch {
      setCopied('failed');
      setTimeout(() => setCopied('idle'), 2000);
    }
  };

  const winRate =
    stats.gamesPlayed > 0 ? Math.round((stats.gamesWon / stats.gamesPlayed) * 100) : 0;

  return (
    <div className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 flex flex-col gap-4 animate-fade-in">
      {/* Answer & verdict */}
      <div className="flex flex-col gap-1">
        <span
          className={`text-xs font-medium ${
            isWon ? 'text-emerald-700 dark:text-emerald-400' : 'text-[var(--accent)]'
          }`}
        >
          {isWon ? `Solved in ${guesses.length}/6` : 'Out of guesses'}
        </span>
        <div className="text-xl sm:text-2xl font-semibold tracking-tight text-[var(--ink)] leading-tight">
          {border.countryA.name}
          <span className="text-[var(--muted)] font-normal mx-2">—</span>
          {border.countryB.name}
        </div>
        <div className="text-xs text-[var(--muted)] mt-0.5">
          <span className="font-mono">{Math.round(border.lengthKm).toLocaleString()} km</span>
          <span className="mx-1.5">·</span>
          <span>{regionDisplay}</span>
        </div>
      </div>

      {/* Daily stats row */}
      {isDaily && (
        <div className="grid grid-cols-4 gap-2 border-y border-[var(--border)] py-3 text-center">
          <div>
            <div className="text-base font-semibold font-mono text-[var(--ink)]">
              {stats.gamesPlayed}
            </div>
            <div className="text-[11px] text-[var(--muted)]">Played</div>
          </div>
          <div>
            <div className="text-base font-semibold font-mono text-[var(--ink)]">{winRate}%</div>
            <div className="text-[11px] text-[var(--muted)]">Win</div>
          </div>
          <div>
            <div className="text-base font-semibold font-mono text-[var(--ink)]">
              {stats.currentStreak}
            </div>
            <div className="text-[11px] text-[var(--muted)]">Streak</div>
          </div>
          <div>
            <div className="text-base font-semibold font-mono text-[var(--ink)]">
              {stats.maxStreak}
            </div>
            <div className="text-[11px] text-[var(--muted)]">Best</div>
          </div>
        </div>
      )}

      {/* Actions */}
      <div className="flex gap-2">
        {isDaily && (
          <button
            type="button"
            onClick={handleShare}
            className="flex-1 h-10 rounded-md bg-[var(--ink)] text-[var(--bg)] text-sm font-medium inline-flex items-center justify-center gap-2 hover:opacity-90 transition-opacity cursor-pointer"
          >
            {copied === 'copied' ? (
              <>
                <Check className="w-4 h-4" />
                Copied
              </>
            ) : copied === 'failed' ? (
              'Copy failed'
            ) : (
              <>
                <Share2 className="w-4 h-4" />
                Share
              </>
            )}
          </button>
        )}

        <button
          type="button"
          onClick={onStartPractice}
          className={`${
            isDaily
              ? 'px-4 border border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--surface-muted)]'
              : 'flex-1 bg-[var(--ink)] text-[var(--bg)] hover:opacity-90'
          } h-10 rounded-md text-sm font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer`}
        >
          {isDaily ? 'Practice' : 'Next border'}
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      {/* Countdown (daily only) */}
      {isDaily && (
        <div className="text-xs text-[var(--muted)] text-center">
          Next daily in <Countdown />
        </div>
      )}
    </div>
  );
};
