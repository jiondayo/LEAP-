export type MeaningLevel = 'NORMAL' | 'HARD' | 'EXTRA';

export interface MeaningItem {
  id: string; // `${number}_${order}`
  wordId: string; // `leap_${number}`
  number: number;
  word: string;
  order: number;
  level: MeaningLevel;
  meaning: string;
  max_tank: number;
  tank_count: number;
  is_mastered: boolean;
  next_review_at: number | null;
  last_reviewed_at: number | null;
}

export type StudyMode = 'normal_first' | 'hard_challenge' | 'mixed';

export type ThemePreference = 'system' | 'light' | 'dark';

export interface StudyStats {
  todayCount: number;
  streak: number;
  lastStudyDate: string | null; // YYYY-MM-DD (local)
}

export interface ProgressSnapshotEntry {
  tank_count: number;
  is_mastered: boolean;
  next_review_at: number | null;
  last_reviewed_at: number | null;
}

export interface AppProgressData {
  version: number;
  updated_at: number;
  datasetSource: 'starter' | 'csv';
  datasetLabel: string;
  includeExtra: boolean;
  stats: StudyStats;
  items: MeaningItem[];
}

export type DriveSyncStatus =
  | 'disconnected'
  | 'ready'
  | 'syncing'
  | 'saved'
  | 'error';

export interface DriveUserInfo {
  displayName?: string;
  emailAddress?: string;
  photoLink?: string;
}

export interface DriveConflictPayload {
  cloudData: AppProgressData;
  cloudFileId: string;
  cloudModifiedTime?: string;
}

export type AppScreen = 'home' | 'study' | 'words' | 'settings';
