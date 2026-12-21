import React, { useEffect, useState } from 'react';
import {
  Eye,
  Router as RouterIcon,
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
import { IspTowerMapModule } from './IspTowerMapModule';
import { ZeroTouchWizardModule } from './ZeroTouchWizardModule';

export type MikroTikSubTab =
  | 'subscribers'
  | 'tower_map'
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
  readOnly?: boolean;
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
  readOnly = false,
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

  return (
    <div className="space-y-5" data-testid="workspace-mikrotik">
      {readOnly && (
        <div
          data-testid="view-only-banner"
          className="flex items-center gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-bold text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200"
        >
          <Eye className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" />
          <span>
            {isAr
              ? '👁️ وضع المشاهدة فقط — بدون تعديل'
              : '👁️ View-Only Mode — Editing and router commands are disabled'}
          </span>
        </div>
      )}

      {/* Clean Single-View Header (Navigation driven by Sidebar) */}
      <div className="noc-glass rounded-2xl p-4 sm:p-5">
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
                  ? `الراوتر النشط: ${activeRouter.name} (${activeRouter.osVersion.toUpperCase()})`
                  : `Active Router: ${activeRouter.name} (${activeRouter.osVersion.toUpperCase()})`}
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
          readOnly={readOnly}
          onInventoryUpdated={onInventoryUpdated}
          onQuickBackup={onQuickBackup}
        />
      )}

      {subTab === 'tower_map' && (
        <IspTowerMapModule
          lang={lang}
          tenantUuid={tenantUuid}
          readOnly={readOnly}
        />
      )}

      {subTab === 'load_balancing' && (
        <IsmaeilLoadBalancingModule
          lang={lang}
          mode={mode}
          activeRouter={activeRouter}
          tenantUuid={tenantUuid}
          onSaveToVault={onSaveToVault}
          readOnly={readOnly}
        />
      )}

      {subTab === 'pcc_security' && (
        <PccStarlinkSecurityModule
          lang={lang}
          mode={mode}
          activeRouter={activeRouter}
          tenantUuid={tenantUuid}
          onSaveToVault={onSaveToVault}
          readOnly={readOnly}
        />
      )}

      {subTab === 'wizard' && (
        <ZeroTouchWizardModule
          lang={lang}
          mode={mode}
          activeRouter={activeRouter}
          tenantUuid={tenantUuid}
          onSaveToVault={onSaveToVault}
          readOnly={readOnly}
        />
      )}

      {subTab === 'troubleshooter' && (
        <TroubleshooterTerminalModule
          lang={lang}
          mode={mode}
          activeRouter={activeRouter}
          tenantUuid={tenantUuid}
          onTestInSandbox={onTestInSandbox}
          readOnly={readOnly}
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
          readOnly={readOnly}
        />
      )}

      {subTab === 'enterprise_tools' && (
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
          readOnly={readOnly}
        />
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
          readOnly={readOnly}
        />
      )}

      {subTab === 'calculator' && (
        <IspCalculatorModule
          lang={lang}
          mode={mode}
          activeRouter={activeRouter}
          tenantUuid={tenantUuid}
          onSaveToVault={onSaveToVault}
          readOnly={readOnly}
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
          readOnly={readOnly}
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
