import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Home, Play, Settings } from 'lucide-react';
import { DriveConflictModal } from './components/DriveConflictModal';
import { HomeView } from './components/HomeView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { SettingsView } from './components/SettingsView';
import { StudyView } from './components/StudyView';
import { WordsView } from './components/WordsView';
import {
  AppProgressData,
  AppScreen,
  DriveConflictPayload,
  DriveSyncStatus,
  DriveUserInfo,
  MeaningItem,
  StudyMode,
  ThemePreference,
} from './types/vocab';
import { decodeCsvFile, exportItemsToCsv, parseLeapCsv } from './utils/csvParser';
import {
  downloadDriveProgressFile,
  DriveAuthExpiredError,
  fetchDriveUserInfo,
  findDriveProgressFile,
  getInMemoryDriveToken,
  initDriveAuthListener,
  signInWithFirebaseDrive,
  signInWithGoogleDrive,
  signOutDrive,
  uploadDriveProgressFile,
} from './utils/googleDrive';
import { buildStudyQueue, evaluateAnswer, recordStudyAnswerStats } from './utils/srs';
import {
  loadLastSyncTimestamp,
  loadProgressFromLocal,
  loadSavedGoogleClientId,
  loadThemePreference,
  saveGoogleClientId,
  saveLastSyncTimestamp,
  saveProgressToLocal,
  saveThemePreference,
} from './utils/storage';

export default function App() {
  const [data, setData] = useState<AppProgressData>(() => loadProgressFromLocal());
  const [screen, setScreen] = useState<AppScreen>('home');
  const [theme, setTheme] = useState<ThemePreference>(() => loadThemePreference());

  // Study session state
  const [studyMode, setStudyMode] = useState<StudyMode>('mixed');
  const [studyReviewAhead, setStudyReviewAhead] = useState(false);
  const [studyQueueSnapshot, setStudyQueueSnapshot] = useState<MeaningItem[]>([]);
  const [sessionId, setSessionId] = useState(0);

  // Google Drive sync state
  const envClientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) ?? '';
  const [savedClientId, setSavedClientId] = useState<string>(() => loadSavedGoogleClientId());
  const effectiveClientId = (envClientId || savedClientId).trim();

  const [driveStatus, setDriveStatus] = useState<DriveSyncStatus>('disconnected');
  const [driveUser, setDriveUser] = useState<DriveUserInfo | null>(null);
  const [driveFileId, setDriveFileId] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(() => loadLastSyncTimestamp());
  const [driveError, setDriveError] = useState<string | null>(null);
  const [conflictPayload, setConflictPayload] = useState<DriveConflictPayload | null>(null);

  const [toast, setToast] = useState<{ message: string; tone: 'info' | 'error' } | null>(null);

  const dataRef = useRef(data);
  dataRef.current = data;
  const sessionAnswersRef = useRef(0);
  const debounceTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string, tone: 'info' | 'error' = 'info') => {
    setToast({ message, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 3600);
  }, []);

  // Persist local progress on every change
  useEffect(() => {
    saveProgressToLocal(data);
  }, [data]);

  // Apply OS-linked or manual light/dark theme
  useEffect(() => {
    saveThemePreference(theme);
    const root = document.documentElement;
    const media = window.matchMedia('(prefers-color-scheme: dark)');

    const apply = () => {
      const isDark = theme === 'dark' || (theme === 'system' && media.matches);
      root.classList.toggle('dark', isDark);
    };

    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [theme]);

  useEffect(() => {
    const unsubscribe = initDriveAuthListener(() => {
      if (!effectiveClientId) {
        setDriveStatus('disconnected');
        setDriveUser(null);
      }
    });
    return unsubscribe;
  }, [effectiveClientId]);

  const itemsMap = useMemo(() => {
    const map = new Map<string, MeaningItem>();
    for (const item of data.items) {
      map.set(item.id, item);
    }
    return map;
  }, [data.items]);

  const syncUpToDrive = useCallback(
    async (targetData: AppProgressData, explicitFileId?: string | null) => {
      const token = getInMemoryDriveToken();
      if (!token) return;
      if (!navigator.onLine) {
        setDriveStatus('error');
        setDriveError('オフラインのため同期を保留しました');
        return;
      }

      setDriveStatus('syncing');
      setDriveError(null);
      try {
        const res = await uploadDriveProgressFile(
          token,
          targetData,
          explicitFileId !== undefined ? explicitFileId : driveFileId
        );
        setDriveFileId(res.fileId);
        const nowTs = Date.now();
        setLastSyncedAt(nowTs);
        saveLastSyncTimestamp(nowTs);
        setDriveStatus('saved');
      } catch (err) {
        if (err instanceof DriveAuthExpiredError) {
          setDriveStatus('disconnected');
          setDriveUser(null);
          setDriveError(err.message);
          showToast(err.message, 'error');
        } else {
          setDriveStatus('error');
          setDriveError(err instanceof Error ? err.message : '同期に失敗しました');
        }
      }
    },
    [driveFileId, showToast]
  );

  const scheduleDebouncedDriveSync = useCallback(
    (delayMs = 1200) => {
      if (!getInMemoryDriveToken()) return;
      if (debounceTimerRef.current) {
        window.clearTimeout(debounceTimerRef.current);
      }
      debounceTimerRef.current = window.setTimeout(() => {
        syncUpToDrive(dataRef.current);
      }, delayMs);
    },
    [syncUpToDrive]
  );

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        window.clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  const handleGoogleLogin = useCallback(async () => {
    setDriveStatus('syncing');
    setDriveError(null);
    try {
      let token: string;
      let user: DriveUserInfo;

      if (effectiveClientId) {
        token = await signInWithGoogleDrive(effectiveClientId);
        user = await fetchDriveUserInfo(token);
      } else {
        const res = await signInWithFirebaseDrive();
        token = res.accessToken;
        user = res.userInfo;
      }

      setDriveUser(user);

      const file = await findDriveProgressFile(token);
      if (file) {
        setDriveFileId(file.id);
        const cloudData = await downloadDriveProgressFile(token, file.id);
        if (cloudData) {
          const localUpdated = dataRef.current.updated_at;
          const cloudUpdated = cloudData.updated_at;

          if (Math.abs(cloudUpdated - localUpdated) > 2000) {
            setConflictPayload({
              cloudData,
              cloudFileId: file.id,
              cloudModifiedTime: file.modifiedTime,
            });
            setDriveStatus('ready');
            return;
          }
        }
      }

      await syncUpToDrive(dataRef.current, file?.id ?? null);
      showToast('Googleドライブと連携しました');
    } catch (err) {
      setDriveStatus('disconnected');
      const msg = err instanceof Error ? err.message : 'Googleログインに失敗しました';
      setDriveError(msg);
      showToast(msg, 'error');
    }
  }, [effectiveClientId, showToast, syncUpToDrive]);

  const handleGoogleLogout = useCallback(() => {
    void signOutDrive();
    setDriveStatus('disconnected');
    setDriveUser(null);
    setDriveFileId(null);
    setDriveError(null);
    showToast('Googleアカウントからログアウトしました');
  }, [showToast]);

  const handleManualRestoreDrive = useCallback(async () => {
    const token = getInMemoryDriveToken();
    if (!token) {
      showToast('先にGoogleでログインしてください', 'error');
      return;
    }

    setDriveStatus('syncing');
    setDriveError(null);
    try {
      const file = await findDriveProgressFile(token);
      if (!file) {
        setDriveStatus('ready');
        showToast('Googleドライブ上に保存ファイルがまだありません', 'error');
        return;
      }
      setDriveFileId(file.id);
      const cloudData = await downloadDriveProgressFile(token, file.id);
      if (!cloudData) {
        throw new Error('ドライブ上のファイル形式を読み取れませんでした');
      }
      setData(cloudData);
      const nowTs = Date.now();
      setLastSyncedAt(nowTs);
      saveLastSyncTimestamp(nowTs);
      setDriveStatus('saved');
      showToast('Googleドライブから進捗を復元しました');
    } catch (err) {
      if (err instanceof DriveAuthExpiredError) {
        setDriveStatus('disconnected');
        setDriveUser(null);
      } else {
        setDriveStatus('error');
      }
      const msg = err instanceof Error ? err.message : '復元に失敗しました';
      setDriveError(msg);
      showToast(msg, 'error');
    }
  }, [showToast]);

  const handleStartStudy = useCallback(
    (mode: StudyMode, reviewAhead = false) => {
      const queue = buildStudyQueue(
        dataRef.current.items,
        mode,
        dataRef.current.includeExtra,
        Date.now(),
        reviewAhead
      );
      if (queue.length === 0) {
        showToast('この条件で出題できる意味がありません');
        return;
      }
      sessionAnswersRef.current = 0;
      setStudyMode(mode);
      setStudyReviewAhead(reviewAhead);
      setStudyQueueSnapshot(queue);
      setSessionId((s) => s + 1);
      setScreen('study');
    },
    [showToast]
  );

  const handleAnswer = useCallback(
    (item: MeaningItem, remembered: boolean) => {
      const now = Date.now();
      const result = evaluateAnswer(item, remembered, now);

      setData((prev) => ({
        ...prev,
        updated_at: now,
        stats: recordStudyAnswerStats(prev.stats, now),
        items: prev.items.map((entry) =>
          entry.id === item.id ? result.updated : entry
        ),
      }));

      sessionAnswersRef.current += 1;
      if (sessionAnswersRef.current % 5 === 0) {
        scheduleDebouncedDriveSync(1200);
      }

      return result;
    },
    [scheduleDebouncedDriveSync]
  );

  const handleUndo = useCallback((previousItem: MeaningItem) => {
    const now = Date.now();
    setData((prev) => ({
      ...prev,
      updated_at: now,
      items: prev.items.map((entry) =>
        entry.id === previousItem.id ? previousItem : entry
      ),
    }));
  }, []);

  const handleExitStudy = useCallback(() => {
    setScreen('home');
    if (sessionAnswersRef.current > 0) {
      scheduleDebouncedDriveSync(400);
    }
  }, [scheduleDebouncedDriveSync]);

  const handleToggleExtra = useCallback(
    (include: boolean) => {
      setData((prev) => ({
        ...prev,
        updated_at: Date.now(),
        includeExtra: include,
      }));
      scheduleDebouncedDriveSync(1200);
    },
    [scheduleDebouncedDriveSync]
  );

  const handleImportCsvFile = useCallback(
    async (file: File) => {
      try {
        const text = await decodeCsvFile(file);
        const parsed = parseLeapCsv(text);

        setData((prev) => {
          const existingMap = new Map(prev.items.map((item) => [item.id, item]));
          const mergedItems = parsed.items.map((csvItem) => {
            const existing = existingMap.get(csvItem.id);
            if (
              existing &&
              csvItem.tank_count === 0 &&
              !csvItem.is_mastered &&
              (existing.tank_count > 0 || existing.is_mastered) &&
              existing.word === csvItem.word
            ) {
              return {
                ...csvItem,
                tank_count: existing.tank_count,
                is_mastered: existing.is_mastered,
                next_review_at: existing.next_review_at,
                last_reviewed_at: existing.last_reviewed_at,
              };
            }
            return csvItem;
          });

          return {
            ...prev,
            updated_at: Date.now(),
            datasetSource: 'csv',
            datasetLabel: file.name.replace(/\.csv$/i, ''),
            items: mergedItems,
          };
        });

        showToast(`${parsed.wordCount}語 / ${parsed.items.length}意味を読み込みました`);
        scheduleDebouncedDriveSync(1200);
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'CSVの読み込みに失敗しました',
          'error'
        );
      }
    },
    [scheduleDebouncedDriveSync, showToast]
  );

  const handleExportCsv = useCallback(() => {
    const csv = exportItemsToCsv(data.items);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'leap_tank_progress_export.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('進捗CSVをダウンロードしました');
  }, [data.items, showToast]);

  const handleResetProgress = useCallback(() => {
    const now = Date.now();
    setData((prev) => ({
      ...prev,
      updated_at: now,
      stats: {
        todayCount: 0,
        streak: 0,
        lastStudyDate: null,
      },
      items: prev.items.map((item) => ({
        ...item,
        tank_count: 0,
        is_mastered: false,
        next_review_at: null,
        last_reviewed_at: null,
      })),
    }));
    showToast('学習進捗をリセットしました');
    scheduleDebouncedDriveSync(600);
  }, [scheduleDebouncedDriveSync, showToast]);

  const handleSaveClientId = useCallback((clientId: string) => {
    saveGoogleClientId(clientId);
    setSavedClientId(clientId.trim());
  }, []);

  return (
    <div className="min-h-[100dvh] bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-50">
      {/* Desktop & Mobile Header (hidden during active Study focus mode) */}
      {screen !== 'study' && (
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur-md dark:border-slate-800 dark:bg-slate-950/90">
          <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6">
            {/* Zone 1: Single-line Brand Wordmark */}
            <button
              type="button"
              onClick={() => setScreen('home')}
              className="font-display text-lg font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0 dark:text-slate-50"
            >
              LEAP Tank
            </button>

            {/* Zone 2: Clean single-line text nav links (Desktop) */}
            <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
              {(
                [
                  { id: 'home', label: 'ホーム' },
                  { id: 'words', label: '単語一覧' },
                  { id: 'settings', label: '設定' },
                ] as Array<{ id: AppScreen; label: string }>
              ).map((tab) => {
                const active = screen === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setScreen(tab.id)}
                    className={`relative py-1 transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'text-blue-600 font-semibold dark:text-blue-400'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </nav>

            {/* Zone 3: Primary CTA */}
            <div className="flex items-center shrink-0">
              <button
                type="button"
                onClick={() => handleStartStudy('mixed', false)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700 whitespace-nowrap shrink-0 dark:bg-blue-500 dark:hover:bg-blue-600"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>学習をはじめる</span>
              </button>
            </div>
          </div>
        </header>
      )}

      {/* Main Content */}
      <div
        className={`mx-auto max-w-6xl px-4 sm:px-6 ${
          screen === 'study' ? '' : 'py-5 pb-24 md:py-8 md:pb-12'
        }`}
      >
        {screen === 'home' && (
          <HomeView
            data={data}
            driveStatus={driveStatus}
            driveUser={driveUser}
            lastSyncedAt={lastSyncedAt}
            driveError={driveError}
            hasClientId={true}
            onGoogleLogin={handleGoogleLogin}
            onManualSyncUp={() => syncUpToDrive(data)}
            onStartStudy={handleStartStudy}
            onToggleExtra={handleToggleExtra}
            onImportCsvFile={handleImportCsvFile}
            onOpenSettings={() => setScreen('settings')}
          />
        )}

        {screen === 'study' && (
          <StudyView
            key={sessionId}
            initialQueue={studyQueueSnapshot}
            itemsMap={itemsMap}
            mode={studyMode}
            reviewAhead={studyReviewAhead}
            onAnswer={handleAnswer}
            onUndo={handleUndo}
            onExit={handleExitStudy}
            onSwitchToHard={() => handleStartStudy('hard_challenge', false)}
          />
        )}

        {screen === 'words' && (
          <WordsView items={data.items} includeExtra={data.includeExtra} />
        )}

        {screen === 'settings' && (
          <SettingsView
            data={data}
            theme={theme}
            onChangeTheme={setTheme}
            envClientId={envClientId}
            savedClientId={savedClientId}
            onSaveClientId={handleSaveClientId}
            driveStatus={driveStatus}
            driveUser={driveUser}
            lastSyncedAt={lastSyncedAt}
            driveError={driveError}
            onGoogleLogin={handleGoogleLogin}
            onGoogleLogout={handleGoogleLogout}
            onManualSaveDrive={() => syncUpToDrive(data)}
            onManualRestoreDrive={handleManualRestoreDrive}
            onImportCsvFile={handleImportCsvFile}
            onExportCsv={handleExportCsv}
            onResetProgress={handleResetProgress}
          />
        )}
      </div>

      {/* Mobile Fixed Bottom Tab Bar (Thumb Zone, hidden during active study) */}
      {screen !== 'study' && (
        <nav
          aria-label="メインナビゲーション"
          className="fixed bottom-0 left-0 right-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur-md md:hidden pb-safe dark:border-slate-800 dark:bg-slate-950/95"
        >
          <div className="grid h-14 grid-cols-3 items-center">
            <button
              type="button"
              onClick={() => setScreen('home')}
              className={`flex h-full flex-col items-center justify-center gap-0.5 ${
                screen === 'home'
                  ? 'text-blue-600 dark:text-blue-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Home className="h-5 w-5" />
              <span className="text-[11px] font-semibold">ホーム</span>
            </button>

            <button
              type="button"
              onClick={() => setScreen('words')}
              className={`flex h-full flex-col items-center justify-center gap-0.5 ${
                screen === 'words'
                  ? 'text-blue-600 dark:text-blue-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <BookOpen className="h-5 w-5" />
              <span className="text-[11px] font-semibold">単語一覧</span>
            </button>

            <button
              type="button"
              onClick={() => setScreen('settings')}
              className={`flex h-full flex-col items-center justify-center gap-0.5 ${
                screen === 'settings'
                  ? 'text-blue-600 dark:text-blue-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Settings className="h-5 w-5" />
              <span className="text-[11px] font-semibold">設定</span>
            </button>
          </div>
        </nav>
      )}

      {/* Drive Conflict Resolution Modal */}
      {conflictPayload && (
        <DriveConflictModal
          localData={data}
          cloudData={conflictPayload.cloudData}
          onChooseCloud={() => {
            setData(conflictPayload.cloudData);
            const nowTs = Date.now();
            setLastSyncedAt(nowTs);
            saveLastSyncTimestamp(nowTs);
            setDriveStatus('saved');
            setConflictPayload(null);
            showToast('Googleドライブのデータで復元しました');
          }}
          onChooseLocal={() => {
            const targetFileId = conflictPayload.cloudFileId;
            setConflictPayload(null);
            syncUpToDrive(data, targetFileId);
            showToast('この端末のデータをGoogleドライブへ保存しました');
          }}
        />
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`fixed top-16 left-1/2 z-50 -translate-x-1/2 rounded-xl px-4 py-2.5 text-xs font-semibold shadow-lg whitespace-nowrap ${
            toast.tone === 'error'
              ? 'bg-rose-600 text-white'
              : 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
          }`}
        >
          {toast.message}
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}
