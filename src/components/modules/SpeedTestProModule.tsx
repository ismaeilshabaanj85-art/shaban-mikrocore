import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  Gauge,
  Globe,
  Play,
  Router,
  Square,
  Zap,
} from 'lucide-react';
import { AppMode, Language, RouterProfile } from '../../types/mikrocore';
import {
  RouterCloudTelemetry,
  cloudSendRouterCommand,
} from '../../utils/firebaseCloud';
import {
  SPEEDTEST_VPS_BASE_URL,
  buildRouterSpeedProbeCommand,
  calculateThroughputMbps,
  computePingAndJitter,
} from '../../engine/enterpriseToolsEngine';

interface SpeedTestProModuleProps {
  lang: Language;
  mode: AppMode;
  activeRouter: RouterProfile;
  tenantUuid: string;
  liveTelemetry: RouterCloudTelemetry | null;
}

type TestSourceMode = 'vps_http' | 'router_wan';
type TestPhase = 'idle' | 'ping' | 'download' | 'upload' | 'done' | 'error';

const GAUGE_TICKS = [0, 10, 25, 50, 100, 200, 350, 500];

/**
 * Maps Mbps (0..500+) onto a piecewise-smooth 0..1 fraction so both 10-50 Mbps
 * and 100-500 Mbps connections render clearly across the semicircular arc.
 */
function mbpsToProgress(mbps: number): number {
  const val = Math.max(0, mbps);
  const stops = [0, 10, 25, 50, 100, 200, 350, 500];
  if (val >= 500) return 1;
  for (let i = 0; i < stops.length - 1; i++) {
    if (val <= stops[i + 1]) {
      const segStart = i / (stops.length - 1);
      const segSpan = 1 / (stops.length - 1);
      const local = (val - stops[i]) / (stops[i + 1] - stops[i]);
      return segStart + local * segSpan;
    }
  }
  return 1;
}

export const SpeedTestProModule: React.FC<SpeedTestProModuleProps> = ({
  lang,
  mode,
  activeRouter,
  tenantUuid,
  liveTelemetry,
}) => {
  const [sourceMode, setSourceMode] = useState<TestSourceMode>('vps_http');
  const [selectedInterface, setSelectedInterface] = useState<string>('ether1');
  const [phase, setPhase] = useState<TestPhase>('idle');
  const [liveGaugeMbps, setLiveGaugeMbps] = useState<number>(0);
  const [downloadMbps, setDownloadMbps] = useState<number>(0);
  const [uploadMbps, setUploadMbps] = useState<number>(0);
  const [pingMs, setPingMs] = useState<number>(0);
  const [jitterMs, setJitterMs] = useState<number>(0);
  const [statusNote, setStatusNote] = useState<string>('');
  const [mixedContentFallbackNotice, setMixedContentFallbackNotice] = useState<string>('');

  const abortRef = useRef<AbortController | null>(null);
  const runningRef = useRef<boolean>(false);
  const telemetryRef = useRef<RouterCloudTelemetry | null>(liveTelemetry);

  useEffect(() => {
    telemetryRef.current = liveTelemetry;
  }, [liveTelemetry]);

  const interfaceOptions = useMemo(() => {
    const names = (liveTelemetry?.interfaces || [])
      .map((i) => i.name)
      .filter(Boolean);
    const defaults = ['ether1', 'ether2', 'ether1-Starlink', 'pppoe-out1', 'bridge-LAN'];
    return Array.from(new Set([...names, ...defaults]));
  }, [liveTelemetry?.interfaces]);

  useEffect(() => {
    if (interfaceOptions.length > 0 && !interfaceOptions.includes(selectedInterface)) {
      setSelectedInterface(interfaceOptions[0]);
    }
  }, [interfaceOptions, selectedInterface]);

  useEffect(() => {
    return () => {
      runningRef.current = false;
      abortRef.current?.abort();
    };
  }, []);

  const stopTest = () => {
    runningRef.current = false;
    abortRef.current?.abort();
    abortRef.current = null;
    setPhase('idle');
    setLiveGaugeMbps(0);
    setStatusNote(lang === 'ar' ? 'تم إيقاف الاختبار' : 'Test stopped');
  };

  const runSandboxAnimatedTest = async (targetMode: TestSourceMode, signal: AbortSignal) => {
    const pingSamples = targetMode === 'router_wan' ? [32, 35, 33, 36, 34] : [24, 26, 25, 27, 24];
    setPhase('ping');
    setStatusNote(
      lang === 'ar'
        ? 'قياس زمن الاستجابة والتذبذب (محاكاة)...'
        : 'Measuring Ping & Jitter (Sandbox)...'
    );
    const collectedPings: number[] = [];
    for (const sample of pingSamples) {
      if (signal.aborted) return;
      await new Promise((r) => setTimeout(r, 140));
      collectedPings.push(sample);
      const stats = computePingAndJitter(collectedPings);
      setPingMs(stats.pingMs);
      setJitterMs(stats.jitterMs);
    }

    // Download sweep
    setPhase('download');
    setStatusNote(
      targetMode === 'router_wan'
        ? lang === 'ar'
          ? `قياس سرعة التحميل عبر منفذ ${selectedInterface} (محاكاة)...`
          : `Testing router download on ${selectedInterface} (Sandbox)...`
        : lang === 'ar'
        ? 'قياس سرعة التحميل من 204.152.220.44:8080 (محاكاة)...'
        : 'Testing download speed against 204.152.220.44:8080 (Sandbox)...'
    );
    const dlCurve = [28, 64, 112, 158, 184, 196, 192, 188.4];
    for (const val of dlCurve) {
      if (signal.aborted) return;
      await new Promise((r) => setTimeout(r, 170));
      setLiveGaugeMbps(val);
      setDownloadMbps(val);
    }

    // Upload sweep
    setPhase('upload');
    setStatusNote(
      targetMode === 'router_wan'
        ? lang === 'ar'
          ? `قياس سرعة الرفع عبر منفذ ${selectedInterface} (محاكاة)...`
          : `Testing router upload on ${selectedInterface} (Sandbox)...`
        : lang === 'ar'
        ? 'قياس سرعة الرفع إلى 204.152.220.44:8080 (محاكاة)...'
        : 'Testing upload speed to 204.152.220.44:8080 (Sandbox)...'
    );
    const ulCurve = [12, 24, 34, 41, 46, 44.8];
    for (const val of ulCurve) {
      if (signal.aborted) return;
      await new Promise((r) => setTimeout(r, 170));
      setLiveGaugeMbps(val);
      setUploadMbps(val);
    }

    if (!signal.aborted) {
      setPhase('done');
      setLiveGaugeMbps(dlCurve[dlCurve.length - 1]);
      setStatusNote(
        lang === 'ar'
          ? 'اكتمل فحص السرعة بنجاح (وضع المحاكاة الذكي) ✅'
          : 'SpeedTest completed successfully (Sandbox mode) ✅'
      );
    }
  };

  const runLiveVpsHttpTest = async (signal: AbortSignal) => {
    setMixedContentFallbackNotice('');
    setPhase('ping');
    setStatusNote(
      lang === 'ar'
        ? `جارٍ فحص Ping و Jitter إلى ${SPEEDTEST_VPS_BASE_URL}/ping ...`
        : `Measuring Ping & Jitter to ${SPEEDTEST_VPS_BASE_URL}/ping ...`
    );

    const pingSamples: number[] = [];
    try {
      for (let i = 0; i < 5; i++) {
        if (signal.aborted) return;
        const t0 = performance.now();
        const res = await fetch(`${SPEEDTEST_VPS_BASE_URL}/ping?t=${Date.now()}_${i}`, {
          method: 'GET',
          cache: 'no-store',
          signal,
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        await res.text();
        const dt = Math.max(1, performance.now() - t0);
        pingSamples.push(dt);
        const stats = computePingAndJitter(pingSamples);
        setPingMs(stats.pingMs);
        setJitterMs(stats.jitterMs);
      }
    } catch (err) {
      if (signal.aborted) return;
      const isHttps = typeof window !== 'undefined' && window.location.protocol === 'https:';
      setPhase('error');
      setLiveGaugeMbps(0);
      setMixedContentFallbackNotice(
        isHttps
          ? lang === 'ar'
            ? 'المتصفح يعمل عبر HTTPS ولذلك قد يمنع الاتصال المباشر بـ HTTP (204.152.220.44:8080) بسبب سياسة Mixed Content / CORS. يمكنك التبديل لوضع "قياس سرعة خط الراوتر المباشر" لقياس السرعة من الراوتر مباشرة!'
            : 'Browser HTTPS blocks direct HTTP fetch to 204.152.220.44:8080 (Mixed Content / CORS). Switch to "Router WAN Interface" mode to measure directly from your MikroTik!'
          : lang === 'ar'
          ? `تعذر الوصول إلى خادم القياس (${err instanceof Error ? err.message : 'Network error'}). جرّب قياس خط الراوتر المباشر.`
          : `Unable to reach speed server (${err instanceof Error ? err.message : 'Network error'}). Try Router WAN mode.`
      );
      setStatusNote(lang === 'ar' ? 'تعذر الاتصال المباشر بالخادم' : 'Direct HTTP test blocked or unreachable');
      return;
    }

    // Download measurement
    setPhase('download');
    setStatusNote(
      lang === 'ar'
        ? 'جارٍ قياس سرعة التحميل الفعلية (Download)...'
        : 'Measuring live Download throughput...'
    );
    try {
      const tStart = performance.now();
      const res = await fetch(`${SPEEDTEST_VPS_BASE_URL}/download?t=${Date.now()}`, {
        method: 'GET',
        cache: 'no-store',
        signal,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      let totalBytes = 0;
      if (res.body && typeof res.body.getReader === 'function') {
        const reader = res.body.getReader();
        while (true) {
          if (signal.aborted) {
            reader.cancel().catch(() => {});
            return;
          }
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            totalBytes += value.byteLength;
            const elapsed = Math.max(40, performance.now() - tStart);
            const mbps = calculateThroughputMbps(totalBytes, elapsed);
            setLiveGaugeMbps(mbps);
            setDownloadMbps(mbps);
          }
        }
      } else {
        const buf = await res.arrayBuffer();
        totalBytes = buf.byteLength;
      }

      const finalDl = calculateThroughputMbps(totalBytes, Math.max(40, performance.now() - tStart));
      setDownloadMbps(finalDl);
      setLiveGaugeMbps(finalDl);
    } catch (err) {
      if (signal.aborted) return;
      setPhase('error');
      setStatusNote(
        lang === 'ar'
          ? `فشل اختبار التحميل: ${err instanceof Error ? err.message : 'خطأ'}`
          : `Download test failed: ${err instanceof Error ? err.message : 'Error'}`
      );
      return;
    }

    // Upload measurement (2 MB payload)
    setPhase('upload');
    setStatusNote(
      lang === 'ar'
        ? 'جارٍ قياس سرعة الرفع الفعلية (Upload)...'
        : 'Measuring live Upload throughput...'
    );
    try {
      const payload = new Uint8Array(2 * 1024 * 1024);
      const tStart = performance.now();
      const res = await fetch(`${SPEEDTEST_VPS_BASE_URL}/upload`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: payload,
        signal,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const ulMbps = calculateThroughputMbps(
        payload.byteLength,
        Math.max(40, performance.now() - tStart)
      );
      setUploadMbps(ulMbps);
      setLiveGaugeMbps(ulMbps);
      setPhase('done');
      setStatusNote(lang === 'ar' ? 'اكتمل القياس المباشر بنجاح ✅' : 'Live SpeedTest completed ✅');
    } catch (err) {
      if (signal.aborted) return;
      setPhase('error');
      setStatusNote(
        lang === 'ar'
          ? `فشل اختبار الرفع: ${err instanceof Error ? err.message : 'خطأ'}`
          : `Upload test failed: ${err instanceof Error ? err.message : 'Error'}`
      );
    }
  };

  const runLiveRouterInterfaceTest = async (signal: AbortSignal) => {
    setMixedContentFallbackNotice('');
    setPhase('ping');
    setStatusNote(
      lang === 'ar'
        ? `إرسال أمر فحص السرعة إلى الراوتر (${selectedInterface})...`
        : `Sending bandwidth probe to router (${selectedInterface})...`
    );

    const probeCmd = buildRouterSpeedProbeCommand(selectedInterface);
    await cloudSendRouterCommand(tenantUuid, activeRouter.id, probeCmd);

    const pings: number[] = [];
    const dlSamples: number[] = [];
    const ulSamples: number[] = [];

    for (let step = 0; step < 8; step++) {
      if (signal.aborted) return;
      await new Promise((r) => setTimeout(r, 850));
      const tel = telemetryRef.current;
      if (tel) {
        if (typeof tel.pingMs === 'number' && tel.pingMs > 0) {
          pings.push(tel.pingMs);
          const stats = computePingAndJitter(pings);
          setPingMs(stats.pingMs);
          setJitterMs(stats.jitterMs);
        }
        const rxMbps = Math.round(((tel.rxBps || 0) / 1_000_000) * 100) / 100;
        const txMbps = Math.round(((tel.txBps || 0) / 1_000_000) * 100) / 100;
        dlSamples.push(rxMbps);
        ulSamples.push(txMbps);
        if (step < 5) {
          setPhase('download');
          setDownloadMbps(Math.max(...dlSamples));
          setLiveGaugeMbps(rxMbps);
        } else {
          setPhase('upload');
          setUploadMbps(Math.max(...ulSamples));
          setLiveGaugeMbps(txMbps);
        }
      }
    }

    if (!signal.aborted) {
      const peakDl = dlSamples.length > 0 ? Math.max(...dlSamples) : 0;
      const peakUl = ulSamples.length > 0 ? Math.max(...ulSamples) : 0;
      setDownloadMbps(peakDl);
      setUploadMbps(peakUl);
      setLiveGaugeMbps(peakDl);
      setPhase('done');
      setStatusNote(
        telemetryRef.current
          ? lang === 'ar'
            ? `تم قياس ذروة الترافيك على المنفذ ${selectedInterface} ✅`
            : `Measured peak throughput on ${selectedInterface} ✅`
          : lang === 'ar'
          ? 'تم إرسال أمر القياس — تأكد من اتصال Cloud Agent الحي لقراءة الترافيك'
          : 'Probe sent — connect Cloud Agent to stream live interface throughput'
      );
    }
  };

  const startTest = async () => {
    if (runningRef.current) return;
    runningRef.current = true;
    const ctrl = new AbortController();
    abortRef.current = ctrl;

    setDownloadMbps(0);
    setUploadMbps(0);
    setPingMs(0);
    setJitterMs(0);
    setLiveGaugeMbps(0);
    setMixedContentFallbackNotice('');

    try {
      if (mode === 'sandbox') {
        await runSandboxAnimatedTest(sourceMode, ctrl.signal);
      } else if (sourceMode === 'vps_http') {
        await runLiveVpsHttpTest(ctrl.signal);
      } else {
        await runLiveRouterInterfaceTest(ctrl.signal);
      }
    } finally {
      runningRef.current = false;
    }
  };

  // Gauge Geometry Math (semicircle center at 180, 188, radius 136)
  const radius = 136;
  const cx = 180;
  const cy = 188;
  const arcLength = Math.PI * radius; // semicircle length
  const progress = mbpsToProgress(liveGaugeMbps);
  const dashOffset = arcLength * (1 - progress);
  const needleAngleDeg = -90 + progress * 180; // -90deg (left) -> +90deg (right)

  const phaseLabel =
    phase === 'ping'
      ? lang === 'ar'
        ? 'قياس البنق والتذبذب...'
        : 'Measuring Ping & Jitter...'
      : phase === 'download'
      ? lang === 'ar'
        ? 'اختبار التحميل (Download)'
        : 'Download Throughput'
      : phase === 'upload'
      ? lang === 'ar'
        ? 'اختبار الرفع (Upload)'
        : 'Upload Throughput'
      : phase === 'done'
      ? lang === 'ar'
        ? 'اكتمل القياس'
        : 'Test Complete'
      : phase === 'error'
      ? lang === 'ar'
        ? 'تعذر القياس المباشر'
        : 'Connection Blocked'
      : lang === 'ar'
      ? 'جاهز لقياس السرعة'
      : 'Ready to Test';

  const isRunning = phase === 'ping' || phase === 'download' || phase === 'upload';

  return (
    <div className="space-y-5">
      {/* Header & Source Mode Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2.5">
            <Gauge className="h-5 w-5 text-cyan-400" />
            <span>
              {lang === 'ar'
                ? 'قياس السرعة الاحترافي (SpeedTest Pro ⚡)'
                : 'SpeedTest Pro ⚡ — Live Throughput Analyzer'}
            </span>
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            {lang === 'ar'
              ? 'قياس سرعة التحميل والرفع والبنق والتذبذب بدقة عبر خادم VPS (204.152.220.44:8080) أو مباشرة على منفذ WAN في الميكروتك.'
              : 'Measure Download, Upload, Ping, and Jitter via 204.152.220.44:8080 or directly on your connected MikroTik WAN interface.'}
          </p>
        </div>

        {/* Segmented Mode Toggle */}
        <div
          role="group"
          aria-label="SpeedTest Source Mode"
          className="inline-flex items-center rounded-xl border border-cyan-500/25 bg-[#050A18]/90 p-1 gap-1"
        >
          <button
            type="button"
            disabled={isRunning}
            onClick={() => setSourceMode('vps_http')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition cursor-pointer whitespace-nowrap ${
              sourceMode === 'vps_http'
                ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/40'
                : 'text-slate-400 hover:text-white border border-transparent'
            }`}
          >
            <Globe className="h-3.5 w-3.5" />
            <span>{lang === 'ar' ? 'خادم القياس HTTP' : 'VPS HTTP Test'}</span>
          </button>

          <button
            type="button"
            disabled={isRunning}
            onClick={() => setSourceMode('router_wan')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition cursor-pointer whitespace-nowrap ${
              sourceMode === 'router_wan'
                ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
                : 'text-slate-400 hover:text-white border border-transparent'
            }`}
          >
            <Router className="h-3.5 w-3.5" />
            <span>{lang === 'ar' ? 'منفذ راوتر ميكروتك' : 'MikroTik WAN Interface'}</span>
          </button>
        </div>
      </div>

      {mixedContentFallbackNotice && (
        <div
          role="alert"
          className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-100"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
            <span className="leading-relaxed">{mixedContentFallbackNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setSourceMode('router_wan');
              setMixedContentFallbackNotice('');
              setPhase('idle');
            }}
            className="rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-extrabold text-slate-950 hover:brightness-110 cursor-pointer whitespace-nowrap shrink-0"
          >
            {lang === 'ar' ? 'التبديل لفحص الراوتر المباشر' : 'Switch to Router WAN Test'}
          </button>
        </div>
      )}

      {/* Main Gauge Console */}
      <div className="noc-glass rounded-3xl p-6 sm:p-8 flex flex-col items-center gap-6">
        {sourceMode === 'router_wan' && (
          <div className="w-full max-w-md flex flex-wrap items-center justify-center gap-3">
            <label
              htmlFor="speedtest-iface-select"
              className="text-xs font-bold text-slate-300 whitespace-nowrap"
            >
              {lang === 'ar' ? 'منفذ القياس على الراوتر:' : 'Target Router Interface:'}
            </label>
            <select
              id="speedtest-iface-select"
              value={selectedInterface}
              disabled={isRunning}
              onChange={(e) => setSelectedInterface(e.target.value)}
              dir="ltr"
              className="rounded-xl border border-cyan-500/30 bg-[#050A18] px-3.5 py-2 font-mono text-xs font-bold text-cyan-300 outline-none focus:border-cyan-400"
            >
              {interfaceOptions.map((iface) => (
                <option key={iface} value={iface}>
                  {iface}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Semicircular Precision Cyber Speedometer */}
        <div className="relative w-full max-w-[440px] flex flex-col items-center">
          <svg
            viewBox="0 0 360 220"
            className="w-full h-auto overflow-visible select-none"
            role="img"
            aria-label={`Speedometer gauge showing ${liveGaugeMbps.toFixed(1)} Mbps`}
            data-testid="speedtest-gauge"
          >
            <defs>
              <linearGradient id="speedArcGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#00E5FF" />
                <stop offset="55%" stopColor="#22D3EE" />
                <stop offset="100%" stopColor="#10B981" />
              </linearGradient>
              <filter id="cyberArcGlow" x="-20%" y="-20%" width="140%" height="140%">
                <feDropShadow dx="0" dy="0" stdDeviation="4" floodColor="#00E5FF" floodOpacity="0.55" />
              </filter>
            </defs>

            {/* Outer subtle bezel ring */}
            <path
              d={`M ${cx - radius - 14} ${cy} A ${radius + 14} ${radius + 14} 0 0 1 ${cx + radius + 14} ${cy}`}
              fill="none"
              stroke="rgba(0, 229, 255, 0.12)"
              strokeWidth="1.5"
            />

            {/* Background Gauge Track */}
            <path
              d={`M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`}
              fill="none"
              stroke="rgba(30, 41, 59, 0.9)"
              strokeWidth="18"
              strokeLinecap="round"
            />

            {/* Active Glowing Progress Arc */}
            <path
              d={`M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`}
              fill="none"
              stroke="url(#speedArcGrad)"
              strokeWidth="18"
              strokeLinecap="round"
              strokeDasharray={arcLength}
              strokeDashoffset={dashOffset}
              filter="url(#cyberArcGlow)"
              style={{ transition: 'stroke-dashoffset 220ms cubic-bezier(0.16, 1, 0.3, 1)' }}
            />

            {/* Scale Tick Marks & Labels */}
            {GAUGE_TICKS.map((tick, idx) => {
              const frac = idx / (GAUGE_TICKS.length - 1);
              const rad = Math.PI * (1 - frac);
              const innerR = radius - 22;
              const outerR = radius - 12;
              const labelR = radius - 35;
              const x1 = cx + innerR * Math.cos(rad);
              const y1 = cy - innerR * Math.sin(rad);
              const x2 = cx + outerR * Math.cos(rad);
              const y2 = cy - outerR * Math.sin(rad);
              const lx = cx + labelR * Math.cos(rad);
              const ly = cy - labelR * Math.sin(rad);
              return (
                <g key={tick}>
                  <line
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke={progress >= frac ? '#67E8F9' : 'rgba(148, 163, 184, 0.45)'}
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                  <text
                    x={lx}
                    y={ly + 3}
                    textAnchor="middle"
                    className="fill-slate-400 font-mono text-[10px] font-semibold"
                  >
                    {tick}
                  </text>
                </g>
              );
            })}

            {/* Animated Needle */}
            <g
              style={{
                transformOrigin: `${cx}px ${cy}px`,
                transform: `rotate(${needleAngleDeg}deg)`,
                transition: 'transform 240ms cubic-bezier(0.16, 1, 0.3, 1)',
              }}
            >
              <polygon
                points={`${cx - 3.5},${cy} ${cx},${cy - radius + 24} ${cx + 3.5},${cy}`}
                fill="#00E5FF"
                filter="url(#cyberArcGlow)"
              />
              <circle cx={cx} cy={cy} r="9" fill="#0B142B" stroke="#00E5FF" strokeWidth="3" />
            </g>
          </svg>

          {/* Digital Live Readout */}
          <div className="-mt-4 text-center space-y-1">
            <div className="flex items-baseline justify-center gap-2" dir="ltr">
              <span
                data-testid="speedtest-live-mbps"
                className="font-mono text-4xl sm:text-5xl font-black tracking-tight text-white tabular-nums drop-shadow-[0_0_20px_rgba(0,229,255,0.28)]"
              >
                {liveGaugeMbps.toFixed(liveGaugeMbps >= 100 ? 1 : 2)}
              </span>
              <span className="font-mono text-sm font-bold text-cyan-300">Mbps</span>
            </div>
            <p className="text-xs font-bold text-cyan-200/90">{phaseLabel}</p>
            {statusNote && <p className="text-[11px] text-slate-400">{statusNote}</p>}
          </div>
        </div>

        {/* Action Button */}
        <div className="flex flex-wrap items-center justify-center gap-3">
          {!isRunning ? (
            <button
              type="button"
              onClick={startTest}
              className="flex items-center gap-2 rounded-2xl bg-gradient-to-r from-cyan-400 to-emerald-400 px-8 py-3.5 text-sm font-extrabold text-slate-950 shadow-[0_0_28px_rgba(0,229,255,0.28)] hover:brightness-110 cursor-pointer whitespace-nowrap"
            >
              <Play className="h-4 w-4" />
              <span>
                {phase === 'done'
                  ? lang === 'ar'
                    ? 'إعادة قياس السرعة ⚡'
                    : 'Run SpeedTest Again ⚡'
                  : lang === 'ar'
                  ? 'بدء قياس السرعة الآن ⚡'
                  : 'Start SpeedTest Now ⚡'}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={stopTest}
              className="flex items-center gap-2 rounded-2xl border border-rose-500/45 bg-rose-500/15 px-7 py-3.5 text-sm font-extrabold text-rose-200 hover:bg-rose-500/25 cursor-pointer whitespace-nowrap"
            >
              <Square className="h-4 w-4" />
              <span>{lang === 'ar' ? 'إيقاف الاختبار 🛑' : 'Stop Test 🛑'}</span>
            </button>
          )}
        </div>
      </div>

      {/* 4 Precision Metric Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="noc-glass rounded-2xl p-4 space-y-2 border border-cyan-500/25">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-300">
            <span>{lang === 'ar' ? 'التحميل (Download)' : 'Download'}</span>
            <ArrowDownToLine className="h-4 w-4 text-cyan-400" />
          </div>
          <p className="font-mono text-2xl font-black text-cyan-300 tabular-nums" dir="ltr">
            {downloadMbps.toFixed(downloadMbps >= 100 ? 1 : 2)}{' '}
            <span className="text-xs font-bold text-slate-400">Mbps</span>
          </p>
        </div>

        <div className="noc-glass rounded-2xl p-4 space-y-2 border border-emerald-500/25">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-300">
            <span>{lang === 'ar' ? 'الرفع (Upload)' : 'Upload'}</span>
            <ArrowUpFromLine className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="font-mono text-2xl font-black text-emerald-300 tabular-nums" dir="ltr">
            {uploadMbps.toFixed(uploadMbps >= 100 ? 1 : 2)}{' '}
            <span className="text-xs font-bold text-slate-400">Mbps</span>
          </p>
        </div>

        <div className="noc-glass rounded-2xl p-4 space-y-2 border border-amber-500/25">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-300">
            <span>{lang === 'ar' ? 'زمن الاستجابة (Ping)' : 'Ping'}</span>
            <Zap className="h-4 w-4 text-amber-400" />
          </div>
          <p className="font-mono text-2xl font-black text-amber-300 tabular-nums" dir="ltr">
            {pingMs.toFixed(1)}{' '}
            <span className="text-xs font-bold text-slate-400">ms</span>
          </p>
        </div>

        <div className="noc-glass rounded-2xl p-4 space-y-2 border border-slate-700">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-300">
            <span>{lang === 'ar' ? 'التذبذب (Jitter)' : 'Jitter'}</span>
            <Activity className="h-4 w-4 text-cyan-300" />
          </div>
          <p className="font-mono text-2xl font-black text-white tabular-nums" dir="ltr">
            {jitterMs.toFixed(1)}{' '}
            <span className="text-xs font-bold text-slate-400">ms</span>
          </p>
        </div>
      </div>

      {/* Endpoint Summary Footer */}
      <div className="noc-glass-subtle rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
        <span>
          {sourceMode === 'vps_http'
            ? lang === 'ar'
              ? `نقطة الاختبار: ${SPEEDTEST_VPS_BASE_URL} (/ping, /download, /upload)`
              : `Endpoint: ${SPEEDTEST_VPS_BASE_URL} (/ping, /download, /upload)`
            : lang === 'ar'
            ? `الراوتر النشط: ${activeRouter.name} · المنفذ: ${selectedInterface}`
            : `Active Router: ${activeRouter.name} · Interface: ${selectedInterface}`}
        </span>
        <span className="font-mono text-[11px] text-cyan-300 tabular-nums" dir="ltr">
          {mode === 'live' ? 'LIVE TELEMETRY' : 'SANDBOX BENCHMARK'}
        </span>
      </div>
    </div>
  );
};
