import { MeaningItem, MeaningLevel } from '../types/vocab';
import { LEAP_MASTER_ROWS } from './leapMasterData';

export function normalizeLevel(order: number): MeaningLevel {
  if (order <= 1) return 'NORMAL';
  if (order <= 3) return 'HARD';
  return 'EXTRA';
}

export function getMaxTankForLevel(level: MeaningLevel): number {
  return level === 'NORMAL' ? 5 : 3;
}

export function createStarterItems(): MeaningItem[] {
  return [...LEAP_MASTER_ROWS]
    .sort((a, b) => (a.number !== b.number ? a.number - b.number : a.order - b.order))
    .map((row) => {
      const level = normalizeLevel(row.order);
      return {
        id: `${row.number}_${row.order}`,
        wordId: `leap_${row.number}`,
        number: row.number,
        word: row.word,
        order: row.order,
        level,
        meaning: row.meaning,
        max_tank: getMaxTankForLevel(level),
        tank_count: 0,
        is_mastered: false,
        next_review_at: null,
        last_reviewed_at: null,
      };
    });
}
