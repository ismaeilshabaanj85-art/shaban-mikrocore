import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  Cloud,
  Eye,
  GitBranch,
  Lock,
  Ticket,
  Users,
  Wifi,
} from 'lucide-react';
import {
  AppMode,
  CurrencyCode,
  CpeDevice,
  ExchangeRates,
  FinanceTransaction,
  GeneratedVoucher,
  Language,
  ModuleId,
  PppoeSubscriber,
  RadiusCardDesignConfig,
  RadiusCloudCardRecord,
  RadiusModuleTabId,
  RadiusPlan,
  RadiusPppoeSubscriber,
  RadiusReseller,
  RadiusSetupState,
  RadiusSubBranch,
  RadiusTenantData,
  RadiusVoucher,
  ResellerAccount,
  RouterProfile,
  SessionAccountType,
  SessionUser,
  SystemRadiusSettings,
  TelegramBotConfig,
  TowerNode,
} from '../../types/mikrocore';
import {
  computeRadiusKpis,
  createSeedRadiusTenantData,
  DEFAULT_SYSTEM_RADIUS_SETTINGS,
  detectHotspotLoginHost,
  getSubscriberLifecycleStatus,
  sanitizeFirebaseCardKey,
} from '../../engine/radiusEngine';
import {
  BranchTaggedPlan,
  BranchTaggedVoucher,
  RoutedImportBatch,
  aggregateMasterAndBranchPlans,
  aggregateMasterAndBranchVouchers,
  createCleanBranchRadiusData,
} from '../../engine/branchEngine';
import {
  BranchLiveRouterStatus,
  RouterCloudInventory,
  RouterCloudTelemetry,
  cloudBatchPatchRadiusCards,
  cloudFetchAllBranches,
  cloudFetchBranchData,
  cloudFetchBranchLiveStatus,
  cloudFetchRadiusTenantData,
  cloudFetchSystemRadiusSettings,
  cloudSaveBranchRadiusSection,
  cloudSaveRadiusSection,
  cloudSendRouterCommand,
  ensureCpeProxyNatRuleOnce,
  openCustomerRouterPortal,
} from '../../utils/firebaseCloud';
import {
  loadSystemRadiusSettings,
  loadTenantRadiusData,
  saveSystemRadiusSettings,
  saveTenantRadiusData,
} from '../../utils/storage';
import {
  canAccessPermissionsPanel,
  isModuleGroupAuthorized,
  isModuleGroupReadOnly,
} from '../../utils/rbac';
import { RadiusSetupTab } from './radius/RadiusSetupTab';
import { RadiusProfilesTab } from './radius/RadiusProfilesTab';
import { RadiusVouchersTab } from './radius/RadiusVouchersTab';
import { RadiusPppoeTab } from './radius/RadiusPppoeTab';
import { RadiusResellersTab } from './radius/RadiusResellersTab';
import { RadiusReportsTab } from './radius/RadiusReportsTab';
import { RadiusBranchesTab } from './radius/RadiusBranchesTab';
import { RadiusBackupImportPanel } from './radius/RadiusBackupImportPanel';
import { FinancePosModule } from './FinancePosModule';
import { TowersAutomationModule } from './TowersAutomationModule';

export interface CloudRadiusFinanceBundle {
  resellers: ResellerAccount[];
  onSaveResellers: (list: ResellerAccount[]) => void;
  transactions: FinanceTransaction[];
  onSaveTransactions: (list: FinanceTransaction[]) => void;
  rates: ExchangeRates;
  onSaveRates: (rates: ExchangeRates) => void;
  subscribers: PppoeSubscriber[];
  onSaveSubscribers: (list: PppoeSubscriber[]) => void;
}

export interface CloudRadiusTowersBundle {
  towers: TowerNode[];
  onSaveTowers: (list: TowerNode[]) => void;
  cpes: CpeDevice[];
  onSaveCpes: (list: CpeDevice[]) => void;
  telegram: TelegramBotConfig;
  onSaveTelegram: (cfg: TelegramBotConfig) => void;
  vouchers: GeneratedVoucher[];
  onSaveVouchers: (list: GeneratedVoucher[]) => void;
  resellers: ResellerAccount[];
  onSaveResellers: (list: ResellerAccount[]) => void;
}

interface CloudRadiusModuleProps {
  activeTab: RadiusModuleTabId | 'finance' | 'towers';
  onSelectTab: (tab: ModuleId) => void;
  lang: Language;
  mode: AppMode;
  user?: SessionUser;
  activeRouter: RouterProfile;
  tenantUuid: string;
  accountType?: SessionAccountType;
  parentTenantUuid?: string;
  branchId?: string;
  branchName?: string;
  expiryDate?: string;
  portalNetworkName: string;
  portalSupportPhone: string;
  liveInventory: RouterCloudInventory | null;
  liveTelemetry?: RouterCloudTelemetry | null;
  liveTelemetrySerial?: string | null;
  allowedModules?: string[];
  financeBundle?: CloudRadiusFinanceBundle;
  towersBundle?: CloudRadiusTowersBundle;
  onRouterSerialBound?: (serial: string) => void;
  onSaveToVault: (name: string, content: string, type: 'rsc' | 'backup') => void;
}

function buildCardsMapFromVouchers(
  vouchers: RadiusVoucher[]
): Record<string, RadiusCloudCardRecord> {
  const map: Record<string, RadiusCloudCardRecord> = {};
  const nowMs = Date.now();
  for (const v of vouchers) {
    const key = sanitizeFirebaseCardKey(v.code);
    const totalBytes = v.dataQuotaGb > 0 ? Math.round(v.dataQuotaGb * 1024 ** 3) : 0;
    const remBytes =
      totalBytes > 0 ? Math.max(0, totalBytes - Math.max(0, Number(v.usedBytes) || 0)) : 0;
    const remSec = Math.max(
      0,
      (Number(v.durationSeconds) || 0) - Math.max(0, Number(v.uptimeSeconds) || 0)
    );
    map[key] = {
      username: v.code,
      password: v.password || v.code,
      package: v.planName,
      service: v.serviceMode || 'hotspot',
      status: v.status,
      remaining_time_seconds: remSec,
      remaining_data_bytes: remBytes,
      expiration_date: v.expiresAt || '',
      created_at: v.createdAt || new Date(nowMs).toISOString(),
      planId: v.planId,
      speedLabel: v.speedLabel,
      price: v.price,
      currency: v.currency,
      paymentType: v.paymentType,
      updatedAt: nowMs,
    };
  }
  return map;
}

export const CloudRadiusModule: React.FC<CloudRadiusModuleProps> = ({
  activeTab,
  onSelectTab,
  lang,
  mode,
  user,
  activeRouter,
  tenantUuid,
  accountType = 'standard',
  parentTenantUuid,
  branchId,
  branchName,
  expiryDate,
  portalNetworkName,
  portalSupportPhone,
  liveInventory,
  liveTelemetry,
  liveTelemetrySerial,
  allowedModules,
  financeBundle,
  towersBundle,
  onRouterSerialBound,
  onSaveToVault,
}) => {
  const isSubReseller =
    accountType === 'sub_reseller' && Boolean(parentTenantUuid && branchId);
  const isMasterReseller = accountType === 'reseller' && !isSubReseller;
  const branchContext = useMemo(
    () =>
      isSubReseller && parentTenantUuid && branchId
        ? { parentTenantUuid, branchId }
        : undefined,
    [isSubReseller, parentTenantUuid, branchId]
  );

  const createInitialTenantData = useCallback((): RadiusTenantData => {
    if (isSubReseller && branchId) {
      return createCleanBranchRadiusData({
        branchId,
        branchName: branchName || portalNetworkName,
        supportPhone: portalSupportPhone,
      });
    }
    return createSeedRadiusTenantData(tenantUuid, portalNetworkName, portalSupportPhone);
  }, [isSubReseller, branchId, branchName, tenantUuid, portalNetworkName, portalSupportPhone]);

  const [radiusSettings, setRadiusSettings] = useState<SystemRadiusSettings>(() =>
    loadSystemRadiusSettings()
  );
  const [tenantData, setTenantData] = useState<RadiusTenantData>(() =>
    loadTenantRadiusData(tenantUuid, createInitialTenantData)
  );
  const [cloudSynced, setCloudSynced] = useState<boolean>(false);

  // Master Reseller state (strictly inert for standard and sub_reseller accounts)
  const [branches, setBranches] = useState<RadiusSubBranch[]>([]);
  const [branchLiveStatuses, setBranchLiveStatuses] = useState<
    Record<string, BranchLiveRouterStatus>
  >({});
  const [selectedBranchFilter, setSelectedBranchFilter] = useState<'all' | string>('all');

  // Reload isolated tenant/branch namespace if identity changes
  useEffect(() => {
    setTenantData(loadTenantRadiusData(tenantUuid, createInitialTenantData));
    setSelectedBranchFilter('all');
    setBranches([]);
    setBranchLiveStatuses({});
  }, [tenantUuid, createInitialTenantData]);

  // Guard: non-reseller users must never sit on radius_branches
  useEffect(() => {
    if (activeTab === 'radius_branches' && !isMasterReseller) {
      onSelectTab('radius_setup');
    }
  }, [activeTab, isMasterReseller, onSelectTab]);

  const refreshBranchesAndLiveStatuses = useCallback(async () => {
    if (!isMasterReseller) return;
    const branchesRes = await cloudFetchAllBranches(tenantUuid);
    if (!branchesRes.ok) return;
    setBranches(branchesRes.branches);

    const statusEntries = await Promise.all(
      branchesRes.branches.map(async (b) => {
        const stRes = await cloudFetchBranchLiveStatus(b.branchId);
        return [b.branchId, stRes.ok ? stRes.status : null] as const;
      })
    );
    setBranchLiveStatuses((prev) => {
      const next = { ...prev };
      for (const [bId, status] of statusEntries) {
        if (status) next[bId] = status;
      }
      return next;
    });
  }, [isMasterReseller, tenantUuid]);

  // Hydrate central VPS RADIUS settings & tenant/branch /radius_data from Firebase RTDB
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (isSubReseller && parentTenantUuid && branchId) {
        const [sysRes, branchRes] = await Promise.all([
          cloudFetchSystemRadiusSettings(),
          cloudFetchBranchData(parentTenantUuid, branchId),
        ]);
        if (cancelled) return;

        if (sysRes.ok && sysRes.settings) {
          setRadiusSettings(sysRes.settings);
          saveSystemRadiusSettings(sysRes.settings);
        } else {
          setRadiusSettings((prev) => prev || DEFAULT_SYSTEM_RADIUS_SETTINGS);
        }

        if (branchRes.ok) {
          setCloudSynced(true);
          if (branchRes.branch) {
            const remote = branchRes.branch;
            const merged: RadiusTenantData = {
              setup: remote.setup
                ? {
                    linked: Boolean(remote.setup.linked),
                    linkedRouterId: remote.setup.linkedRouterId,
                    linkedAt: remote.setup.linkedAt,
                    bruteForceShield: Boolean(remote.setup.bruteForceShield),
                    boundRouterSerial: remote.setup.boundRouterSerial,
                  }
                : { linked: false, bruteForceShield: false },
              plans: Array.isArray(remote.plans) ? remote.plans : [],
              vouchers: Array.isArray(remote.vouchers) ? remote.vouchers : [],
              subscribers: Array.isArray(remote.subscribers) ? remote.subscribers : [],
              resellers: Array.isArray(remote.resellers) ? remote.resellers : [],
              sessions: Array.isArray(remote.sessions) ? remote.sessions : [],
              cardDesign: remote.cardDesign
                ? { ...createInitialTenantData().cardDesign, ...remote.cardDesign }
                : createInitialTenantData().cardDesign,
              cards:
                remote.cards && typeof remote.cards === 'object' && !Array.isArray(remote.cards)
                  ? remote.cards
                  : undefined,
              bound_router_serial: remote.bound_router_serial,
            };
            saveTenantRadiusData(tenantUuid, merged);
            setTenantData(merged);
            if (remote.bound_router_serial) {
              onRouterSerialBound?.(remote.bound_router_serial);
            }
          }
        }
        return;
      }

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
          if (
            typeof dataRes.data.bound_router_serial === 'string' &&
            dataRes.data.bound_router_serial.trim()
          ) {
            onRouterSerialBound?.(dataRes.data.bound_router_serial.trim());
          }
        }
      }

      if (isMasterReseller) {
        await refreshBranchesAndLiveStatuses();
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [
    tenantUuid,
    isSubReseller,
    isMasterReseller,
    parentTenantUuid,
    branchId,
    createInitialTenantData,
    refreshBranchesAndLiveStatuses,
    onRouterSerialBound,
  ]);

  // Periodically refresh Master Reseller branch heartbeats (60s window) when viewing sub-branches
  useEffect(() => {
    if (!isMasterReseller || activeTab !== 'radius_branches') return;
    void refreshBranchesAndLiveStatuses();
    const timer = window.setInterval(() => {
      void refreshBranchesAndLiveStatuses();
    }, 15_000);
    return () => {
      window.clearInterval(timer);
    };
  }, [isMasterReseller, activeTab, refreshBranchesAndLiveStatuses]);

  // Keep selectedBranchFilter valid if branches change
  useEffect(() => {
    if (
      selectedBranchFilter !== 'all' &&
      !branches.some((b) => b.branchId === selectedBranchFilter)
    ) {
      setSelectedBranchFilter('all');
    }
  }, [branches, selectedBranchFilter]);

  const radiusReadOnly = useMemo(
    () =>
      user
        ? isModuleGroupReadOnly(user, 'radius')
        : isModuleGroupReadOnly({ role: 'customer', allowedModules }, 'radius'),
    [user, allowedModules]
  );

  const towersFinanceReadOnly = useMemo(
    () =>
      user
        ? isModuleGroupReadOnly(user, 'towers_finance')
        : isModuleGroupReadOnly({ role: 'customer', allowedModules }, 'towers_finance'),
    [user, allowedModules]
  );

  const updateSection = useCallback(
    <K extends keyof RadiusTenantData>(section: K, value: RadiusTenantData[K]) => {
      if (radiusReadOnly && section !== 'sessions') return;
      setTenantData((prev) => {
        const next: RadiusTenantData = { ...prev, [section]: value };
        saveTenantRadiusData(tenantUuid, next);
        return next;
      });
      if (isSubReseller && parentTenantUuid && branchId) {
        void cloudSaveBranchRadiusSection(parentTenantUuid, branchId, section, value);
      } else {
        void cloudSaveRadiusSection(tenantUuid, section, value);
      }
    },
    [radiusReadOnly, tenantUuid, isSubReseller, parentTenantUuid, branchId]
  );

  const selectedBranchObj = useMemo(
    () =>
      isMasterReseller && selectedBranchFilter !== 'all'
        ? branches.find((b) => b.branchId === selectedBranchFilter) || null
        : null,
    [isMasterReseller, selectedBranchFilter, branches]
  );

  // Scoped plans & vouchers for Master Reseller branch filtering (100% transparent for standard & sub_reseller)
  const visiblePlans: BranchTaggedPlan[] = useMemo(() => {
    if (!isMasterReseller) return tenantData.plans;
    return aggregateMasterAndBranchPlans({
      masterPlans: tenantData.plans,
      branches,
      filterBranchId: selectedBranchFilter,
    });
  }, [isMasterReseller, tenantData.plans, branches, selectedBranchFilter]);

  const visibleVouchers: BranchTaggedVoucher[] = useMemo(() => {
    if (!isMasterReseller) return tenantData.vouchers;
    return aggregateMasterAndBranchVouchers({
      masterVouchers: tenantData.vouchers,
      branches,
      filterBranchId: selectedBranchFilter,
    });
  }, [isMasterReseller, tenantData.vouchers, branches, selectedBranchFilter]);

  const visibleSubscribers: RadiusPppoeSubscriber[] = useMemo(() => {
    if (!isMasterReseller) return tenantData.subscribers;
    if (selectedBranchObj) return selectedBranchObj.subscribers || [];
    return [
      ...tenantData.subscribers,
      ...branches.flatMap((b) => b.subscribers || []),
    ];
  }, [isMasterReseller, selectedBranchObj, tenantData.subscribers, branches]);

  const visibleSessions = useMemo(() => {
    if (!isMasterReseller) return tenantData.sessions;
    if (selectedBranchObj) return selectedBranchObj.sessions || [];
    return [
      ...tenantData.sessions,
      ...branches.flatMap((b) => b.sessions || []),
    ];
  }, [isMasterReseller, selectedBranchObj, tenantData.sessions, branches]);

  const visibleCards = useMemo(() => {
    if (!isMasterReseller) return tenantData.cards;
    if (selectedBranchObj) return selectedBranchObj.cards;
    const merged: Record<string, RadiusCloudCardRecord> = { ...(tenantData.cards || {}) };
    for (const b of branches) {
      if (b.cards) {
        Object.assign(merged, b.cards);
      }
    }
    return merged;
  }, [isMasterReseller, selectedBranchObj, tenantData.cards, branches]);

  // Master Reseller bidirectional plan handlers
  const handleUpsertPlan = useCallback(
    (plan: RadiusPlan, isEdit: boolean, targetBranchId?: string) => {
      if (radiusReadOnly) return;
      if (!isMasterReseller) {
        const next = isEdit
          ? tenantData.plans.map((p) => (p.id === plan.id ? plan : p))
          : [plan, ...tenantData.plans];
        updateSection('plans', next);
        return;
      }

      const effectiveBranchId = isEdit
        ? targetBranchId
        : selectedBranchFilter !== 'all'
        ? selectedBranchFilter
        : undefined;

      if (effectiveBranchId) {
        let nextBranchPlans: RadiusPlan[] = [];
        setBranches((prev) =>
          prev.map((b) => {
            if (b.branchId !== effectiveBranchId) return b;
            nextBranchPlans = isEdit
              ? (b.plans || []).map((p) => (p.id === plan.id ? plan : p))
              : [plan, ...(b.plans || [])];
            return { ...b, plans: nextBranchPlans };
          })
        );
        void cloudSaveBranchRadiusSection(tenantUuid, effectiveBranchId, 'plans', nextBranchPlans);
        return;
      }

      const nextMasterPlans = isEdit
        ? tenantData.plans.map((p) => (p.id === plan.id ? plan : p))
        : [plan, ...tenantData.plans];
      updateSection('plans', nextMasterPlans);
    },
    [radiusReadOnly, isMasterReseller, selectedBranchFilter, tenantData.plans, tenantUuid, updateSection]
  );

  const handleDeleteTaggedPlan = useCallback(
    (plan: BranchTaggedPlan) => {
      if (radiusReadOnly) return;
      if (isMasterReseller && plan.branchId) {
        let nextBranchPlans: RadiusPlan[] = [];
        setBranches((prev) =>
          prev.map((b) => {
            if (b.branchId !== plan.branchId) return b;
            nextBranchPlans = (b.plans || []).filter((p) => p.id !== plan.id);
            return { ...b, plans: nextBranchPlans };
          })
        );
        void cloudSaveBranchRadiusSection(tenantUuid, plan.branchId, 'plans', nextBranchPlans);
        return;
      }
      updateSection(
        'plans',
        tenantData.plans.filter((p) => p.id !== plan.id)
      );
    },
    [radiusReadOnly, isMasterReseller, tenantUuid, tenantData.plans, updateSection]
  );

  // Bidirectional voucher batch generation (standard, sub_reseller, or Master Reseller targeting branch or root)
  const handleGenerateVouchersBatch = useCallback(
    (generated: RadiusVoucher[]) => {
      if (radiusReadOnly) return;
      const cardsPatch = buildCardsMapFromVouchers(generated);

      if (isMasterReseller && selectedBranchFilter !== 'all') {
        let nextBranchVouchers: RadiusVoucher[] = [];
        setBranches((prev) =>
          prev.map((b) => {
            if (b.branchId !== selectedBranchFilter) return b;
            nextBranchVouchers = [...generated, ...(b.vouchers || [])].slice(0, 5000);
            return {
              ...b,
              vouchers: nextBranchVouchers,
              cards: { ...(b.cards || {}), ...cardsPatch },
            };
          })
        );
        void cloudSaveBranchRadiusSection(
          tenantUuid,
          selectedBranchFilter,
          'vouchers',
          nextBranchVouchers
        );
        void cloudBatchPatchRadiusCards(tenantUuid, cardsPatch, 4000, {
          parentTenantUuid: tenantUuid,
          branchId: selectedBranchFilter,
        });
        return;
      }

      let nextVouchers: RadiusVoucher[] = [];
      setTenantData((prev) => {
        nextVouchers = [...generated, ...prev.vouchers].slice(0, 5000);
        const next: RadiusTenantData = {
          ...prev,
          vouchers: nextVouchers,
          cards: { ...(prev.cards || {}), ...cardsPatch },
        };
        saveTenantRadiusData(tenantUuid, next);
        return next;
      });

      if (isSubReseller && parentTenantUuid && branchId) {
        void cloudSaveBranchRadiusSection(parentTenantUuid, branchId, 'vouchers', nextVouchers);
        void cloudBatchPatchRadiusCards(tenantUuid, cardsPatch, 4000, branchContext);
      } else {
        void cloudSaveRadiusSection(tenantUuid, 'vouchers', nextVouchers);
        void cloudBatchPatchRadiusCards(tenantUuid, cardsPatch, 4000);
      }
    },
    [
      radiusReadOnly,
      isMasterReseller,
      isSubReseller,
      selectedBranchFilter,
      tenantUuid,
      parentTenantUuid,
      branchId,
      branchContext,
    ]
  );

  const handleUpdateTaggedVoucher = useCallback(
    (updated: BranchTaggedVoucher) => {
      if (radiusReadOnly) return;
      const { branchId: tagBranchId, branchName: _tagName, ...cleanVoucher } = updated;
      const cardPatch = buildCardsMapFromVouchers([cleanVoucher]);

      if (isMasterReseller && tagBranchId) {
        let nextBranchVouchers: RadiusVoucher[] = [];
        setBranches((prev) =>
          prev.map((b) => {
            if (b.branchId !== tagBranchId) return b;
            nextBranchVouchers = (b.vouchers || []).map((v) =>
              v.id === cleanVoucher.id ? cleanVoucher : v
            );
            return {
              ...b,
              vouchers: nextBranchVouchers,
              cards: { ...(b.cards || {}), ...cardPatch },
            };
          })
        );
        void cloudSaveBranchRadiusSection(tenantUuid, tagBranchId, 'vouchers', nextBranchVouchers);
        void cloudBatchPatchRadiusCards(tenantUuid, cardPatch, 4000, {
          parentTenantUuid: tenantUuid,
          branchId: tagBranchId,
        });
        return;
      }

      const nextVouchers = tenantData.vouchers.map((v) =>
        v.id === cleanVoucher.id ? cleanVoucher : v
      );
      updateSection('vouchers', nextVouchers);
      void cloudBatchPatchRadiusCards(tenantUuid, cardPatch, 4000, branchContext);
    },
    [radiusReadOnly, isMasterReseller, tenantUuid, tenantData.vouchers, updateSection, branchContext]
  );

  const handleClearVisibleVouchers = useCallback(() => {
    if (radiusReadOnly) return;
    if (isMasterReseller && selectedBranchFilter !== 'all') {
      setBranches((prev) =>
        prev.map((b) => (b.branchId === selectedBranchFilter ? { ...b, vouchers: [] } : b))
      );
      void cloudSaveBranchRadiusSection(tenantUuid, selectedBranchFilter, 'vouchers', []);
      return;
    }
    updateSection('vouchers', []);
  }, [radiusReadOnly, isMasterReseller, selectedBranchFilter, tenantUuid, updateSection]);

  const handleMergeAutoCreatedPlans = useCallback(
    (autoPlans: RadiusPlan[]) => {
      if (radiusReadOnly || !autoPlans || autoPlans.length === 0) return;

      const mergePlansList = (existing: RadiusPlan[]): RadiusPlan[] => {
        const seenNames = new Set(existing.map((p) => p.name.trim().toLowerCase()));
        const seenIds = new Set(existing.map((p) => p.id));
        const additions = autoPlans.filter((ap) => {
          const n = ap.name.trim().toLowerCase();
          if (!n || seenNames.has(n) || seenIds.has(ap.id)) return false;
          seenNames.add(n);
          seenIds.add(ap.id);
          return true;
        });
        return additions.length > 0 ? [...existing, ...additions] : existing;
      };

      if (isMasterReseller && selectedBranchFilter !== 'all') {
        let nextBranchPlans: RadiusPlan[] = [];
        let changed = false;
        setBranches((prev) =>
          prev.map((b) => {
            if (b.branchId !== selectedBranchFilter) return b;
            const merged = mergePlansList(b.plans || []);
            if (merged !== (b.plans || [])) {
              changed = true;
              nextBranchPlans = merged;
              return { ...b, plans: merged };
            }
            return b;
          })
        );
        if (changed) {
          void cloudSaveBranchRadiusSection(
            tenantUuid,
            selectedBranchFilter,
            'plans',
            nextBranchPlans
          );
        }
        return;
      }

      let nextPlansSnapshot: RadiusPlan[] | null = null;
      setTenantData((prev) => {
        const merged = mergePlansList(prev.plans);
        if (merged === prev.plans) return prev;
        nextPlansSnapshot = merged;
        const next: RadiusTenantData = { ...prev, plans: merged };
        saveTenantRadiusData(tenantUuid, next);
        return next;
      });
      if (nextPlansSnapshot) {
        if (isSubReseller && parentTenantUuid && branchId) {
          void cloudSaveBranchRadiusSection(
            parentTenantUuid,
            branchId,
            'plans',
            nextPlansSnapshot
          );
        } else {
          void cloudSaveRadiusSection(tenantUuid, 'plans', nextPlansSnapshot);
        }
      }
    },
    [
      radiusReadOnly,
      isMasterReseller,
      isSubReseller,
      selectedBranchFilter,
      tenantUuid,
      parentTenantUuid,
      branchId,
    ]
  );

  const handleImportedCards = useCallback(
    (imported: {
      vouchers: RadiusVoucher[];
      cardsMap: Record<string, RadiusCloudCardRecord>;
      autoCreatedPlans?: RadiusPlan[];
    }) => {
      if (radiusReadOnly) return;
      if (imported.autoCreatedPlans && imported.autoCreatedPlans.length > 0) {
        handleMergeAutoCreatedPlans(imported.autoCreatedPlans);
      }
      const importedByCode = new Map(
        imported.vouchers.map((v) => [v.code.trim().toLowerCase(), v])
      );

      if (isMasterReseller && selectedBranchFilter !== 'all') {
        let nextBranchVouchers: RadiusVoucher[] = [];
        setBranches((prev) =>
          prev.map((b) => {
            if (b.branchId !== selectedBranchFilter) return b;
            const kept = (b.vouchers || []).filter(
              (v) => !importedByCode.has(v.code.trim().toLowerCase())
            );
            nextBranchVouchers = [...imported.vouchers, ...kept].slice(0, 5000);
            return {
              ...b,
              vouchers: nextBranchVouchers,
              cards: { ...(b.cards || {}), ...imported.cardsMap },
            };
          })
        );
        if (nextBranchVouchers.length > 0) {
          void cloudSaveBranchRadiusSection(
            tenantUuid,
            selectedBranchFilter,
            'vouchers',
            nextBranchVouchers
          );
        }
        return;
      }

      let nextVouchersSnapshot: RadiusVoucher[] = [];
      setTenantData((prev) => {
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
        if (isSubReseller && parentTenantUuid && branchId) {
          void cloudSaveBranchRadiusSection(
            parentTenantUuid,
            branchId,
            'vouchers',
            nextVouchersSnapshot
          );
        } else {
          void cloudSaveRadiusSection(tenantUuid, 'vouchers', nextVouchersSnapshot);
        }
      }
    },
    [
      radiusReadOnly,
      isMasterReseller,
      isSubReseller,
      selectedBranchFilter,
      tenantUuid,
      parentTenantUuid,
      branchId,
      handleMergeAutoCreatedPlans,
    ]
  );

  const handleImportedRoutedCards = useCallback(
    (routed: RoutedImportBatch) => {
      if (radiusReadOnly) return;
      if (routed.main.vouchers.length > 0) {
        const mainImportedCodes = new Set(
          routed.main.vouchers.map((v) => v.code.trim().toLowerCase())
        );
        const keptMain = tenantData.vouchers.filter(
          (v) => !mainImportedCodes.has(v.code.trim().toLowerCase())
        );
        const nextMainVouchers = [...routed.main.vouchers, ...keptMain].slice(0, 5000);
        setTenantData((prev) => {
          const prevKept = prev.vouchers.filter(
            (v) => !mainImportedCodes.has(v.code.trim().toLowerCase())
          );
          const next: RadiusTenantData = {
            ...prev,
            vouchers: [...routed.main.vouchers, ...prevKept].slice(0, 5000),
            cards: {
              ...(prev.cards || {}),
              ...routed.main.cardsMap,
            },
          };
          saveTenantRadiusData(tenantUuid, next);
          return next;
        });
        void cloudSaveRadiusSection(tenantUuid, 'vouchers', nextMainVouchers);
      }

      const branchBuckets = Object.values(routed.byBranch).filter(
        (b) => b.vouchers.length > 0
      );
      if (branchBuckets.length > 0) {
        const bucketMap = new Map(branchBuckets.map((b) => [b.branchId, b]));
        for (const bucket of branchBuckets) {
          const existingBranch = branches.find((b) => b.branchId === bucket.branchId);
          const importedCodes = new Set(
            bucket.vouchers.map((v) => v.code.trim().toLowerCase())
          );
          const kept = (existingBranch?.vouchers || []).filter(
            (v) => !importedCodes.has(v.code.trim().toLowerCase())
          );
          const nextBranchVouchers = [...bucket.vouchers, ...kept].slice(0, 5000);
          void cloudSaveBranchRadiusSection(
            tenantUuid,
            bucket.branchId,
            'vouchers',
            nextBranchVouchers
          );
        }

        setBranches((prev) =>
          prev.map((b) => {
            const bucket = bucketMap.get(b.branchId);
            if (!bucket) return b;
            const importedCodes = new Set(
              bucket.vouchers.map((v) => v.code.trim().toLowerCase())
            );
            const kept = (b.vouchers || []).filter(
              (v) => !importedCodes.has(v.code.trim().toLowerCase())
            );
            return {
              ...b,
              vouchers: [...bucket.vouchers, ...kept].slice(0, 5000),
              cards: { ...(b.cards || {}), ...bucket.cardsMap },
            };
          })
        );
      }
    },
    [radiusReadOnly, tenantUuid, tenantData.vouchers, branches]
  );

  const kpis = useMemo(
    () =>
      computeRadiusKpis({
        vouchers: visibleVouchers,
        subscribers: visibleSubscribers,
        sessions: visibleSessions,
      }),
    [visibleVouchers, visibleSubscribers, visibleSessions]
  );

  const liveSessionMetrics = useMemo(() => {
    const activeSessions = liveTelemetry?.active_sessions || [];
    const liveUsers = new Set(
      activeSessions.map((s) => s.user.trim().toLowerCase()).filter(Boolean)
    );
    const liveVoucherCount = visibleVouchers.filter(
      (v) => v.status !== 'blocked' && v.status !== 'expired' && liveUsers.has(v.code.trim().toLowerCase())
    ).length;
    const liveSubscriberCount = visibleSubscribers.filter((s) => {
      if (s.disabled) return false;
      const lc = getSubscriberLifecycleStatus(s);
      return liveUsers.has(s.username.trim().toLowerCase()) || lc.status === 'online';
    }).length;
    const onlineNow =
      liveUsers.size > 0
        ? Math.max(liveUsers.size, liveVoucherCount + liveSubscriberCount)
        : kpis.onlineTotal;
    const offlineActiveVouchers = visibleVouchers.filter(
      (v) => v.status === 'active' && !liveUsers.has(v.code.trim().toLowerCase())
    ).length;
    const offlineSubscribers = visibleSubscribers.filter((s) => {
      if (s.disabled) return false;
      const lc = getSubscriberLifecycleStatus(s);
      return lc.status === 'offline' && !liveUsers.has(s.username.trim().toLowerCase());
    }).length;
    return {
      totalCards: visibleVouchers.length,
      onlineNow,
      liveVoucherCount,
      liveSubscriberCount,
      offlineTotal: offlineActiveVouchers + offlineSubscribers,
      activeSessions,
    };
  }, [liveTelemetry, visibleVouchers, visibleSubscribers, kpis.onlineTotal]);

  const towersFinanceAuthorized = isModuleGroupAuthorized(
    user
      ? { role: user.role, allowedModules, modulePermissions: user.modulePermissions }
      : { role: 'customer', allowedModules },
    'towers_finance'
  );

  const activeViewReadOnly =
    activeTab === 'finance' || activeTab === 'towers'
      ? radiusReadOnly || towersFinanceReadOnly
      : radiusReadOnly;

  // Clean Branch Filter Bar (ONLY rendered when accountType === 'reseller')
  const branchFilterBar = isMasterReseller ? (
    <div className="noc-glass no-print rounded-2xl border border-indigo-400/25 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-2.5">
        <GitBranch className="h-4 w-4 text-cyan-400 shrink-0" />
        <label
          htmlFor="master-branch-filter"
          className="text-xs font-bold text-slate-200"
        >
          {lang === 'ar' ? 'نطاق العرض والإنشاء (الفرع):' : 'Branch Filter:'}
        </label>
        <select
          id="master-branch-filter"
          data-testid="master-branch-filter"
          value={selectedBranchFilter}
          onChange={(e) => setSelectedBranchFilter(e.target.value)}
          className="rounded-xl border border-indigo-400/35 bg-[#050A18]/90 px-3 py-1.5 text-xs font-bold text-cyan-200 outline-none focus:border-cyan-400"
        >
          <option value="all">
            {lang === 'ar'
              ? 'الكل (الشبكة الرئيسية + جميع الفروع)'
              : 'All (Master + All Branches)'}
          </option>
          {branches.map((b) => (
            <option key={b.branchId} value={b.branchId}>
              {b.branchName} (@{b.username})
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-[11px]">
        {selectedBranchObj ? (
          <>
            <span className="rounded-lg border border-cyan-400/40 bg-cyan-500/15 px-2.5 py-1 font-bold text-cyan-200">
              {lang === 'ar'
                ? `الإدارة المباشرة لفرع: ${selectedBranchObj.branchName}`
                : `Managing Branch: ${selectedBranchObj.branchName}`}
            </span>
            <button
              type="button"
              onClick={() => setSelectedBranchFilter('all')}
              className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 font-bold text-slate-300 hover:text-white cursor-pointer"
            >
              {lang === 'ar' ? 'عرض الكل' : 'Show All'}
            </button>
          </>
        ) : (
          <span className="text-slate-400">
            {lang === 'ar'
              ? 'الإنشاء المباشر يحفظ في الشبكة الرئيسية · اختر فرعاً لاستهدافه'
              : 'New items save to Master Root · Select a branch to target it'}
          </span>
        )}
      </div>
    </div>
  ) : undefined;

  const activeBranchContext =
    isMasterReseller && selectedBranchFilter !== 'all'
      ? { parentTenantUuid: tenantUuid, branchId: selectedBranchFilter }
      : branchContext;

  const voucherAssignablePlans = useMemo(() => {
    if (!isMasterReseller) return tenantData.plans;
    if (selectedBranchObj) {
      return selectedBranchObj.plans && selectedBranchObj.plans.length > 0
        ? selectedBranchObj.plans
        : tenantData.plans;
    }
    return tenantData.plans.length > 0 ? tenantData.plans : visiblePlans;
  }, [isMasterReseller, selectedBranchObj, tenantData.plans, visiblePlans]);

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
          <span
            className="rounded-xl border border-indigo-500/30 bg-[#050A18]/80 px-3 py-1.5 font-mono text-indigo-300"
            dir="ltr"
          >
            NAS: {tenantUuid.slice(0, 14)}
          </span>
          {cloudSynced && (
            <span className="rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1.5 font-bold text-cyan-300">
              {lang === 'ar' ? 'متزامن سحابياً' : 'Cloud Synced'}
            </span>
          )}
        </div>
      </div>

      {activeViewReadOnly && (
        <div
          data-testid="view-only-banner"
          className="noc-glass no-print flex items-center justify-between gap-3 rounded-2xl border border-amber-400/50 bg-amber-500/15 px-4 py-3 text-xs font-bold text-amber-200"
        >
          <div className="flex items-center gap-2.5">
            <Eye className="h-4 w-4 text-amber-400 shrink-0" />
            <span>
              {lang === 'ar'
                ? '👁️ وضع المشاهدة فقط — بدون تعديل'
                : '👁️ View-Only Mode — Editing Disabled'}
            </span>
          </div>
          <span className="text-[11px] font-medium opacity-85">
            {lang === 'ar'
              ? 'يمكنك الاستعراض والبحث والطباعة والتصدير فقط دون إنشاء أو تعديل أو حذف.'
              : 'Browse, search, print, and export are enabled; create, edit, and delete actions are locked.'}
          </span>
        </div>
      )}

      {/* Backup & Bulk Import Panel (Strictly Isolated inside Hotspot Vouchers Tab) */}
      {activeTab === 'radius_vouchers' && (
        <RadiusBackupImportPanel
          lang={lang}
          tenantUuid={tenantUuid}
          branchContext={activeBranchContext}
          isMasterReseller={isMasterReseller}
          branches={isMasterReseller ? branches : undefined}
          selectedBranchFilter={isMasterReseller ? selectedBranchFilter : undefined}
          plans={isMasterReseller ? visiblePlans : voucherAssignablePlans}
          vouchers={visibleVouchers}
          subscribers={visibleSubscribers}
          cards={visibleCards}
          onImportedCards={handleImportedCards}
          onImportedRoutedCards={isMasterReseller ? handleImportedRoutedCards : undefined}
          onAutoCreatedPlans={handleMergeAutoCreatedPlans}
          readOnly={radiusReadOnly}
        />
      )}

      {/* Active Sub-Tab Content */}
      {activeTab === 'radius_setup' && (
        <RadiusSetupTab
          lang={lang}
          mode={mode}
          activeRouter={activeRouter}
          tenantUuid={tenantUuid}
          branchContext={branchContext}
          radiusSettings={radiusSettings}
          setup={tenantData.setup}
          liveTelemetrySerial={liveTelemetrySerial}
          boundSerial={tenantData.bound_router_serial || tenantData.setup.boundRouterSerial}
          onBoundSerialDetected={onRouterSerialBound}
          onUpdateSetup={(next: RadiusSetupState) => updateSection('setup', next)}
          onSaveToVault={onSaveToVault}
          readOnly={radiusReadOnly}
        />
      )}

      {activeTab === 'radius_profiles' && (
        <RadiusProfilesTab
          lang={lang}
          plans={visiblePlans}
          onSavePlans={(next: RadiusPlan[]) => updateSection('plans', next)}
          branchFilterBar={branchFilterBar}
          onUpsertPlan={isMasterReseller ? handleUpsertPlan : undefined}
          onDeleteTaggedPlan={isMasterReseller ? handleDeleteTaggedPlan : undefined}
          readOnly={radiusReadOnly}
        />
      )}

      {activeTab === 'radius_vouchers' && (() => {
        const detectedHost = detectHotspotLoginHost({
          configuredDns: tenantData.cardDesign.hotspotDns,
          activeSessions: liveSessionMetrics.activeSessions,
          ipTable: liveInventory?.ip_table,
          routerHost: activeRouter.host,
        });
        return (
          <RadiusVouchersTab
            lang={lang}
            plans={voucherAssignablePlans}
            vouchers={visibleVouchers}
            onSaveVouchers={(next: RadiusVoucher[]) => updateSection('vouchers', next)}
            resellers={tenantData.resellers}
            onSaveResellers={(next: RadiusReseller[]) => updateSection('resellers', next)}
            cardDesign={tenantData.cardDesign}
            onUpdateCardDesign={(next: RadiusCardDesignConfig) => updateSection('cardDesign', next)}
            branchFilterBar={branchFilterBar}
            onGenerateVouchersBatch={handleGenerateVouchersBatch}
            onUpdateTaggedVoucher={handleUpdateTaggedVoucher}
            onClearVisibleVouchers={handleClearVisibleVouchers}
            activeSessions={liveSessionMetrics.activeSessions}
            autoHotspotHost={detectedHost.host}
            autoHotspotSource={detectedHost.source}
            readOnly={radiusReadOnly}
          />
        );
      })()}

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
          activeSessions={liveSessionMetrics.activeSessions}
          onOpenCustomerRouter={(target) => {
            void ensureCpeProxyNatRuleOnce(tenantUuid, activeRouter.id, {
              waitMs: 0,
              commandSender: cloudSendRouterCommand,
            });
            openCustomerRouterPortal(tenantUuid, target.ip, target.username);
          }}
          readOnly={radiusReadOnly}
        />
      )}

      {activeTab === 'radius_resellers' && (
        <div className="space-y-6">
          <RadiusResellersTab
            lang={lang}
            resellers={tenantData.resellers}
            onSaveResellers={(next: RadiusReseller[]) => updateSection('resellers', next)}
            plans={tenantData.plans}
            vouchers={tenantData.vouchers}
            onSaveVouchers={(next: RadiusVoucher[]) => updateSection('vouchers', next)}
            readOnly={radiusReadOnly}
          />

          {/* Direct synced Sub-Distributor Permissions section strictly hidden from regular users/customers */}
          {canAccessPermissionsPanel(user) && (
            <div
              data-testid="radius-resellers-permissions-sync"
              className="space-y-3 rounded-2xl border border-indigo-200 bg-indigo-50/40 dark:border-indigo-500/35 dark:bg-indigo-950/25 p-4 sm:p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                    <GitBranch className="h-4.5 w-4.5 text-indigo-600 dark:text-indigo-400" />
                    <span>
                      {lang === 'ar'
                        ? 'صلاحيات الموزعين والفرعيين (مزامنة فورية)'
                        : 'Resellers & Sub-Branches Permissions (Live Sync)'}
                    </span>
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                    {lang === 'ar'
                      ? 'متزامن مباشرة مع تبويب الصلاحيات — تحكّم بكل قسم وميزة فرعية (مفعّل ✅ / مشاهدة فقط 👁️ / مقفل 🔒).'
                      : 'Synced directly with the main Permissions Center — control each module and sub-feature.'}
                  </p>
                </div>
              </div>

              <RadiusBranchesTab
                lang={lang}
                parentTenantUuid={tenantUuid}
                parentExpiryDate={expiryDate}
                masterPlans={tenantData.plans}
                radiusSettings={radiusSettings}
                branches={branches}
                branchLiveStatuses={branchLiveStatuses}
                parentAllowedModules={allowedModules}
                parentModulePermissions={user?.modulePermissions}
                onRefreshBranches={refreshBranchesAndLiveStatuses}
                onBranchesChanged={setBranches}
                onBranchLiveStatusUpdated={(bId, status) =>
                  setBranchLiveStatuses((prev) => ({ ...prev, [bId]: status }))
                }
                onOpenBranchRadius={(bId) => {
                  setSelectedBranchFilter(bId);
                  onSelectTab('radius_vouchers');
                }}
                readOnly={radiusReadOnly}
              />
            </div>
          )}
        </div>
      )}

      {activeTab === 'radius_reports' && (
        <div className="space-y-5">
          {/* Live RADIUS KPI Summary Bar (Strictly Isolated inside Reports Overview) */}
          <div
            data-testid="radius-kpi-bar"
            className="no-print grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5"
          >
            {/* 1. Total Cards */}
            <div className="noc-glass rounded-2xl p-6 flex items-center justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <p className="text-[11px] font-semibold text-slate-400">
                  {lang === 'ar'
                    ? 'إجمالي البطاقات والمشتركين'
                    : 'Total Cards & Subscribers'}
                </p>
                <p className="font-mono text-2xl font-black text-cyan-300 tabular-nums" dir="ltr">
                  {liveSessionMetrics.totalCards.toLocaleString()}{' '}
                  <span className="text-sm font-bold text-slate-500">+</span>{' '}
                  <span className="text-indigo-300">{visibleSubscribers.length}</span>
                </p>
                <p className="text-[11px] text-slate-400">
                  {lang === 'ar'
                    ? `جديدة غير مستخدمة: ${kpis.unusedVouchers}`
                    : `Unused cards: ${kpis.unusedVouchers}`}
                </p>
              </div>
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-cyan-400/30 bg-cyan-500/10 text-cyan-300">
                <Ticket className="h-5 w-5" />
              </div>
            </div>

            {/* 2. Online Now */}
            <div className="noc-glass rounded-2xl p-6 flex items-center justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <p className="text-[11px] font-semibold text-slate-400">
                  {lang === 'ar' ? 'متصل الآن 🟢 (Active Sessions)' : 'Online Now 🟢'}
                </p>
                <p className="font-mono text-2xl font-black text-emerald-300 tabular-nums" dir="ltr">
                  {liveSessionMetrics.onlineNow}
                </p>
                <p className="text-[11px] text-slate-400 font-mono" dir="ltr">
                  PPPoE: {liveSessionMetrics.liveSubscriberCount || kpis.onlineSubscribers} · Hotspot:{' '}
                  {liveSessionMetrics.liveVoucherCount || kpis.onlineVouchers}
                </p>
              </div>
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-emerald-400/30 bg-emerald-500/10 text-emerald-300">
                <Wifi className="h-5 w-5" />
              </div>
            </div>

            {/* 3. Active / Offline */}
            <div className="noc-glass rounded-2xl p-6 flex items-center justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <p className="text-[11px] font-semibold text-slate-400">
                  {lang === 'ar' ? 'مفعل / غير متصل ⚪' : 'Active / Offline ⚪'}
                </p>
                <p className="font-mono text-2xl font-black text-slate-200 tabular-nums" dir="ltr">
                  {liveSessionMetrics.offlineTotal}
                </p>
                <p className="text-[11px] text-slate-400">
                  {lang === 'ar'
                    ? `بطاقات فعالة: ${kpis.activeVouchers} · غير مستخدمة: ${kpis.unusedVouchers}`
                    : `Active: ${kpis.activeVouchers} · Unused: ${kpis.unusedVouchers}`}
                </p>
              </div>
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-600/40 bg-slate-800/40 text-slate-300">
                <Users className="h-5 w-5" />
              </div>
            </div>

            {/* 4. Expired & Revenue */}
            <div className="noc-glass rounded-2xl p-6 flex items-center justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <p className="text-[11px] font-semibold text-slate-400">
                  {lang === 'ar' ? 'منتهي 🔴 والإيرادات' : 'Expired 🔴 & Revenue'}
                </p>
                <p className="font-mono text-xl font-black text-rose-300 tabular-nums" dir="ltr">
                  {kpis.expiredCount}{' '}
                  <span className="text-xs font-bold text-amber-300">
                    / {kpis.expiringSoon24hCount} &lt;24h
                  </span>
                </p>
                <div className="space-y-0.5">
                  {displayCurrencies.map((cur) => {
                    const cash = kpis.cashRevenueByCurrency[cur] || 0;
                    const debt = kpis.debtRevenueByCurrency[cur] || 0;
                    return (
                      <p
                        key={cur}
                        className="font-mono text-[11px] font-extrabold text-white tabular-nums"
                        dir="ltr"
                      >
                        <span className="text-emerald-300">{cash.toLocaleString()}</span>{' '}
                        <span className="text-slate-500">+</span>{' '}
                        <span className="text-amber-300">{debt.toLocaleString()}</span>{' '}
                        <span className="text-indigo-300">{cur}</span>
                      </p>
                    );
                  })}
                </div>
              </div>
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-rose-400/30 bg-rose-500/10 text-rose-300">
                <div className="flex flex-col items-center">
                  <AlertTriangle className="h-4 w-4" />
                  <Banknote className="h-3.5 w-3.5 text-emerald-300 mt-0.5" />
                </div>
              </div>
            </div>
          </div>

          <RadiusReportsTab
            lang={lang}
            sessions={visibleSessions}
            vouchers={visibleVouchers}
            subscribers={visibleSubscribers}
          />
        </div>
      )}

      {activeTab === 'finance' && financeBundle && (
        towersFinanceAuthorized ? (
          <FinancePosModule
            lang={lang}
            resellers={financeBundle.resellers}
            onSaveResellers={financeBundle.onSaveResellers}
            transactions={financeBundle.transactions}
            onSaveTransactions={financeBundle.onSaveTransactions}
            rates={financeBundle.rates}
            onSaveRates={financeBundle.onSaveRates}
            subscribers={financeBundle.subscribers}
            onSaveSubscribers={financeBundle.onSaveSubscribers}
            activeRouter={activeRouter}
            tenantUuid={tenantUuid}
            mode={mode}
            networkTitle={portalNetworkName}
            readOnly={radiusReadOnly || towersFinanceReadOnly}
          />
        ) : (
          <div className="noc-glass rounded-2xl p-8 text-center space-y-3 border border-rose-500/30">
            <Lock className="h-8 w-8 text-rose-400 mx-auto" />
            <h3 className="text-base font-extrabold text-white">
              {lang === 'ar' ? 'قسم المحاسبة والفواتير مقفل 🔒' : 'Finance POS Module Locked 🔒'}
            </h3>
            <p className="text-xs text-slate-400">
              {lang === 'ar'
                ? 'صلاحية الأبراج والمحاسبة غير مفعّلة لهذا الحساب.'
                : 'Towers & POS entitlement is locked for this account.'}
            </p>
          </div>
        )
      )}

      {activeTab === 'towers' && towersBundle && user && (
        towersFinanceAuthorized ? (
          <TowersAutomationModule
            lang={lang}
            mode={mode}
            user={user}
            activeRouter={activeRouter}
            tenantUuid={tenantUuid}
            liveTelemetry={liveTelemetry}
            towers={towersBundle.towers}
            onSaveTowers={towersBundle.onSaveTowers}
            cpes={towersBundle.cpes}
            onSaveCpes={towersBundle.onSaveCpes}
            telegram={towersBundle.telegram}
            onSaveTelegram={towersBundle.onSaveTelegram}
            vouchers={towersBundle.vouchers}
            onSaveVouchers={towersBundle.onSaveVouchers}
            resellers={towersBundle.resellers}
            onSaveResellers={towersBundle.onSaveResellers}
            onSaveToVault={(name, content, type) => onSaveToVault(name, content, type || 'rsc')}
            readOnly={radiusReadOnly || towersFinanceReadOnly}
          />
        ) : (
          <div className="noc-glass rounded-2xl p-8 text-center space-y-3 border border-rose-500/30">
            <Lock className="h-8 w-8 text-rose-400 mx-auto" />
            <h3 className="text-base font-extrabold text-white">
              {lang === 'ar' ? 'قسم الأبراج مقفل 🔒' : 'Towers Module Locked 🔒'}
            </h3>
            <p className="text-xs text-slate-400">
              {lang === 'ar'
                ? 'صلاحية الأبراج والمحاسبة غير مفعّلة لهذا الحساب.'
                : 'Towers & POS entitlement is locked for this account.'}
            </p>
          </div>
        )
      )}

      {activeTab === 'radius_branches' && isMasterReseller && (
        <RadiusBranchesTab
          lang={lang}
          parentTenantUuid={tenantUuid}
          parentExpiryDate={expiryDate}
          masterPlans={tenantData.plans}
          radiusSettings={radiusSettings}
          branches={branches}
          branchLiveStatuses={branchLiveStatuses}
          parentAllowedModules={allowedModules}
          parentModulePermissions={user?.modulePermissions}
          onRefreshBranches={refreshBranchesAndLiveStatuses}
          onBranchesChanged={setBranches}
          onBranchLiveStatusUpdated={(bId, status) =>
            setBranchLiveStatuses((prev) => ({ ...prev, [bId]: status }))
          }
          onOpenBranchRadius={(bId) => {
            setSelectedBranchFilter(bId);
            onSelectTab('radius_vouchers');
          }}
          readOnly={radiusReadOnly}
        />
      )}

    </div>
  );
};

