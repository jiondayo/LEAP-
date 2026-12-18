import React from 'react';
import { Check } from 'lucide-react';
import { MeaningLevel } from '../types/vocab';

interface TankGaugeProps {
  tankCount: number;
  maxTank: number;
  level: MeaningLevel;
  size?: 'sm' | 'md' | 'lg';
  showFraction?: boolean;
}

export const TankGauge: React.FC<TankGaugeProps> = ({
  tankCount,
  maxTank,
  level,
  size = 'md',
  showFraction = true,
}) => {
  const isMastered = tankCount >= maxTank;

  const filledClass = isMastered
    ? 'bg-emerald-500 dark:bg-emerald-400'
    : level === 'NORMAL'
      ? 'bg-blue-600 dark:bg-blue-500'
      : level === 'HARD'
        ? 'bg-amber-500 dark:bg-amber-400'
        : 'bg-violet-600 dark:bg-violet-400';

  const heightClass =
    size === 'sm' ? 'h-2' : size === 'lg' ? 'h-3.5' : 'h-2.5';

  const gapClass = size === 'sm' ? 'gap-1' : 'gap-1.5';

  return (
    <div className="flex items-center gap-2.5 w-full">
      <div
        className={`flex flex-1 items-center ${gapClass}`}
        role="progressbar"
        aria-valuenow={tankCount}
        aria-valuemin={0}
        aria-valuemax={maxTank}
        aria-label={`タンク進捗 ${tankCount}/${maxTank}`}
      >
        {Array.from({ length: maxTank }).map((_, idx) => {
          const filled = idx < tankCount;
          return (
            <span
              key={idx}
              className={`flex-1 rounded-sm transition-colors duration-200 ${heightClass} ${
                filled
                  ? filledClass
                  : 'bg-slate-200 dark:bg-slate-800'
              }`}
            />
          );
        })}
      </div>
      {showFraction && (
        <span
          className={`inline-flex items-center gap-1 font-mono text-xs font-semibold tabular-nums shrink-0 ${
            isMastered
              ? 'text-emerald-600 dark:text-emerald-400'
              : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          {isMastered && <Check className="h-3.5 w-3.5 stroke-[2.5]" />}
          <span>
            {tankCount}/{maxTank}
          </span>
        </span>
      )}
    </div>
  );
};
