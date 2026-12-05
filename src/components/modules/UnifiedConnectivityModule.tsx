import React, { useEffect, useState } from 'react';
import {
  Cloud,
  ExternalLink,
  Globe,
  KeyRound,
  Lock,
  PlugZap,
  Router as RouterIcon,
  ShieldCheck,
} from 'lucide-react';
import {
  AppMode,
  DailyTrafficSample,
  Language,
  RouterProfile,
  RouterPublicInfo,
  SessionUser,
} from '../../types/mikrocore';
import {
  SHABAN_CENTRAL_SERVER_IP,
  SHABAN_TR069_ACS_URL,
} from '../../engine/multiVendorEngine';
import {
  RouterCloudInventory,
  RouterCloudTelemetry,
  cloudSendRouterCommand,
  ensureCpeProxyNatRuleOnce,
  openCustomerRouterPortal,
} from '../../utils/firebaseCloud';
import { MikroTikEnterpriseModules } from './MikroTikEnterpriseModules';
import { ServerConnectionModule } from './ServerConnectionModule';

export type UnifiedConnectivitySubTab = 'cloud_agent' | 'vpn_tunnel' | 'cpe_portal';

interface UnifiedConnectivityModuleProps {
  lang: Language;
  mode: AppMode;
  user: SessionUser;
  routers: RouterProfile[];
  activeRouterId: string;
  onSelectRouter: (id: string) => void;
  onSaveRouters: (routers: RouterProfile[]) => void;
  onSaveToVault: (name: string, content: string, type: 'rsc' | 'backup') => void;
  onSwitchToLiveMode?: () => void;
  onTelemetryDetected?: (telemetry: RouterCloudTelemetry) => void;
  liveTelemetry: RouterCloudTelemetry | null;
  liveInventory: RouterCloudInventory | null;
  dailyTraffic: DailyTrafficSample;
  onResetDailyTraffic: () => void;
  publicInfo: RouterPublicInfo | null;
  onPublicInfoUpdated: (info: RouterPublicInfo | null) => void;
  initialSubTab?: UnifiedConnectivitySubTab;
  onSubTabChange?: (tab: UnifiedConnectivitySubTab) => void;
}

export const UnifiedConnectivityModule: React.FC<UnifiedConnectivityModuleProps> = ({
  lang,
  mode,
  user,
  routers,
  activeRouterId,
  onSelectRouter,
  onSaveRouters,
  onSaveToVault,
  onSwitchToLiveMode,
  onTelemetryDetected,
  liveTelemetry,
  liveInventory,
  dailyTraffic,
  onResetDailyTraffic,
  publicInfo,
  onPublicInfoUpdated,
  initialSubTab = 'cloud_agent',
  onSubTabChange,
}) => {
  const isAr = lang === 'ar';
  const [subTab, setSubTab] = useState<UnifiedConnectivitySubTab>(initialSubTab);

  const activeRouter = routers.find((r) => r.id === activeRouterId) || routers[0];
  const [cpeIp, setCpeIp] = useState('192.168.88.254');
  const [cpeUser, setCpeUser] = useState('');
  const [cpeNotice, setCpeNotice] = useState('');

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  const activeSessions = liveTelemetry?.active_sessions || [];
  const ipEntries = liveInventory?.ip_table || [];

  const handleLaunchCpePortal = (targetIp?: string, targetUser?: string) => {
    const ip = (targetIp ?? cpeIp).trim();
    const uname = (targetUser ?? cpeUser).trim();
    if (!ip && !uname) {
      setCpeNotice(
        isAr
          ? 'يرجى إدخال عنوان IP لراوتر العميل أو اسم مستخدم PPPoE.'
          : 'Please enter a customer CPE IP address or PPPoE username.'
      );
      return;
    }
    setCpeNotice('');
    void ensureCpeProxyNatRuleOnce(user.tenantUuid, activeRouter.id, {
      waitMs: 0,
      commandSender: cloudSendRouterCommand,
    });
    openCustomerRouterPortal(user.tenantUuid, ip, uname);
  };

  const tabs: Array<{
    id: UnifiedConnectivitySubTab;
    labelAr: string;
    labelEn: string;
    icon: React.ReactNode;
  }> = [
    {
      id: 'cloud_agent',
      labelAr: 'ربط السيرفر والوكيل السحابي (Cloud Agent)',
      labelEn: 'Cloud Agent & 1-Click VPN',
      icon: <PlugZap className="h-3.5 w-3.5 shrink-0" />,
    },
    {
      id: 'vpn_tunnel',
      labelAr: 'نفق WireGuard & L2TP الآمن (APK / PC)',
      labelEn: 'WireGuard & L2TP Tunnel',
      icon: <KeyRound className="h-3.5 w-3.5 shrink-0" />,
    },
    {
      id: 'cpe_portal',
      labelAr: 'بوابة راوترات العملاء السحابية (/cpe-ui)',
      labelEn: 'Cloud CPE Router Portal (/cpe-ui)',
      icon: <Globe className="h-3.5 w-3.5 shrink-0" />,
    },
  ];

  return (
    <div className="space-y-5" data-testid="workspace-unified-connectivity">
      {/* Header + 3 Strictly Isolated Sub-Tabs */}
      <div className="noc-glass rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-cyan-400/35 bg-cyan-500/15 text-cyan-300 shrink-0">
              <Cloud className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-extrabold text-white">
                {isAr
                  ? 'الربط السحابي والـ VPN الموحّد (جميع الأنظمة والشركات)'
                  : 'Unified Cloud Agent, VPN & CPE Portal (All Vendors)'}
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {isAr
                  ? `منصة ربط واحدة تخدم MikroTik و Cisco و Ubiquiti و pfSense و Huawei/ZTE OLT عبر سيرفر (${SHABAN_CENTRAL_SERVER_IP}) وبوابة /cpe-ui.`
                  : `Unified gateway serving MikroTik, Cisco, Ubiquiti, pfSense & Huawei/ZTE via ${SHABAN_CENTRAL_SERVER_IP} and /cpe-ui.`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]" dir="ltr">
            <span className="rounded-lg border border-indigo-500/30 bg-[#050A18]/85 px-2.5 py-1 text-indigo-300">
              RADIUS/VPN: {SHABAN_CENTRAL_SERVER_IP}
            </span>
            <span className="rounded-lg border border-emerald-500/30 bg-[#050A18]/85 px-2.5 py-1 text-emerald-300">
              TR-069 ACS
            </span>
          </div>
        </div>

        <div
          role="tablist"
          aria-label={isAr ? 'أقسام الربط السحابي والـ VPN' : 'Unified Connectivity Tabs'}
          className="flex flex-wrap items-center gap-1.5 border-t border-slate-800/80 pt-3.5"
        >
          {tabs.map((t) => {
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`connectivity-subtab-${t.id}`}
                onClick={() => {
                  setSubTab(t.id);
                  onSubTabChange?.(t.id);
                }}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 min-h-[40px] text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-cyan-400 bg-cyan-400 text-slate-950 shadow-[0_0_16px_rgba(34,211,238,0.28)]'
                    : 'border-slate-800 bg-[#060B19]/80 text-slate-300 hover:border-cyan-400/40 hover:text-white'
                }`}
              >
                {t.icon}
                <span>{isAr ? t.labelAr : t.labelEn}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: Preserved Cloud Agent + 1-Click L2TP VPN Connect/Disconnect */}
      {subTab === 'cloud_agent' && (
        <ServerConnectionModule
          lang={lang}
          mode={mode}
          user={user}
          routers={routers}
          activeRouterId={activeRouterId}
          onSelectRouter={onSelectRouter}
          onSaveRouters={onSaveRouters}
          onSaveToVault={onSaveToVault}
          onSwitchToLiveMode={onSwitchToLiveMode}
          onTelemetryDetected={onTelemetryDetected}
        />
      )}

      {/* TAB 2: Preserved WireGuard + L2TP Tunnel Manager */}
      {subTab === 'vpn_tunnel' && (
        <MikroTikEnterpriseModules
          activeModule="vpn_l2tp"
          lang={lang}
          mode={mode}
          activeRouter={activeRouter}
          tenantUuid={user.tenantUuid}
          publicInfo={publicInfo}
          onPublicInfoUpdated={onPublicInfoUpdated}
          liveTelemetry={liveTelemetry}
          dailyTraffic={dailyTraffic}
          onResetDailyTraffic={onResetDailyTraffic}
          onSaveToVault={onSaveToVault}
        />
      )}

      {/* TAB 3: Cloud CPE Router Portal (/cpe-ui) Unified Launcher */}
      {subTab === 'cpe_portal' && (
        <div className="space-y-5" data-testid="unified-cpe-portal-view">
          <div className="noc-glass rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-sky-400/35 bg-sky-500/15 text-sky-300 shrink-0">
                  <RouterIcon className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-white">
                    {isAr
                      ? 'بوابة الدخول السحابي على راوترات العملاء (/cpe-ui)'
                      : 'Cloud Customer Router Control Portal (/cpe-ui)'}
                  </h3>
                  <p className="mt-1 text-xs text-slate-400">
                    {isAr
                      ? 'افتح واجهة الويب لأي راوتر مشترك (TP-Link / Tenda / Mercusys / Huawei ONT / MikroTik CPE) خلف CGNAT مباشرة عبر نفق الخادم دون الحاجة لـ IP عام.'
                      : 'Open any customer CPE web UI (TP-Link / Tenda / ONT / Router) behind CGNAT seamlessly through the encrypted /cpe-ui proxy tunnel.'}
                  </p>
                </div>
              </div>

              <span
                dir="ltr"
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/12 px-3 py-1.5 font-mono text-[11px] font-bold text-emerald-300"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>{SHABAN_TR069_ACS_URL}</span>
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-300">
                  {isAr ? 'عنوان IP لراوتر العميل (CPE IP)' : 'Customer CPE IP Address'}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={cpeIp}
                  onChange={(e) => setCpeIp(e.target.value)}
                  placeholder="10.10.20.14 or 192.168.88.45"
                  className="w-full rounded-xl border border-slate-700 bg-[#050A18]/90 px-3.5 py-2.5 font-mono text-xs text-white outline-none focus:border-cyan-400"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-300">
                  {isAr ? 'اسم مستخدم PPPoE / العميل (اختياري)' : 'PPPoE Username / Label (Optional)'}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={cpeUser}
                  onChange={(e) => setCpeUser(e.target.value)}
                  placeholder="ahmad_pppoe"
                  className="w-full rounded-xl border border-slate-700 bg-[#050A18]/90 px-3.5 py-2.5 font-mono text-xs text-white outline-none focus:border-cyan-400"
                />
              </div>

              <div className="flex items-end">
                <button
                  type="button"
                  onClick={() => handleLaunchCpePortal()}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-400 to-cyan-400 px-4 py-2.5 min-h-[42px] text-xs font-extrabold text-slate-950 hover:brightness-110 transition cursor-pointer"
                >
                  <ExternalLink className="h-4 w-4" />
                  <span>{isAr ? 'فتح راوتر العميل (/cpe-ui) 🌐' : 'Open CPE Router (/cpe-ui) 🌐'}</span>
                </button>
              </div>
            </div>

            {cpeNotice && (
              <p className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2 text-xs font-semibold text-rose-200">
                {cpeNotice}
              </p>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-800/80">
              <div className="rounded-xl border border-slate-800 bg-[#050A18]/75 p-4 space-y-2.5">
                <h4 className="text-xs font-extrabold text-cyan-300">
                  {isAr ? 'الجلسات المتصلة حالياً (فتح بضغطة واحدة)' : 'Active Live Sessions (1-Click Launch)'}
                </h4>
                {activeSessions.length === 0 ? (
                  <p className="text-[11px] text-slate-400">
                    {isAr
                      ? 'لا توجد جلسات حية محملة حالياً. أدخل IP العميل يدوياً أعلاه أو اربط الراوتر في تبويب Cloud Agent.'
                      : 'No active telemetry sessions yet. Enter a customer IP above or connect the Cloud Agent.'}
                  </p>
                ) : (
                  <div className="space-y-2 max-h-56 overflow-y-auto">
                    {activeSessions.slice(0, 12).map((ses, idx) => (
                      <div
                        key={`${ses.user}-${idx}`}
                        className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#0B142B]/80 px-3 py-2 text-xs"
                      >
                        <div className="min-w-0 font-mono" dir="ltr">
                          <span className="font-bold text-white">{ses.user}</span>{' '}
                          <span className="text-slate-400">({ses.address || ses.type})</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleLaunchCpePortal(ses.address || '', ses.user)}
                          className="inline-flex items-center gap-1 rounded-lg border border-sky-400/35 bg-sky-500/15 px-2.5 py-1 text-[11px] font-bold text-sky-200 hover:bg-sky-500/25 cursor-pointer shrink-0"
                        >
                          <Globe className="h-3 w-3" />
                          <span>{isAr ? 'فتح' : 'Open'}</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-slate-800 bg-[#050A18]/75 p-4 space-y-2.5">
                <h4 className="text-xs font-extrabold text-emerald-300">
                  {isAr ? 'الأجهزة المكتشفة من DHCP / ARP' : 'Discovered DHCP / ARP Devices'}
                </h4>
                {ipEntries.length === 0 ? (
                  <p className="text-[11px] text-slate-400 flex items-center gap-1.5">
                    <Lock className="h-3.5 w-3.5 text-slate-500" />
                    <span>
                      {isAr
                        ? 'يتطلب سحب الجرد من الراوتر أو يمكنك استخدام حقل IP المباشر أعلاه.'
                        : 'Sync heavy inventory from the router or launch directly using the IP input above.'}
                    </span>
                  </p>
                ) : (
                  <div className="space-y-2 max-h-56 overflow-y-auto">
                    {ipEntries.slice(0, 12).map((entry, idx) => (
                      <div
                        key={`${entry.address}-${idx}`}
                        className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#0B142B]/80 px-3 py-2 text-xs"
                      >
                        <div className="min-w-0 font-mono" dir="ltr">
                          <span className="font-bold text-emerald-200">{entry.address}</span>{' '}
                          <span className="text-slate-400">{entry.hostName || entry.mac}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleLaunchCpePortal(entry.address, entry.hostName)}
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-200 hover:bg-emerald-500/25 cursor-pointer shrink-0"
                        >
                          <Globe className="h-3 w-3" />
                          <span>{isAr ? 'فتح' : 'Open'}</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
