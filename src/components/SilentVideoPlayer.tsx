import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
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
const VIRTUAL_WIDTH = 900;
const VIRTUAL_HEIGHT = 520;

export function SilentVideoPlayer({
  tutorial,
  autoPlay = false,
  liveContext,
  onClose,
  onOpenLibrary,
}: SilentVideoPlayerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [stepElapsed, setStepElapsed] = useState(0);
  const [playing, setPlaying] = useState(autoPlay);
  const [speed, setSpeed] = useState<(typeof SPEED_OPTIONS)[number]>(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [scale, setScale] = useState(1);
  const [cursorPos, setCursorPos] = useState<{ x: number; y: number }>({
    x: VIRTUAL_WIDTH * 0.54,
    y: VIRTUAL_HEIGHT * 0.36,
  });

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

  // Responsive auto-scale for fixed 900x520 virtual desktop canvas (zero clipping on Mobile APK & Desktop)
  useLayoutEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    const updateScale = (width: number) => {
      const safeWidth = Math.max(240, width);
      if (isFullscreen) {
        const availH = Math.max(240, window.innerHeight - 230);
        const fsScale = Math.min(safeWidth / VIRTUAL_WIDTH, availH / VIRTUAL_HEIGHT);
        setScale(Math.max(0.25, fsScale));
      } else {
        setScale(Math.max(0.25, safeWidth / VIRTUAL_WIDTH));
      }
    };

    updateScale(el.getBoundingClientRect().width || VIRTUAL_WIDTH);

    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        updateScale(entry.contentRect.width);
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [isFullscreen]);

  // Pixel-locked OS cursor target measurement inside the exact 900x520 virtual coordinate space
  useLayoutEffect(() => {
    const measureTarget = () => {
      const canvasEl = canvasRef.current;
      if (!canvasEl || !currentStep) return;

      const fallbackX = Math.max(
        16,
        Math.min(VIRTUAL_WIDTH - 24, (currentStep.cursorX / 100) * VIRTUAL_WIDTH)
      );
      const fallbackY = Math.max(
        16,
        Math.min(VIRTUAL_HEIGHT - 24, (currentStep.cursorY / 100) * VIRTUAL_HEIGHT)
      );

      const safeId = currentStep.focusTargetId.replace(/"/g, '\\"');
      const targetEl =
        (canvasEl.querySelector(`[data-focus-target="${safeId}"]`) as HTMLElement | null) ||
        (canvasEl.querySelector('[data-focus-target="btn-action"]') as HTMLElement | null) ||
        (canvasEl.querySelector('[data-focus-target="f1"]') as HTMLElement | null) ||
        (canvasEl.querySelector('[data-focus-target="row-1"]') as HTMLElement | null) ||
        (canvasEl.querySelector('[data-focus-target]') as HTMLElement | null);

      if (!targetEl) {
        setCursorPos({ x: fallbackX, y: fallbackY });
        return;
      }

      const canvasRect = canvasEl.getBoundingClientRect();
      const targetRect = targetEl.getBoundingClientRect();
      const currentScale = canvasRect.width / VIRTUAL_WIDTH || scale || 1;
      if (targetRect.width === 0 || targetRect.height === 0) {
        setCursorPos({ x: fallbackX, y: fallbackY });
        return;
      }

      const cx = (targetRect.left - canvasRect.left + targetRect.width * 0.5) / currentScale;
      const cy = (targetRect.top - canvasRect.top + targetRect.height * 0.5) / currentScale;
      setCursorPos({
        x: Math.max(12, Math.min(VIRTUAL_WIDTH - 20, cx)),
        y: Math.max(12, Math.min(VIRTUAL_HEIGHT - 20, cy)),
      });
    };

    measureTarget();
    const raf = window.requestAnimationFrame(measureTarget);
    return () => window.cancelAnimationFrame(raf);
  }, [tutorial.id, safeStepIndex, currentStep, scale]);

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

  // 2-phase interaction: Phase 1 smooth 500ms glide -> Phase 2 tactile press + expanding ripple
  const isPressing = playing && stepElapsed >= 0.52 && stepElapsed <= 0.78;
  const showClickRipple = playing && stepElapsed >= 0.52 && stepElapsed <= 1.38;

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
      className={`rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-sm overflow-hidden flex flex-col ${
        isFullscreen ? 'fixed inset-0 z-[100] rounded-none border-0 bg-slate-950 p-4' : ''
      }`}
    >
      {/* Top Title Bar */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3 ${
          isFullscreen
            ? 'border-slate-800 bg-slate-900 text-white rounded-t-xl'
            : 'border-slate-200 bg-slate-50 text-slate-900 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100'
        }`}
      >
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-950/60 dark:text-emerald-300">
              <VolumeX className="h-3.5 w-3.5" />
              واجهة رسمية صامتة HD
            </span>
            <span className="rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-[11px] font-bold text-sky-700 dark:border-sky-500/40 dark:bg-sky-950/60 dark:text-sky-300">
              {tutorial.badgeAr}
            </span>
            {liveContext && (
              <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[10.5px] font-mono font-bold text-indigo-700 dark:border-indigo-500/40 dark:bg-indigo-950/60 dark:text-indigo-300" dir="ltr">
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
              className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:border-sky-400 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-sky-400 dark:hover:text-sky-300 cursor-pointer"
            >
              كل الشروحات 🎬
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق المشغل"
              className="rounded-xl border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-rose-50 hover:border-rose-300 hover:text-rose-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-rose-950/60 dark:hover:border-rose-500/50 dark:hover:text-rose-300 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Ultra-HD 900x520 Virtual Desktop Canvas — Zero Clipping on Mobile APK & Desktop */}
      <div className="relative bg-slate-950 p-1.5 sm:p-3">
        <div
          ref={viewportRef}
          dir="ltr"
          className="relative mx-auto w-full overflow-hidden rounded-xl border border-slate-700 bg-slate-900 shadow-2xl select-none"
        >
          {/* Exact scaled wrapper preserving 900:520 aspect ratio with zero crop */}
          <div
            className="relative mx-auto overflow-hidden"
            style={{
              width: Math.round(VIRTUAL_WIDTH * scale),
              height: Math.round(VIRTUAL_HEIGHT * scale),
            }}
          >
            {/* Fixed 900x520 virtual desktop coordinate space */}
            <div
              ref={canvasRef}
              dir="ltr"
              data-video-canvas="true"
              className="absolute left-0 top-0 overflow-hidden"
              style={{
                width: VIRTUAL_WIDTH,
                height: VIRTUAL_HEIGHT,
                transform: `scale(${scale})`,
                transformOrigin: 'top left',
              }}
            >
              <AuthenticFirmwareClone
                theme={tutorial.uiTheme}
                tutorialId={tutorial.id}
                step={currentStep}
                stepIndex={safeStepIndex}
                totalSteps={steps.length}
                stepRatio={stepRatio}
                playing={playing}
                isPressing={isPressing}
                live={resolvedLive}
              />

              {/* Pixel-Locked OS Mouse Pointer inside the SAME 900x520 coordinate space (tip exact at 0,0) */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute z-40"
                style={{
                  left: `${cursorPos.x}px`,
                  top: `${cursorPos.y}px`,
                  transform: `scale(${isPressing ? 0.85 : 1})`,
                  transformOrigin: '0 0',
                  transition:
                    'left 500ms cubic-bezier(0.22, 1, 0.36, 1), top 500ms cubic-bezier(0.22, 1, 0.36, 1), transform 140ms cubic-bezier(0.22, 1, 0.36, 1)',
                }}
              >
                {/* Click Ripple Rings centered on exact (0,0) pointer tip */}
                {showClickRipple && (
                  <>
                    <span
                      key={`r1-${safeStepIndex}`}
                      className="pointer-events-none absolute left-0 top-0 h-10 w-10 -translate-x-1/2 -translate-y-1/2 rounded-full border-[2.5px] border-[#2563EB] bg-[#2563EB]/20 animate-ping"
                    />
                    <span
                      key={`r2-${safeStepIndex}`}
                      className="pointer-events-none absolute left-0 top-0 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-sky-400/50"
                    />
                  </>
                )}
                {/* Crisp OS Pointer SVG with sharp vertex literally at (0, 0) */}
                <svg
                  width="22"
                  height="26"
                  viewBox="0 0 22 26"
                  className="relative block overflow-visible drop-shadow-[0_2px_6px_rgba(0,0,0,0.75)]"
                >
                  <path
                    d="M0 0 L0 19 L5.2 14.5 L8.6 22 L11.5 20.6 L8.1 13.4 L14.8 13.1 Z"
                    fill="#111827"
                    stroke="#FFFFFF"
                    strokeWidth="1.6"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
            </div>
          </div>
        </div>

        {/* Crisp Arabic Focus Callout Strip beneath canvas so 100% of WinBox status bar stays unobstructed */}
        <div
          dir="rtl"
          className="mt-1.5 flex items-center justify-between gap-2 px-1"
        >
          <div className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-rose-400/70 bg-rose-600 px-2.5 py-1 text-[10.5px] sm:text-[11px] font-extrabold text-white shadow-sm">
            <span className="h-2 w-2 shrink-0 rounded-full bg-white animate-ping" />
            <span className="truncate">{currentStep.focusLabelAr}</span>
          </div>
          <span
            dir="ltr"
            className="hidden sm:inline font-mono text-[10px] font-bold text-slate-400 shrink-0"
          >
            900×520 HD · {Math.round(scale * 100)}%
          </span>
        </div>
      </div>

      {/* Large Crystal-Clear Arabic Caption Banner */}
      <div className="border-t border-slate-200 bg-sky-50/90 dark:border-slate-800 dark:bg-sky-950/35 px-4 py-3.5 sm:px-6 space-y-1">
        <div className="flex items-center justify-between gap-2 text-xs font-bold text-sky-800 dark:text-sky-300">
          <span>{currentStep.titleAr}</span>
          <span className="font-mono">
            الخطوة {safeStepIndex + 1} من {steps.length}
          </span>
        </div>
        <p className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 leading-relaxed">
          {currentStep.captionAr}
        </p>
      </div>

      {/* Interactive Timeline Scrubber + Controls */}
      <div className="border-t border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 px-4 py-3 space-y-3">
        <div className="space-y-1.5">
          <div className="relative h-2.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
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
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-sky-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-sky-400'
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
              className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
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
              className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
              title="الخطوة التالية"
            >
              <span className="hidden sm:inline">التالية</span>
              <ChevronLeft className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={handleRestart}
              className="rounded-xl border border-slate-300 bg-slate-50 p-2 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
              title="إعادة من البداية"
              aria-label="إعادة من البداية"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>

          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-bold text-slate-600 dark:text-slate-300" dir="ltr">
              {formatTutorialDuration(elapsedTotal)} / {formatTutorialDuration(totalSec)}
            </span>

            <div className="flex items-center rounded-xl border border-slate-300 bg-slate-50 dark:border-slate-700 dark:bg-slate-800 p-0.5">
              {SPEED_OPTIONS.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setSpeed(opt)}
                  className={`rounded-lg px-2 py-1 text-[11px] font-bold cursor-pointer transition ${
                    speed === opt
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-700 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-700'
                  }`}
                >
                  {opt}x
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleToggleFullscreen}
              className="rounded-xl border border-slate-300 bg-slate-50 p-2 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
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
        <div className="border-t border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950 px-4 py-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-slate-800 dark:text-slate-200">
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
