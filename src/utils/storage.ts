import { createStarterItems, getMaxTankForLevel, normalizeLevel } from '../data/starterVocab';
import { AppProgressData, MeaningItem, ThemePreference } from '../types/vocab';

const STORAGE_KEY_PROGRESS = 'leap_tank_progress_v1';
const STORAGE_KEY_THEME = 'leap_tank_theme_v1';
const STORAGE_KEY_CLIENT_ID = 'leap_tank_google_client_id_v1';
const STORAGE_KEY_LAST_SYNC = 'leap_tank_last_drive_sync_v1';

export function createInitialProgressData(): AppProgressData {
  return {
    version: 1,
    updated_at: Date.now(),
    datasetSource: 'starter',
    datasetLabel: 'LEAP 冬課題（No.213〜459・247語 / 533意味）',
    includeExtra: false,
    stats: {
      todayCount: 0,
      streak: 0,
      lastStudyDate: null,
    },
    items: createStarterItems(),
  };
}

export function sanitizeProgressData(raw: unknown): AppProgressData | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<AppProgressData>;
  if (!Array.isArray(obj.items) || obj.items.length === 0) return null;

  const normalizedItems: MeaningItem[] = [];
  for (const entry of obj.items) {
    if (!entry || typeof entry !== 'object') continue;
    const num = Number(entry.number);
    const order = Number(entry.order);
    const word = typeof entry.word === 'string' ? entry.word.trim() : '';
    const meaning = typeof entry.meaning === 'string' ? entry.meaning.trim() : '';
    if (!Number.isFinite(num) || !Number.isFinite(order) || !word || !meaning) continue;

    const level = normalizeLevel(order);
    const maxTank = getMaxTankForLevel(level);
    const rawTank = Number(entry.tank_count);
    const tankCount = Number.isFinite(rawTank)
      ? Math.max(0, Math.min(maxTank, Math.floor(rawTank)))
      : 0;
    const isMastered = Boolean(entry.is_mastered) || tankCount >= maxTank;

    normalizedItems.push({
      id: `${num}_${order}`,
      wordId: `leap_${num}`,
      number: num,
      word,
      order,
      level,
      meaning,
      max_tank: maxTank,
      tank_count: isMastered ? maxTank : tankCount,
      is_mastered: isMastered,
      next_review_at:
        typeof entry.next_review_at === 'number' && Number.isFinite(entry.next_review_at)
          ? entry.next_review_at
          : null,
      last_reviewed_at:
        typeof entry.last_reviewed_at === 'number' && Number.isFinite(entry.last_reviewed_at)
          ? entry.last_reviewed_at
          : null,
    });
  }

  if (normalizedItems.length === 0) return null;

  return {
    version: typeof obj.version === 'number' ? obj.version : 1,
    updated_at: typeof obj.updated_at === 'number' ? obj.updated_at : Date.now(),
    datasetSource: obj.datasetSource === 'csv' ? 'csv' : 'starter',
    datasetLabel:
      typeof obj.datasetLabel === 'string' && obj.datasetLabel.trim()
        ? obj.datasetLabel
        : 'LEAP 単語データ',
    includeExtra: Boolean(obj.includeExtra),
    stats: {
      todayCount: Number(obj.stats?.todayCount) || 0,
      streak: Number(obj.stats?.streak) || 0,
      lastStudyDate:
        typeof obj.stats?.lastStudyDate === 'string' ? obj.stats.lastStudyDate : null,
    },
    items: normalizedItems,
  };
}

export function loadProgressFromLocal(): AppProgressData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_PROGRESS);
    if (!raw) return createInitialProgressData();
    const parsed = sanitizeProgressData(JSON.parse(raw));
    if (!parsed) return createInitialProgressData();

    // Upgrade legacy 24-word starter preview cache to full 533-meaning master data
    if (parsed.datasetSource === 'starter' && parsed.items.length < 533) {
      return {
        ...createInitialProgressData(),
        includeExtra: parsed.includeExtra,
        stats: parsed.stats,
      };
    }

    return parsed;
  } catch {
    return createInitialProgressData();
  }
}

export function saveProgressToLocal(data: AppProgressData): void {
  try {
    localStorage.setItem(STORAGE_KEY_PROGRESS, JSON.stringify(data));
  } catch {
    // Ignore quota errors cleanly
  }
}

export function loadThemePreference(): ThemePreference {
  try {
    const val = localStorage.getItem(STORAGE_KEY_THEME);
    if (val === 'light' || val === 'dark' || val === 'system') return val;
    return 'system';
  } catch {
    return 'system';
  }
}

export function saveThemePreference(theme: ThemePreference): void {
  try {
    localStorage.setItem(STORAGE_KEY_THEME, theme);
  } catch {
    // ignore
  }
}

export function loadSavedGoogleClientId(): string {
  try {
    return localStorage.getItem(STORAGE_KEY_CLIENT_ID) ?? '';
  } catch {
    return '';
  }
}

export function saveGoogleClientId(clientId: string): void {
  try {
    const trimmed = clientId.trim();
    if (trimmed) {
      localStorage.setItem(STORAGE_KEY_CLIENT_ID, trimmed);
    } else {
      localStorage.removeItem(STORAGE_KEY_CLIENT_ID);
    }
  } catch {
    // ignore
  }
}

export function loadLastSyncTimestamp(): number | null {
  try {
    const val = localStorage.getItem(STORAGE_KEY_LAST_SYNC);
    if (!val) return null;
    const n = Number(val);
    return Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}

export function saveLastSyncTimestamp(ts: number): void {
  try {
    localStorage.setItem(STORAGE_KEY_LAST_SYNC, String(ts));
  } catch {
    // ignore
  }
}
