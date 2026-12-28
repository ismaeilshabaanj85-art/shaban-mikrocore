import { useCallback, useEffect, useRef, useState } from 'react';
import { Film, Lock, ShieldAlert } from 'lucide-react';
import {
  AppMode,
  AppTheme,
  BackupVaultItem,
  CaptivePortalConfig,
  CpeDevice,
  DailyTrafficSample,
  ExchangeRates,
  FinanceTransaction,
  GeneratedVoucher,
  Language,
  ModuleId,
  NocAlertItem,
  PppoeSubscriber,
  RadiusModuleTabId,
  ResellerAccount,
  RouterProfile,
  RouterPublicInfo,
  SandboxState,
  SessionUser,
  SpeedProfile,
  SystemBroadcast,
  TelegramBotConfig,
  TowerNode,
} from './types/mikrocore';
import {
  ADMIN_INACTIVITY_TIMEOUT_MS,
  generateUUID,
  getTenantStorageKey,
  isAdminSessionExpired,
  sanitizeRouterOsInput,
} from './utils/security';
import {
  RouterCloudInventory,
  RouterCloudTelemetry,
  cloudFetchBoundRouterSerial,
  cloudFetchBranchBoundRouterSerial,
  cloudFetchRouterInventory,
  cloudFetchRouterPublicInfo,
  cloudFetchRouterSerial,
  cloudFetchRouterTelemetry,
  cloudFetchSystemBroadcast,
  evaluateRouterAlerts,
} from './utils/firebaseCloud';
import {
  appendAuditLog,
  getDefaultPortalConfig,
  getDefaultSandboxRouter,
  loadAdminLastActivity,
  loadSession,
  loadSystemRadiusSettings,
  loadTenantCpes,
  loadTenantCustomProfiles,
  loadTenantPortal,
  loadTenantRates,
  loadTenantResellers,
  loadTenantRouters,
  loadTenantSubscribers,
  loadTenantTelegram,
  loadTenantTowers,
  loadTenantTransactions,
  loadTenantVault,
  loadTenantVouchers,
  reverifySubResellerSessionStatus,
  saveAdminLastActivity,
  saveSession,
  verifyStoredSessionIntegrity,
  saveTenantCpes,
  saveTenantCustomProfiles,
  saveTenantPortal,
  saveTenantRates,
  saveTenantResellers,
  saveTenantRouters,
  saveTenantSubscribers,
  saveTenantTelegram,
  saveTenantTowers,
  saveTenantTransactions,
  saveTenantVault,
  saveTenantVouchers,
} from './utils/storage';
import { createInitialSandboxState } from './engine/sandboxEngine';
import { normalizeRouterPublicInfo } from './engine/enterpriseToolsEngine';
import { LoginGate } from './components/LoginGate';
import { TopBar } from './components/TopBar';
import { SidebarNav, SidebarNavigationTarget } from './components/SidebarNav';
import { BottomQuickNav } from './components/BottomQuickNav';
import { BackupVaultModal } from './components/BackupVaultModal';
import { OfflineIndicator } from './components/PWAStatus';
import { FloatingAssistant } from './components/FloatingAssistant';
import { LiveNocDashboard, NocTab } from './components/modules/LiveNocDashboard';
import { CloudRadiusModule } from './components/modules/CloudRadiusModule';
import { CiscoProModule, CiscoTabId } from './components/modules/CiscoProModule';
import { FinancePosModule } from './components/modules/FinancePosModule';
import { TowersAutomationModule } from './components/modules/TowersAutomationModule';
import { FtthCoreModule, FtthTab } from './components/modules/FtthCoreModule';
import {
  MultiVendorTabIntent,
  MultiVendorWorkspaceModule,
} from './components/modules/MultiVendorWorkspaceModule';
import {
  MikroTikEnterpriseToolId,
  MikroTikSubTab,
  MikroTikWorkspaceModule,
} from './components/modules/MikroTikWorkspaceModule';
import {
  UnifiedConnectivityModule,
  UnifiedConnectivitySubTab,
} from './components/modules/UnifiedConnectivityModule';
import { PermissionsLockModule } from './components/modules/PermissionsLockModule';
import { AcademyAndAiModule } from './components/modules/AcademyAndAiModule';
import { VideoTutorialsLibraryModule } from './components/modules/VideoTutorialsLibraryModule';
import { SilentVideoModal, VideoPlayerLiveContext } from './components/SilentVideoPlayer';
import { getTutorialById, getTutorialIdForView } from './engine/videoTutorialsEngine';
import {
  canAccessPermissionsPanel,
  getFirstAuthorizedModule,
  getModuleGroupAccessLevel,
  getModuleRbacGroup,
  getRbacGroupLabel,
  isModuleAuthorized,
  isModuleGroupAuthorized,
  isModuleReadOnly,
} from './utils/rbac';

const MIKROTIK_WORKSPACE_MODULES: ReadonlySet<ModuleId> = new Set([
  'mikrotik_workspace',
  'tower_map',
  'mikrotik_lab',
  'wizard',
  'pcc_security',
  'ismaeil_lb',
  'speedtest',
  'troubleshooter',
  'portal',
  'vault',
  'calculator',
  'sandbox',
  'public_ip',
  'starlink_quota',
  'quota_guard',
  'loop_protect',
  'maintenance_mode',
  'daily_report',
]);

function resolveMikroTikSubTab(moduleId: ModuleId): {
  subTab: MikroTikSubTab;
  enterpriseTool?: MikroTikEnterpriseToolId;
} {
  switch (moduleId) {
    case 'tower_map':
      return { subTab: 'tower_map' };
    case 'mikrotik_lab':
      return { subTab: 'visual_lab' };
    case 'ismaeil_lb':
      return { subTab: 'load_balancing' };
    case 'pcc_security':
      return { subTab: 'pcc_security' };
    case 'wizard':
      return { subTab: 'wizard' };
    case 'troubleshooter':
      return { subTab: 'troubleshooter' };
    case 'speedtest':
      return { subTab: 'speedtest' };
    case 'portal':
      return { subTab: 'portal' };
    case 'vault':
      return { subTab: 'vault' };
    case 'calculator':
      return { subTab: 'calculator' };
    case 'sandbox':
      return { subTab: 'sandbox' };
    case 'public_ip':
    case 'starlink_quota':
    case 'quota_guard':
    case 'loop_protect':
    case 'maintenance_mode':
    case 'daily_report':
      return { subTab: 'enterprise_tools', enterpriseTool: moduleId };
    default:
      return { subTab: 'subscribers' };
  }
}

function createEmptyDailyTraffic(dateYmd: string = new Date().toISOString().slice(0, 10)): DailyTrafficSample {
  return {
    dateYmd,
    downloadBytes: 0,
    uploadBytes: 0,
    peakRxMbps: 0,
    peakTxMbps: 0,
    samplesCount: 0,
    hourlyBytes: {},
    lastSampleMs: Date.now(),
  };
}

function loadDailyTraffic(tenantUuid: string, routerId: string): DailyTrafficSample {
  const today = new Date().toISOString().slice(0, 10);
  try {
    const raw = localStorage.getItem(getTenantStorageKey(tenantUuid, `daily_traffic_${routerId}`));
    if (!raw) return createEmptyDailyTraffic(today);
    const parsed = JSON.parse(raw) as DailyTrafficSample;
    if (!parsed || parsed.dateYmd !== today) return createEmptyDailyTraffic(today);
    return parsed;
  } catch {
    return createEmptyDailyTraffic(today);
  }
}

export default function App() {
  const [lang, setLang] = useState<Language>('ar');
  const [theme, setTheme] = useState<AppTheme>(() => {
    try {
      const saved = localStorage.getItem('mikrocore_theme_v1');
      return saved === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });
  const [mode, setMode] = useState<AppMode>('sandbox');
  const [user, setUser] = useState<SessionUser | null>(() => loadSession());
  const [activeModule, setActiveModule] = useState<ModuleId>(() => {
    const existing = loadSession();
    if (!existing) return 'noc';
    return existing.role === 'superadmin' ? 'admin' : getFirstAuthorizedModule(existing);
  });
  const [ftthTab, setFtthTab] = useState<FtthTab>('olt_connect');
  const [nocTab, setNocTab] = useState<NocTab>('overview');
  const [ciscoTab, setCiscoTab] = useState<CiscoTabId>('vlans');
  const [multiVendorTab, setMultiVendorTab] = useState<MultiVendorTabIntent>('primary');
  const [mikrotikTab, setMikrotikTab] = useState<MikroTikSubTab>('subscribers');
  const [connectivityTab, setConnectivityTab] = useState<UnifiedConnectivitySubTab>('cloud_agent');
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [vaultOpen, setVaultOpen] = useState(false);
  const [pendingSandboxScript, setPendingSandboxScript] = useState('');
  const [promoteNotice, setPromoteNotice] = useState('');
  const [sessionNotice, setSessionNotice] = useState('');
  const [liveTelemetry, setLiveTelemetry] = useState<RouterCloudTelemetry | null>(null);
  const [liveInventory, setLiveInventory] = useState<RouterCloudInventory | null>(null);
  const [boundRouterSerial, setBoundRouterSerial] = useState<string | null>(null);
  const [publicInfo, setPublicInfo] = useState<RouterPublicInfo | null>(null);
  const [dailyTraffic, setDailyTraffic] = useState<DailyTrafficSample>(() =>
    createEmptyDailyTraffic()
  );
  const [nocAlerts, setNocAlerts] = useState<NocAlertItem[]>([]);
  const [systemBroadcast, setSystemBroadcast] = useState<SystemBroadcast | null>(null);
  const [dismissedBroadcastId, setDismissedBroadcastId] = useState<string>(() => {
    try {
      return localStorage.getItem('mikrocore_dismissed_broadcast_id') || '';
    } catch {
      return '';
    }
  });
  const userForcedSandboxRef = useRef(false);
  const wasConnectedRef = useRef(false);
  const lastAlertKeysRef = useRef<string>('');
  const [videoModalOpen, setVideoModalOpen] = useState(false);
  const [videoLibraryInitialId, setVideoLibraryInitialId] = useState<string | undefined>(
    undefined
  );

  // Tenant-isolated state (Part 1)
  const [routers, setRouters] = useState<RouterProfile[]>(() =>
    user ? loadTenantRouters(user.tenantUuid) : [getDefaultSandboxRouter()]
  );
  const [activeRouterId, setActiveRouterId] = useState<string>(() =>
    routers[0]?.id || 'router_sandbox_1'
  );
  const [vaultItems, setVaultItems] = useState<BackupVaultItem[]>(() =>
    user ? loadTenantVault(user.tenantUuid) : []
  );
  const [customProfiles, setCustomProfiles] = useState<SpeedProfile[]>(() =>
    user ? loadTenantCustomProfiles(user.tenantUuid) : []
  );
  const [vouchers, setVouchers] = useState<GeneratedVoucher[]>(() =>
    user ? loadTenantVouchers(user.tenantUuid) : []
  );

  // Tenant-isolated state (Part 2)
  const [portal, setPortal] = useState<CaptivePortalConfig>(() =>
    user ? loadTenantPortal(user.tenantUuid) : getDefaultPortalConfig()
  );
  const [resellers, setResellers] = useState<ResellerAccount[]>(() =>
    user ? loadTenantResellers(user.tenantUuid) : []
  );
  const [transactions, setTransactions] = useState<FinanceTransaction[]>(() =>
    user ? loadTenantTransactions(user.tenantUuid) : []
  );
  const [rates, setRates] = useState<ExchangeRates>(() =>
    user ? loadTenantRates(user.tenantUuid) : { SYP: 14500, TRY: 34.5 }
  );
  const [towers, setTowers] = useState<TowerNode[]>(() =>
    user ? loadTenantTowers(user.tenantUuid) : []
  );
  const [cpes, setCpes] = useState<CpeDevice[]>(() =>
    user ? loadTenantCpes(user.tenantUuid) : []
  );
  const [subscribers, setSubscribers] = useState<PppoeSubscriber[]>(() =>
    user ? loadTenantSubscribers(user.tenantUuid) : []
  );
  const [telegram, setTelegram] = useState<TelegramBotConfig>(() =>
    user
      ? loadTenantTelegram(user.tenantUuid)
      : {
          enabled: true,
          botToken: '',
          adminChatId: '',
          notifyTowerDown: true,
          notifyDailyBackup: true,
          enableResellerVending: true,
          enableBatteryGuard: true,
          lowVoltageThreshold: 22.5,
          secondaryPortsToShutdown: 'ether4,ether5',
        }
  );
  const [sandboxState, setSandboxState] = useState<SandboxState>(() =>
    createInitialSandboxState('v7')
  );

  // Sync HTML dir and lang attributes dynamically
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);

  // Sync Crystal Light / Rich Dark Enterprise theme attributes & persist in localStorage
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem('mikrocore_theme_v1', theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  const reloadTenantData = useCallback((tenantUuid: string) => {
    const tenantRouters = loadTenantRouters(tenantUuid);
    setRouters(tenantRouters);
    setActiveRouterId(tenantRouters[0]?.id || 'router_sandbox_1');
    setVaultItems(loadTenantVault(tenantUuid));
    setCustomProfiles(loadTenantCustomProfiles(tenantUuid));
    setVouchers(loadTenantVouchers(tenantUuid));
    setPortal(loadTenantPortal(tenantUuid));
    setResellers(loadTenantResellers(tenantUuid));
    setTransactions(loadTenantTransactions(tenantUuid));
    setRates(loadTenantRates(tenantUuid));
    setTowers(loadTenantTowers(tenantUuid));
    setCpes(loadTenantCpes(tenantUuid));
    setSubscribers(loadTenantSubscribers(tenantUuid));
    setTelegram(loadTenantTelegram(tenantUuid));
  }, []);

  // Reload tenant-scoped namespaces whenever active user changes
  useEffect(() => {
    if (!user) {
      setBoundRouterSerial(null);
      return;
    }
    reloadTenantData(user.tenantUuid);
  }, [user, reloadTenantData]);

  // Strict route guard + cryptographic session integrity check on every navigation event
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      const valid = await verifyStoredSessionIntegrity();
      if (cancelled) return;
      if (!valid) {
        saveSession(null);
        setUser(null);
        setSessionNotice(
          lang === 'ar'
            ? 'تم إنهاء الجلسة فوراً بسبب رصد تعديل غير مصرح به في بيانات الجلسة.'
            : 'Session terminated immediately due to detected session integrity tampering.'
        );
        return;
      }
      if (!canAccessPermissionsPanel(user) && (activeModule === 'rbac_center' || activeModule === 'admin')) {
        setActiveModule(getFirstAuthorizedModule(user));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, activeModule, lang]);

  // Re-verify sub-reseller paused/expiry status on page reload
  useEffect(() => {
    if (!user || user.accountType !== 'sub_reseller') return;
    let cancelled = false;
    (async () => {
      const status = await reverifySubResellerSessionStatus(user);
      if (cancelled) return;
      if (!status.active) {
        saveSession(null);
        setUser(null);
        setSessionNotice(
          status.reason === 'paused'
            ? lang === 'ar'
              ? 'تم إيقاف هذا الفرع من قبل الموزع الرئيسي — تم تسجيل الخروج.'
              : 'This branch account has been paused — signed out.'
            : lang === 'ar'
            ? 'انتهت صلاحية هذا الحساب — تم تسجيل الخروج.'
            : 'This account has expired — signed out.'
        );
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user?.tenantUuid, user?.accountType, user?.branchId, lang]);

  // Automatically lock/expire Super Admin session after 30 minutes of inactivity
  useEffect(() => {
    if (!user || user.role !== 'superadmin') return;

    const expireAdminSession = () => {
      appendAuditLog({
        actor: user.username,
        tenantUuid: user.tenantUuid,
        action: 'ADMIN_SESSION_TIMEOUT',
        severity: 'warning',
        details: 'Admin session auto-locked after 30 minutes of inactivity',
      });
      saveSession(null);
      setUser(null);
      setSessionNotice(
        lang === 'ar'
          ? 'تم قفل جلسة الإدارة العليا تلقائياً بعد 30 دقيقة من الخمول لحماية الحساب.'
          : 'Admin session automatically locked after 30 minutes of inactivity.'
      );
    };

    const initialLastActivity = loadAdminLastActivity() ?? user.lastActivityAt;
    if (isAdminSessionExpired(initialLastActivity, Date.now(), ADMIN_INACTIVITY_TIMEOUT_MS)) {
      expireAdminSession();
      return;
    }

    let lastWrite = Date.now();
    saveAdminLastActivity(lastWrite);

    const handleActivity = () => {
      const now = Date.now();
      if (now - lastWrite >= 10_000) {
        lastWrite = now;
        saveAdminLastActivity(now);
      }
    };

    const checkExpiry = () => {
      const storedActivity = loadAdminLastActivity();
      if (isAdminSessionExpired(storedActivity, Date.now(), ADMIN_INACTIVITY_TIMEOUT_MS)) {
        expireAdminSession();
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkExpiry();
      }
    };

    const events: Array<keyof WindowEventMap> = [
      'mousemove',
      'mousedown',
      'keydown',
      'touchstart',
      'scroll',
      'click',
    ];
    events.forEach((evt) => window.addEventListener(evt, handleActivity, { passive: true }));
    document.addEventListener('visibilitychange', handleVisibility);
    const intervalId = window.setInterval(checkExpiry, 15_000);

    return () => {
      events.forEach((evt) => window.removeEventListener(evt, handleActivity));
      document.removeEventListener('visibilitychange', handleVisibility);
      window.clearInterval(intervalId);
    };
  }, [user, lang]);

  const handleAuthenticated = (nextUser: SessionUser) => {
    setSessionNotice('');
    saveSession(nextUser);
    setUser(nextUser);
    setActiveModule(
      nextUser.role === 'superadmin' ? 'admin' : getFirstAuthorizedModule(nextUser)
    );
  };

  const handleLogout = () => {
    setSessionNotice('');
    saveSession(null);
    setUser(null);
  };

  const toggleLang = () => {
    setLang((prev) => (prev === 'ar' ? 'en' : 'ar'));
  };

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const handleChangeMode = (nextMode: AppMode) => {
    userForcedSandboxRef.current = nextMode === 'sandbox';
    setMode(nextMode);
  };

  const handleSelectNavTarget = (target: SidebarNavigationTarget) => {
    if (user) {
      const current = loadSession();
      if (!current) {
        setUser(null);
        setSessionNotice(
          lang === 'ar'
            ? 'تم إنهاء الجلسة فوراً بسبب رصد تعديل غير مصرح به في بيانات الجلسة.'
            : 'Session terminated immediately due to detected session integrity tampering.'
        );
        return;
      }
    }
    if (target.openAiAssistant) {
      setActiveModule('ai_assistant');
      return;
    }
    if (target.ftthTab) setFtthTab(target.ftthTab);
    if (target.nocTab) setNocTab(target.nocTab);
    if (target.ciscoTab) setCiscoTab(target.ciscoTab);
    if (target.multiVendorTab) setMultiVendorTab(target.multiVendorTab);
    if (target.mikrotikTab) {
      setMikrotikTab(target.mikrotikTab);
    } else if (MIKROTIK_WORKSPACE_MODULES.has(target.moduleId) && target.moduleId !== 'mikrotik_workspace') {
      setMikrotikTab(resolveMikroTikSubTab(target.moduleId).subTab);
    }
    if (target.connectivityTab) {
      setConnectivityTab(target.connectivityTab);
    } else if (target.moduleId === 'vpn_l2tp') {
      setConnectivityTab('vpn_tunnel');
    }
    setActiveModule(target.moduleId);
  };

  const activeRouter = routers.find((r) => r.id === activeRouterId) || routers[0];

  // Hydrate bound / detected router serial number cleanly for NOC & RADIUS display
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      const boundRes =
        user.accountType === 'sub_reseller' && user.parentTenantUuid && user.branchId
          ? await cloudFetchBranchBoundRouterSerial(user.parentTenantUuid, user.branchId)
          : await cloudFetchBoundRouterSerial(user.tenantUuid);
      if (cancelled) return;
      if (boundRes.ok && boundRes.boundSerial) {
        setBoundRouterSerial(boundRes.boundSerial);
        return;
      }
      if (activeRouter?.id) {
        const routerRes = await cloudFetchRouterSerial(user.tenantUuid, activeRouter.id);
        if (!cancelled && routerRes.ok && routerRes.serialNumber) {
          setBoundRouterSerial(routerRes.serialNumber);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, activeRouter?.id]);

  const handleSaveRouters = useCallback(
    (nextRouters: RouterProfile[]) => {
      setRouters(nextRouters);
      if (user) saveTenantRouters(user.tenantUuid, nextRouters);
    },
    [user]
  );

  // Poll Firebase Cloud Agent telemetry (and evaluate Smart NOC alerts)
  useEffect(() => {
    if (!user || !activeRouter) return;
    if (
      activeModule !== 'noc' &&
      activeModule !== 'topology' &&
      activeModule !== 'connection' &&
      activeModule !== 'vpn_l2tp' &&
      !MIKROTIK_WORKSPACE_MODULES.has(activeModule) &&
      activeModule !== 'ai_assistant' &&
      mode !== 'live'
    )
      return;

    let cancelled = false;

    const triggerChime = () => {
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(740, ctx.currentTime);
        gain.gain.setValueAtTime(0.06, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.26);
      } catch {
        // ignore autoplay restrictions
      }
    };

    const pollTelemetry = async () => {
      const res = await cloudFetchRouterTelemetry(user.tenantUuid, activeRouter.id);
      if (cancelled || !res.ok) return;

      if (res.telemetry && res.isFresh) {
        const tel = res.telemetry;
        setLiveTelemetry(tel);

        // Accumulate daily GB totals from live RX/TX telemetry pulses
        setDailyTraffic((prev) => {
          const now = Date.now();
          const today = new Date().toISOString().slice(0, 10);
          const base = prev.dateYmd === today ? prev : createEmptyDailyTraffic(today);
          const elapsedSec = Math.max(1, Math.min(20, (now - (base.lastSampleMs || now)) / 1000));
          const downDelta = ((tel.rxBps || 0) / 8) * elapsedSec;
          const upDelta = ((tel.txBps || 0) / 8) * elapsedSec;
          const hourKey = String(new Date().getHours()).padStart(2, '0');
          const prevHour = base.hourlyBytes[hourKey] || { down: 0, up: 0 };
          const nextSample: DailyTrafficSample = {
            dateYmd: today,
            downloadBytes: base.downloadBytes + downDelta,
            uploadBytes: base.uploadBytes + upDelta,
            peakRxMbps: Math.max(base.peakRxMbps, (tel.rxBps || 0) / 1_000_000),
            peakTxMbps: Math.max(base.peakTxMbps, (tel.txBps || 0) / 1_000_000),
            samplesCount: base.samplesCount + 1,
            hourlyBytes: {
              ...base.hourlyBytes,
              [hourKey]: { down: prevHour.down + downDelta, up: prevHour.up + upDelta },
            },
            lastSampleMs: now,
          };
          try {
            localStorage.setItem(
              getTenantStorageKey(user.tenantUuid, `daily_traffic_${activeRouter.id}`),
              JSON.stringify(nextSample)
            );
          } catch {
            // ignore storage errors
          }
          return nextSample;
        });

        const nextAlerts = evaluateRouterAlerts({
          telemetry: tel,
          routerName: activeRouter.name,
          isConnected: true,
          wasConnected: wasConnectedRef.current,
          lowVoltageThreshold:
            telegram.enableBatteryGuard !== false ? telegram.lowVoltageThreshold ?? 22.5 : undefined,
        });
        wasConnectedRef.current = true;
        setNocAlerts(nextAlerts);

        const alertSig = nextAlerts.map((a) => a.id).join('|');
        if (alertSig && alertSig !== lastAlertKeysRef.current) {
          lastAlertKeysRef.current = alertSig;
          triggerChime();
          if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
            try {
              const first = nextAlerts[0];
              new Notification(lang === 'ar' ? first.titleAr : first.titleEn, {
                body: lang === 'ar' ? first.detailAr : first.detailEn,
              });
            } catch {
              // ignore notification error
            }
          }
        } else if (!alertSig) {
          lastAlertKeysRef.current = '';
        }

        setRouters((prev) => {
          const target = prev.find((r) => r.id === activeRouter.id);
          if (!target) return prev;
          const nextModel = tel.board || target.model;
          if (target.status === 'connected' && target.model === nextModel) {
            return prev;
          }
          const updated = prev.map((r) =>
            r.id === activeRouter.id
              ? {
                  ...r,
                  model: nextModel,
                  status: 'connected' as const,
                  lastConnectedAt: new Date(tel.timestamp).toISOString(),
                }
              : r
          );
          saveTenantRouters(user.tenantUuid, updated);
          return updated;
        });

        if (!userForcedSandboxRef.current && mode !== 'live') {
          setMode('live');
        }
      } else if (!res.isFresh) {
        setLiveTelemetry(null);
        const offlineAlerts = evaluateRouterAlerts({
          telemetry: null,
          routerName: activeRouter.name,
          isConnected: false,
          wasConnected: wasConnectedRef.current,
        });
        if (wasConnectedRef.current) {
          wasConnectedRef.current = false;
          setNocAlerts(offlineAlerts);
          if (offlineAlerts.length > 0) triggerChime();
        }
        if (mode === 'live') {
          setRouters((prev) => {
            const target = prev.find((r) => r.id === activeRouter.id);
            if (!target || target.status !== 'connected') return prev;
            const updated = prev.map((r) =>
              r.id === activeRouter.id ? { ...r, status: 'disconnected' as const } : r
            );
            saveTenantRouters(user.tenantUuid, updated);
            return updated;
          });
        }
      }
    };

    void pollTelemetry();
    const timer = setInterval(pollTelemetry, 5000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [
    user,
    activeRouter?.id,
    activeRouter?.name,
    activeModule,
    mode,
    lang,
    telegram.enableBatteryGuard,
    telegram.lowVoltageThreshold,
  ]);

  // Fetch cached Heavy Inventory when viewing NOC or Cloud RADIUS PPPoE in Live mode
  useEffect(() => {
    if (
      !user ||
      !activeRouter ||
      (activeModule !== 'noc' &&
        activeModule !== 'radius_pppoe' &&
        activeModule !== 'mikrotik_workspace' &&
        activeModule !== 'connection') ||
      mode !== 'live'
    )
      return;
    let cancelled = false;
    (async () => {
      const invRes = await cloudFetchRouterInventory(user.tenantUuid, activeRouter.id);
      if (!cancelled && invRes.ok && invRes.inventory) {
        setLiveInventory(invRes.inventory);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, activeRouter?.id, activeModule, mode]);

  // Sync per-router daily traffic counter & cached public IP/DDNS info
  useEffect(() => {
    if (!user || !activeRouter) return;
    setDailyTraffic(loadDailyTraffic(user.tenantUuid, activeRouter.id));
    try {
      const cachedPub = localStorage.getItem(
        getTenantStorageKey(user.tenantUuid, `public_info_${activeRouter.id}`)
      );
      setPublicInfo(
        cachedPub ? normalizeRouterPublicInfo(JSON.parse(cachedPub) as RouterPublicInfo) : null
      );
    } catch {
      setPublicInfo(null);
    }
    if (mode !== 'live') return;
    let cancelled = false;
    (async () => {
      const infoRes = await cloudFetchRouterPublicInfo(user.tenantUuid, activeRouter.id);
      if (!cancelled && infoRes.ok && infoRes.info) {
        const normalized = normalizeRouterPublicInfo(infoRes.info) || infoRes.info;
        setPublicInfo(normalized);
        try {
          localStorage.setItem(
            getTenantStorageKey(user.tenantUuid, `public_info_${activeRouter.id}`),
            JSON.stringify(infoRes.info)
          );
        } catch {
          // ignore
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, activeRouter?.id, mode]);

  // Poll Global Owner Update Broadcast for all authenticated devices
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    const checkBroadcast = async () => {
      const res = await cloudFetchSystemBroadcast();
      if (!cancelled && res.ok && res.broadcast) {
        setSystemBroadcast(res.broadcast);
      }
    };
    void checkBroadcast();
    const timer = setInterval(checkBroadcast, 45_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [user]);

  const handleDismissBroadcast = (id: string) => {
    setDismissedBroadcastId(id);
    try {
      localStorage.setItem('mikrocore_dismissed_broadcast_id', id);
    } catch {
      // ignore storage errors
    }
  };

  const handleSaveCustomProfiles = (nextProfiles: SpeedProfile[]) => {
    setCustomProfiles(nextProfiles);
    if (user) saveTenantCustomProfiles(user.tenantUuid, nextProfiles);
  };

  const handleSaveVouchers = (nextVouchers: GeneratedVoucher[]) => {
    setVouchers(nextVouchers);
    if (user) saveTenantVouchers(user.tenantUuid, nextVouchers);
  };

  const handleSavePortal = (nextPortal: CaptivePortalConfig) => {
    setPortal(nextPortal);
    if (user) saveTenantPortal(user.tenantUuid, nextPortal);
  };

  const handleSaveResellers = (next: ResellerAccount[]) => {
    setResellers(next);
    if (user) saveTenantResellers(user.tenantUuid, next);
  };

  const handleSaveTransactions = (next: FinanceTransaction[]) => {
    setTransactions(next);
    if (user) saveTenantTransactions(user.tenantUuid, next);
  };

  const handleSaveRates = (next: ExchangeRates) => {
    setRates(next);
    if (user) saveTenantRates(user.tenantUuid, next);
  };

  const handleSaveTowers = (next: TowerNode[]) => {
    setTowers(next);
    if (user) saveTenantTowers(user.tenantUuid, next);
  };

  const handleSaveCpes = (next: CpeDevice[]) => {
    setCpes(next);
    if (user) saveTenantCpes(user.tenantUuid, next);
  };

  const handleSaveSubscribers = (next: PppoeSubscriber[]) => {
    setSubscribers(next);
    if (user) saveTenantSubscribers(user.tenantUuid, next);
  };

  const handleSaveTelegram = (next: TelegramBotConfig) => {
    setTelegram(next);
    if (user) saveTenantTelegram(user.tenantUuid, next);
  };

  const handleSaveToVault = (
    name: string,
    content: string,
    type: 'rsc' | 'backup' = 'rsc'
  ) => {
    const newItem: BackupVaultItem = {
      id: generateUUID(),
      name,
      type,
      createdAt: new Date().toISOString(),
      routerHost: activeRouter.host,
      sizeLabel: `${Math.max(0.5, content.length / 1024).toFixed(1)} KB`,
      content,
    };
    const next = [newItem, ...vaultItems];
    setVaultItems(next);
    if (user) saveTenantVault(user.tenantUuid, next);
  };

  const handleAddVaultItem = (item: BackupVaultItem) => {
    const next = [item, ...vaultItems];
    setVaultItems(next);
    if (user) saveTenantVault(user.tenantUuid, next);
  };

  const handleDeleteVaultItem = (id: string) => {
    const next = vaultItems.filter((i) => i.id !== id);
    setVaultItems(next);
    if (user) saveTenantVault(user.tenantUuid, next);
  };

  const handleQuickBackup = () => {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const safeName = sanitizeRouterOsInput(activeRouter.name, { allowSpaces: true, fallback: 'MikroTik' });
    const content = [
      `# Shaban MikroCore Quick Backup Snapshot`,
      `# Router: ${safeName} (${sanitizeRouterOsInput(activeRouter.host, { fallback: '192.168.88.1' })})`,
      `# OS: RouterOS ${activeRouter.osVersion.toUpperCase()}`,
      `/system identity set name="${safeName}"`,
      `/export terse`,
    ].join('\n');
    handleSaveToVault(`${activeRouter.name}_${stamp}.rsc`, content, 'rsc');
  };

  const handleTestInSandbox = (script: string) => {
    setPendingSandboxScript(script);
    setMode('sandbox');
    setActiveModule('sandbox');
  };

  const handlePromoteToLive = (script: string) => {
    setMode('live');
    if (script.trim()) {
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      handleSaveToVault(`Promoted_Live_${stamp}.rsc`, script, 'rsc');
    }
    setPromoteNotice(
      lang === 'ar'
        ? `تم التبديل إلى وضع Live Router وحفظ السكربت في الخزنة تمهيداً للتطبيق على ${activeRouter.name}.`
        : `Switched to Live Router Mode and archived validated script for ${activeRouter.name}.`
    );
    setActiveModule('connection');
    setTimeout(() => setPromoteNotice(''), 6000);
  };

  if (!user) {
    return (
      <>
        <LoginGate
          lang={lang}
          onToggleLang={toggleLang}
          onAuthenticated={handleAuthenticated}
          sessionExpiredNotice={sessionNotice}
        />
        <OfflineIndicator lang={lang} />
      </>
    );
  }

  const radiusLevel = getModuleGroupAccessLevel(user, 'radius');
  const isRadiusEmbeddedTowersFinance =
    (activeModule === 'finance' || activeModule === 'towers') &&
    radiusLevel !== 'locked';
  const towersFinanceLevel = getModuleGroupAccessLevel(user, 'towers_finance');
  const moduleAuthorized =
    isModuleAuthorized(user, activeModule) || isRadiusEmbeddedTowersFinance;
  const moduleReadOnly =
    isRadiusEmbeddedTowersFinance && towersFinanceLevel === 'locked'
      ? radiusLevel === 'view_only'
      : isModuleReadOnly(user, activeModule);
  const lockedGroup = getModuleRbacGroup(activeModule);
  const mikrotikRoute = resolveMikroTikSubTab(activeModule);

  return (
    <div
      className={`min-h-screen flex flex-col transition-colors duration-200 ${
        theme === 'light'
          ? 'bg-slate-100 text-slate-900'
          : 'bg-slate-950 text-slate-100'
      }`}
    >
      <TopBar
        lang={lang}
        onToggleLang={toggleLang}
        theme={theme}
        onToggleTheme={toggleTheme}
        mode={mode}
        onChangeMode={handleChangeMode}
        activeRouter={activeRouter}
        user={user}
        mobileMenuOpen={mobileMenuOpen}
        onToggleMobileMenu={() => setMobileMenuOpen((o) => !o)}
        onOpenVault={() => setVaultOpen(true)}
        onOpenAdmin={() => {
          if (user.role === 'superadmin') {
            setActiveModule('admin');
          }
          setMobileMenuOpen(false);
        }}
        onLogout={handleLogout}
      />

      <div className="flex flex-1 min-w-0">
        <SidebarNav
          lang={lang}
          activeModule={activeModule}
          activeFtthTab={ftthTab}
          activeNocTab={nocTab}
          activeCiscoTab={ciscoTab}
          activeMultiVendorTab={multiVendorTab}
          activeMikrotikTab={activeModule === 'mikrotik_workspace' ? mikrotikTab : mikrotikRoute.subTab}
          activeConnectivityTab={activeModule === 'vpn_l2tp' ? 'vpn_tunnel' : connectivityTab}
          onSelectModule={setActiveModule}
          onSelectTarget={handleSelectNavTarget}
          collapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
          user={user}
        />

        <main className="flex-1 min-w-0 p-4 sm:p-6 pb-24 overflow-x-hidden">
          {/* 260ms Fiber-Optic Tab Switch Pulse Indicator */}
          <div
            key={`pulse-${activeModule}-${mikrotikTab}-${nocTab}-${ciscoTab}-${multiVendorTab}-${connectivityTab}`}
            aria-hidden="true"
            className="fiber-pulse-progress"
          />
          <div
            key={`view-${activeModule}-${mikrotikTab}-${nocTab}-${ciscoTab}-${multiVendorTab}-${connectivityTab}`}
            className="mx-auto max-w-6xl space-y-6 mikrocore-view-enter"
          >
            {systemBroadcast && systemBroadcast.id !== dismissedBroadcastId && (
              <div
                role="status"
                className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border px-4 py-3 ${
                  theme === 'light'
                    ? 'border-sky-300 bg-sky-50 text-slate-900 shadow-sm'
                    : 'noc-glass border-cyan-400/50 bg-slate-900/95 shadow-[0_0_24px_rgba(0,229,255,0.16)]'
                }`}
              >
                <div className="space-y-1 min-w-0">
                  <p
                    className={`text-xs font-extrabold ${
                      theme === 'light' ? 'text-sky-800' : 'text-cyan-300'
                    }`}
                  >
                    {lang === 'ar'
                      ? 'تم إصدار تحديث جديد من المالك إسماعيل شعبان'
                      : 'New Update Released by Owner Ismaeil Shaban'}
                  </p>
                  <p
                    className={`text-sm font-bold ${
                      theme === 'light' ? 'text-slate-900' : 'text-white'
                    }`}
                  >
                    {systemBroadcast.title}
                  </p>
                  <p
                    className={`text-xs leading-relaxed ${
                      theme === 'light' ? 'text-slate-700' : 'text-slate-200'
                    }`}
                  >
                    {systemBroadcast.message}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDismissBroadcast(systemBroadcast.id)}
                  className={`self-start sm:self-center shrink-0 rounded-xl border px-3.5 py-2 text-xs font-bold cursor-pointer whitespace-nowrap ${
                    theme === 'light'
                      ? 'border-sky-300 bg-white text-sky-900 hover:bg-sky-100'
                      : 'border-cyan-400/40 bg-[#050A18]/80 text-cyan-200 hover:bg-cyan-500/20'
                  }`}
                >
                  {lang === 'ar' ? 'إغلاق الإشعار' : 'Dismiss'}
                </button>
              </div>
            )}

            {promoteNotice && (
              <div
                className={`rounded-xl border px-4 py-2.5 text-xs font-semibold ${
                  theme === 'light'
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                    : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                }`}
              >
                {promoteNotice}
              </div>
            )}

            {!moduleAuthorized && (
              <div
                data-testid="rbac-access-denied"
                className={`rounded-2xl border p-8 text-center space-y-4 ${
                  theme === 'light'
                    ? 'border-amber-300 bg-white shadow-sm'
                    : 'noc-glass border-amber-400/45'
                }`}
              >
                <div
                  className={`mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border ${
                    theme === 'light'
                      ? 'border-amber-300 bg-amber-50 text-amber-700'
                      : 'border-amber-400/50 bg-amber-500/15 text-amber-300'
                  }`}
                >
                  <Lock className="h-7 w-7" />
                </div>
                <div className="space-y-1.5 max-w-xl mx-auto">
                  <h2
                    className={`text-lg font-extrabold flex items-center justify-center gap-2 ${
                      theme === 'light' ? 'text-slate-900' : 'text-white'
                    }`}
                  >
                    <ShieldAlert
                      className={`h-5 w-5 ${
                        theme === 'light' ? 'text-amber-600' : 'text-amber-400'
                      }`}
                    />
                    <span>
                      {lang === 'ar' ? 'القسم مقفل حسب الصلاحيات' : 'Module Access Restricted'}
                    </span>
                  </h2>
                  <p
                    className={`text-sm font-bold leading-relaxed ${
                      theme === 'light' ? 'text-amber-900' : 'text-amber-200'
                    }`}
                  >
                    {lang === 'ar'
                      ? 'غير مصرح لك بالوصول إلى هذا القسم — يرجى مراجعة الإدارة أو الموزع الرئيسي لتفعيل الصلاحية'
                      : 'You are not authorized to access this section — please contact Administration or your Master Reseller to activate permission.'}
                  </p>
                  {lockedGroup !== 'public' && lockedGroup !== 'admin' && (
                    <p
                      className={`text-xs ${
                        theme === 'light' ? 'text-slate-600' : 'text-slate-400'
                      }`}
                    >
                      {lang === 'ar' ? 'القسم المطلوب:' : 'Required Module:'}{' '}
                      <span
                        className={`font-bold ${
                          theme === 'light' ? 'text-sky-700' : 'text-cyan-300'
                        }`}
                      >
                        {getRbacGroupLabel(lockedGroup, lang)}
                      </span>
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setActiveModule(getFirstAuthorizedModule(user))}
                    className="rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-400 px-5 py-2 text-xs font-extrabold text-slate-950 hover:brightness-110 cursor-pointer"
                  >
                    {lang === 'ar' ? 'العودة إلى الأقسام المفعلة' : 'Go to Authorized Modules'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveModule('guide')}
                    className={`rounded-xl border px-4 py-2 text-xs font-bold cursor-pointer ${
                      theme === 'light'
                        ? 'border-slate-300 bg-slate-100 text-slate-800 hover:bg-slate-200'
                        : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-cyan-400/50'
                    }`}
                  >
                    {lang === 'ar' ? 'دليل الاستخدام' : 'User Guide'}
                  </button>
                </div>
              </div>
            )}

            {moduleAuthorized && activeModule !== 'video_library' && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 shadow-sm">
                <div className="flex items-center gap-2 min-w-0 text-xs font-bold text-slate-700 dark:text-slate-200">
                  <Film className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span className="truncate">
                    {lang === 'ar'
                      ? `شرح هذه الميزة: ${
                          getTutorialById(
                            getTutorialIdForView(activeModule, {
                              mikrotikTab:
                                activeModule === 'mikrotik_workspace'
                                  ? mikrotikTab
                                  : mikrotikRoute.subTab,
                              ftthTab,
                              connectivityTab,
                              nocTab,
                              ciscoTab,
                              multiVendorTab,
                            })
                          ).titleAr
                        }`
                      : 'Interactive Silent HD Tutorial for this view'}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setVideoModalOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-extrabold text-white shadow-sm hover:bg-emerald-700 transition cursor-pointer whitespace-nowrap"
                  >
                    <span>🎬 فيديو الشرح</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setVideoLibraryInitialId(
                        getTutorialIdForView(activeModule, {
                          mikrotikTab:
                            activeModule === 'mikrotik_workspace'
                              ? mikrotikTab
                              : mikrotikRoute.subTab,
                          ftthTab,
                          connectivityTab,
                          nocTab,
                          ciscoTab,
                          multiVendorTab,
                        })
                      );
                      setActiveModule('video_library');
                    }}
                    className="hidden sm:inline-flex items-center rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-sky-400 hover:text-sky-700 dark:hover:border-sky-400 dark:hover:text-sky-300 cursor-pointer whitespace-nowrap"
                  >
                    {lang === 'ar' ? 'المكتبة الكاملة' : 'All Videos'}
                  </button>
                </div>
              </div>
            )}

            {moduleAuthorized && (activeModule === 'noc' || activeModule === 'topology') && (
              <LiveNocDashboard
                lang={lang}
                mode={mode}
                activeRouter={activeRouter}
                tenantUuid={user.tenantUuid}
                liveTelemetry={liveTelemetry}
                liveInventory={liveInventory}
                routerSerial={liveTelemetry?.serialNumber || boundRouterSerial}
                nocAlerts={mode === 'live' ? nocAlerts : []}
                initialTab={activeModule === 'topology' ? 'topology' : nocTab}
                readOnly={moduleReadOnly}
                onInventoryUpdated={(inv) => setLiveInventory(inv)}
                onQuickBackup={() => {
                  if (!moduleReadOnly) handleQuickBackup();
                }}
              />
            )}

            {moduleAuthorized && MIKROTIK_WORKSPACE_MODULES.has(activeModule) && (
              <MikroTikWorkspaceModule
                lang={lang}
                mode={mode}
                user={user}
                activeRouter={activeRouter}
                tenantUuid={user.tenantUuid}
                liveTelemetry={liveTelemetry}
                liveInventory={liveInventory}
                routerSerial={liveTelemetry?.serialNumber || boundRouterSerial}
                nocAlerts={mode === 'live' ? nocAlerts : []}
                publicInfo={publicInfo}
                onPublicInfoUpdated={(info) => {
                  setPublicInfo(info);
                  try {
                    if (info) {
                      localStorage.setItem(
                        getTenantStorageKey(user.tenantUuid, `public_info_${activeRouter.id}`),
                        JSON.stringify(info)
                      );
                    }
                  } catch {
                    // ignore
                  }
                }}
                dailyTraffic={dailyTraffic}
                onResetDailyTraffic={() => {
                  if (moduleReadOnly) return;
                  const empty = createEmptyDailyTraffic();
                  setDailyTraffic(empty);
                  try {
                    localStorage.setItem(
                      getTenantStorageKey(user.tenantUuid, `daily_traffic_${activeRouter.id}`),
                      JSON.stringify(empty)
                    );
                  } catch {
                    // ignore
                  }
                }}
                portal={portal}
                onSavePortal={(nextPortal) => {
                  if (!moduleReadOnly) handleSavePortal(nextPortal);
                }}
                vaultItems={vaultItems}
                onAddVaultItem={(item) => {
                  if (!moduleReadOnly) handleAddVaultItem(item);
                }}
                onDeleteVaultItem={(id) => {
                  if (!moduleReadOnly) handleDeleteVaultItem(id);
                }}
                onReloadTenantData={() => reloadTenantData(user.tenantUuid)}
                sandboxState={sandboxState}
                onUpdateSandboxState={setSandboxState}
                pendingSandboxScript={pendingSandboxScript}
                onClearPendingSandboxScript={() => setPendingSandboxScript('')}
                onPromoteToLive={(script) => {
                  if (!moduleReadOnly) handlePromoteToLive(script);
                }}
                onTestInSandbox={handleTestInSandbox}
                onInventoryUpdated={(inv) => setLiveInventory(inv)}
                onQuickBackup={() => {
                  if (!moduleReadOnly) handleQuickBackup();
                }}
                onSaveToVault={(name, content, type) => {
                  if (!moduleReadOnly) handleSaveToVault(name, content, type);
                }}
                initialSubTab={activeModule === 'mikrotik_workspace' ? mikrotikTab : mikrotikRoute.subTab}
                initialEnterpriseTool={mikrotikRoute.enterpriseTool}
                readOnly={moduleReadOnly}
              />
            )}

            {moduleAuthorized &&
              (activeModule === 'cisco' ||
                activeModule === 'cisco_vlans' ||
                activeModule === 'cisco_l2' ||
                activeModule === 'cisco_lacp' ||
                activeModule === 'cisco_routing' ||
                activeModule === 'cisco_qos') && (
                <CiscoProModule
                  lang={lang}
                  mode={mode}
                  activeRouter={activeRouter}
                  tenantUuid={user.tenantUuid}
                  focusedTab={
                    activeModule === 'cisco_l2'
                      ? 'l2'
                      : activeModule === 'cisco_lacp'
                      ? 'lacp'
                      : activeModule === 'cisco_routing'
                      ? 'routing'
                      : activeModule === 'cisco_qos'
                      ? 'qos'
                      : activeModule === 'cisco'
                      ? ciscoTab
                      : 'vlans'
                  }
                  onSaveToVault={(name, content, type) => {
                    if (!moduleReadOnly) handleSaveToVault(name, content, type);
                  }}
                  readOnly={moduleReadOnly}
                />
              )}

            {moduleAuthorized &&
              (activeModule === 'ubiquiti_pro' ||
                activeModule === 'pfsense_pro' ||
                activeModule === 'huawei_zte_pro') && (
                <MultiVendorWorkspaceModule
                  vendor={
                    activeModule === 'ubiquiti_pro'
                      ? 'ubiquiti'
                      : activeModule === 'pfsense_pro'
                      ? 'pfsense'
                      : 'huawei_zte'
                  }
                  lang={lang}
                  mode={mode}
                  activeRouter={activeRouter}
                  tenantUuid={user.tenantUuid}
                  initialTab={multiVendorTab}
                  onSaveToVault={(name, content, type) => {
                    if (!moduleReadOnly) handleSaveToVault(name, content, type);
                  }}
                  readOnly={moduleReadOnly}
                />
              )}

            {moduleAuthorized && activeModule === 'ftth_core' && (
              <FtthCoreModule
                lang={lang}
                mode={mode}
                activeRouter={activeRouter}
                tenantUuid={user.tenantUuid}
                initialTab={ftthTab}
                onTabChange={setFtthTab}
                onSaveToVault={(name, content, type) => {
                  if (!moduleReadOnly) handleSaveToVault(name, content, type);
                }}
                readOnly={moduleReadOnly}
              />
            )}

            {moduleAuthorized &&
              (activeModule === 'radius_setup' ||
                activeModule === 'radius_profiles' ||
                activeModule === 'radius_vouchers' ||
                activeModule === 'radius_pppoe' ||
                activeModule === 'radius_resellers' ||
                activeModule === 'radius_reports' ||
                activeModule === 'radius_branches' ||
                ((activeModule === 'finance' || activeModule === 'towers') &&
                  isModuleGroupAuthorized(user, 'radius'))) && (
                <CloudRadiusModule
                  activeTab={activeModule as RadiusModuleTabId | 'finance' | 'towers'}
                  onSelectTab={setActiveModule}
                  lang={lang}
                  mode={mode}
                  user={user}
                  activeRouter={activeRouter}
                  tenantUuid={user.tenantUuid}
                  accountType={user.accountType}
                  parentTenantUuid={user.parentTenantUuid}
                  branchId={user.branchId}
                  branchName={user.branchName}
                  expiryDate={user.expiryDate}
                  portalNetworkName={portal.networkTitle}
                  portalSupportPhone={portal.supportPhone1}
                  liveInventory={liveInventory}
                  liveTelemetry={liveTelemetry}
                  allowedModules={user.allowedModules}
                  financeBundle={{
                    resellers,
                    onSaveResellers: handleSaveResellers,
                    transactions,
                    onSaveTransactions: handleSaveTransactions,
                    rates,
                    onSaveRates: handleSaveRates,
                    subscribers,
                    onSaveSubscribers: handleSaveSubscribers,
                  }}
                  towersBundle={{
                    towers,
                    onSaveTowers: handleSaveTowers,
                    cpes,
                    onSaveCpes: handleSaveCpes,
                    telegram,
                    onSaveTelegram: handleSaveTelegram,
                    vouchers,
                    onSaveVouchers: handleSaveVouchers,
                    resellers,
                    onSaveResellers: handleSaveResellers,
                  }}
                  liveTelemetrySerial={liveTelemetry?.serialNumber || boundRouterSerial}
                  onRouterSerialBound={(serial) => setBoundRouterSerial(serial)}
                  onSaveToVault={handleSaveToVault}
                />
              )}

            {moduleAuthorized &&
              activeModule === 'finance' &&
              !isModuleGroupAuthorized(user, 'radius') && (
                <FinancePosModule
                  lang={lang}
                  resellers={resellers}
                  onSaveResellers={(next) => {
                    if (!moduleReadOnly) handleSaveResellers(next);
                  }}
                  transactions={transactions}
                  onSaveTransactions={(next) => {
                    if (!moduleReadOnly) handleSaveTransactions(next);
                  }}
                  rates={rates}
                  onSaveRates={(next) => {
                    if (!moduleReadOnly) handleSaveRates(next);
                  }}
                  subscribers={subscribers}
                  onSaveSubscribers={(next) => {
                    if (!moduleReadOnly) handleSaveSubscribers(next);
                  }}
                  activeRouter={activeRouter}
                  tenantUuid={user.tenantUuid}
                  mode={mode}
                  networkTitle={portal.networkTitle}
                  readOnly={moduleReadOnly}
                />
              )}

            {moduleAuthorized &&
              activeModule === 'towers' &&
              !isModuleGroupAuthorized(user, 'radius') && (
                <TowersAutomationModule
                  lang={lang}
                  mode={mode}
                  user={user}
                  activeRouter={activeRouter}
                  tenantUuid={user.tenantUuid}
                  liveTelemetry={liveTelemetry}
                  towers={towers}
                  onSaveTowers={(next) => {
                    if (!moduleReadOnly) handleSaveTowers(next);
                  }}
                  cpes={cpes}
                  onSaveCpes={(next) => {
                    if (!moduleReadOnly) handleSaveCpes(next);
                  }}
                  telegram={telegram}
                  onSaveTelegram={(next) => {
                    if (!moduleReadOnly) handleSaveTelegram(next);
                  }}
                  vouchers={vouchers}
                  onSaveVouchers={(next) => {
                    if (!moduleReadOnly) handleSaveVouchers(next);
                  }}
                  resellers={resellers}
                  onSaveResellers={(next) => {
                    if (!moduleReadOnly) handleSaveResellers(next);
                  }}
                  onSaveToVault={(name, content, type) => {
                    if (!moduleReadOnly) handleSaveToVault(name, content, type);
                  }}
                  readOnly={moduleReadOnly}
                />
              )}

            {moduleAuthorized &&
              (activeModule === 'connection' || activeModule === 'vpn_l2tp') && (
                <UnifiedConnectivityModule
                  lang={lang}
                  mode={mode}
                  user={user}
                  routers={routers}
                  activeRouterId={activeRouter.id}
                  onSelectRouter={setActiveRouterId}
                  onSaveRouters={(next) => {
                    if (!moduleReadOnly) handleSaveRouters(next);
                  }}
                  onSaveToVault={(name, content, type) => {
                    if (!moduleReadOnly) handleSaveToVault(name, content, type);
                  }}
                  onSwitchToLiveMode={() => {
                    userForcedSandboxRef.current = false;
                    setMode('live');
                  }}
                  onTelemetryDetected={(tel) => setLiveTelemetry(tel)}
                  liveTelemetry={liveTelemetry}
                  liveInventory={liveInventory}
                  dailyTraffic={dailyTraffic}
                  onResetDailyTraffic={() => {
                    if (moduleReadOnly) return;
                    const empty = createEmptyDailyTraffic();
                    setDailyTraffic(empty);
                    try {
                      localStorage.setItem(
                        getTenantStorageKey(user.tenantUuid, `daily_traffic_${activeRouter.id}`),
                        JSON.stringify(empty)
                      );
                    } catch {
                      // ignore
                    }
                  }}
                  publicInfo={publicInfo}
                  onPublicInfoUpdated={(info) => {
                    setPublicInfo(info);
                    try {
                      if (info) {
                        localStorage.setItem(
                          getTenantStorageKey(user.tenantUuid, `public_info_${activeRouter.id}`),
                          JSON.stringify(info)
                        );
                      }
                    } catch {
                      // ignore
                    }
                  }}
                  initialSubTab={activeModule === 'vpn_l2tp' ? 'vpn_tunnel' : connectivityTab}
                  onSubTabChange={setConnectivityTab}
                  readOnly={moduleReadOnly}
                />
              )}

            {moduleAuthorized &&
              canAccessPermissionsPanel(user) &&
              (activeModule === 'rbac_center' || activeModule === 'admin') && (
                <PermissionsLockModule
                  lang={lang}
                  user={user}
                  onAdminUsernameChanged={(nextUsername) => {
                    const updated = { ...user, username: nextUsername };
                    saveSession(updated);
                    setUser(updated);
                  }}
                  onNavigateToRadiusVouchers={() => setActiveModule('radius_vouchers')}
                />
              )}

            {moduleAuthorized &&
              (activeModule === 'guide' || activeModule === 'ai_assistant') && (
                <AcademyAndAiModule
                  lang={lang}
                  mode={mode}
                  activeRouter={activeRouter}
                  tenantUuid={user.tenantUuid}
                  liveTelemetry={liveTelemetry}
                  onNavigateModule={setActiveModule}
                  onTestInSandbox={handleTestInSandbox}
                  initialSubTab={activeModule === 'ai_assistant' ? 'ai_architect' : 'guide'}
                  onSubTabChange={(nextTab) =>
                    setActiveModule(nextTab === 'ai_architect' ? 'ai_assistant' : 'guide')
                  }
                />
              )}

            {moduleAuthorized && activeModule === 'video_library' && (
              <VideoTutorialsLibraryModule
                user={user}
                initialTutorialId={videoLibraryInitialId}
                liveContext={
                  {
                    routerIdentity: activeRouter.name || 'MikroTik',
                    routerModel: liveTelemetry?.board || activeRouter.model || 'RB4011iGS+',
                    routerVersion: liveTelemetry?.version || activeRouter.osVersion || '7.15',
                    interfaces:
                      liveTelemetry?.interfaces && liveTelemetry.interfaces.length > 0
                        ? liveTelemetry.interfaces.map((i) => i.name)
                        : ['ether1-WAN1', 'ether2-WAN2', 'ether3-Tower', 'bridge-LAN'],
                    serverIp: loadSystemRadiusSettings().serverIp,
                    vpnConnected: Boolean(mode === 'live' && liveTelemetry),
                    uptime: liveTelemetry?.uptime || '14d 06:22:18',
                    rxMbps: liveTelemetry ? Math.round((liveTelemetry.rxBps || 0) / 1_000_000) : 248,
                    txMbps: liveTelemetry ? Math.round((liveTelemetry.txBps || 0) / 1_000_000) : 62,
                    hotspotCount: liveTelemetry?.hotspot ?? 142,
                    pppCount: liveTelemetry?.ppp ?? 42,
                  } satisfies VideoPlayerLiveContext
                }
              />
            )}
          </div>
        </main>
      </div>

      <BottomQuickNav
        lang={lang}
        activeModule={activeModule}
        user={user}
        onSelectTarget={handleSelectNavTarget}
      />

      <BackupVaultModal
        open={vaultOpen}
        onClose={() => setVaultOpen(false)}
        lang={lang}
        mode={mode}
        activeRouter={activeRouter}
        items={vaultItems}
        onAddItem={(item) => {
          if (getModuleGroupAccessLevel(user, 'mikrotik') === 'full') handleAddVaultItem(item);
        }}
        onDeleteItem={(id) => {
          if (getModuleGroupAccessLevel(user, 'mikrotik') === 'full') handleDeleteVaultItem(id);
        }}
        readOnly={getModuleGroupAccessLevel(user, 'mikrotik') !== 'full'}
      />

      <FloatingAssistant
        lang={lang}
        mode={mode}
        activeRouter={activeRouter}
        tenantUuid={user.tenantUuid}
        liveTelemetry={liveTelemetry}
        externalOpen={assistantOpen}
        onExternalOpenChange={setAssistantOpen}
        onNavigateModule={setActiveModule}
        onTestInSandbox={handleTestInSandbox}
      />
      <OfflineIndicator lang={lang} />
      <SilentVideoModal
        open={videoModalOpen}
        tutorial={getTutorialById(
          getTutorialIdForView(activeModule, {
            mikrotikTab:
              activeModule === 'mikrotik_workspace' ? mikrotikTab : mikrotikRoute.subTab,
            ftthTab,
            connectivityTab,
            nocTab,
            ciscoTab,
            multiVendorTab,
          })
        )}
        liveContext={
          {
            routerIdentity: activeRouter.name || 'MikroTik',
            routerModel: liveTelemetry?.board || activeRouter.model || 'RB4011iGS+',
            routerVersion: liveTelemetry?.version || activeRouter.osVersion || '7.15',
            interfaces:
              liveTelemetry?.interfaces && liveTelemetry.interfaces.length > 0
                ? liveTelemetry.interfaces.map((i) => i.name)
                : ['ether1-WAN1', 'ether2-WAN2', 'ether3-Tower', 'bridge-LAN'],
            serverIp: loadSystemRadiusSettings().serverIp,
            vpnConnected: Boolean(mode === 'live' && liveTelemetry),
            uptime: liveTelemetry?.uptime || '14d 06:22:18',
            rxMbps: liveTelemetry ? Math.round((liveTelemetry.rxBps || 0) / 1_000_000) : 248,
            txMbps: liveTelemetry ? Math.round((liveTelemetry.txBps || 0) / 1_000_000) : 62,
            hotspotCount: liveTelemetry?.hotspot ?? 142,
            pppCount: liveTelemetry?.ppp ?? 42,
          } satisfies VideoPlayerLiveContext
        }
        onClose={() => setVideoModalOpen(false)}
        onOpenLibrary={() => {
          setVideoLibraryInitialId(
            getTutorialIdForView(activeModule, {
              mikrotikTab:
                activeModule === 'mikrotik_workspace' ? mikrotikTab : mikrotikRoute.subTab,
              ftthTab,
              connectivityTab,
              nocTab,
              ciscoTab,
              multiVendorTab,
            })
          );
          setVideoModalOpen(false);
          setActiveModule('video_library');
        }}
      />
    </div>
  );
}
