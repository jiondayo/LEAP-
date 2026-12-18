import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  Cloud,
  Download,
  LogOut,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  AppProgressData,
  DriveSyncStatus,
  DriveUserInfo,
  ThemePreference,
} from '../types/vocab';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsViewProps {
  data: AppProgressData;
  theme: ThemePreference;
  onChangeTheme: (theme: ThemePreference) => void;
  envClientId: string;
  savedClientId: string;
  onSaveClientId: (clientId: string) => void;
  driveStatus: DriveSyncStatus;
  driveUser: DriveUserInfo | null;
  lastSyncedAt: number | null;
  driveError: string | null;
  onGoogleLogin: () => void;
  onGoogleLogout: () => void;
  onManualSaveDrive: () => void;
  onManualRestoreDrive: () => void;
  onImportCsvFile: (file: File) => void;
  onExportCsv: () => void;
  onResetProgress: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  data,
  theme,
  onChangeTheme,
  envClientId,
  savedClientId,
  onSaveClientId,
  driveStatus,
  driveUser,
  lastSyncedAt,
  driveError,
  onGoogleLogin,
  onGoogleLogout,
  onManualSaveDrive,
  onManualRestoreDrive,
  onImportCsvFile,
  onExportCsv,
  onResetProgress,
}) => {
  const [clientIdInput, setClientIdInput] = useState(savedClientId);
  const [showResetModal, setShowResetModal] = useState(false);
  const [showRestoreConfirm, setShowRestoreConfirm] = useState(false);
  const [clientSavedFlash, setClientSavedFlash] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const effectiveClientId = (envClientId || savedClientId).trim();
  const wordCount = new Set(data.items.map((i) => i.wordId)).size;

  const handleSaveClientIdSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveClientId(clientIdInput);
    setClientSavedFlash(true);
    window.setTimeout(() => setClientSavedFlash(false), 2000);
  };

  const handleCsvChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onImportCsvFile(file);
      e.target.value = '';
    }
  };

  const formattedSyncTime = lastSyncedAt
    ? new Date(lastSyncedAt).toLocaleString('ja-JP')
    : 'まだ同期されていません';

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
          設定・データ管理
        </h1>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Googleドライブ同期、CSVマスタの読み込み、表示テーマを設定できます。
        </p>
      </div>

      {/* Google Drive Sync */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-slate-50">
              <Cloud className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              <span>Googleドライブ同期</span>
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              アプリ専用の保存ファイル（leap_tank_app_progress.json）を Googleドライブに保存・復元します。
            </p>
          </div>
        </div>

        <div className="rounded-xl bg-slate-50 p-4 space-y-2 text-xs dark:bg-slate-950/60">
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-500 dark:text-slate-400">接続状態</span>
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              {driveStatus === 'disconnected' && '未ログイン（ローカル保存中）'}
              {driveStatus === 'ready' && 'ログイン済み'}
              {driveStatus === 'syncing' && '同期中...'}
              {driveStatus === 'saved' && '保存済み'}
              {driveStatus === 'error' && 'エラー'}
            </span>
          </div>
          {driveUser?.emailAddress && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400">アカウント</span>
              <span className="font-mono text-slate-700 dark:text-slate-300">
                {driveUser.emailAddress}
              </span>
            </div>
          )}
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-500 dark:text-slate-400">最終同期日時</span>
            <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
              {formattedSyncTime}
            </span>
          </div>
          {driveError && (
            <p className="pt-1 text-xs font-medium text-rose-600 dark:text-rose-400">
              {driveError}
            </p>
          )}
        </div>

        {driveStatus === 'disconnected' ? (
          <button
            type="button"
            onClick={onGoogleLogin}
            className="inline-flex min-h-[44px] items-center justify-center gap-2.5 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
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
            <span>Googleでログイン</span>
          </button>
        ) : (
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={onManualSaveDrive}
              disabled={driveStatus === 'syncing'}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50 dark:bg-blue-500 dark:hover:bg-blue-600"
            >
              <RefreshCw className={`h-4 w-4 ${driveStatus === 'syncing' ? 'animate-spin' : ''}`} />
              <span>今すぐドライブに保存</span>
            </button>
            <button
              type="button"
              onClick={() => setShowRestoreConfirm(true)}
              disabled={driveStatus === 'syncing'}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Download className="h-4 w-4" />
              <span>ドライブから復元</span>
            </button>
            <button
              type="button"
              onClick={onGoogleLogout}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
            >
              <LogOut className="h-4 w-4" />
              <span>ログアウト</span>
            </button>
          </div>
        )}

        {/* Client ID configuration (optional override when using custom GCP project) */}
        <form onSubmit={handleSaveClientIdSubmit} className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
          <label
            htmlFor="google-client-id"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
          >
            カスタム Google クライアントID {envClientId ? '（環境変数設定済み）' : '（通常は入力不要・自動設定済み）'}
          </label>
          {envClientId ? (
            <p className="font-mono text-xs text-slate-500 dark:text-slate-400 break-all">
              環境変数 VITE_GOOGLE_CLIENT_ID が適用されています。
            </p>
          ) : (
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id="google-client-id"
                type="text"
                value={clientIdInput}
                onChange={(e) => setClientIdInput(e.target.value)}
                placeholder="xxxxxxxxxx.apps.googleusercontent.com"
                className="min-h-[44px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-xs font-mono text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
              <button
                type="submit"
                className="min-h-[44px] rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-200"
              >
                {clientSavedFlash ? '保存しました' : 'クライアントIDを保存'}
              </button>
            </div>
          )}
        </form>
      </section>

      {/* CSV Master Data */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4 dark:border-slate-800 dark:bg-slate-900">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">
            単語データ（CSVインポート / バックアップ）
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            現在: {data.datasetLabel}（{wordCount}語 / {data.items.length}意味）
          </p>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,text/csv"
          onChange={handleCsvChange}
          className="hidden"
        />

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Upload className="h-4 w-4" />
            <span>CSVファイルを読み込む</span>
          </button>

          <button
            type="button"
            onClick={onExportCsv}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Download className="h-4 w-4" />
            <span>進捗をCSV書き出し</span>
          </button>
        </div>
      </section>

      {/* Theme & PWA Install */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">
              外観テーマ・アプリインストール
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              OS設定連動またはライト / ダークを切り替えられます。
            </p>
          </div>
          <PWAInstallButton />
        </div>

        <div className="inline-flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
          {(
            [
              { id: 'system', label: 'OSに合わせる' },
              { id: 'light', label: 'ライト' },
              { id: 'dark', label: 'ダーク' },
            ] as Array<{ id: ThemePreference; label: string }>
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChangeTheme(opt.id)}
              className={`min-h-[40px] rounded-lg px-4 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                theme === opt.id
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-slate-50'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-50'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </section>

      {/* Reset Progress */}
      <section className="rounded-2xl border border-rose-200 bg-white p-5 sm:p-6 space-y-3 dark:border-rose-900/50 dark:bg-slate-900">
        <h2 className="text-base font-bold text-rose-700 dark:text-rose-400">
          学習データのリセット
        </h2>
        <p className="text-xs text-slate-600 dark:text-slate-400">
          すべての意味のタンク数・習得状態・連続学習日数を 0 に戻します（読み込んだ単語一覧自体は保持されます）。
        </p>
        <button
          type="button"
          onClick={() => setShowResetModal(true)}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300 dark:hover:bg-rose-950"
        >
          <Trash2 className="h-4 w-4" />
          <span>学習進捗をリセット</span>
        </button>
      </section>

      {/* Reset Confirmation Modal */}
      {showResetModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-dialog-title"
        >
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2.5 text-rose-600 dark:text-rose-400">
              <AlertTriangle className="h-5 w-5 shrink-0" />
              <h3 id="reset-dialog-title" className="text-base font-bold">
                進捗をリセットしますか？
              </h3>
            </div>
            <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
              現在のタンク数、習得完了記録、連続学習日数がすべて初期状態に戻ります。この操作は元に戻せません。
            </p>
            <div className="mt-6 flex gap-2.5">
              <button
                type="button"
                onClick={() => setShowResetModal(false)}
                className="min-h-[44px] flex-1 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                キャンセル
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowResetModal(false);
                  onResetProgress();
                }}
                className="min-h-[44px] flex-1 rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700"
              >
                リセットする
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Restore from Drive Confirmation Modal */}
      {showRestoreConfirm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="restore-dialog-title"
        >
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <h3 id="restore-dialog-title" className="text-base font-bold text-slate-900 dark:text-slate-50">
              Googleドライブから復元しますか？
            </h3>
            <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
              この端末に保存されている現在の進捗は、Googleドライブ上のファイル（leap_tank_app_progress.json）の内容で上書きされます。
            </p>
            <div className="mt-6 flex gap-2.5">
              <button
                type="button"
                onClick={() => setShowRestoreConfirm(false)}
                className="min-h-[44px] flex-1 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                キャンセル
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowRestoreConfirm(false);
                  onManualRestoreDrive();
                }}
                className="min-h-[44px] flex-1 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
              >
                復元する
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
