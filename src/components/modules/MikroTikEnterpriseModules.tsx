import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  BarChart3,
  Check,
  CheckCircle2,
  Construction,
  Copy,
  Download,
  ExternalLink,
  Gauge,
  Globe,
  KeyRound,
  Play,
  Plus,
  Power,
  RadioTower,
  RefreshCw,
  RotateCcw,
  SatelliteDish,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import {
  AppMode,
  DailyTrafficSample,
  Language,
  RouterProfile,
  RouterPublicInfo,
} from '../../types/mikrocore';
import {
  RouterCloudTelemetry,
  cloudFetchAllTenantUidsShallow,
  cloudFetchRouterPublicInfo,
  cloudFetchSystemWireGuardConfig,
  cloudFetchTenantVpnRecord,
  cloudSaveSystemWireGuardConfig,
  cloudSaveTenantVpnRecord,
  cloudSaveTenantWgPublicKey,
  cloudSendAndAwaitRouterCommand,
} from '../../utils/firebaseCloud';
import {
  connectNativeWireGuard,
  disconnectNativeWireGuard,
  generateNativeWireGuardKeyPair,
  getNativeWireGuardState,
  isNativeCapacitorAndroid,
} from '../../utils/nativeWireGuard';
import {
  NativeVpnBridgeLike,
  VPN_VPS_SERVER_IP,
  WG_ALLOWED_IPS,
  WG_ENDPOINT,
  WG_SERVER_PUBLIC_KEY,
  analyzeRouterPublicInfo,
  buildFetchPublicIpCommand,
  buildLoopProtectDisableCommand,
  buildLoopProtectEnableCommand,
  buildMaintenanceDisableCommand,
  buildMaintenanceEnableCommand,
  buildQuotaGuardDisableCommand,
  buildQuotaGuardEnableCommand,
  buildStarlinkPeakSaverDisableCommand,
  buildStarlinkPeakSaverEnableCommand,
  buildTenantL2tpClientDisableCommand,
  buildTenantL2tpClientEnableCommand,
  buildTenantWireGuardAddress,
  buildWireGuardQuickConfig,
  deriveTenantSubnetFromSortedUids,
  deriveTenantVpnIdentity,
  deriveTenantWireGuardSubnet,
  deriveWireGuardPublicKeyBase64,
  detectNativeVpnBridge,
  formatDurationHms,
  generateVpnPassword,
  generateWireGuardPrivateKeyBase64,
} from '../../engine/enterpriseToolsEngine';
import { CodeTerminalBox } from '../CodeTerminalBox';

export type EnterpriseMikroTikModuleId =
  | 'public_ip'
  | 'vpn_l2tp'
  | 'starlink_quota'
  | 'quota_guard'
  | 'loop_protect'
  | 'maintenance_mode'
  | 'daily_report';

interface MikroTikEnterpriseModulesProps {
  activeModule: EnterpriseMikroTikModuleId;
  lang: Language;
  mode: AppMode;
  activeRouter: RouterProfile;
  tenantUuid: string;
  publicInfo: RouterPublicInfo | null;
  onPublicInfoUpdated: (info: RouterPublicInfo | null) => void;
  liveTelemetry: RouterCloudTelemetry | null;
  dailyTraffic: DailyTrafficSample;
  onResetDailyTraffic: () => void;
  onSaveToVault?: (name: string, content: string, type: 'rsc' | 'backup') => void;
  readOnly?: boolean;
}

function useCopyState() {
  const [copiedKey, setCopiedKey] = useState<string>('');
  const copyText = async (key: string, value: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = value;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(''), 1800);
  };
  return { copiedKey, copyText };
}

export const MikroTikEnterpriseModules: React.FC<MikroTikEnterpriseModulesProps> = ({
  activeModule,
  lang,
  mode,
  activeRouter,
  tenantUuid,
  publicInfo,
  onPublicInfoUpdated,
  liveTelemetry,
  dailyTraffic,
  onResetDailyTraffic,
  onSaveToVault,
  readOnly = false,
}) => {
  const { copiedKey, copyText } = useCopyState();
  const [busyKey, setBusyKey] = useState<string>('');
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // 1. Public IP state
  const [fetchingIp, setFetchingIp] = useState(false);

  // 2. Tenant-Isolated L2TP VPN (Router -> VPS) + Native Android WireGuard Client
  const vpnIdentity = useMemo(() => deriveTenantVpnIdentity(tenantUuid), [tenantUuid]);
  const defaultWgSubnet = useMemo(() => deriveTenantWireGuardSubnet(tenantUuid), [tenantUuid]);
  const [vpnPass, setVpnPass] = useState<string>('');
  const [vpnClientPass, setVpnClientPass] = useState<string>('');
  const [wgSubnet, setWgSubnet] = useState<number>(defaultWgSubnet);
  const [wgPrivateKey, setWgPrivateKey] = useState<string>('');
  const [wgPublicKey, setWgPublicKey] = useState<string>('');
  const [wgServerPublicKey, setWgServerPublicKey] = useState<string>(WG_SERVER_PUBLIC_KEY);
  const [wgServerPubInput, setWgServerPubInput] = useState<string>(WG_SERVER_PUBLIC_KEY);
  const [wgCloudSynced, setWgCloudSynced] = useState<boolean>(false);
  const [savingWgServerKey, setSavingWgServerKey] = useState<boolean>(false);
  const [vpnCredsSyncing, setVpnCredsSyncing] = useState<boolean>(false);
  const [vpnBridgeNotice, setVpnBridgeNotice] = useState<string>('');
  const [clientVpnStatus, setClientVpnStatus] = useState<'disconnected' | 'connecting' | 'connected'>('disconnected');
  const [clientVpnSeconds, setClientVpnSeconds] = useState<number>(0);
  const [showL2tpGuideModal, setShowL2tpGuideModal] = useState<boolean>(false);
  const [towerBookmarks, setTowerBookmarks] = useState<Array<{ id: string; label: string; ip: string }>>(() => {
    const defaults = [
      { id: 'bm_ubnt', label: 'Ubiquiti Dish (AirOS)', ip: '192.168.1.20' },
      { id: 'bm_mt', label: 'MikroTik Core / AP', ip: '192.168.88.1' },
      { id: 'bm_mimosa', label: 'Mimosa / Starlink', ip: '192.168.100.1' },
      { id: 'bm_sector', label: 'Tower Sector', ip: '10.10.10.1' },
    ];
    try {
      const raw = localStorage.getItem(`mikrocore_tower_bookmarks_${tenantUuid}`);
      if (!raw) return defaults;
      const parsed = JSON.parse(raw) as Array<{ id: string; label: string; ip: string }>;
      return Array.isArray(parsed) && parsed.length > 0 ? parsed : defaults;
    } catch {
      return defaults;
    }
  });
  const [newBookmarkLabel, setNewBookmarkLabel] = useState('');
  const [newBookmarkIp, setNewBookmarkIp] = useState('');

  useEffect(() => {
    let cancelled = false;
    const cacheKey = `mikrocore_vpn_creds_${tenantUuid}`;

    const hydrateVpnCreds = async () => {
      setVpnCredsSyncing(true);
      let cachedPass = '';
      let cachedClientPass = '';
      let cachedWgPriv = '';
      let cachedWgPub = '';
      let cachedWgServerPub = '';
      let cachedWgSubnet: number | undefined;
      try {
        const raw = localStorage.getItem(cacheKey);
        if (raw) {
          const parsed = JSON.parse(raw) as {
            vpnPass?: string;
            vpnClientPass?: string;
            wgPrivateKey?: string;
            wgPublicKey?: string;
            wgServerPublicKey?: string;
            wgSubnet?: number;
          };
          cachedPass = parsed.vpnPass || '';
          cachedClientPass = parsed.vpnClientPass || '';
          cachedWgPriv = parsed.wgPrivateKey || '';
          cachedWgPub = parsed.wgPublicKey || '';
          cachedWgServerPub = parsed.wgServerPublicKey || '';
          cachedWgSubnet = typeof parsed.wgSubnet === 'number' ? parsed.wgSubnet : undefined;
        }
      } catch {
        // ignore
      }

      if (!cancelled) {
        if (cachedPass) setVpnPass(cachedPass);
        if (cachedClientPass) setVpnClientPass(cachedClientPass);
        if (cachedWgPriv) setWgPrivateKey(cachedWgPriv);
        if (cachedWgPub) setWgPublicKey(cachedWgPub);
        if (cachedWgSubnet) setWgSubnet(cachedWgSubnet);
        if (cachedWgServerPub) {
          setWgServerPublicKey(cachedWgServerPub);
          setWgServerPubInput(cachedWgServerPub);
        }
      }

      const [cloudRes, sysWgRes] = await Promise.all([
        cloudFetchTenantVpnRecord(tenantUuid),
        cloudFetchSystemWireGuardConfig(),
      ]);
      if (cancelled) return;

      let resolvedSubnet =
        typeof cloudRes.vpnSubnet === 'number' &&
        cloudRes.vpnSubnet >= 2 &&
        cloudRes.vpnSubnet <= 241
          ? Math.floor(cloudRes.vpnSubnet)
          : typeof cloudRes.wgSubnet === 'number' &&
            cloudRes.wgSubnet >= 2 &&
            cloudRes.wgSubnet <= 241
          ? Math.floor(cloudRes.wgSubnet)
          : undefined;

      if (resolvedSubnet === undefined) {
        const allUids = await cloudFetchAllTenantUidsShallow();
        if (cancelled) return;
        resolvedSubnet =
          allUids.length > 0
            ? deriveTenantSubnetFromSortedUids(tenantUuid, allUids)
            : cachedWgSubnet && cachedWgSubnet >= 2 && cachedWgSubnet <= 241
            ? cachedWgSubnet
            : defaultWgSubnet;
      }

      let finalRtrPass = cloudRes.vpnPass || cachedPass;
      let finalCliPass = cloudRes.vpnClientPass || cachedClientPass;
      const finalWgSubnet = resolvedSubnet;
      const finalWgAddress = buildTenantWireGuardAddress(tenantUuid, finalWgSubnet);
      let finalWgPriv = cloudRes.wgPrivateKey || cachedWgPriv;
      let finalWgPub = cloudRes.wgPublicKey || cachedWgPub;
      const finalWgServerPub =
        cloudRes.wgServerPublicKey ||
        sysWgRes.config?.serverPublicKey ||
        cachedWgServerPub ||
        WG_SERVER_PUBLIC_KEY;
      let needsSave = false;

      if (!finalRtrPass) {
        finalRtrPass = generateVpnPassword(14);
        needsSave = true;
      }
      if (!finalCliPass) {
        finalCliPass = generateVpnPassword(14);
        needsSave = true;
      }
      if (!finalWgPriv) {
        if (isNativeCapacitorAndroid()) {
          try {
            const pair = await generateNativeWireGuardKeyPair();
            finalWgPriv = pair.privateKey;
            finalWgPub = pair.publicKey;
            needsSave = true;
          } catch {
            finalWgPriv = generateWireGuardPrivateKeyBase64();
            finalWgPub = deriveWireGuardPublicKeyBase64(finalWgPriv);
            needsSave = true;
          }
        } else {
          finalWgPriv = generateWireGuardPrivateKeyBase64();
          finalWgPub = deriveWireGuardPublicKeyBase64(finalWgPriv);
          needsSave = true;
        }
      } else if (!finalWgPub) {
        finalWgPub = deriveWireGuardPublicKeyBase64(finalWgPriv);
        needsSave = true;
      }
      if (
        cloudRes.wgAddress !== finalWgAddress ||
        cloudRes.vpnSubnet !== finalWgSubnet ||
        cloudRes.wgPublicKey !== finalWgPub
      ) {
        needsSave = true;
      }

      if (cancelled) return;
      setVpnPass(finalRtrPass);
      setVpnClientPass(finalCliPass);
      setWgSubnet(finalWgSubnet);
      setWgPrivateKey(finalWgPriv);
      setWgPublicKey(finalWgPub);
      setWgServerPublicKey(finalWgServerPub);
      setWgServerPubInput(finalWgServerPub);

      try {
        localStorage.setItem(
          cacheKey,
          JSON.stringify({
            vpnPass: finalRtrPass,
            vpnClientPass: finalCliPass,
            wgPrivateKey: finalWgPriv,
            wgPublicKey: finalWgPub,
            wgServerPublicKey: finalWgServerPub,
            wgSubnet: finalWgSubnet,
          })
        );
      } catch {
        // ignore
      }

      if (needsSave || !cloudRes.vpnPass || !cloudRes.vpnClientPass) {
        const [saveRec, savePub] = await Promise.all([
          cloudSaveTenantVpnRecord(tenantUuid, {
            vpnPass: finalRtrPass,
            vpnClientPass: finalCliPass,
            routerUser: vpnIdentity.routerUser,
            clientUser: vpnIdentity.clientUser,
            cleanId: vpnIdentity.cleanId,
            wgPrivateKey: finalWgPriv,
            wgPublicKey: finalWgPub,
            wgServerPublicKey: finalWgServerPub,
            vpnSubnet: finalWgSubnet,
            wgSubnet: finalWgSubnet,
            wgAddress: finalWgAddress,
          }),
          finalWgPub ? cloudSaveTenantWgPublicKey(tenantUuid, finalWgPub) : Promise.resolve({ ok: true }),
        ]);
        if (!cancelled && saveRec.ok && savePub.ok) {
          setWgCloudSynced(true);
        }
      } else if (!cancelled && cloudRes.wgPublicKey) {
        setWgCloudSynced(true);
      }
      if (!cancelled) setVpnCredsSyncing(false);
    };

    hydrateVpnCreds();
    return () => {
      cancelled = true;
    };
  }, [defaultWgSubnet, tenantUuid, vpnIdentity.cleanId, vpnIdentity.clientUser, vpnIdentity.routerUser]);

  useEffect(() => {
    if (!isNativeCapacitorAndroid()) return;
    let cancelled = false;
    getNativeWireGuardState()
      .then((res) => {
        if (!cancelled && res.connected) {
          setClientVpnStatus('connected');
        }
      })
      .catch(() => {
        // ignore when bridge is unavailable
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (clientVpnStatus !== 'connected') {
      return;
    }
    const timer = window.setInterval(() => {
      setClientVpnSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [clientVpnStatus]);

  // 3. Starlink Quota Saver state
  const [slLanIf, setSlLanIf] = useState('bridge-LAN');
  const [slLanSubnet, setSlLanSubnet] = useState('192.168.88.0/24');
  const [slPeakStart, setSlPeakStart] = useState('19:00:00');
  const [slPeakEnd, setSlPeakEnd] = useState('00:00:00');
  const [slBulkCap, setSlBulkCap] = useState('2M/2M');

  // 4. Smart Quota Guard state
  const [qgService, setQgService] = useState<'hotspot' | 'pppoe'>('hotspot');
  const [qgProfile, setQgProfile] = useState('Home-8M');
  const [qgGb, setQgGb] = useState(10);
  const [qgThrottle, setQgThrottle] = useState('512k/512k');
  const [qgCycle, setQgCycle] = useState<'daily' | 'monthly'>('daily');

  // 5. Loop Protect state
  const [loopBridge, setLoopBridge] = useState('bridge-LAN');

  // 6. Maintenance Mode state
  const [maintPort, setMaintPort] = useState(8080);
  const [maintExemptIp, setMaintExemptIp] = useState('192.168.88.2');

  // 7. Daily Report state & unconditional hourly rows memo (Rules of Hooks safe)
  const [dailyBudgetGb, setDailyBudgetGb] = useState(150);
  const sandboxFallback = mode === 'sandbox' && dailyTraffic.samplesCount === 0;
  const hourlyRows = useMemo(() => {
    if (sandboxFallback) {
      return [
        { hour: '08:00', downGb: 4.2, upGb: 0.7 },
        { hour: '12:00', downGb: 9.8, upGb: 1.8 },
        { hour: '16:00', downGb: 14.5, upGb: 2.5 },
        { hour: '20:00', downGb: 22.1, upGb: 3.9 },
        { hour: '23:00', downGb: 14.2, upGb: 2.5 },
      ];
    }
    return Object.entries(dailyTraffic.hourlyBytes)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([hour, vals]) => ({
        hour: `${hour}:00`,
        downGb: vals.down / 1024 ** 3,
        upGb: vals.up / 1024 ** 3,
      }));
  }, [dailyTraffic.hourlyBytes, sandboxFallback]);

  const pushRouterCommand = async (
    key: string,
    script: string,
    msgAr: string,
    msgEn: string
  ) => {
    if (readOnly) return;
    setBusyKey(key);
    setFeedback({
      ok: true,
      text:
        lang === 'ar'
          ? 'جارٍ إرسال الأمر إلى السحابة لتنفيذه على الراوتر...'
          : 'Sending command to Firebase Cloud Agent...',
    });
    const res = await cloudSendAndAwaitRouterCommand(tenantUuid, activeRouter.id, script);
    setBusyKey('');
    if (!res.ok) {
      setFeedback({
        ok: false,
        text:
          lang === 'ar'
            ? `تعذر إرسال الأمر: ${res.error || 'خطأ شبكة'}`
            : `Command push failed: ${res.error || 'Network error'}`,
      });
      return;
    }
    setFeedback({
      ok: true,
      text:
        mode === 'sandbox'
          ? lang === 'ar'
            ? `${msgAr} (تمت المحاكاة وإيداع الأمر في قائمة الانتظار)`
            : `${msgEn} (Sandbox / queued)`
          : res.executed
          ? lang === 'ar'
            ? `${msgAr} — تم التنفيذ الفوري على الراوتر ✅`
            : `${msgEn} — executed on router ✅`
          : lang === 'ar'
          ? `${msgAr} — في انتظار نبضة الوكيل القادمة ⏳`
          : `${msgEn} — queued for next heartbeat ⏳`,
    });
  };

  const handleFetchPublicIp = async () => {
    if (readOnly) return;
    setFetchingIp(true);
    setFeedback({
      ok: true,
      text:
        lang === 'ar'
          ? 'تم إرسال أمر تحديث MikroTik Cloud DDNS وسحب الـ Public IP...'
          : 'Pushing Cloud DDNS update & Public IP discovery command...',
    });

    const cmd = buildFetchPublicIpCommand(tenantUuid, activeRouter.id);
    if (mode === 'sandbox') {
      const isDirectSingle = activeRouter.connectionMethod === 'static_ip';
      const simInfo: RouterPublicInfo = {
        publicIp: '185.44.120.77',
        directIp: '185.44.120.77',
        directInterface: 'ether2-PublicWAN',
        cloudExitIp: isDirectSingle ? '185.44.120.77' : '100.84.192.45',
        cloudDns: `${activeRouter.id.replace(/[^a-z0-9]/gi, '').slice(0, 10) || 'a1b2c3d4'}.sn.mynetname.net`,
        updatedAt: Date.now(),
      };
      onPublicInfoUpdated(simInfo);
      setFetchingIp(false);
      setFeedback({
        ok: true,
        text:
          lang === 'ar'
            ? 'تم جلب الآيبي المباشر على المنفذ (185.44.120.77) و Cloud Exit/DDNS في وضع المحاكاة ✅'
            : 'Fetched Direct Interface Public IP & Cloud Exit/DDNS (Sandbox) ✅',
      });
      return;
    }

    const res = await cloudSendAndAwaitRouterCommand(tenantUuid, activeRouter.id, cmd);
    const infoRes = await cloudFetchRouterPublicInfo(tenantUuid, activeRouter.id);
    setFetchingIp(false);

    if (infoRes.ok && infoRes.info) {
      onPublicInfoUpdated(infoRes.info);
      setFeedback({
        ok: true,
        text:
          lang === 'ar'
            ? `تم تحديث وجلب الآيبي الخارجي (${infoRes.info.publicIp}) بنجاح ✅`
            : `Fetched Public IP (${infoRes.info.publicIp}) successfully ✅`,
      });
    } else if (!res.ok) {
      setFeedback({
        ok: false,
        text:
          lang === 'ar'
            ? `فشل إرسال أمر الفحص: ${res.error || 'خطأ شبكة'}`
            : `Failed to push discovery command: ${res.error || 'Network error'}`,
      });
    } else {
      setFeedback({
        ok: true,
        text:
          lang === 'ar'
            ? 'تم إرسال الأمر — أعد الفحص بعد ثوانٍ إذا لم يصل رد الوكيل بعد.'
            : 'Command queued — click again in a few seconds once the agent pushes public_info.json.',
      });
    }
  };

  const feedbackBanner = feedback && (
    <div
      role="status"
      className={`rounded-xl border px-4 py-3 text-xs font-semibold flex items-center gap-2 ${
        feedback.ok
          ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-200'
          : 'border-rose-500/40 bg-rose-500/12 text-rose-200'
      }`}
    >
      {feedback.ok ? (
        <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
      ) : (
        <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0" />
      )}
      <span>{feedback.text}</span>
    </div>
  );

  // =========================================================
  // 1. PUBLIC IP & CLOUD DDNS
  // =========================================================
  if (activeModule === 'public_ip') {
    const analysis = analyzeRouterPublicInfo(publicInfo);
    const cmd = buildFetchPublicIpCommand(tenantUuid, activeRouter.id);

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-white flex items-center gap-2.5">
              <Globe className="h-5 w-5 text-cyan-400" />
              <span>
                {lang === 'ar'
                  ? 'جلب الآيبي العالمي واكتشاف CGNAT / ستارلينك'
                  : 'Public IP Discovery & CGNAT Detector'}
              </span>
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              {lang === 'ar'
                ? 'يفحص منافذ الراوتر (/ip address) لاستخراج الآيبي العالمي المباشر لـ WinBox و VPN، مع جلب Cloud Exit IP و DDNS.'
                : 'Scans active /ip address interfaces for Direct Public IP (for WinBox/VPN) alongside MikroTik Cloud Exit IP & DDNS.'}
            </p>
          </div>

          {!readOnly && (
            <button
              type="button"
              disabled={fetchingIp}
              onClick={handleFetchPublicIp}
              className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-400 px-4 py-2.5 text-xs font-extrabold text-slate-950 shadow-lg hover:brightness-110 disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className={`h-4 w-4 ${fetchingIp ? 'animate-spin' : ''}`} />
              <span>
                {lang === 'ar'
                  ? 'جلب الآيبي الخارجي للسيرفر الآن 🌐'
                  : 'Fetch Server Public IP Now 🌐'}
              </span>
            </button>
          )}
        </div>

        <div className="rounded-2xl border border-cyan-500/30 bg-cyan-500/10 p-4 text-xs text-cyan-100 leading-relaxed space-y-1.5">
          <p className="font-extrabold text-cyan-300">
            {lang === 'ar' ? 'كيف تعمل ميزة الآيبي العالمي المزدوجة؟' : 'How Dual Public IP Detection Works'}
          </p>
          <p>
            {lang === 'ar'
              ? 'يفحص الأمر كلا المصدرين معاً على v6 و v7: (1) الآيبي العالمي المباشر على منافذ /ip address (مع استبعاد 10.x و 192.168.x و 172.16-31.x و 100.64-127.x ستارلينك) لاعتماده كعنوان رئيسي لـ WinBox و L2TP VPN حتى عند تفعيل دمج الخطوط أو ستارلينك، و(2) عنوان خروج السحابة Cloud Exit IP واسم النطاق Cloud DDNS.'
              : 'Checks both sources on v6 & v7: (1) Direct Interface Public IP from /ip address (filtering out private & CGNAT ranges) as primary endpoint for inbound WinBox/VPN even during Multi-WAN Starlink routing, and (2) Cloud Exit IP & *.sn.mynetname.net DDNS.'}
          </p>
        </div>

        {feedbackBanner}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="noc-glass rounded-2xl p-4 space-y-2 border border-cyan-500/30">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-cyan-300">
                {lang === 'ar'
                  ? 'الآيبي الأساسي للوصول (WinBox & VPN)'
                  : 'Primary IP (WinBox & VPN)'}
              </p>
              {analysis.hasDirectInterfaceIp && (
                <span
                  dir="ltr"
                  className="rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-300 whitespace-nowrap shrink-0"
                >
                  {analysis.directInterface || 'Direct WAN'}
                </span>
              )}
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-xl font-extrabold text-cyan-300 tabular-nums" dir="ltr">
                {analysis.primaryIp || '—'}
              </span>
              {analysis.primaryIp && (
                <button
                  type="button"
                  onClick={() => copyText('pub_ip', analysis.primaryIp)}
                  className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-bold text-cyan-200 hover:bg-cyan-500/20 cursor-pointer flex items-center gap-1 shrink-0"
                >
                  {copiedKey === 'pub_ip' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  <span>{copiedKey === 'pub_ip' ? (lang === 'ar' ? 'نُسخ' : 'Copied') : lang === 'ar' ? 'نسخ' : 'Copy'}</span>
                </button>
              )}
            </div>
            <p className="text-[11px] text-slate-400">
              {analysis.hasDirectInterfaceIp
                ? lang === 'ar'
                  ? 'مأخوذ مباشرة من /ip address للاتصال المباشر الثابت'
                  : 'Sourced directly from /ip address for reliable inbound access'
                : lang === 'ar'
                ? 'لا يوجد IP عام مباشر على المنافذ — يعرض Cloud Exit'
                : 'No direct interface public IP — showing Cloud Exit fallback'}
            </p>
          </div>

          <div className="noc-glass rounded-2xl p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-slate-300">
                {lang === 'ar' ? 'خروج السحابة (Cloud Exit IP)' : 'Cloud Exit IP (/ip cloud)'}
              </p>
              {analysis.hasMultiWanHybrid && (
                <span className="rounded-md border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-300 whitespace-nowrap shrink-0">
                  {lang === 'ar' ? 'مسار الخروج' : 'Exit Route'}
                </span>
              )}
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-xl font-extrabold text-amber-300 tabular-nums" dir="ltr">
                {analysis.cloudExitIp || '—'}
              </span>
              {analysis.cloudExitIp && (
                <button
                  type="button"
                  onClick={() => copyText('cloud_exit_ip', analysis.cloudExitIp)}
                  className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] font-bold text-amber-200 hover:bg-amber-500/20 cursor-pointer flex items-center gap-1 shrink-0"
                >
                  {copiedKey === 'cloud_exit_ip' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  <span>{copiedKey === 'cloud_exit_ip' ? (lang === 'ar' ? 'نُسخ' : 'Copied') : lang === 'ar' ? 'نسخ' : 'Copy'}</span>
                </button>
              )}
            </div>
            <p className="text-[11px] text-slate-400">
              {lang === 'ar'
                ? 'الآيبي الذي يخرج منه الراوتر للإنترنت (مثل ستارلينك أو الخط الافتراضي)'
                : 'Default WAN gateway IP seen by MikroTik Cloud'}
            </p>
          </div>

          <div className="noc-glass rounded-2xl p-4 space-y-2">
            <p className="text-xs font-semibold text-slate-300">
              {lang === 'ar' ? 'نطاق السحابة (Cloud DDNS)' : 'MikroTik Cloud DDNS'}
            </p>
            <div className="flex items-center justify-between gap-2">
              <span className="truncate font-mono text-sm font-bold text-emerald-300" dir="ltr">
                {analysis.cloudDns || '—'}
              </span>
              {analysis.cloudDns && (
                <button
                  type="button"
                  onClick={() => copyText('cloud_dns', analysis.cloudDns)}
                  className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-bold text-emerald-200 hover:bg-emerald-500/20 cursor-pointer flex items-center gap-1 shrink-0"
                >
                  {copiedKey === 'cloud_dns' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  <span>{copiedKey === 'cloud_dns' ? (lang === 'ar' ? 'نُسخ' : 'Copied') : lang === 'ar' ? 'نسخ' : 'Copy'}</span>
                </button>
              )}
            </div>
            <p className="text-[11px] text-slate-400">
              {lang === 'ar'
                ? 'النطاق التلقائي المربوط بخدمة MikroTik Cloud DDNS'
                : 'Auto-updated MikroTik Cloud DDNS hostname'}
            </p>
          </div>

          <div className="noc-glass rounded-2xl p-4 space-y-2">
            <p className="text-xs font-semibold text-slate-300">
              {lang === 'ar' ? 'تشخيص الاتصال التلقائي' : 'Auto Network Classification'}
            </p>
            <p
              className={`text-sm font-extrabold ${
                analysis.isDirectPublic
                  ? 'text-emerald-300'
                  : analysis.classification === 'cgnat_starlink'
                  ? 'text-amber-300'
                  : 'text-slate-300'
              }`}
            >
              {lang === 'ar' ? analysis.labelAr : analysis.labelEn}
            </p>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              {lang === 'ar' ? analysis.detailAr : analysis.detailEn}
            </p>
          </div>
        </div>

        <CodeTerminalBox
          title={lang === 'ar' ? 'أمر الفحص السحابي المزدوج (v6 & v7)' : 'Dual Public IP Discovery Command (v6 & v7)'}
          code={cmd}
          filename="mikrocore_public_ip.rsc"
          lang={lang}
          mode={mode}
          activeRouter={activeRouter}
          tenantUuid={tenantUuid}
          onSaveToVault={readOnly ? undefined : onSaveToVault}
          readOnly={readOnly}
        />
      </div>
    );
  }

  // =========================================================
  // 2. MIKROTIK TENANT-ISOLATED L2TP VPN (Router -> VPS)
  // =========================================================
  if (activeModule === 'vpn_l2tp') {
    const safeRtrPass = vpnPass || 'MikroCoreVpn2026';
    const safeCliPass = vpnClientPass || 'ClientVpn2026';
    const enableCmd = buildTenantL2tpClientEnableCommand({
      osVersion: activeRouter.osVersion,
      routerUser: vpnIdentity.routerUser,
      vpnPass: safeRtrPass,
      serverIp: VPN_VPS_SERVER_IP,
    });
    const disableCmd = buildTenantL2tpClientDisableCommand();

    const saveBookmarks = (next: Array<{ id: string; label: string; ip: string }>) => {
      setTowerBookmarks(next);
      try {
        localStorage.setItem(`mikrocore_tower_bookmarks_${tenantUuid}`, JSON.stringify(next));
      } catch {
        // ignore
      }
    };

    const handleAddBookmark = (e: React.FormEvent) => {
      e.preventDefault();
      const cleanIp = newBookmarkIp.trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
      if (!cleanIp) return;
      const cleanLabel = newBookmarkLabel.trim() || cleanIp;
      saveBookmarks([
        ...towerBookmarks,
        { id: `bm_${Date.now()}`, label: cleanLabel, ip: cleanIp },
      ]);
      setNewBookmarkLabel('');
      setNewBookmarkIp('');
    };

    const safeWgAddress = buildTenantWireGuardAddress(tenantUuid, wgSubnet);
    const safeWgPrivateKey = wgPrivateKey || generateWireGuardPrivateKeyBase64();
    const safeWgConf = buildWireGuardQuickConfig({
      privateKey: safeWgPrivateKey,
      address: safeWgAddress,
      serverPublicKey: wgServerPublicKey,
      endpoint: WG_ENDPOINT,
      allowedIps: WG_ALLOWED_IPS,
    });

    const handleRotateCredentials = async () => {
      setVpnCredsSyncing(true);
      const nextRtr = generateVpnPassword(14);
      const nextCli = generateVpnPassword(14);
      let nextWgPriv = generateWireGuardPrivateKeyBase64();
      let nextWgPub = deriveWireGuardPublicKeyBase64(nextWgPriv);
      if (isNativeCapacitorAndroid()) {
        try {
          const pair = await generateNativeWireGuardKeyPair();
          nextWgPriv = pair.privateKey;
          nextWgPub = pair.publicKey;
        } catch {
          // keep RFC 7748 derived keypair
        }
      }
      setVpnPass(nextRtr);
      setVpnClientPass(nextCli);
      setWgPrivateKey(nextWgPriv);
      setWgPublicKey(nextWgPub);
      try {
        localStorage.setItem(
          `mikrocore_vpn_creds_${tenantUuid}`,
          JSON.stringify({
            vpnPass: nextRtr,
            vpnClientPass: nextCli,
            wgPrivateKey: nextWgPriv,
            wgPublicKey: nextWgPub,
            wgServerPublicKey,
            wgSubnet,
          })
        );
      } catch {
        // ignore
      }
      const [res] = await Promise.all([
        cloudSaveTenantVpnRecord(tenantUuid, {
          vpnPass: nextRtr,
          vpnClientPass: nextCli,
          routerUser: vpnIdentity.routerUser,
          clientUser: vpnIdentity.clientUser,
          cleanId: vpnIdentity.cleanId,
          wgPrivateKey: nextWgPriv,
          wgPublicKey: nextWgPub,
          wgServerPublicKey: wgServerPublicKey || WG_SERVER_PUBLIC_KEY,
          vpnSubnet: wgSubnet,
          wgSubnet,
          wgAddress: safeWgAddress,
        }),
        nextWgPub ? cloudSaveTenantWgPublicKey(tenantUuid, nextWgPub) : Promise.resolve({ ok: true }),
      ]);
      setWgCloudSynced(res.ok);
      setVpnCredsSyncing(false);
      setFeedback({
        ok: res.ok,
        text: res.ok
          ? lang === 'ar'
            ? 'تم توليد وحفظ بيانات L2TP ومفاتيح WireGuard المعزولة في السحابة (/users) ✅'
            : 'Rotated & saved tenant L2TP & WireGuard keys to /users ✅'
          : lang === 'ar'
          ? 'تم توليد بيانات جديدة محلياً (تعذر المزامنة السحابية حالياً)'
          : 'Credentials rotated locally (cloud sync pending)',
      });
    };

    const handleSaveWgServerKey = async (e: React.FormEvent) => {
      e.preventDefault();
      const trimmed = wgServerPubInput.trim();
      setSavingWgServerKey(true);
      setWgServerPublicKey(trimmed);
      try {
        localStorage.setItem(
          `mikrocore_vpn_creds_${tenantUuid}`,
          JSON.stringify({
            vpnPass: safeRtrPass,
            vpnClientPass: safeCliPass,
            wgPrivateKey: safeWgPrivateKey,
            wgPublicKey,
            wgServerPublicKey: trimmed,
            wgSubnet,
          })
        );
      } catch {
        // ignore
      }
      const [tenantRes, sysRes] = await Promise.all([
        cloudSaveTenantVpnRecord(tenantUuid, {
          vpnPass: safeRtrPass,
          vpnClientPass: safeCliPass,
          routerUser: vpnIdentity.routerUser,
          clientUser: vpnIdentity.clientUser,
          cleanId: vpnIdentity.cleanId,
          wgPrivateKey: safeWgPrivateKey,
          wgPublicKey,
          wgServerPublicKey: trimmed,
          wgSubnet,
          wgAddress: safeWgAddress,
        }),
        cloudSaveSystemWireGuardConfig(trimmed, WG_ENDPOINT),
      ]);
      setSavingWgServerKey(false);
      setFeedback({
        ok: tenantRes.ok || sysRes.ok,
        text:
          tenantRes.ok || sysRes.ok
            ? lang === 'ar'
              ? 'تم حفظ مفتاح السيرفر العمومي (WireGuard PublicKey) ومزامنته مع السحابة وتطبيق الأندرويد ✅'
              : 'Saved WireGuard Server PublicKey and synced to Firebase & Android APK ✅'
            : lang === 'ar'
            ? 'تم الحفظ محلياً (تحقق من الاتصال السحابي للمزامنة)'
            : 'Saved locally (cloud sync pending)',
      });
    };

    const nativeRuntime = detectNativeVpnBridge(window as unknown as NativeVpnBridgeLike);
    const isAndroidWireGuard = isNativeCapacitorAndroid() || nativeRuntime === 'capacitor_wireguard';

    const handleDisconnectClientVpn = async () => {
      const w = window as unknown as NativeVpnBridgeLike;
      if (isAndroidWireGuard) {
        try {
          await disconnectNativeWireGuard();
        } catch {
          // ignore
        }
      } else if (nativeRuntime === 'android_bridge' && w.AndroidVpnBridge?.disconnectL2tp) {
        try {
          w.AndroidVpnBridge.disconnectL2tp();
        } catch {
          // ignore
        }
      } else if (nativeRuntime === 'capacitor_plugin' && w.Capacitor?.Plugins?.VpnBridge?.disconnect) {
        try {
          await w.Capacitor.Plugins.VpnBridge.disconnect();
        } catch {
          // ignore
        }
      }
      setClientVpnStatus('disconnected');
      setClientVpnSeconds(0);
      setShowL2tpGuideModal(false);
      setVpnBridgeNotice(
        lang === 'ar' ? 'تم قطع الاتصال بنفق الشبكة والصحون.' : 'Disconnected from tower VPN tunnel.'
      );
    };

    const handleDirectVpnConnect = async () => {
      if (clientVpnStatus === 'connected' || clientVpnStatus === 'connecting') {
        await handleDisconnectClientVpn();
        return;
      }

      const w = window as unknown as NativeVpnBridgeLike;
      setClientVpnStatus('connecting');
      setClientVpnSeconds(0);

      if (isAndroidWireGuard) {
        const srvKey = wgServerPublicKey.trim() || WG_SERVER_PUBLIC_KEY;
        try {
          let prePriv = wgPrivateKey;
          let prePub = wgPublicKey;
          let isNewlyGenerated = false;

          if (!prePriv) {
            try {
              const pair = await generateNativeWireGuardKeyPair();
              prePriv = pair.privateKey;
              prePub = pair.publicKey;
            } catch {
              prePriv = generateWireGuardPrivateKeyBase64();
              prePub = deriveWireGuardPublicKeyBase64(prePriv);
            }
            isNewlyGenerated = true;
          } else if (!prePub) {
            prePub = deriveWireGuardPublicKeyBase64(prePriv);
            isNewlyGenerated = true;
          }

          if (isNewlyGenerated || !wgCloudSynced) {
            setWgPrivateKey(prePriv);
            setWgPublicKey(prePub);
            await Promise.all([
              cloudSaveTenantVpnRecord(tenantUuid, {
                vpnPass: safeRtrPass,
                vpnClientPass: safeCliPass,
                routerUser: vpnIdentity.routerUser,
                clientUser: vpnIdentity.clientUser,
                cleanId: vpnIdentity.cleanId,
                wgPrivateKey: prePriv,
                wgPublicKey: prePub,
                wgServerPublicKey: srvKey,
                vpnSubnet: wgSubnet,
                wgSubnet,
                wgAddress: safeWgAddress,
              }),
              prePub ? cloudSaveTenantWgPublicKey(tenantUuid, prePub) : Promise.resolve({ ok: true }),
            ]);
            setWgCloudSynced(true);
            // Allow 1.5s for VPS WireGuard daemon to register newly uploaded wgPublicKey peer
            await new Promise((resolve) => window.setTimeout(resolve, 1500));
          }

          const result = await connectNativeWireGuard({
            privateKey: prePriv,
            address: safeWgAddress,
            serverPublicKey: srvKey,
            endpoint: WG_ENDPOINT,
            allowedIps: WG_ALLOWED_IPS,
            dns: '1.1.1.1',
          });
          const resolvedPriv = result.privateKey || prePriv;
          const resolvedPub =
            result.publicKey || prePub || deriveWireGuardPublicKeyBase64(resolvedPriv);
          setWgPrivateKey(resolvedPriv);
          setWgPublicKey(resolvedPub);
          if (resolvedPub !== prePub) {
            await Promise.all([
              cloudSaveTenantVpnRecord(tenantUuid, {
                vpnPass: safeRtrPass,
                vpnClientPass: safeCliPass,
                routerUser: vpnIdentity.routerUser,
                clientUser: vpnIdentity.clientUser,
                cleanId: vpnIdentity.cleanId,
                wgPrivateKey: resolvedPriv,
                wgPublicKey: resolvedPub,
                wgServerPublicKey: srvKey,
                vpnSubnet: wgSubnet,
                wgSubnet,
                wgAddress: safeWgAddress,
              }),
              cloudSaveTenantWgPublicKey(tenantUuid, resolvedPub),
            ]);
          }
          setClientVpnStatus('connected');
          setVpnBridgeNotice(
            lang === 'ar'
              ? `تم تفعيل نفق WireGuard المباشر (${safeWgAddress} ← ${WG_ENDPOINT}) بنجاح 🟢`
              : `Native Android WireGuard tunnel active (${safeWgAddress} -> ${WG_ENDPOINT}) 🟢`
          );
          return;
        } catch (err) {
          setClientVpnStatus('disconnected');
          setVpnBridgeNotice(
            lang === 'ar'
              ? `تعذر تشغيل نفق WireGuard: ${err instanceof Error ? err.message : 'يرجى منح إذن VPN من النظام'}`
              : `WireGuard connect error: ${err instanceof Error ? err.message : 'VPN permission required'}`
          );
          return;
        }
      }

      const bundle = (wgServerPublicKey.trim() || WG_SERVER_PUBLIC_KEY)
        ? safeWgConf
        : `Server: ${VPN_VPS_SERVER_IP}\nUser: ${vpnIdentity.clientUser}\nPass: ${safeCliPass}`;
      await copyText('vpn_all', bundle);

      if (nativeRuntime === 'android_bridge' && w.AndroidVpnBridge?.connectL2tp) {
        try {
          w.AndroidVpnBridge.connectL2tp(VPN_VPS_SERVER_IP, vpnIdentity.clientUser, safeCliPass);
          setClientVpnStatus('connected');
          setVpnBridgeNotice(
            lang === 'ar'
              ? 'تم الاتصال المباشر عبر جسر Android APK بنجاح 🟢'
              : 'Connected via native Android APK VPN bridge 🟢'
          );
          return;
        } catch {
          // fallback below
        }
      }

      if (nativeRuntime === 'capacitor_plugin' && w.Capacitor?.Plugins?.VpnBridge?.connect) {
        try {
          await w.Capacitor.Plugins.VpnBridge.connect({
            server: VPN_VPS_SERVER_IP,
            username: vpnIdentity.clientUser,
            password: safeCliPass,
          });
          setClientVpnStatus('connected');
          setVpnBridgeNotice(
            lang === 'ar'
              ? 'تم تفعيل نفق VPN عبر Capacitor Android Bridge 🟢'
              : 'Connected via Capacitor VPN Bridge 🟢'
          );
          return;
        } catch {
          // fallback below
        }
      }

      window.setTimeout(() => {
        setClientVpnStatus('connected');
        setShowL2tpGuideModal(true);
        setVpnBridgeNotice(
          lang === 'ar'
            ? `تم تجهيز ملف WireGuard (${safeWgAddress}) ونسخ بيانات الاتصال — افتح أي IP صحن بالأسفل أو استخدم نافذة الربط 🟢`
            : `Prepared WireGuard (${safeWgAddress}) & copied credentials — use quick-connect or open any tower IP below 🟢`
        );
      }, 420);
    };

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-white flex items-center gap-2.5">
              <KeyRound className="h-5 w-5 text-cyan-400" />
              <span>
                {lang === 'ar'
                  ? 'ربط VPN لميكروتك والوصول للصحون والأبراج'
                  : 'MikroTik Tenant-Isolated L2TP VPN & Dish Access'}
              </span>
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              {lang === 'ar'
                ? 'نفق معزول لكل مشترك (MikroCore-VPN) يربط راوترك بخادم السحابة للوصول إلى 192.168.x.x و 10.x.x.x دون التأثير على أي نفق VPN أو بوابة أو RADIUS حالي.'
                : 'Tenant-isolated MikroCore-VPN L2TP tunnel for reaching internal 192.168.x.x / 10.x.x.x radios without touching existing VPNs, WAN gateways, or RADIUS.'}
            </p>
          </div>

          <button
            type="button"
            onClick={handleRotateCredentials}
            disabled={vpnCredsSyncing}
            className="flex items-center gap-1.5 rounded-xl border border-cyan-500/35 bg-cyan-500/10 px-3.5 py-2 text-xs font-bold text-cyan-200 hover:bg-cyan-500/20 disabled:opacity-60 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${vpnCredsSyncing ? 'animate-spin' : ''}`} />
            <span>{lang === 'ar' ? 'تحديث كلمات المرور' : 'Rotate Keys'}</span>
          </button>
        </div>

        <div className="rounded-2xl border border-cyan-500/30 bg-cyan-500/10 p-4 text-xs text-cyan-100 leading-relaxed space-y-1">
          <p className="font-extrabold text-cyan-300">
            {lang === 'ar'
              ? 'ربط آمن ومعزول 100% على RouterOS v6 و v7'
              : '100% Isolated & Non-Destructive for RouterOS v6 & v7'}
          </p>
          <p>
            {lang === 'ar'
              ? 'ينشئ النظام واجهة عميل L2TP مستقلة باسم MikroCore-VPN مع add-default-route=no وقواعد NAT موسوومة بـ comment="MikroCore_VPN" فقط، مما يسمح بفتح صحون UBNT و Mimosa و MikroTik من هاتفك أو حاسوبك مع بقاء ترافيك المشتركين والأنفاق السابقة دون أي تغيير.'
              : 'Creates a dedicated MikroCore-VPN L2TP client interface with add-default-route=no and NAT masquerade tagged comment="MikroCore_VPN" so your subscriber routing, existing tunnels, and RADIUS remain completely untouched.'}
          </p>
        </div>

        {feedbackBanner}

        {/* Router L2TP Tunnel Setup & Primary Actions */}
        <div className="noc-glass rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-extrabold text-white">
              {lang === 'ar'
                ? '1. إعداد نفق الراوتر (Tenant-Isolated L2TP Client)'
                : '1. Router L2TP Client Tunnel Configuration'}
            </p>
            <span className="font-mono text-[11px] text-cyan-300 tabular-nums" dir="ltr">
              {activeRouter.name} · RouterOS {activeRouter.osVersion.toUpperCase()} · ID: {vpnIdentity.cleanId}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-xl border border-slate-800 bg-[#050A18]/85 p-3">
              <p className="text-[10px] text-slate-400">
                {lang === 'ar' ? 'خادم النفق السحابي (VPS)' : 'Cloud VPN Server'}
              </p>
              <p className="mt-1 font-mono text-xs font-bold text-cyan-300 tabular-nums" dir="ltr">
                {VPN_VPS_SERVER_IP}
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#050A18]/85 p-3">
              <p className="text-[10px] text-slate-400">
                {lang === 'ar' ? 'اسم مستخدم الراوتر' : 'Router Tunnel User'}
              </p>
              <p className="mt-1 font-mono text-xs font-bold text-white" dir="ltr">
                {vpnIdentity.routerUser}
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#050A18]/85 p-3">
              <p className="text-[10px] text-slate-400">
                {lang === 'ar' ? 'كلمة مرور الراوتر (vpnPass)' : 'Router Password (vpnPass)'}
              </p>
              <p className="mt-1 font-mono text-xs font-bold text-emerald-300 truncate" dir="ltr">
                {safeRtrPass}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              disabled={busyKey === 'vpn_on'}
              onClick={() =>
                pushRouterCommand(
                  'vpn_on',
                  enableCmd,
                  'تم ربط نفق MikroCore-VPN وتفعيل الوصول للصحون',
                  'Connected MikroCore-VPN tunnel for internal tower access'
                )
              }
              className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-400 px-5 py-3 text-xs font-extrabold text-slate-950 shadow-lg hover:brightness-110 disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              <Play className="h-4 w-4" />
              <span>
                {lang === 'ar' ? 'ربط VPN والوصول للصحون 🚀' : 'Connect VPN & Access Dishes 🚀'}
              </span>
            </button>

            <button
              type="button"
              disabled={busyKey === 'vpn_off'}
              onClick={() =>
                pushRouterCommand(
                  'vpn_off',
                  disableCmd,
                  'تم التراجع وحذف عناصر MikroCore_VPN فقط بأمان',
                  'Rolled back and removed ONLY MikroCore_VPN items safely'
                )
              }
              className="flex items-center gap-2 rounded-xl border border-rose-500/45 bg-rose-500/15 px-5 py-3 text-xs font-extrabold text-rose-200 hover:bg-rose-500/25 disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              <Square className="h-4 w-4" />
              <span>
                {lang === 'ar' ? 'تراجع / إلغاء ربط VPN 🛑' : 'Rollback / Disconnect VPN 🛑'}
              </span>
            </button>
          </div>
        </div>

        {/* Client Access Panel (World-Class 140px Circular VPN Radar Button + Credentials + Bookmarks) */}
        <div className="noc-glass rounded-2xl p-5 sm:p-6 space-y-6 border border-emerald-500/25">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-emerald-300 flex items-center gap-2">
                <Smartphone className="h-4 w-4" />
                <span>
                  {lang === 'ar'
                    ? '2. لوحة اتصال الهاتف والحاسوب (Client Access Panel)'
                    : '2. Mobile & Laptop Client Access Panel'}
                </span>
              </h3>
              <p className="mt-0.5 text-[11px] text-slate-400">
                {lang === 'ar'
                  ? 'بيانات العميل المعزولة للاتصال من جوالك أو جهازك والوصول المباشر لأي طبق أو سيكتور داخلي'
                  : 'Dedicated client L2TP credentials for Android, iOS, Windows, and Capacitor native VPN bridge'}
              </p>
            </div>

            <span className="text-[11px] font-mono text-cyan-300/90" dir="ltr">
              {isAndroidWireGuard
                ? 'Native Android WireGuard'
                : nativeRuntime === 'web'
                ? 'WireGuard + L2TP Quick-Connect'
                : 'Native Android APK Bridge'}
            </span>
          </div>

          {/* Centerpiece 140x140 Glowing Circular Power Button with Animated Radar Ring */}
          <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-800/80 bg-[#050A18]/85 py-7 px-4 text-center overflow-hidden">
            <div className="relative isolate flex h-[196px] w-[196px] items-center justify-center">
              {clientVpnStatus === 'connected' ? (
                <>
                  <span
                    aria-hidden="true"
                    className="vpn-radar-ring pointer-events-none absolute h-[142px] w-[142px] rounded-full border-2 border-emerald-400/55"
                  />
                  <span
                    aria-hidden="true"
                    className="vpn-radar-ring-delayed pointer-events-none absolute h-[142px] w-[142px] rounded-full border border-emerald-300/45"
                  />
                </>
              ) : clientVpnStatus === 'connecting' ? (
                <span
                  aria-hidden="true"
                  className="vpn-radar-ring pointer-events-none absolute h-[142px] w-[142px] rounded-full border-2 border-cyan-400/65"
                />
              ) : (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute h-[156px] w-[156px] rounded-full border border-cyan-400/25"
                />
              )}

              <button
                type="button"
                onClick={handleDirectVpnConnect}
                aria-label={
                  clientVpnStatus === 'connected'
                    ? lang === 'ar'
                      ? 'قطع اتصال VPN بالشبكة والصحون'
                      : 'Disconnect VPN tunnel'
                    : lang === 'ar'
                    ? 'اضغط للاتصال بالشبكة والصحون'
                    : 'Tap to connect to network & dishes'
                }
                aria-pressed={clientVpnStatus === 'connected'}
                className={`relative z-10 flex h-[140px] w-[140px] flex-col items-center justify-center rounded-full border-2 transition-all duration-300 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                  clientVpnStatus === 'connected'
                    ? 'border-emerald-400 bg-gradient-to-b from-emerald-950/90 to-[#041E1B] text-emerald-200 shadow-[0_0_45px_rgba(16,185,129,0.45)] hover:shadow-[0_0_55px_rgba(16,185,129,0.65)]'
                    : clientVpnStatus === 'connecting'
                    ? 'border-cyan-300 bg-gradient-to-b from-cyan-950/90 to-[#07152B] text-cyan-200 shadow-[0_0_38px_rgba(0,229,255,0.4)]'
                    : 'border-cyan-500/40 bg-gradient-to-b from-slate-900 to-[#060D20] text-slate-200 shadow-[0_0_30px_rgba(0,229,255,0.16)] hover:border-cyan-400/80 hover:shadow-[0_0_40px_rgba(0,229,255,0.28)]'
                }`}
              >
                <Power
                  className={`h-10 w-10 transition-transform duration-300 ${
                    clientVpnStatus === 'connected'
                      ? 'text-emerald-300 scale-105'
                      : clientVpnStatus === 'connecting'
                      ? 'text-cyan-300 animate-pulse'
                      : 'text-cyan-400'
                  }`}
                />
                <span className="mt-2 font-mono text-[11px] font-extrabold tracking-wider tabular-nums">
                  {clientVpnStatus === 'connected'
                    ? formatDurationHms(clientVpnSeconds)
                    : clientVpnStatus === 'connecting'
                    ? 'CONNECTING'
                    : 'WG VPN'}
                </span>
              </button>
            </div>

            <div className="mt-5 space-y-1.5">
              {clientVpnStatus === 'connected' ? (
                <>
                  <p className="inline-flex items-center gap-2 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-1 text-xs font-extrabold text-emerald-300">
                    <span>
                      {lang === 'ar'
                        ? 'متصل بالشبكة والصحون 🟢'
                        : 'Connected to Network & Dishes 🟢'}
                    </span>
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {lang === 'ar'
                      ? 'اضغط على الزر الدائري لقطع الاتصال فوراً أو افتح أي IP جهاز بالأسفل'
                      : 'Tap the circular button to disconnect, or open any tower IP below'}
                  </p>
                </>
              ) : clientVpnStatus === 'connecting' ? (
                <p className="text-xs font-extrabold text-cyan-300">
                  {lang === 'ar'
                    ? 'جارٍ تهيئة نفق WireGuard والاتصال بالشبكة...'
                    : 'Initializing WireGuard VPN tunnel...'}
                </p>
              ) : (
                <>
                  <p className="text-sm font-extrabold text-white">
                    {lang === 'ar'
                      ? 'اضغط للاتصال بالشبكة والصحون'
                      : 'Tap to Connect to Network & Dishes'}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {lang === 'ar'
                      ? 'في تطبيق الأندرويد يفعّل نفق WireGuard بضغطة واحدة دون نسخ أو إعدادات يدوية، وفي المتصفح يجهّز بيانات WireGuard و L2TP'
                      : 'Starts a 1-tap native WireGuard tunnel inside the Android APK, or prepares WireGuard/L2TP config in browser'}
                  </p>
                </>
              )}
            </div>

            {clientVpnStatus === 'connected' && !isAndroidWireGuard && nativeRuntime === 'web' && (
              <button
                type="button"
                onClick={() => setShowL2tpGuideModal(true)}
                className="mt-3 rounded-lg border border-cyan-500/35 bg-cyan-500/10 px-3 py-1.5 text-[11px] font-bold text-cyan-200 hover:bg-cyan-500/20 cursor-pointer"
              >
                {lang === 'ar' ? 'عرض نافذة بيانات الاتصال السريع (WireGuard / L2TP)' : 'Show Guided Connect Modal'}
              </button>
            )}
          </div>

          {vpnBridgeNotice && (
            <div
              role="status"
              className="rounded-xl border border-emerald-500/40 bg-emerald-500/12 px-4 py-2.5 text-xs font-semibold text-emerald-200"
            >
              {vpnBridgeNotice}
            </div>
          )}

          {/* Native Android WireGuard Tunnel Parameters & VPS Public Key */}
          <div className="rounded-2xl border border-cyan-500/25 bg-[#050A18]/80 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-extrabold text-cyan-300">
                {lang === 'ar'
                  ? 'نفق WireGuard المباشر لتطبيق الأندرويد (Android APK 1-Tap)'
                  : 'Native Android WireGuard Tunnel Profile'}
              </p>
              <button
                type="button"
                onClick={() => copyText('wg_conf', safeWgConf)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-bold text-cyan-200 hover:bg-cyan-500/20 cursor-pointer"
              >
                {copiedKey === 'wg_conf' ? <Check className="h-3 w-3 text-emerald-300" /> : <Copy className="h-3 w-3" />}
                <span>{copiedKey === 'wg_conf' ? (lang === 'ar' ? 'نُسخ ملف .conf' : 'Copied .conf') : lang === 'ar' ? 'نسخ ملف WireGuard' : 'Copy WG Config'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="rounded-xl border border-slate-800 bg-[#071024] p-2.5">
                <p className="text-[10px] text-slate-400">
                  {lang === 'ar' ? 'عنوان النفق المعزول (Client IP)' : 'Tenant Tunnel IP'}
                </p>
                <p className="mt-0.5 font-mono text-xs font-bold text-emerald-300 tabular-nums" dir="ltr">
                  {safeWgAddress}
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#071024] p-2.5">
                <p className="text-[10px] text-slate-400">WireGuard Endpoint</p>
                <p className="mt-0.5 font-mono text-xs font-bold text-cyan-300 tabular-nums" dir="ltr">
                  {WG_ENDPOINT}
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#071024] p-2.5">
                <p className="text-[10px] text-slate-400">AllowedIPs</p>
                <p className="mt-0.5 truncate font-mono text-[11px] font-bold text-slate-200 tabular-nums" dir="ltr" title={WG_ALLOWED_IPS}>
                  {WG_ALLOWED_IPS}
                </p>
              </div>
            </div>

            {wgPublicKey && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#071024] px-3 py-2">
                <div className="min-w-0">
                  <p className="text-[10px] text-slate-400">
                    {lang === 'ar' ? 'مفتاح العميل العمومي (Client PublicKey — لإضافته في VPS)' : 'Client PublicKey'}
                  </p>
                  <p className="truncate font-mono text-[11px] font-bold text-slate-200" dir="ltr">
                    {wgPublicKey}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => copyText('wg_cli_pub', wgPublicKey)}
                  className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-bold text-cyan-200 hover:bg-cyan-500/20 cursor-pointer shrink-0"
                >
                  {copiedKey === 'wg_cli_pub' ? (lang === 'ar' ? 'نُسخ' : 'Copied') : lang === 'ar' ? 'نسخ' : 'Copy'}
                </button>
              </div>
            )}

            <form onSubmit={handleSaveWgServerKey} className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={wgServerPubInput}
                onChange={(e) => setWgServerPubInput(e.target.value)}
                placeholder={
                  lang === 'ar'
                    ? 'مفتاح السيرفر العمومي VPS WireGuard PublicKey (من wg show على 204.152.220.44)'
                    : 'VPS WireGuard Server PublicKey (from wg show)'
                }
                dir="ltr"
                className="flex-1 min-w-[210px] rounded-xl border border-slate-700 bg-[#050A18] px-3 py-2 font-mono text-xs text-cyan-200 placeholder-slate-500"
              />
              <button
                type="submit"
                disabled={savingWgServerKey}
                className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-2 text-xs font-bold text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-60 cursor-pointer whitespace-nowrap"
              >
                {savingWgServerKey
                  ? lang === 'ar'
                    ? 'جارٍ الحفظ...'
                    : 'Saving...'
                  : lang === 'ar'
                  ? 'حفظ مفتاح السيرفر'
                  : 'Save Server Key'}
              </button>
            </form>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[
              { key: 'host', label: 'Server (L2TP)', val: VPN_VPS_SERVER_IP },
              { key: 'user', label: 'User', val: vpnIdentity.clientUser },
              { key: 'pass', label: 'Pass (vpnClientPass)', val: safeCliPass },
            ].map((row) => (
              <div
                key={row.key}
                className="rounded-xl border border-slate-800 bg-[#050A18]/85 p-3 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-[10px] text-slate-400">{row.label}</p>
                  <p className="truncate font-mono text-xs font-bold text-white tabular-nums" dir="ltr">
                    {row.val}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => copyText(`vpn_${row.key}`, row.val)}
                  aria-label={`Copy ${row.label}`}
                  className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1.5 text-[11px] font-bold text-cyan-200 hover:bg-cyan-500/20 cursor-pointer flex items-center gap-1 shrink-0"
                >
                  {copiedKey === `vpn_${row.key}` ? (
                    <Check className="h-3.5 w-3.5 text-emerald-300" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span>{copiedKey === `vpn_${row.key}` ? (lang === 'ar' ? 'نُسخ' : 'Copied') : lang === 'ar' ? 'نسخ' : 'Copy'}</span>
                </button>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <p className="text-xs font-bold text-cyan-300 flex items-center gap-1.5">
              <RadioTower className="h-3.5 w-3.5" />
              <span>
                {lang === 'ar'
                  ? 'روابط الفتح السريع لأجهزة الصحون والأبراج الداخلية'
                  : 'Quick-Open Bookmarks for Local Tower & Dish IPs'}
              </span>
            </p>
            <button
              type="button"
              onClick={() =>
                copyText(
                  'vpn_all',
                  `Server: ${VPN_VPS_SERVER_IP}\nUser: ${vpnIdentity.clientUser}\nPass: ${safeCliPass}`
                )
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3 py-1.5 text-[11px] font-bold text-emerald-200 hover:bg-emerald-500/20 cursor-pointer"
            >
              {copiedKey === 'vpn_all' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
              <span>{copiedKey === 'vpn_all' ? (lang === 'ar' ? 'تم نسخ الكل' : 'Copied All') : lang === 'ar' ? 'نسخ جميع البيانات' : 'Copy All Credentials'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {towerBookmarks.map((bm) => (
              <div
                key={bm.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#050A18]/75 px-3 py-2.5"
              >
                <a
                  href={`http://${bm.ip}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-w-0 flex-1 group"
                >
                  <p className="truncate text-xs font-bold text-slate-200 group-hover:text-cyan-300 transition-colors">
                    {bm.label}
                  </p>
                  <p className="truncate font-mono text-[11px] text-cyan-400 tabular-nums flex items-center gap-1" dir="ltr">
                    <span>{bm.ip}</span>
                    <ExternalLink className="h-3 w-3 shrink-0" />
                  </p>
                </a>
                <button
                  type="button"
                  onClick={() => saveBookmarks(towerBookmarks.filter((item) => item.id !== bm.id))}
                  aria-label={`Remove ${bm.label}`}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-500/15 hover:text-rose-300 cursor-pointer shrink-0"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>

          <form onSubmit={handleAddBookmark} className="flex flex-wrap items-center gap-2 pt-1">
            <input
              type="text"
              value={newBookmarkLabel}
              onChange={(e) => setNewBookmarkLabel(e.target.value)}
              placeholder={lang === 'ar' ? 'اسم الجهاز (مثال: طبق الشمال)' : 'Device Label (e.g. North Dish)'}
              className="flex-1 min-w-[150px] rounded-xl border border-slate-700 bg-[#050A18]/85 px-3 py-2 text-xs text-white placeholder-slate-500"
            />
            <input
              type="text"
              value={newBookmarkIp}
              onChange={(e) => setNewBookmarkIp(e.target.value)}
              placeholder="192.168.1.25"
              dir="ltr"
              className="w-40 rounded-xl border border-slate-700 bg-[#050A18]/85 px-3 py-2 font-mono text-xs text-cyan-300 placeholder-slate-500"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/35 bg-cyan-500/15 px-3.5 py-2 text-xs font-bold text-cyan-200 hover:bg-cyan-500/25 cursor-pointer whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{lang === 'ar' ? 'إضافة رابط' : 'Add Bookmark'}</span>
            </button>
          </form>
        </div>

        {/* Guided L2TP Quick-Connect Modal for Browser Users */}
        {showL2tpGuideModal && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="l2tp-modal-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#030712]/88 p-4"
          >
            <div className="w-full max-w-md rounded-2xl border border-emerald-400/45 bg-[#09132A] p-5 shadow-2xl space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h4 id="l2tp-modal-title" className="text-sm font-extrabold text-emerald-300 flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4" />
                    <span>
                      {lang === 'ar'
                        ? 'دليل الاتصال السريع (L2TP / MSCHAPv2)'
                        : 'Guided L2TP Quick-Connect'}
                    </span>
                  </h4>
                  <p className="mt-1 text-[11px] text-slate-400">
                    {lang === 'ar'
                      ? 'تم نسخ بياناتك تلقائياً — أدخلها في إعدادات VPN بهاتفك أو حاسوبك لفتح الصحون:'
                      : 'Credentials copied — enter these details in your OS VPN settings to reach towers:'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowL2tpGuideModal(false)}
                  aria-label={lang === 'ar' ? 'إغلاق نافذة VPN' : 'Close VPN modal'}
                  className="rounded-lg border border-slate-700 bg-slate-900/80 p-1.5 text-slate-300 hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-2">
                {[
                  { key: 'm_srv', label: 'Server Address', val: VPN_VPS_SERVER_IP },
                  { key: 'm_usr', label: 'Username', val: vpnIdentity.clientUser },
                  { key: 'm_pwd', label: 'Password', val: safeCliPass },
                ].map((item) => (
                  <div
                    key={item.key}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#050A18]/90 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="text-[10px] text-slate-400">{item.label}</p>
                      <p className="truncate font-mono text-xs font-bold text-white tabular-nums" dir="ltr">
                        {item.val}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyText(item.key, item.val)}
                      className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-bold text-cyan-200 hover:bg-cyan-500/20 cursor-pointer shrink-0"
                    >
                      {copiedKey === item.key ? (lang === 'ar' ? 'نُسخ ✓' : 'Copied ✓') : lang === 'ar' ? 'نسخ' : 'Copy'}
                    </button>
                  </div>
                ))}
              </div>

              <ol className="space-y-1.5 rounded-xl border border-cyan-500/20 bg-cyan-500/8 p-3 text-[11px] text-slate-300 leading-relaxed list-decimal list-inside">
                <li>
                  {lang === 'ar'
                    ? 'افتح الإعدادات ← الشبكة والإنترنت ← VPN ← إضافة اتصال L2TP/IPsec (أو L2TP).'
                    : 'Open Settings -> Network -> VPN -> Add L2TP profile.'}
                </li>
                <li>
                  {lang === 'ar'
                    ? 'أدخل عنوان الخادم واسم المستخدم وكلمة المرور أعلاه واضغط «اتصال».'
                    : 'Paste the Server, Username, and Password above and tap Connect.'}
                </li>
                <li>
                  {lang === 'ar'
                    ? 'افتح مباشرة 192.168.1.20 أو 192.168.88.1 من روابط الصحون بالأسفل.'
                    : 'Open 192.168.1.20 or 192.168.88.1 from your tower bookmarks below.'}
                </li>
              </ol>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleDisconnectClientVpn}
                  className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-2 text-xs font-bold text-rose-200 hover:bg-rose-500/25 cursor-pointer"
                >
                  {lang === 'ar' ? 'قطع الاتصال' : 'Disconnect'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowL2tpGuideModal(false)}
                  className="rounded-xl bg-gradient-to-r from-emerald-400 to-cyan-400 px-4 py-2 text-xs font-extrabold text-slate-950 hover:brightness-110 cursor-pointer"
                >
                  {lang === 'ar' ? 'تم — الوصول للصحون 🟢' : 'Done — Access Dishes 🟢'}
                </button>
              </div>
            </div>
          </div>
        )}

        <CodeTerminalBox
          title={
            lang === 'ar'
              ? 'سكريبت نفق MikroCore-VPN (RouterOS v6 & v7)'
              : 'MikroCore-VPN Client Script (RouterOS v6 & v7)'
          }
          code={enableCmd}
          filename="mikrocore_vpn_client.rsc"
          lang={lang}
          mode={mode}
          activeRouter={activeRouter}
          tenantUuid={tenantUuid}
          onSaveToVault={readOnly ? undefined : onSaveToVault}
          readOnly={readOnly}
        />
      </div>
    );
  }

  // =========================================================
  // 3. STARLINK QUOTA SAVER
  // =========================================================
  if (activeModule === 'starlink_quota') {
    const enableCmd = buildStarlinkPeakSaverEnableCommand({
      osVersion: activeRouter.osVersion,
      lanInterface: slLanIf,
      lanSubnet: slLanSubnet,
      peakStartTime: slPeakStart,
      peakEndTime: slPeakEnd,
      bulkCapLimit: slBulkCap,
    });
    const disableCmd = buildStarlinkPeakSaverDisableCommand();

    return (
      <div className="space-y-5">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2.5">
            <SatelliteDish className="h-5 w-5 text-cyan-400" />
            <span>
              {lang === 'ar'
                ? 'حماية حصة الستارلينك وقت الذروة (Starlink Quota Saver)'
                : 'Starlink Peak Quota Saver'}
            </span>
          </h2>
        </div>

        {/* Mandatory Top Arabic Explanation Card */}
        <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 text-xs text-amber-100 leading-relaxed space-y-1.5">
          <p className="font-extrabold text-amber-300">
            {lang === 'ar'
              ? 'لماذا هذه الميزة ضرورية لخطوط ستارلينك؟'
              : 'Why Peak Quota Shaping Protects Starlink?'}
          </p>
          <p>
            {lang === 'ar'
              ? 'تستهلك التحميلات الثقيلة (مثل التورنت وتحديثات Windows ورفع الفيديو 4K) حصة الستارلينك بسرعة وتتسبب في ارتفاع البنق وتقطيع الشبكة لجميع المشتركين. يقوم هذا النظام بتحديد سقف ذكي للتحميلات الثقيلة تلقائياً خلال ساعات الذروة (7 مساءً – 12 ليلاً)، مما يوفر حتى 40% من الحصة مع بقاء ألعاب PUBG و FreeFire ورسائل WhatsApp بأقصى سرعة وأقل بنق!'
              : 'Heavy bulk downloads drain Starlink priority data and spike latency. Scheduled peak-hour shaping (19:00–00:00) saves up to 40% quota while keeping PUBG, FreeFire, and WhatsApp in priority fast-path.'}
          </p>
        </div>

        {feedbackBanner}

        <div className="noc-glass rounded-2xl p-5 space-y-4">
          <fieldset disabled={readOnly} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5 border-0 p-0 m-0">
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">
                {lang === 'ar' ? 'منفذ LAN / Bridge' : 'LAN Bridge'}
              </label>
              <input
                type="text"
                value={slLanIf}
                onChange={(e) => setSlLanIf(e.target.value)}
                dir="ltr"
                className="w-full rounded-xl border border-slate-700 bg-[#050A18]/85 px-3 py-2 font-mono text-xs text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">
                {lang === 'ar' ? 'شبكة المشتركين (Subnet)' : 'LAN Subnet'}
              </label>
              <input
                type="text"
                value={slLanSubnet}
                onChange={(e) => setSlLanSubnet(e.target.value)}
                dir="ltr"
                className="w-full rounded-xl border border-slate-700 bg-[#050A18]/85 px-3 py-2 font-mono text-xs text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">
                {lang === 'ar' ? 'بداية الذروة' : 'Peak Start'}
              </label>
              <input
                type="text"
                value={slPeakStart}
                onChange={(e) => setSlPeakStart(e.target.value)}
                dir="ltr"
                className="w-full rounded-xl border border-slate-700 bg-[#050A18]/85 px-3 py-2 font-mono text-xs text-cyan-300"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">
                {lang === 'ar' ? 'نهاية الذروة' : 'Peak End'}
              </label>
              <input
                type="text"
                value={slPeakEnd}
                onChange={(e) => setSlPeakEnd(e.target.value)}
                dir="ltr"
                className="w-full rounded-xl border border-slate-700 bg-[#050A18]/85 px-3 py-2 font-mono text-xs text-cyan-300"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">
                {lang === 'ar' ? 'سقف التحميل الثقيل' : 'Bulk Download Cap'}
              </label>
              <input
                type="text"
                value={slBulkCap}
                onChange={(e) => setSlBulkCap(e.target.value)}
                dir="ltr"
                className="w-full rounded-xl border border-slate-700 bg-[#050A18]/85 px-3 py-2 font-mono text-xs text-amber-300"
              />
            </div>
          </fieldset>

          {!readOnly && (
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                disabled={busyKey === 'starlink_on'}
                onClick={() =>
                  pushRouterCommand(
                    'starlink_on',
                    enableCmd,
                    'تم تفعيل توفير ذروة الستارلينك المجدول (7م–12م)',
                    'Enabled scheduled Starlink peak quota saver'
                  )
                }
                className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-400 px-4 py-2.5 text-xs font-extrabold text-slate-950 hover:brightness-110 disabled:opacity-60 cursor-pointer whitespace-nowrap"
              >
                <Play className="h-3.5 w-3.5" />
                <span>
                  {lang === 'ar'
                    ? 'تفعيل توفير ذروة الستارلينك 🚀'
                    : 'Activate Starlink Peak Saver 🚀'}
                </span>
              </button>

              <button
                type="button"
                disabled={busyKey === 'starlink_off'}
                onClick={() =>
                  pushRouterCommand(
                    'starlink_off',
                    disableCmd,
                    'تم إيقاف توفير الذروة وإزالة قواعد MikroCore_StarlinkSaver',
                    'Disabled peak saver and removed MikroCore_StarlinkSaver rules'
                  )
                }
                className="flex items-center gap-2 rounded-xl border border-rose-500/45 bg-rose-500/15 px-4 py-2.5 text-xs font-extrabold text-rose-200 hover:bg-rose-500/25 disabled:opacity-60 cursor-pointer whitespace-nowrap"
              >
                <Square className="h-3.5 w-3.5" />
                <span>{lang === 'ar' ? 'إيقاف توفير الذروة 🛑' : 'Disable Peak Saver 🛑'}</span>
              </button>
            </div>
          )}
        </div>

        <CodeTerminalBox
          title={lang === 'ar' ? 'سكريبت توفير ذروة الستارلينك (v6 & v7)' : 'Starlink Peak Saver Script'}
          code={enableCmd}
          filename="mikrocore_starlink_saver.rsc"
          lang={lang}
          mode={mode}
          activeRouter={activeRouter}
          tenantUuid={tenantUuid}
          onSaveToVault={readOnly ? undefined : onSaveToVault}
          readOnly={readOnly}
        />
      </div>
    );
  }

  // =========================================================
  // 4. SMART QUOTA GUARD & AUTO RESET
  // =========================================================
  if (activeModule === 'quota_guard') {
    const enableCmd = buildQuotaGuardEnableCommand({
      osVersion: activeRouter.osVersion,
      serviceType: qgService,
      targetProfile: qgProfile,
      quotaGb: qgGb,
      throttleRate: qgThrottle,
      resetCycle: qgCycle,
    });
    const disableCmd = buildQuotaGuardDisableCommand();

    return (
      <div className="space-y-5">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2.5">
            <Gauge className="h-5 w-5 text-cyan-400" />
            <span>
              {lang === 'ar'
                ? 'حارس الحصص والتصفير التلقائي (Smart Quota Guard)'
                : 'Smart Quota Guard & Auto Reset'}
            </span>
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            {lang === 'ar'
              ? 'خفض سرعة المشترك تلقائياً إلى 512kbps لتصفح الواتساب بدلاً من فصله عند نفاد الحصة، مع تصفير تلقائي يومي أو شهري.'
              : 'Throttles exceeded accounts to 512kbps for WhatsApp/messaging instead of cutting service, with automatic midnight or monthly reset.'}
          </p>
        </div>

        {feedbackBanner}

        <div className="noc-glass rounded-2xl p-5 space-y-4">
          <fieldset disabled={readOnly} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5 border-0 p-0 m-0">
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">
                {lang === 'ar' ? 'نوع الخدمة' : 'Service Type'}
              </label>
              <select
                value={qgService}
                onChange={(e) => setQgService(e.target.value as 'hotspot' | 'pppoe')}
                className="w-full rounded-xl border border-slate-700 bg-[#050A18]/85 px-3 py-2 text-xs text-white"
              >
                <option value="hotspot">Hotspot Users</option>
                <option value="pppoe">PPPoE Secrets</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">
                {lang === 'ar' ? 'اسم الباقة المستهدفة' : 'Target Profile'}
              </label>
              <input
                type="text"
                value={qgProfile}
                onChange={(e) => setQgProfile(e.target.value)}
                dir="ltr"
                className="w-full rounded-xl border border-slate-700 bg-[#050A18]/85 px-3 py-2 font-mono text-xs text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">
                {lang === 'ar' ? 'سقف الاستهلاك (GB)' : 'Quota Limit (GB)'}
              </label>
              <input
                type="number"
                min={1}
                max={5000}
                value={qgGb}
                onChange={(e) => setQgGb(Math.max(1, Number(e.target.value) || 5))}
                className="w-full rounded-xl border border-slate-700 bg-[#050A18]/85 px-3 py-2 font-mono text-xs text-cyan-300 tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">
                {lang === 'ar' ? 'السرعة البديلة (واتساب)' : 'Fallback Speed'}
              </label>
              <input
                type="text"
                value={qgThrottle}
                onChange={(e) => setQgThrottle(e.target.value)}
                dir="ltr"
                className="w-full rounded-xl border border-slate-700 bg-[#050A18]/85 px-3 py-2 font-mono text-xs text-emerald-300"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">
                {lang === 'ar' ? 'جدول التصفير التلقائي' : 'Auto Reset Cycle'}
              </label>
              <select
                value={qgCycle}
                onChange={(e) => setQgCycle(e.target.value as 'daily' | 'monthly')}
                className="w-full rounded-xl border border-slate-700 bg-[#050A18]/85 px-3 py-2 text-xs text-white"
              >
                <option value="daily">{lang === 'ar' ? 'يومي منتصف الليل (00:00)' : 'Daily Midnight (00:00)'}</option>
                <option value="monthly">{lang === 'ar' ? 'شهري (كل 30 يوم 00:00)' : 'Monthly (Day 1 · 00:00)'}</option>
              </select>
            </div>
          </fieldset>

          {!readOnly && (
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                disabled={busyKey === 'qg_on'}
                onClick={() =>
                  pushRouterCommand(
                    'qg_on',
                    enableCmd,
                    'تم تفعيل حارس الحصص والتصفير التلقائي',
                    'Enabled Smart Quota Guard & Auto Reset'
                  )
                }
                className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-400 px-4 py-2.5 text-xs font-extrabold text-slate-950 hover:brightness-110 disabled:opacity-60 cursor-pointer whitespace-nowrap"
              >
                <Play className="h-3.5 w-3.5" />
                <span>
                  {lang === 'ar'
                    ? 'تفعيل حارس الحصص والتصفير 🚀'
                    : 'Enable Quota Guard & Reset 🚀'}
                </span>
              </button>

              <button
                type="button"
                disabled={busyKey === 'qg_off'}
                onClick={() =>
                  pushRouterCommand(
                    'qg_off',
                    disableCmd,
                    'تم إيقاف حارس الحصص وإزالة المجدول الخاص به فقط',
                    'Disabled Quota Guard cleanly'
                  )
                }
                className="flex items-center gap-2 rounded-xl border border-rose-500/45 bg-rose-500/15 px-4 py-2.5 text-xs font-extrabold text-rose-200 hover:bg-rose-500/25 disabled:opacity-60 cursor-pointer whitespace-nowrap"
              >
                <Square className="h-3.5 w-3.5" />
                <span>{lang === 'ar' ? 'إيقاف الحارس 🛑' : 'Disable Guard 🛑'}</span>
              </button>
            </div>
          )}
        </div>

        <CodeTerminalBox
          title={lang === 'ar' ? 'سكريبت حارس الحصص والتصفير (v6 & v7)' : 'Smart Quota Guard Script'}
          code={enableCmd}
          filename="mikrocore_quota_guard.rsc"
          lang={lang}
          mode={mode}
          activeRouter={activeRouter}
          tenantUuid={tenantUuid}
          onSaveToVault={readOnly ? undefined : onSaveToVault}
          readOnly={readOnly}
        />
      </div>
    );
  }

  // =========================================================
  // 5. LOOP & BROADCAST STORM PROTECTION
  // =========================================================
  if (activeModule === 'loop_protect') {
    const enableCmd = buildLoopProtectEnableCommand(loopBridge);
    const disableCmd = buildLoopProtectDisableCommand();

    return (
      <div className="space-y-5">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2.5">
            <ShieldAlert className="h-5 w-5 text-cyan-400" />
            <span>
              {lang === 'ar'
                ? 'الحماية من الحلقات وعواصف البث (Loop & Storm Protect)'
                : 'Loop Protect & Broadcast Storm Guard'}
            </span>
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            {lang === 'ar'
              ? 'يمنع انهيار المعالج وتجمد الشبكة عند توصيل سلك خاطئ (Loop) أو هجمات Broadcast/ARP.'
              : 'Prevents router CPU freezes caused by accidental switch/cable loops or broadcast storms.'}
          </p>
        </div>

        {feedbackBanner}

        <div className="noc-glass rounded-2xl p-5 space-y-4">
          <fieldset disabled={readOnly} className="max-w-sm border-0 p-0 m-0">
            <label className="mb-1 block text-[11px] text-slate-400">
              {lang === 'ar' ? 'اسم الجسر الرئيسي (Bridge)' : 'Target LAN Bridge'}
            </label>
            <input
              type="text"
              value={loopBridge}
              onChange={(e) => setLoopBridge(e.target.value)}
              dir="ltr"
              className="w-full rounded-xl border border-slate-700 bg-[#050A18]/85 px-3 py-2 font-mono text-xs text-white"
            />
          </fieldset>

          {!readOnly && (
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={busyKey === 'loop_on'}
                onClick={() =>
                  pushRouterCommand(
                    'loop_on',
                    enableCmd,
                    'تم تفعيل الحماية من الحلقات وعواصف البث على المنافذ والجسر',
                    'Enabled Loop Protect & Broadcast Storm Guard'
                  )
                }
                className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-400 px-4 py-2.5 text-xs font-extrabold text-slate-950 hover:brightness-110 disabled:opacity-60 cursor-pointer whitespace-nowrap"
              >
                <ShieldCheck className="h-4 w-4" />
                <span>{lang === 'ar' ? 'تفعيل الحماية من الحلقات 🚀' : 'Enable Loop Protect 🚀'}</span>
              </button>

              <button
                type="button"
                disabled={busyKey === 'loop_off'}
                onClick={() =>
                  pushRouterCommand(
                    'loop_off',
                    disableCmd,
                    'تم إيقاف الحماية من الحلقات وإزالة قواعد MikroCore_LoopProtect',
                    'Disabled Loop Protect cleanly'
                  )
                }
                className="flex items-center gap-2 rounded-xl border border-rose-500/45 bg-rose-500/15 px-4 py-2.5 text-xs font-extrabold text-rose-200 hover:bg-rose-500/25 disabled:opacity-60 cursor-pointer whitespace-nowrap"
              >
                <Square className="h-3.5 w-3.5" />
                <span>{lang === 'ar' ? 'إيقاف الحماية 🛑' : 'Disable Protection 🛑'}</span>
              </button>
            </div>
          )}
        </div>

        <CodeTerminalBox
          title={lang === 'ar' ? 'سكريبت الحماية من الحلقات (v6 & v7)' : 'Loop & Storm Protection Script'}
          code={enableCmd}
          filename="mikrocore_loop_protect.rsc"
          lang={lang}
          mode={mode}
          activeRouter={activeRouter}
          tenantUuid={tenantUuid}
          onSaveToVault={readOnly ? undefined : onSaveToVault}
          readOnly={readOnly}
        />
      </div>
    );
  }

  // =========================================================
  // 6. EMERGENCY MAINTENANCE MODE
  // =========================================================
  if (activeModule === 'maintenance_mode') {
    const enableCmd = buildMaintenanceEnableCommand({
      osVersion: activeRouter.osVersion,
      exemptAdminIp: maintExemptIp,
      proxyPort: maintPort,
    });
    const disableCmd = buildMaintenanceDisableCommand();

    return (
      <div className="space-y-5">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2.5">
            <Construction className="h-5 w-5 text-amber-400" />
            <span>
              {lang === 'ar'
                ? 'وضع الصيانة الطارئة (Emergency Maintenance Mode)'
                : 'Emergency Maintenance Mode'}
            </span>
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            {lang === 'ar'
              ? 'تحويل حركة التصفح مؤقتاً بضغطة واحدة أثناء صيانة الأبراج وإعادة الخدمة فور الانتهاء.'
              : 'Temporarily redirects HTTP traffic during tower repairs and restores normal routing in one click.'}
          </p>
        </div>

        {feedbackBanner}

        <div className="noc-glass rounded-2xl p-5 space-y-4">
          <fieldset disabled={readOnly} className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 max-w-xl border-0 p-0 m-0">
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">
                {lang === 'ar' ? 'استثناء آيبي الإدارة (اختياري)' : 'Exempt Admin IP (Optional)'}
              </label>
              <input
                type="text"
                value={maintExemptIp}
                onChange={(e) => setMaintExemptIp(e.target.value)}
                dir="ltr"
                className="w-full rounded-xl border border-slate-700 bg-[#050A18]/85 px-3 py-2 font-mono text-xs text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">
                {lang === 'ar' ? 'منفذ صفحة الصيانة (Proxy Port)' : 'Maintenance Proxy Port'}
              </label>
              <input
                type="number"
                min={1024}
                max={65535}
                value={maintPort}
                onChange={(e) =>
                  setMaintPort(Math.max(1024, Math.min(65535, Number(e.target.value) || 8080)))
                }
                className="w-full rounded-xl border border-slate-700 bg-[#050A18]/85 px-3 py-2 font-mono text-xs text-amber-300 tabular-nums"
              />
            </div>
          </fieldset>

          {!readOnly && (
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={busyKey === 'maint_on'}
                onClick={() =>
                  pushRouterCommand(
                    'maint_on',
                    enableCmd,
                    'تم تفعيل وضع الصيانة الطارئة',
                    'Activated Emergency Maintenance Mode'
                  )
                }
                className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 px-4 py-2.5 text-xs font-extrabold text-slate-950 hover:brightness-110 disabled:opacity-60 cursor-pointer whitespace-nowrap"
              >
                <Construction className="h-4 w-4" />
                <span>{lang === 'ar' ? 'تفعيل وضع الصيانة 🚧' : 'Enable Maintenance Mode 🚧'}</span>
              </button>

              <button
                type="button"
                disabled={busyKey === 'maint_off'}
                onClick={() =>
                  pushRouterCommand(
                    'maint_off',
                    disableCmd,
                    'تم إنهاء وضع الصيانة وإعادة الخدمة للمشتركين بنجاح ✅',
                    'Ended maintenance mode and restored service ✅'
                  )
                }
                className="flex items-center gap-2 rounded-xl border border-emerald-500/45 bg-emerald-500/15 px-4 py-2.5 text-xs font-extrabold text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-60 cursor-pointer whitespace-nowrap"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>
                  {lang === 'ar'
                    ? 'إنهاء الصيانة وإعادة الخدمة ✅'
                    : 'End Maintenance & Restore Service ✅'}
                </span>
              </button>
            </div>
          )}
        </div>

        <CodeTerminalBox
          title={lang === 'ar' ? 'سكريبت وضع الصيانة الطارئة (v6 & v7)' : 'Maintenance Mode Script'}
          code={enableCmd}
          filename="mikrocore_maintenance.rsc"
          lang={lang}
          mode={mode}
          activeRouter={activeRouter}
          tenantUuid={tenantUuid}
          onSaveToVault={readOnly ? undefined : onSaveToVault}
          readOnly={readOnly}
        />
      </div>
    );
  }

  // =========================================================
  // 7. DAILY SERVER TRAFFIC REPORT
  // =========================================================
  const downBytes = sandboxFallback ? 64.8 * 1024 ** 3 : dailyTraffic.downloadBytes;
  const upBytes = sandboxFallback ? 11.4 * 1024 ** 3 : dailyTraffic.uploadBytes;
  const totalBytes = downBytes + upBytes;
  const downGb = downBytes / 1024 ** 3;
  const upGb = upBytes / 1024 ** 3;
  const totalGb = totalBytes / 1024 ** 3;
  const peakRx = sandboxFallback ? 186.4 : dailyTraffic.peakRxMbps;
  const peakTx = sandboxFallback ? 42.1 : dailyTraffic.peakTxMbps;
  const budgetPct = Math.min(100, (totalGb / Math.max(1, dailyBudgetGb)) * 100);

  const handleExportDailyCsv = () => {
    const csvCell = (val: string | number) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const csv = [
      'Date,Router,Download_GB,Upload_GB,Total_GB,Peak_RX_Mbps,Peak_TX_Mbps,Daily_Budget_GB',
      [
        csvCell(dailyTraffic.dateYmd),
        csvCell(activeRouter.name),
        downGb.toFixed(2),
        upGb.toFixed(2),
        totalGb.toFixed(2),
        peakRx.toFixed(1),
        peakTx.toFixed(1),
        dailyBudgetGb,
      ].join(','),
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `MikroCore_Daily_Traffic_${dailyTraffic.dateYmd}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2.5">
            <BarChart3 className="h-5 w-5 text-cyan-400" />
            <span>
              {lang === 'ar'
                ? 'تقرير استهلاك السيرفر اليومي (Daily Traffic Report)'
                : 'Daily Server Traffic & Quota Report'}
            </span>
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            {lang === 'ar'
              ? 'حساب إجمالي الجيجابايت المسحوبة والمرفوعة يومياً من نبضات السرعة الحية لمقارنتها مع حصة ستارلينك أو المزود.'
              : 'Tracks daily downloaded & uploaded GB from live RX/TX telemetry to compare against Starlink/ISP daily quota.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportDailyCsv}
            className="flex items-center gap-1.5 rounded-xl border border-cyan-500/35 bg-cyan-500/12 px-3.5 py-2 text-xs font-bold text-cyan-200 hover:bg-cyan-500/20 cursor-pointer whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{lang === 'ar' ? 'تصدير CSV' : 'Export CSV'}</span>
          </button>
          {!readOnly && (
            <button
              type="button"
              onClick={onResetDailyTraffic}
              className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-bold text-slate-300 hover:border-rose-400 hover:text-rose-200 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{lang === 'ar' ? 'تصفير عداد اليوم' : 'Reset Today'}</span>
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="noc-glass rounded-2xl p-4 space-y-1">
          <p className="text-[11px] text-slate-400 flex items-center gap-1.5">
            <ArrowDownToLine className="h-3.5 w-3.5 text-cyan-400" />
            <span>{lang === 'ar' ? 'التنزيل اليومي (Download)' : 'Daily Download'}</span>
          </p>
          <p className="font-mono text-2xl font-extrabold text-cyan-300 tabular-nums" dir="ltr">
            {downGb.toFixed(2)} GB
          </p>
          <p className="text-[11px] text-slate-400 font-mono" dir="ltr">
            Peak: {peakRx.toFixed(1)} Mbps
          </p>
        </div>

        <div className="noc-glass rounded-2xl p-4 space-y-1">
          <p className="text-[11px] text-slate-400 flex items-center gap-1.5">
            <ArrowUpFromLine className="h-3.5 w-3.5 text-emerald-400" />
            <span>{lang === 'ar' ? 'الرفع اليومي (Upload)' : 'Daily Upload'}</span>
          </p>
          <p className="font-mono text-2xl font-extrabold text-emerald-300 tabular-nums" dir="ltr">
            {upGb.toFixed(2)} GB
          </p>
          <p className="text-[11px] text-slate-400 font-mono" dir="ltr">
            Peak: {peakTx.toFixed(1)} Mbps
          </p>
        </div>

        <div className="noc-glass rounded-2xl p-4 space-y-1">
          <p className="text-[11px] text-slate-400 flex items-center gap-1.5">
            <Activity className="h-3.5 w-3.5 text-amber-400" />
            <span>{lang === 'ar' ? 'الإجمالي المستهلك اليوم' : 'Combined Daily Total'}</span>
          </p>
          <p className="font-mono text-2xl font-extrabold text-white tabular-nums" dir="ltr">
            {totalGb.toFixed(2)} GB
          </p>
          <p className="text-[11px] text-slate-400 font-mono" dir="ltr">
            {dailyTraffic.dateYmd}
          </p>
        </div>

        <div className="noc-glass rounded-2xl p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-slate-400">
              {lang === 'ar' ? 'مقارنة بسقف الحصة (GB)' : 'Daily Quota Target (GB)'}
            </span>
            <input
              type="number"
              min={10}
              max={5000}
              value={dailyBudgetGb}
              onChange={(e) => setDailyBudgetGb(Number(e.target.value) || 150)}
              className="w-20 rounded-lg border border-slate-700 bg-[#050A18] px-2 py-0.5 font-mono text-xs text-cyan-300 tabular-nums"
            />
          </div>
          <div className="h-2.5 w-full rounded-full bg-slate-800 overflow-hidden">
            <div
              className={`h-full transition-all ${
                budgetPct > 85 ? 'bg-rose-400' : budgetPct > 65 ? 'bg-amber-400' : 'bg-emerald-400'
              }`}
              style={{ width: `${budgetPct}%` }}
            />
          </div>
          <p className="font-mono text-xs text-slate-300 tabular-nums" dir="ltr">
            {budgetPct.toFixed(1)}% of {dailyBudgetGb} GB
          </p>
        </div>
      </div>

      <div className="noc-glass rounded-2xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-white">
            {lang === 'ar' ? 'توزيع الاستهلاك الساعي اليوم' : 'Hourly Traffic Breakdown'}
          </h3>
          <span className="text-[11px] text-slate-400">
            {liveTelemetry
              ? lang === 'ar'
                ? `متصل حالياً: ${((liveTelemetry.rxBps ?? 0) / 1_000_000).toFixed(1)} Mbps ↓ / ${((liveTelemetry.txBps ?? 0) / 1_000_000).toFixed(1)} Mbps ↑`
                : `Live: ${((liveTelemetry.rxBps ?? 0) / 1_000_000).toFixed(1)} Mbps ↓ / ${((liveTelemetry.txBps ?? 0) / 1_000_000).toFixed(1)} Mbps ↑`
              : sandboxFallback
              ? lang === 'ar'
                ? 'عرض بيانات محاكاة مرجعية في Sandbox'
                : 'Showing Sandbox reference curve'
              : lang === 'ar'
              ? 'يتراكم العداد تلقائياً مع كل نبضة حية كل 5 ثوانٍ'
              : 'Accumulates automatically every 5s telemetry pulse'}
          </span>
        </div>

        <div className="space-y-2.5">
          {hourlyRows.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-400">
              {lang === 'ar'
                ? 'بانتظار نبضات السرعة الحية لتسجيل استهلاك الساعات...'
                : 'Waiting for live bandwidth pulses to log hourly GB totals...'}
            </p>
          ) : (
            hourlyRows.map((row) => {
              const sum = row.downGb + row.upGb;
              const barPct = Math.min(100, Math.max(4, (sum / Math.max(5, dailyBudgetGb * 0.25)) * 100));
              return (
                <div key={row.hour} className="grid grid-cols-[64px_1fr_140px] items-center gap-3 text-xs">
                  <span className="font-mono text-slate-400 tabular-nums" dir="ltr">
                    {row.hour}
                  </span>
                  <div className="h-3 rounded-full bg-slate-900 overflow-hidden border border-slate-800">
                    <div
                      className="h-full bg-gradient-to-r from-cyan-400 to-emerald-400"
                      style={{ width: `${barPct}%` }}
                    />
                  </div>
                  <span className="font-mono text-end text-cyan-200 tabular-nums" dir="ltr">
                    {row.downGb.toFixed(2)}↓ / {row.upGb.toFixed(2)}↑ GB
                  </span>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
