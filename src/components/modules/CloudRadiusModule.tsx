import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Banknote,
  Cloud,
  Layers,
  PlugZap,
  Store,
  Ticket,
  Users,
  Wifi,
} from 'lucide-react';
import {
  AppMode,
  CurrencyCode,
  Language,
  ModuleId,
  RadiusCardDesignConfig,
  RadiusModuleTabId,
  RadiusPlan,
  RadiusPppoeSubscriber,
  RadiusReseller,
  RadiusSetupState,
  RadiusTenantData,
  RadiusVoucher,
  RouterProfile,
  SystemRadiusSettings,
} from '../../types/mikrocore';
import {
  computeRadiusKpis,
  createSeedRadiusTenantData,
  DEFAULT_SYSTEM_RADIUS_SETTINGS,
} from '../../engine/radiusEngine';
import {
  RouterCloudInventory,
  cloudFetchRadiusTenantData,
  cloudFetchSystemRadiusSettings,
  cloudSaveRadiusSection,
} from '../../utils/firebaseCloud';
import {
  loadSystemRadiusSettings,
  loadTenantRadiusData,
  saveSystemRadiusSettings,
  saveTenantRadiusData,
} from '../../utils/storage';
import { RadiusSetupTab } from './radius/RadiusSetupTab';
import { RadiusProfilesTab } from './radius/RadiusProfilesTab';
import { RadiusVouchersTab } from './radius/RadiusVouchersTab';
import { RadiusPppoeTab } from './radius/RadiusPppoeTab';
import { RadiusResellersTab } from './radius/RadiusResellersTab';
import { RadiusReportsTab } from './radius/RadiusReportsTab';
import { RadiusBackupImportPanel } from './radius/RadiusBackupImportPanel';

interface CloudRadiusModuleProps {
  activeTab: RadiusModuleTabId;
  onSelectTab: (tab: ModuleId) => void;
  lang: Language;
  mode: AppMode;
  activeRouter: RouterProfile;
  tenantUuid: string;
  portalNetworkName: string;
  portalSupportPhone: string;
  liveInventory: RouterCloudInventory | null;
  liveTelemetrySerial?: string | null;
  onRouterSerialBound?: (serial: string) => void;
  onSaveToVault: (name: string, content: string, type: 'rsc' | 'backup') => void;
}

export const CloudRadiusModule: React.FC<CloudRadiusModuleProps> = ({
  activeTab,
  onSelectTab,
  lang,
  mode,
  activeRouter,
  tenantUuid,
  portalNetworkName,
  portalSupportPhone,
  liveInventory,
  liveTelemetrySerial,
  onRouterSerialBound,
  onSaveToVault,
}) => {
  const [radiusSettings, setRadiusSettings] = useState<SystemRadiusSettings>(() =>
    loadSystemRadiusSettings()
  );
  const [tenantData, setTenantData] = useState<RadiusTenantData>(() =>
    loadTenantRadiusData(tenantUuid, () =>
      createSeedRadiusTenantData(tenantUuid, portalNetworkName, portalSupportPhone)
    )
  );
  const [cloudSynced, setCloudSynced] = useState<boolean>(false);

  // Reload isolated tenant namespace if tenantUuid changes
  useEffect(() => {
    setTenantData(
      loadTenantRadiusData(tenantUuid, () =>
        createSeedRadiusTenantData(tenantUuid, portalNetworkName, portalSupportPhone)
      )
    );
  }, [tenantUuid, portalNetworkName, portalSupportPhone]);

  // Hydrate central VPS RADIUS settings & tenant /radius_data/{tenantUuid} from Firebase RTDB
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [sysRes, dataRes] = await Promise.all([
        cloudFetchSystemRadiusSettings(),
        cloudFetchRadiusTenantData(tenantUuid),
      ]);
      if (cancelled) return;

      if (sysRes.ok && sysRes.settings) {
        setRadiusSettings(sysRes.settings);
        saveSystemRadiusSettings(sysRes.settings);
      } else {
        setRadiusSettings((prev) => prev || DEFAULT_SYSTEM_RADIUS_SETTINGS);
      }

      if (dataRes.ok) {
        setCloudSynced(true);
        if (dataRes.data) {
          setTenantData((prev) => {
            const remote = dataRes.data!;
            const merged: RadiusTenantData = {
              setup: remote.setup
                ? {
                    linked: Boolean(remote.setup.linked),
                    linkedRouterId: remote.setup.linkedRouterId,
                    linkedAt: remote.setup.linkedAt,
                    bruteForceShield: Boolean(remote.setup.bruteForceShield),
                  }
                : prev.setup,
              plans: Array.isArray(remote.plans) ? remote.plans : prev.plans,
              vouchers: Array.isArray(remote.vouchers) ? remote.vouchers : prev.vouchers,
              subscribers: Array.isArray(remote.subscribers) ? remote.subscribers : prev.subscribers,
              resellers: Array.isArray(remote.resellers) ? remote.resellers : prev.resellers,
              sessions: Array.isArray(remote.sessions) ? remote.sessions : prev.sessions,
              cardDesign: remote.cardDesign
                ? { ...prev.cardDesign, ...remote.cardDesign }
                : prev.cardDesign,
              cards:
                remote.cards && typeof remote.cards === 'object' && !Array.isArray(remote.cards)
                  ? remote.cards
                  : prev.cards,
              bound_router_serial:
                typeof remote.bound_router_serial === 'string' && remote.bound_router_serial.trim()
                  ? remote.bound_router_serial.trim()
                  : prev.bound_router_serial,
            };
            saveTenantRadiusData(tenantUuid, merged);
            return merged;
          });
          if (typeof dataRes.data.bound_router_serial === 'string' && dataRes.data.bound_router_serial.trim()) {
            onRouterSerialBound?.(dataRes.data.bound_router_serial.trim());
          }
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [tenantUuid]);

  const updateSection = useCallback(
    <K extends keyof RadiusTenantData>(section: K, value: RadiusTenantData[K]) => {
      setTenantData((prev) => {
        const next: RadiusTenantData = { ...prev, [section]: value };
        saveTenantRadiusData(tenantUuid, next);
        return next;
      });
      void cloudSaveRadiusSection(tenantUuid, section, value);
    },
    [tenantUuid]
  );

  const handleImportedCards = useCallback(
    (imported: {
      vouchers: RadiusVoucher[];
      cardsMap: Record<string, import('../../types/mikrocore').RadiusCloudCardRecord>;
    }) => {
      let nextVouchersSnapshot: RadiusVoucher[] = [];
      setTenantData((prev) => {
        const importedByCode = new Map(
          imported.vouchers.map((v) => [v.code.trim().toLowerCase(), v])
        );
        const keptExisting = prev.vouchers.filter(
          (v) => !importedByCode.has(v.code.trim().toLowerCase())
        );
        nextVouchersSnapshot = [...imported.vouchers, ...keptExisting].slice(0, 5000);
        const next: RadiusTenantData = {
          ...prev,
          vouchers: nextVouchersSnapshot,
          cards: {
            ...(prev.cards || {}),
            ...imported.cardsMap,
          },
        };
        saveTenantRadiusData(tenantUuid, next);
        return next;
      });
      if (nextVouchersSnapshot.length > 0) {
        void cloudSaveRadiusSection(tenantUuid, 'vouchers', nextVouchersSnapshot);
      }
    },
    [tenantUuid]
  );

  const kpis = useMemo(
    () =>
      computeRadiusKpis({
        vouchers: tenantData.vouchers,
        subscribers: tenantData.subscribers,
        sessions: tenantData.sessions,
      }),
    [tenantData.vouchers, tenantData.subscribers, tenantData.sessions]
  );

  const subTabs: Array<{
    id: RadiusModuleTabId;
    labelAr: string;
    labelEn: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'radius_setup', labelAr: 'ربط السيرفر بالراديوس', labelEn: 'RADIUS Setup', icon: PlugZap },
    { id: 'radius_profiles', labelAr: 'البروفايلات والباقات', labelEn: 'Profiles & Plans', icon: Layers },
    { id: 'radius_vouchers', labelAr: 'بطاقات الهوتسبوت والطباعة', labelEn: 'Hotspot Vouchers', icon: Ticket },
    { id: 'radius_pppoe', labelAr: 'مشتركو PPPoE', labelEn: 'PPPoE Subscribers', icon: Users },
    { id: 'radius_resellers', labelAr: 'الموزعون ونقاط البيع', labelEn: 'Resellers & POS', icon: Store },
    { id: 'radius_reports', labelAr: 'الجلسات والتقارير', labelEn: 'Sessions & Reports', icon: Activity },
  ];

  const revenueEntries = (['USD', 'SYP', 'TRY'] as CurrencyCode[]).filter(
    (cur) =>
      (kpis.cashRevenueByCurrency[cur] || 0) > 0 ||
      (kpis.debtRevenueByCurrency[cur] || 0) > 0
  );
  const displayCurrencies: CurrencyCode[] =
    revenueEntries.length > 0 ? revenueEntries : ['USD'];

  return (
    <div className="space-y-5">
      {/* Module Header */}
      <div className="noc-glass no-print rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-base sm:text-xl font-extrabold text-white flex flex-wrap items-center gap-1.5">
              <Cloud className="h-5 w-5 text-indigo-400 shrink-0" />
              {lang === 'ar' ? (
                <>
                  <span>قسم الراديوس السحابي</span>
                  <span dir="ltr" className="inline-block text-indigo-300 font-bold">
                    (Shaban Cloud RADIUS)
                  </span>
                </>
              ) : (
                <span>Shaban Cloud RADIUS</span>
              )}
            </h2>
            <span
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-0.5 text-[11px] font-bold ${
                tenantData.setup.linked
                  ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
                  : 'border-slate-700 bg-slate-900 text-slate-300'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  tenantData.setup.linked ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'
                }`}
              />
              <span>
                {tenantData.setup.linked
                  ? lang === 'ar'
                    ? 'السيرفر مربوط'
                    : 'Server Linked'
                  : lang === 'ar'
                  ? 'بانتظار الربط'
                  : 'Ready to Link'}
              </span>
            </span>
          </div>
          <p className="text-xs text-slate-400">
            {lang === 'ar'
              ? 'إدارة مركزية معزولة بالكامل لمشتركي الـ PPPoE وبطاقات الهوتسبوت والموزعين دون تحميل ذاكرة الراوتر.'
              : 'Tenant-isolated Cloud RADIUS control center for Hotspot vouchers, PPPoE homes, resellers, and accounting.'}
          </p>
        </div>

        <div className="flex items-center gap-2 text-[11px]">
          <span className="rounded-xl border border-indigo-500/30 bg-[#050A18]/80 px-3 py-1.5 font-mono text-indigo-300" dir="ltr">
            NAS: {tenantUuid.slice(0, 14)}
          </span>
          {cloudSynced && (
            <span className="rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1.5 font-bold text-cyan-300">
              {lang === 'ar' ? 'متزامن سحابياً' : 'Cloud Synced'}
            </span>
          )}
        </div>
      </div>

      {/* Top Live RADIUS KPI Summary Bar */}
      <div
        data-testid="radius-kpi-bar"
        className="no-print grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3"
      >
        {/* 1. Online Subscribers / Vouchers */}
        <div className="noc-glass rounded-2xl p-3.5 sm:p-4 flex items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <p className="text-[11px] font-semibold text-slate-400">
              {lang === 'ar' ? 'المتصلون الآن (Subscribers + Vouchers)' : 'Online Subscribers & Vouchers'}
            </p>
            <p className="font-mono text-2xl font-black text-emerald-300 tabular-nums" dir="ltr">
              {kpis.onlineTotal}
            </p>
            <p className="text-[11px] text-slate-400 font-mono" dir="ltr">
              PPPoE: {kpis.onlineSubscribers} · Hotspot: {kpis.onlineVouchers}
            </p>
          </div>
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-emerald-400/30 bg-emerald-500/10 text-emerald-300">
            <Wifi className="h-5 w-5" />
          </div>
        </div>

        {/* 2. Unused vs Active Vouchers */}
        <div className="noc-glass rounded-2xl p-4 flex items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <p className="text-[11px] font-semibold text-slate-400">
              {lang === 'ar' ? 'بطاقات جديدة مقابل الشغالة' : 'Unused vs Active Vouchers'}
            </p>
            <p className="font-mono text-2xl font-black text-cyan-300 tabular-nums" dir="ltr">
              {kpis.unusedVouchers} <span className="text-sm font-bold text-slate-500">/</span>{' '}
              <span className="text-indigo-300">{kpis.activeVouchers}</span>
            </p>
            <p className="text-[11px] text-slate-400">
              {lang === 'ar' ? 'جديدة 🟢 / شغالة الآن 🔵' : 'Unused 🟢 / Active 🔵'}
            </p>
          </div>
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-cyan-400/30 bg-cyan-500/10 text-cyan-300">
            <Ticket className="h-5 w-5" />
          </div>
        </div>

        {/* 3. Expired / Expiring <24h Alerts */}
        <div className="noc-glass rounded-2xl p-4 flex items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <p className="text-[11px] font-semibold text-slate-400">
              {lang === 'ar' ? 'منتهية / تنبيه انتهاء <24 ساعة' : 'Expired / Expiring <24h'}
            </p>
            <p className="font-mono text-2xl font-black text-amber-300 tabular-nums" dir="ltr">
              {kpis.expiredCount} <span className="text-sm font-bold text-slate-500">/</span>{' '}
              <span className="text-rose-300">{kpis.expiringSoon24hCount}</span>
            </p>
            <p className="text-[11px] text-slate-400">
              {lang === 'ar' ? 'منتهي 🔴 / خلال 24 ساعة ⏳' : 'Expired / Expiring <24h'}
            </p>
          </div>
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-amber-400/30 bg-amber-500/10 text-amber-300">
            <AlertTriangle className="h-5 w-5" />
          </div>
        </div>

        {/* 4. Total Cash & Debt Revenue */}
        <div className="noc-glass rounded-2xl p-4 flex items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <p className="text-[11px] font-semibold text-slate-400">
              {lang === 'ar' ? 'إجمالي الإيرادات (نقدي + ذمم)' : 'Total Cash & Debt Revenue'}
            </p>
            <div className="space-y-0.5">
              {displayCurrencies.map((cur) => {
                const cash = kpis.cashRevenueByCurrency[cur] || 0;
                const debt = kpis.debtRevenueByCurrency[cur] || 0;
                return (
                  <p key={cur} className="font-mono text-xs font-extrabold text-white tabular-nums" dir="ltr">
                    <span className="text-emerald-300">{cash.toLocaleString()}</span>{' '}
                    <span className="text-slate-500">+</span>{' '}
                    <span className="text-amber-300">{debt.toLocaleString()}</span>{' '}
                    <span className="text-indigo-300">{cur}</span>
                  </p>
                );
              })}
            </div>
            <p className="text-[11px] text-slate-400">
              {lang === 'ar' ? 'نقدي (أخضر) + ذمم (كهرماني)' : 'Cash (green) + Debt (amber)'}
            </p>
          </div>
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-indigo-400/30 bg-indigo-500/10 text-indigo-300">
            <Banknote className="h-5 w-5" />
          </div>
        </div>
      </div>

      {/* 6 Specialized Sub-Tabs Navigation */}
      <div
        role="tablist"
        aria-label={lang === 'ar' ? 'أقسام الراديوس السحابي' : 'Cloud RADIUS Tabs'}
        className="no-print flex flex-wrap items-center gap-1.5 rounded-2xl border border-indigo-500/20 bg-[#0B142B]/85 p-1.5"
      >
        {subTabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onSelectTab(tab.id)}
              className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
                active
                  ? 'bg-gradient-to-r from-indigo-400 to-cyan-400 text-slate-950 shadow-[0_0_16px_rgba(99,102,241,0.3)]'
                  : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span>{lang === 'ar' ? tab.labelAr : tab.labelEn}</span>
            </button>
          );
        })}
      </div>

      {/* Backup & Bulk Import Panel (Excel & DMA) */}
      <RadiusBackupImportPanel
        lang={lang}
        tenantUuid={tenantUuid}
        plans={tenantData.plans}
        vouchers={tenantData.vouchers}
        subscribers={tenantData.subscribers}
        cards={tenantData.cards}
        onImportedCards={handleImportedCards}
      />

      {/* Active Sub-Tab Content */}
      {activeTab === 'radius_setup' && (
        <RadiusSetupTab
          lang={lang}
          mode={mode}
          activeRouter={activeRouter}
          tenantUuid={tenantUuid}
          radiusSettings={radiusSettings}
          setup={tenantData.setup}
          liveTelemetrySerial={liveTelemetrySerial}
          boundSerial={tenantData.bound_router_serial || tenantData.setup.boundRouterSerial}
          onBoundSerialDetected={onRouterSerialBound}
          onUpdateSetup={(next: RadiusSetupState) => updateSection('setup', next)}
          onSaveToVault={onSaveToVault}
        />
      )}

      {activeTab === 'radius_profiles' && (
        <RadiusProfilesTab
          lang={lang}
          plans={tenantData.plans}
          onSavePlans={(next: RadiusPlan[]) => updateSection('plans', next)}
        />
      )}

      {activeTab === 'radius_vouchers' && (
        <RadiusVouchersTab
          lang={lang}
          plans={tenantData.plans}
          vouchers={tenantData.vouchers}
          onSaveVouchers={(next: RadiusVoucher[]) => updateSection('vouchers', next)}
          resellers={tenantData.resellers}
          onSaveResellers={(next: RadiusReseller[]) => updateSection('resellers', next)}
          cardDesign={tenantData.cardDesign}
          onUpdateCardDesign={(next: RadiusCardDesignConfig) => updateSection('cardDesign', next)}
        />
      )}

      {activeTab === 'radius_pppoe' && (
        <RadiusPppoeTab
          lang={lang}
          mode={mode}
          activeRouter={activeRouter}
          tenantUuid={tenantUuid}
          networkTitle={portalNetworkName}
          plans={tenantData.plans}
          subscribers={tenantData.subscribers}
          onSaveSubscribers={(next: RadiusPppoeSubscriber[]) => updateSection('subscribers', next)}
          liveInventory={liveInventory}
        />
      )}

      {activeTab === 'radius_resellers' && (
        <RadiusResellersTab
          lang={lang}
          resellers={tenantData.resellers}
          onSaveResellers={(next: RadiusReseller[]) => updateSection('resellers', next)}
          plans={tenantData.plans}
          vouchers={tenantData.vouchers}
          onSaveVouchers={(next: RadiusVoucher[]) => updateSection('vouchers', next)}
        />
      )}

      {activeTab === 'radius_reports' && (
        <RadiusReportsTab
          lang={lang}
          sessions={tenantData.sessions}
          vouchers={tenantData.vouchers}
          subscribers={tenantData.subscribers}
        />
      )}
    </div>
  );
};
