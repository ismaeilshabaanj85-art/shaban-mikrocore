import React from 'react';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  ArrowUpDown,
  Cable,
  Check,
  ChevronDown,
  Clock,
  Cpu,
  Edit3,
  FileText,
  Filter,
  Gauge,
  Globe,
  HardDrive,
  Layers,
  List,
  Lock,
  LogOut,
  Minus,
  MoreVertical,
  Network,
  Plus,
  Power,
  Radio,
  Redo2,
  RotateCw,
  Router,
  Search,
  Server,
  Settings,
  Shield,
  ShieldCheck,
  Square,
  Star,
  Terminal,
  Trash2,
  Undo2,
  Users,
  Wifi,
  Wrench,
  X,
} from 'lucide-react';
import type { TutorialStep, TutorialUiTheme } from '../../engine/videoTutorialsEngine';

export interface VideoPlayerLiveContext {
  routerIdentity: string;
  routerModel: string;
  routerVersion?: string;
  interfaces: string[];
  serverIp: string;
  vpnConnected: boolean;
  uptime: string;
  rxMbps?: number;
  txMbps?: number;
  hotspotCount?: number;
  pppCount?: number;
}

export const DEFAULT_VIDEO_LIVE_CONTEXT: VideoPlayerLiveContext = {
  routerIdentity: 'Shaban-Core',
  routerModel: 'RB4011iGS+',
  routerVersion: '7.16.2',
  interfaces: ['WAN1-ether1', 'WAN2-ether2', 'ether3-Tower', 'LAN-bridge'],
  serverIp: '204.152.220.44',
  vpnConnected: true,
  uptime: '14d 06:22:18',
  rxMbps: 498,
  txMbps: 112,
  hotspotCount: 142,
  pppCount: 42,
};

export interface FirmwareCloneProps {
  theme: TutorialUiTheme;
  tutorialId: string;
  step: TutorialStep;
  stepIndex: number;
  totalSteps: number;
  stepRatio: number; // 0..1 progress inside current step
  playing: boolean;
  isPressing?: boolean;
  live: VideoPlayerLiveContext;
}

function getTypedSlice(text: string, ratio: number, playing: boolean): string {
  if (!playing && ratio === 0) return text;
  const norm = Math.max(0, Math.min(1, (ratio - 0.14) / 0.58));
  const len = Math.max(1, Math.round(text.length * (playing ? norm : Math.max(norm, 1))));
  return text.slice(0, len);
}

function isTypingActive(ratio: number, playing: boolean): boolean {
  return playing && ratio >= 0.12 && ratio <= 0.85;
}

function getFocusRing(focused: boolean, isPressing = false): string {
  if (!focused) return '';
  return `relative ring-[2px] ring-[#2563EB] shadow-[0_0_0_3px_rgba(37,99,235,0.28),0_0_18px_rgba(37,99,235,0.42)] z-10 transition-transform duration-150 ${
    isPressing ? 'scale-[0.96]' : 'scale-100'
  }`;
}

function BlinkingCaret() {
  return (
    <span className="inline-block w-[1.5px] h-[11px] bg-[#2563EB] ml-[1px] align-middle animate-pulse" />
  );
}

function resolveDynamicText(raw: string, live: VideoPlayerLiveContext): string {
  return raw
    .replace(/Shaban-Core/g, live.routerIdentity)
    .replace(/204\.152\.220\.44/g, live.serverIp);
}

/* -------------------------------------------------------------------------- */
/* NATIVE OS & CHROME BROWSER CHROME WRAPPERS                                 */
/* -------------------------------------------------------------------------- */

function ChromeBrowserFrame({
  tabTitle,
  faviconBg,
  faviconText,
  url,
  children,
}: {
  tabTitle: string;
  faviconBg: string;
  faviconText: string;
  url: string;
  children: React.ReactNode;
}) {
  return (
    <div dir="ltr" className="flex h-full w-full flex-col bg-[#DEE1E6] overflow-hidden select-none">
      {/* Real Chrome Tab Strip */}
      <div className="flex h-7 shrink-0 items-end justify-between gap-2 bg-[#DEE1E6] px-2 pt-1">
        <div className="flex items-end gap-1 min-w-0">
          {/* Active Rounded Tab */}
          <div className="flex h-6 items-center gap-1.5 rounded-t-lg border border-b-0 border-[#CBD5E1] bg-white px-2.5 text-[9.5px] font-semibold text-slate-900 shadow-2xs max-w-[200px]">
            <span
              className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-[3px] text-[8px] font-black text-white shrink-0"
              style={{ backgroundColor: faviconBg }}
            >
              {faviconText}
            </span>
            <span className="truncate">{tabTitle}</span>
            <X className="h-2.5 w-2.5 text-slate-400 shrink-0" />
          </div>
          {/* Faded Secondary Tab */}
          <div className="flex h-5 items-center gap-1 rounded-t-md px-2 text-[8.5px] font-medium text-slate-600 opacity-75">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-600 shrink-0" />
            <span className="truncate max-w-[110px]">Shaban MikroCore</span>
          </div>
          <Plus className="mb-1 h-3 w-3 text-slate-600 shrink-0" />
        </div>
        {/* Window Controls */}
        <div className="mb-1 flex items-center gap-2 text-slate-600 shrink-0">
          <Minus className="h-3 w-3" />
          <Square className="h-2.5 w-2.5" />
          <X className="h-3 w-3" />
        </div>
      </div>

      {/* Chrome Navigation & SSL URL Bar */}
      <div className="flex h-7 shrink-0 items-center gap-1.5 border-b border-[#CBD5E1] bg-white px-2 text-slate-500">
        <ArrowLeft className="h-3 w-3 text-slate-600 shrink-0" />
        <ArrowRight className="h-3 w-3 opacity-40 shrink-0" />
        <RotateCw className="h-3 w-3 text-slate-600 shrink-0" />
        <div className="flex flex-1 min-w-0 items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-[#F1F3F4] px-2.5 py-[2px] text-[9.5px] font-mono text-slate-700">
          <Lock className="h-2.5 w-2.5 text-emerald-600 shrink-0" />
          <span className="truncate">{url}</span>
          <Star className="ml-auto h-2.5 w-2.5 text-slate-400 shrink-0" />
        </div>
        <MoreVertical className="h-3 w-3 text-slate-500 shrink-0" />
      </div>

      {/* Inner Web Firmware Viewport */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">{children}</div>
    </div>
  );
}

function Windows11WinBoxFrame({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div
      dir="ltr"
      className="flex h-full w-full flex-col bg-gradient-to-br from-[#DBEAFE] via-[#E2E8F0] to-[#CBD5E1] p-[4px] overflow-hidden select-none"
    >
      <div className="flex flex-1 min-h-0 flex-col rounded-[6px] border border-[#94A3B8]/80 bg-white shadow-[0_12px_32px_rgba(15,23,42,0.26)] overflow-hidden">
        {/* Windows 11 Native Window Title Strip */}
        <div className="flex h-[20px] shrink-0 items-center justify-between border-b border-[#E2E8F0] bg-[#F3F6FA] px-2.5 text-[9.5px] text-slate-700">
          <span className="font-semibold truncate">{title}</span>
          <div className="flex items-center gap-3 shrink-0 text-slate-600">
            <Minus className="h-2.5 w-2.5" />
            <Square className="h-2 w-2" />
            <X className="h-2.5 w-2.5" />
          </div>
        </div>
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">{children}</div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 1. MIKROTIK WINBOX 4 OFFICIAL SOFTWARE REPLICA                             */
/* -------------------------------------------------------------------------- */

interface WinBoxMenuEntry {
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  isGroup?: boolean;
}

const WINBOX4_MENU: WinBoxMenuEntry[] = [
  { label: 'Quick Set', icon: Settings },
  { label: 'WiFi', icon: Wifi },
  { label: 'User Manager', icon: Users },
  { label: 'Interfaces', icon: Network },
  { label: 'WireGuard', icon: Shield },
  { label: 'Bridge', icon: Layers },
  { label: 'PPP', icon: Cable },
  { label: 'Switch', icon: ArrowUpDown },
  { label: 'Mesh', icon: Radio },
  { label: 'IP', icon: Globe, isGroup: true },
  { label: 'IPv6', icon: Globe },
  { label: 'MPLS', icon: Layers },
  { label: 'Routing', icon: Router },
  { label: 'System', icon: Cpu },
  { label: 'Queues', icon: List },
  { label: 'Dot1X', icon: Lock },
  { label: 'Files', icon: HardDrive },
  { label: 'Log', icon: FileText },
  { label: 'New Terminal', icon: Terminal },
  { label: 'RADIUS', icon: ShieldCheck },
  { label: 'Tools', icon: Wrench },
  { label: 'Partition', icon: Server },
];

const WINBOX4_IP_CHILDREN: string[] = [
  'Addresses',
  'DHCP Server',
  'DNS',
  'Firewall',
  'Hotspot',
  'Neighbors',
  'Pool',
  'Routes',
];

function resolveWinbox4Active(step: TutorialStep): { main: string; sub?: string } {
  const hay = `${step.windowTitle} ${step.breadcrumb} ${step.sidebarItems[step.activeSidebarIndex] || ''}`.toLowerCase();
  if (hay.includes('terminal')) return { main: 'New Terminal' };
  if (hay.includes('script') || hay.includes('scheduler')) return { main: 'System', sub: 'Scheduler' };
  if (hay.includes('files') || hay.includes('hotspot/login')) return { main: 'Files' };
  if (hay.includes('interface') || hay.includes('mikrocore-vpn')) return { main: 'Interfaces' };
  if (hay.includes('addresses')) return { main: 'IP', sub: 'Addresses' };
  if (hay.includes('dns')) return { main: 'IP', sub: 'DNS' };
  if (hay.includes('arp')) return { main: 'IP', sub: 'ARP' };
  if (hay.includes('mangle') || hay.includes('nat') || hay.includes('firewall') || hay.includes('starlink')) {
    return { main: 'IP', sub: 'Firewall' };
  }
  if (hay.includes('neighbors')) return { main: 'IP', sub: 'Neighbors' };
  if (hay.includes('routes')) return { main: 'IP', sub: 'Routes' };
  if (hay.includes('hotspot')) return { main: 'IP', sub: 'Hotspot' };
  if (hay.includes('routing')) return { main: 'Routing', sub: 'Tables' };
  if (hay.includes('radius')) return { main: 'RADIUS' };
  return { main: 'IP', sub: 'Firewall' };
}

function getWinbox4Tabs(active: { main: string; sub?: string }, step: TutorialStep): string[] {
  const b = step.breadcrumb.toLowerCase();
  if (active.main === 'Interfaces') {
    return ['Interface', 'Interface List', 'Ethernet', 'EoIP Tunnel', 'Bonding', 'LTE'];
  }
  if (active.main === 'IP' && active.sub === 'Firewall') {
    return ['Filter Rules', 'NAT', 'Mangle', 'Address Lists'];
  }
  if (active.main === 'System') {
    return ['Scripts', 'Scheduler', 'Identity', 'Packages'];
  }
  if (active.main === 'Routing') {
    return ['Tables', 'Rules', 'OSPF', 'BGP'];
  }
  if (b.includes('dns')) return ['Settings', 'Static', 'Cache'];
  if (b.includes('routes')) return ['Routes', 'Nexthops', 'Rules'];
  if (b.includes('neighbors')) return ['Neighbors', 'Discovery'];
  if (b.includes('addresses')) return ['Addresses', 'Pools'];
  if (b.includes('arp')) return ['ARP'];
  return ['General', 'Advanced', 'Status'];
}

function pickActiveTabIdx(tabs: string[], step: TutorialStep): number {
  const hay = `${step.windowTitle} ${step.breadcrumb}`.toLowerCase();
  const idx = tabs.findIndex((t) => hay.includes(t.toLowerCase()));
  return idx >= 0 ? idx : 0;
}

function getWinbox4Flag(idx: number, rowText: string): { flag: string; colorClass: string } {
  const t = rowText.toLowerCase();
  if (t.includes('dynamic')) return { flag: 'D', colorClass: 'text-sky-700' };
  if (t.includes('slave') || t.includes('ether')) return { flag: idx === 0 ? 'RS' : 'R', colorClass: 'text-emerald-700' };
  const cycle = [
    { flag: 'R', colorClass: 'text-emerald-700' },
    { flag: 'RS', colorClass: 'text-emerald-700' },
    { flag: 'S', colorClass: 'text-indigo-700' },
    { flag: 'A', colorClass: 'text-blue-700' },
    { flag: 'D', colorClass: 'text-sky-700' },
  ];
  return cycle[idx % cycle.length];
}

export function WinBox4OfficialScreen({
  step,
  stepRatio,
  playing,
  isPressing = false,
  live,
}: FirmwareCloneProps) {
  const active = resolveWinbox4Active(step);
  const tabs = getWinbox4Tabs(active, step);
  const activeTabIdx = pickActiveTabIdx(tabs, step);
  const isTerminal =
    active.main === 'New Terminal' ||
    (Boolean(step.terminalLines?.length) && !step.tableRows?.length && !step.fields?.length);
  const showIpExpanded = active.main === 'IP';
  const showFloatingDialog = Boolean(step.fields?.length) && !isTerminal;
  const headers = step.tableHeaders || ['Name', 'Type', 'Status'];
  const typing = isTypingActive(stepRatio, playing);
  const ipChildren =
    active.sub === 'ARP' ? ['ARP', ...WINBOX4_IP_CHILDREN] : WINBOX4_IP_CHILDREN;

  return (
    <Windows11WinBoxFrame title={`Windows 11 Desktop — WinBox 4 (${live.routerIdentity})`}>
      <div
        dir="ltr"
        className="flex h-full w-full flex-col bg-[#F8FAFC] text-[#0F172A] select-none overflow-hidden text-[11px]"
        style={{ fontFamily: 'Inter, "Segoe UI", system-ui, sans-serif' }}
      >
        {/* WinBox 4 Official Top Bar (34px) */}
        <div className="flex h-[34px] shrink-0 items-center justify-between gap-2 border-b border-[#E2E8F0] bg-[#FFFFFF] px-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] shrink-0">
              <rect width="24" height="24" rx="5" fill="#2563EB" />
              <path
                d="M5 7l3 10 4-6 4 6 3-10"
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span className="text-[12px] font-bold text-[#0F172A] whitespace-nowrap">
              ismaeil@{live.routerIdentity} - WinBox
            </span>
            <span className="inline-flex items-center gap-1 rounded-[5px] border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-[3px] text-[10px] font-medium text-slate-600 shrink-0">
              Workspace: &lt;own&gt;
              <ChevronDown className="h-3 w-3 opacity-60" />
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <span className="inline-flex h-[22px] w-[22px] items-center justify-center rounded-[5px] border border-[#E2E8F0] bg-[#F8FAFC] text-slate-600">
              <Search className="h-3 w-3" />
            </span>
            <span
              className="inline-flex items-center gap-1.5 rounded-full bg-[#16A34A] border border-[#15803D] px-2.5 py-[2.5px] text-[9.5px] font-bold text-white shadow-2xs whitespace-nowrap"
              title={`RouterOS ${live.routerVersion || '7.x'}`}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-[#DCFCE7]" />
              RouterOS 7.x available
            </span>
            <span className="inline-flex h-[22px] w-[22px] items-center justify-center rounded-[5px] border border-[#E2E8F0] bg-[#F8FAFC] text-slate-600">
              <Undo2 className="h-3 w-3" />
            </span>
            <span className="inline-flex h-[22px] w-[22px] items-center justify-center rounded-[5px] border border-[#E2E8F0] bg-[#F8FAFC] text-slate-600">
              <Redo2 className="h-3 w-3" />
            </span>
            <span className="inline-flex items-center gap-1 rounded-[5px] border border-[#CBD5E1] bg-[#F8FAFC] px-2.5 py-[3px] text-[10px] font-bold text-slate-800 whitespace-nowrap">
              <ShieldCheck className="h-3 w-3 text-[#16A34A]" />
              Safe Mode
            </span>
          </div>
        </div>

        {/* Main Body */}
        <div className="flex flex-1 min-h-0">
          {/* WinBox 4 Left Vertical Sidebar (ALWAYS visible, fits 100% with zero scroll) */}
          <div className="flex w-[150px] shrink-0 flex-col border-r border-[#E2E8F0] bg-[#F8FAFC] px-1.5 py-[2px] overflow-hidden">
            {/* Bold MIKROTIK Wordmark */}
            <div className="flex h-[23px] shrink-0 items-center justify-between border-b border-[#E2E8F0] px-1.5 mb-[2px]">
              <span
                className="text-[12px] font-black uppercase tracking-[0.14em] text-[#0F172A] leading-none"
                style={{ fontFamily: 'Inter, "Segoe UI", system-ui, sans-serif' }}
              >
                MIKROTIK
              </span>
              <span className="h-1.5 w-1.5 rounded-full bg-[#2563EB]" />
            </div>

            {WINBOX4_MENU.map(({ label, icon: Icon, isGroup }) => {
              const isMainActive = active.main === label;
              return (
                <React.Fragment key={label}>
                  <div
                    className={`flex h-[13.5px] items-center justify-between rounded-[4px] px-1.5 text-[9.5px] leading-none shrink-0 ${
                      isMainActive
                        ? 'bg-[#DBEAFE] text-[#1D4ED8] font-bold'
                        : 'text-slate-700 font-medium'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Icon
                        className={`h-[10px] w-[10px] shrink-0 ${
                          isMainActive ? 'text-[#2563EB]' : 'text-slate-500'
                        }`}
                      />
                      <span className="truncate">{label}</span>
                    </div>
                    {isGroup && (
                      <ChevronDown
                        className={`h-2.5 w-2.5 shrink-0 opacity-60 transition-transform ${
                          showIpExpanded ? 'rotate-0' : '-rotate-90'
                        }`}
                      />
                    )}
                  </div>
                  {label === 'IP' && showIpExpanded && (
                    <div className="ml-[10px] my-[1px] border-l border-[#CBD5E1] pl-1 space-y-[0.5px] shrink-0">
                      {ipChildren.map((sub) => {
                        const subActive = active.sub === sub;
                        return (
                          <div
                            key={sub}
                            className={`flex h-[12px] items-center rounded-[3px] px-1.5 text-[9px] leading-none truncate ${
                              subActive
                                ? 'bg-[#2563EB] text-white font-bold'
                                : 'text-slate-600 font-medium'
                            }`}
                          >
                            {sub}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </React.Fragment>
              );
            })}
          </div>

          {/* Workspace */}
          <div className="relative flex-1 min-w-0 flex flex-col bg-[#FFFFFF] overflow-hidden">
            <div className="flex flex-col border-b border-[#E2E8F0] bg-[#F8FAFC] shrink-0">
              <div className="flex items-center justify-between px-3 py-1.5 text-[11px]">
                <span className="font-bold text-[#0F172A] truncate">
                  {resolveDynamicText(
                    step.windowTitle.replace(/^WinBox 4\s*—\s*|^Winbox\s*—\s*/i, ''),
                    live
                  )}
                </span>
                <span className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[9px] font-bold text-blue-700 shrink-0">
                  {step.statusBadgeAr}
                </span>
              </div>
              {!isTerminal && (
                <div className="flex items-center gap-1 px-2.5 pb-0.5 overflow-hidden">
                  {tabs.map((tab, i) => (
                    <span
                      key={tab}
                      className={`rounded-t-[4px] border border-b-0 px-2.5 py-[3px] text-[9.5px] font-semibold shrink-0 whitespace-nowrap ${
                        i === activeTabIdx
                          ? 'border-[#CBD5E1] bg-[#FFFFFF] text-[#2563EB] font-bold -mb-[1px]'
                          : 'border-transparent text-slate-500'
                      }`}
                    >
                      {tab}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {isTerminal ? (
              <div
                data-focus-target="term-line"
                className={`flex-1 bg-[#0C111D] p-3 font-mono text-[10.5px] leading-relaxed text-[#A7F3D0] overflow-hidden ${getFocusRing(
                  step.focusTargetId === 'term-line',
                  isPressing
                )}`}
              >
                <div className="text-sky-400 text-[9.5px] mb-1.5 pb-1 border-b border-slate-800">
                  ismaeil@{live.routerIdentity} — RouterOS {live.routerVersion || '7.16'} Terminal
                </div>
                {(step.terminalLines || []).map((line, i) => {
                  const resolved = resolveDynamicText(line, live);
                  const isTypedLine = i === Math.min(1, (step.terminalLines?.length || 1) - 1);
                  const shown = isTypedLine ? getTypedSlice(resolved, stepRatio, playing) : resolved;
                  return (
                    <div key={`wb4-t-${i}`} className="truncate">
                      <span className={line.startsWith('[') ? 'text-amber-300' : 'text-emerald-300'}>
                        {shown}
                      </span>
                      {isTypedLine && typing && <BlinkingCaret />}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="flex flex-1 min-h-0 flex-col">
                {/* WinBox 4 Action Toolbar (ALL items unconditionally visible) */}
                <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] bg-[#FFFFFF] px-3 py-1.5 text-[9.5px] shrink-0">
                  <div className="flex items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded-[4px] bg-[#2563EB] px-2.5 py-[3px] font-bold text-white whitespace-nowrap">
                      <Plus className="h-3 w-3" /> New
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-[4px] border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-[3px] font-semibold text-emerald-700 whitespace-nowrap">
                      <Check className="h-3 w-3" /> Enable
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-[4px] border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-[3px] font-semibold text-slate-600 whitespace-nowrap">
                      <X className="h-3 w-3" /> Disable
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-[4px] border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-[3px] font-semibold text-rose-600 whitespace-nowrap">
                      <Trash2 className="h-3 w-3" /> Remove
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-[4px] border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-[3px] font-semibold text-amber-700 whitespace-nowrap">
                      <Edit3 className="h-3 w-3" /> Comment
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded-[4px] border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-[3px] text-slate-500 font-mono text-[9px] whitespace-nowrap">
                      <Search className="h-2.5 w-2.5" /> Find
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-[4px] border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-[3px] text-slate-700 text-[9px] font-semibold whitespace-nowrap">
                      <Filter className="h-2.5 w-2.5" /> Filter
                    </span>
                  </div>
                </div>

                <div className="relative flex-1 min-h-0 p-2.5 flex flex-col gap-2 bg-[#F8FAFC] overflow-hidden">
                  {step.tableRows && step.tableRows.length > 0 && (
                    <div className="flex-1 min-h-0 rounded-[5px] border border-[#E2E8F0] bg-white overflow-hidden flex flex-col">
                      <div
                        className="grid border-b border-[#E2E8F0] bg-[#F1F5F9] px-2.5 py-1.5 text-[9.5px] font-bold text-slate-600"
                        style={{
                          gridTemplateColumns: `42px repeat(${headers.length}, minmax(0, 1fr)) 74px`,
                        }}
                      >
                        <div>Flags</div>
                        {headers.map((h) => (
                          <div key={h} className="truncate px-1">
                            {h}
                          </div>
                        ))}
                        <div className="text-right">Tx / Rx</div>
                      </div>
                      <div className="divide-y divide-[#F1F5F9] text-[10px] font-mono">
                        {step.tableRows.map((row, idx) => {
                          const focused = step.focusTargetId === row.id;
                          const { flag, colorClass } = getWinbox4Flag(idx, row.cols.join(' '));
                          const txRx = idx === 0 ? '48M/214M' : idx === 1 ? '22M/180M' : idx === 2 ? '4.2M/18M' : '1.1M/6.4M';
                          return (
                            <div
                              key={row.id}
                              data-focus-target={row.id}
                              className={`grid items-center px-2.5 py-1.5 ${
                                focused
                                  ? 'bg-[#DBEAFE] text-[#1D4ED8] font-bold'
                                  : idx % 2 === 1
                                  ? 'bg-[#F8FAFC] text-slate-700'
                                  : 'bg-white text-slate-900'
                              } ${getFocusRing(focused, isPressing)}`}
                              style={{
                                gridTemplateColumns: `42px repeat(${headers.length}, minmax(0, 1fr)) 74px`,
                              }}
                            >
                              <div className={`text-[9px] font-extrabold ${colorClass}`}>{flag}</div>
                              {row.cols.map((c, ci) => (
                                <div key={`${row.id}-w4-${ci}`} className="truncate px-1">
                                  {resolveDynamicText(c, live)}
                                </div>
                              ))}
                              <div className="text-right text-[9px] text-slate-500">{txRx}</div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {showFloatingDialog && (
                    <div className="rounded-[6px] border border-[#CBD5E1] bg-white shadow-[0_10px_28px_rgba(15,23,42,0.14)] overflow-hidden">
                      <div className="flex items-center justify-between border-b border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-[9.5px] font-bold text-slate-700">
                        <span className="truncate">{step.breadcrumb}</span>
                        <span className="text-[8.5px] font-mono text-slate-400">WinBox 4 Dialog</span>
                      </div>
                      <div className="flex gap-3 p-2.5">
                        <div className="flex-1 min-w-0 space-y-1.5">
                          {(step.fields || []).map((f) => {
                            const focused = step.focusTargetId === f.id;
                            const val = resolveDynamicText(f.value, live);
                            const shown = focused ? getTypedSlice(val, stepRatio, playing) : val;
                            return (
                              <div
                                key={f.id}
                                className="grid grid-cols-[135px_1fr] items-center gap-2.5 text-[10px]"
                              >
                                <span className="text-right font-semibold text-slate-600 truncate">
                                  {f.label}:
                                </span>
                                <div
                                  data-focus-target={f.id}
                                  className={`rounded-[4px] border border-[#CBD5E1] bg-[#FFFFFF] px-2.5 py-1 font-mono font-bold text-slate-900 truncate ${getFocusRing(
                                    focused,
                                    isPressing
                                  )}`}
                                >
                                  {shown}
                                  {focused && typing && <BlinkingCaret />}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                        <div className="flex w-[72px] shrink-0 flex-col gap-1.5">
                          {['OK', 'Cancel', 'Apply'].map((b) => {
                            const isActionTarget =
                              b === 'Apply'
                                ? step.focusTargetId === 'btn-action'
                                : b === 'OK' && step.focusTargetId === 'btn-ok';
                            return (
                              <span
                                key={b}
                                data-focus-target={
                                  b === 'Apply' ? 'btn-action' : b === 'OK' ? 'btn-ok' : undefined
                                }
                                className={`rounded-[4px] border px-2 py-1 text-center text-[9.5px] font-bold ${
                                  b === 'OK' || isActionTarget
                                    ? 'border-[#2563EB] bg-[#2563EB] text-white'
                                    : 'border-[#CBD5E1] bg-[#F8FAFC] text-slate-700'
                                } ${isActionTarget ? getFocusRing(true, isPressing) : ''}`}
                              >
                                {b}
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}

                  {step.signalMeter && (
                    <div
                      data-focus-target="signal_meter"
                      className={`rounded-[6px] border border-emerald-300 bg-emerald-50/90 p-2.5 flex items-center justify-between gap-2 ${getFocusRing(
                        step.focusTargetId === 'signal_meter',
                        isPressing
                      )}`}
                    >
                      <div>
                        <p className="text-[10px] font-bold text-slate-700">
                          {step.signalMeter.label}
                        </p>
                        <p className="font-mono text-base font-extrabold text-emerald-700 tabular-nums">
                          {Math.round(
                            step.signalMeter.fromPhyMbps +
                              (step.signalMeter.toPhyMbps - step.signalMeter.fromPhyMbps) *
                                (playing ? Math.min(1, stepRatio * 1.2) : 1)
                          )}{' '}
                          Mbps Combined
                        </p>
                      </div>
                      <span className="rounded-full bg-emerald-600 px-3 py-1 text-[9.5px] font-bold text-white">
                        {step.signalMeter.freqLabel}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* WinBox 4 Authentic Bottom Status Bar (22px) */}
        <div className="flex h-[22px] shrink-0 items-center justify-between border-t border-[#E2E8F0] bg-[#FFFFFF] px-3 text-[9.5px] font-mono text-slate-600 tabular-nums">
          <div className="flex items-center gap-2.5">
            <span>
              CPU <strong className="text-[#0F172A]">30%</strong>
            </span>
            <span className="text-slate-300">|</span>
            <span>
              <strong className="text-[#0F172A]">791.5 MiB</strong> / 1024.0 MiB
            </span>
            <span className="text-slate-300">|</span>
            <span>
              <strong className="text-[#0F172A]">4d 11:58:57</strong>
            </span>
          </div>
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1 text-slate-500">
              <Clock className="h-2.5 w-2.5" /> 14:22:08
            </span>
            <span className="font-bold text-emerald-700">
              {live.vpnConnected ? `${live.serverIp} [R]` : 'WinBox 4'}
            </span>
          </div>
        </div>
      </div>
    </Windows11WinBoxFrame>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. UBIQUITI airOS 8 (WRAPPED IN PHOTOREALISTIC CHROME BROWSER)             */
/* -------------------------------------------------------------------------- */

function AirOsArcGauge({
  label,
  dbm,
  noiseFloor,
  cinr,
}: {
  label: string;
  dbm: number;
  noiseFloor: number;
  cinr: number;
}) {
  const pct = Math.max(12, Math.min(100, Math.round(((dbm + 95) / 50) * 100)));
  const r = 27;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - pct / 100);
  const gradId = `airosArcV2-${label}`;

  return (
    <div className="flex items-center gap-2.5 rounded-md border border-[#2B3544] bg-[#18202B] p-2">
      <svg viewBox="0 0 70 70" className="h-14 w-14 shrink-0 -rotate-90">
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#F5A623" />
            <stop offset="48%" stopColor="#00A0DF" />
            <stop offset="100%" stopColor="#00D287" />
          </linearGradient>
        </defs>
        <circle cx="35" cy="35" r={r} fill="none" stroke="#263140" strokeWidth="6.5" />
        <circle
          cx="35"
          cy="35"
          r={r}
          fill="none"
          stroke={`url(#${gradId})`}
          strokeWidth="6.5"
          strokeDasharray={circ}
          strokeDashoffset={offset}
          strokeLinecap="round"
        />
        <circle cx="35" cy="35" r="20" fill="none" stroke="#334155" strokeWidth="0.8" strokeDasharray="2 3" />
      </svg>
      <div className="min-w-0 text-[9.5px] leading-snug tabular-nums">
        <p className="text-slate-400 font-bold uppercase tracking-wider text-[8px]">{label} Signal</p>
        <p className="font-mono text-sm font-extrabold text-white">{dbm} dBm</p>
        <p className="font-mono text-[9px] text-[#00D287] font-bold">CINR +{cinr} dB</p>
        <p className="font-mono text-[8px] text-slate-400">Noise Floor {noiseFloor} dBm</p>
      </div>
    </div>
  );
}

export function AirOs8OfficialScreen({
  step,
  stepRatio,
  playing,
  isPressing = false,
  live,
}: FirmwareCloneProps) {
  const meter = step.signalMeter;
  const isLogin =
    step.windowTitle.toLowerCase().includes('login') ||
    step.breadcrumb.toLowerCase().includes('login');
  const isDashboard = Boolean(meter) || step.breadcrumb.toLowerCase().includes('dashboard');
  const progress = playing ? Math.min(1, stepRatio * 1.2) : Math.max(0.92, stepRatio);
  const localDbm = meter
    ? Math.round(meter.fromDbm + (meter.toDbm - meter.fromDbm) * progress)
    : -52;
  const remoteDbm = localDbm - 1;
  const noiseFloor = -94;
  const cinr = Math.max(12, Math.abs(localDbm - noiseFloor) - 1);
  const txMbps = meter
    ? Math.round(meter.fromPhyMbps + (meter.toPhyMbps - meter.fromPhyMbps) * progress)
    : 340;
  const rxMbps = Math.round(txMbps * 0.93);
  const typing = isTypingActive(stepRatio, playing);

  return (
    <ChromeBrowserFrame
      tabTitle="airOS 8 - PowerBeam 5AC Gen2"
      faviconBg="#00A0DF"
      faviconText="U"
      url={isLogin ? 'https://192.168.1.20/login.cgi' : 'https://192.168.1.20/index.cgi'}
    >
      <div className="flex h-full w-full flex-col bg-[#141A23] text-[#E2E8F0] overflow-hidden font-sans">
        {/* airOS 8 Top Bar */}
        <div className="flex h-8 shrink-0 items-center justify-between border-b border-[#25303E] bg-[#14191F] px-3">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex h-5 w-5 items-center justify-center rounded bg-[#00A0DF] text-white font-black text-xs">
              U
            </span>
            <span className="text-[10.5px] font-extrabold text-white">airOS 8</span>
            <span className="rounded bg-[#1E2937] px-1.5 py-[1px] text-[8.5px] font-mono font-bold text-[#00A0DF]">
              WA.v8.7.11
            </span>
            <span className="text-[8.5px] text-slate-400 truncate">
              PowerBeam 5AC Gen2
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-[8.5px] shrink-0">
            <span className="font-mono text-slate-400">
              Uptime <strong className="text-slate-200">{live.uptime}</strong>
            </span>
            <span className="inline-flex items-center gap-1 rounded border border-[#2B3544] bg-[#1B222C] px-1.5 py-0.5 text-slate-300">
              <Wrench className="h-2.5 w-2.5 text-[#00A0DF]" /> Tools
            </span>
            <span className="inline-flex rounded border border-[#2B3544] bg-[#1B222C] p-0.5 text-amber-400">
              <Power className="h-2.5 w-2.5" />
            </span>
            <span className="inline-flex rounded border border-[#2B3544] bg-[#1B222C] p-0.5 text-slate-400">
              <LogOut className="h-2.5 w-2.5" />
            </span>
          </div>
        </div>

        {isLogin ? (
          <div className="flex-1 flex items-center justify-center bg-gradient-to-br from-[#0B1017] to-[#1A2431] p-3">
            <div className="w-full max-w-[270px] rounded-lg border border-[#2E3A4B] bg-[#14191F] p-3.5 shadow-2xl space-y-2 text-[10px]">
              <div className="flex items-center gap-2 pb-1.5 border-b border-[#25303E]">
                <span className="inline-flex h-5 w-5 items-center justify-center rounded bg-[#00A0DF] text-white font-black text-[10px]">
                  U
                </span>
                <span className="font-bold text-white">airOS 8 Authentication</span>
              </div>
              {(step.fields || []).map((f) => {
                const focused = step.focusTargetId === f.id;
                return (
                  <div key={f.id} className="space-y-0.5">
                    <label className="text-[8.5px] text-slate-400 font-semibold">{f.label}</label>
                    <div
                      data-focus-target={f.id}
                      className={`rounded border border-[#334155] bg-[#0B1117] px-2 py-1 font-mono text-white ${getFocusRing(
                        focused,
                        isPressing
                      )}`}
                    >
                      {focused ? getTypedSlice(f.value, stepRatio, playing) : f.value}
                      {focused && typing && <BlinkingCaret />}
                    </div>
                  </div>
                );
              })}
              <div
                data-focus-target="btn-action"
                className={`rounded bg-[#00A0DF] py-1 text-center font-extrabold text-white ${getFocusRing(
                  step.focusTargetId === 'btn-action',
                  isPressing
                )}`}
              >
                {step.actionButtonText || 'Login'}
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-1 min-h-0">
            <div className="flex w-16 shrink-0 flex-col items-center gap-1 border-r border-[#25303E] bg-[#1B222C] py-2 text-[8.5px] font-semibold">
              {[
                { label: 'Dashboard', icon: Gauge, active: isDashboard },
                { label: 'Wireless', icon: Radio, active: !isDashboard },
                { label: 'Network', icon: Globe, active: false },
                { label: 'Services', icon: Settings, active: false },
                { label: 'System', icon: Wrench, active: false },
              ].map(({ label, icon: Icon, active }) => (
                <div
                  key={label}
                  className={`flex w-14 flex-col items-center gap-0.5 rounded py-1.5 ${
                    active
                      ? 'bg-[#00A0DF]/20 text-[#00A0DF] border-l-2 border-[#00A0DF]'
                      : 'text-slate-400'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{label}</span>
                </div>
              ))}
            </div>

            <div className="flex-1 min-w-0 flex flex-col">
              {isDashboard ? (
                <div className="flex-1 p-2.5 flex flex-col gap-2 overflow-hidden">
                  <div
                    data-focus-target="signal_meter"
                    className={`grid grid-cols-2 gap-2 ${getFocusRing(
                      step.focusTargetId === 'signal_meter',
                      isPressing
                    )}`}
                  >
                    <AirOsArcGauge label="Local" dbm={localDbm} noiseFloor={noiseFloor} cinr={cinr} />
                    <AirOsArcGauge
                      label="Remote"
                      dbm={remoteDbm}
                      noiseFloor={noiseFloor - 1}
                      cinr={Math.max(10, cinr - 1)}
                    />
                  </div>
                  <div className="flex-1 min-h-0 rounded-md border border-[#2B3544] bg-[#18202B] p-2 flex flex-col">
                    <div className="flex items-center justify-between text-[9.5px] mb-1 tabular-nums">
                      <span className="font-bold text-slate-200">Throughput Tx / Rx (Mbps)</span>
                      <div className="flex items-center gap-3 font-mono font-bold">
                        <span className="text-[#00A0DF]">TX {txMbps} Mbps</span>
                        <span className="text-[#00D287]">RX {rxMbps} Mbps</span>
                      </div>
                    </div>
                    <svg viewBox="0 0 360 66" className="w-full flex-1 min-h-0" preserveAspectRatio="none">
                      <path
                        d="M0,50 L45,42 L90,46 L135,28 L180,32 L225,20 L270,25 L315,14 L360,16 L360,66 L0,66 Z"
                        fill="#00A0DF"
                        opacity="0.24"
                      />
                      <path
                        d="M0,50 L45,42 L90,46 L135,28 L180,32 L225,20 L270,25 L315,14 L360,16"
                        fill="none"
                        stroke="#00A0DF"
                        strokeWidth="2"
                      />
                      <path
                        d="M0,58 L45,51 L90,54 L135,40 L180,43 L225,31 L270,35 L315,24 L360,26 L360,66 L0,66 Z"
                        fill="#00D287"
                        opacity="0.22"
                      />
                      <path
                        d="M0,58 L45,51 L90,54 L135,40 L180,43 L225,31 L270,35 L315,24 L360,26"
                        fill="none"
                        stroke="#00D287"
                        strokeWidth="2"
                      />
                    </svg>
                  </div>
                  <div className="flex items-center justify-between rounded-md border border-[#2B3544] bg-[#14191F] px-2.5 py-1 text-[9px] font-mono">
                    <span className="text-slate-300">
                      LAN0: <strong className="text-[#00D287]">1000Mbps-Full</strong>
                    </span>
                    <span className="text-[#00A0DF]">
                      WLAN0: <strong>5745 MHz · 40 MHz</strong>
                    </span>
                  </div>
                </div>
              ) : (
                <div className="flex-1 flex flex-col justify-between overflow-hidden">
                  <div className="p-2.5 space-y-1.5 text-[9.5px]">
                    {(step.fields || []).map((f) => {
                      const focused = step.focusTargetId === f.id;
                      const isToggle = f.value === 'ON' || f.value.includes('Enabled');
                      return (
                        <div
                          key={f.id}
                          data-focus-target={f.id}
                          className={`grid grid-cols-[150px_1fr] items-center gap-2 rounded-md border border-[#2B3544] px-3 py-1.5 ${
                            focused ? 'bg-[#00A0DF]/15 border-[#00A0DF]' : 'bg-[#18202B]'
                          } ${getFocusRing(focused, isPressing)}`}
                        >
                          <span className="text-slate-300 font-semibold truncate">{f.label}</span>
                          {isToggle ? (
                            <span className="inline-flex h-4 w-9 items-center rounded-full bg-[#00A0DF] p-0.5 justify-end">
                              <span className="h-3 w-3 rounded-full bg-white shadow" />
                            </span>
                          ) : (
                            <div className="rounded border border-[#384452] bg-[#14191F] px-2 py-0.5 font-mono text-white truncate">
                              {focused ? getTypedSlice(f.value, stepRatio, playing) : f.value}
                              {focused && typing && <BlinkingCaret />}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  <div className="flex items-center justify-between border-t border-[#25303E] bg-[#14191F] px-3 py-1.5">
                    <span className="text-[9.5px] text-slate-400">
                      WPA2-AES · {live.routerIdentity}
                    </span>
                    <div
                      data-focus-target="btn-action"
                      className={`rounded bg-[#00A0DF] px-4 py-1 text-[10px] font-extrabold text-white shadow ${getFocusRing(
                        step.focusTargetId === 'btn-action',
                        isPressing
                      )}`}
                    >
                      Save Changes
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </ChromeBrowserFrame>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. MIMOSA C5c / B5c (WRAPPED IN PHOTOREALISTIC CHROME BROWSER)             */
/* -------------------------------------------------------------------------- */

function SegmentedSignalBar({ pct }: { pct: number }) {
  const total = 14;
  const activeCount = Math.max(2, Math.round((pct / 100) * total));
  return (
    <div className="flex items-center gap-1">
      {Array.from({ length: total }).map((_, i) => {
        const filled = i < activeCount;
        const color = !filled
          ? 'bg-zinc-200'
          : i >= 8
          ? 'bg-emerald-500'
          : i >= 4
          ? 'bg-amber-400'
          : 'bg-[#FF6B00]';
        return <span key={i} className={`h-3.5 flex-1 rounded-[2px] ${color}`} />;
      })}
    </div>
  );
}

export function MimosaOfficialScreen({
  step,
  stepRatio,
  playing,
  isPressing = false,
  live,
}: FirmwareCloneProps) {
  const meter = step.signalMeter;
  const isLogin = step.breadcrumb.toLowerCase().includes('login');
  const progress = playing ? Math.min(1, stepRatio * 1.2) : Math.max(0.92, stepRatio);
  const rxSignal = meter
    ? Math.round(meter.fromDbm + (meter.toDbm - meter.fromDbm) * progress)
    : -51;
  const phyMbps = meter
    ? Math.round((meter.fromPhyMbps + (meter.toPhyMbps - meter.fromPhyMbps) * progress) * 1.2)
    : 866.7;
  const activeMenu = step.sidebarItems[step.activeSidebarIndex] || 'Link';
  const typing = isTypingActive(stepRatio, playing);

  return (
    <ChromeBrowserFrame
      tabTitle={step.windowTitle.includes('C5c') ? 'Mimosa C5c - Link' : 'Mimosa B5c - Overview'}
      faviconBg="#FF6B00"
      faviconText="M"
      url={isLogin ? 'https://10.10.20.25/login' : 'https://10.10.20.25/ui/link'}
    >
      <div className="flex h-full w-full flex-col bg-[#F4F4F5] text-[#18181B] overflow-hidden font-sans">
        <div className="flex h-8 shrink-0 items-center justify-between border-b border-[#27272A] bg-[#18181B] px-3 text-white">
          <div className="flex items-center gap-2 min-w-0">
            <svg viewBox="0 0 28 28" className="h-4 w-4 shrink-0">
              <path d="M14 2C8 6 4 13 6 22c7-1 13-6 15-14-3 1-6 3-7 7 0-5 0-9 0-13z" fill="#FF6B00" />
              <circle cx="19" cy="19" r="3.5" fill="#FF6B00" />
            </svg>
            <span className="text-[11px] font-extrabold lowercase tracking-tight text-white">
              mimosa
            </span>
            <span className="rounded bg-[#27272A] px-1.5 py-[1px] text-[8.5px] font-mono font-bold text-[#FF6B00]">
              {step.windowTitle.includes('C5c') ? 'Mimosa C5c' : 'Mimosa B5c'} · v2.8.5
            </span>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 border border-emerald-400/50 px-2 py-0.5 text-[9px] font-bold text-emerald-300 shrink-0">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            Connected
          </span>
        </div>

        {isLogin ? (
          <div className="flex-1 flex items-center justify-center bg-[#18181B]/95 p-3">
            <div className="w-full max-w-[270px] rounded-lg border border-[#3F3F46] bg-[#27272A] p-3.5 space-y-2 text-[10px] text-white shadow-2xl">
              <div className="flex items-center gap-2 pb-1.5 border-b border-[#3F3F46]">
                <span className="h-2.5 w-2.5 rounded-full bg-[#FF6B00]" />
                <span className="font-extrabold">mimosa Login</span>
              </div>
              {(step.fields || []).map((f) => {
                const focused = step.focusTargetId === f.id;
                return (
                  <div key={f.id} className="space-y-0.5">
                    <label className="text-[8.5px] text-zinc-300">{f.label}</label>
                    <div
                      data-focus-target={f.id}
                      className={`rounded border border-[#52525B] bg-[#18181B] px-2 py-1 font-mono ${getFocusRing(
                        focused,
                        isPressing
                      )}`}
                    >
                      {focused ? getTypedSlice(f.value, stepRatio, playing) : f.value}
                      {focused && typing && <BlinkingCaret />}
                    </div>
                  </div>
                );
              })}
              <div
                data-focus-target="btn-action"
                className={`rounded bg-[#FF6B00] py-1 text-center font-extrabold text-white ${getFocusRing(
                  step.focusTargetId === 'btn-action',
                  isPressing
                )}`}
              >
                Sign In
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-1 min-h-0">
            <div className="flex w-32 shrink-0 flex-col border-r border-zinc-700 bg-[#27272A] text-zinc-300 py-2 text-[10px]">
              {[
                { label: 'Overview', indent: false },
                { label: 'Wireless', indent: false },
                { label: 'Link', indent: true },
                { label: 'Channel & Power', indent: true },
                { label: 'Network', indent: false },
                { label: 'Management', indent: false },
              ].map(({ label, indent }) => {
                const active =
                  (label === 'Overview' && Boolean(meter)) ||
                  activeMenu.toLowerCase().includes(label.toLowerCase().split(' ')[0]);
                return (
                  <div
                    key={label}
                    className={`py-1.5 font-semibold flex items-center gap-1.5 ${
                      indent ? 'pl-4 pr-2 text-[9px]' : 'px-2.5'
                    } ${
                      active
                        ? 'bg-[#FF6B00]/15 text-[#FF6B00] border-l-3 border-[#FF6B00]'
                        : 'text-zinc-300'
                    }`}
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-current shrink-0" />
                    <span className="truncate">{label}</span>
                  </div>
                );
              })}
            </div>

            <div className="flex-1 min-w-0 flex flex-col justify-between p-3 overflow-hidden">
              {meter ? (
                <div
                  data-focus-target="signal_meter"
                  className={`space-y-2.5 ${getFocusRing(
                    step.focusTargetId === 'signal_meter',
                    isPressing
                  )}`}
                >
                  <div className="flex items-center justify-between text-[10.5px]">
                    <span className="font-extrabold text-[#18181B]">Overview — RF Link Telemetry</span>
                    <span className="font-mono text-[#FF6B00] font-bold">{meter.freqLabel}</span>
                  </div>
                  <div className="grid grid-cols-4 gap-2 tabular-nums">
                    <div className="rounded-md border border-zinc-200 bg-white p-2.5 shadow-2xs">
                      <p className="text-[8.5px] font-bold text-zinc-500 uppercase">PHY Rate</p>
                      <p className="font-mono text-sm font-extrabold text-emerald-600">
                        {phyMbps.toFixed(1)} Mbps
                      </p>
                    </div>
                    <div className="rounded-md border border-zinc-200 bg-white p-2.5 shadow-2xs">
                      <p className="text-[8.5px] font-bold text-zinc-500 uppercase">Signal</p>
                      <p className="font-mono text-sm font-extrabold text-emerald-600">
                        {rxSignal} dBm 🟢
                      </p>
                    </div>
                    <div className="rounded-md border border-zinc-200 bg-white p-2.5 shadow-2xs">
                      <p className="text-[8.5px] font-bold text-zinc-500 uppercase">SNR</p>
                      <p className="font-mono text-sm font-extrabold text-zinc-900">
                        42 dB
                      </p>
                    </div>
                    <div className="rounded-md border border-zinc-200 bg-white p-2.5 shadow-2xs">
                      <p className="text-[8.5px] font-bold text-zinc-500 uppercase">EVM</p>
                      <p className="font-mono text-sm font-extrabold text-emerald-600">
                        -34 dB
                      </p>
                    </div>
                  </div>
                  <div className="rounded-md border border-zinc-200 bg-white p-2.5 space-y-1.5">
                    <div className="flex justify-between text-[9.5px] font-bold text-zinc-600">
                      <span>Segmented PHY / Signal Alignment</span>
                      <span className="font-mono text-emerald-600">Noise -93 dBm · Δ 0.8 dB</span>
                    </div>
                    <SegmentedSignalBar
                      pct={Math.max(20, Math.min(100, Math.round(((rxSignal + 90) / 42) * 100)))}
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-1.5 text-[10px]">
                  {(step.fields || []).map((f) => {
                    const focused = step.focusTargetId === f.id;
                    const isToggle = f.value.toLowerCase().includes('enabled');
                    const val = focused ? getTypedSlice(f.value, stepRatio, playing) : f.value;
                    return (
                      <div
                        key={f.id}
                        data-focus-target={f.id}
                        className={`grid grid-cols-[150px_1fr] items-center gap-2 rounded-md border border-zinc-200 bg-white px-3 py-1.5 ${getFocusRing(
                          focused,
                          isPressing
                        )}`}
                      >
                        <span className="font-bold text-zinc-600 truncate">{f.label}</span>
                        {isToggle ? (
                          <span className="inline-flex h-4 w-9 items-center rounded-full bg-[#FF6B00] p-0.5 justify-end">
                            <span className="h-3 w-3 rounded-full bg-white shadow" />
                          </span>
                        ) : (
                          <span className="font-mono font-bold text-[#18181B] bg-zinc-50 border border-zinc-300 rounded px-2 py-0.5 truncate">
                            {val}
                            {focused && typing && <BlinkingCaret />}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="flex items-center justify-between border-t border-zinc-300 pt-2 mt-2">
                <span className="text-[9.5px] font-mono text-zinc-500">
                  5620 MHz · 80 MHz · {live.serverIp}
                </span>
                <div
                  data-focus-target="btn-action"
                  className={`rounded-md bg-[#FF6B00] px-4 py-1 text-[10px] font-extrabold text-white shadow-sm ${getFocusRing(
                    step.focusTargetId === 'btn-action',
                    isPressing
                  )}`}
                >
                  Save Changes
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </ChromeBrowserFrame>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. HUAWEI SmartAX OLT & pfSense / FTTH REPLICAS                            */
/* -------------------------------------------------------------------------- */

export function OltAndNetCloneScreen({
  theme,
  step,
  stepRatio,
  playing,
  isPressing = false,
  live,
}: FirmwareCloneProps) {
  const isPfSense =
    theme === 'pfsense' &&
    !step.windowTitle.toLowerCase().includes('huawei') &&
    !step.windowTitle.toLowerCase().includes('olt');
  const meter = step.signalMeter;
  const rxDbm = meter
    ? Math.round(
        (meter.fromDbm +
          (meter.toDbm - meter.fromDbm) * (playing ? Math.min(1, stepRatio * 1.2) : 1)) *
          10
      ) / 10
    : -18.4;
  const typing = isTypingActive(stepRatio, playing);

  if (isPfSense) {
    return (
      <ChromeBrowserFrame
        tabTitle="pfSense - System / Routing"
        faviconBg="#1B365D"
        faviconText="pf"
        url="https://10.10.10.1:4443/system_gateways.php"
      >
        <div className="flex h-full w-full flex-col bg-[#F3F4F6] text-slate-900 font-sans overflow-hidden">
          <div className="flex h-8 shrink-0 items-center justify-between bg-[#1B365D] px-3 text-white text-[9.5px] font-bold">
            <div className="flex items-center gap-3 min-w-0">
              <span className="font-black tracking-tight text-xs text-white">pfSense</span>
              <div className="flex items-center gap-3 text-blue-100 font-semibold">
                <span>System</span>
                <span>Interfaces</span>
                <span>Firewall</span>
                <span>Services</span>
                <span>VPN</span>
                <span>Status</span>
              </div>
            </div>
            <span className="rounded bg-emerald-500/20 border border-emerald-400/50 px-2 py-0.5 text-[8.5px] font-bold text-emerald-200">
              {step.statusBadgeAr}
            </span>
          </div>
          <div className="flex-1 p-2.5 overflow-hidden">
            <div className="rounded border border-slate-300 bg-white overflow-hidden shadow-xs">
              <div className="bg-[#2C5282] px-3 py-1 text-[10px] font-bold text-white">
                {step.breadcrumb} — {live.routerIdentity}
              </div>
              <div className="p-2 space-y-1.5">
                {step.tableRows && step.tableHeaders && (
                  <div className="border border-slate-200 rounded overflow-hidden">
                    <div
                      className="grid bg-slate-100 px-2 py-1 text-[9px] font-bold text-slate-700 border-b border-slate-200"
                      style={{
                        gridTemplateColumns: `repeat(${step.tableHeaders.length}, minmax(0, 1fr))`,
                      }}
                    >
                      {step.tableHeaders.map((h) => (
                        <div key={h}>{h}</div>
                      ))}
                    </div>
                    {step.tableRows.map((row) => (
                      <div
                        key={row.id}
                        data-focus-target={row.id}
                        className={`grid px-2 py-1.5 text-[9.5px] font-mono border-b last:border-b-0 ${getFocusRing(
                          step.focusTargetId === row.id,
                          isPressing
                        )}`}
                        style={{
                          gridTemplateColumns: `repeat(${step.tableHeaders!.length}, minmax(0, 1fr))`,
                        }}
                      >
                        {row.cols.map((c, idx) => (
                          <div key={`${row.id}-pf-${idx}`}>{c}</div>
                        ))}
                      </div>
                    ))}
                  </div>
                )}
                {(step.fields || []).map((f) => {
                  const focused = step.focusTargetId === f.id;
                  return (
                    <div
                      key={f.id}
                      data-focus-target={f.id}
                      className={`grid grid-cols-[135px_1fr] items-center gap-2 text-[9.5px] ${getFocusRing(
                        focused,
                        isPressing
                      )}`}
                    >
                      <span className="font-bold text-slate-700 text-right">{f.label}</span>
                      <span className="rounded border border-slate-300 bg-slate-50 px-2 py-0.5 font-mono">
                        {focused ? getTypedSlice(f.value, stepRatio, playing) : f.value}
                        {focused && typing && <BlinkingCaret />}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </ChromeBrowserFrame>
    );
  }

  return (
    <div dir="ltr" className="flex h-full w-full flex-col bg-[#0B0F17] text-slate-100 font-sans select-none overflow-hidden">
      <div className="flex h-8 shrink-0 items-center justify-between border-b border-red-900/50 bg-[#1B181C] px-3 text-[10px] font-bold">
        <div className="flex items-center gap-2 min-w-0">
          <span className="rounded bg-[#CF0A2C] px-1.5 py-0.5 text-[8.5px] font-black text-white">
            HUAWEI SmartAX
          </span>
          <span className="truncate font-mono text-slate-200">
            MA5600T / MA5800 — {step.windowTitle}
          </span>
        </div>
        <span className="rounded-full bg-emerald-500/20 border border-emerald-400/50 px-2 py-0.5 text-[8.5px] font-bold text-emerald-300 shrink-0">
          Optical: {rxDbm} dBm Online
        </span>
      </div>
      <div className="flex items-center gap-1.5 border-b border-slate-800 bg-slate-950 px-3 py-1 text-[8.5px] font-mono overflow-hidden">
        {['dba-profile', 'ont-lineprofile', 'ont-srvprofile', 'autofind', 'service-port'].map((p) => (
          <span
            key={p}
            className="rounded border border-emerald-500/40 bg-emerald-500/10 px-1.5 py-0.5 text-emerald-300 shrink-0"
          >
            {p}
          </span>
        ))}
      </div>
      <div className="flex-1 min-h-0 p-2.5 flex flex-col gap-2 overflow-hidden">
        {step.terminalLines && (
          <div
            data-focus-target="term-line"
            className={`rounded border border-slate-700 bg-black p-2.5 font-mono text-[9.5px] text-emerald-300 leading-relaxed ${getFocusRing(
              step.focusTargetId === 'term-line',
              isPressing
            )}`}
          >
            {step.terminalLines.map((line, i) => (
              <div key={`olt-${i}`} className="truncate">
                {i === 0 ? getTypedSlice(line, stepRatio, playing) : line}
                {i === 0 && typing && <BlinkingCaret />}
              </div>
            ))}
          </div>
        )}
        {step.tableRows && step.tableHeaders && (
          <div className="rounded border border-slate-700 bg-slate-950 overflow-hidden">
            <div
              className="grid bg-slate-800 px-2 py-1 text-[9px] font-bold text-slate-300 border-b border-slate-700"
              style={{ gridTemplateColumns: `repeat(${step.tableHeaders.length}, minmax(0, 1fr))` }}
            >
              {step.tableHeaders.map((h) => (
                <div key={h}>{h}</div>
              ))}
            </div>
            {step.tableRows.map((row) => (
              <div
                key={row.id}
                data-focus-target={row.id}
                className={`grid px-2 py-1.5 text-[9.5px] font-mono border-b border-slate-800 last:border-b-0 ${getFocusRing(
                  step.focusTargetId === row.id,
                  isPressing
                )}`}
                style={{ gridTemplateColumns: `repeat(${step.tableHeaders!.length}, minmax(0, 1fr))` }}
              >
                {row.cols.map((c, idx) => (
                  <div key={`${row.id}-o${idx}`} className="truncate">
                    {c}
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}
        {step.fields && step.fields.length > 0 && (
          <div className="space-y-1">
            {step.fields.map((f) => (
              <div
                key={f.id}
                data-focus-target={f.id}
                className={`flex items-center justify-between rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-[9.5px] ${getFocusRing(
                  step.focusTargetId === f.id,
                  isPressing
                )}`}
              >
                <span className="text-slate-300 font-bold">{f.label}</span>
                <span className="font-mono text-emerald-300 font-bold">{f.value}</span>
              </div>
            ))}
          </div>
        )}
        {meter && (
          <div
            data-focus-target="signal_meter"
            className={`rounded-lg border border-emerald-700/60 bg-slate-950 p-2.5 space-y-1.5 ${getFocusRing(
              step.focusTargetId === 'signal_meter',
              isPressing
            )}`}
          >
            <div className="flex justify-between text-[9.5px]">
              <span className="font-bold text-teal-200">{meter.label}</span>
              <span className="font-mono text-emerald-300">{rxDbm} dBm Active 🟢</span>
            </div>
            <div className="h-3 rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-teal-500 to-emerald-400"
                style={{
                  width: `${Math.max(15, Math.min(100, Math.round(((rxDbm + 35) / 22) * 100)))}%`,
                }}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 5. SHABAN CLOUD RADIUS (IN CHROME) & CISCO IOS                             */
/* -------------------------------------------------------------------------- */

export function ShabanCloudOfficialScreen({
  theme,
  tutorialId,
  step,
  stepRatio,
  playing,
  isPressing = false,
  live,
}: FirmwareCloneProps) {
  const isVouchers = tutorialId === 'radius_vouchers_designer';
  const isCisco = theme === 'cisco';
  const typing = isTypingActive(stepRatio, playing);

  const inner = (
    <div
      dir={isCisco ? 'ltr' : 'rtl'}
      className={`flex h-full w-full flex-col select-none overflow-hidden ${
        isCisco ? 'bg-[#07111F] text-slate-100 font-mono' : 'bg-[#F8FAFC] text-slate-900 font-sans'
      }`}
    >
      <div
        className={`flex h-8 shrink-0 items-center justify-between border-b px-3 text-[10.5px] font-bold ${
          isCisco
            ? 'border-blue-800 bg-[#0D223D] text-cyan-200'
            : 'border-slate-200 bg-white text-slate-900'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          {isCisco ? (
            <Cpu className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
          ) : (
            <Radio className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
          )}
          <span className="truncate">{resolveDynamicText(step.windowTitle, live)}</span>
        </div>
        <span
          className={`rounded-full border px-2 py-0.5 text-[9px] font-bold shrink-0 ${
            isCisco
              ? 'border-cyan-500/50 bg-cyan-500/15 text-cyan-200'
              : 'border-emerald-300 bg-emerald-50 text-emerald-700'
          }`}
        >
          {live.vpnConnected ? `VPN ${live.serverIp} 🟢` : step.statusBadgeAr}
        </span>
      </div>

      <div className="flex flex-1 min-h-0">
        <div
          className={`flex w-32 shrink-0 flex-col gap-1 border-e p-2 text-[9.5px] font-bold ${
            isCisco
              ? 'border-slate-800 bg-slate-950 text-slate-300'
              : 'border-slate-200 bg-slate-50 text-slate-700'
          }`}
        >
          {step.sidebarItems.map((item, i) => (
            <div
              key={item}
              className={`rounded-lg px-2 py-1.5 truncate ${
                i === step.activeSidebarIndex
                  ? isCisco
                    ? 'bg-cyan-600 text-white'
                    : 'bg-sky-600 text-white shadow-xs'
                  : 'opacity-80'
              }`}
            >
              {item}
            </div>
          ))}
        </div>

        <div className="flex-1 min-w-0 p-2.5 flex flex-col justify-between gap-1.5 overflow-hidden">
          <div className="space-y-1.5 overflow-hidden">
            {isVouchers && (
              <div className="grid grid-cols-2 gap-2">
                {['SHB-884921', 'SHB-553109'].map((code) => (
                  <div
                    key={code}
                    className="rounded-lg border border-sky-200 bg-white p-1.5 flex items-center justify-between shadow-2xs"
                  >
                    <div className="space-y-0.5 text-[9px]">
                      <p className="font-extrabold text-sky-700">VIP-10GB-5M</p>
                      <p className="font-mono font-bold text-slate-900">{code}</p>
                      <p className="text-slate-500">30 يوم · 2.50$</p>
                    </div>
                    <div className="h-8 w-8 rounded border border-slate-300 bg-[repeating-linear-gradient(45deg,#0f172a_0,#0f172a_2px,#fff_2px,#fff_4px)] shrink-0" />
                  </div>
                ))}
              </div>
            )}

            {step.fields && step.fields.length > 0 && (
              <div className="space-y-1">
                {step.fields.map((f) => {
                  const focused = step.focusTargetId === f.id;
                  const val = resolveDynamicText(f.value, live);
                  const shown = focused ? getTypedSlice(val, stepRatio, playing) : val;
                  return (
                    <div
                      key={f.id}
                      data-focus-target={f.id}
                      className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-[10px] ${
                        isCisco
                          ? 'border-slate-700 bg-slate-900 text-cyan-100'
                          : 'border-slate-200 bg-white text-slate-900 shadow-2xs'
                      } ${getFocusRing(focused, isPressing)}`}
                    >
                      <span className="font-bold opacity-80 truncate">{f.label}</span>
                      <span className="font-mono font-extrabold truncate">
                        {shown}
                        {focused && typing && <BlinkingCaret />}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            {step.tableHeaders && step.tableRows && (
              <div
                className={`rounded-lg border overflow-hidden ${
                  isCisco ? 'border-slate-700 bg-slate-950' : 'border-slate-200 bg-white'
                }`}
              >
                <div
                  className={`grid px-2.5 py-1.5 text-[9.5px] font-bold border-b ${
                    isCisco
                      ? 'border-slate-700 bg-slate-900 text-slate-300'
                      : 'border-slate-200 bg-slate-100 text-slate-700'
                  }`}
                  style={{
                    gridTemplateColumns: `repeat(${step.tableHeaders.length}, minmax(0, 1fr))`,
                  }}
                >
                  {step.tableHeaders.map((h) => (
                    <div key={h} className="truncate">
                      {h}
                    </div>
                  ))}
                </div>
                {step.tableRows.map((row) => (
                  <div
                    key={row.id}
                    data-focus-target={row.id}
                    className={`grid px-2.5 py-1.5 text-[10px] font-semibold border-b last:border-b-0 ${
                      isCisco ? 'border-slate-800' : 'border-slate-100'
                    } ${getFocusRing(step.focusTargetId === row.id, isPressing)}`}
                    style={{
                      gridTemplateColumns: `repeat(${step.tableHeaders!.length}, minmax(0, 1fr))`,
                    }}
                  >
                    {row.cols.map((c, idx) => (
                      <div key={`${row.id}-sc${idx}`} className="truncate font-mono">
                        {resolveDynamicText(c, live)}
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            )}

            {step.terminalLines && (
              <div
                data-focus-target="term-line"
                className={`rounded-lg border border-slate-700 bg-black p-2.5 font-mono text-[10px] text-emerald-300 leading-relaxed ${getFocusRing(
                  step.focusTargetId === 'term-line',
                  isPressing
                )}`}
              >
                {step.terminalLines.map((line, i) => (
                  <div key={`sc-t${i}`} className="truncate">
                    {i === 0 ? getTypedSlice(line, stepRatio, playing) : line}
                    {i === 0 && typing && <BlinkingCaret />}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between border-t border-slate-200/40 pt-1.5 text-[9.5px]">
            <span className="inline-flex items-center gap-1 opacity-70 font-mono">
              <Activity className="h-3 w-3" />
              {live.routerIdentity} · {live.interfaces[0] || 'WAN1'}
            </span>
            {step.actionButtonText && (
              <div
                data-focus-target="btn-action"
                className={`rounded-lg bg-emerald-600 px-3.5 py-1 text-[10px] font-extrabold text-white shadow ${getFocusRing(
                  step.focusTargetId === 'btn-action',
                  isPressing
                )}`}
              >
                {step.actionButtonText}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  if (isCisco) return inner;
  return (
    <ChromeBrowserFrame
      tabTitle="Shaban MikroCore - Cloud Panel"
      faviconBg="#059669"
      faviconText="S"
      url={`https://mikrocore.app/${tutorialId}`}
    >
      {inner}
    </ChromeBrowserFrame>
  );
}

/* -------------------------------------------------------------------------- */
/* DISPATCHER                                                                 */
/* -------------------------------------------------------------------------- */

export function AuthenticFirmwareClone(props: FirmwareCloneProps) {
  const winLower = props.step.windowTitle.toLowerCase();
  const isWinbox =
    winLower.includes('winbox') ||
    (props.theme === 'winbox' && !winLower.includes('shaban mikrocore'));
  const isMimosa = props.theme === 'mimosa' && !winLower.includes('winbox');
  const isUbiquiti = props.theme === 'ubiquiti';
  const isOltOrFtth =
    props.theme === 'ftth' || props.theme === 'pfsense' || props.theme === 'huawei';

  if (isWinbox) return <WinBox4OfficialScreen {...props} />;
  if (isMimosa) return <MimosaOfficialScreen {...props} />;
  if (isUbiquiti) return <AirOs8OfficialScreen {...props} />;
  if (isOltOrFtth) return <OltAndNetCloneScreen {...props} />;
  return <ShabanCloudOfficialScreen {...props} />;
}
