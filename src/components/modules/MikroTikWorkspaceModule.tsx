import React, { useEffect, useState } from 'react';
import {
  Activity,
  Archive,
  Calculator,
  Construction,
  FlaskConical,
  Gauge,
  Globe,
  Radio,
  RadioTower,
  Router as RouterIcon,
  SatelliteDish,
  Shield,
  ShieldCheck,
  Sparkles,
  Terminal,
  UserCheck,
  Wand2,
} from 'lucide-react';
import {
  AppMode,
  BackupVaultItem,
  CaptivePortalConfig,
  DailyTrafficSample,
  Language,
  NocAlertItem,
  RouterProfile,
  RouterPublicInfo,
  SandboxState,
  SessionUser,
} from '../../types/mikrocore';
import {
  RouterCloudInventory,
  RouterCloudTelemetry,
} from '../../utils/firebaseCloud';
import { VisualNetworkLab } from '../VisualNetworkLab';
import { BackupVaultModule } from './BackupVaultModule';
import { CaptivePortalModule } from './CaptivePortalModule';
import { IsmaeilLoadBalancingModule } from './IsmaeilLoadBalancingModule';
import { IspCalculatorModule } from './IspCalculatorModule';
import { LiveNocDashboard } from './LiveNocDashboard';
import {
  EnterpriseMikroTikModuleId,
  MikroTikEnterpriseModules,
} from './MikroTikEnterpriseModules';
import { PccStarlinkSecurityModule } from './PccStarlinkSecurityModule';
import { SandboxSimulatorModule } from './SandboxSimulatorModule';
import { SpeedTestProModule } from './SpeedTestProModule';
import { TroubleshooterTerminalModule } from './TroubleshooterTerminalModule';
import { ZeroTouchWizardModule } from './ZeroTouchWizardModule';

export type MikroTikSubTab =
  | 'subscribers'
  | 'load_balancing'
  | 'pcc_security'
  | 'wizard'
  | 'troubleshooter'
  | 'speedtest'
  | 'portal'
  | 'enterprise_tools'
  | 'vault'
  | 'calculator'
  | 'sandbox'
  | 'visual_lab';

export type MikroTikEnterpriseToolId = Exclude<EnterpriseMikroTikModuleId, 'vpn_l2tp'>;

interface MikroTikWorkspaceModuleProps {
  lang: Language;
  mode: AppMode;
  user: SessionUser;
  activeRouter: RouterProfile;
  tenantUuid: string;
  liveTelemetry: RouterCloudTelemetry | null;
  liveInventory: RouterCloudInventory | null;
  routerSerial?: string | null;
  nocAlerts: NocAlertItem[];
  publicInfo: RouterPublicInfo | null;
  onPublicInfoUpdated: (info: RouterPublicInfo | null) => void;
  dailyTraffic: DailyTrafficSample;
  onResetDailyTraffic: () => void;
  portal: CaptivePortalConfig;
  onSavePortal: (portal: CaptivePortalConfig) => void;
  vaultItems: BackupVaultItem[];
  onAddVaultItem: (item: BackupVaultItem) => void;
  onDeleteVaultItem: (id: string) => void;
  onReloadTenantData: () => void;
  sandboxState: SandboxState;
  onUpdateSandboxState: (next: SandboxState) => void;
  pendingSandboxScript: string;
  onClearPendingSandboxScript: () => void;
  onPromoteToLive: (script: string) => void;
  onTestInSandbox: (script: string) => void;
  onInventoryUpdated: (inv: RouterCloudInventory) => void;
  onQuickBackup: () => void;
  onSaveToVault: (name: string, content: string, type: 'rsc' | 'backup') => void;
  initialSubTab?: MikroTikSubTab;
  initialEnterpriseTool?: MikroTikEnterpriseToolId;
  onSubTabChange?: (tab: MikroTikSubTab) => void;
}

export const MikroTikWorkspaceModule: React.FC<MikroTikWorkspaceModuleProps> = ({
  lang,
  mode,
  user,
  activeRouter,
  tenantUuid,
  liveTelemetry,
  liveInventory,
  routerSerial,
  nocAlerts,
  publicInfo,
  onPublicInfoUpdated,
  dailyTraffic,
  onResetDailyTraffic,
  portal,
  onSavePortal,
  vaultItems,
  onAddVaultItem,
  onDeleteVaultItem,
  onReloadTenantData,
  sandboxState,
  onUpdateSandboxState,
  pendingSandboxScript,
  onClearPendingSandboxScript,
  onPromoteToLive,
  onTestInSandbox,
  onInventoryUpdated,
  onQuickBackup,
  onSaveToVault,
  initialSubTab = 'subscribers',
  initialEnterpriseTool = 'public_ip',
  onSubTabChange,
}) => {
  const isAr = lang === 'ar';
  const [subTab, setSubTab] = useState<MikroTikSubTab>(initialSubTab);
  const [enterpriseTool, setEnterpriseTool] =
    useState<MikroTikEnterpriseToolId>(initialEnterpriseTool);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  useEffect(() => {
    setEnterpriseTool(initialEnterpriseTool);
  }, [initialEnterpriseTool]);

  const tabs: Array<{
    id: MikroTikSubTab;
    labelAr: string;
    labelEn: string;
    icon: React.ReactNode;
  }> = [
    {
      id: 'subscribers',
      labelAr: 'المشتركون والحسابات',
      labelEn: 'Subscribers & Accounts',
      icon: <UserCheck className="h-3.5 w-3.5 shrink-0" />,
    },
    {
      id: 'load_balancing',
      labelAr: 'دمج الخطوط (PCC/NTH)',
      labelEn: 'Load Balancing',
      icon: <Activity className="h-3.5 w-3.5 shrink-0" />,
    },
    {
      id: 'pcc_security',
      labelAr: 'الجدار الناري والـ NAT',
      labelEn: 'Firewall / NAT & Starlink',
      icon: <Shield className="h-3.5 w-3.5 shrink-0" />,
    },
    {
      id: 'wizard',
      labelAr: 'المعالج التلقائي',
      labelEn: 'Zero-Touch Setup',
      icon: <Wand2 className="h-3.5 w-3.5 shrink-0" />,
    },
    {
      id: 'troubleshooter',
      labelAr: 'الطرفية والتشخيص',
      labelEn: 'Troubleshooter',
      icon: <Terminal className="h-3.5 w-3.5 shrink-0" />,
    },
    {
      id: 'speedtest',
      labelAr: 'فحص السرعة',
      labelEn: 'SpeedTest Pro',
      icon: <Gauge className="h-3.5 w-3.5 shrink-0" />,
    },
    {
      id: 'portal',
      labelAr: 'صفحة الدخول',
      labelEn: 'Captive Portal',
      icon: <Radio className="h-3.5 w-3.5 shrink-0" />,
    },
    {
      id: 'enterprise_tools',
      labelAr: 'الحماية والتقارير',
      labelEn: 'Enterprise Tools',
      icon: <ShieldCheck className="h-3.5 w-3.5 shrink-0" />,
    },
    {
      id: 'vault',
      labelAr: 'النسخ الاحتياطي',
      labelEn: 'Backup Vault',
      icon: <Archive className="h-3.5 w-3.5 shrink-0" />,
    },
    {
      id: 'calculator',
      labelAr: 'حاسبة الشبكات',
      labelEn: 'ISP Calculator',
      icon: <Calculator className="h-3.5 w-3.5 shrink-0" />,
    },
    {
      id: 'sandbox',
      labelAr: 'محاكي الأوامر CLI',
      labelEn: 'CLI Sandbox',
      icon: <FlaskConical className="h-3.5 w-3.5 shrink-0" />,
    },
    {
      id: 'visual_lab',
      labelAr: 'محاكي ميكروتك البصري',
      labelEn: 'Visual Packet Lab',
      icon: <Sparkles className="h-3.5 w-3.5 shrink-0" />,
    },
  ];

  const enterpriseTools: Array<{
    id: MikroTikEnterpriseToolId;
    labelAr: string;
    labelEn: string;
    icon: React.ReactNode;
  }> = [
    {
      id: 'public_ip',
      labelAr: 'الـ IP العام والوصول البعيد',
      labelEn: 'Public IP & Remote',
      icon: <Globe className="h-3.5 w-3.5" />,
    },
    {
      id: 'starlink_quota',
      labelAr: 'حصة ستارلينك الذكية',
      labelEn: 'Starlink Quota',
      icon: <SatelliteDish className="h-3.5 w-3.5" />,
    },
    {
      id: 'quota_guard',
      labelAr: 'حارس الحصص والتخفيض',
      labelEn: 'Quota Guard',
      icon: <Gauge className="h-3.5 w-3.5" />,
    },
    {
      id: 'loop_protect',
      labelAr: 'حماية اللوب والعزل',
      labelEn: 'Loop Protect',
      icon: <RadioTower className="h-3.5 w-3.5" />,
    },
    {
      id: 'maintenance_mode',
      labelAr: 'وضع الصيانة الآمن',
      labelEn: 'Maintenance Mode',
      icon: <Construction className="h-3.5 w-3.5" />,
    },
    {
      id: 'daily_report',
      labelAr: 'التقرير اليومي للترافيك',
      labelEn: 'Daily Report',
      icon: <Activity className="h-3.5 w-3.5" />,
    },
  ];

  return (
    <div className="space-y-5" data-testid="workspace-mikrotik">
      {/* Header + Single Clean Isolated Sub-Tab Bar */}
      <div className="noc-glass rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-cyan-400/35 bg-cyan-500/15 text-cyan-300 shrink-0">
              <RouterIcon className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-extrabold text-white">
                {isAr ? 'بيئة عمل MikroTik المتكاملة (RouterOS v6 / v7)' : 'MikroTik Enterprise Suite (RouterOS v6 / v7)'}
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {isAr
                  ? `الراوتر النشط: ${activeRouter.name} (${activeRouter.osVersion.toUpperCase()}) · كل تبويب يعمل في مساحة معزولة تماماً.`
                  : `Active Router: ${activeRouter.name} (${activeRouter.osVersion.toUpperCase()}) · Strictly isolated sub-workspaces.`}
              </p>
            </div>
          </div>
          <span
            dir="ltr"
            className="rounded-xl border border-cyan-500/30 bg-[#050A18]/80 px-3 py-1.5 font-mono text-[11px] font-bold text-cyan-300"
          >
            {activeRouter.model} · {activeRouter.osVersion.toUpperCase()}
          </span>
        </div>

        <div
          role="tablist"
          aria-label={isAr ? 'أقسام مايكروتك' : 'MikroTik Sub-Tabs'}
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
                data-testid={`mikrotik-subtab-${t.id}`}
                onClick={() => {
                  setSubTab(t.id);
                  onSubTabChange?.(t.id);
                }}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 min-h-[40px] text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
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

      {/* Strictly Isolated Active Workspace Content */}
      {subTab === 'subscribers' && (
        <LiveNocDashboard
          lang={lang}
          mode={mode}
          activeRouter={activeRouter}
          tenantUuid={tenantUuid}
          liveTelemetry={liveTelemetry}
          liveInventory={liveInventory}
          routerSerial={routerSerial}
          nocAlerts={nocAlerts}
          initialTab="accounts"
          forcedTab="accounts"
          hideHeader
          onInventoryUpdated={onInventoryUpdated}
          onQuickBackup={onQuickBackup}
        />
      )}

      {subTab === 'load_balancing' && (
        <IsmaeilLoadBalancingModule
          lang={lang}
          mode={mode}
          activeRouter={activeRouter}
          tenantUuid={tenantUuid}
          onSaveToVault={onSaveToVault}
        />
      )}

      {subTab === 'pcc_security' && (
        <PccStarlinkSecurityModule
          lang={lang}
          mode={mode}
          activeRouter={activeRouter}
          tenantUuid={tenantUuid}
          onSaveToVault={onSaveToVault}
        />
      )}

      {subTab === 'wizard' && (
        <ZeroTouchWizardModule
          lang={lang}
          mode={mode}
          activeRouter={activeRouter}
          tenantUuid={tenantUuid}
          onSaveToVault={onSaveToVault}
        />
      )}

      {subTab === 'troubleshooter' && (
        <TroubleshooterTerminalModule
          lang={lang}
          mode={mode}
          activeRouter={activeRouter}
          tenantUuid={tenantUuid}
          onTestInSandbox={onTestInSandbox}
        />
      )}

      {subTab === 'speedtest' && (
        <SpeedTestProModule
          lang={lang}
          mode={mode}
          activeRouter={activeRouter}
          tenantUuid={tenantUuid}
          liveTelemetry={liveTelemetry}
        />
      )}

      {subTab === 'portal' && (
        <CaptivePortalModule
          lang={lang}
          portal={portal}
          onSavePortal={onSavePortal}
        />
      )}

      {subTab === 'enterprise_tools' && (
        <div className="space-y-4">
          <div className="noc-glass rounded-2xl p-3 flex flex-wrap items-center gap-1.5">
            {enterpriseTools.map((tool) => {
              const active = enterpriseTool === tool.id;
              return (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => setEnterpriseTool(tool.id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 min-h-[38px] text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                      : 'border-slate-800 bg-[#050A18]/80 text-slate-300 hover:border-emerald-400/40'
                  }`}
                >
                  {tool.icon}
                  <span>{isAr ? tool.labelAr : tool.labelEn}</span>
                </button>
              );
            })}
          </div>

          <MikroTikEnterpriseModules
            activeModule={enterpriseTool}
            lang={lang}
            mode={mode}
            activeRouter={activeRouter}
            tenantUuid={tenantUuid}
            publicInfo={publicInfo}
            onPublicInfoUpdated={onPublicInfoUpdated}
            liveTelemetry={liveTelemetry}
            dailyTraffic={dailyTraffic}
            onResetDailyTraffic={onResetDailyTraffic}
            onSaveToVault={onSaveToVault}
          />
        </div>
      )}

      {subTab === 'vault' && (
        <BackupVaultModule
          lang={lang}
          mode={mode}
          user={user}
          activeRouter={activeRouter}
          items={vaultItems}
          onAddItem={onAddVaultItem}
          onDeleteItem={onDeleteVaultItem}
          onRestoreToSandbox={onTestInSandbox}
          onReloadTenantData={onReloadTenantData}
        />
      )}

      {subTab === 'calculator' && (
        <IspCalculatorModule
          lang={lang}
          mode={mode}
          activeRouter={activeRouter}
          tenantUuid={tenantUuid}
          onSaveToVault={onSaveToVault}
        />
      )}

      {subTab === 'sandbox' && (
        <SandboxSimulatorModule
          lang={lang}
          sandboxState={sandboxState}
          onUpdateSandboxState={onUpdateSandboxState}
          pendingScript={pendingSandboxScript}
          onClearPendingScript={onClearPendingSandboxScript}
          onPromoteToLive={onPromoteToLive}
        />
      )}

      {subTab === 'visual_lab' && (
        <VisualNetworkLab
          lang={lang}
          vendor="mikrotik"
          titleAr="محاكي ميكروتك البصري التفاعلي (Packet Tracer)"
          titleEn="MikroTik Interactive Visual Packet Tracer Lab"
        />
      )}
    </div>
  );
};
