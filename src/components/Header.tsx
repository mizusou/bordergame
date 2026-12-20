import React from 'react';
import { Sun, Moon, BarChart2, HelpCircle } from 'lucide-react';

interface HeaderProps {
  mode: 'daily' | 'practice';
  dayNumber: number;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onSetMode: (mode: 'daily' | 'practice') => void;
  onOpenHelp: () => void;
  onOpenStats: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  mode,
  dayNumber,
  theme,
  onToggleTheme,
  onSetMode,
  onOpenHelp,
  onOpenStats,
}) => {
  return (
    <header className="w-full flex items-center justify-between gap-3 h-14 border-b border-[var(--border)] shrink-0">
      <div className="flex items-center gap-2.5 sm:gap-4 min-w-0">
        <span className="text-[15px] sm:text-base font-semibold tracking-tight text-[var(--ink)] select-none">
          Frontier
        </span>

        <div
          role="tablist"
          aria-label="Game mode"
          className="flex items-center rounded-md border border-[var(--border)] bg-[var(--surface-muted)] p-0.5 text-xs font-medium"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'daily'}
            onClick={() => onSetMode('daily')}
            className={`px-2.5 py-1 rounded-[4px] transition-colors cursor-pointer whitespace-nowrap ${
              mode === 'daily'
                ? 'bg-[var(--surface)] text-[var(--ink)] shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                : 'text-[var(--muted)] hover:text-[var(--ink)]'
            }`}
          >
            Daily <span className="font-mono text-[11px] opacity-70">#{dayNumber}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'practice'}
            onClick={() => onSetMode('practice')}
            className={`px-2.5 py-1 rounded-[4px] transition-colors cursor-pointer ${
              mode === 'practice'
                ? 'bg-[var(--surface)] text-[var(--ink)] shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                : 'text-[var(--muted)] hover:text-[var(--ink)]'
            }`}
          >
            Practice
          </button>
        </div>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={onOpenStats}
          className="p-2 rounded-md text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-muted)] transition-colors cursor-pointer"
          aria-label="Stats"
          title="Stats"
        >
          <BarChart2 className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={onOpenHelp}
          className="p-2 rounded-md text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-muted)] transition-colors cursor-pointer"
          aria-label="How to play"
          title="How to play"
        >
          <HelpCircle className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={onToggleTheme}
          className="p-2 rounded-md text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-muted)] transition-colors cursor-pointer"
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
        >
          {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </div>
    </header>
  );
};
