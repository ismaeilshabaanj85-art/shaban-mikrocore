import React, { useEffect, useState } from 'react';
import {
  Box,
  Cable,
  Calculator,
  Cpu,
  HardDrive,
  Sparkles,
  Users,
  Wrench,
} from 'lucide-react';
import { AppMode, Language, RouterProfile } from '../../types/mikrocore';
import { SHABAN_CENTRAL_SERVER_IP, SHABAN_TR069_ACS_URL } from '../../engine/multiVendorEngine';
import { VisualNetworkLab } from '../VisualNetworkLab';
import { FtthCoreModule, FtthTab } from './FtthCoreModule';
import { MultiVendorWorkspaceModule } from './MultiVendorWorkspaceModule';

export type UnifiedFtthSubTab =
  | 'olt_connect'
  | 'subscribers'
  | 'fat_boxes'
  | 'field_tickets'
  | 'optical_budget'
  | 'cli_generator'
  | 'visual_lab';

interface UnifiedFtthWorkspaceModuleProps {
  lang: Language;
  mode: AppMode;
  activeRouter: RouterProfile;
  tenantUuid: string;
  initialSubTab?: UnifiedFtthSubTab;
  onSubTabChange?: (tab: UnifiedFtthSubTab) => void;
  onSaveToVault: (name: string, content: string, type: 'rsc' | 'backup') => void;
}

export const UnifiedFtthWorkspaceModule: React.FC<UnifiedFtthWorkspaceModuleProps> = ({
  lang,
  mode,
  activeRouter,
  tenantUuid,
  initialSubTab = 'olt_connect',
  onSubTabChange,
  onSaveToVault,
}) => {
  const isAr = lang === 'ar';
  const [subTab, setSubTab] = useState<UnifiedFtthSubTab>(initialSubTab);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  const selectSubTab = (next: UnifiedFtthSubTab) => {
    setSubTab(next);
    onSubTabChange?.(next);
  };

  const tabs: Array<{
    id: UnifiedFtthSubTab;
    labelAr: string;
    labelEn: string;
    icon: React.ReactNode;
  }> = [
    {
      id: 'olt_connect',
      labelAr: 'إدارة OLT والاكتشاف',
      labelEn: 'OLT Discovery & Setup',
      icon: <Cpu className="h-3.5 w-3.5 shrink-0" />,
    },
    {
      id: 'subscribers',
      labelAr: 'المشتركون والإشارة الضوئية',
      labelEn: 'Subscribers & Signals',
      icon: <Users className="h-3.5 w-3.5 shrink-0" />,
    },
    {
      id: 'fat_boxes',
      labelAr: 'علب التوزيع (FAT)',
      labelEn: 'FAT Splitter Boxes',
      icon: <Box className="h-3.5 w-3.5 shrink-0" />,
    },
    {
      id: 'field_tickets',
      labelAr: 'تذاكر الصيانة',
      labelEn: 'Field Tickets',
      icon: <Wrench className="h-3.5 w-3.5 shrink-0" />,
    },
    {
      id: 'optical_budget',
      labelAr: 'حاسبة الفقد الضوئي',
      labelEn: 'Optical Budget',
      icon: <Calculator className="h-3.5 w-3.5 shrink-0" />,
    },
    {
      id: 'cli_generator',
      labelAr: 'أوامر Huawei / ZTE OLT & BRAS',
      labelEn: 'Huawei/ZTE CLI Generator',
      icon: <HardDrive className="h-3.5 w-3.5 shrink-0" />,
    },
    {
      id: 'visual_lab',
      labelAr: 'محاكي OLT الضوئي البصري',
      labelEn: 'OLT Visual Packet Lab',
      icon: <Sparkles className="h-3.5 w-3.5 shrink-0" />,
    },
  ];

  const isCoreTab =
    subTab === 'olt_connect' ||
    subTab === 'subscribers' ||
    subTab === 'fat_boxes' ||
    subTab === 'field_tickets' ||
    subTab === 'optical_budget';

  return (
    <div className="space-y-5" data-testid="workspace-unified-ftth">
      {/* Unified Header + Single Clean Sub-Tab Strip */}
      <div className="noc-glass rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-amber-400/35 bg-amber-500/15 text-amber-300 shrink-0">
              <Cable className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-extrabold text-white">
                {isAr
                  ? 'قسم الألياف الضوئية الموحّد — Huawei / ZTE (OLT & FTTH)'
                  : 'Huawei / ZTE Unified FTTH & OLT Enterprise'}
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {isAr
                  ? `إدارة Huawei MA5608T/MA5800 و ZTE C320/C600 و V-SOL مع ربط TR-069 (${SHABAN_TR069_ACS_URL}) و RADIUS (${SHABAN_CENTRAL_SERVER_IP}).`
                  : `Manage Huawei MA5608T/MA5800, ZTE C320/C600, V-SOL OLTs, FAT splitters, TR-069 (${SHABAN_TR069_ACS_URL}), & Cloud RADIUS (${SHABAN_CENTRAL_SERVER_IP}).`}
              </p>
            </div>
          </div>

          <span
            dir="ltr"
            className="rounded-xl border border-amber-500/30 bg-[#050A18]/80 px-3 py-1.5 font-mono text-[11px] font-bold text-amber-200"
          >
            /ftth_data/{tenantUuid.slice(0, 10)}...
          </span>
        </div>

        <div
          role="tablist"
          aria-label={isAr ? 'أقسام الألياف الضوئية' : 'FTTH & OLT Tabs'}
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
                data-testid={`ftth-subtab-${t.id}`}
                onClick={() => selectSubTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 min-h-[40px] text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-amber-400 bg-amber-400 text-slate-950 shadow-[0_0_16px_rgba(245,158,11,0.28)]'
                    : 'border-slate-800 bg-[#060B19]/80 text-slate-300 hover:border-amber-400/40 hover:text-white'
                }`}
              >
                {t.icon}
                <span>{isAr ? t.labelAr : t.labelEn}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Strictly Isolated Active Tab Panel */}
      {isCoreTab && (
        <FtthCoreModule
          lang={lang}
          mode={mode}
          activeRouter={activeRouter}
          tenantUuid={tenantUuid}
          initialTab={subTab as FtthTab}
          forcedTab={subTab as FtthTab}
          hideHeader
          onTabChange={(tab) => {
            if (tab !== subTab) selectSubTab(tab as UnifiedFtthSubTab);
          }}
          onSaveToVault={onSaveToVault}
        />
      )}

      {subTab === 'cli_generator' && (
        <MultiVendorWorkspaceModule
          vendor="huawei_zte"
          lang={lang}
          mode={mode}
          activeRouter={activeRouter}
          tenantUuid={tenantUuid}
          initialTab="primary"
          hideHeader
          onSaveToVault={onSaveToVault}
        />
      )}

      {subTab === 'visual_lab' && (
        <VisualNetworkLab
          lang={lang}
          vendor="huawei_zte"
          titleAr="محاكي OLT الضوئي البصري التفاعلي (Huawei/ZTE + Splitter + ONU)"
          titleEn="Huawei / ZTE FTTH Optical Visual Packet Tracer Lab"
        />
      )}
    </div>
  );
};
