import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  allCountries,
  getLandNeighborSet,
  doShareLandBorder,
  resolveCountryName,
} from '../utils/neighbors.ts';
import { ChevronDown, Lock } from 'lucide-react';

interface GuessInputProps {
  lockedCountry: string | null;
  onMakeGuess: (country1: string, country2: string) => void;
  disabled: boolean;
  alreadyGuessedPairs: Array<[string, string]>;
}

export const GuessInput: React.FC<GuessInputProps> = ({
  lockedCountry,
  onMakeGuess,
  disabled,
  alreadyGuessedPairs,
}) => {
  const [country1, setCountry1] = useState<string>(lockedCountry || '');
  const [country2, setCountry2] = useState<string>('');
  const [query1, setQuery1] = useState<string>(lockedCountry || '');
  const [query2, setQuery2] = useState<string>('');

  const [activeSlot, setActiveSlot] = useState<1 | 2 | null>(null);
  const [dropdownOpen, setDropdownOpen] = useState<boolean>(false);
  const [highlightedIndex, setHighlightedIndex] = useState<number>(0);
  const [validationError, setValidationError] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const input1Ref = useRef<HTMLInputElement>(null);
  const input2Ref = useRef<HTMLInputElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    if (lockedCountry) {
      setCountry1(lockedCountry);
      setQuery1(lockedCountry);
      setCountry2('');
      setQuery2('');
      setActiveSlot(2);
      setDropdownOpen(false);
      setValidationError(null);
      requestAnimationFrame(() => input2Ref.current?.focus());
    } else {
      setCountry1('');
      setQuery1('');
      setCountry2('');
      setQuery2('');
      setActiveSlot(null);
      setDropdownOpen(false);
      setValidationError(null);
    }
  }, [lockedCountry]);

  const resolvedCountry1 = useMemo(() => resolveCountryName(country1), [country1]);
  const neighborSet1 = useMemo(
    () => (resolvedCountry1 ? getLandNeighborSet(resolvedCountry1) : null),
    [resolvedCountry1]
  );

  const suggestions1 = useMemo(() => {
    const q = query1.trim().toLowerCase();
    if (!q) return allCountries.slice(0, 10);
    return allCountries
      .filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.isoA2.toLowerCase() === q ||
          c.isoA3.toLowerCase() === q
      )
      .slice(0, 10);
  }, [query1]);

  const suggestions2 = useMemo(() => {
    const q = query2.trim().toLowerCase();
    const canonical1Lower = resolvedCountry1?.toLowerCase();

    let list = q
      ? allCountries.filter(
          (c) =>
            c.name.toLowerCase().includes(q) ||
            c.isoA2.toLowerCase() === q ||
            c.isoA3.toLowerCase() === q
        )
      : allCountries;

    if (canonical1Lower) {
      list = list.filter((c) => c.name.toLowerCase() !== canonical1Lower);
    }

    if (neighborSet1 && neighborSet1.size > 0) {
      list = [...list].sort((a, b) => {
        const aN = neighborSet1.has(a.name);
        const bN = neighborSet1.has(b.name);
        if (aN !== bN) return aN ? -1 : 1;
        return a.name.localeCompare(b.name);
      });
    }

    const limit = neighborSet1 ? Math.max(12, neighborSet1.size) : 12;
    return list.slice(0, limit);
  }, [query2, resolvedCountry1, neighborSet1]);

  const currentSuggestions = activeSlot === 1 ? suggestions1 : suggestions2;

  useEffect(() => {
    if (!dropdownOpen) return;
    optionRefs.current[highlightedIndex]?.scrollIntoView({ block: 'nearest' });
  }, [highlightedIndex, dropdownOpen]);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
        setActiveSlot(null);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const selectCountry = (name: string, slot: 1 | 2) => {
    setValidationError(null);
    if (slot === 1) {
      setCountry1(name);
      setQuery1(name);
      setActiveSlot(2);
      setDropdownOpen(false);
      setHighlightedIndex(0);
      requestAnimationFrame(() => input2Ref.current?.focus());
    } else {
      setCountry2(name);
      setQuery2(name);
      setActiveSlot(null);
      setDropdownOpen(false);
    }
  };

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (disabled) return;

    const raw1 = country1.trim();
    const raw2 = country2.trim();

    if (!raw1 || !raw2) {
      setValidationError('Enter two countries.');
      return;
    }

    const c1 = resolveCountryName(raw1);
    const c2 = resolveCountryName(raw2);

    if (!c1 || !c2) {
      const unknown = !c1 && !c2 ? `${raw1} and ${raw2}` : !c1 ? raw1 : raw2;
      setValidationError(`Unknown country: ${unknown}.`);
      return;
    }

    if (c1 === c2) {
      setValidationError('Pick two different countries.');
      return;
    }

    const c1l = c1.toLowerCase();
    const c2l = c2.toLowerCase();
    const isDuplicate = alreadyGuessedPairs.some(([g1, g2]) => {
      const g1l = g1.toLowerCase();
      const g2l = g2.toLowerCase();
      return (g1l === c1l && g2l === c2l) || (g1l === c2l && g2l === c1l);
    });

    if (isDuplicate) {
      setValidationError(`Already guessed ${c1} & ${c2}.`);
      return;
    }

    if (!doShareLandBorder(c1, c2)) {
      setValidationError(`${c1} and ${c2} don’t share a land border.`);
      return;
    }

    setDropdownOpen(false);
    setValidationError(null);
    onMakeGuess(c1, c2);

    if (!lockedCountry) {
      setCountry1('');
      setQuery1('');
      setCountry2('');
      setQuery2('');
      setActiveSlot(1);
      input1Ref.current?.focus();
    } else {
      setCountry2('');
      setQuery2('');
      setActiveSlot(2);
      input2Ref.current?.focus();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent, slot: 1 | 2) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!dropdownOpen) {
        setActiveSlot(slot);
        setDropdownOpen(true);
        setHighlightedIndex(0);
      } else if (currentSuggestions.length > 0) {
        setHighlightedIndex((prev) => (prev < currentSuggestions.length - 1 ? prev + 1 : 0));
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!dropdownOpen) {
        setActiveSlot(slot);
        setDropdownOpen(true);
        setHighlightedIndex(Math.max(0, currentSuggestions.length - 1));
      } else if (currentSuggestions.length > 0) {
        setHighlightedIndex((prev) => (prev > 0 ? prev - 1 : currentSuggestions.length - 1));
      }
    } else if (e.key === 'Enter') {
      if (dropdownOpen && currentSuggestions[highlightedIndex]) {
        e.preventDefault();
        selectCountry(currentSuggestions[highlightedIndex].name, slot);
      } else if (country1.trim() && country2.trim()) {
        e.preventDefault();
        handleSubmit();
      } else {
        e.preventDefault();
      }
    } else if (e.key === 'Escape') {
      setDropdownOpen(false);
    } else if (e.key === 'Tab' && slot === 1 && !e.shiftKey) {
      if (dropdownOpen && currentSuggestions[highlightedIndex]) {
        e.preventDefault();
        selectCountry(currentSuggestions[highlightedIndex].name, 1);
      }
    }
  };

  return (
    <div ref={containerRef} className="w-full flex flex-col gap-2.5">
      <form onSubmit={handleSubmit} className="flex flex-col gap-2.5">
        {/* Dual input row with anchored dropdown */}
        <div className="relative">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {/* Country 1 */}
            <div className="flex items-center rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 h-11 transition-colors focus-within:border-[var(--border-strong)]">
              <input
                ref={input1Ref}
                type="text"
                autoComplete="off"
                spellCheck={false}
                role="combobox"
                aria-expanded={dropdownOpen && activeSlot === 1}
                aria-autocomplete="list"
                aria-controls="country-suggestions"
                aria-label="First country"
                value={query1}
                disabled={disabled || Boolean(lockedCountry)}
                onChange={(e) => {
                  const val = e.target.value;
                  setQuery1(val);
                  setCountry1(val);
                  setActiveSlot(1);
                  setDropdownOpen(val.trim().length > 0);
                  setHighlightedIndex(0);
                  setValidationError(null);
                }}
                onFocus={() => {
                  if (!lockedCountry) setActiveSlot(1);
                }}
                onKeyDown={(e) => handleKeyDown(e, 1)}
                placeholder="First country"
                className="w-full bg-transparent text-sm text-[var(--ink)] placeholder:text-[var(--muted)] focus:outline-none disabled:opacity-90"
              />
              {lockedCountry ? (
                <Lock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 ml-1" />
              ) : (
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label="Toggle country list"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    if (activeSlot === 1 && dropdownOpen) {
                      setDropdownOpen(false);
                    } else {
                      setActiveSlot(1);
                      setDropdownOpen(true);
                      setHighlightedIndex(0);
                      input1Ref.current?.focus();
                    }
                  }}
                  className="text-[var(--muted)] hover:text-[var(--ink)] p-1 -mr-1 transition-colors cursor-pointer"
                >
                  <ChevronDown className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Country 2 */}
            <div className="flex items-center rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 h-11 transition-colors focus-within:border-[var(--border-strong)]">
              <input
                ref={input2Ref}
                type="text"
                autoComplete="off"
                spellCheck={false}
                role="combobox"
                aria-expanded={dropdownOpen && activeSlot === 2}
                aria-autocomplete="list"
                aria-controls="country-suggestions"
                aria-label="Second country"
                value={query2}
                disabled={disabled}
                onChange={(e) => {
                  const val = e.target.value;
                  setQuery2(val);
                  setCountry2(val);
                  setActiveSlot(2);
                  setDropdownOpen(val.trim().length > 0);
                  setHighlightedIndex(0);
                  setValidationError(null);
                }}
                onFocus={() => setActiveSlot(2)}
                onKeyDown={(e) => handleKeyDown(e, 2)}
                placeholder={country1 ? 'Neighboring country' : 'Second country'}
                className="w-full bg-transparent text-sm text-[var(--ink)] placeholder:text-[var(--muted)] focus:outline-none"
              />
              <button
                type="button"
                tabIndex={-1}
                aria-label="Toggle country list"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  if (activeSlot === 2 && dropdownOpen) {
                    setDropdownOpen(false);
                  } else {
                    setActiveSlot(2);
                    setDropdownOpen(true);
                    setHighlightedIndex(0);
                    input2Ref.current?.focus();
                  }
                }}
                className="text-[var(--muted)] hover:text-[var(--ink)] p-1 -mr-1 transition-colors cursor-pointer"
              >
                <ChevronDown className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Autocomplete dropdown directly anchored below inputs */}
          {dropdownOpen && activeSlot !== null && currentSuggestions.length > 0 && !disabled && (
            <div
              id="country-suggestions"
              role="listbox"
              className="absolute z-40 left-0 right-0 top-full mt-1.5 rounded-md border border-[var(--border)] bg-[var(--surface)] shadow-lg max-h-60 overflow-y-auto p-1"
            >
              {activeSlot === 2 && resolvedCountry1 && neighborSet1 && neighborSet1.size > 0 && (
                <div className="px-2.5 py-1.5 text-[11px] font-medium text-[var(--muted)] border-b border-[var(--border)] mb-1">
                  Neighbors of {resolvedCountry1}
                </div>
              )}

              {currentSuggestions.map((item, idx) => {
                const isNeighbor = activeSlot === 2 && Boolean(neighborSet1?.has(item.name));
                const isHighlighted = idx === highlightedIndex;

                return (
                  <button
                    key={item.name}
                    ref={(el) => {
                      optionRefs.current[idx] = el;
                    }}
                    type="button"
                    role="option"
                    aria-selected={isHighlighted}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => selectCountry(item.name, activeSlot)}
                    className={`w-full text-left px-2.5 py-2 rounded-[4px] flex items-center justify-between gap-2 text-sm transition-colors cursor-pointer ${
                      isHighlighted
                        ? 'bg-[var(--surface-muted)] text-[var(--ink)]'
                        : 'text-[var(--ink)]'
                    }`}
                  >
                    <span className="truncate font-medium">{item.name}</span>
                    <span className="flex items-center gap-2 shrink-0 text-[11px] text-[var(--muted)]">
                      {isNeighbor && (
                        <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                          Neighbor
                        </span>
                      )}
                      <span className="font-mono">{item.isoA2}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <button
          type="submit"
          disabled={disabled || !country1.trim() || !country2.trim()}
          className="w-full h-11 rounded-md bg-[var(--ink)] text-[var(--bg)] border border-transparent text-sm font-medium transition-colors hover:opacity-90 disabled:bg-[var(--surface-muted)] disabled:text-[var(--muted)] disabled:border-[var(--border)] disabled:hover:opacity-100 cursor-pointer disabled:cursor-not-allowed"
        >
          Guess
        </button>
      </form>

      {validationError && (
        <p className="text-xs text-[var(--accent)] animate-fade-in" role="alert">
          {validationError}
        </p>
      )}
    </div>
  );
};
