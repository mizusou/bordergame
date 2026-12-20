import React, { useEffect } from 'react';
import { GameStats } from '../types/game.ts';
import { X } from 'lucide-react';

interface StatsModalProps {
  isOpen: boolean;
  onClose: () => void;
  stats: GameStats;
}

export const StatsModal: React.FC<StatsModalProps> = ({ isOpen, onClose, stats }) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const winRate =
    stats.gamesPlayed > 0 ? Math.round((stats.gamesWon / stats.gamesPlayed) * 100) : 0;
  const maxCount = Math.max(1, ...Object.values(stats.guessDistribution));

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/45 animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Stats"
    >
      <div
        className="w-full max-w-sm rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5 shadow-xl flex flex-col gap-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-[var(--ink)]">Stats</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 -mr-1 rounded-md text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-muted)] transition-colors cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-4 gap-2 text-center">
          {[
            { label: 'Played', value: stats.gamesPlayed },
            { label: 'Win %', value: `${winRate}%` },
            { label: 'Streak', value: stats.currentStreak },
            { label: 'Best', value: stats.maxStreak },
          ].map((item) => (
            <div key={item.label} className="rounded-md bg-[var(--surface-muted)] py-2.5 px-1">
              <div className="text-lg font-semibold font-mono text-[var(--ink)]">{item.value}</div>
              <div className="text-[11px] text-[var(--muted)]">{item.label}</div>
            </div>
          ))}
        </div>

        <div className="flex flex-col gap-2">
          <div className="text-xs font-medium text-[var(--muted)]">Guess distribution</div>
          <div className="flex flex-col gap-1.5">
            {[1, 2, 3, 4, 5, 6].map((n) => {
              const count = stats.guessDistribution[n] || 0;
              const widthPct = count > 0 ? Math.max(10, (count / maxCount) * 100) : 0;
              return (
                <div key={n} className="flex items-center gap-2 text-xs font-mono">
                  <span className="w-3 text-[var(--muted)] text-right">{n}</span>
                  <div className="flex-1 h-6 rounded-[4px] bg-[var(--surface-muted)] overflow-hidden flex items-center">
                    {count > 0 ? (
                      <div
                        className="h-full bg-[var(--ink)] text-[var(--bg)] flex items-center justify-end px-2 text-[11px] font-medium transition-all"
                        style={{ width: `${widthPct}%` }}
                      >
                        {count}
                      </div>
                    ) : (
                      <span className="px-2 text-[11px] text-[var(--muted)]/60">0</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
