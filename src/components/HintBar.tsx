import React from 'react';
import { BorderItem } from '../types/game.ts';
import { formatLatBand } from '../utils/geo.ts';
import { Lock } from 'lucide-react';

interface HintBarProps {
  border: BorderItem;
  wrongGuessesCount: number;
  isGameOver: boolean;
}

const REGION_LABELS: Record<string, string> = {
  'Eastern Africa': 'East Africa',
  'Western Africa': 'West Africa',
  'Northern Africa': 'North Africa',
  'Southern Africa': 'Southern Africa',
  'Middle Africa': 'Central Africa',
  'Western Europe': 'West Europe',
  'Eastern Europe': 'East Europe',
  'Northern Europe': 'North Europe',
  'Southern Europe': 'South Europe',
  'South-Eastern Asia': 'Southeast Asia',
  'Southern Asia': 'South Asia',
  'Western Asia': 'West Asia',
  'Eastern Asia': 'East Asia',
  'Central Asia': 'Central Asia',
  'South America': 'South America',
  'Central America': 'Central America',
  'Northern America': 'North America',
};

function formatRegion(border: BorderItem): string {
  const regA = REGION_LABELS[border.countryA.region] || border.countryA.region;
  const regB = REGION_LABELS[border.countryB.region] || border.countryB.region;
  if (regA && regB) return regA === regB ? regA : `${regA} / ${regB}`;
  if (border.countryA.continent === border.countryB.continent) {
    return regA || regB || border.countryA.continent;
  }
  return `${border.countryA.continent} / ${border.countryB.continent}`;
}

export const HintBar: React.FC<HintBarProps> = ({
  border,
  wrongGuessesCount,
  isGameOver,
}) => {
  const hints = [
    {
      label: 'Length',
      unlocked: wrongGuessesCount >= 1 || isGameOver,
      value: `${Math.round(border.lengthKm).toLocaleString()} km`,
      unlockAt: 'After 1',
    },
    {
      label: 'Adjacent',
      unlocked: wrongGuessesCount >= 2 || isGameOver,
      value: `${border.stubCount} ${border.stubCount === 1 ? 'line' : 'lines'}`,
      unlockAt: 'After 2',
    },
    {
      label: 'Region',
      unlocked: wrongGuessesCount >= 3 || isGameOver,
      value: formatRegion(border),
      unlockAt: 'After 3',
    },
    {
      label: 'Latitude',
      unlocked: wrongGuessesCount >= 4 || isGameOver,
      value: formatLatBand(border.midpoint[1]).replace(/\s*\(.*\)$/, ''),
      unlockAt: 'After 4',
    },
  ];

  return (
    <div className="w-full flex flex-col gap-2">
      <div className="text-[11px] font-medium text-[var(--muted)] px-0.5">Hints</div>
      <div className="grid grid-cols-2 gap-2">
      {hints.map((hint) => (
        <div
          key={hint.label}
          className={`px-3 py-2.5 rounded-md border flex flex-col gap-0.5 ${
            hint.unlocked
              ? 'border-[var(--border)] bg-[var(--surface)]'
              : 'border-[var(--border)]/60 bg-transparent'
          }`}
        >
          <div className="flex items-center justify-between text-[11px] text-[var(--muted)]">
            <span>{hint.label}</span>
            {!hint.unlocked && <Lock className="w-3 h-3 opacity-60" />}
          </div>
          <div
            className={`text-sm leading-snug ${
              hint.unlocked
                ? 'font-medium text-[var(--ink)] font-mono'
                : 'text-xs text-[var(--muted)]/60'
            }`}
          >
            {hint.unlocked ? hint.value : hint.unlockAt}
          </div>
        </div>
      ))}
      </div>
    </div>
  );
};
