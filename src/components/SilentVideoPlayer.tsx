import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  VolumeX,
  X,
} from 'lucide-react';
import {
  VideoTutorial,
  formatTutorialDuration,
  getTutorialTotalSeconds,
} from '../engine/videoTutorialsEngine';
import {
  AuthenticFirmwareClone,
  DEFAULT_VIDEO_LIVE_CONTEXT,
  VideoPlayerLiveContext,
} from './video/FirmwareScreenClones';

export type { VideoPlayerLiveContext };

export interface SilentVideoPlayerProps {
  tutorial: VideoTutorial;
  autoPlay?: boolean;
  liveContext?: VideoPlayerLiveContext;
  onClose?: () => void;
  onOpenLibrary?: () => void;
}

const SPEED_OPTIONS = [0.75, 1, 1.5] as const;

export function SilentVideoPlayer({
  tutorial,
  autoPlay = false,
  liveContext,
  onClose,
  onOpenLibrary,
}: SilentVideoPlayerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [stepElapsed, setStepElapsed] = useState(0);
  const [playing, setPlaying] = useState(autoPlay);
  const [speed, setSpeed] = useState<(typeof SPEED_OPTIONS)[number]>(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [copied, setCopied] = useState(false);

  const steps = tutorial.steps;
  const safeStepIndex = Math.min(stepIndex, Math.max(0, steps.length - 1));
  const currentStep = steps[safeStepIndex];
  const totalSec = useMemo(() => getTutorialTotalSeconds(tutorial), [tutorial]);
  const resolvedLive: VideoPlayerLiveContext = liveContext || DEFAULT_VIDEO_LIVE_CONTEXT;

  // Reset when tutorial changes
  useEffect(() => {
    setStepIndex(0);
    setStepElapsed(0);
    setPlaying(autoPlay);
    setCopied(false);
  }, [tutorial.id, autoPlay]);

  // Pure visual timer (strictly silent — zero audio)
  useEffect(() => {
    if (!playing || !currentStep) return;
    const tickMs = 60;
    const timer = window.setInterval(() => {
      setStepElapsed((prev) => {
        const next = prev + (tickMs / 1000) * speed;
        if (next >= currentStep.durationSec) {
          if (safeStepIndex < steps.length - 1) {
            setStepIndex((i) => i + 1);
            return 0;
          }
          setPlaying(false);
          return currentStep.durationSec;
        }
        return next;
      });
    }, tickMs);
    return () => window.clearInterval(timer);
  }, [playing, speed, currentStep, safeStepIndex, steps.length]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const stepStartTimes = useMemo(() => {
    const starts: number[] = [];
    let acc = 0;
    for (const s of steps) {
      starts.push(acc);
      acc += Math.max(1, s.durationSec);
    }
    return starts;
  }, [steps]);

  const elapsedTotal =
    (stepStartTimes[safeStepIndex] || 0) + Math.min(stepElapsed, currentStep.durationSec);
  const progressPct = totalSec > 0 ? Math.min(100, (elapsedTotal / totalSec) * 100) : 0;
  const stepRatio =
    currentStep.durationSec > 0
      ? Math.min(1, Math.max(0, stepElapsed / currentStep.durationSec))
      : 1;

  // Click ripple animation triggers after pointer glides to target
  const showClickRipple = playing && stepRatio >= 0.4 && stepRatio <= 0.78;
  const isPressing = playing && stepRatio >= 0.46 && stepRatio <= 0.58;

  const handleScrub = (nextSec: number) => {
    const clamped = Math.max(0, Math.min(totalSec, nextSec));
    for (let i = steps.length - 1; i >= 0; i -= 1) {
      if (clamped >= stepStartTimes[i]) {
        setStepIndex(i);
        setStepElapsed(clamped - stepStartTimes[i]);
        return;
      }
    }
    setStepIndex(0);
    setStepElapsed(0);
  };

  const handlePrev = () => {
    setStepElapsed(0);
    setStepIndex((i) => Math.max(0, i - 1));
  };

  const handleNext = () => {
    setStepElapsed(0);
    setStepIndex((i) => Math.min(steps.length - 1, i + 1));
  };

  const handleRestart = () => {
    setStepIndex(0);
    setStepElapsed(0);
    setPlaying(true);
  };

  const handleToggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && containerRef.current?.requestFullscreen) {
        await containerRef.current.requestFullscreen();
      } else if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
      } else {
        setIsFullscreen((v) => !v);
      }
    } catch {
      setIsFullscreen((v) => !v);
    }
  };

  const handleCopyScript = async () => {
    if (!tutorial.copyScript) return;
    try {
      await navigator.clipboard.writeText(tutorial.copyScript);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      ref={containerRef}
      dir="rtl"
      className={`rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden flex flex-col ${
        isFullscreen ? 'fixed inset-0 z-[100] rounded-none border-0 bg-slate-950 p-4' : ''
      }`}
    >
      {/* Top Title Bar */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3 ${
          isFullscreen
            ? 'border-slate-800 bg-slate-900 text-white rounded-t-xl'
            : 'border-slate-200 bg-slate-50 text-slate-900'
        }`}
      >
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
              <VolumeX className="h-3.5 w-3.5" />
              واجهة رسمية صامتة HD
            </span>
            <span className="rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-[11px] font-bold text-sky-700">
              {tutorial.badgeAr}
            </span>
            {liveContext && (
              <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[10.5px] font-mono font-bold text-indigo-700" dir="ltr">
                {resolvedLive.routerIdentity} · {resolvedLive.serverIp}
              </span>
            )}
          </div>
          <h3 className="text-sm sm:text-base font-extrabold truncate">{tutorial.titleAr}</h3>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {onOpenLibrary && (
            <button
              type="button"
              onClick={onOpenLibrary}
              className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:border-sky-400 hover:text-sky-700 cursor-pointer"
            >
              كل الشروحات 🎬
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق المشغل"
              className="rounded-xl border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-rose-50 hover:border-rose-300 hover:text-rose-700 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Ultra-HD Official Firmware / Software Screen Clone Canvas (100% unclipped edge-to-edge) */}
      <div className="relative bg-slate-950 p-2 sm:p-3">
        <div className="relative mx-auto aspect-[16/9] max-h-[500px] w-full overflow-hidden rounded-xl border border-slate-700 shadow-2xl select-none bg-slate-900">
          <AuthenticFirmwareClone
            theme={tutorial.uiTheme}
            tutorialId={tutorial.id}
            step={currentStep}
            stepIndex={safeStepIndex}
            totalSteps={steps.length}
            stepRatio={stepRatio}
            playing={playing}
            live={resolvedLive}
          />

          {/* Focus Callout Pill */}
          <div
            dir="rtl"
            className="pointer-events-none absolute bottom-2 start-2 z-20 inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-600/95 px-2.5 py-1 text-[10.5px] sm:text-[11px] font-extrabold text-white shadow-lg"
          >
            <span className="h-2 w-2 rounded-full bg-white animate-ping" />
            <span>{currentStep.focusLabelAr}</span>
          </div>

          {/* Animated OS Mouse Cursor Arrow + Click Ripple Ring */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute z-30 transition-all duration-700 ease-out"
            style={{
              left: `${currentStep.cursorX}%`,
              top: `${currentStep.cursorY}%`,
              transform: `translate(-10%, -10%) scale(${isPressing ? 0.88 : 1})`,
            }}
          >
            <div className="relative">
              {showClickRipple && (
                <>
                  <span className="absolute -left-3 -top-3 h-7 w-7 rounded-full border-2 border-rose-400 bg-rose-500/25 animate-ping" />
                  <span className="absolute -left-1.5 -top-1.5 h-4 w-4 rounded-full border border-white/90 bg-sky-400/40" />
                </>
              )}
              <svg
                viewBox="0 0 24 24"
                className="relative h-6 w-6 sm:h-7 sm:w-7 drop-shadow-[0_2px_6px_rgba(0,0,0,0.8)]"
              >
                <path
                  d="M4 2 L4 19 L8.8 14.8 L12.2 21.2 L15 19.7 L11.7 13.5 L18.2 13.2 Z"
                  fill="#111827"
                  stroke="#FFFFFF"
                  strokeWidth="1.7"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
          </div>
        </div>
      </div>

      {/* Large Crystal-Clear Arabic Caption Banner */}
      <div className="border-t border-slate-200 bg-sky-50/90 px-4 py-3.5 sm:px-6 space-y-1">
        <div className="flex items-center justify-between gap-2 text-xs font-bold text-sky-800">
          <span>{currentStep.titleAr}</span>
          <span className="font-mono">
            الخطوة {safeStepIndex + 1} من {steps.length}
          </span>
        </div>
        <p className="text-sm sm:text-base font-bold text-slate-900 leading-relaxed">
          {currentStep.captionAr}
        </p>
      </div>

      {/* Interactive Timeline Scrubber + Controls */}
      <div className="border-t border-slate-200 bg-white px-4 py-3 space-y-3">
        <div className="space-y-1.5">
          <div className="relative h-2.5 w-full rounded-full bg-slate-200 overflow-hidden">
            <div
              className="h-full bg-gradient-to-l from-sky-500 to-emerald-500 transition-all duration-100"
              style={{ width: `${progressPct}%` }}
            />
            {stepStartTimes.slice(1).map((start, i) => (
              <span
                key={`mk-${i}`}
                className="absolute inset-y-0 w-0.5 bg-white/90"
                style={{ right: `${totalSec > 0 ? (start / totalSec) * 100 : 0}%` }}
              />
            ))}
          </div>
          <input
            type="range"
            min={0}
            max={Math.max(1, totalSec)}
            step={0.1}
            value={Math.min(elapsedTotal, totalSec)}
            onChange={(e) => handleScrub(Number(e.target.value))}
            aria-label="شريط التقدم الزمني للشرح"
            className="w-full accent-sky-600 cursor-pointer"
          />
          <div className="flex flex-wrap items-center gap-1 pt-0.5">
            {steps.map((st, idx) => (
              <button
                key={st.id}
                type="button"
                title={st.titleAr}
                onClick={() => {
                  setStepIndex(idx);
                  setStepElapsed(0);
                }}
                className={`h-6 min-w-[26px] rounded-lg border px-1.5 font-mono text-[10.5px] font-bold transition cursor-pointer ${
                  idx === safeStepIndex
                    ? 'border-sky-600 bg-sky-600 text-white shadow-xs'
                    : idx < safeStepIndex
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-sky-300'
                }`}
              >
                {idx + 1}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handlePrev}
              disabled={safeStepIndex === 0}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
              title="الخطوة السابقة"
            >
              <ChevronRight className="h-4 w-4" />
              <span className="hidden sm:inline">السابقة</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (elapsedTotal >= totalSec - 0.1) {
                  handleRestart();
                } else {
                  setPlaying((p) => !p);
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-sky-700 cursor-pointer"
            >
              {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              <span>
                {playing
                  ? 'إيقاف مؤقت'
                  : elapsedTotal >= totalSec - 0.1
                  ? 'إعادة التشغيل'
                  : 'تشغيل'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleNext}
              disabled={safeStepIndex >= steps.length - 1}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
              title="الخطوة التالية"
            >
              <span className="hidden sm:inline">التالية</span>
              <ChevronLeft className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={handleRestart}
              className="rounded-xl border border-slate-300 bg-slate-50 p-2 text-slate-700 hover:bg-slate-100 cursor-pointer"
              title="إعادة من البداية"
              aria-label="إعادة من البداية"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>

          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-bold text-slate-600" dir="ltr">
              {formatTutorialDuration(elapsedTotal)} / {formatTutorialDuration(totalSec)}
            </span>

            <div className="flex items-center rounded-xl border border-slate-300 bg-slate-50 p-0.5">
              {SPEED_OPTIONS.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setSpeed(opt)}
                  className={`rounded-lg px-2 py-1 text-[11px] font-bold cursor-pointer transition ${
                    speed === opt
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-700 hover:bg-slate-200/70'
                  }`}
                >
                  {opt}x
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleToggleFullscreen}
              className="rounded-xl border border-slate-300 bg-slate-50 p-2 text-slate-700 hover:bg-slate-100 cursor-pointer"
              title={isFullscreen ? 'إنهاء ملء الشاشة' : 'ملء الشاشة'}
              aria-label={isFullscreen ? 'إنهاء ملء الشاشة' : 'ملء الشاشة'}
            >
              {isFullscreen ? (
                <Minimize2 className="h-4 w-4" />
              ) : (
                <Maximize2 className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Optional 1-Click Copy Script Beneath Player */}
      {tutorial.copyScript && (
        <div className="border-t border-slate-200 bg-slate-50 px-4 py-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-slate-800">
              {tutorial.copyScriptTitle || 'السكريبت المرجعي للنسخ السريع'}
            </span>
            <button
              type="button"
              onClick={handleCopyScript}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? 'تم النسخ!' : 'نسخ السكريبت بضغطة واحدة'}</span>
            </button>
          </div>
          <pre
            dir="ltr"
            className="max-h-40 overflow-auto rounded-xl border border-slate-800 bg-slate-950 p-3 font-mono text-[11px] leading-relaxed text-emerald-300"
          >
            {tutorial.copyScript}
          </pre>
        </div>
      )}
    </div>
  );
}

export interface SilentVideoModalProps {
  open: boolean;
  tutorial: VideoTutorial;
  liveContext?: VideoPlayerLiveContext;
  onClose: () => void;
  onOpenLibrary?: () => void;
}

export function SilentVideoModal({
  open,
  tutorial,
  liveContext,
  onClose,
  onOpenLibrary,
}: SilentVideoModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/75 p-3 sm:p-6 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={tutorial.titleAr}
    >
      <div
        className="w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-2xl shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <SilentVideoPlayer
          tutorial={tutorial}
          autoPlay
          liveContext={liveContext}
          onClose={onClose}
          onOpenLibrary={onOpenLibrary}
        />
      </div>
    </div>
  );
}
