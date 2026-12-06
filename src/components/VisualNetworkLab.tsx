import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Cable,
  CheckCircle2,
  Cpu,
  Gauge,
  Globe,
  HardDrive,
  Laptop,
  Maximize2,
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
  Wrench,
  X,
  Zap,
  ZoomIn,
  ZoomOut,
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
  evaluateLinkHealth,
  evaluateWirelessBridge,
  executeLabCliCommand,
  getVendorLabScenarios,
  runPacketSimulation,
} from '../engine/packetTracerEngine';

interface VisualNetworkLabProps {
  lang: Language;
  vendor: VendorLabScope;
  titleAr?: string;
  titleEn?: string;
}

const ALL_PALETTE_ITEMS: Array<{
  kind: LabDeviceKind;
  labelAr: string;
  labelEn: string;
  accent: string;
}> = [
  { kind: 'isp_wan', labelAr: 'خط WAN', labelEn: 'ISP WAN', accent: 'text-sky-300 border-sky-500/40' },
  { kind: 'mikrotik', labelAr: 'MikroTik', labelEn: 'MikroTik', accent: 'text-cyan-300 border-cyan-500/40' },
  { kind: 'cisco', labelAr: 'Cisco IOS', labelEn: 'Cisco IOS', accent: 'text-emerald-300 border-emerald-500/40' },
  { kind: 'ubiquiti', labelAr: 'EdgeRouter', labelEn: 'EdgeRouter', accent: 'text-blue-300 border-blue-500/40' },
  { kind: 'dish_ap', labelAr: 'صحن مرسل AP', labelEn: 'Dish AP', accent: 'text-cyan-200 border-cyan-400/50' },
  { kind: 'dish_sta', labelAr: 'صحن مستقبل STA', labelEn: 'Dish Station', accent: 'text-sky-200 border-sky-400/50' },
  { kind: 'pfsense', labelAr: 'pfSense / OPN', labelEn: 'pfSense', accent: 'text-teal-300 border-teal-500/40' },
  { kind: 'huawei_olt', labelAr: 'OLT فايبر', labelEn: 'OLT', accent: 'text-amber-300 border-amber-500/40' },
  { kind: 'splitter', labelAr: 'سبليتر PLC', labelEn: 'Splitter', accent: 'text-amber-200 border-amber-500/35' },
  { kind: 'fat_box', labelAr: 'علبة FAT', labelEn: 'FAT Box', accent: 'text-amber-200 border-amber-400/40' },
  { kind: 'onu', labelAr: 'ONU مشترك', labelEn: 'FTTH ONU', accent: 'text-amber-300 border-amber-500/40' },
  { kind: 'switch', labelAr: 'سويتش Switch', labelEn: 'Switch', accent: 'text-slate-200 border-slate-600' },
  { kind: 'radius_server', labelAr: 'Cloud RADIUS', labelEn: 'RADIUS', accent: 'text-indigo-300 border-indigo-500/40' },
  { kind: 'cpe', labelAr: 'جهاز مشترك CPE', labelEn: 'Customer CPE', accent: 'text-rose-200 border-rose-500/40' },
];

const VENDOR_PRESET_LABELS: Record<VendorLabScope, { ar: string; en: string }> = {
  mikrotik: { ar: 'مختبر MikroTik', en: 'MikroTik Lab' },
  cisco: { ar: 'مختبر Cisco IOS', en: 'Cisco Lab' },
  ubiquiti: { ar: 'مختبر Ubiquiti والصحون', en: 'Ubiquiti & PtP Lab' },
  pfsense: { ar: 'مختبر pfSense / OPNsense', en: 'pfSense Lab' },
  huawei_zte: { ar: 'مختبر Huawei / ZTE FTTH', en: 'FTTH OLT Lab' },
};

const VENDOR_PALETTE_PRIORITY: Record<VendorLabScope, LabDeviceKind[]> = {
  mikrotik: ['isp_wan', 'mikrotik', 'switch', 'radius_server', 'dish_ap', 'dish_sta', 'cpe'],
  cisco: ['isp_wan', 'cisco', 'switch', 'radius_server', 'cpe'],
  ubiquiti: ['isp_wan', 'ubiquiti', 'dish_ap', 'dish_sta', 'switch', 'radius_server', 'cpe'],
  pfsense: ['isp_wan', 'pfsense', 'switch', 'radius_server', 'cpe'],
  huawei_zte: ['isp_wan', 'mikrotik', 'huawei_olt', 'splitter', 'fat_box', 'onu', 'radius_server', 'cpe'],
};

const FREQ_OPTIONS = [5180, 5220, 5260, 5320, 5500, 5540, 5580, 5660, 5745, 5785, 5825];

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
    case 'dish_ap':
      return <Wifi className="h-4 w-4 text-cyan-300" />;
    case 'dish_sta':
      return <Radio className="h-4 w-4 text-sky-300" />;
    case 'pfsense':
      return <Shield className="h-4 w-4 text-teal-400" />;
    case 'huawei_olt':
      return <HardDrive className="h-4 w-4 text-amber-400" />;
    case 'splitter':
    case 'fat_box':
      return <Network className="h-4 w-4 text-amber-300" />;
    case 'onu':
      return <Zap className="h-4 w-4 text-amber-300" />;
    case 'switch':
      return <Sliders className="h-4 w-4 text-slate-300" />;
    case 'cpe':
      return <Laptop className="h-4 w-4 text-rose-300" />;
  }
}

function getModalThemeBadge(kind: LabDeviceKind) {
  switch (kind) {
    case 'mikrotik':
      return { title: 'WinboxOS · MikroTik RouterOS', border: 'border-cyan-400/50', badge: 'bg-cyan-500/20 text-cyan-200' };
    case 'cisco':
      return { title: 'Cisco IOS-XE Studio', border: 'border-emerald-400/50', badge: 'bg-emerald-500/20 text-emerald-200' };
    case 'ubiquiti':
    case 'dish_ap':
    case 'dish_sta':
      return { title: 'Ubiquiti airOS 8 / EdgeOS', border: 'border-blue-400/50', badge: 'bg-blue-500/20 text-blue-200' };
    case 'pfsense':
      return { title: 'pfSense / OPNsense PF Console', border: 'border-teal-400/50', badge: 'bg-teal-500/20 text-teal-200' };
    case 'huawei_olt':
    case 'splitter':
    case 'fat_box':
    case 'onu':
      return { title: 'Huawei / ZTE GPON OLT Manager', border: 'border-amber-400/50', badge: 'bg-amber-500/20 text-amber-200' };
    default:
      return { title: 'Shaban MikroCore Device Config', border: 'border-sky-400/50', badge: 'bg-sky-500/20 text-sky-200' };
  }
}

function buildCurvedCableGeometry(x1: number, y1: number, x2: number, y2: number) {
  const dxAbs = Math.abs(x2 - x1);
  const dyAbs = Math.abs(y2 - y1);
  let cx1: number;
  let cy1: number;
  let cx2: number;
  let cy2: number;

  if (dxAbs >= dyAbs) {
    const offset = Math.max(40, dxAbs * 0.45);
    const dir = x2 >= x1 ? 1 : -1;
    cx1 = x1 + dir * offset;
    cy1 = y1;
    cx2 = x2 - dir * offset;
    cy2 = y2;
  } else {
    const offset = Math.max(40, dyAbs * 0.45);
    const dir = y2 >= y1 ? 1 : -1;
    cx1 = x1;
    cy1 = y1 + dir * offset;
    cx2 = x2;
    cy2 = y2 - dir * offset;
  }

  const d = `M ${x1} ${y1} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${x2} ${y2}`;
  const midX = (x1 + 3 * cx1 + 3 * cx2 + x2) / 8;
  const midY = (y1 + 3 * cy1 + 3 * cy2 + y2) / 8;
  return { d, seg: `C ${cx1} ${cy1}, ${cx2} ${cy2}, ${x2} ${y2}`, midX, midY };
}

function isCliErrorLine(line: string) {
  return (
    line.includes('bad command name') ||
    line.includes('% Invalid input') ||
    line.includes('% Unknown command') ||
    line.includes('Invalid command') ||
    line.includes('sh: command not found') ||
    line.includes('invalid value') ||
    line.includes('invalid VLAN') ||
    line.includes('no such interface')
  );
}

export const VisualNetworkLab: React.FC<VisualNetworkLabProps> = ({
  lang,
  vendor,
  titleAr,
  titleEn,
}) => {
  const isAr = lang === 'ar';
  const [activeScope, setActiveScope] = useState<VendorLabScope>(vendor);
  const scenarios = useMemo(() => getVendorLabScenarios(activeScope), [activeScope]);
  const [activeScenarioId, setActiveScenarioId] = useState<string>(() => getVendorLabScenarios(vendor)[0].id);
  const [topology, setTopology] = useState<LabTopologyState>(
    () => JSON.parse(JSON.stringify(getVendorLabScenarios(vendor)[0].state)) as LabTopologyState
  );

  useEffect(() => {
    setActiveScope(vendor);
    const list = getVendorLabScenarios(vendor);
    setActiveScenarioId(list[0].id);
    setTopology(JSON.parse(JSON.stringify(list[0].state)) as LabTopologyState);
    setSelectedMedia(
      vendor === 'huawei_zte' ? 'fiber' : vendor === 'ubiquiti' ? 'wireless' : 'copper'
    );
    setSelectedNodeId(null);
    setFullModalOpen(false);
    setSimResult(null);
    setAnimating(false);
  }, [vendor]);

  const [selectedMedia, setSelectedMedia] = useState<CableMediaType>(
    vendor === 'huawei_zte' ? 'fiber' : vendor === 'ubiquiti' ? 'wireless' : 'copper'
  );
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
  const [fullModalOpen, setFullModalOpen] = useState(false);
  const [modalTab, setModalTab] = useState<'ports' | 'routing' | 'services' | 'cli'>('ports');
  const [cliInput, setCliInput] = useState('');
  const [newOnuSerial, setNewOnuSerial] = useState('');
  const [simResult, setSimResult] = useState<PacketSimulationResult | null>(null);
  const [animating, setAnimating] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [selectedLinkId, setSelectedLinkId] = useState<string | null>(null);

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

  const orderedPalette = useMemo(() => {
    const prio = new Set(VENDOR_PALETTE_PRIORITY[activeScope]);
    const head = ALL_PALETTE_ITEMS.filter((item) => prio.has(item.kind));
    const tail = ALL_PALETTE_ITEMS.filter((item) => !prio.has(item.kind));
    return [...head, ...tail];
  }, [activeScope]);

  const loadPreset = (scope: VendorLabScope, scenarioId?: string) => {
    const list = getVendorLabScenarios(scope);
    const picked = (scenarioId && list.find((s) => s.id === scenarioId)) || list[0];
    setActiveScope(scope);
    setActiveScenarioId(picked.id);
    setTopology(JSON.parse(JSON.stringify(picked.state)) as LabTopologyState);
    setSelectedNodeId(null);
    setFullModalOpen(false);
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
    if (selectedNodeId === nodeId) {
      setSelectedNodeId(null);
      setFullModalOpen(false);
    }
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
      offsetX: (e.clientX - rect.left) / zoom - node.x,
      offsetY: (e.clientY - rect.top) / zoom - node.y,
      moved: false,
    };
  };

  const handlePointerMoveCanvas = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = draggingRef.current;
    if (!drag) return;
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const nextX = Math.max(85, Math.min(920 - 85, (e.clientX - rect.left) / zoom - drag.offsetX));
    const nextY = Math.max(52, Math.min(600 - 52, (e.clientY - rect.top) / zoom - drag.offsetY));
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

  const handlePortWireClick = (
    e: React.MouseEvent,
    node: LabNode,
    portId: string
  ) => {
    e.stopPropagation();
    const portMedia = node.config.ports[portId]?.media || selectedMedia;
    if (!wireMode) {
      setSelectedMedia(portMedia);
      setWireMode(true);
      setWireSource({ nodeId: node.id, portId });
      return;
    }
    if (!wireSource) {
      setSelectedMedia(portMedia);
      setWireSource({ nodeId: node.id, portId });
      return;
    }
    if (wireSource.nodeId === node.id) {
      setWireSource({ nodeId: node.id, portId });
      return;
    }
    const newLink: LabLink = {
      id: `l_${Date.now().toString(36).slice(-5)}`,
      fromNodeId: wireSource.nodeId,
      fromPortId: wireSource.portId,
      toNodeId: node.id,
      toPortId: portId,
      mediaType: selectedMedia,
    };
    setTopology((prev) => ({ ...prev, links: [...prev.links, newLink] }));
    setWireSource(null);
    setWireMode(false);
    setSimResult(null);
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
        'ont add 0 1 sn-auth HWTC-9999',
        'service-port vlan 110',
      ];
    }
    if (selectedNode.kind === 'dish_ap' || selectedNode.kind === 'dish_sta') {
      return [
        'show configuration',
        'interface wireless set ssid=Shaban-Link1 frequency=5500 channel-width=40',
        'ping 10.30.0.1',
      ];
    }
    if (selectedNode.kind === 'pfsense') {
      return ['pfctl -sr', 'enable nat', 'gateway-group wan1 wan2', 'ping 8.8.8.8'];
    }
    if (selectedNode.kind === 'cisco') {
      return ['show running-config', 'show ip route', 'enable nat', 'vlan 20', 'ping 8.8.8.8'];
    }
    if (selectedNode.kind === 'ubiquiti') {
      return [
        'show configuration',
        'set service load-balance group SHABAN_LB',
        'interface wireless set ssid=Shaban-PtP-Link1 frequency=5500',
        'enable nat',
      ];
    }
    return [
      '/export',
      'show ip route',
      '/ip firewall nat add chain=srcnat out-interface=wan1 action=masquerade',
      '/ip firewall mangle add per-connection-classifier=both-addresses:2/0',
      'ping 8.8.8.8',
    ];
  }, [selectedNode]);

  const linkHealthMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof evaluateLinkHealth>>();
    for (const link of topology.links) {
      map.set(link.id, evaluateLinkHealth(link, topology.nodes));
    }
    return map;
  }, [topology.links, topology.nodes]);

  const activeScenario = useMemo(
    () => scenarios.find((s) => s.id === activeScenarioId) || scenarios[0],
    [scenarios, activeScenarioId]
  );

  const isRadioKind = (k: LabDeviceKind) =>
    k === 'dish_ap' || k === 'dish_sta' || k === 'ubiquiti';
  const isRouterKind = (k: LabDeviceKind) =>
    k === 'mikrotik' || k === 'cisco' || k === 'ubiquiti' || k === 'pfsense';

  const openProgrammerModalFor = (nodeId: string) => {
    setSelectedNodeId(nodeId);
    const n = topology.nodes.find((item) => item.id === nodeId);
    if (n && isRadioKind(n.kind) && n.kind !== 'ubiquiti') {
      setModalTab('services');
    } else {
      setModalTab('ports');
    }
    setFullModalOpen(true);
  };

  return (
    <div className="space-y-4" data-testid="visual-network-lab">
      {/* Shaban MikroCore Lab Engine Header & 3-Scenario Picker */}
      <div className="noc-glass rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base sm:text-lg font-extrabold text-white flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-cyan-400 shrink-0" />
                <span>
                  {isAr
                    ? titleAr || 'محرك Shaban MikroCore Lab Engine'
                    : titleEn || 'Shaban MikroCore Lab Engine'}
                </span>
              </h3>
              <span
                dir="ltr"
                className="rounded-md border border-cyan-500/35 bg-cyan-500/10 px-2 py-0.5 font-mono text-[10px] font-bold text-cyan-300 whitespace-nowrap"
              >
                Shaban MikroCore Lab Engine
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              {isAr
                ? 'صمّم الشبكة، اربط الكابلات والصحون اللاسلكية (SSID & MHz)، افتح برمجة أي جهاز بضغطة واحدة، واختبر البينغ والدمج والسرعة الفورية.'
                : 'Design networks, align Wireless PtP dishes (SSID & MHz), program any device via GUI or Live CLI, and run live speed & fault traces.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={activeScope}
              onChange={(e) => loadPreset(e.target.value as VendorLabScope)}
              aria-label={isAr ? 'اختر منصة المختبر' : 'Select Lab Platform'}
              className="min-h-[40px] rounded-xl border border-slate-700 bg-[#050A18]/90 px-3 py-2 text-xs font-bold text-cyan-200 outline-none focus:border-cyan-400 cursor-pointer"
            >
              {(Object.keys(VENDOR_PRESET_LABELS) as VendorLabScope[]).map((sc) => (
                <option key={sc} value={sc}>
                  {isAr ? VENDOR_PRESET_LABELS[sc].ar : VENDOR_PRESET_LABELS[sc].en}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => loadPreset(activeScope, activeScenarioId)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-700 bg-[#0B142B] px-3 py-2 text-xs font-bold text-slate-200 hover:border-cyan-400/50 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{isAr ? 'إعادة ضبط' : 'Reset'}</span>
            </button>

            <button
              type="button"
              data-testid="lab-run-simulation-btn"
              onClick={handleRunSimulation}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-400 px-4 py-2 text-xs font-extrabold text-slate-950 shadow-[0_0_20px_rgba(0,229,255,0.28)] hover:brightness-110 cursor-pointer whitespace-nowrap"
            >
              <Play className="h-3.5 w-3.5" />
              <span>
                {isAr
                  ? 'تشغيل الاختبار وحركة الحزم ✉️'
                  : 'Run Packet Flow & Speed Test ✉️'}
              </span>
            </button>
          </div>
        </div>

        {/* 3 Ready-to-Load Realistic Vendor Scenarios */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 border-t border-slate-800/80 pt-3">
          {scenarios.map((sc) => {
            const isActiveSc = sc.id === activeScenario.id;
            return (
              <button
                key={sc.id}
                type="button"
                data-testid={`lab-scenario-${sc.id}`}
                onClick={() => loadPreset(activeScope, sc.id)}
                className={`text-start rounded-xl border p-3 transition cursor-pointer ${
                  isActiveSc
                    ? 'border-cyan-400/70 bg-cyan-500/12 text-white'
                    : 'border-slate-800 bg-[#050A18]/70 text-slate-300 hover:border-slate-700 hover:bg-[#0B142B]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold truncate">
                    {isAr ? sc.titleAr : sc.titleEn}
                  </span>
                  {isActiveSc && (
                    <span className="h-2 w-2 rounded-full bg-cyan-400 shrink-0" />
                  )}
                </div>
                <p className="mt-1 text-[11px] text-slate-400 line-clamp-2 leading-relaxed">
                  {isAr ? sc.descAr : sc.descEn}
                </p>
              </button>
            );
          })}
        </div>

        {/* Cable Media Selector + Wire Mode + Tailored Device Palette */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold text-slate-400">
              {isAr ? 'نوع الكابل:' : 'Media:'}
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
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition cursor-pointer whitespace-nowrap ${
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
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-extrabold transition cursor-pointer whitespace-nowrap ${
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
          {orderedPalette.map((d) => (
            <button
              key={d.kind}
              type="button"
              onClick={() => addDeviceNode(d.kind)}
              className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg border bg-[#050A18]/80 px-2.5 py-1 text-[11px] font-bold hover:brightness-125 cursor-pointer whitespace-nowrap ${d.accent}`}
            >
              <Plus className="h-3 w-3" />
              <span>{isAr ? d.labelAr : d.labelEn}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Live Diagnostic Result Banner + Speedometer Gauges */}
      {simResult && (
        <div
          data-testid="lab-simulation-result"
          role="status"
          className={`noc-glass rounded-2xl border p-4 space-y-3 ${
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

          {simResult.success && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="rounded-xl border border-emerald-500/30 bg-[#050A18]/80 px-3.5 py-2.5 flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-400 flex items-center gap-1.5">
                  <Gauge className="h-3.5 w-3.5 text-emerald-400" />
                  <span>{isAr ? 'السرعة الصافية' : 'Actual Throughput'}</span>
                </span>
                <span className="font-mono text-sm font-extrabold text-emerald-300 tabular-nums" dir="ltr">
                  {simResult.totalBondedMbps} Mbps
                </span>
              </div>

              <div className="rounded-xl border border-cyan-500/30 bg-[#050A18]/80 px-3.5 py-2.5 flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-400 flex items-center gap-1.5">
                  <Activity className="h-3.5 w-3.5 text-cyan-400" />
                  <span>{isAr ? 'زمن الاستجابة (Ping)' : 'Latency (Ping)'}</span>
                </span>
                <span className="font-mono text-sm font-extrabold text-cyan-300 tabular-nums" dir="ltr">
                  {simResult.pingMs ?? 6} ms
                </span>
              </div>

              <div className="rounded-xl border border-sky-500/30 bg-[#050A18]/80 px-3.5 py-2.5 flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-400 flex items-center gap-1.5">
                  <Wifi className="h-3.5 w-3.5 text-sky-400" />
                  <span>{isAr ? 'جودة الإشارة' : 'Link Signal'}</span>
                </span>
                <span className="font-mono text-xs font-extrabold text-sky-200 tabular-nums" dir="ltr">
                  {simResult.wirelessSignalDbm !== null && simResult.wirelessSignalDbm !== undefined
                    ? `${simResult.wirelessSignalDbm} dBm · ${simResult.wirelessCcq}% CCQ`
                    : simResult.opticalRxDbm !== null && simResult.opticalRxDbm !== undefined
                    ? `${simResult.opticalRxDbm} dBm GPON`
                    : '100% Stable'}
                </span>
              </div>
            </div>
          )}

          <p className="text-xs text-slate-200 leading-relaxed">
            {isAr ? simResult.reasonAr : simResult.reasonEn}
          </p>

          {!simResult.success && (simResult.fixGuideAr || simResult.fixGuideEn) && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-200 flex items-start gap-2">
              <Wrench className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
              <span>
                <strong>{isAr ? 'خطوة الإصلاح:' : 'Fix Hint:'}</strong>{' '}
                {isAr ? simResult.fixGuideAr : simResult.fixGuideEn}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Main Interactive Topology Canvas + Side Quick-Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5 items-start">
        <div className="xl:col-span-2 noc-glass rounded-2xl overflow-hidden border border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/90 bg-slate-950/60 px-4 py-2.5 text-[11px] text-slate-300">
            <span className="font-bold">
              {isAr
                ? 'لوحة التوصيل الحية (اسحب الأجهزة بحرية أو انقر على المنفذ للتوصيل المباشر)'
                : 'Interactive Canvas (Drag devices, tap any port LED to wire, double-click for Full Studio)'}
            </span>
            <div className="flex items-center gap-2">
              <div className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-[#050A18] px-1.5 py-0.5">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.15).toFixed(2))))}
                  aria-label={isAr ? 'تصغير' : 'Zoom Out'}
                  className="p-1 text-slate-300 hover:text-cyan-300 cursor-pointer"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoom(1)}
                  className="px-1.5 font-mono text-[10px] font-bold text-cyan-200 tabular-nums cursor-pointer"
                >
                  {Math.round(zoom * 100)}%
                </button>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(1.6, Number((z + 0.15).toFixed(2))))}
                  aria-label={isAr ? 'تكبير' : 'Zoom In'}
                  className="p-1 text-slate-300 hover:text-cyan-300 cursor-pointer"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>
              </div>
              <span className="font-mono text-slate-400 tabular-nums">
                {topology.nodes.length} {isAr ? 'أجهزة' : 'Nodes'} · {topology.links.length}{' '}
                {isAr ? 'كابلات' : 'Links'}
              </span>
            </div>
          </div>

          <div
            dir="ltr"
            data-visual-canvas="true"
            onClick={() => setSelectedLinkId(null)}
            className="relative h-[430px] sm:h-[580px] w-full overflow-auto bg-[#040814] select-none"
          >
            <div
              style={{ width: `${Math.round(920 * zoom)}px`, height: `${Math.round(600 * zoom)}px` }}
              className="relative"
            >
              <div
                ref={canvasRef}
                onPointerMove={handlePointerMoveCanvas}
                onPointerUp={handlePointerUpCanvas}
                onPointerCancel={handlePointerUpCanvas}
                className="relative h-[600px] w-[920px] origin-top-left"
                style={{
                  transform: `scale(${zoom})`,
                  backgroundImage:
                    'radial-gradient(rgba(56, 189, 248, 0.15) 1px, transparent 1px)',
                  backgroundSize: '24px 24px',
                }}
              >
                {/* SVG Curved Cables, Wireless RF Beams & Animated Packets Layer */}
                <svg
                  width={920}
                  height={600}
                  className="absolute inset-0 h-full w-full pointer-events-none"
                >
                  {topology.links.map((link) => {
                    const n1 = topology.nodes.find((n) => n.id === link.fromNodeId);
                    const n2 = topology.nodes.find((n) => n.id === link.toNodeId);
                    if (!n1 || !n2) return null;
                    const health = linkHealthMap.get(link.id);
                    const isFailed = !health?.ok || simResult?.failedLinkId === link.id;
                    const isLinkSelected = selectedLinkId === link.id;
                    const stroke = isFailed
                      ? '#F43F5E'
                      : link.mediaType === 'fiber'
                      ? '#F59E0B'
                      : link.mediaType === 'wireless'
                      ? '#22D3EE'
                      : '#38BDF8';
                    const dash = link.mediaType === 'wireless' ? '7 5' : undefined;
                    const geom = buildCurvedCableGeometry(n1.x, n1.y, n2.x, n2.y);

                    const isRfLink =
                      link.mediaType === 'wireless' && isRadioKind(n1.kind) && isRadioKind(n2.kind);
                    const rfEval = isRfLink ? evaluateWirelessBridge(n1, n2) : null;

                    return (
                      <g key={link.id}>
                        {link.mediaType === 'wireless' && (
                          <path
                            d={geom.d}
                            fill="none"
                            stroke={isFailed ? '#F43F5E' : '#22D3EE'}
                            strokeWidth={18}
                            strokeOpacity={0.1}
                            strokeLinecap="round"
                          />
                        )}
                        {isLinkSelected && (
                          <path
                            d={geom.d}
                            fill="none"
                            stroke="#FACC15"
                            strokeWidth={6}
                            strokeOpacity={0.45}
                          />
                        )}
                        <path
                          d={geom.d}
                          fill="none"
                          stroke={stroke}
                          strokeWidth={isFailed ? 3 : 2.6}
                          strokeDasharray={dash}
                          strokeOpacity={0.92}
                          strokeLinecap="round"
                        />
                        <path
                          d={geom.d}
                          fill="none"
                          stroke="transparent"
                          strokeWidth={16}
                          className="pointer-events-auto cursor-pointer"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedLinkId(link.id);
                          }}
                        />
                        <circle
                          cx={geom.midX}
                          cy={geom.midY}
                          r={5}
                          fill={isFailed ? '#F43F5E' : '#10B981'}
                          stroke="#040814"
                          strokeWidth={1.5}
                        />
                        {isRfLink && rfEval && (
                          <g transform={`translate(${geom.midX}, ${geom.midY - 15})`}>
                            <rect
                              x={-54}
                              y={-10}
                              width={108}
                              height={18}
                              rx={6}
                              fill="#050A18"
                              stroke={rfEval.ok ? '#22D3EE' : '#F43F5E'}
                              strokeWidth={1}
                            />
                            <text
                              textAnchor="middle"
                              y={2}
                              fill={rfEval.ok ? '#67E8F9' : '#FDA4AF'}
                              fontSize="9"
                              fontFamily="monospace"
                              fontWeight="bold"
                            >
                              {rfEval.ok
                                ? `${rfEval.signalDbm}dBm · ${rfEval.ccqPercent}%`
                                : 'RF MISMATCH'}
                            </text>
                          </g>
                        )}
                      </g>
                    );
                  })}

                  {/* Animated Live Packet Dots Following Curved Cables */}
                  {animating &&
                    simResult?.animatedFlows.map((flow, flowIdx) => {
                      const pts = flow.nodeIds
                        .map((nid) => topology.nodes.find((n) => n.id === nid))
                        .filter(Boolean) as LabNode[];
                      if (pts.length < 2) return null;
                      const pathD = pts
                        .map((p, idx) => {
                          if (idx === 0) return `M ${p.x} ${p.y}`;
                          const prevPt = pts[idx - 1];
                          return buildCurvedCableGeometry(prevPt.x, prevPt.y, p.x, p.y).seg;
                        })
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

                {/* Draggable Device Nodes with Live Per-Port LEDs */}
                {topology.nodes.map((node) => {
                  const isSelected = selectedNodeId === node.id;
                  const isWireStart = wireSource?.nodeId === node.id;
                  const isFaultNode = simResult?.failedNodeId === node.id;
                  const attachedLinks = topology.links.filter(
                    (l) => l.fromNodeId === node.id || l.toNodeId === node.id
                  );
                  const hasBrokenLink = attachedLinks.some((l) => !linkHealthMap.get(l.id)?.ok);
                  const portList = Object.values(node.config.ports);

                  return (
                    <div
                      key={node.id}
                      data-testid={`lab-node-${node.id}`}
                      onPointerDown={(e) => handlePointerDownNode(e, node)}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleNodeWireClick(node);
                      }}
                      onDoubleClick={() => openProgrammerModalFor(node.id)}
                      style={{
                        left: `${node.x}px`,
                        top: `${node.y}px`,
                        transform: 'translate(-50%, -50%)',
                      }}
                      className={`absolute w-44 rounded-xl border p-2.5 shadow-lg transition touch-none cursor-grab active:cursor-grabbing ${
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
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openProgrammerModalFor(node.id);
                            }}
                            title={isAr ? 'برمجة الجهاز كاملة' : 'Open Full Programmer'}
                            className="rounded p-0.5 text-slate-400 hover:text-cyan-300 cursor-pointer"
                          >
                            <Maximize2 className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              removeNode(node.id);
                            }}
                            title={isAr ? 'حذف الجهاز' : 'Delete Device'}
                            className="rounded p-0.5 text-slate-400 hover:text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>

                      <div className="mt-1 flex items-center justify-between text-[10px] font-mono text-slate-300 tabular-nums">
                        <span className="truncate">
                          {node.kind === 'isp_wan'
                            ? `${node.config.wanConfig.speedMbps} Mbps`
                            : node.kind === 'dish_ap' || node.kind === 'dish_sta'
                            ? `${node.config.wirelessConfig.mode === 'ap_ptp' ? 'AP' : 'STA'} · ${node.config.wirelessConfig.frequencyMhz}MHz`
                            : node.kind === 'huawei_olt'
                            ? `+${node.config.oltConfig.txDbm}dBm V${node.config.oltConfig.serviceVlan}`
                            : node.kind === 'fat_box'
                            ? `${node.config.fatConfig.splitRatio} (-${node.config.fatConfig.insertionLossDb}dB)`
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

                      {/* Interactive Per-Port LED Badges for 1-Tap Port-to-Port Cabling */}
                      {portList.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1 border-t border-slate-800/80 pt-1.5">
                          {portList.slice(0, 4).map((p) => {
                            const portLink = attachedLinks.find(
                              (l) =>
                                (l.fromNodeId === node.id && l.fromPortId === p.id) ||
                                (l.toNodeId === node.id && l.toPortId === p.id)
                            );
                            const portUp =
                              p.enabled && (!portLink || Boolean(linkHealthMap.get(portLink.id)?.ok));
                            const isWireSourcePort =
                              wireSource?.nodeId === node.id && wireSource?.portId === p.id;
                            return (
                              <button
                                key={p.id}
                                type="button"
                                onClick={(e) => handlePortWireClick(e, node, p.id)}
                                title={`${p.label} (${p.ip || p.media})`}
                                className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[9px] font-bold transition cursor-pointer ${
                                  isWireSourcePort
                                    ? 'bg-emerald-400 text-slate-950 ring-1 ring-white'
                                    : portUp
                                    ? 'bg-slate-900/90 text-slate-200 border border-slate-700 hover:border-cyan-400'
                                    : 'bg-rose-950/80 text-rose-200 border border-rose-500/50'
                                }`}
                              >
                                <span>{portUp ? '🟢' : '🔴'}</span>
                                <span>{p.id}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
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

        {/* Dual-Mode Device Quick Inspector Drawer (GUI + Live CLI + Full Modal Trigger) */}
        <div className="noc-glass rounded-2xl border border-slate-800 overflow-hidden">
          {!selectedNode ? (
            <div className="p-8 text-center space-y-2">
              <Settings2 className="h-8 w-8 text-cyan-400 mx-auto opacity-80" />
              <p className="text-sm font-bold text-white">
                {isAr ? 'اضغط أي جهاز على الخريطة' : 'Select a Device on Canvas'}
              </p>
              <p className="text-xs text-slate-400 leading-relaxed">
                {isAr
                  ? 'انقر على الراوتر، الصحن المرسل/المستقبل، OLT، FAT أو جهاز المشترك لبرمجته عبر الواجهة الرسومية أو تيرمينال CLI.'
                  : 'Click any Router, Dish AP/Station, OLT, FAT Box, or Customer CPE to program it via GUI or Live CLI.'}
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
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="lab-open-full-modal-btn"
                    onClick={() => openProgrammerModalFor(selectedNode.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/50 bg-cyan-500/15 px-2.5 py-1 text-[11px] font-bold text-cyan-200 hover:bg-cyan-500/25 cursor-pointer whitespace-nowrap"
                  >
                    <Maximize2 className="h-3 w-3" />
                    <span>{isAr ? 'برمجة كاملة' : 'Full Studio'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedNodeId(null)}
                    className="rounded-lg border border-slate-700 p-1 text-slate-400 hover:text-white cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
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

                  {/* Wireless RF Quick Config for Dish AP / Dish Station / Ubiquiti */}
                  {isRadioKind(selectedNode.kind) && (
                    <div className="rounded-xl border border-cyan-500/35 bg-slate-950/60 p-3 space-y-2.5">
                      <p className="text-[11px] font-extrabold text-cyan-300 flex items-center gap-1.5">
                        <Wifi className="h-3.5 w-3.5" />
                        <span>{isAr ? 'إعدادات البث اللاسلكي RF' : 'Wireless RF Settings'}</span>
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="col-span-2">
                          <label className="mb-1 block text-[10px] text-slate-400">
                            {isAr ? 'وضع التشغيل (Mode)' : 'Radio Mode'}
                          </label>
                          <select
                            value={selectedNode.config.wirelessConfig.mode}
                            onChange={(e) =>
                              updateNodeConfig(selectedNode.id, (c) => ({
                                ...c,
                                wirelessConfig: {
                                  ...c.wirelessConfig,
                                  mode: e.target.value as 'ap_ptp' | 'station_ptp',
                                },
                              }))
                            }
                            className="w-full rounded-lg border border-slate-700 bg-[#050A18] px-2.5 py-1 font-mono text-xs text-cyan-200"
                          >
                            <option value="ap_ptp">AP Bridge PtP (Sender)</option>
                            <option value="station_ptp">Station PtP (Receiver)</option>
                          </select>
                        </div>
                        <div>
                          <label className="mb-1 block text-[10px] text-slate-400">SSID</label>
                          <input
                            type="text"
                            dir="ltr"
                            value={selectedNode.config.wirelessConfig.ssid}
                            onChange={(e) =>
                              updateNodeConfig(selectedNode.id, (c) => ({
                                ...c,
                                wirelessConfig: { ...c.wirelessConfig, ssid: e.target.value },
                              }))
                            }
                            className="w-full rounded-lg border border-slate-700 bg-[#050A18] px-2.5 py-1 font-mono text-xs text-cyan-200"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[10px] text-slate-400">Frequency (MHz)</label>
                          <select
                            value={selectedNode.config.wirelessConfig.frequencyMhz}
                            onChange={(e) =>
                              updateNodeConfig(selectedNode.id, (c) => ({
                                ...c,
                                wirelessConfig: {
                                  ...c.wirelessConfig,
                                  frequencyMhz: Number(e.target.value),
                                },
                              }))
                            }
                            className="w-full rounded-lg border border-slate-700 bg-[#050A18] px-2 py-1 font-mono text-xs text-white"
                          >
                            {FREQ_OPTIONS.map((f) => (
                              <option key={f} value={f}>
                                {f} MHz
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="mb-1 block text-[10px] text-slate-400">Width</label>
                          <select
                            value={selectedNode.config.wirelessConfig.channelWidthMhz}
                            onChange={(e) =>
                              updateNodeConfig(selectedNode.id, (c) => ({
                                ...c,
                                wirelessConfig: {
                                  ...c.wirelessConfig,
                                  channelWidthMhz: Number(e.target.value) as 20 | 40 | 80,
                                },
                              }))
                            }
                            className="w-full rounded-lg border border-slate-700 bg-[#050A18] px-2 py-1 font-mono text-xs text-white"
                          >
                            <option value={20}>20 MHz</option>
                            <option value={40}>40 MHz</option>
                            <option value={80}>80 MHz</option>
                          </select>
                        </div>
                        <div>
                          <label className="mb-1 block text-[10px] text-slate-400">Distance (km)</label>
                          <input
                            type="number"
                            step="0.2"
                            min="0.1"
                            max="40"
                            value={selectedNode.config.wirelessConfig.distanceKm}
                            onChange={(e) =>
                              updateNodeConfig(selectedNode.id, (c) => ({
                                ...c,
                                wirelessConfig: {
                                  ...c.wirelessConfig,
                                  distanceKm: Math.max(0.1, Number(e.target.value) || 1),
                                },
                              }))
                            }
                            className="w-full rounded-lg border border-slate-700 bg-[#050A18] px-2.5 py-1 font-mono text-xs text-white"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* ISP WAN Specific */}
                  {selectedNode.kind === 'isp_wan' && (
                    <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-3 space-y-2.5">
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="mb-1 block text-[11px] text-slate-400">
                            {isAr ? 'سرعة الخط (Mbps)' : 'Bandwidth (Mbps)'}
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
                        <div>
                          <label className="mb-1 block text-[11px] text-slate-400">
                            {isAr ? 'بوابة ISP' : 'WAN Gateway'}
                          </label>
                          <input
                            type="text"
                            dir="ltr"
                            value={selectedNode.config.wanConfig.gatewayIp}
                            onChange={(e) =>
                              updateNodeConfig(selectedNode.id, (c) => ({
                                ...c,
                                wanConfig: {
                                  ...c.wanConfig,
                                  gatewayIp: e.target.value,
                                },
                              }))
                            }
                            className="w-full rounded-lg border border-slate-700 bg-[#050A18] px-2.5 py-1.5 font-mono text-xs text-white"
                          />
                        </div>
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
                  {isRouterKind(selectedNode.kind) && (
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

                      <div className="grid grid-cols-2 gap-2 border-t border-slate-800/80 pt-2">
                        <div>
                          <label className="mb-1 block text-[10px] text-slate-400">DNS Servers</label>
                          <input
                            type="text"
                            dir="ltr"
                            value={(selectedNode.config.dnsServers || []).join(', ')}
                            onChange={(e) =>
                              updateNodeConfig(selectedNode.id, (c) => ({
                                ...c,
                                dnsServers: e.target.value
                                  .split(',')
                                  .map((s) => s.trim())
                                  .filter(Boolean),
                              }))
                            }
                            placeholder="8.8.8.8, 1.1.1.1"
                            className="w-full rounded-lg border border-slate-700 bg-[#050A18] px-2 py-1 font-mono text-[11px] text-cyan-200"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[10px] text-slate-400">DHCP Pool</label>
                          <input
                            type="text"
                            dir="ltr"
                            value={selectedNode.config.dhcpPool}
                            onChange={(e) =>
                              updateNodeConfig(selectedNode.id, (c) => ({
                                ...c,
                                dhcpPool: e.target.value,
                              }))
                            }
                            placeholder="192.168.88.10-254"
                            className="w-full rounded-lg border border-slate-700 bg-[#050A18] px-2 py-1 font-mono text-[11px] text-white"
                          />
                        </div>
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
                            placeholder="HWTC-9999"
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

                  {/* FAT Box */}
                  {selectedNode.kind === 'fat_box' && (
                    <div className="rounded-xl border border-amber-500/30 bg-slate-950/50 p-3 grid grid-cols-2 gap-2">
                      <div>
                        <label className="mb-1 block text-[10px] text-slate-400">Split Ratio</label>
                        <select
                          value={selectedNode.config.fatConfig.splitRatio}
                          onChange={(e) => {
                            const r = e.target.value as '1:8' | '1:16';
                            updateNodeConfig(selectedNode.id, (c) => ({
                              ...c,
                              fatConfig: {
                                ...c.fatConfig,
                                splitRatio: r,
                                insertionLossDb: r === '1:16' ? 13.8 : 3.4,
                              },
                            }));
                          }}
                          className="w-full rounded-lg border border-slate-700 bg-[#050A18] px-2 py-1 font-mono text-xs text-amber-200"
                        >
                          <option value="1:8">1:8 (-3.4 dB)</option>
                          <option value="1:16">1:16 (-13.8 dB)</option>
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-[10px] text-slate-400">Box Code</label>
                        <input
                          type="text"
                          dir="ltr"
                          value={selectedNode.config.fatConfig.boxCode}
                          onChange={(e) =>
                            updateNodeConfig(selectedNode.id, (c) => ({
                              ...c,
                              fatConfig: { ...c.fatConfig, boxCode: e.target.value },
                            }))
                          }
                          className="w-full rounded-lg border border-slate-700 bg-[#050A18] px-2 py-1 font-mono text-xs text-white"
                        />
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
                      selectedNode.config.cliHistory.map((line, i) => (
                        <div
                          key={i}
                          className={isCliErrorLine(line) ? 'text-rose-400 font-bold' : ''}
                        >
                          {line}
                        </div>
                      ))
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

      {/* Full-Screen / Wide Realistic Device Programming Modal (Shaban MikroCore Lab Engine) */}
      {fullModalOpen && selectedNode && (
        <div
          data-testid="lab-full-programmer-modal"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-6 backdrop-blur-md"
        >
          {(() => {
            const themeInfo = getModalThemeBadge(selectedNode.kind);
            return (
              <div
                className={`noc-glass flex h-[90vh] max-h-[780px] w-full max-w-4xl flex-col rounded-2xl border ${themeInfo.border} bg-[#060C1D] shadow-2xl overflow-hidden`}
              >
                {/* Modal Header */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-[#0A1228] px-5 py-3.5">
                  <div className="flex items-center gap-3 min-w-0">
                    {getDeviceIcon(selectedNode.kind)}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="truncate text-base font-extrabold text-white">
                          {selectedNode.config.hostname}
                        </h4>
                        <span className={`rounded-md px-2 py-0.5 font-mono text-[10px] font-bold ${themeInfo.badge}`}>
                          {themeInfo.title}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400">
                        Shaban MikroCore Lab Engine · {selectedNode.kind.toUpperCase()}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setFullModalOpen(false)}
                    className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-bold text-slate-200 hover:text-white cursor-pointer flex items-center gap-1.5"
                  >
                    <X className="h-4 w-4" />
                    <span>{isAr ? 'إغلاق وحفظ' : 'Done'}</span>
                  </button>
                </div>

                {/* 4 Studio Tabs */}
                <div className="flex flex-wrap gap-1.5 border-b border-slate-800 bg-slate-950/60 px-5 py-2.5">
                  {(
                    [
                      { id: 'ports', labelAr: '1. المنافذ والآيبي (IP / VLAN)', labelEn: '1. Interfaces & IP', icon: <Network className="h-3.5 w-3.5" /> },
                      { id: 'routing', labelAr: '2. التوجيه ودمج الخطوط والـ NAT', labelEn: '2. Routing, NAT & LB', icon: <Sliders className="h-3.5 w-3.5" /> },
                      { id: 'services', labelAr: '3. الراديوس / RF اللاسلكي / OLT', labelEn: '3. RADIUS / RF / OLT', icon: <Wifi className="h-3.5 w-3.5" /> },
                      { id: 'cli', labelAr: '4. تيرمينال CLI المتزامن', labelEn: '4. Live CLI Terminal', icon: <Terminal className="h-3.5 w-3.5" /> },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setModalTab(t.id)}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold cursor-pointer ${
                        modalTab === t.id
                          ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                          : 'border-slate-800 bg-[#0B142B] text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      {t.icon}
                      <span>{isAr ? t.labelAr : t.labelEn}</span>
                    </button>
                  ))}
                </div>

                {/* Modal Body */}
                <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
                  {modalTab === 'ports' && (
                    <div className="space-y-4">
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        <div>
                          <label className="mb-1 block text-xs font-bold text-slate-300">
                            {isAr ? 'اسم الجهاز (Hostname)' : 'System Hostname'}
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
                            className="w-full rounded-xl border border-slate-700 bg-[#050A18] px-3.5 py-2 text-xs text-white"
                          />
                        </div>
                        {isRouterKind(selectedNode.kind) && (
                          <>
                            <div>
                              <label className="mb-1 block text-xs font-bold text-slate-300">
                                DNS Servers
                              </label>
                              <input
                                type="text"
                                dir="ltr"
                                value={(selectedNode.config.dnsServers || []).join(', ')}
                                onChange={(e) =>
                                  updateNodeConfig(selectedNode.id, (c) => ({
                                    ...c,
                                    dnsServers: e.target.value
                                      .split(',')
                                      .map((s) => s.trim())
                                      .filter(Boolean),
                                  }))
                                }
                                placeholder="8.8.8.8, 1.1.1.1"
                                className="w-full rounded-xl border border-slate-700 bg-[#050A18] px-3.5 py-2 font-mono text-xs text-cyan-200"
                              />
                            </div>
                            <div>
                              <label className="mb-1 block text-xs font-bold text-slate-300">
                                DHCP Pool Range
                              </label>
                              <input
                                type="text"
                                dir="ltr"
                                value={selectedNode.config.dhcpPool}
                                onChange={(e) =>
                                  updateNodeConfig(selectedNode.id, (c) => ({
                                    ...c,
                                    dhcpPool: e.target.value,
                                  }))
                                }
                                placeholder="192.168.88.10-192.168.88.254"
                                className="w-full rounded-xl border border-slate-700 bg-[#050A18] px-3.5 py-2 font-mono text-xs text-white"
                              />
                            </div>
                          </>
                        )}
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {Object.values(selectedNode.config.ports).map((p) => (
                          <div
                            key={p.id}
                            className="rounded-xl border border-slate-800 bg-[#0A1228]/80 p-3.5 space-y-2.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-xs font-extrabold text-white">
                                {p.label} <span className="text-slate-400">[{p.media}]</span>
                              </span>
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
                                className={`rounded-lg px-2.5 py-1 font-mono text-[11px] font-bold cursor-pointer ${
                                  p.enabled
                                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                                    : 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                                }`}
                              >
                                {p.enabled ? 'UP (Enabled)' : 'DOWN (Shutdown)'}
                              </button>
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                              <div>
                                <label className="mb-1 block text-[10px] text-slate-400">IP / CIDR</label>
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
                                  placeholder="192.168.88.1/24"
                                  className="w-full rounded-lg border border-slate-700 bg-[#050A18] px-2.5 py-1.5 font-mono text-xs text-cyan-200"
                                />
                              </div>
                              <div>
                                <label className="mb-1 block text-[10px] text-slate-400">VLAN ID</label>
                                <input
                                  type="number"
                                  value={p.vlanId || ''}
                                  onChange={(e) =>
                                    updateNodeConfig(selectedNode.id, (c) => ({
                                      ...c,
                                      ports: {
                                        ...c.ports,
                                        [p.id]: {
                                          ...p,
                                          vlanId: e.target.value ? Number(e.target.value) : undefined,
                                        },
                                      },
                                    }))
                                  }
                                  placeholder="110"
                                  className="w-full rounded-lg border border-slate-700 bg-[#050A18] px-2.5 py-1.5 font-mono text-xs text-white"
                                />
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {modalTab === 'routing' && (
                    <div className="space-y-4">
                      {isRouterKind(selectedNode.kind) ? (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div className="rounded-xl border border-slate-800 bg-[#0A1228]/80 p-4 space-y-3">
                            <h5 className="font-extrabold text-emerald-300">
                              {isAr ? 'قواعد NAT والتوجيه الافتراضي' : 'NAT & Default Route (0.0.0.0/0)'}
                            </h5>
                            <label className="flex items-center gap-2 font-bold text-slate-200 cursor-pointer">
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
                              <span>{isAr ? 'تفعيل NAT Masquerade / Overload' : 'Enable NAT Masquerade'}</span>
                            </label>
                            <div>
                              <p className="mb-1.5 text-[11px] font-bold text-slate-400">
                                {isAr ? 'منافذ الخروج (Default Gateways):' : 'Default Route Outbound Ports:'}
                              </p>
                              <div className="flex flex-wrap gap-2">
                                {Object.values(selectedNode.config.ports).map((p) => {
                                  const active = selectedNode.config.defaultRouteWanPorts.includes(p.id);
                                  return (
                                    <button
                                      key={p.id}
                                      type="button"
                                      onClick={() =>
                                        updateNodeConfig(selectedNode.id, (c) => ({
                                          ...c,
                                          defaultRouteWanPorts: active
                                            ? c.defaultRouteWanPorts.filter((x) => x !== p.id)
                                            : [...c.defaultRouteWanPorts, p.id],
                                        }))
                                      }
                                      className={`rounded-lg border px-2.5 py-1 font-mono text-[11px] font-bold cursor-pointer ${
                                        active
                                          ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                                          : 'border-slate-700 bg-[#050A18] text-slate-400'
                                      }`}
                                    >
                                      {p.id} {active ? '✓' : ''}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          </div>

                          <div className="rounded-xl border border-slate-800 bg-[#0A1228]/80 p-4 space-y-3">
                            <h5 className="font-extrabold text-cyan-300">
                              {isAr ? 'دمج الخطوط Multi-WAN Bonding' : 'Multi-WAN Load Balancing'}
                            </h5>
                            <label className="flex items-center gap-2 font-bold text-slate-200 cursor-pointer">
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
                              <span>{isAr ? 'تفعيل الدمج وجمع السرعات' : 'Enable Multi-WAN Bonding'}</span>
                            </label>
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
                              className="w-full rounded-xl border border-slate-700 bg-[#050A18] px-3 py-2 text-xs text-white"
                            >
                              <option value="pcc">PCC (MikroTik / EdgeOS)</option>
                              <option value="nth">NTH Round-Robin</option>
                              <option value="gateway_group">Gateway Group (pfSense / OPNsense)</option>
                              <option value="failover">Failover Backup</option>
                            </select>
                          </div>
                        </div>
                      ) : (
                        <div className="rounded-xl border border-slate-800 bg-[#0A1228]/80 p-4 text-slate-300">
                          {isAr
                            ? 'هذا الجهاز يعمل في الطبقة الثانية/الضوئية أو كعميل؛ انتقل إلى تبويب الخدمات (Tab 3) لضبط إعداده.'
                            : 'This device operates at L2/RF/Optical/Client layer; switch to Tab 3 for service settings.'}
                        </div>
                      )}
                    </div>
                  )}

                  {modalTab === 'services' && (
                    <div className="space-y-4">
                      {isRadioKind(selectedNode.kind) && (
                        <div className="rounded-xl border border-cyan-500/40 bg-[#0A1228]/85 p-4 space-y-3">
                          <h5 className="font-extrabold text-cyan-300 flex items-center gap-2">
                            <Wifi className="h-4 w-4" />
                            <span>{isAr ? 'برمجة البث اللاسلكي (Ubiquiti airOS / PtP RF)' : 'Wireless RF Radio Studio'}</span>
                          </h5>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                              <label className="mb-1 block text-[11px] text-slate-400">
                                {isAr ? 'وضع البث (Radio Mode)' : 'Radio Mode'}
                              </label>
                              <select
                                value={selectedNode.config.wirelessConfig.mode}
                                onChange={(e) =>
                                  updateNodeConfig(selectedNode.id, (c) => ({
                                    ...c,
                                    wirelessConfig: {
                                      ...c.wirelessConfig,
                                      mode: e.target.value as 'ap_ptp' | 'station_ptp',
                                    },
                                  }))
                                }
                                className="w-full rounded-xl border border-slate-700 bg-[#050A18] px-3 py-2 font-mono text-cyan-200"
                              >
                                <option value="ap_ptp">AP Bridge PtP (Sender)</option>
                                <option value="station_ptp">Station PtP (Receiver)</option>
                              </select>
                            </div>
                            <div>
                              <label className="mb-1 block text-[11px] text-slate-400">SSID</label>
                              <input
                                type="text"
                                dir="ltr"
                                value={selectedNode.config.wirelessConfig.ssid}
                                onChange={(e) =>
                                  updateNodeConfig(selectedNode.id, (c) => ({
                                    ...c,
                                    wirelessConfig: { ...c.wirelessConfig, ssid: e.target.value },
                                  }))
                                }
                                className="w-full rounded-xl border border-slate-700 bg-[#050A18] px-3 py-2 font-mono text-cyan-200"
                              />
                            </div>
                            <div>
                              <label className="mb-1 block text-[11px] text-slate-400">Frequency (MHz)</label>
                              <select
                                value={selectedNode.config.wirelessConfig.frequencyMhz}
                                onChange={(e) =>
                                  updateNodeConfig(selectedNode.id, (c) => ({
                                    ...c,
                                    wirelessConfig: {
                                      ...c.wirelessConfig,
                                      frequencyMhz: Number(e.target.value),
                                    },
                                  }))
                                }
                                className="w-full rounded-xl border border-slate-700 bg-[#050A18] px-3 py-2 font-mono text-white"
                              >
                                {FREQ_OPTIONS.map((f) => (
                                  <option key={f} value={f}>
                                    {f} MHz
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="mb-1 block text-[11px] text-slate-400">Channel Width</label>
                              <select
                                value={selectedNode.config.wirelessConfig.channelWidthMhz}
                                onChange={(e) =>
                                  updateNodeConfig(selectedNode.id, (c) => ({
                                    ...c,
                                    wirelessConfig: {
                                      ...c.wirelessConfig,
                                      channelWidthMhz: Number(e.target.value) as 20 | 40 | 80,
                                    },
                                  }))
                                }
                                className="w-full rounded-xl border border-slate-700 bg-[#050A18] px-3 py-2 font-mono text-white"
                              >
                                <option value={20}>20 MHz</option>
                                <option value={40}>40 MHz</option>
                                <option value={80}>80 MHz</option>
                              </select>
                            </div>
                            <div>
                              <label className="mb-1 block text-[11px] text-slate-400">WPA2 Key</label>
                              <input
                                type="text"
                                dir="ltr"
                                value={selectedNode.config.wirelessConfig.wpaKey}
                                onChange={(e) =>
                                  updateNodeConfig(selectedNode.id, (c) => ({
                                    ...c,
                                    wirelessConfig: { ...c.wirelessConfig, wpaKey: e.target.value },
                                  }))
                                }
                                className="w-full rounded-xl border border-slate-700 bg-[#050A18] px-3 py-2 font-mono text-emerald-200"
                              />
                            </div>
                            <div>
                              <label className="mb-1 block text-[11px] text-slate-400">Distance (km)</label>
                              <input
                                type="number"
                                step="0.2"
                                min="0.1"
                                max="40"
                                value={selectedNode.config.wirelessConfig.distanceKm}
                                onChange={(e) =>
                                  updateNodeConfig(selectedNode.id, (c) => ({
                                    ...c,
                                    wirelessConfig: {
                                      ...c.wirelessConfig,
                                      distanceKm: Math.max(0.1, Number(e.target.value) || 1),
                                    },
                                  }))
                                }
                                className="w-full rounded-xl border border-slate-700 bg-[#050A18] px-3 py-2 font-mono text-white"
                              />
                            </div>
                            <div>
                              <label className="mb-1 block text-[11px] text-slate-400">TX Power (dBm)</label>
                              <input
                                type="number"
                                min="5"
                                max="30"
                                value={selectedNode.config.wirelessConfig.txPowerDbm}
                                onChange={(e) =>
                                  updateNodeConfig(selectedNode.id, (c) => ({
                                    ...c,
                                    wirelessConfig: {
                                      ...c.wirelessConfig,
                                      txPowerDbm: Number(e.target.value) || 24,
                                    },
                                  }))
                                }
                                className="w-full rounded-xl border border-slate-700 bg-[#050A18] px-3 py-2 font-mono text-amber-200"
                              />
                            </div>
                          </div>
                        </div>
                      )}

                      {isRouterKind(selectedNode.kind) && (
                        <div className="rounded-xl border border-indigo-500/40 bg-[#0A1228]/85 p-4 space-y-3">
                          <h5 className="font-extrabold text-indigo-300">
                            {isAr ? 'خادم PPPoE وربط Cloud RADIUS' : 'PPPoE Server & Cloud RADIUS'}
                          </h5>
                          <label className="flex items-center gap-2 font-bold text-slate-200 cursor-pointer">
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
                            <span>{isAr ? 'تفعيل خادم PPPoE + مصادقة RADIUS' : 'Enable PPPoE Server + RADIUS'}</span>
                          </label>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="mb-1 block text-[11px] text-slate-400">RADIUS Server IP</label>
                              <input
                                type="text"
                                dir="ltr"
                                value={selectedNode.config.pppoeServer.radiusServerIp}
                                onChange={(e) =>
                                  updateNodeConfig(selectedNode.id, (c) => ({
                                    ...c,
                                    pppoeServer: { ...c.pppoeServer, radiusServerIp: e.target.value },
                                  }))
                                }
                                className="w-full rounded-xl border border-slate-700 bg-[#050A18] px-3 py-2 font-mono text-white"
                              />
                            </div>
                            <div>
                              <label className="mb-1 block text-[11px] text-slate-400">RADIUS Shared Secret</label>
                              <input
                                type="text"
                                dir="ltr"
                                value={selectedNode.config.pppoeServer.radiusSecret}
                                onChange={(e) =>
                                  updateNodeConfig(selectedNode.id, (c) => ({
                                    ...c,
                                    pppoeServer: { ...c.pppoeServer, radiusSecret: e.target.value },
                                  }))
                                }
                                className="w-full rounded-xl border border-slate-700 bg-[#050A18] px-3 py-2 font-mono text-indigo-200"
                              />
                            </div>
                          </div>
                        </div>
                      )}

                      {selectedNode.kind === 'huawei_olt' && (
                        <div className="rounded-xl border border-amber-500/40 bg-[#0A1228]/85 p-4 space-y-3">
                          <h5 className="font-extrabold text-amber-300">
                            {isAr ? 'إعدادات OLT الضوئية وتسجيل ONUs' : 'GPON OLT Optical & ONT Provisioning'}
                          </h5>
                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <label className="mb-1 block text-[11px] text-slate-400">SFP TX Power (dBm)</label>
                              <input
                                type="number"
                                value={selectedNode.config.oltConfig.txDbm}
                                onChange={(e) =>
                                  updateNodeConfig(selectedNode.id, (c) => ({
                                    ...c,
                                    oltConfig: { ...c.oltConfig, txDbm: Number(e.target.value) || 0 },
                                  }))
                                }
                                className="w-full rounded-xl border border-slate-700 bg-[#050A18] px-3 py-2 font-mono text-amber-300"
                              />
                            </div>
                            <div>
                              <label className="mb-1 block text-[11px] text-slate-400">Service VLAN</label>
                              <input
                                type="number"
                                value={selectedNode.config.oltConfig.serviceVlan}
                                onChange={(e) =>
                                  updateNodeConfig(selectedNode.id, (c) => ({
                                    ...c,
                                    oltConfig: { ...c.oltConfig, serviceVlan: Number(e.target.value) || 110 },
                                  }))
                                }
                                className="w-full rounded-xl border border-slate-700 bg-[#050A18] px-3 py-2 font-mono text-white"
                              />
                            </div>
                          </div>
                        </div>
                      )}

                      {selectedNode.kind === 'isp_wan' && (
                        <div className="rounded-xl border border-sky-500/40 bg-[#0A1228]/85 p-4 space-y-3">
                          <label className="block text-xs font-bold text-sky-300">
                            {isAr ? 'سعة خط الإنترنت (Mbps)' : 'ISP Bandwidth (Mbps)'}
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={10000}
                            value={selectedNode.config.wanConfig.speedMbps}
                            onChange={(e) =>
                              updateNodeConfig(selectedNode.id, (c) => ({
                                ...c,
                                wanConfig: { ...c.wanConfig, speedMbps: Math.max(1, Number(e.target.value) || 20) },
                              }))
                            }
                            className="w-full max-w-xs rounded-xl border border-slate-700 bg-[#050A18] px-3 py-2 font-mono text-cyan-300"
                          />
                        </div>
                      )}
                    </div>
                  )}

                  {modalTab === 'cli' && (
                    <div className="space-y-3">
                      <div className="flex flex-wrap gap-1.5">
                        {quickCliSuggestions.map((cmdStr) => (
                          <button
                            key={cmdStr}
                            type="button"
                            onClick={() => {
                              const { nextConfig } = executeLabCliCommand(selectedNode, cmdStr, lang);
                              updateNodeConfig(selectedNode.id, () => nextConfig);
                            }}
                            dir="ltr"
                            className="rounded-lg border border-slate-700 bg-[#050A18] px-2.5 py-1 font-mono text-[11px] text-emerald-300 hover:border-emerald-400/50 cursor-pointer"
                          >
                            {cmdStr}
                          </button>
                        ))}
                      </div>
                      <div
                        dir="ltr"
                        className="h-72 overflow-y-auto rounded-xl border border-slate-800 bg-[#030712] p-4 font-mono text-xs text-emerald-300 space-y-1.5 whitespace-pre-wrap"
                      >
                        {selectedNode.config.cliHistory.length === 0 ? (
                          <span className="text-slate-500">
                            {isAr
                              ? 'اكتب أي أمر RouterOS / IOS / airOS / OLT مثل help أو /export أو ping 8.8.8.8'
                              : 'Type any command e.g. help, /export, show ip route, or ping 8.8.8.8'}
                          </span>
                        ) : (
                          selectedNode.config.cliHistory.map((line, i) => (
                            <div
                              key={i}
                              className={isCliErrorLine(line) ? 'text-rose-400 font-bold' : ''}
                            >
                              {line}
                            </div>
                          ))
                        )}
                      </div>
                      <form onSubmit={handleRunCli} className="flex gap-2">
                        <input
                          type="text"
                          dir="ltr"
                          value={cliInput}
                          onChange={(e) => setCliInput(e.target.value)}
                          placeholder="interface wireless set ssid=Shaban-Link1 frequency=5500 | /export | ping 8.8.8.8"
                          className="flex-1 rounded-xl border border-slate-700 bg-[#050A18] px-3.5 py-2.5 font-mono text-xs text-white outline-none focus:border-emerald-400"
                        />
                        <button
                          type="submit"
                          className="rounded-xl bg-emerald-400 px-5 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-emerald-300 cursor-pointer"
                        >
                          Execute
                        </button>
                      </form>
                    </div>
                  )}
                </div>
              </div>
            );
          })()}
        </div>
      )}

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
