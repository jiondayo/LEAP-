import React from 'react';
import { Cloud, HardDrive } from 'lucide-react';
import { AppProgressData } from '../types/vocab';

interface DriveConflictModalProps {
  localData: AppProgressData;
  cloudData: AppProgressData;
  onChooseCloud: () => void;
  onChooseLocal: () => void;
}

function summarize(data: AppProgressData) {
  const mastered = data.items.filter((i) => i.is_mastered).length;
  return {
    mastered,
    total: data.items.length,
    updatedText: new Date(data.updated_at).toLocaleString('ja-JP'),
    streak: data.stats.streak,
  };
}

export const DriveConflictModal: React.FC<DriveConflictModalProps> = ({
  localData,
  cloudData,
  onChooseCloud,
  onChooseLocal,
}) => {
  const local = summarize(localData);
  const cloud = summarize(cloudData);
  const cloudIsNewer = cloudData.updated_at >= localData.updated_at;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drive-conflict-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <h3
          id="drive-conflict-title"
          className="text-lg font-bold text-slate-900 dark:text-slate-50"
        >
          どちらの学習データを使いますか？
        </h3>
        <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
          Googleドライブ上に既存のバックアップが見つかりました。新しい方のデータをおすすめします。
        </p>

        <div className="mt-4 space-y-3">
          <div className="rounded-xl border border-slate-200 p-3.5 dark:border-slate-700">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-sm font-bold text-blue-600 dark:text-blue-400">
                <Cloud className="h-4 w-4" />
                <span>Googleドライブ</span>
              </span>
              {cloudIsNewer && (
                <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                  新しいデータ
                </span>
              )}
            </div>
            <p className="mt-1.5 font-mono text-xs text-slate-600 dark:text-slate-300">
              更新: {cloud.updatedText} · 満タン {cloud.mastered}/{cloud.total}件 · 連続 {cloud.streak}日
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 p-3.5 dark:border-slate-700">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-800 dark:text-slate-200">
                <HardDrive className="h-4 w-4" />
                <span>この端末（ローカル）</span>
              </span>
              {!cloudIsNewer && (
                <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                  新しいデータ
                </span>
              )}
            </div>
            <p className="mt-1.5 font-mono text-xs text-slate-600 dark:text-slate-300">
              更新: {local.updatedText} · 満タン {local.mastered}/{local.total}件 · 連続 {local.streak}日
            </p>
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
          <button
            type="button"
            onClick={onChooseCloud}
            className="min-h-[44px] flex-1 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600"
          >
            ドライブを読み込む
          </button>
          <button
            type="button"
            onClick={onChooseLocal}
            className="min-h-[44px] flex-1 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            この端末を優先
          </button>
        </div>
      </div>
    </div>
  );
};
