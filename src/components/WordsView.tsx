import React, { useMemo, useState } from 'react';
import { CheckCircle2, Search, Volume2 } from 'lucide-react';
import { MeaningItem, MeaningLevel } from '../types/vocab';
import { computeWordCompletionStats, formatNextReviewLabel } from '../utils/srs';
import { speakEnglishWord } from '../utils/speech';
import { TankGauge } from './TankGauge';

interface WordsViewProps {
  items: MeaningItem[];
  includeExtra: boolean;
}

type FilterLevel = 'ALL' | MeaningLevel;

export const WordsView: React.FC<WordsViewProps> = ({ items, includeExtra }) => {
  const [query, setQuery] = useState('');
  const [levelFilter, setLevelFilter] = useState<FilterLevel>('ALL');
  const [unmasteredOnly, setUnmasteredOnly] = useState(false);

  const now = Date.now();
  const { wordStatusMap } = useMemo(
    () => computeWordCompletionStats(items, includeExtra),
    [items, includeExtra]
  );

  const filteredGroups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const groups = new Map<string, { number: number; word: string; meanings: MeaningItem[] }>();

    for (const item of items) {
      if (levelFilter !== 'ALL' && item.level !== levelFilter) continue;
      if (unmasteredOnly && item.is_mastered) continue;
      if (q) {
        const matchWord = item.word.toLowerCase().includes(q);
        const matchMeaning = item.meaning.toLowerCase().includes(q);
        const matchNumber = String(item.number).includes(q);
        if (!matchWord && !matchMeaning && !matchNumber) continue;
      }

      const existing = groups.get(item.wordId);
      if (existing) {
        existing.meanings.push(item);
      } else {
        groups.set(item.wordId, {
          number: item.number,
          word: item.word,
          meanings: [item],
        });
      }
    }

    return Array.from(groups.values()).sort((a, b) => a.number - b.number);
  }, [items, levelFilter, query, unmasteredOnly]);

  const totalMatchingMeanings = useMemo(
    () => filteredGroups.reduce((acc, g) => acc + g.meanings.length, 0),
    [filteredGroups]
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            単語・意味別タンク一覧
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            表示中 {filteredGroups.length}語 · {totalMatchingMeanings}意味
          </p>
        </div>
      </div>

      {/* Search & Filter Controls */}
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="単語・意味・番号 (例: 213) で検索"
            className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 dark:placeholder:text-slate-500 dark:focus:border-blue-400"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="inline-flex items-center gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
            {(['ALL', 'NORMAL', 'HARD', 'EXTRA'] as FilterLevel[]).map((lvl) => {
              const active = levelFilter === lvl;
              return (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setLevelFilter(lvl)}
                  className={`min-h-[36px] rounded-lg px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-slate-50'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-50'
                  }`}
                >
                  {lvl === 'ALL' ? 'すべて' : lvl}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setUnmasteredOnly((v) => !v)}
            className={`min-h-[40px] rounded-xl border px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              unmasteredOnly
                ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-300'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
            }`}
          >
            未習得のみ
          </button>
        </div>
      </div>

      {/* Word List */}
      {filteredGroups.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900">
          <p className="text-sm font-medium text-slate-600 dark:text-slate-400">
            条件に一致する単語が見つかりませんでした。
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {filteredGroups.map((group) => {
            const isWordDone = wordStatusMap.get(`leap_${group.number}`) ?? false;
            return (
              <div
                key={group.number}
                className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                  <div className="flex items-baseline gap-2.5 min-w-0">
                    <span className="font-mono text-xs font-semibold tabular-nums text-slate-400 dark:text-slate-500 shrink-0">
                      No.{group.number}
                    </span>
                    <h2 className="font-display text-lg font-bold text-slate-900 truncate dark:text-slate-50">
                      {group.word}
                    </h2>
                    {isWordDone && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>完了</span>
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => speakEnglishWord(group.word)}
                    className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 shrink-0"
                    aria-label={`${group.word} を読み上げ`}
                  >
                    <Volume2 className="h-4 w-4" />
                  </button>
                </div>

                <div className="mt-3 space-y-3">
                  {group.meanings.map((m) => (
                    <div key={m.id} className="space-y-1.5">
                      <div className="flex items-baseline justify-between gap-2">
                        <div className="flex items-baseline gap-2 min-w-0">
                          <span
                            className={`font-mono text-[11px] font-semibold shrink-0 ${
                              m.level === 'NORMAL'
                                ? 'text-blue-600 dark:text-blue-400'
                                : m.level === 'HARD'
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-violet-600 dark:text-violet-400'
                            }`}
                          >
                            #{m.order} {m.level}
                          </span>
                          <span className="text-sm font-medium text-slate-800 dark:text-slate-100">
                            {m.meaning}
                          </span>
                        </div>
                        <span className="font-mono text-[11px] tabular-nums text-slate-400 dark:text-slate-500 shrink-0">
                          {formatNextReviewLabel(m, now)}
                        </span>
                      </div>
                      <TankGauge
                        tankCount={m.tank_count}
                        maxTank={m.max_tank}
                        level={m.level}
                        size="sm"
                      />
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
