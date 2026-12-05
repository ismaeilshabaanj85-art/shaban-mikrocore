import React, { useEffect, useState } from 'react';
import {
  Cable,
  HardDrive,
  Radio,
  Router as RouterIcon,
  Shield,
  Sparkles,
  Wifi,
} from 'lucide-react';
import { AppMode, Language, RouterProfile } from '../../types/mikrocore';
import {
  SHABAN_CENTRAL_SERVER_IP,
  SHABAN_DEFAULT_RADIUS_SECRET,
  SHABAN_TR069_ACS_URL,
  generateHuaweiZteConfig,
  generatePfSenseCliConfig,
  generateUbiquitiAirMaxConfig,
  generateUbiquitiEdgeCli,
} from '../../engine/multiVendorEngine';
import { CodeTerminalBox } from '../CodeTerminalBox';
import { VisualNetworkLab } from '../VisualNetworkLab';

export type MultiVendorWorkspaceKind = 'ubiquiti' | 'pfsense' | 'huawei_zte';
export type MultiVendorTabIntent = 'primary' | 'secondary' | 'visual_lab';

interface MultiVendorWorkspaceModuleProps {
  vendor: MultiVendorWorkspaceKind;
  lang: Language;
  mode: AppMode;
  activeRouter: RouterProfile;
  tenantUuid: string;
  initialTab?: MultiVendorTabIntent;
  hideHeader?: boolean;
  onTabChange?: (tab: MultiVendorTabIntent) => void;
  onSaveToVault: (name: string, content: string, type: 'rsc' | 'backup') => void;
}

export const MultiVendorWorkspaceModule: React.FC<MultiVendorWorkspaceModuleProps> = ({
  vendor,
  lang,
  mode,
  activeRouter,
  initialTab = 'primary',
  hideHeader = false,
  onTabChange,
  onSaveToVault,
}) => {
  const isAr = lang === 'ar';

  // Shared tabs
  const [ubntTab, setUbntTab] = useState<'edgeos' | 'airmax' | 'visual_lab'>(
    initialTab === 'visual_lab' ? 'visual_lab' : initialTab === 'secondary' ? 'airmax' : 'edgeos'
  );
  const [pfTab, setPfTab] = useState<'gateway' | 'firewall' | 'visual_lab'>(
    initialTab === 'visual_lab' ? 'visual_lab' : initialTab === 'secondary' ? 'firewall' : 'gateway'
  );
  const [hwTab, setHwTab] = useState<'config' | 'profiles' | 'visual_lab'>(
    initialTab === 'visual_lab' ? 'visual_lab' : initialTab === 'secondary' ? 'profiles' : 'config'
  );

  useEffect(() => {
    setUbntTab(
      initialTab === 'visual_lab' ? 'visual_lab' : initialTab === 'secondary' ? 'airmax' : 'edgeos'
    );
    setPfTab(
      initialTab === 'visual_lab' ? 'visual_lab' : initialTab === 'secondary' ? 'firewall' : 'gateway'
    );
    setHwTab(
      initialTab === 'visual_lab' ? 'visual_lab' : initialTab === 'secondary' ? 'profiles' : 'config'
    );
  }, [vendor, initialTab]);

  // Ubiquiti EdgeOS state
  const [edgeHostname, setEdgeHostname] = useState('Shaban-EdgeRouter');
  const [edgeWan1, setEdgeWan1] = useState('eth0');
  const [edgeGw1, setEdgeGw1] = useState('192.168.100.1');
  const [edgeWan2, setEdgeWan2] = useState('eth1');
  const [edgeGw2, setEdgeGw2] = useState('192.168.200.1');
  const [edgeMultiWan, setEdgeMultiWan] = useState(true);
  const [edgeLanIf, setEdgeLanIf] = useState('eth2');
  const [edgeLanCidr, setEdgeLanCidr] = useState('192.168.50.1/24');
  const [edgeRadius, setEdgeRadius] = useState(true);
  const [edgeSecret, setEdgeSecret] = useState(SHABAN_DEFAULT_RADIUS_SECRET);
  const [edgeTr069, setEdgeTr069] = useState(true);

  // Ubiquiti AirMAX state
  const [airDevice, setAirDevice] = useState('Rocket5AC-Sector');
  const [airMode, setAirMode] = useState<'ap_ptp' | 'station_ptp'>('ap_ptp');
  const [airSsid, setAirSsid] = useState('Shaban-PtP-Link1');
  const [airKey, setAirKey] = useState('ShabanAirMax@2026');
  const [airFreq, setAirFreq] = useState(5500);
  const [airWidth, setAirWidth] = useState(40);
  const [airMgmtIp, setAirMgmtIp] = useState('10.20.0.11');

  // pfSense / OPNsense state
  const [pfVariant, setPfVariant] = useState<'pfsense' | 'opnsense'>('pfsense');
  const [pfHost, setPfHost] = useState('shaban-gateway');
  const [pfWan1, setPfWan1] = useState('igb0');
  const [pfGw1, setPfGw1] = useState('192.168.100.1');
  const [pfWan2, setPfWan2] = useState('igb1');
  const [pfGw2, setPfGw2] = useState('192.168.200.1');
  const [pfLan, setPfLan] = useState('igb2');
  const [pfLanIp, setPfLanIp] = useState('192.168.10.1/24');
  const [pfMultiWan, setPfMultiWan] = useState(true);
  const [pfCaptiveRadius, setPfCaptiveRadius] = useState(true);
  const [pfSecret, setPfSecret] = useState(SHABAN_DEFAULT_RADIUS_SECRET);
  const [pfL2tp, setPfL2tp] = useState(true);

  // Huawei / ZTE state
  const [hwModel, setHwModel] = useState<'huawei_olt' | 'zte_olt' | 'huawei_bras'>('huawei_olt');
  const [hwSlotPort, setHwSlotPort] = useState('0/1/0');
  const [hwVlan, setHwVlan] = useState(110);
  const [hwDba, setHwDba] = useState(100);
  const [hwSn, setHwSn] = useState('485754431234ABCD');
  const [hwSecret, setHwSecret] = useState(SHABAN_DEFAULT_RADIUS_SECRET);
  const [hwPool, setHwPool] = useState('10.60.0.1/16');
  const [hwDbaType, setHwDbaType] = useState<'type1_fixed' | 'type3_assured' | 'type4_max'>('type4_max');
  const [hwDbaProfileId, setHwDbaProfileId] = useState(10);
  const [hwLineProfileId, setHwLineProfileId] = useState(11);
  const [hwSrvProfileId, setHwSrvProfileId] = useState(12);
  const [hwTcontId, setHwTcontId] = useState(1);
  const [hwGemPortId, setHwGemPortId] = useState(1);

  if (vendor === 'ubiquiti') {
    const edgeCli = generateUbiquitiEdgeCli({
      hostname: edgeHostname,
      wan1Interface: edgeWan1,
      wan1Gateway: edgeGw1,
      wan2Interface: edgeWan2,
      wan2Gateway: edgeGw2,
      enableMultiWan: edgeMultiWan,
      lanInterface: edgeLanIf,
      lanCidr: edgeLanCidr,
      dhcpStart: `${edgeLanCidr.split('/')[0].split('.').slice(0, 3).join('.')}.10`,
      dhcpEnd: `${edgeLanCidr.split('/')[0].split('.').slice(0, 3).join('.')}.250`,
      enableRadius: edgeRadius,
      radiusSecret: edgeSecret,
      enableTr069Option43: edgeTr069,
    });

    const airCfg = generateUbiquitiAirMaxConfig({
      deviceName: airDevice,
      mode: airMode,
      ssid: airSsid,
      wpaKey: airKey,
      freqMhz: airFreq,
      channelWidthMhz: airWidth,
      mgmtIp: airMgmtIp,
    });

    return (
      <div className="space-y-6" data-testid="workspace-ubiquiti">
        <div className="noc-glass rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-blue-400/35 bg-blue-500/15 text-blue-300">
                <Radio className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-xl font-extrabold text-white">
                  {isAr
                    ? 'قسم Ubiquiti (EdgeOS / UniFi / AirMAX Pro)'
                    : 'Ubiquiti Enterprise Suite (EdgeOS / UniFi / AirMAX)'}
                </h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  {isAr
                    ? `برمجة راوترات EdgeRouter، جسور AirMAX PtP، ربط Cloud RADIUS (${SHABAN_CENTRAL_SERVER_IP})، والمحاكي البصري.`
                    : `EdgeRouter multi-WAN CLI, AirMAX PtP profiles, Cloud RADIUS (${SHABAN_CENTRAL_SERVER_IP}), and Visual Packet Tracer Lab.`}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {[
                {
                  id: 'edgeos' as const,
                  labelAr: 'راوتر EdgeOS / UniFi',
                  labelEn: 'EdgeOS Multi-WAN & RADIUS',
                  icon: <RouterIcon className="h-3.5 w-3.5" />,
                },
                {
                  id: 'airmax' as const,
                  labelAr: 'أطباق AirMAX PtP',
                  labelEn: 'AirMAX PtP / UniFi',
                  icon: <Wifi className="h-3.5 w-3.5" />,
                },
                {
                  id: 'visual_lab' as const,
                  labelAr: 'المحاكي البصري التفاعلي (Visual Lab)',
                  labelEn: 'Interactive Visual Lab',
                  icon: <Sparkles className="h-3.5 w-3.5" />,
                },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setUbntTab(t.id);
                    onTabChange?.(
                      t.id === 'visual_lab' ? 'visual_lab' : t.id === 'airmax' ? 'secondary' : 'primary'
                    );
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold cursor-pointer whitespace-nowrap ${
                    ubntTab === t.id
                      ? 'border-blue-400 bg-blue-500/20 text-blue-100'
                      : 'border-slate-700 bg-[#0B142B] text-slate-300 hover:border-blue-400/40'
                  }`}
                >
                  {t.icon}
                  <span>{isAr ? t.labelAr : t.labelEn}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {ubntTab === 'edgeos' && (
          <div className="space-y-5">
            <div className="noc-glass rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 text-xs">
              <div>
                <label className="mb-1 block text-[11px] text-slate-400">Hostname</label>
                <input
                  type="text"
                  dir="ltr"
                  value={edgeHostname}
                  onChange={(e) => setEdgeHostname(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-[#050A18] px-3 py-2 font-mono text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-slate-400">WAN1 Interface / GW</label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    dir="ltr"
                    value={edgeWan1}
                    onChange={(e) => setEdgeWan1(e.target.value)}
                    className="w-20 rounded-xl border border-slate-700 bg-[#050A18] px-2.5 py-2 font-mono text-white"
                  />
                  <input
                    type="text"
                    dir="ltr"
                    value={edgeGw1}
                    onChange={(e) => setEdgeGw1(e.target.value)}
                    className="flex-1 rounded-xl border border-slate-700 bg-[#050A18] px-2.5 py-2 font-mono text-cyan-200"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-slate-400">WAN2 Interface / GW</label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    dir="ltr"
                    value={edgeWan2}
                    onChange={(e) => setEdgeWan2(e.target.value)}
                    className="w-20 rounded-xl border border-slate-700 bg-[#050A18] px-2.5 py-2 font-mono text-white"
                  />
                  <input
                    type="text"
                    dir="ltr"
                    value={edgeGw2}
                    onChange={(e) => setEdgeGw2(e.target.value)}
                    className="flex-1 rounded-xl border border-slate-700 bg-[#050A18] px-2.5 py-2 font-mono text-cyan-200"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-slate-400">LAN Interface / CIDR</label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    dir="ltr"
                    value={edgeLanIf}
                    onChange={(e) => setEdgeLanIf(e.target.value)}
                    className="w-20 rounded-xl border border-slate-700 bg-[#050A18] px-2.5 py-2 font-mono text-white"
                  />
                  <input
                    type="text"
                    dir="ltr"
                    value={edgeLanCidr}
                    onChange={(e) => setEdgeLanCidr(e.target.value)}
                    className="flex-1 rounded-xl border border-slate-700 bg-[#050A18] px-2.5 py-2 font-mono text-emerald-200"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[11px] text-slate-400">RADIUS Shared Secret</label>
                <input
                  type="text"
                  dir="ltr"
                  value={edgeSecret}
                  onChange={(e) => setEdgeSecret(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-[#050A18] px-3 py-2 font-mono text-indigo-200"
                />
              </div>

              <div className="sm:col-span-3 flex flex-wrap items-center gap-4 pt-4">
                <label className="flex items-center gap-2 font-bold text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={edgeMultiWan}
                    onChange={(e) => setEdgeMultiWan(e.target.checked)}
                    className="accent-blue-400"
                  />
                  <span>{isAr ? 'دمج خطين Multi-WAN Load Balance' : 'Multi-WAN Load Balancing'}</span>
                </label>
                <label className="flex items-center gap-2 font-bold text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={edgeRadius}
                    onChange={(e) => setEdgeRadius(e.target.checked)}
                    className="accent-indigo-400"
                  />
                  <span>{isAr ? `ربط Cloud RADIUS (${SHABAN_CENTRAL_SERVER_IP})` : 'Cloud RADIUS Auth'}</span>
                </label>
                <label className="flex items-center gap-2 font-bold text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={edgeTr069}
                    onChange={(e) => setEdgeTr069(e.target.checked)}
                    className="accent-emerald-400"
                  />
                  <span>{isAr ? 'حساب TR-069 Option 43 تلقائي' : 'TR-069 DHCP Option 43'}</span>
                </label>
              </div>
            </div>

            <CodeTerminalBox
              title={isAr ? `أوامر EdgeOS الكاملة (${edgeHostname})` : `Ubiquiti EdgeOS CLI (${edgeHostname})`}
              code={edgeCli}
              filename={`${edgeHostname}_edgeos.txt`}
              lang={lang}
              mode={mode}
              activeRouter={activeRouter}
              syntax="cisco"
              onSaveToVault={onSaveToVault}
              showRestApply={false}
            />
          </div>
        )}

        {ubntTab === 'airmax' && (
          <div className="space-y-5">
            <div className="noc-glass rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 text-xs">
              <div>
                <label className="mb-1 block text-[11px] text-slate-400">Device Identity</label>
                <input
                  type="text"
                  dir="ltr"
                  value={airDevice}
                  onChange={(e) => setAirDevice(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-[#050A18] px-3 py-2 font-mono text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-slate-400">Wireless Mode</label>
                <select
                  value={airMode}
                  onChange={(e) => setAirMode(e.target.value as 'ap_ptp' | 'station_ptp')}
                  className="w-full rounded-xl border border-slate-700 bg-[#050A18] px-3 py-2 text-white"
                >
                  <option value="ap_ptp">Access Point PtP / PTMP</option>
                  <option value="station_ptp">Station Bridge (WDS)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-slate-400">SSID</label>
                <input
                  type="text"
                  dir="ltr"
                  value={airSsid}
                  onChange={(e) => setAirSsid(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-[#050A18] px-3 py-2 font-mono text-cyan-200"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-slate-400">WPA2 Key</label>
                <input
                  type="text"
                  dir="ltr"
                  value={airKey}
                  onChange={(e) => setAirKey(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-[#050A18] px-3 py-2 font-mono text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-slate-400">Frequency (MHz)</label>
                <input
                  type="number"
                  value={airFreq}
                  onChange={(e) => setAirFreq(Number(e.target.value) || 5500)}
                  className="w-full rounded-xl border border-slate-700 bg-[#050A18] px-3 py-2 font-mono text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-slate-400">Channel Width (MHz)</label>
                <select
                  value={airWidth}
                  onChange={(e) => setAirWidth(Number(e.target.value) || 40)}
                  className="w-full rounded-xl border border-slate-700 bg-[#050A18] px-3 py-2 font-mono text-white"
                >
                  {[20, 40, 80].map((w) => (
                    <option key={w} value={w}>
                      {w} MHz
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-slate-400">Management IP</label>
                <input
                  type="text"
                  dir="ltr"
                  value={airMgmtIp}
                  onChange={(e) => setAirMgmtIp(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-[#050A18] px-3 py-2 font-mono text-emerald-200"
                />
              </div>
            </div>

            <CodeTerminalBox
              title={isAr ? `إعدادات airOS 8 / AirMAX (${airDevice})` : `Ubiquiti airOS Profile (${airDevice})`}
              code={airCfg}
              filename={`${airDevice}_airos.cfg`}
              lang={lang}
              mode={mode}
              activeRouter={activeRouter}
              syntax="cisco"
              onSaveToVault={onSaveToVault}
              showRestApply={false}
            />
          </div>
        )}

        {ubntTab === 'visual_lab' && (
          <VisualNetworkLab
            lang={lang}
            vendor="ubiquiti"
            titleAr="المحاكي البصري لمختبر Ubiquiti (EdgeRouter + AirMAX PtP)"
            titleEn="Ubiquiti Visual Packet Tracer Lab"
          />
        )}
      </div>
    );
  }

  if (vendor === 'pfsense') {
    const pfCli = generatePfSenseCliConfig({
      variant: pfVariant,
      hostname: pfHost,
      wan1If: pfWan1,
      wan1Gateway: pfGw1,
      wan2If: pfWan2,
      wan2Gateway: pfGw2,
      lanIf: pfLan,
      lanIp: pfLanIp,
      enableMultiWan: pfMultiWan,
      enableCaptiveRadius: pfCaptiveRadius,
      radiusSecret: pfSecret,
      enableL2tpVpn: pfL2tp,
    });

    return (
      <div className="space-y-6" data-testid="workspace-pfsense">
        <div className="noc-glass rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-teal-400/35 bg-teal-500/15 text-teal-300">
                <Shield className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-xl font-extrabold text-white">
                  {isAr ? 'قسم pfSense / OPNsense Enterprise' : 'pfSense / OPNsense Enterprise'}
                </h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  {isAr
                    ? `بناء بوابات Gateway Group لدمج الخطوط، Outbound NAT، وربط Cloud RADIUS (${SHABAN_CENTRAL_SERVER_IP}) والمحاكي البصري.`
                    : `Multi-WAN Gateway Groups, PF NAT, Cloud RADIUS (${SHABAN_CENTRAL_SERVER_IP}) & Visual Packet Tracer Lab.`}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {[
                {
                  id: 'gateway' as const,
                  labelAr: 'سيرفر التوزيع والـ Multi-WAN',
                  labelEn: 'Multi-WAN Gateway Group',
                  icon: <RouterIcon className="h-3.5 w-3.5" />,
                },
                {
                  id: 'firewall' as const,
                  labelAr: 'الجدار الناري (PF Firewall)',
                  labelEn: 'PF Firewall Rules',
                  icon: <Shield className="h-3.5 w-3.5" />,
                },
                {
                  id: 'visual_lab' as const,
                  labelAr: 'المحاكي البصري التفاعلي (Visual Lab)',
                  labelEn: 'Interactive Visual Lab',
                  icon: <Sparkles className="h-3.5 w-3.5" />,
                },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setPfTab(t.id);
                    onTabChange?.(
                      t.id === 'visual_lab' ? 'visual_lab' : t.id === 'firewall' ? 'secondary' : 'primary'
                    );
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold cursor-pointer whitespace-nowrap ${
                    pfTab === t.id
                      ? 'border-teal-400 bg-teal-500/20 text-teal-100'
                      : 'border-slate-700 bg-[#0B142B] text-slate-300 hover:border-teal-400/40'
                  }`}
                >
                  {t.icon}
                  <span>{isAr ? t.labelAr : t.labelEn}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {pfTab === 'firewall' && (
          <div className="space-y-5">
            <div className="noc-glass rounded-2xl p-5 space-y-3 text-xs">
              <h3 className="text-sm font-extrabold text-teal-300">
                {isAr
                  ? 'قواعد الجدار الناري المتقدمة (PF Anti-Flood, RADIUS 1812/3799, TR-069 & Block P2P)'
                  : 'Enterprise PF Firewall Hardening & Service Allow Rules'}
              </h3>
              <p className="text-slate-400 leading-relaxed">
                {isAr
                  ? `يولّد قواعد PF Packet Filter لحماية السيرفر من SYN Flood وهجمات Netcut، وفتح منافذ Cloud RADIUS (${SHABAN_CENTRAL_SERVER_IP}:1812/1813/3799) و TR-069 ACS (7547).`
                  : `Generates PF Packet Filter rules to mitigate SYN floods, isolate LAN clients, and allow Cloud RADIUS (${SHABAN_CENTRAL_SERVER_IP}) + TR-069 ACS (7547).`}
              </p>
            </div>
            <CodeTerminalBox
              title={isAr ? `قواعد الجدار الناري PF (${pfHost})` : `PF Firewall Hardening (${pfHost})`}
              code={[
                `# === Shaban MikroCore · ${pfVariant.toUpperCase()} PF Firewall Rules ===`,
                `set skip on lo0`,
                `scrub in all fragment reassemble max-mss 1360`,
                `table <shaban_cloud> const { ${SHABAN_CENTRAL_SERVER_IP} }`,
                `block in quick proto tcp flags FUP/FUP`,
                `block in quick proto tcp flags SF/SF`,
                `pass out quick on { ${pfWan1} ${pfWan2} } proto { udp tcp } to <shaban_cloud> port { 1812 1813 3799 7547 1701 } keep state`,
                `pass in on ${pfLan} inet from ${pfLanIp} to any keep state (max-src-conn 250, max-src-conn-rate 45/5)`,
              ].join('\n')}
              filename={`${pfHost}_pf_firewall.conf`}
              lang={lang}
              mode={mode}
              activeRouter={activeRouter}
              syntax="cisco"
              onSaveToVault={onSaveToVault}
              showRestApply={false}
            />
          </div>
        )}

        {pfTab === 'gateway' && (
          <div className="space-y-5">
            <div className="noc-glass rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 text-xs">
              <div>
                <label className="mb-1 block text-[11px] text-slate-400">Platform</label>
                <select
                  value={pfVariant}
                  onChange={(e) => setPfVariant(e.target.value as 'pfsense' | 'opnsense')}
                  className="w-full rounded-xl border border-slate-700 bg-[#050A18] px-3 py-2 font-bold text-teal-200"
                >
                  <option value="pfsense">pfSense Plus / CE</option>
                  <option value="opnsense">OPNsense</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-slate-400">Hostname</label>
                <input
                  type="text"
                  dir="ltr"
                  value={pfHost}
                  onChange={(e) => setPfHost(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-[#050A18] px-3 py-2 font-mono text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-slate-400">WAN1 Interface / GW</label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    dir="ltr"
                    value={pfWan1}
                    onChange={(e) => setPfWan1(e.target.value)}
                    className="w-20 rounded-xl border border-slate-700 bg-[#050A18] px-2.5 py-2 font-mono text-white"
                  />
                  <input
                    type="text"
                    dir="ltr"
                    value={pfGw1}
                    onChange={(e) => setPfGw1(e.target.value)}
                    className="flex-1 rounded-xl border border-slate-700 bg-[#050A18] px-2.5 py-2 font-mono text-cyan-200"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-slate-400">WAN2 Interface / GW</label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    dir="ltr"
                    value={pfWan2}
                    onChange={(e) => setPfWan2(e.target.value)}
                    className="w-20 rounded-xl border border-slate-700 bg-[#050A18] px-2.5 py-2 font-mono text-white"
                  />
                  <input
                    type="text"
                    dir="ltr"
                    value={pfGw2}
                    onChange={(e) => setPfGw2(e.target.value)}
                    className="flex-1 rounded-xl border border-slate-700 bg-[#050A18] px-2.5 py-2 font-mono text-cyan-200"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-slate-400">LAN Interface / CIDR</label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    dir="ltr"
                    value={pfLan}
                    onChange={(e) => setPfLan(e.target.value)}
                    className="w-20 rounded-xl border border-slate-700 bg-[#050A18] px-2.5 py-2 font-mono text-white"
                  />
                  <input
                    type="text"
                    dir="ltr"
                    value={pfLanIp}
                    onChange={(e) => setPfLanIp(e.target.value)}
                    className="flex-1 rounded-xl border border-slate-700 bg-[#050A18] px-2.5 py-2 font-mono text-emerald-200"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-slate-400">RADIUS Secret</label>
                <input
                  type="text"
                  dir="ltr"
                  value={pfSecret}
                  onChange={(e) => setPfSecret(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-[#050A18] px-3 py-2 font-mono text-indigo-200"
                />
              </div>
              <div className="sm:col-span-2 flex flex-wrap items-center gap-4 pt-4">
                <label className="flex items-center gap-2 font-bold text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pfMultiWan}
                    onChange={(e) => setPfMultiWan(e.target.checked)}
                    className="accent-teal-400"
                  />
                  <span>Gateway Group Multi-WAN</span>
                </label>
                <label className="flex items-center gap-2 font-bold text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pfCaptiveRadius}
                    onChange={(e) => setPfCaptiveRadius(e.target.checked)}
                    className="accent-indigo-400"
                  />
                  <span>Cloud RADIUS Auth</span>
                </label>
                <label className="flex items-center gap-2 font-bold text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pfL2tp}
                    onChange={(e) => setPfL2tp(e.target.checked)}
                    className="accent-cyan-400"
                  />
                  <span>Allow TR-069 &amp; VPN Ports</span>
                </label>
              </div>
            </div>

            <CodeTerminalBox
              title={isAr ? `قواعد ${pfVariant.toUpperCase()} (${pfHost})` : `${pfVariant.toUpperCase()} Rules & CLI (${pfHost})`}
              code={pfCli}
              filename={`${pfHost}_${pfVariant}.conf`}
              lang={lang}
              mode={mode}
              activeRouter={activeRouter}
              syntax="cisco"
              onSaveToVault={onSaveToVault}
              showRestApply={false}
            />
          </div>
        )}

        {pfTab === 'visual_lab' && (
          <VisualNetworkLab
            lang={lang}
            vendor="pfsense"
            titleAr="المحاكي البصري لمختبر pfSense / OPNsense Multi-WAN"
            titleEn="pfSense / OPNsense Visual Packet Tracer Lab"
          />
        )}
      </div>
    );
  }

  // Huawei / ZTE OLT & BRAS
  const hwCli = generateHuaweiZteConfig({
    vendor: hwModel,
    slotPort: hwSlotPort,
    vlanId: hwVlan,
    dbaMaxMbps: hwDba,
    ontSn: hwSn,
    radiusSecret: hwSecret,
    pppoePoolCidr: hwPool,
  });

  const hwProfileCli =
    hwModel === 'zte_olt'
      ? [
          `# ZTE C320 / C600 GPON DBA, Line & Service Profiles`,
          `configure terminal`,
          `gpon`,
          ` profile tcont SHABAN-${hwDba}M ${
            hwDbaType === 'type1_fixed'
              ? `type 1 fixed ${hwDba * 1024}`
              : hwDbaType === 'type3_assured'
              ? `type 3 assured ${Math.round(hwDba * 512)} maximum ${hwDba * 1024}`
              : `type 4 maximum ${hwDba * 1024}`
          }`,
          ` profile traffic SHABAN-TF-${hwDba}M sir ${hwDba * 1024} pir ${hwDba * 1024}`,
          `exit`,
          `pon`,
          ` onu-profile gpon line SHABAN-LINE-${hwLineProfileId}`,
          `  tcont ${hwTcontId} name T1 profile SHABAN-${hwDba}M`,
          `  gemport ${hwGemPortId} name GEM1 unicast tcont ${hwTcontId}`,
          `  switchport-bind gemport ${hwGemPortId} vlan ${hwVlan}`,
          ` exit`,
          ` onu-profile gpon remote SHABAN-SRV-${hwSrvProfileId}`,
          `  service HSI gemport ${hwGemPortId} vlan ${hwVlan}`,
          ` exit`,
          `exit`,
        ].join('\n')
      : [
          `# Huawei MA5608T / MA5800 GPON DBA, Line & Service Profiles`,
          `system-view`,
          `dba-profile add profile-id ${hwDbaProfileId} profile-name "SHABAN_DBA_${hwDba}M" ${
            hwDbaType === 'type1_fixed'
              ? `type1 fix ${hwDba * 1024}`
              : hwDbaType === 'type3_assured'
              ? `type3 assure ${Math.round(hwDba * 512)} max ${hwDba * 1024}`
              : `type4 max ${hwDba * 1024}`
          }`,
          `ont-lineprofile gpon profile-id ${hwLineProfileId} profile-name "SHABAN_LINE_V${hwVlan}"`,
          ` tcont ${hwTcontId} dba-profile-id ${hwDbaProfileId}`,
          ` gem add ${hwGemPortId} eth tcont ${hwTcontId}`,
          ` gem mapping ${hwGemPortId} 0 vlan ${hwVlan}`,
          ` commit`,
          ` quit`,
          `ont-srvprofile gpon profile-id ${hwSrvProfileId} profile-name "SHABAN_SRV_V${hwVlan}"`,
          ` ont-port eth 4`,
          ` port vlan eth 1 translation ${hwVlan} user-vlan ${hwVlan}`,
          ` commit`,
          ` quit`,
        ].join('\n');

  return (
    <div className="space-y-6" data-testid="workspace-huawei-zte">
      {!hideHeader && (
        <div className="noc-glass rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-amber-400/35 bg-amber-500/15 text-amber-300">
                <HardDrive className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-xl font-extrabold text-white">
                  {isAr
                    ? 'قسم Huawei / ZTE (OLT & BRAS Pro)'
                    : 'Huawei / ZTE Enterprise (OLT & BRAS Pro)'}
                </h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  {isAr
                    ? `برمجة Huawei MA5608T/MA5800 و ZTE C320/C600 و BRAS NE40E مع ربط TR-069 (${SHABAN_TR069_ACS_URL}) و RADIUS (${SHABAN_CENTRAL_SERVER_IP}).`
                    : `Huawei MA5608T/MA5800 OLT, ZTE C320/C600, & Huawei BRAS with Cloud RADIUS & TR-069 ACS (${SHABAN_TR069_ACS_URL}).`}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {[
                {
                  id: 'config' as const,
                  labelAr: 'برمجة OLT / BRAS',
                  labelEn: 'OLT / BRAS Config',
                  icon: <Cable className="h-3.5 w-3.5" />,
                },
                {
                  id: 'profiles' as const,
                  labelAr: 'بروفايلات DBA/Line/Service',
                  labelEn: 'DBA / Line / Service Profiles',
                  icon: <HardDrive className="h-3.5 w-3.5" />,
                },
                {
                  id: 'visual_lab' as const,
                  labelAr: 'محاكي OLT التفاعلي (Visual Lab)',
                  labelEn: 'OLT Visual Lab',
                  icon: <Sparkles className="h-3.5 w-3.5" />,
                },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setHwTab(t.id);
                    onTabChange?.(
                      t.id === 'visual_lab' ? 'visual_lab' : t.id === 'profiles' ? 'secondary' : 'primary'
                    );
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold cursor-pointer whitespace-nowrap ${
                    hwTab === t.id
                      ? 'border-amber-400 bg-amber-500/20 text-amber-100'
                      : 'border-slate-700 bg-[#0B142B] text-slate-300 hover:border-amber-400/40'
                  }`}
                >
                  {t.icon}
                  <span>{isAr ? t.labelAr : t.labelEn}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {hwTab === 'config' && (
        <div className="space-y-5">
          <div className="noc-glass rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 text-xs">
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">
                {isAr ? 'نوع الجهاز والمنصة' : 'Device Platform'}
              </label>
              <select
                value={hwModel}
                onChange={(e) =>
                  setHwModel(e.target.value as 'huawei_olt' | 'zte_olt' | 'huawei_bras')
                }
                className="w-full rounded-xl border border-slate-700 bg-[#050A18] px-3 py-2 font-bold text-amber-200"
              >
                <option value="huawei_olt">Huawei MA5608T / MA5800 GPON OLT</option>
                <option value="zte_olt">ZTE C320 / C600 GPON OLT</option>
                <option value="huawei_bras">Huawei NE40E / ME60 BRAS</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">GPON Slot / Port</label>
              <input
                type="text"
                dir="ltr"
                value={hwSlotPort}
                onChange={(e) => setHwSlotPort(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-[#050A18] px-3 py-2 font-mono text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">Service VLAN</label>
              <input
                type="number"
                value={hwVlan}
                onChange={(e) => setHwVlan(Number(e.target.value) || 110)}
                className="w-full rounded-xl border border-slate-700 bg-[#050A18] px-3 py-2 font-mono text-cyan-200"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">DBA Speed Cap (Mbps)</label>
              <input
                type="number"
                value={hwDba}
                onChange={(e) => setHwDba(Number(e.target.value) || 100)}
                className="w-full rounded-xl border border-slate-700 bg-[#050A18] px-3 py-2 font-mono text-emerald-200"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">ONT Serial (SN)</label>
              <input
                type="text"
                dir="ltr"
                value={hwSn}
                onChange={(e) => setHwSn(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-[#050A18] px-3 py-2 font-mono text-amber-200"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">RADIUS Shared Secret</label>
              <input
                type="text"
                dir="ltr"
                value={hwSecret}
                onChange={(e) => setHwSecret(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-[#050A18] px-3 py-2 font-mono text-indigo-200"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">BRAS PPPoE Pool</label>
              <input
                type="text"
                dir="ltr"
                value={hwPool}
                onChange={(e) => setHwPool(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-[#050A18] px-3 py-2 font-mono text-white"
              />
            </div>
          </div>

          <CodeTerminalBox
            title={
              isAr
                ? `أوامر ${hwModel.toUpperCase()} (${hwSlotPort})`
                : `${hwModel.toUpperCase()} Production CLI`
            }
            code={hwCli}
            filename={`${hwModel}_config.cfg`}
            lang={lang}
            mode={mode}
            activeRouter={activeRouter}
            syntax="cisco"
            onSaveToVault={onSaveToVault}
            showRestApply={false}
          />
        </div>
      )}

      {hwTab === 'profiles' && (
        <div className="space-y-5">
          <div className="noc-glass rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 text-xs">
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">
                {isAr ? 'نوع منصة OLT' : 'OLT Platform'}
              </label>
              <select
                value={hwModel}
                onChange={(e) =>
                  setHwModel(e.target.value as 'huawei_olt' | 'zte_olt' | 'huawei_bras')
                }
                className="w-full rounded-xl border border-slate-700 bg-[#050A18] px-3 py-2 font-bold text-amber-200"
              >
                <option value="huawei_olt">Huawei MA5608T / MA5800</option>
                <option value="zte_olt">ZTE C320 / C600</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">
                {isAr ? 'نوع DBA Profile' : 'DBA Bandwidth Type'}
              </label>
              <select
                value={hwDbaType}
                onChange={(e) =>
                  setHwDbaType(e.target.value as 'type1_fixed' | 'type3_assured' | 'type4_max')
                }
                className="w-full rounded-xl border border-slate-700 bg-[#050A18] px-3 py-2 font-bold text-cyan-200"
              >
                <option value="type4_max">Type 4 (Best-Effort Max)</option>
                <option value="type3_assured">Type 3 (Assured + Max)</option>
                <option value="type1_fixed">Type 1 (Fixed Dedicated)</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">
                {isAr ? 'السرعة القصوى (Mbps)' : 'DBA Max Speed (Mbps)'}
              </label>
              <input
                type="number"
                value={hwDba}
                onChange={(e) => setHwDba(Math.max(10, Number(e.target.value) || 100))}
                className="w-full rounded-xl border border-slate-700 bg-[#050A18] px-3 py-2 font-mono text-emerald-200"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">DBA Profile ID</label>
              <input
                type="number"
                value={hwDbaProfileId}
                onChange={(e) => setHwDbaProfileId(Math.max(1, Number(e.target.value) || 10))}
                className="w-full rounded-xl border border-slate-700 bg-[#050A18] px-3 py-2 font-mono text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">Line / Service Profile ID</label>
              <div className="flex gap-2">
                <input
                  type="number"
                  value={hwLineProfileId}
                  onChange={(e) => setHwLineProfileId(Math.max(1, Number(e.target.value) || 11))}
                  className="w-1/2 rounded-xl border border-slate-700 bg-[#050A18] px-3 py-2 font-mono text-white"
                  title="Line Profile ID"
                />
                <input
                  type="number"
                  value={hwSrvProfileId}
                  onChange={(e) => setHwSrvProfileId(Math.max(1, Number(e.target.value) || 12))}
                  className="w-1/2 rounded-xl border border-slate-700 bg-[#050A18] px-3 py-2 font-mono text-white"
                  title="Service Profile ID"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">T-CONT / GEM Port / VLAN</label>
              <div className="flex gap-1.5">
                <input
                  type="number"
                  value={hwTcontId}
                  onChange={(e) => setHwTcontId(Math.max(1, Number(e.target.value) || 1))}
                  className="w-1/3 rounded-xl border border-slate-700 bg-[#050A18] px-2.5 py-2 font-mono text-white"
                  title="T-CONT ID"
                />
                <input
                  type="number"
                  value={hwGemPortId}
                  onChange={(e) => setHwGemPortId(Math.max(1, Number(e.target.value) || 1))}
                  className="w-1/3 rounded-xl border border-slate-700 bg-[#050A18] px-2.5 py-2 font-mono text-white"
                  title="GEM Port ID"
                />
                <input
                  type="number"
                  value={hwVlan}
                  onChange={(e) => setHwVlan(Math.max(1, Number(e.target.value) || 110))}
                  className="w-1/3 rounded-xl border border-slate-700 bg-[#050A18] px-2.5 py-2 font-mono text-cyan-200"
                  title="VLAN ID"
                />
              </div>
            </div>
          </div>

          <CodeTerminalBox
            title={isAr ? 'بروفايلات DBA و Line و Service الجاهزة' : 'GPON DBA / Line / Service Profiles CLI'}
            code={hwProfileCli}
            filename={`${hwModel}_profiles.cfg`}
            lang={lang}
            mode={mode}
            activeRouter={activeRouter}
            syntax="cisco"
            onSaveToVault={onSaveToVault}
            showRestApply={false}
          />
        </div>
      )}

      {hwTab === 'visual_lab' && (
        <VisualNetworkLab
          lang={lang}
          vendor="huawei_zte"
          titleAr="المحاكي البصري لمختبر الفايبر (OLT + Splitter + ONU + BRAS)"
          titleEn="Huawei / ZTE FTTH Visual Packet Tracer Lab"
        />
      )}
    </div>
  );
};
