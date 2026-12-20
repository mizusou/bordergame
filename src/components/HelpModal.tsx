import React, { useEffect } from 'react';
import { X } from 'lucide-react';

interface HelpModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const HelpModal: React.FC<HelpModalProps> = ({ isOpen, onClose }) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/45 animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="How to play"
    >
      <div
        className="w-full max-w-sm rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5 shadow-xl flex flex-col gap-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-[var(--ink)]">How to play</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 -mr-1 rounded-md text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-muted)] transition-colors cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Minimal border diagram matching map styling */}
        <div className="rounded-md border border-[var(--border)] bg-[var(--surface-muted)] p-3">
          <svg
            viewBox="0 0 300 100"
            className="w-full h-24 text-[var(--ink)] select-none"
            aria-hidden="true"
          >
            <line x1="0" y1="50" x2="300" y2="50" stroke="currentColor" strokeWidth="0.5" strokeDasharray="3 3" opacity="0.2" />
            <line x1="150" y1="0" x2="150" y2="100" stroke="currentColor" strokeWidth="0.5" strokeDasharray="3 3" opacity="0.2" />

            <text x="16" y="18" fontSize="9" fontWeight="600" fill="currentColor" opacity="0.5" fontFamily="JetBrains Mono, monospace">
              N ↑
            </text>

            <text x="95" y="28" fontSize="10" fontWeight="500" fill="currentColor" opacity="0.65" textAnchor="middle">
              Country A
            </text>
            <text x="210" y="80" fontSize="10" fontWeight="500" fill="currentColor" opacity="0.65" textAnchor="middle">
              Country B
            </text>

            <path
              d="M 42 64 C 82 26, 140 74, 196 36 C 224 18, 244 58, 260 50"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
            />

            <circle cx="42" cy="64" r="5" fill="#c92a2a" />
            <text x="42" y="84" fontSize="9" fill="#c92a2a" textAnchor="middle">
              Coast
            </text>

            <circle cx="260" cy="50" r="5" fill="currentColor" />
            <text x="260" y="70" fontSize="9" fill="currentColor" opacity="0.7" textAnchor="middle">
              Tripoint
            </text>
          </svg>
        </div>

        <ul className="flex flex-col gap-2 text-sm text-[var(--muted)] leading-relaxed">
          <li>
            Name the two countries sharing this border in <span className="text-[var(--ink)] font-medium">6 guesses</span>.
          </li>
          <li>
            Getting one country right locks it in and shows which side it’s on.
          </li>
          <li>
            Each miss gives distance, direction, and unlocks a new hint.
          </li>
        </ul>

        <button
          type="button"
          onClick={onClose}
          className="w-full h-10 rounded-md bg-[var(--ink)] text-[var(--bg)] text-sm font-medium hover:opacity-90 transition-opacity cursor-pointer"
        >
          Play
        </button>
      </div>
    </div>
  );
};
