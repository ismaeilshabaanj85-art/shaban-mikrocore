import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Check,
  Code2,
  Copy,
  Cpu,
  Globe,
  HardDrive,
  Maximize2,
  Network,
  Radio,
  RefreshCw,
  RotateCcw,
  Router as RouterIcon,
  Search,
  Server,
  Thermometer,
  Wifi,
  WifiOff,
  Zap,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  AppMode,
  Language,
  RouterProfile,
  RouterTopologyData,
  TopologyInterface,
  TopologyNeighbor,
} from '../../types/mikrocore';
import {
  RouterCloudTelemetry,
  cloudFetchRouterTopology,
  cloudSendAndAwaitRouterCommand,
} from '../../utils/firebaseCloud';
import { buildPingDishCommand } from '../../engine/networkEngine';
import { buildRebootDishCommand } from '../../engine/enterpriseToolsEngine';
import {
  SANDBOX_TOPOLOGY_PRESETS,
  SandboxRouterModelKey,
  buildScanTopologyCommand,
  buildTopologyGraphModel,
  classifyVendorBadge,
  formatBytesCompact,
  normalizeTopologyData,
} from '../../engine/topologyEngine';
import { CodeTerminalBox } from '../CodeTerminalBox';

interface LiveTopologyModuleProps {
  lang: Language;
  mode: AppMode;
  activeRouter: RouterProfile;
  tenantUuid: string;
  liveTelemetry: RouterCloudTelemetry | null;
}

type SelectedInspectorTarget =
  | { kind: 'device'; device: TopologyNeighbor }
  | { kind: 'port'; port: TopologyInterface; attachedCount: number }
  | null;

function getTopologyCacheKey(tenantUuid: string, routerId: string): string {
  return `mikrocore_topology_cache_${tenantUuid}_${routerId}`;
}

export const LiveTopologyModule: React.FC<LiveTopologyModuleProps> = ({
  lang,
  mode,
  activeRouter,
  tenantUuid,
  liveTelemetry,
}) => {
  const isAr = lang === 'ar';

  const [sandboxModel, setSandboxModel] = useState<SandboxRouterModelKey>('rb4011');
  const [liveTopology, setLiveTopology] = useState<RouterTopologyData | null>(() => {
    try {
      const raw = localStorage.getItem(getTopologyCacheKey(tenantUuid, activeRouter.id));
      return raw ? normalizeTopologyData(JSON.parse(raw)) : null;
    } catch {
      return null;
    }
  });
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState('');
  const [actionBanner, setActionBanner] = useState<{ ok: boolean; text: string } | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [showDisabledPorts, setShowDisabledPorts] = useState(true);
  const [showCliPreview, setShowCliPreview] = useState(false);

  // Zoom & Pan state
  const [zoom, setZoom] = useState(0.65);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const canvasContainerRef = useRef<HTMLDivElement | null>(null);

  // Inspector state
  const [selectedTarget, setSelectedTarget] = useState<SelectedInspectorTarget>(null);
  const [copiedIp, setCopiedIp] = useState(false);
  const [busyAction, setBusyAction] = useState<'ping' | 'reboot' | null>(null);
  const [confirmReboot, setConfirmReboot] = useState(false);

  const autoScannedRouterRef = useRef<string>('');

  // Reload cached topology when switching routers
  useEffect(() => {
    setSelectedTarget(null);
    setConfirmReboot(false);
    setScanError('');
    try {
      const raw = localStorage.getItem(getTopologyCacheKey(tenantUuid, activeRouter.id));
      setLiveTopology(raw ? normalizeTopologyData(JSON.parse(raw)) : null);
    } catch {
      setLiveTopology(null);
    }
  }, [tenantUuid, activeRouter.id]);

  const scannerScript = useMemo(
    () => buildScanTopologyCommand(tenantUuid, activeRouter.id),
    [tenantUuid, activeRouter.id]
  );

  const handleScanTopology = useCallback(async () => {
    setScanning(true);
    setScanError('');
    setActionBanner(null);

    if (mode === 'sandbox') {
      await new Promise((r) => setTimeout(r, 420));
      setScanning(false);
      setActionBanner({
        ok: true,
        text: isAr
          ? `تم تحديث رسم طوبولوجيا المحاكاة (${SANDBOX_TOPOLOGY_PRESETS[sandboxModel].data.routerInfo?.board}) واكتشاف ${SANDBOX_TOPOLOGY_PRESETS[sandboxModel].data.neighbors.length} أجهزة متصلة.`
          : `Simulated topology refreshed (${SANDBOX_TOPOLOGY_PRESETS[sandboxModel].data.routerInfo?.board}) with ${SANDBOX_TOPOLOGY_PRESETS[sandboxModel].data.neighbors.length} connected nodes.`,
      });
      return;
    }

    try {
      const cmdRes = await cloudSendAndAwaitRouterCommand(
        tenantUuid,
        activeRouter.id,
        scannerScript
      );
      if (!cmdRes.ok) {
        setScanError(
          isAr
            ? `تعذر إرسال أمر المسح السحابي للراوتر (${cmdRes.error || 'خطأ شبكة'}).`
            : `Failed to queue topology scan command (${cmdRes.error || 'Network error'}).`
        );
        setScanning(false);
        return;
      }

      // Allow brief settle time for RouterOS /tool fetch PUT to finish writing topology.json
      await new Promise((r) => setTimeout(r, 900));
      const topoRes = await cloudFetchRouterTopology(tenantUuid, activeRouter.id);
      if (!topoRes.ok) {
        setScanError(
          isAr
            ? `تعذر قراءة بيانات الطوبولوجيا من السحابة (${topoRes.error || 'خطأ'}).`
            : `Failed to fetch topology payload (${topoRes.error || 'Error'}).`
        );
        setScanning(false);
        return;
      }

      const normalized = normalizeTopologyData(topoRes.raw);
      if (!normalized) {
        setScanError(
          isAr
            ? 'تم إرسال أمر المسح بنجاح، لكن الراوتر لم يرفع topology.json بعد. تأكد من اتصال الوكيل السحابي ثم أعد المحاولة.'
            : 'Scan command sent, waiting for router to push topology.json. Verify Cloud Agent heartbeat and retry.'
        );
        setScanning(false);
        return;
      }

      setLiveTopology(normalized);
      try {
        localStorage.setItem(
          getTopologyCacheKey(tenantUuid, activeRouter.id),
          JSON.stringify(normalized)
        );
      } catch {
        // ignore storage quota errors
      }
      setActionBanner({
        ok: true,
        text: isAr
          ? `تم مسح ${normalized.interfaces.length} منفذ واكتشاف ${normalized.neighbors.length} جهاز/طبق بنجاح.`
          : `Scanned ${normalized.interfaces.length} interfaces and discovered ${normalized.neighbors.length} connected nodes.`,
      });
    } finally {
      setScanning(false);
    }
  }, [mode, isAr, sandboxModel, tenantUuid, activeRouter.id, scannerScript]);

  // In Live mode, fetch existing topology.json or trigger initial on-demand scan once per router
  useEffect(() => {
    if (mode !== 'live') return;
    const key = `${tenantUuid}:${activeRouter.id}`;
    if (autoScannedRouterRef.current === key) return;
    autoScannedRouterRef.current = key;

    let cancelled = false;
    (async () => {
      const existing = await cloudFetchRouterTopology(tenantUuid, activeRouter.id);
      if (cancelled) return;
      const parsed = existing.ok ? normalizeTopologyData(existing.raw) : null;
      if (parsed) {
        setLiveTopology(parsed);
        try {
          localStorage.setItem(
            getTopologyCacheKey(tenantUuid, activeRouter.id),
            JSON.stringify(parsed)
          );
        } catch {
          // ignore
        }
      }
      void handleScanTopology();
    })();

    return () => {
      cancelled = true;
    };
  }, [mode, tenantUuid, activeRouter.id, handleScanTopology]);

  const activeTopologyData: RouterTopologyData | null =
    mode === 'sandbox' ? SANDBOX_TOPOLOGY_PRESETS[sandboxModel].data : liveTopology;

  const graph = useMemo(() => {
    if (!activeTopologyData) return null;
    return buildTopologyGraphModel(activeTopologyData, {
      telemetry: mode === 'live' ? liveTelemetry : null,
      routerProfile: activeRouter,
      includeDisabledPorts: showDisabledPorts,
      searchQuery,
    });
  }, [activeTopologyData, mode, liveTelemetry, activeRouter, showDisabledPorts, searchQuery]);

  const handleCopyIp = async (ip: string) => {
    if (!ip) return;
    try {
      await navigator.clipboard.writeText(ip);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = ip;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedIp(true);
    setTimeout(() => setCopiedIp(false), 1800);
  };

  const handlePingDevice = async (device: TopologyNeighbor) => {
    setBusyAction('ping');
    setActionBanner(null);
    if (mode === 'sandbox') {
      await new Promise((r) => setTimeout(r, 320));
      setBusyAction(null);
      setActionBanner({
        ok: device.online,
        text: device.online
          ? isAr
            ? `📡 Ping ${device.identity} (${device.address}): avg=3ms · 0% loss`
            : `📡 Ping ${device.identity} (${device.address}): avg=3ms · 0% loss`
          : isAr
          ? `📡 Ping ${device.identity} (${device.address}): timeout (الجهاز غير متصل)`
          : `📡 Ping ${device.identity} (${device.address}): timeout (host unreachable)`,
      });
      return;
    }

    const cmd = buildPingDishCommand(device.address);
    const res = await cloudSendAndAwaitRouterCommand(tenantUuid, activeRouter.id, cmd);
    setBusyAction(null);
    setActionBanner({
      ok: res.ok && res.executed,
      text:
        res.ok && res.executed
          ? isAr
            ? `📡 تم إرسال Ping 📡 إلى ${device.address} ونُفّذ من الراوتر بنجاح.`
            : `📡 Ping executed on router for ${device.address}.`
          : isAr
          ? `تم وضع أمر Ping في طابور التنفيذ للراوتر (${device.address}).`
          : `Ping command queued for ${device.address}.`,
    });
  };

  const handleRebootDevice = async (device: TopologyNeighbor) => {
    setBusyAction('reboot');
    setConfirmReboot(false);
    setActionBanner(null);
    if (mode === 'sandbox') {
      await new Promise((r) => setTimeout(r, 350));
      setBusyAction(null);
      setActionBanner({
        ok: true,
        text: isAr
          ? `🔄 [محاكاة] تم إرسال أمر إعادة تشغيل PoE / المنفذ (${device.interface}) للجهاز ${device.identity}.`
          : `🔄 [Sandbox] Dispatched PoE/interface reboot on ${device.interface} for ${device.identity}.`,
      });
      return;
    }

    const cmd = buildRebootDishCommand(device.interface, device.identity);
    const res = await cloudSendAndAwaitRouterCommand(tenantUuid, activeRouter.id, cmd);
    setBusyAction(null);
    setActionBanner({
      ok: res.ok,
      text: res.ok
        ? isAr
          ? `🔄 تم إرسال أمر إعادة تشغيل الطبق ${device.identity} عبر المنفذ ${device.interface}.`
          : `🔄 Reboot command dispatched for ${device.identity} on ${device.interface}.`
        : isAr
        ? `تعذر إرسال أمر إعادة التشغيل (${res.error || 'خطأ'}).`
        : `Failed to dispatch reboot command (${res.error || 'Error'}).`,
    });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button, input, select')) return;
    setIsDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      panX: pan.x,
      panY: pan.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || !dragStartRef.current) return;
    setPan({
      x: dragStartRef.current.panX + (e.clientX - dragStartRef.current.x),
      y: dragStartRef.current.panY + (e.clientY - dragStartRef.current.y),
    });
  };

  const handlePointerUp = () => {
    setIsDragging(false);
    dragStartRef.current = null;
  };

  const fitViewToContainer = useCallback(() => {
    if (!graph || !canvasContainerRef.current) return;
    const containerW = canvasContainerRef.current.clientWidth || 960;
    const fitZoom = Math.max(
      0.42,
      Math.min(0.95, Number(((containerW - 32) / graph.canvasWidth).toFixed(2)))
    );
    const centeredX = Math.round((containerW - graph.canvasWidth * fitZoom) / 2);
    setZoom(fitZoom);
    setPan({ x: centeredX, y: 10 });
  }, [graph]);

  useEffect(() => {
    fitViewToContainer();
  }, [fitViewToContainer, selectedTarget !== null]);

  const handleResetView = () => {
    fitViewToContainer();
  };

  const getVendorBadgeStyle = (vendor: TopologyNeighbor['vendor']) => {
    switch (vendor) {
      case 'ubiquiti':
        return 'border-sky-400/40 bg-sky-500/15 text-sky-200';
      case 'mimosa':
        return 'border-violet-400/40 bg-violet-500/15 text-violet-200';
      case 'cambium':
        return 'border-amber-400/40 bg-amber-500/15 text-amber-200';
      case 'mikrotik':
        return 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200';
      default:
        return 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200';
    }
  };

  return (
    <div className="space-y-5">
      {/* Header + Primary Action */}
      <div className="noc-glass rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-white flex items-center gap-2.5">
            <Network className="h-5 w-5 text-cyan-400 shrink-0" />
            <span>
              {isAr
                ? 'خريطة الشبكة الحية (Live Network Topology)'
                : 'Live Network Topology Map'}
            </span>
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            {isAr
              ? 'اكتشاف ديناميكي شامل لجميع منافذ الراوتر (v6 و v7) والأطباق والراوترات الفرعية المرتبطة بكل منفذ مع فحص وتحكم فوري.'
              : 'Universal RouterOS v6/v7 port discovery and interactive 3-tier topology map for attached dishes, sectors, and sub-routers.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowCliPreview((p) => !p)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-[#050A18]/90 px-3.5 py-2.5 text-xs font-bold text-slate-200 hover:border-cyan-400/50 hover:text-cyan-200 transition cursor-pointer whitespace-nowrap shrink-0"
          >
            <Code2 className="h-4 w-4 text-cyan-400" />
            <span>{isAr ? 'معاينة سكربت المسح' : 'Scanner CLI'}</span>
          </button>

          <button
            type="button"
            onClick={handleScanTopology}
            disabled={scanning}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-400 px-4 py-2.5 text-xs font-extrabold text-slate-950 shadow-[0_0_24px_rgba(0,229,255,0.28)] transition hover:brightness-110 disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`h-4 w-4 ${scanning ? 'animate-spin' : ''}`} />
            <span>
              {scanning
                ? isAr
                  ? 'جاري مسح المنافذ والأطباق...'
                  : 'Scanning ports & neighbors...'
                : isAr
                ? 'مسح ورسم طوبولوجيا الشبكة الآن 🗺️'
                : 'Scan & Draw Network Topology Now 🗺️'}
            </span>
          </button>
        </div>
      </div>

      {showCliPreview && (
        <CodeTerminalBox
          title={
            isAr
              ? 'سكربت المسح الديناميكي الشامل (RouterOS v6 & v7)'
              : 'Universal Dynamic Topology Scanner Script (v6 & v7)'
          }
          code={scannerScript}
          filename={`MikroCore_TopologyScan_${activeRouter.name}.rsc`}
          lang={lang}
          mode={mode}
          activeRouter={activeRouter}
          tenantUuid={tenantUuid}
        />
      )}

      {actionBanner && (
        <div
          role="status"
          data-testid="topology-feedback"
          className={`rounded-xl border px-4 py-3 text-xs font-semibold flex items-center justify-between gap-3 ${
            actionBanner.ok
              ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
              : 'border-amber-500/40 bg-amber-500/15 text-amber-200'
          }`}
        >
          <span>{actionBanner.text}</span>
          <button
            type="button"
            onClick={() => setActionBanner(null)}
            className="text-xs underline opacity-80 hover:opacity-100 cursor-pointer shrink-0"
          >
            {isAr ? 'إخفاء' : 'Dismiss'}
          </button>
        </div>
      )}

      {scanError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-4 py-3 text-xs font-semibold text-rose-200 flex items-center gap-2.5"
        >
          <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0" />
          <span>{scanError}</span>
        </div>
      )}

      {/* Controls & Hardware Summary Strip */}
      <div className="noc-glass rounded-2xl p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          {mode === 'sandbox' && (
            <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-cyan-500/25 bg-[#050A18]/90 p-1">
              {(Object.keys(SANDBOX_TOPOLOGY_PRESETS) as SandboxRouterModelKey[]).map((key) => {
                const preset = SANDBOX_TOPOLOGY_PRESETS[key];
                const active = sandboxModel === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setSandboxModel(key);
                      setSelectedTarget(null);
                      setConfirmReboot(false);
                    }}
                    className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/40'
                        : 'text-slate-400 hover:text-white border border-transparent'
                    }`}
                  >
                    {isAr ? preset.labelAr : preset.labelEn}
                  </button>
                );
              })}
            </div>
          )}

          <div className="relative min-w-[220px]">
            <Search className="pointer-events-none absolute top-1/2 start-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                isAr ? 'ابحث باسم الطبق، IP، MAC، المنفذ...' : 'Filter identity, IP, MAC, port...'
              }
              className="w-full rounded-xl border border-slate-700 bg-[#050A18] ps-8 pe-3 py-2 text-xs text-white outline-none focus:border-cyan-400"
            />
          </div>

          <button
            type="button"
            onClick={() => setShowDisabledPorts((p) => !p)}
            className={`rounded-xl border px-3 py-2 text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
              showDisabledPorts
                ? 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200'
                : 'border-slate-700 bg-[#050A18] text-slate-400 hover:text-white'
            }`}
          >
            {isAr ? 'إظهار المنافذ المعطلة' : 'Show Disabled Ports'}
          </button>
        </div>

        {/* Zoom / Pan Toolbar + Summary Counts */}
        <div className="flex flex-wrap items-center justify-between xl:justify-end gap-3">
          {graph && (
            <div className="flex items-center gap-2 text-xs text-slate-300 font-mono tabular-nums">
              <span>
                {isAr ? 'المنافذ:' : 'Ports:'}{' '}
                <strong className="text-cyan-300">
                  {graph.activePortsCount}/{graph.totalPorts}
                </strong>
              </span>
              <span aria-hidden="true" className="text-slate-600 dark:text-slate-400">
                ·
              </span>
              <span>
                {isAr ? 'الأجهزة:' : 'Nodes:'}{' '}
                <strong className="text-emerald-300">
                  {graph.onlineDevicesCount}/{graph.totalDevices}
                </strong>
              </span>
            </div>
          )}

          <div className="flex items-center gap-1 rounded-xl border border-slate-700/80 bg-[#050A18] p-1">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.45, Number((z - 0.12).toFixed(2))))}
              className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
              aria-label={isAr ? 'تصغير الخريطة' : 'Zoom out'}
              title={isAr ? 'تصغير' : 'Zoom out'}
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <span
              dir="ltr"
              className="w-12 text-center font-mono text-xs font-bold text-cyan-200 tabular-nums"
            >
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(1.6, Number((z + 0.12).toFixed(2))))}
              className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
              aria-label={isAr ? 'تكبير الخريطة' : 'Zoom in'}
              title={isAr ? 'تكبير' : 'Zoom in'}
            >
              <ZoomIn className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleResetView}
              className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
              aria-label={isAr ? 'إعادة ضبط العرض' : 'Reset view'}
              title={isAr ? 'إعادة ضبط العرض' : 'Reset view'}
            >
              <Maximize2 className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Main Workspace: Interactive Graph + Optional Inspector Drawer */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        <div
          className={`${
            selectedTarget ? 'xl:col-span-8' : 'xl:col-span-12'
          } noc-glass rounded-2xl overflow-hidden relative`}
        >
          {!graph ? (
            <div className="flex flex-col items-center justify-center py-20 px-6 text-center space-y-4">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-cyan-500/30 bg-cyan-500/10 text-cyan-300">
                <Network className="h-8 w-8" />
              </div>
              <div className="space-y-1.5 max-w-md">
                <h3 className="text-base font-bold text-white">
                  {isAr
                    ? 'بانتظار مسح منافذ وطوبولوجيا الراوتر'
                    : 'Ready to Scan Router Ports & Neighbors'}
                </h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  {isAr
                    ? 'اضغط على زر "مسح ورسم طوبولوجيا الشبكة الآن 🗺️" لقراءة جميع منافذ الراوتر والأطباق والراوترات الفرعية المتصلة به تلقائياً.'
                    : 'Click "Scan & Draw Network Topology Now 🗺️" to dynamically map all interfaces, uplinks, dishes, and sub-routers.'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleScanTopology}
                disabled={scanning}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-400 px-5 py-2.5 text-xs font-extrabold text-slate-950 cursor-pointer"
              >
                <RefreshCw className={`h-4 w-4 ${scanning ? 'animate-spin' : ''}`} />
                <span>
                  {isAr
                    ? 'مسح ورسم طوبولوجيا الشبكة الآن 🗺️'
                    : 'Scan & Draw Network Topology Now 🗺️'}
                </span>
              </button>
            </div>
          ) : (
            <>
            <div
              ref={canvasContainerRef}
              dir="ltr"
              data-testid="topology-canvas"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerLeave={handlePointerUp}
              className={`relative h-[440px] sm:h-[580px] w-full overflow-auto bg-[#040814] select-none ${
                isDragging ? 'cursor-grabbing' : 'cursor-grab'
              }`}
              style={{
                backgroundImage:
                  'radial-gradient(rgba(0, 229, 255, 0.12) 1px, transparent 1px)',
                backgroundSize: '28px 28px',
              }}
            >
              {/* Pan & Zoom Stage (always LTR coordinates for deterministic SVG alignment) */}
              <div
                dir="ltr"
                className="relative origin-top-left transition-transform duration-150 ease-out"
                style={{
                  width: `${graph.canvasWidth}px`,
                  height: `${graph.canvasHeight}px`,
                  transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                }}
              >
                {/* Glowing Animated SVG Bézier Connections */}
                <svg
                  width={graph.canvasWidth}
                  height={graph.canvasHeight}
                  viewBox={`0 0 ${graph.canvasWidth} ${graph.canvasHeight}`}
                  className="pointer-events-none absolute inset-0"
                  aria-hidden="true"
                >
                  <defs>
                    <filter id="topoGlow" x="-20%" y="-20%" width="140%" height="140%">
                      <feGaussianBlur stdDeviation="3.2" result="blur" />
                      <feMerge>
                        <feMergeNode in="blur" />
                        <feMergeNode in="SourceGraphic" />
                      </feMerge>
                    </filter>
                  </defs>

                  {graph.edges.map((edge) => {
                    const baseStroke =
                      edge.status === 'wan'
                        ? 'rgba(56, 189, 248, 0.35)'
                        : edge.status === 'online'
                        ? 'rgba(16, 185, 129, 0.34)'
                        : 'rgba(244, 63, 94, 0.35)';
                    const pulseStroke =
                      edge.status === 'wan'
                        ? '#38BDF8'
                        : edge.status === 'online'
                        ? '#10B981'
                        : '#F43F5E';

                    return (
                      <g key={edge.id}>
                        <path
                          d={edge.path}
                          fill="none"
                          stroke={baseStroke}
                          strokeWidth={3}
                          strokeDasharray={edge.status === 'offline' ? '6 6' : undefined}
                        />
                        {edge.animated && (
                          <path
                            d={edge.path}
                            fill="none"
                            stroke={pulseStroke}
                            strokeWidth={2.2}
                            strokeLinecap="round"
                            filter="url(#topoGlow)"
                            className="topology-flow-line"
                          />
                        )}
                      </g>
                    );
                  })}
                </svg>

                {/* TIER 1: Active Internet Uplinks / WANs */}
                {graph.uplinks.map((up) => (
                  <div
                    key={up.id}
                    style={{
                      left: `${up.pos.x}px`,
                      top: `${up.pos.y}px`,
                      width: `${up.pos.width}px`,
                      height: `${up.pos.height}px`,
                    }}
                    className={`absolute rounded-2xl border p-3 backdrop-blur-md transition ${
                      up.running
                        ? 'border-sky-400/50 bg-[#08152B]/95 shadow-[0_0_20px_rgba(56,189,248,0.18)]'
                        : 'border-rose-500/45 bg-rose-950/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-sky-300">
                        <Globe className="h-3.5 w-3.5 shrink-0" />
                        <span className="uppercase">{up.kind} WAN</span>
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 text-[10px] font-bold ${
                          up.running ? 'text-emerald-300' : 'text-rose-300'
                        }`}
                      >
                        <span
                          className={`h-2 w-2 rounded-full ${
                            up.running ? 'bg-emerald-400 animate-pulse' : 'bg-rose-500'
                          }`}
                        />
                        <span>{up.running ? (isAr ? 'نشط' : 'UP') : isAr ? 'مفصول' : 'DOWN'}</span>
                      </span>
                    </div>
                    <p className="mt-1 truncate font-mono text-xs font-extrabold text-white">
                      {up.name}
                    </p>
                    <p className="mt-0.5 truncate font-mono text-[10px] text-slate-400 tabular-nums">
                      ↓ {formatBytesCompact(up.rxByte)} · ↑ {formatBytesCompact(up.txByte)}
                    </p>
                  </div>
                ))}

                {/* TIER 2: Core MikroTik Router */}
                <div
                  style={{
                    left: `${graph.coreRouterPos.x}px`,
                    top: `${graph.coreRouterPos.y}px`,
                    width: `${graph.coreRouterPos.width}px`,
                    height: `${graph.coreRouterPos.height}px`,
                  }}
                  className="absolute rounded-3xl border border-cyan-400/60 bg-gradient-to-br from-[#0D1B38]/95 via-[#071126]/98 to-[#050C1C]/98 p-4 shadow-[0_0_34px_rgba(0,229,255,0.22)]"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-[11px] font-bold text-cyan-300">
                        <RouterIcon className="h-4 w-4 shrink-0" />
                        <span>{activeRouter.name}</span>
                      </div>
                      <h3 className="mt-0.5 truncate font-mono text-sm font-black text-white">
                        {graph.routerBoard}
                      </h3>
                      <p className="truncate font-mono text-[11px] text-slate-400">
                        RouterOS {graph.routerVersion}
                      </p>
                    </div>
                    <span className="rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-1 text-[10px] font-bold text-emerald-300 whitespace-nowrap shrink-0">
                      {mode === 'live' ? (isAr ? 'متصل حي' : 'LIVE') : isAr ? 'محاكاة' : 'SANDBOX'}
                    </span>
                  </div>

                  <div className="mt-3 grid grid-cols-4 gap-2 border-t border-cyan-500/20 pt-2.5 font-mono text-[11px] tabular-nums">
                    <div className="rounded-lg bg-[#050A18]/80 px-2 py-1.5 text-center">
                      <span className="flex items-center justify-center gap-1 text-[9px] text-slate-400">
                        <Cpu className="h-3 w-3 text-cyan-400" />
                        CPU
                      </span>
                      <span className="font-bold text-white">{graph.cpuPercent}%</span>
                    </div>
                    <div className="rounded-lg bg-[#050A18]/80 px-2 py-1.5 text-center">
                      <span className="flex items-center justify-center gap-1 text-[9px] text-slate-400">
                        <HardDrive className="h-3 w-3 text-emerald-400" />
                        RAM
                      </span>
                      <span className="font-bold text-white">
                        {graph.ramPercent !== null ? `${graph.ramPercent}%` : 'N/A'}
                      </span>
                    </div>
                    <div className="rounded-lg bg-[#050A18]/80 px-2 py-1.5 text-center">
                      <span className="flex items-center justify-center gap-1 text-[9px] text-slate-400">
                        <Thermometer className="h-3 w-3 text-amber-400" />
                        TEMP
                      </span>
                      <span className="font-bold text-white">
                        {graph.tempC !== null ? `${graph.tempC}°C` : 'N/A'}
                      </span>
                    </div>
                    <div className="rounded-lg bg-[#050A18]/80 px-2 py-1.5 text-center">
                      <span className="flex items-center justify-center gap-1 text-[9px] text-slate-400">
                        <Zap className="h-3 w-3 text-yellow-400" />
                        VOLT
                      </span>
                      <span className="font-bold text-white">
                        {graph.voltV !== null ? `${graph.voltV}V` : 'N/A'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* TIER 3: Dynamic Physical Ports & Attached Dishes / Sub-Routers */}
                {graph.portBranches.map((branch) => {
                  const portUp = branch.port.running && !branch.port.disabled;
                  const isPortSelected =
                    selectedTarget?.kind === 'port' &&
                    selectedTarget.port.name === branch.port.name;

                  return (
                    <React.Fragment key={branch.port.name}>
                      {/* Port Node */}
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmReboot(false);
                          setSelectedTarget({
                            kind: 'port',
                            port: branch.port,
                            attachedCount: branch.devices.length,
                          });
                        }}
                        style={{
                          left: `${branch.portPos.x}px`,
                          top: `${branch.portPos.y}px`,
                          width: `${branch.portPos.width}px`,
                          height: `${branch.portPos.height}px`,
                        }}
                        className={`absolute rounded-xl border p-2.5 text-left transition cursor-pointer ${
                          isPortSelected
                            ? 'border-cyan-300 bg-cyan-500/20 shadow-[0_0_20px_rgba(0,229,255,0.28)]'
                            : portUp
                            ? 'border-cyan-500/35 bg-[#0A152C]/95 hover:border-cyan-400/70'
                            : 'border-slate-700/70 bg-slate-900/80 opacity-80 hover:border-slate-500'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="truncate font-mono text-xs font-extrabold text-white">
                            {branch.port.name}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 text-[10px] font-bold shrink-0 ${
                              branch.port.disabled
                                ? 'text-slate-400'
                                : portUp
                                ? 'text-emerald-300'
                                : 'text-rose-300'
                            }`}
                          >
                            <span
                              className={`h-2 w-2 rounded-full ${
                                branch.port.disabled
                                  ? 'bg-slate-500'
                                  : portUp
                                  ? 'bg-emerald-400'
                                  : 'bg-rose-500'
                              }`}
                            />
                            <span>
                              {branch.port.disabled ? 'OFF' : portUp ? 'UP' : 'DOWN'}
                            </span>
                          </span>
                        </div>
                        <div className="mt-1.5 flex items-center justify-between font-mono text-[10px] text-slate-400 tabular-nums">
                          <span>{branch.port.type}</span>
                          <span>
                            ↓{formatBytesCompact(branch.port.rxByte)} · ↑
                            {formatBytesCompact(branch.port.txByte)}
                          </span>
                        </div>
                      </button>

                      {/* Attached Dishes / Sectors / Sub-Routers */}
                      {branch.devicePositions.map(({ device, pos }) => {
                        const vendorMeta = classifyVendorBadge(
                          device.platform,
                          device.identity,
                          device.board
                        );
                        const isSelected =
                          selectedTarget?.kind === 'device' &&
                          selectedTarget.device.id === device.id;

                        return (
                          <button
                            key={device.id}
                            type="button"
                            onClick={() => {
                              setConfirmReboot(false);
                              setSelectedTarget({ kind: 'device', device });
                            }}
                            style={{
                              left: `${pos.x}px`,
                              top: `${pos.y}px`,
                              width: `${pos.width}px`,
                              height: `${pos.height}px`,
                            }}
                            className={`absolute rounded-2xl border p-3 text-left transition cursor-pointer ${
                              isSelected
                                ? 'border-cyan-300 bg-[#0D2140] shadow-[0_0_26px_rgba(0,229,255,0.34)]'
                                : device.online
                                ? 'border-emerald-400/45 bg-[#071628]/95 hover:border-emerald-300/80 shadow-[0_0_18px_rgba(16,185,129,0.12)]'
                                : 'border-rose-500/55 bg-rose-950/35 hover:border-rose-400 shadow-[0_0_18px_rgba(244,63,94,0.16)]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`rounded-md border px-1.5 py-0.5 font-mono text-[9px] font-extrabold ${getVendorBadgeStyle(
                                  device.vendor
                                )}`}
                              >
                                {vendorMeta.shortTag}
                              </span>

                              <span
                                className={`inline-flex items-center gap-1.5 text-[10px] font-extrabold ${
                                  device.online ? 'text-emerald-300' : 'text-rose-300'
                                }`}
                              >
                                <span
                                  className={`h-2.5 w-2.5 rounded-full ${
                                    device.online
                                      ? 'bg-emerald-400 shadow-[0_0_10px_#10B981] animate-pulse'
                                      : 'bg-rose-500 shadow-[0_0_10px_#F43F5E] animate-ping'
                                  }`}
                                />
                                <span>
                                  {device.online
                                    ? isAr
                                      ? 'متصل'
                                      : 'Online'
                                    : isAr
                                    ? 'منقطع'
                                    : 'Offline'}
                                </span>
                              </span>
                            </div>

                            <p className="mt-1.5 truncate text-xs font-extrabold text-white">
                              {device.identity}
                            </p>
                            <p className="truncate text-[10px] text-slate-400">
                              {device.board || device.platform}
                            </p>

                            <div className="mt-2 space-y-0.5 border-t border-slate-800/80 pt-1.5 font-mono text-[10px] tabular-nums">
                              <p className="flex items-center justify-between text-cyan-200">
                                <span className="text-slate-500">IP</span>
                                <span>{device.address}</span>
                              </p>
                              <p className="flex items-center justify-between text-slate-300">
                                <span className="text-slate-500">MAC</span>
                                <span>{device.mac}</span>
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </React.Fragment>
                  );
                })}
              </div>
            </div>

            {/* Clean Non-Overlapping Legend Footer */}
            <div className="border-t border-cyan-500/15 bg-[#050A18]/90 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-[11px] text-slate-300">
              <div className="flex flex-wrap items-center gap-4">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                  <span>{isAr ? 'متصل ونشط' : 'Online'}</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
                  <span>{isAr ? 'غير متصل / منقطع' : 'Offline'}</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-sky-400" />
                  <span>{isAr ? 'خط إنترنت WAN' : 'WAN Uplink'}</span>
                </span>
              </div>
              <span className="text-slate-400">
                {isAr
                  ? 'اسحب للتحريك · اضغط على أي طبق أو منفذ للفحص والتحكم'
                  : 'Drag to pan · Click any dish or port to inspect & control'}
              </span>
            </div>
            </>
          )}
        </div>

        {/* Sleek Inspector Card */}
        {selectedTarget && (
          <aside
            data-testid="topology-inspector"
            className="xl:col-span-4 noc-glass rounded-2xl p-5 space-y-4"
          >
            {selectedTarget.kind === 'device' ? (
              <>
                <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
                  <div className="min-w-0">
                    <span
                      className={`inline-block rounded-md border px-2 py-0.5 font-mono text-[10px] font-extrabold ${getVendorBadgeStyle(
                        selectedTarget.device.vendor
                      )}`}
                    >
                      {
                        classifyVendorBadge(
                          selectedTarget.device.platform,
                          selectedTarget.device.identity,
                          selectedTarget.device.board
                        ).labelEn
                      }
                    </span>
                    <h3 className="mt-1.5 text-base font-extrabold text-white break-words">
                      {selectedTarget.device.identity}
                    </h3>
                    <p className="text-xs text-slate-400">
                      {selectedTarget.device.board || selectedTarget.device.platform}
                    </p>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs font-bold shrink-0 ${
                      selectedTarget.device.online
                        ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                        : 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                    }`}
                  >
                    {selectedTarget.device.online ? (
                      <Wifi className="h-3.5 w-3.5" />
                    ) : (
                      <WifiOff className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {selectedTarget.device.online
                        ? isAr
                          ? 'متصل'
                          : 'Online'
                        : isAr
                        ? 'منقطع'
                        : 'Offline'}
                    </span>
                  </span>
                </div>

                <dl className="space-y-2.5 text-xs font-mono tabular-nums">
                  <div className="flex items-center justify-between rounded-xl bg-[#050A18]/80 px-3 py-2">
                    <dt className="text-slate-400">{isAr ? 'المنفذ المتصل' : 'Attached Port'}</dt>
                    <dd className="font-bold text-cyan-300">{selectedTarget.device.interface}</dd>
                  </div>
                  <div className="flex items-center justify-between rounded-xl bg-[#050A18]/80 px-3 py-2">
                    <dt className="text-slate-400">IP Address</dt>
                    <dd dir="ltr" className="font-bold text-white">
                      {selectedTarget.device.address}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between rounded-xl bg-[#050A18]/80 px-3 py-2">
                    <dt className="text-slate-400">MAC Address</dt>
                    <dd dir="ltr" className="font-bold text-slate-200">
                      {selectedTarget.device.mac}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between rounded-xl bg-[#050A18]/80 px-3 py-2">
                    <dt className="text-slate-400">{isAr ? 'النظام' : 'Platform'}</dt>
                    <dd className="text-slate-200">{selectedTarget.device.platform}</dd>
                  </div>
                </dl>

                {/* 1-Click Inspector Actions: Copy IP, Ping Dish 📡, Reboot Dish 🔄 */}
                <div className="space-y-2.5 pt-2 border-t border-slate-800">
                  <button
                    type="button"
                    onClick={() => handleCopyIp(selectedTarget.device.address)}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-cyan-500/35 bg-cyan-500/10 px-4 py-2.5 text-xs font-bold text-cyan-200 hover:bg-cyan-500/20 transition cursor-pointer"
                  >
                    {copiedIp ? (
                      <>
                        <Check className="h-4 w-4 text-emerald-400" />
                        <span>{isAr ? 'تم نسخ IP بنجاح' : 'IP Copied'}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-4 w-4" />
                        <span>{isAr ? 'نسخ عنوان IP' : 'Copy IP'}</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => handlePingDevice(selectedTarget.device)}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-2.5 text-xs font-bold text-emerald-200 hover:bg-emerald-500/25 transition disabled:opacity-50 cursor-pointer"
                  >
                    <Radio className="h-4 w-4" />
                    <span>
                      {busyAction === 'ping'
                        ? isAr
                          ? 'جاري الفحص...'
                          : 'Pinging...'
                        : isAr
                        ? 'فحص البنق (Ping Dish 📡)'
                        : 'Ping Dish 📡'}
                    </span>
                  </button>

                  {!confirmReboot ? (
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => setConfirmReboot(true)}
                      className="flex w-full items-center justify-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/15 px-4 py-2.5 text-xs font-bold text-rose-200 hover:bg-rose-500/25 transition disabled:opacity-50 cursor-pointer"
                    >
                      <RotateCcw className="h-4 w-4" />
                      <span>
                        {isAr ? 'إعادة تشغيل الطبق (Reboot Dish 🔄)' : 'Reboot Dish 🔄'}
                      </span>
                    </button>
                  ) : (
                    <div className="rounded-xl border border-rose-500/45 bg-rose-950/50 p-3 space-y-2.5">
                      <p className="text-xs font-semibold text-rose-200">
                        {isAr
                          ? `تأكيد إعادة تشغيل ${selectedTarget.device.identity} (فصل وتشغيل PoE على ${selectedTarget.device.interface})؟`
                          : `Confirm PoE/interface reboot for ${selectedTarget.device.identity} on ${selectedTarget.device.interface}?`}
                      </p>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleRebootDevice(selectedTarget.device)}
                          className="flex-1 rounded-lg bg-rose-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-400 cursor-pointer"
                        >
                          {isAr ? 'تأكيد التشغيل 🔄' : 'Confirm Reboot'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmReboot(false)}
                          className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
                        >
                          {isAr ? 'إلغاء' : 'Cancel'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <>
                <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
                  <div>
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-cyan-300">
                      <Server className="h-3.5 w-3.5" />
                      <span>{isAr ? 'منفذ الراوتر' : 'Router Interface'}</span>
                    </span>
                    <h3 className="mt-1 font-mono text-base font-extrabold text-white">
                      {selectedTarget.port.name}
                    </h3>
                  </div>
                  <span
                    className={`rounded-xl border px-2.5 py-1 text-xs font-bold ${
                      selectedTarget.port.running && !selectedTarget.port.disabled
                        ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                        : 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                    }`}
                  >
                    {selectedTarget.port.disabled
                      ? isAr
                        ? 'معطل'
                        : 'Disabled'
                      : selectedTarget.port.running
                      ? isAr
                        ? 'نشط UP'
                        : 'Running'
                      : isAr
                      ? 'متوقف DOWN'
                      : 'Down'}
                  </span>
                </div>

                <dl className="space-y-2.5 text-xs font-mono tabular-nums">
                  <div className="flex items-center justify-between rounded-xl bg-[#050A18]/80 px-3 py-2">
                    <dt className="text-slate-400">{isAr ? 'النوع' : 'Type'}</dt>
                    <dd className="text-white font-bold">{selectedTarget.port.type}</dd>
                  </div>
                  <div className="flex items-center justify-between rounded-xl bg-[#050A18]/80 px-3 py-2">
                    <dt className="text-slate-400">{isAr ? 'الأجهزة المتصلة' : 'Attached Nodes'}</dt>
                    <dd className="text-cyan-300 font-bold">{selectedTarget.attachedCount}</dd>
                  </div>
                  <div className="flex items-center justify-between rounded-xl bg-[#050A18]/80 px-3 py-2">
                    <dt className="text-slate-400">RX Traffic</dt>
                    <dd className="text-emerald-300 font-bold">
                      {formatBytesCompact(selectedTarget.port.rxByte)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between rounded-xl bg-[#050A18]/80 px-3 py-2">
                    <dt className="text-slate-400">TX Traffic</dt>
                    <dd className="text-sky-300 font-bold">
                      {formatBytesCompact(selectedTarget.port.txByte)}
                    </dd>
                  </div>
                </dl>

                <button
                  type="button"
                  onClick={() => setSelectedTarget(null)}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 bg-[#050A18] px-4 py-2 text-xs font-bold text-slate-300 hover:text-white cursor-pointer"
                >
                  <Activity className="h-3.5 w-3.5" />
                  <span>{isAr ? 'إغلاق المعاينة' : 'Close Inspector'}</span>
                </button>
              </>
            )}
          </aside>
        )}
      </div>
    </div>
  );
};
