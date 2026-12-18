import React, { useRef } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Cloud,
  CloudOff,
  Flame,
  RefreshCw,
  Upload,
} from 'lucide-react';
import {
  AppProgressData,
  DriveSyncStatus,
  DriveUserInfo,
  MeaningLevel,
  StudyMode,
} from '../types/vocab';
import {
  computeLevelStats,
  computeWordCompletionStats,
  getEffectiveStats,
} from '../utils/srs';
import { PWAInstallButton } from './PWAInstallButton';

interface HomeViewProps {
  data: AppProgressData;
  driveStatus: DriveSyncStatus;
  driveUser: DriveUserInfo | null;
  lastSyncedAt: number | null;
  driveError: string | null;
  hasClientId: boolean;
  onGoogleLogin: () => void;
  onManualSyncUp: () => void;
  onStartStudy: (mode: StudyMode, reviewAhead?: boolean) => void;
  onToggleExtra: (include: boolean) => void;
  onImportCsvFile: (file: File) => void;
  onOpenSettings: () => void;
}

function formatSyncTime(ts: number | null): string {
  if (!ts) return '未同期';
  const d = new Date(ts);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${mm}/${dd} ${hh}:${min}`;
}

export const HomeView: React.FC<HomeViewProps> = ({
  data,
  driveStatus,
  driveUser,
  lastSyncedAt,
  driveError,
  hasClientId,
  onGoogleLogin,
  onManualSyncUp,
  onStartStudy,
  onToggleExtra,
  onImportCsvFile,
  onOpenSettings,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const now = Date.now();
  const effectiveStats = getEffectiveStats(data.stats, now);
  const levelStats = computeLevelStats(data.items, now);
  const wordCompletion = computeWordCompletionStats(data.items, data.includeExtra);

  const totalDue =
    levelStats.NORMAL.due +
    levelStats.HARD.due +
    (data.includeExtra ? levelStats.EXTRA.due : 0);

  const totalRemaining =
    levelStats.NORMAL.total -
    levelStats.NORMAL.mastered +
    (levelStats.HARD.total - levelStats.HARD.mastered) +
    (data.includeExtra ? levelStats.EXTRA.total - levelStats.EXTRA.mastered : 0);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onImportCsvFile(file);
      e.target.value = '';
    }
  };

  const renderLevelCard = (
    level: MeaningLevel,
    stepLabel: string,
    subtitle: string,
    barColorClass: string,
    accentTextClass: string,
    buttonClass: string,
    mode: StudyMode
  ) => {
    const stat = levelStats[level];
    const hasDue = stat.due > 0;
    const hasUnmastered = stat.mastered < stat.total;

    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-semibold">
              <span className={accentTextClass}>{stepLabel}</span>
              <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                ·
              </span>
              <span className="text-slate-500 dark:text-slate-400">{subtitle}</span>
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-50">
                {stat.mastered}
              </span>
              <span className="font-mono text-sm tabular-nums text-slate-500 dark:text-slate-400">
                / {stat.total} 意味完了（{stat.percent}%）
              </span>
            </div>
          </div>

          <div className="text-right shrink-0">
            <span className="font-mono text-xs font-medium tabular-nums text-slate-500 dark:text-slate-400">
              学習対象 {stat.due}件
            </span>
          </div>
        </div>

        <div className="mt-3.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
          <div
            className={`h-full rounded-full transition-all duration-300 ${barColorClass}`}
            style={{ width: `${stat.percent}%` }}
          />
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {level === 'NORMAL'
              ? '満タン 5回 · まだで 0リセット'
              : '満タン 3回 · まだで -1（0未満なし）'}
          </span>

          {level !== 'EXTRA' ? (
            hasDue ? (
              <button
                type="button"
                onClick={() => onStartStudy(mode, false)}
                className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors active:scale-[0.98] whitespace-nowrap shrink-0 ${buttonClass}`}
              >
                <span>{level === 'NORMAL' ? 'STEP1 を学習' : 'STEP2 に挑戦'}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            ) : hasUnmastered ? (
              <button
                type="button"
                onClick={() => onStartStudy(mode, true)}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <span>復習を前倒し</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            ) : (
              <span className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="h-4 w-4" />
                <span>全意味 満タン達成</span>
              </span>
            )
          ) : (
            <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-3 select-none">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                学習対象に含める
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={data.includeExtra}
                onClick={() => onToggleExtra(!data.includeExtra)}
                className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                  data.includeExtra
                    ? 'bg-violet-600 dark:bg-violet-500'
                    : 'bg-slate-200 dark:bg-slate-700'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform ${
                    data.includeExtra ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </label>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Top sync & quick install strip */}
      <section className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-3 min-w-0">
          {driveStatus === 'disconnected' ? (
            <CloudOff className="h-5 w-5 text-slate-400 shrink-0" />
          ) : (
            <Cloud
              className={`h-5 w-5 shrink-0 ${
                driveStatus === 'error'
                  ? 'text-rose-500'
                  : driveStatus === 'syncing'
                    ? 'text-blue-500'
                    : 'text-emerald-600 dark:text-emerald-400'
              }`}
            />
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-50">
              <span>
                {driveStatus === 'disconnected'
                  ? 'ローカル保存モード'
                  : driveUser?.displayName || driveUser?.emailAddress || 'Googleドライブ連携中'}
              </span>
              <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                ·
              </span>
              <span className="font-normal text-xs text-slate-500 dark:text-slate-400">
                {driveStatus === 'disconnected' && 'この端末に自動保存'}
                {driveStatus === 'ready' && `接続済み（最終同期: ${formatSyncTime(lastSyncedAt)}）`}
                {driveStatus === 'syncing' && '同期中...'}
                {driveStatus === 'saved' && `保存済み（${formatSyncTime(lastSyncedAt)}）`}
                {driveStatus === 'error' && (driveError || '同期エラー')}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <PWAInstallButton compact />
          {driveStatus === 'disconnected' ? (
            <button
              type="button"
              onClick={hasClientId ? onGoogleLogin : onOpenSettings}
              className="inline-flex min-h-[44px] items-center gap-2.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50 active:scale-[0.98] whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
            >
              <svg className="h-4 w-4 shrink-0" viewBox="0 0 48 48" aria-hidden="true">
                <path
                  fill="#EA4335"
                  d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                />
                <path
                  fill="#4285F4"
                  d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                />
                <path
                  fill="#FBBC05"
                  d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                />
                <path
                  fill="#34A853"
                  d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                />
              </svg>
              <span>{hasClientId ? 'Googleでログイン' : 'Google連携を設定'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onManualSyncUp}
              disabled={driveStatus === 'syncing'}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${driveStatus === 'syncing' ? 'animate-spin' : ''}`} />
              <span>今すぐ保存</span>
            </button>
          )}
        </div>
      </section>

      {/* Primary Hero / Mixed Start + Daily Stats */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-stretch">
        <div className="lg:col-span-7 flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div>
            <p className="text-xs font-semibold text-blue-600 dark:text-blue-400">
              {data.datasetLabel}
            </p>
            <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 text-balance sm:text-3xl dark:text-slate-50">
              自分のペースで意味タンクを満タンに
            </h1>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              制限時間はありません。意味ごとにスワイプして忘却曲線に沿った復習で定着させましょう。
            </p>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            {totalDue > 0 ? (
              <button
                type="button"
                onClick={() => onStartStudy('mixed', false)}
                className="inline-flex min-h-[48px] flex-1 sm:flex-none items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-700 active:scale-[0.98] whitespace-nowrap dark:bg-blue-500 dark:hover:bg-blue-600"
              >
                <span>今日の学習をはじめる（{totalDue}件）</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            ) : totalRemaining > 0 ? (
              <button
                type="button"
                onClick={() => onStartStudy('mixed', true)}
                className="inline-flex min-h-[48px] flex-1 sm:flex-none items-center justify-center gap-2 rounded-xl bg-slate-900 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-slate-800 active:scale-[0.98] whitespace-nowrap dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-200"
              >
                <span>今日の復習は完了！前倒しで練習</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            ) : (
              <div className="inline-flex min-h-[48px] items-center gap-2 text-sm font-semibold text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="h-5 w-5" />
                <span>すべての対象意味を習得しました</span>
              </div>
            )}

            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,text/csv"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <Upload className="h-4 w-4 shrink-0" />
                <span>全一覧CSVを読み込む</span>
              </button>
            </div>
          </div>
        </div>

        {/* Minimalist KPI Grid */}
        <div className="lg:col-span-5 grid grid-cols-3 lg:grid-cols-2 gap-3">
          <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              今日の学習数
            </span>
            <div className="mt-3 flex items-baseline gap-1">
              <span className="font-mono text-2xl sm:text-3xl font-bold tabular-nums text-slate-900 dark:text-slate-50">
                {effectiveStats.todayCount}
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">問</span>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
            <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400">
              <Flame className="h-3.5 w-3.5 text-amber-500" />
              <span>連続学習</span>
            </span>
            <div className="mt-3 flex items-baseline gap-1">
              <span className="font-mono text-2xl sm:text-3xl font-bold tabular-nums text-slate-900 dark:text-slate-50">
                {effectiveStats.streak}
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">日</span>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 lg:col-span-2 dark:border-slate-800 dark:bg-slate-900">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              完了単語数（対象意味すべて満タン）
            </span>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="font-mono text-2xl sm:text-3xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                {wordCompletion.completedWords}
              </span>
              <span className="font-mono text-sm tabular-nums text-slate-500 dark:text-slate-400">
                / {wordCompletion.totalWords} 語
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Level Progress Cards */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">
            ステップ別タンク状況
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            まずは STEP1 の満タンを目標に
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {renderLevelCard(
            'NORMAL',
            'STEP 1 : NORMAL',
            '1番目の意味',
            'bg-blue-600 dark:bg-blue-500',
            'text-blue-600 dark:text-blue-400',
            'bg-blue-600 text-white hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600',
            'normal_first'
          )}

          {renderLevelCard(
            'HARD',
            'STEP 2 : HARD',
            '2・3番目の意味',
            'bg-amber-500 dark:bg-amber-400',
            'text-amber-600 dark:text-amber-400',
            'bg-amber-600 text-white hover:bg-amber-700 dark:bg-amber-500 dark:hover:bg-amber-600',
            'hard_challenge'
          )}

          {renderLevelCard(
            'EXTRA',
            'EXTRA（任意）',
            '4番目以降の意味',
            'bg-violet-600 dark:bg-violet-400',
            'text-violet-600 dark:text-violet-400',
            'bg-violet-600 text-white hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-600',
            'mixed'
          )}
        </div>
      </section>
    </div>
  );
};
