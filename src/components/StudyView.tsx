import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  RotateCcw,
  Volume2,
  X,
} from 'lucide-react';
import { MeaningItem, StudyMode } from '../types/vocab';
import { evaluateAnswer, formatNextReviewLabel } from '../utils/srs';
import { speakEnglishWord, stopSpeech } from '../utils/speech';
import { TankGauge } from './TankGauge';

interface StudyViewProps {
  initialQueue: MeaningItem[];
  itemsMap: Map<string, MeaningItem>;
  mode: StudyMode;
  reviewAhead: boolean;
  onAnswer: (item: MeaningItem, remembered: boolean) => {
    updated: MeaningItem;
    requeueInSession: boolean;
  };
  onUndo: (previousItem: MeaningItem) => void;
  onExit: () => void;
  onSwitchToHard?: () => void;
}

interface UndoEntry {
  itemBefore: MeaningItem;
  queueSnapshot: string[];
  answeredDelta: number;
}

export const StudyView: React.FC<StudyViewProps> = ({
  initialQueue,
  itemsMap,
  mode,
  reviewAhead,
  onAnswer,
  onUndo,
  onExit,
  onSwitchToHard,
}) => {
  const [queueIds, setQueueIds] = useState<string[]>(() => initialQueue.map((i) => i.id));
  const [answeredCount, setAnsweredCount] = useState(0);
  const [sessionTotalTarget, setSessionTotalTarget] = useState(initialQueue.length);
  const [isFlipped, setIsFlipped] = useState(false);
  const [undoStack, setUndoStack] = useState<UndoEntry[]>([]);

  // Swipe drag state (compositor transform only)
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [exitDirection, setExitDirection] = useState<'left' | 'right' | null>(null);

  const pointerStartRef = useRef<{ x: number; y: number; id: number } | null>(null);
  const isAnimatingRef = useRef(false);

  const currentId = queueIds[0] ?? null;
  const currentItem = currentId ? itemsMap.get(currentId) ?? null : null;

  useEffect(() => {
    return () => {
      stopSpeech();
    };
  }, []);

  const handleFlip = useCallback(() => {
    if (!currentItem || isAnimatingRef.current) return;
    setIsFlipped((prev) => {
      const next = !prev;
      if (next) {
        speakEnglishWord(currentItem.word);
      }
      return next;
    });
  }, [currentItem]);

  const handlePlayAudio = useCallback(
    (e: React.MouseEvent | React.PointerEvent) => {
      e.stopPropagation();
      if (!currentItem) return;
      speakEnglishWord(currentItem.word);
    },
    [currentItem]
  );

  const commitAnswer = useCallback(
    (remembered: boolean) => {
      if (!currentItem || isAnimatingRef.current) return;
      isAnimatingRef.current = true;
      setExitDirection(remembered ? 'right' : 'left');
      stopSpeech();

      const snapshot = [...queueIds];
      const itemBefore = { ...currentItem };

      window.setTimeout(() => {
        const { requeueInSession } = onAnswer(itemBefore, remembered);

        setUndoStack((prev) => [
          ...prev.slice(-9),
          { itemBefore, queueSnapshot: snapshot, answeredDelta: 1 },
        ]);

        setQueueIds((prev) => {
          const rest = prev.slice(1);
          if (requeueInSession) {
            // Re-insert within this session 5 to 10 cards later
            const offset = Math.min(rest.length, 5 + Math.floor(Math.random() * 6));
            const nextQueue = [...rest];
            nextQueue.splice(offset, 0, itemBefore.id);
            return nextQueue;
          }
          return rest;
        });

        if (requeueInSession) {
          setSessionTotalTarget((t) => t + 1);
        }
        setAnsweredCount((c) => c + 1);
        setIsFlipped(false);
        setDragOffset({ x: 0, y: 0 });
        setExitDirection(null);
        isAnimatingRef.current = false;
      }, 170);
    },
    [currentItem, onAnswer, queueIds]
  );

  const handleUndoLast = useCallback(() => {
    if (undoStack.length === 0 || isAnimatingRef.current) return;
    const last = undoStack[undoStack.length - 1];
    onUndo(last.itemBefore);
    setQueueIds(last.queueSnapshot);
    setAnsweredCount((c) => Math.max(0, c - last.answeredDelta));
    setUndoStack((prev) => prev.slice(0, -1));
    setIsFlipped(false);
    setDragOffset({ x: 0, y: 0 });
  }, [onUndo, undoStack]);

  // Keyboard shortcuts for desktop comfort
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!currentItem) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        handleFlip();
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        commitAnswer(true);
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        commitAnswer(false);
      } else if (e.key.toLowerCase() === 'a') {
        e.preventDefault();
        speakEnglishWord(currentItem.word);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [commitAnswer, currentItem, handleFlip]);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!currentItem || isAnimatingRef.current) return;
    if ((e.target as HTMLElement).closest('button')) return;
    pointerStartRef.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointerStartRef.current || pointerStartRef.current.id !== e.pointerId) return;
    const dx = e.clientX - pointerStartRef.current.x;
    const dy = e.clientY - pointerStartRef.current.y;
    setDragOffset({ x: dx, y: dy });
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointerStartRef.current || pointerStartRef.current.id !== e.pointerId) return;
    const dx = e.clientX - pointerStartRef.current.x;
    const dy = e.clientY - pointerStartRef.current.y;
    pointerStartRef.current = null;
    setIsDragging(false);

    if (Math.abs(dx) >= 88) {
      commitAnswer(dx > 0);
      return;
    }

    setDragOffset({ x: 0, y: 0 });
    if (Math.hypot(dx, dy) < 10) {
      handleFlip();
    }
  };

  const onPointerCancel = () => {
    pointerStartRef.current = null;
    setIsDragging(false);
    setDragOffset({ x: 0, y: 0 });
  };

  const previewRight = useMemo(
    () => (currentItem ? evaluateAnswer(currentItem, true) : null),
    [currentItem]
  );
  const previewLeft = useMemo(
    () => (currentItem ? evaluateAnswer(currentItem, false) : null),
    [currentItem]
  );

  const progressRatio =
    sessionTotalTarget > 0
      ? Math.min(100, Math.round((answeredCount / sessionTotalTarget) * 100))
      : 100;

  const modeTitle =
    mode === 'normal_first'
      ? 'STEP1: NORMAL'
      : mode === 'hard_challenge'
        ? 'STEP2: HARD'
        : 'ミックス学習';

  const swipeIntent: 'right' | 'left' | null =
    dragOffset.x > 32 ? 'right' : dragOffset.x < -32 ? 'left' : null;

  const cardTransform = exitDirection
    ? `translate3d(${exitDirection === 'right' ? 380 : -380}px, 16px, 0) rotate(${
        exitDirection === 'right' ? 14 : -14
      }deg)`
    : `translate3d(${dragOffset.x}px, ${dragOffset.y * 0.12}px, 0) rotate(${
        dragOffset.x * 0.045
      }deg)`;

  const cardOpacity = exitDirection ? 0 : Math.max(0.75, 1 - Math.abs(dragOffset.x) / 600);

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-2rem)] max-w-xl flex-col justify-between py-2 sm:py-4">
      {/* Top Progress Header */}
      <header className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onExit}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-2.5 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-50"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>ホーム</span>
          </button>

          <div className="text-center">
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              {modeTitle}
              {reviewAhead ? '（前倒し）' : ''}
            </p>
            <p className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
              回答 {answeredCount}件 · 残り {queueIds.length}件
            </p>
          </div>

          <button
            type="button"
            onClick={handleUndoLast}
            disabled={undoStack.length === 0}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-xl px-2.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 disabled:opacity-30 dark:text-slate-300 dark:hover:bg-slate-800"
            aria-label="直前の判定をやり直す"
            title="直前を戻す"
          >
            <RotateCcw className="h-4 w-4" />
            <span className="hidden sm:inline">戻す</span>
          </button>
        </div>

        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
          <div
            className="h-full rounded-full bg-blue-600 transition-all duration-200 dark:bg-blue-500"
            style={{ width: `${progressRatio}%` }}
          />
        </div>
      </header>

      {/* Main Card Arena */}
      <main className="my-4 flex flex-1 items-center justify-center">
        {!currentItem ? (
          <div className="w-full rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <h2 className="mt-4 text-xl font-bold text-slate-900 dark:text-slate-50">
              このセッションを完了しました
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              今回 {answeredCount} 件の意味を確認しました。自分のペースで積み重ねられています。
            </p>
            <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
              <button
                type="button"
                onClick={onExit}
                className="inline-flex min-h-[48px] items-center justify-center rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600"
              >
                ホームへ戻る
              </button>
              {mode === 'normal_first' && onSwitchToHard && (
                <button
                  type="button"
                  onClick={onSwitchToHard}
                  className="inline-flex min-h-[48px] items-center justify-center rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  STEP2: HARD に進む
                </button>
              )}
            </div>
          </div>
        ) : (
          <div
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerCancel}
            style={{
              transform: cardTransform,
              opacity: cardOpacity,
              transition: isDragging
                ? 'none'
                : 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1), opacity 180ms ease-out',
              touchAction: 'pan-y',
            }}
            className={`relative flex min-h-[370px] sm:min-h-[410px] w-full cursor-pointer select-none flex-col justify-between rounded-3xl border bg-white p-6 sm:p-8 shadow-sm ${
              swipeIntent === 'right'
                ? 'border-emerald-400 dark:border-emerald-500'
                : swipeIntent === 'left'
                  ? 'border-rose-400 dark:border-rose-500'
                  : 'border-slate-200 dark:border-slate-800'
            } dark:bg-slate-900`}
          >
            {/* Swipe directional feedback overlay */}
            {swipeIntent && (
              <div
                className={`pointer-events-none absolute top-5 ${
                  swipeIntent === 'right' ? 'left-6 text-emerald-600 dark:text-emerald-400' : 'right-6 text-rose-600 dark:text-rose-400'
                } text-sm font-bold`}
              >
                {swipeIntent === 'right' ? '覚えた +1' : 'まだ'}
              </div>
            )}

            {/* Top metadata (unboxed clean typography) */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  No.{currentItem.number}
                </span>
                <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                  ·
                </span>
                <span className="text-slate-600 dark:text-slate-300">
                  意味 #{currentItem.order}
                </span>
                <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                  ·
                </span>
                <span
                  className={
                    currentItem.level === 'NORMAL'
                      ? 'text-blue-600 dark:text-blue-400'
                      : currentItem.level === 'HARD'
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-violet-600 dark:text-violet-400'
                  }
                >
                  {currentItem.level}
                </span>
              </div>

              <button
                type="button"
                onClick={handlePlayAudio}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 transition-colors hover:bg-slate-100 active:scale-95 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                aria-label="発音を再生"
              >
                <Volume2 className="h-5 w-5" />
              </button>
            </div>

            {/* Center Word + Answer */}
            <div className="my-6 flex flex-1 flex-col items-center justify-center text-center">
              <h2 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight text-slate-900 dark:text-slate-50 break-words max-w-full">
                {currentItem.word}
              </h2>

              {isFlipped ? (
                <div className="mt-6 w-full space-y-3 border-t border-slate-100 pt-6 dark:border-slate-800">
                  <p className="text-xl sm:text-2xl font-bold leading-relaxed text-slate-900 dark:text-slate-50">
                    {currentItem.meaning}
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                    <span>
                      覚えた → タンク{' '}
                      <strong className="font-mono text-emerald-600 dark:text-emerald-400">
                        {previewRight?.updated.tank_count}/{currentItem.max_tank}
                      </strong>
                      （
                      {previewRight?.updated.is_mastered
                        ? '満タン完了'
                        : formatNextReviewLabel(previewRight!.updated)}
                      ）
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      まだ →{' '}
                      <strong className="font-mono text-rose-600 dark:text-rose-400">
                        {currentItem.level === 'NORMAL'
                          ? '0リセット'
                          : `${previewLeft?.updated.tank_count}/${currentItem.max_tank}`}
                      </strong>
                    </span>
                  </div>
                </div>
              ) : (
                <p className="mt-6 text-xs font-medium text-slate-400 dark:text-slate-500">
                  タップして意味を表示（音声も再生）
                </p>
              )}
            </div>

            {/* Bottom Tank Gauge */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>意味タンク</span>
                <span>
                  {currentItem.level === 'NORMAL'
                    ? 'ミスで 0 にリセット'
                    : 'ミスで -1（0未満なし）'}
                </span>
              </div>
              <TankGauge
                tankCount={currentItem.tank_count}
                maxTank={currentItem.max_tank}
                level={currentItem.level}
                size="lg"
              />
            </div>
          </div>
        )}
      </main>

      {/* Bottom One-Handed Ergonomic Controls */}
      {currentItem && (
        <footer className="space-y-2 pb-safe">
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => commitAnswer(false)}
              className="flex min-h-[58px] items-center justify-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-base font-bold text-rose-700 transition-colors hover:bg-rose-100 active:scale-[0.98] dark:border-rose-900/70 dark:bg-rose-950/50 dark:text-rose-300 dark:hover:bg-rose-950"
            >
              <X className="h-5 w-5 shrink-0" />
              <span>まだ</span>
              <span className="font-mono text-xs font-normal opacity-80">
                {currentItem.level === 'NORMAL' ? '(0へ)' : '(-1)'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => commitAnswer(true)}
              className="flex min-h-[58px] items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-3 text-base font-bold text-white transition-colors hover:bg-emerald-700 active:scale-[0.98] dark:bg-emerald-500 dark:hover:bg-emerald-600"
            >
              <Check className="h-5 w-5 shrink-0" />
              <span>覚えた</span>
              <span className="font-mono text-xs font-normal opacity-90">(+1)</span>
            </button>
          </div>
          <p className="hidden sm:block text-center text-[11px] text-slate-400 dark:text-slate-500">
            ショートカット: Space めくる · ← まだ · → 覚えた · A 音声再生
          </p>
        </footer>
      )}
    </div>
  );
};
