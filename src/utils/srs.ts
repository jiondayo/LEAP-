import { MeaningItem, MeaningLevel, StudyMode, StudyStats } from '../types/vocab';

const DAY_MS = 24 * 60 * 60 * 1000;

export function getLocalDateString(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getYesterdayDateString(date = new Date()): string {
  const prev = new Date(date.getTime() - DAY_MS);
  return getLocalDateString(prev);
}

export function getEffectiveStats(stats: StudyStats, now = Date.now()): StudyStats {
  const today = getLocalDateString(new Date(now));
  const yesterday = getYesterdayDateString(new Date(now));

  if (!stats.lastStudyDate) {
    return { todayCount: 0, streak: 0, lastStudyDate: null };
  }

  const todayCount = stats.lastStudyDate === today ? stats.todayCount : 0;
  const streak =
    stats.lastStudyDate === today || stats.lastStudyDate === yesterday
      ? stats.streak
      : 0;

  return {
    todayCount,
    streak,
    lastStudyDate: stats.lastStudyDate,
  };
}

export function recordStudyAnswerStats(stats: StudyStats, now = Date.now()): StudyStats {
  const today = getLocalDateString(new Date(now));
  const yesterday = getYesterdayDateString(new Date(now));

  if (stats.lastStudyDate === today) {
    return {
      todayCount: stats.todayCount + 1,
      streak: Math.max(1, stats.streak),
      lastStudyDate: today,
    };
  }

  if (stats.lastStudyDate === yesterday) {
    return {
      todayCount: 1,
      streak: stats.streak + 1,
      lastStudyDate: today,
    };
  }

  return {
    todayCount: 1,
    streak: 1,
    lastStudyDate: today,
  };
}

export function getReviewDelayDays(tankCount: number): number | null {
  switch (tankCount) {
    case 1:
      return 1;
    case 2:
      return 3;
    case 3:
      return 7;
    case 4:
      return 14;
    default:
      return null;
  }
}

export interface AnswerEvaluation {
  updated: MeaningItem;
  requeueInSession: boolean;
}

/**
 * Evaluates a single flashcard swipe/button response using strict level rules:
 * - NORMAL (order === 1): max_tank = 5, right -> +1, left -> reset to 0
 * - HARD (order === 2, 3) & EXTRA (order >= 4): max_tank = 3, right -> +1, left -> max(0, tank - 1)
 */
export function evaluateAnswer(
  item: MeaningItem,
  remembered: boolean,
  now = Date.now()
): AnswerEvaluation {
  const isNormal = item.level === 'NORMAL' || item.order === 1;
  const maxTank = isNormal ? 5 : 3;

  let nextTank: number;
  if (remembered) {
    nextTank = Math.min(maxTank, item.tank_count + 1);
  } else if (isNormal) {
    nextTank = 0;
  } else {
    nextTank = Math.max(0, item.tank_count - 1);
  }

  const isMastered = nextTank >= maxTank;
  let nextReviewAt: number | null = null;
  let requeueInSession = false;

  if (!isMastered) {
    if (nextTank === 0) {
      nextReviewAt = null;
      requeueInSession = true;
    } else {
      const delayDays = getReviewDelayDays(nextTank);
      nextReviewAt = delayDays !== null ? now + delayDays * DAY_MS : null;
    }
  }

  return {
    updated: {
      ...item,
      max_tank: maxTank,
      tank_count: nextTank,
      is_mastered: isMastered,
      next_review_at: nextReviewAt,
      last_reviewed_at: now,
    },
    requeueInSession,
  };
}

export function isItemDue(item: MeaningItem, now = Date.now()): boolean {
  if (item.is_mastered) return false;
  return item.next_review_at === null || item.next_review_at <= now;
}

export function buildStudyQueue(
  items: MeaningItem[],
  mode: StudyMode,
  includeExtra: boolean,
  now = Date.now(),
  includeScheduledAhead = false
): MeaningItem[] {
  const eligible = items.filter((item) => {
    if (item.is_mastered) return false;
    if (item.level === 'EXTRA' && !includeExtra) return false;
    if (!includeScheduledAhead && !isItemDue(item, now)) return false;

    if (mode === 'normal_first') return item.level === 'NORMAL';
    if (mode === 'hard_challenge') return item.level === 'HARD';
    return true;
  });

  const levelPriority: Record<MeaningLevel, number> = {
    NORMAL: 0,
    HARD: 1,
    EXTRA: 2,
  };

  return [...eligible].sort((a, b) => {
    if (mode === 'mixed') {
      const lp = levelPriority[a.level] - levelPriority[b.level];
      if (lp !== 0) return lp;
    }
    const aDueNow = a.next_review_at !== null && a.next_review_at <= now ? 0 : 1;
    const bDueNow = b.next_review_at !== null && b.next_review_at <= now ? 0 : 1;
    if (aDueNow !== bDueNow) return aDueNow - bDueNow;
    if (a.number !== b.number) return a.number - b.number;
    return a.order - b.order;
  });
}

export interface LevelProgressSummary {
  level: MeaningLevel;
  total: number;
  mastered: number;
  due: number;
  inProgress: number;
  percent: number;
}

export function computeLevelStats(
  items: MeaningItem[],
  now = Date.now()
): Record<MeaningLevel, LevelProgressSummary> {
  const levels: MeaningLevel[] = ['NORMAL', 'HARD', 'EXTRA'];
  const result = {} as Record<MeaningLevel, LevelProgressSummary>;

  for (const level of levels) {
    const subset = items.filter((i) => i.level === level);
    const total = subset.length;
    const mastered = subset.filter((i) => i.is_mastered).length;
    const due = subset.filter((i) => isItemDue(i, now)).length;
    const inProgress = subset.filter((i) => !i.is_mastered && i.tank_count > 0).length;
    const percent = total > 0 ? Math.round((mastered / total) * 100) : 0;

    result[level] = {
      level,
      total,
      mastered,
      due,
      inProgress,
      percent,
    };
  }

  return result;
}

export function computeWordCompletionStats(
  items: MeaningItem[],
  includeExtra: boolean
): {
  completedWords: number;
  totalWords: number;
  wordStatusMap: Map<string, boolean>;
} {
  const grouped = new Map<string, MeaningItem[]>();
  for (const item of items) {
    if (!includeExtra && item.level === 'EXTRA') continue;
    const list = grouped.get(item.wordId);
    if (list) {
      list.push(item);
    } else {
      grouped.set(item.wordId, [item]);
    }
  }

  const wordStatusMap = new Map<string, boolean>();
  let completedWords = 0;

  grouped.forEach((group, wordId) => {
    const allDone = group.length > 0 && group.every((m) => m.is_mastered);
    wordStatusMap.set(wordId, allDone);
    if (allDone) completedWords += 1;
  });

  return {
    completedWords,
    totalWords: grouped.size,
    wordStatusMap,
  };
}

export function formatNextReviewLabel(item: MeaningItem, now = Date.now()): string {
  if (item.is_mastered) return '習得完了';
  if (item.next_review_at === null) return '未学習';
  const diff = item.next_review_at - now;
  if (diff <= 0) return '復習時期';
  const hours = Math.ceil(diff / (60 * 60 * 1000));
  if (hours < 24) return `あと${hours}時間`;
  const days = Math.ceil(diff / DAY_MS);
  return `${days}日後`;
}
