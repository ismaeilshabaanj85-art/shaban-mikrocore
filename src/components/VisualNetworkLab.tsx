import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Cable,
  CheckCircle2,
  Cpu,
  Globe,
  HardDrive,
  Laptop,
  Network,
  Play,
  Plus,
  Radio,
  RotateCcw,
  Router as RouterIcon,
  Server,
  Settings2,
  Shield,
  Sliders,
  Sparkles,
  Terminal,
  Trash2,
  Wifi,
  X,
  Zap,
} from 'lucide-react';
import { Language } from '../types/mikrocore';
import {
  CableMediaType,
  LabDeviceKind,
  LabLink,
  LabNode,
  LabTopologyState,
  PacketSimulationResult,
  VendorLabScope,
  createDefaultLabNode,
  createVendorLabPreset,
  evaluateLinkHealth,
  executeLabCliCommand,
  runPacketSimulation,
} from '../engine/packetTracerEngine';

interface VisualNetworkLabProps {
  lang: Language;
  vendor: VendorLabScope;
  titleAr?: string;
  titleEn?: string;
}

const DEVICE_PALETTE: Array<{
  kind: LabDeviceKind;
  labelAr: string;
  labelEn: string;
  accent: string;
}> = [
  { kind: 'isp_wan', labelAr: 'خط إنترنت WAN', labelEn: 'ISP WAN', accent: 'text-sky-300 border-sky-500/40' },
  { kind: 'radius_server', labelAr: 'سيرفر RADIUS', labelEn: 'Cloud RADIUS', accent: 'text-indigo-300 border-indigo-500/40' },
  { kind: 'mikrotik', labelAr: 'راوتر MikroTik', labelEn: 'MikroTik', accent: 'text-cyan-300 border-cyan-500/40' },
  { kind: 'cisco', labelAr: 'سيسكو Cisco', labelEn: 'Cisco IOS', accent: 'text-emerald-300 border-emerald-500/40' },
  { kind: 'ubiquiti', labelAr: 'Ubiquiti Edge', labelEn: 'Ubiquiti', accent: 'text-blue-300 border-blue-500/40' },
  { kind: 'pfsense', labelAr: 'pfSense / OPN', labelEn: 'pfSense', accent: 'text-teal-300 border-teal-500/40' },
  { kind: 'huawei_olt', labelAr: 'جهاز OLT فايبر', labelEn: 'Huawei/ZTE OLT', accent: 'text-amber-300 border-amber-500/40' },
  { kind: 'splitter', labelAr: 'سبليتر 1:16', labelEn: 'Splitter', accent: 'text-amber-200 border-amber-500/30' },
  { kind: 'onu', labelAr: 'جهاز ONU', labelEn: 'FTTH ONU', accent: 'text-amber-300 border-amber-500/40' },
  { kind: 'switch', labelAr: 'سويتش Switch', labelEn: 'Switch', accent: 'text-slate-200 border-slate-600' },
  { kind: 'cpe', labelAr: 'جهاز مشترك CPE', labelEn: 'Customer CPE', accent: 'text-rose-200 border-rose-500/40' },
];

const VENDOR_PRESET_LABELS: Record<VendorLabScope, { ar: string; en: string }> = {
  mikrotik: { ar: 'مختبر مايكروتك (دمج خطين + PPPoE)', en: 'MikroTik Multi-WAN PCC + PPPoE' },
  cisco: { ar: 'مختبر سيسكو (Core + VLAN + Switch)', en: 'Cisco Core + VLAN + Access Switch' },
  ubiquiti: { ar: 'مختبر يوبيكويتي (EdgeRouter + AirMAX)', en: 'Ubiquiti EdgeRouter + AirMAX PtP' },
  pfsense: { ar: 'مختبر pfSense (Gateway Group + RADIUS)', en: 'pfSense Multi-WAN + RADIUS' },
  huawei_zte: { ar: 'مختبر الفايبر (BRAS + OLT + Splitter + ONU)', en: 'FTTH OLT + Splitter + ONU Chain' },
};

function getDeviceIcon(kind: LabDeviceKind) {
  switch (kind) {
    case 'isp_wan':
      return <Globe className="h-4 w-4 text-sky-400" />;
    case 'radius_server':
      return <Server className="h-4 w-4 text-indigo-400" />;
    case 'mikrotik':
      return <RouterIcon className="h-4 w-4 text-cyan-400" />;
    case 'cisco':
      return <Cpu className="h-4 w-4 text-emerald-400" />;
    case 'ubiquiti':
      return <Radio className="h-4 w-4 text-blue-400" />;
    case 'pfsense':
      return <Shield className="h-4 w-4 text-teal-400" />;
    case 'huawei_olt':
      return <HardDrive className="h-4 w-4 text-amber-400" />;
    case 'splitter':
      return <Network className="h-4 w-4 text-amber-300" />;
    case 'onu':
      return <Zap className="h-4 w-4 text-amber-300" />;
    case 'switch':
      return <Sliders className="h-4 w-4 text-slate-300" />;
    case 'cpe':
      return <Laptop className="h-4 w-4 text-rose-300" />;
  }
}

export const VisualNetworkLab: React.FC<VisualNetworkLabProps> = ({
  lang,
  vendor,
  titleAr,
  titleEn,
}) => {
  const isAr = lang === 'ar';
  const [activeScope, setActiveScope] = useState<VendorLabScope>(vendor);
  const [topology, setTopology] = useState<LabTopologyState>(() => createVendorLabPreset(vendor));
  const [selectedMedia, setSelectedMedia] = useState<CableMediaType>('copper');
  const [wireMode, setWireMode] = useState(false);
  const [wireSource, setWireSource] = useState<{ nodeId: string; portId: string } | null>(null);
  const [pendingWireModal, setPendingWireModal] = useState<{
    fromNodeId: string;
    toNodeId: string;
    fromPortId: string;
    toPortId: string;
  } | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [drawerTab, setDrawerTab] = useState<'gui' | 'cli'>('gui');
  const [cliInput, setCliInput] = useState('');
  const [newOnuSerial, setNewOnuSerial] = useState('');
  const [simResult, setSimResult] = useState<PacketSimulationResult | null>(null);
  const [animating, setAnimating] = useState(false);

  const canvasRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef<{
    nodeId: string;
    offsetX: number;
    offsetY: number;
    moved: boolean;
  } | null>(null);

  const selectedNode = useMemo(
    () => topology.nodes.find((n) => n.id === selectedNodeId) || null,
    [topology.nodes, selectedNodeId]
  );

  const loadPreset = (scope: VendorLabScope) => {
    setActiveScope(scope);
    setTopology(createVendorLabPreset(scope));
    setSelectedNodeId(null);
    setWireSource(null);
    setPendingWireModal(null);
    setSimResult(null);
    setAnimating(false);
  };

  const addDeviceNode = (kind: LabDeviceKind) => {
    const id = `n_${kind}_${Date.now().toString(36).slice(-4)}`;
    const count = topology.nodes.length;
    const x = 140 + ((count * 95) % 520);
    const y = 130 + ((Math.floor(count / 4) * 110) % 280);
    const nextNode = createDefaultLabNode(id, kind, x, y);
    setTopology((prev) => ({ ...prev, nodes: [...prev.nodes, nextNode] }));
    setSimResult(null);
  };

  const removeNode = (nodeId: string) => {
    setTopology((prev) => ({
      nodes: prev.nodes.filter((n) => n.id !== nodeId),
      links: prev.links.filter((l) => l.fromNodeId !== nodeId && l.toNodeId !== nodeId),
    }));
    if (selectedNodeId === nodeId) setSelectedNodeId(null);
    setSimResult(null);
  };

  const removeLink = (linkId: string) => {
    setTopology((prev) => ({
      ...prev,
      links: prev.links.filter((l) => l.id !== linkId),
    }));
    setSimResult(null);
  };

  const updateNodeConfig = useCallback(
    (nodeId: string, updater: (cfg: LabNode['config']) => LabNode['config']) => {
      setTopology((prev) => ({
        ...prev,
        nodes: prev.nodes.map((n) =>
          n.id === nodeId ? { ...n, config: updater(n.config) } : n
        ),
      }));
      setSimResult(null);
    },
    []
  );

  const handleRunSimulation = () => {
    const res = runPacketSimulation(topology);
    setSimResult(res);
    setAnimating(true);
  };

  const handlePointerDownNode = (
    e: React.PointerEvent<HTMLDivElement>,
    node: LabNode
  ) => {
    if ((e.target as HTMLElement).closest('button')) return;
    if (wireMode) return;
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    draggingRef.current = {
      nodeId: node.id,
      offsetX: e.clientX - rect.left - node.x,
      offsetY: e.clientY - rect.top - node.y,
      moved: false,
    };
  };

  const handlePointerMoveCanvas = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = draggingRef.current;
    if (!drag) return;
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const nextX = Math.max(85, Math.min(rect.width - 85, e.clientX - rect.left - drag.offsetX));
    const nextY = Math.max(48, Math.min(rect.height - 48, e.clientY - rect.top - drag.offsetY));
    drag.moved = true;
    setTopology((prev) => ({
      ...prev,
      nodes: prev.nodes.map((n) =>
        n.id === drag.nodeId ? { ...n, x: Math.round(nextX), y: Math.round(nextY) } : n
      ),
    }));
  };

  const handlePointerUpCanvas = () => {
    const drag = draggingRef.current;
    draggingRef.current = null;
    if (drag && !drag.moved) {
      setSelectedNodeId(drag.nodeId);
    }
  };

  const handleNodeWireClick = (node: LabNode) => {
    if (!wireMode) {
      setSelectedNodeId(node.id);
      return;
    }
    const defaultPort =
      Object.values(node.config.ports).find((p) => p.media === selectedMedia)?.id ||
      Object.keys(node.config.ports)[0] ||
      '';
    if (!wireSource) {
      setWireSource({ nodeId: node.id, portId: defaultPort });
      return;
    }
    if (wireSource.nodeId === node.id) {
      setWireSource(null);
      return;
    }
    setPendingWireModal({
      fromNodeId: wireSource.nodeId,
      toNodeId: node.id,
      fromPortId: wireSource.portId,
      toPortId: defaultPort,
    });
    setWireSource(null);
  };

  const handleConfirmWirePorts = () => {
    if (!pendingWireModal) return;
    const newLink: LabLink = {
      id: `l_${Date.now().toString(36).slice(-5)}`,
      fromNodeId: pendingWireModal.fromNodeId,
      fromPortId: pendingWireModal.fromPortId,
      toNodeId: pendingWireModal.toNodeId,
      toPortId: pendingWireModal.toPortId,
      mediaType: selectedMedia,
    };
    setTopology((prev) => ({ ...prev, links: [...prev.links, newLink] }));
    setPendingWireModal(null);
    setWireMode(false);
    setSimResult(null);
  };

  const handleRunCli = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedNode || !cliInput.trim()) return;
    const { nextConfig } = executeLabCliCommand(selectedNode, cliInput, lang);
    updateNodeConfig(selectedNode.id, () => nextConfig);
    setCliInput('');
  };

  const quickCliSuggestions = useMemo(() => {
    if (!selectedNode) return [];
    if (selectedNode.kind === 'huawei_olt') {
      return [
        'display ont info 0 all',
        'ont add 0 1 sn-auth HWTC-2026',
        'service-port vlan 110',
      ];
    }
    if (selectedNode.kind === 'pfsense') {
      return ['pfctl -sr', 'enable nat', 'gateway-group wan1 wan2'];
    }
    if (selectedNode.kind === 'cisco') {
      return ['show running-config', 'enable nat', 'vlan 20'];
    }
    if (selectedNode.kind === 'ubiquiti') {
      return [
        'show configuration',
        'set service load-balance group SHABAN_LB',
        'enable nat',
      ];
    }
    return [
      '/export',
      '/ip firewall nat add chain=srcnat out-interface=wan1 action=masquerade',
      '/ip firewall mangle add per-connection-classifier=both-addresses:2/0',
      '/ip route add dst-address=0.0.0.0/0 gateway=wan1',
    ];
  }, [selectedNode]);

  const linkHealthMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof evaluateLinkHealth>>();
    for (const link of topology.links) {
      map.set(link.id, evaluateLinkHealth(link, topology.nodes));
    }
    return map;
  }, [topology.links, topology.nodes]);

  return (
    <div className="space-y-4" data-testid="visual-network-lab">
      {/* Header & Top Simulation Controls */}
      <div className="noc-glass rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base sm:text-lg font-extrabold text-white flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-cyan-400 shrink-0" />
              <span>
                {isAr
                  ? titleAr || 'المحاكي البصري التفاعلي (Visual Packet Tracer Lab)'
                  : titleEn || 'Interactive Visual Packet Tracer Lab'}
              </span>
            </h3>
            <p className="mt-0.5 text-xs text-slate-400">
              {isAr
                ? 'اسحب الأجهزة، صل الكابلات (نحاسي/فايبر/لاسلكي)، برمج عبر الواجهة أو CLI، واختبر مسار الحزم ودمج السرعات فوراً.'
                : 'Drag devices, connect Copper/Fiber/Wireless cables, configure GUI or CLI, and run live multi-WAN packet & speed simulations.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={activeScope}
              onChange={(e) => loadPreset(e.target.value as VendorLabScope)}
              aria-label={isAr ? 'اختر نموذج المختبر الجاهز' : 'Select Lab Preset'}
              className="rounded-xl border border-slate-700 bg-[#050A18]/90 px-3 py-2 text-xs font-bold text-cyan-200 outline-none focus:border-cyan-400 cursor-pointer"
            >
              {(Object.keys(VENDOR_PRESET_LABELS) as VendorLabScope[]).map((sc) => (
                <option key={sc} value={sc}>
                  {isAr ? VENDOR_PRESET_LABELS[sc].ar : VENDOR_PRESET_LABELS[sc].en}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => loadPreset(activeScope)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-[#0B142B] px-3 py-2 text-xs font-bold text-slate-200 hover:border-cyan-400/50 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{isAr ? 'إعادة ضبط' : 'Reset'}</span>
            </button>

            <button
              type="button"
              data-testid="lab-run-simulation-btn"
              onClick={handleRunSimulation}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-400 px-4 py-2 text-xs font-extrabold text-slate-950 shadow-[0_0_20px_rgba(0,229,255,0.28)] hover:brightness-110 cursor-pointer whitespace-nowrap"
            >
              <Play className="h-3.5 w-3.5" />
              <span>
                {isAr
                  ? 'اختبار الاتصال والدمج والسرعة'
                  : 'Run Live Packet & Speed Test'}
              </span>
            </button>
          </div>
        </div>

        {/* Cable Media Selector + Wire Mode + Quick Add Devices */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold text-slate-400">
              {isAr ? 'نوع الكابل:' : 'Cable Media:'}
            </span>
            {(
              [
                { id: 'copper', labelAr: 'نحاسي Copper', labelEn: 'Copper (RJ45)', cls: 'border-sky-400/60 bg-sky-500/15 text-sky-200' },
                { id: 'fiber', labelAr: 'فايبر Fiber', labelEn: 'Fiber Optic', cls: 'border-amber-400/60 bg-amber-500/15 text-amber-200' },
                { id: 'wireless', labelAr: 'لاسلكي Wireless', labelEn: 'Wireless PtP', cls: 'border-cyan-400/60 bg-cyan-500/15 text-cyan-200' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setSelectedMedia(m.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                  selectedMedia === m.id
                    ? m.cls
                    : 'border-slate-800 bg-[#050A18]/75 text-slate-400 hover:text-slate-200'
                }`}
              >
                {m.id === 'fiber' ? (
                  <Cable className="h-3.5 w-3.5" />
                ) : m.id === 'wireless' ? (
                  <Wifi className="h-3.5 w-3.5" />
                ) : (
                  <Network className="h-3.5 w-3.5" />
                )}
                <span>{isAr ? m.labelAr : m.labelEn}</span>
              </button>
            ))}

            <button
              type="button"
              data-testid="lab-wire-mode-btn"
              onClick={() => {
                setWireMode((prev) => !prev);
                setWireSource(null);
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-extrabold transition cursor-pointer whitespace-nowrap ${
                wireMode
                  ? 'border-emerald-400 bg-emerald-500/25 text-emerald-100 shadow-[0_0_15px_rgba(16,185,129,0.3)]'
                  : 'border-slate-700 bg-[#0D1528] text-slate-200 hover:border-emerald-400/50'
              }`}
            >
              <Cable className="h-3.5 w-3.5" />
              <span>
                {wireMode
                  ? wireSource
                    ? isAr
                      ? 'اضغط الجهاز الثاني للربط...'
                      : 'Tap destination device...'
                    : isAr
                    ? 'اضغط الجهاز الأول...'
                    : 'Tap source device...'
                  : isAr
                  ? 'ربط كابل بين جهازين'
                  : 'Connect Cable'}
              </span>
            </button>
          </div>
        </div>

        {/* Device Add Palette */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-bold text-slate-400 me-1">
            {isAr ? '+ إضافة جهاز:' : '+ Add Device:'}
          </span>
          {DEVICE_PALETTE.map((d) => (
            <button
              key={d.kind}
              type="button"
              onClick={() => addDeviceNode(d.kind)}
              className={`inline-flex items-center gap-1 rounded-lg border bg-[#050A18]/80 px-2.5 py-1 text-[11px] font-bold hover:brightness-125 cursor-pointer whitespace-nowrap ${d.accent}`}
            >
              <Plus className="h-3 w-3" />
              <span>{isAr ? d.labelAr : d.labelEn}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Live Diagnostic Result Banner */}
      {simResult && (
        <div
          data-testid="lab-simulation-result"
          role="status"
          className={`noc-glass rounded-2xl border p-4 space-y-2 ${
            simResult.success
              ? 'border-emerald-500/50 bg-emerald-950/25'
              : 'border-rose-500/50 bg-rose-950/25'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-extrabold text-white">
              {simResult.success ? (
                <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" />
              ) : (
                <Activity className="h-5 w-5 text-rose-400 shrink-0" />
              )}
              <span>{isAr ? simResult.statusBadgeAr : simResult.statusBadgeEn}</span>
            </div>
            {simResult.success && (
              <div className="flex flex-wrap items-center gap-2 font-mono text-xs font-bold tabular-nums" dir="ltr">
                {simResult.wanBreakdown.map((w, idx) => (
                  <span
                    key={`${w.label}-${idx}`}
                    className="rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-2.5 py-1 text-cyan-200"
                  >
                    {w.label}: {w.speedMbps} Mbps
                  </span>
                ))}
                <span className="rounded-lg border border-emerald-400/50 bg-emerald-500/20 px-2.5 py-1 text-emerald-200">
                  Total = {simResult.totalBondedMbps} Mbps
                </span>
              </div>
            )}
          </div>
          <p className="text-xs text-slate-200 leading-relaxed">
            {isAr ? simResult.reasonAr : simResult.reasonEn}
          </p>
        </div>
      )}

      {/* Main Interactive Topology Canvas + Side Drawer Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5 items-start">
        <div className="xl:col-span-2 noc-glass rounded-2xl overflow-hidden border border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/90 bg-slate-950/60 px-4 py-2.5 text-[11px] text-slate-300">
            <span className="font-bold">
              {isAr
                ? 'لوحة التوصيل الحية (اضغط أي جهاز للبرمجة أو اسحبه للترتيب)'
                : 'Live Topology Canvas (Tap a device to configure or drag to arrange)'}
            </span>
            <span className="font-mono text-slate-400 tabular-nums">
              {topology.nodes.length} {isAr ? 'أجهزة' : 'Nodes'} · {topology.links.length}{' '}
              {isAr ? 'كابلات' : 'Links'}
            </span>
          </div>

          <div
            ref={canvasRef}
            onPointerMove={handlePointerMoveCanvas}
            onPointerUp={handlePointerUpCanvas}
            onPointerCancel={handlePointerUpCanvas}
            className="relative h-[560px] w-full overflow-hidden bg-[#040814] select-none touch-none"
            style={{
              backgroundImage:
                'radial-gradient(rgba(56, 189, 248, 0.14) 1px, transparent 1px)',
              backgroundSize: '24px 24px',
            }}
          >
            {/* SVG Links & Animated Packets Layer */}
            <svg className="absolute inset-0 h-full w-full pointer-events-none">
              {topology.links.map((link) => {
                const n1 = topology.nodes.find((n) => n.id === link.fromNodeId);
                const n2 = topology.nodes.find((n) => n.id === link.toNodeId);
                if (!n1 || !n2) return null;
                const health = linkHealthMap.get(link.id);
                const isFailed = !health?.ok || simResult?.failedLinkId === link.id;
                const stroke = isFailed
                  ? '#F43F5E'
                  : link.mediaType === 'fiber'
                  ? '#F59E0B'
                  : link.mediaType === 'wireless'
                  ? '#22D3EE'
                  : '#38BDF8';
                const dash = link.mediaType === 'wireless' ? '7 5' : undefined;
                const midX = (n1.x + n2.x) / 2;
                const midY = (n1.y + n2.y) / 2;

                return (
                  <g key={link.id}>
                    <line
                      x1={n1.x}
                      y1={n1.y}
                      x2={n2.x}
                      y2={n2.y}
                      stroke={stroke}
                      strokeWidth={isFailed ? 3 : 2.5}
                      strokeDasharray={dash}
                      strokeOpacity={0.85}
                    />
                    <circle
                      cx={midX}
                      cy={midY}
                      r={5}
                      fill={isFailed ? '#F43F5E' : '#10B981'}
                      stroke="#040814"
                      strokeWidth={1.5}
                    />
                  </g>
                );
              })}

              {/* Animated Live Packet Dots */}
              {animating &&
                simResult?.animatedFlows.map((flow, flowIdx) => {
                  const pts = flow.nodeIds
                    .map((nid) => topology.nodes.find((n) => n.id === nid))
                    .filter(Boolean) as LabNode[];
                  if (pts.length < 2) return null;
                  const pathD = pts
                    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`)
                    .join(' ');
                  const color = flow.status === 'ok' ? '#10B981' : '#F43F5E';

                  return (
                    <g key={flow.id}>
                      <path
                        d={pathD}
                        fill="none"
                        stroke={color}
                        strokeWidth={4}
                        strokeOpacity={0.22}
                      />
                      <circle r={5.5} fill={color} stroke="#FFFFFF" strokeWidth={1.5}>
                        <animateMotion
                          dur={`${1.8 + flowIdx * 0.25}s`}
                          repeatCount="indefinite"
                          path={pathD}
                        />
                      </circle>
                    </g>
                  );
                })}
            </svg>

            {/* Draggable Device Nodes */}
            {topology.nodes.map((node) => {
              const isSelected = selectedNodeId === node.id;
              const isWireStart = wireSource?.nodeId === node.id;
              const isFaultNode = simResult?.failedNodeId === node.id;
              const attachedLinks = topology.links.filter(
                (l) => l.fromNodeId === node.id || l.toNodeId === node.id
              );
              const hasBrokenLink = attachedLinks.some((l) => !linkHealthMap.get(l.id)?.ok);

              return (
                <div
                  key={node.id}
                  data-testid={`lab-node-${node.id}`}
                  onPointerDown={(e) => handlePointerDownNode(e, node)}
                  onClick={() => handleNodeWireClick(node)}
                  style={{
                    left: `${node.x}px`,
                    top: `${node.y}px`,
                    transform: 'translate(-50%, -50%)',
                  }}
                  className={`absolute w-36 rounded-xl border p-2.5 shadow-lg transition cursor-grab active:cursor-grabbing ${
                    isFaultNode || hasBrokenLink
                      ? 'border-rose-500 bg-rose-950/85'
                      : isWireStart
                      ? 'border-emerald-400 bg-emerald-950/80 ring-2 ring-emerald-400/50'
                      : isSelected
                      ? 'border-cyan-400 bg-[#0D1A36] ring-2 ring-cyan-400/40'
                      : 'border-slate-700/90 bg-[#0B142B]/95 hover:border-cyan-400/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {getDeviceIcon(node.kind)}
                      <span className="truncate text-[11px] font-extrabold text-white">
                        {node.config.hostname}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        removeNode(node.id);
                      }}
                      title={isAr ? 'حذف الجهاز' : 'Delete Device'}
                      className="rounded p-0.5 text-slate-400 hover:text-rose-400 cursor-pointer shrink-0"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>

                  <div className="mt-1.5 flex items-center justify-between text-[10px] font-mono text-slate-300">
                    <span className="truncate">
                      {node.kind === 'isp_wan'
                        ? `${node.config.wanConfig.speedMbps} Mbps`
                        : node.kind === 'huawei_olt'
                        ? `+${node.config.oltConfig.txDbm}dBm V${node.config.oltConfig.serviceVlan}`
                        : node.kind === 'onu'
                        ? `V${node.config.onuConfig.vlanId}`
                        : node.kind === 'cpe'
                        ? node.config.cpeConfig.mode.toUpperCase()
                        : node.config.natMasquerade
                        ? 'NAT ON'
                        : 'NO NAT'}
                    </span>
                    <span className={hasBrokenLink || isFaultNode ? 'text-rose-300' : 'text-emerald-300'}>
                      {hasBrokenLink || isFaultNode ? '🔴' : '🟢'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Connected Links Status Footer */}
          <div className="border-t border-slate-800/90 bg-slate-950/60 p-3 flex flex-wrap gap-2">
            {topology.links.map((link) => {
              const n1 = topology.nodes.find((n) => n.id === link.fromNodeId);
              const n2 = topology.nodes.find((n) => n.id === link.toNodeId);
              const health = linkHealthMap.get(link.id);
              return (
                <div
                  key={link.id}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-mono ${
                    health?.ok
                      ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
                      : 'border-rose-500/45 bg-rose-500/15 text-rose-200'
                  }`}
                >
                  <span>{health?.ok ? '🟢' : '🔴'}</span>
                  <span dir="ltr">
                    {n1?.config.hostname}:{link.fromPortId} ↔ {n2?.config.hostname}:{link.toPortId} [{link.mediaType}]
                  </span>
                  <button
                    type="button"
                    onClick={() => removeLink(link.id)}
                    title={isAr ? 'فصل الكابل' : 'Disconnect Cable'}
                    className="ms-1 text-slate-400 hover:text-rose-300 cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Dual-Mode Device Inspector Drawer (GUI + Live Vendor CLI) */}
        <div className="noc-glass rounded-2xl border border-slate-800 overflow-hidden">
          {!selectedNode ? (
            <div className="p-8 text-center space-y-2">
              <Settings2 className="h-8 w-8 text-cyan-400 mx-auto opacity-80" />
              <p className="text-sm font-bold text-white">
                {isAr ? 'اضغط أي جهاز على الخريطة' : 'Select a Device on Canvas'}
              </p>
              <p className="text-xs text-slate-400 leading-relaxed">
                {isAr
                  ? 'انقر على الراوتر، OLT، ONU أو جهاز المشترك لبرمجته عبر الواجهة الرسومية أو تيرمينال CLI المباشر.'
                  : 'Click any Router, OLT, ONU, or Customer CPE to configure it via Visual GUI or Live CLI Terminal.'}
              </p>
            </div>
          ) : (
            <div className="p-4 space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-3">
                <div className="flex items-center gap-2 min-w-0">
                  {getDeviceIcon(selectedNode.kind)}
                  <div className="min-w-0">
                    <h4 className="truncate text-sm font-extrabold text-white">
                      {selectedNode.config.hostname}
                    </h4>
                    <p className="text-[10px] font-mono uppercase text-cyan-300">
                      {selectedNode.kind}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedNodeId(null)}
                  className="rounded-lg border border-slate-700 p-1 text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Dual-Mode Tabs */}
              <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-950/70 p-1">
                <button
                  type="button"
                  onClick={() => setDrawerTab('gui')}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-bold cursor-pointer ${
                    drawerTab === 'gui'
                      ? 'bg-cyan-400 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Sliders className="h-3.5 w-3.5" />
                  <span>{isAr ? 'الواجهة الرسومية GUI' : 'Visual GUI'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDrawerTab('cli')}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-bold cursor-pointer ${
                    drawerTab === 'cli'
                      ? 'bg-emerald-400 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Terminal className="h-3.5 w-3.5" />
                  <span>{isAr ? 'تيرمينال CLI' : 'Live CLI'}</span>
                </button>
              </div>

              {drawerTab === 'gui' ? (
                <div className="space-y-3.5 max-h-[460px] overflow-y-auto pe-1 text-xs">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-400">
                      {isAr ? 'اسم الجهاز (Hostname)' : 'Device Hostname'}
                    </label>
                    <input
                      type="text"
                      value={selectedNode.config.hostname}
                      onChange={(e) =>
                        updateNodeConfig(selectedNode.id, (c) => ({
                          ...c,
                          hostname: e.target.value,
                        }))
                      }
                      className="w-full rounded-xl border border-slate-700 bg-[#050A18]/90 px-3 py-2 text-xs text-white outline-none focus:border-cyan-400"
                    />
                  </div>

                  {/* ISP WAN Specific */}
                  {selectedNode.kind === 'isp_wan' && (
                    <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-3 space-y-2.5">
                      <div>
                        <label className="mb-1 block text-[11px] text-slate-400">
                          {isAr ? 'سرعة الخط (Mbps)' : 'Line Bandwidth (Mbps)'}
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={10000}
                          value={selectedNode.config.wanConfig.speedMbps}
                          onChange={(e) =>
                            updateNodeConfig(selectedNode.id, (c) => ({
                              ...c,
                              wanConfig: {
                                ...c.wanConfig,
                                speedMbps: Math.max(1, Number(e.target.value) || 20),
                              },
                            }))
                          }
                          className="w-full rounded-lg border border-slate-700 bg-[#050A18] px-3 py-1.5 font-mono text-xs text-cyan-300 tabular-nums"
                        />
                      </div>
                      <label className="flex items-center gap-2 font-bold text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selectedNode.config.wanConfig.online}
                          onChange={(e) =>
                            updateNodeConfig(selectedNode.id, (c) => ({
                              ...c,
                              wanConfig: { ...c.wanConfig, online: e.target.checked },
                            }))
                          }
                          className="accent-emerald-400"
                        />
                        <span>{isAr ? 'الخط متصل بالإنترنت (Online)' : 'ISP Upstream Online'}</span>
                      </label>
                    </div>
                  )}

                  {/* RADIUS Server Specific */}
                  {selectedNode.kind === 'radius_server' && (
                    <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-3 space-y-2">
                      <label className="block text-[11px] text-slate-400">
                        {isAr ? 'كلمة سر الراديوس (Shared Secret)' : 'RADIUS Shared Secret'}
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        value={selectedNode.config.radiusConfig.sharedSecret}
                        onChange={(e) =>
                          updateNodeConfig(selectedNode.id, (c) => ({
                            ...c,
                            radiusConfig: { ...c.radiusConfig, sharedSecret: e.target.value },
                          }))
                        }
                        className="w-full rounded-lg border border-slate-700 bg-[#050A18] px-3 py-1.5 font-mono text-xs text-indigo-300"
                      />
                    </div>
                  )}

                  {/* Core Routers (MikroTik / Cisco / Ubiquiti / pfSense) */}
                  {(selectedNode.kind === 'mikrotik' ||
                    selectedNode.kind === 'cisco' ||
                    selectedNode.kind === 'ubiquiti' ||
                    selectedNode.kind === 'pfsense') && (
                    <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-3 space-y-3">
                      <label className="flex items-center gap-2 font-bold text-emerald-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selectedNode.config.natMasquerade}
                          onChange={(e) =>
                            updateNodeConfig(selectedNode.id, (c) => ({
                              ...c,
                              natMasquerade: e.target.checked,
                            }))
                          }
                          className="accent-emerald-400"
                        />
                        <span>{isAr ? 'تفعيل NAT Masquerade' : 'Enable NAT Masquerade'}</span>
                      </label>

                      <div className="space-y-1.5">
                        <label className="flex items-center gap-2 font-bold text-cyan-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={selectedNode.config.loadBalancing.enabled}
                            onChange={(e) =>
                              updateNodeConfig(selectedNode.id, (c) => ({
                                ...c,
                                loadBalancing: {
                                  ...c.loadBalancing,
                                  enabled: e.target.checked,
                                  method: e.target.checked
                                    ? c.loadBalancing.method === 'none'
                                      ? 'pcc'
                                      : c.loadBalancing.method
                                    : 'none',
                                },
                              }))
                            }
                            className="accent-cyan-400"
                          />
                          <span>
                            {isAr ? 'تفعيل دمج الخطوط Multi-WAN' : 'Enable Multi-WAN Load Balancing'}
                          </span>
                        </label>
                        {selectedNode.config.loadBalancing.enabled && (
                          <select
                            value={selectedNode.config.loadBalancing.method}
                            onChange={(e) =>
                              updateNodeConfig(selectedNode.id, (c) => ({
                                ...c,
                                loadBalancing: {
                                  ...c.loadBalancing,
                                  method: e.target.value as LabNode['config']['loadBalancing']['method'],
                                },
                              }))
                            }
                            className="w-full rounded-lg border border-slate-700 bg-[#050A18] px-2.5 py-1.5 text-xs text-white"
                          >
                            <option value="pcc">PCC (Per Connection Classifier)</option>
                            <option value="nth">NTH Round-Robin</option>
                            <option value="gateway_group">Gateway Group Bonding</option>
                            <option value="failover">Failover Backup Only</option>
                          </select>
                        )}
                      </div>

                      <div className="border-t border-slate-800/80 pt-2 space-y-2">
                        <label className="flex items-center gap-2 font-bold text-indigo-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={selectedNode.config.pppoeServer.enabled}
                            onChange={(e) =>
                              updateNodeConfig(selectedNode.id, (c) => ({
                                ...c,
                                pppoeServer: { ...c.pppoeServer, enabled: e.target.checked },
                              }))
                            }
                            className="accent-indigo-400"
                          />
                          <span>{isAr ? 'سيرفر PPPoE + RADIUS' : 'PPPoE Server + RADIUS'}</span>
                        </label>
                        {selectedNode.config.pppoeServer.enabled && (
                          <div className="grid grid-cols-1 gap-2">
                            <input
                              type="text"
                              dir="ltr"
                              value={selectedNode.config.pppoeServer.radiusSecret}
                              onChange={(e) =>
                                updateNodeConfig(selectedNode.id, (c) => ({
                                  ...c,
                                  pppoeServer: {
                                    ...c.pppoeServer,
                                    radiusSecret: e.target.value,
                                  },
                                }))
                              }
                              placeholder="RADIUS Secret"
                              className="w-full rounded-lg border border-slate-700 bg-[#050A18] px-2.5 py-1.5 font-mono text-xs text-indigo-200"
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Huawei / ZTE OLT */}
                  {selectedNode.kind === 'huawei_olt' && (
                    <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-3 space-y-2.5">
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="mb-1 block text-[10px] text-slate-400">TX (dBm)</label>
                          <input
                            type="number"
                            value={selectedNode.config.oltConfig.txDbm}
                            onChange={(e) =>
                              updateNodeConfig(selectedNode.id, (c) => ({
                                ...c,
                                oltConfig: {
                                  ...c.oltConfig,
                                  txDbm: Number(e.target.value) || 0,
                                },
                              }))
                            }
                            className="w-full rounded-lg border border-slate-700 bg-[#050A18] px-2.5 py-1 font-mono text-xs text-amber-300"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[10px] text-slate-400">Service VLAN</label>
                          <input
                            type="number"
                            value={selectedNode.config.oltConfig.serviceVlan}
                            onChange={(e) =>
                              updateNodeConfig(selectedNode.id, (c) => ({
                                ...c,
                                oltConfig: {
                                  ...c.oltConfig,
                                  serviceVlan: Number(e.target.value) || 110,
                                },
                              }))
                            }
                            className="w-full rounded-lg border border-slate-700 bg-[#050A18] px-2.5 py-1 font-mono text-xs text-white"
                          />
                        </div>
                      </div>
                      <div className="space-y-1">
                        <label className="block text-[10px] text-slate-400">
                          {isAr ? 'أجهزة ONU المسجلة:' : 'Registered ONUs:'}
                        </label>
                        <div className="flex flex-wrap gap-1">
                          {selectedNode.config.oltConfig.registeredOnus.map((sn) => (
                            <span
                              key={sn}
                              className="inline-flex items-center gap-1 rounded bg-amber-500/15 border border-amber-500/35 px-2 py-0.5 font-mono text-[10px] text-amber-200"
                            >
                              {sn}
                              <button
                                type="button"
                                onClick={() =>
                                  updateNodeConfig(selectedNode.id, (c) => ({
                                    ...c,
                                    oltConfig: {
                                      ...c.oltConfig,
                                      registeredOnus: c.oltConfig.registeredOnus.filter(
                                        (x) => x !== sn
                                      ),
                                    },
                                  }))
                                }
                                className="hover:text-rose-400 cursor-pointer"
                              >
                                ×
                              </button>
                            </span>
                          ))}
                        </div>
                        <div className="flex gap-1.5 pt-1">
                          <input
                            type="text"
                            dir="ltr"
                            value={newOnuSerial}
                            onChange={(e) => setNewOnuSerial(e.target.value)}
                            placeholder="HWTC-2026"
                            className="flex-1 rounded-lg border border-slate-700 bg-[#050A18] px-2 py-1 font-mono text-[11px] text-white"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const sn = newOnuSerial.trim().toUpperCase();
                              if (!sn) return;
                              updateNodeConfig(selectedNode.id, (c) => ({
                                ...c,
                                oltConfig: {
                                  ...c.oltConfig,
                                  registeredOnus: c.oltConfig.registeredOnus.includes(sn)
                                    ? c.oltConfig.registeredOnus
                                    : [...c.oltConfig.registeredOnus, sn],
                                },
                              }));
                              setNewOnuSerial('');
                            }}
                            className="rounded-lg bg-amber-400 px-2.5 py-1 text-[11px] font-bold text-slate-950 cursor-pointer"
                          >
                            + ONT
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* ONU Device */}
                  {selectedNode.kind === 'onu' && (
                    <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-3 space-y-2">
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="mb-1 block text-[10px] text-slate-400">Serial (SN)</label>
                          <input
                            type="text"
                            dir="ltr"
                            value={selectedNode.config.onuConfig.serialNumber}
                            onChange={(e) =>
                              updateNodeConfig(selectedNode.id, (c) => ({
                                ...c,
                                onuConfig: {
                                  ...c.onuConfig,
                                  serialNumber: e.target.value.toUpperCase(),
                                },
                              }))
                            }
                            className="w-full rounded-lg border border-slate-700 bg-[#050A18] px-2.5 py-1 font-mono text-xs text-amber-200"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[10px] text-slate-400">VLAN ID</label>
                          <input
                            type="number"
                            value={selectedNode.config.onuConfig.vlanId}
                            onChange={(e) =>
                              updateNodeConfig(selectedNode.id, (c) => ({
                                ...c,
                                onuConfig: {
                                  ...c.onuConfig,
                                  vlanId: Number(e.target.value) || 110,
                                },
                              }))
                            }
                            className="w-full rounded-lg border border-slate-700 bg-[#050A18] px-2.5 py-1 font-mono text-xs text-white"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Customer CPE */}
                  {selectedNode.kind === 'cpe' && (
                    <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-3 space-y-2">
                      <div>
                        <label className="mb-1 block text-[10px] text-slate-400">
                          {isAr ? 'وضع الاتصال' : 'Connection Mode'}
                        </label>
                        <select
                          value={selectedNode.config.cpeConfig.mode}
                          onChange={(e) =>
                            updateNodeConfig(selectedNode.id, (c) => ({
                              ...c,
                              cpeConfig: {
                                ...c.cpeConfig,
                                mode: e.target.value as 'dhcp' | 'pppoe' | 'static',
                              },
                            }))
                          }
                          className="w-full rounded-lg border border-slate-700 bg-[#050A18] px-2.5 py-1.5 text-xs text-white"
                        >
                          <option value="dhcp">DHCP Client</option>
                          <option value="pppoe">PPPoE Dialer</option>
                          <option value="static">Static IP</option>
                        </select>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="mb-1 block text-[10px] text-slate-400">IP / CIDR</label>
                          <input
                            type="text"
                            dir="ltr"
                            value={selectedNode.config.cpeConfig.ip}
                            onChange={(e) =>
                              updateNodeConfig(selectedNode.id, (c) => ({
                                ...c,
                                cpeConfig: { ...c.cpeConfig, ip: e.target.value },
                              }))
                            }
                            className="w-full rounded-lg border border-slate-700 bg-[#050A18] px-2 py-1 font-mono text-[11px] text-white"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[10px] text-slate-400">Gateway</label>
                          <input
                            type="text"
                            dir="ltr"
                            value={selectedNode.config.cpeConfig.gateway}
                            onChange={(e) =>
                              updateNodeConfig(selectedNode.id, (c) => ({
                                ...c,
                                cpeConfig: { ...c.cpeConfig, gateway: e.target.value },
                              }))
                            }
                            className="w-full rounded-lg border border-slate-700 bg-[#050A18] px-2 py-1 font-mono text-[11px] text-white"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Ports List */}
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-bold text-slate-300">
                      {isAr ? 'منافذ الجهاز والآيبي:' : 'Interfaces & Ports:'}
                    </p>
                    {Object.values(selectedNode.config.ports).map((p) => (
                      <div
                        key={p.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/60 px-2.5 py-1.5"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <button
                            type="button"
                            onClick={() =>
                              updateNodeConfig(selectedNode.id, (c) => ({
                                ...c,
                                ports: {
                                  ...c.ports,
                                  [p.id]: { ...p, enabled: !p.enabled },
                                },
                              }))
                            }
                            className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold cursor-pointer ${
                              p.enabled
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-rose-500/20 text-rose-300'
                            }`}
                          >
                            {p.enabled ? 'UP' : 'DOWN'}
                          </button>
                          <span className="font-mono text-[11px] font-bold text-white truncate">
                            {p.label}
                          </span>
                          <span className="text-[10px] font-mono text-slate-400">[{p.media}]</span>
                        </div>
                        <input
                          type="text"
                          dir="ltr"
                          value={p.ip || ''}
                          onChange={(e) =>
                            updateNodeConfig(selectedNode.id, (c) => ({
                              ...c,
                              ports: {
                                ...c.ports,
                                [p.id]: { ...p, ip: e.target.value },
                              },
                            }))
                          }
                          placeholder="IP/24"
                          className="w-28 rounded border border-slate-700 bg-[#050A18] px-2 py-0.5 font-mono text-[10px] text-cyan-200"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-1">
                    {quickCliSuggestions.map((cmdStr) => (
                      <button
                        key={cmdStr}
                        type="button"
                        onClick={() => {
                          const { nextConfig } = executeLabCliCommand(selectedNode, cmdStr, lang);
                          updateNodeConfig(selectedNode.id, () => nextConfig);
                        }}
                        dir="ltr"
                        className="rounded-lg border border-slate-700 bg-[#050A18] px-2 py-1 font-mono text-[10px] text-emerald-300 hover:border-emerald-400/50 cursor-pointer"
                      >
                        {cmdStr}
                      </button>
                    ))}
                  </div>

                  <div
                    dir="ltr"
                    className="h-56 overflow-y-auto rounded-xl border border-slate-800 bg-[#030712] p-3 font-mono text-[11px] text-emerald-300 space-y-1 whitespace-pre-wrap"
                  >
                    {selectedNode.config.cliHistory.length === 0 ? (
                      <span className="text-slate-500">
                        {isAr
                          ? 'اكتب أمر مثل /export أو show running-config أو enable nat'
                          : 'Type a command e.g. /export or show running-config'}
                      </span>
                    ) : (
                      selectedNode.config.cliHistory.map((line, i) => <div key={i}>{line}</div>)
                    )}
                  </div>

                  <form onSubmit={handleRunCli} className="flex gap-2">
                    <input
                      type="text"
                      dir="ltr"
                      value={cliInput}
                      onChange={(e) => setCliInput(e.target.value)}
                      placeholder="/export | show running-config"
                      className="flex-1 rounded-xl border border-slate-700 bg-[#050A18] px-3 py-2 font-mono text-xs text-white outline-none focus:border-emerald-400"
                    />
                    <button
                      type="submit"
                      className="rounded-xl bg-emerald-400 px-3.5 py-2 text-xs font-extrabold text-slate-950 hover:bg-emerald-300 cursor-pointer"
                    >
                      Run
                    </button>
                  </form>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Port Picker Modal when connecting two devices */}
      {pendingWireModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="noc-glass w-full max-w-md rounded-2xl p-5 space-y-4 border border-cyan-500/40">
            <h4 className="text-sm font-extrabold text-white">
              {isAr ? 'اختر منافذ التوصيل للكابل' : 'Select Link Ports'} ({selectedMedia.toUpperCase()})
            </h4>
            {(() => {
              const n1 = topology.nodes.find((n) => n.id === pendingWireModal.fromNodeId);
              const n2 = topology.nodes.find((n) => n.id === pendingWireModal.toNodeId);
              if (!n1 || !n2) return null;
              return (
                <div className="space-y-3 text-xs">
                  <div>
                    <label className="mb-1 block text-slate-400">{n1.config.hostname}</label>
                    <select
                      value={pendingWireModal.fromPortId}
                      onChange={(e) =>
                        setPendingWireModal({ ...pendingWireModal, fromPortId: e.target.value })
                      }
                      className="w-full rounded-xl border border-slate-700 bg-[#050A18] px-3 py-2 font-mono text-white"
                    >
                      {Object.values(n1.config.ports).map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.label} ({p.media})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-slate-400">{n2.config.hostname}</label>
                    <select
                      value={pendingWireModal.toPortId}
                      onChange={(e) =>
                        setPendingWireModal({ ...pendingWireModal, toPortId: e.target.value })
                      }
                      className="w-full rounded-xl border border-slate-700 bg-[#050A18] px-3 py-2 font-mono text-white"
                    >
                      {Object.values(n2.config.ports).map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.label} ({p.media})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              );
            })()}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingWireModal(null)}
                className="rounded-xl border border-slate-700 px-4 py-2 text-xs text-slate-300 cursor-pointer"
              >
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={handleConfirmWirePorts}
                className="rounded-xl bg-cyan-400 px-4 py-2 text-xs font-extrabold text-slate-950 cursor-pointer"
              >
                {isAr ? 'توصيل الكابل' : 'Attach Cable'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
