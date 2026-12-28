import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Globe,
  KeyRound,
  Play,
  Plus,
  Router,
  Server,
  Shield,
  Trash2,
  Unplug,
  Wifi,
} from 'lucide-react';
import {
  AppMode,
  ConnectionMethod,
  Language,
  RouterOSVersion,
  RouterProfile,
  SessionUser,
} from '../../types/mikrocore';
import {
  generateOneLineConnector,
} from '../../engine/networkEngine';
import {
  VPN_VPS_SERVER_IP,
  buildTenantL2tpClientDisableCommand,
  buildTenantL2tpClientEnableCommand,
  deriveTenantVpnIdentity,
  generateVpnPassword,
} from '../../engine/enterpriseToolsEngine';
import {
  cloudFetchRouterTelemetry,
  cloudFetchTenantVpnRecord,
  cloudSaveTenantVpnRecord,
  cloudSendRouterCommand,
} from '../../utils/firebaseCloud';
import { generateUUID, sanitizeInput } from '../../utils/security';
import { CodeTerminalBox } from '../CodeTerminalBox';

interface ServerConnectionModuleProps {
  lang: Language;
  mode: AppMode;
  user: SessionUser;
  routers: RouterProfile[];
  activeRouterId: string;
  onSelectRouter: (id: string) => void;
  onSaveRouters: (routers: RouterProfile[]) => void;
  onSaveToVault: (name: string, content: string, type: 'rsc' | 'backup') => void;
  onSwitchToLiveMode?: () => void;
  onTelemetryDetected?: (telemetry: import('../../utils/firebaseCloud').RouterCloudTelemetry) => void;
  liveTelemetry?: import('../../utils/firebaseCloud').RouterCloudTelemetry | null;
  readOnly?: boolean;
}

export const ServerConnectionModule: React.FC<ServerConnectionModuleProps> = ({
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
  readOnly = false,
}) => {
  const activeRouter = routers.find((r) => r.id === activeRouterId) || routers[0];
  const activeRouterIdRef = useRef(activeRouter.id);
  activeRouterIdRef.current = activeRouter.id;
  const testReqIdRef = useRef(0);
  const vpnReqIdRef = useRef(0);
  const prevRouterIdRef = useRef(activeRouter.id);

  const [copiedUuid, setCopiedUuid] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
    boardInfo?: string;
  } | null>(null);

  const [name, setName] = useState(activeRouter.name);
  const [model, setModel] = useState(activeRouter.model);
  const [osVersion, setOsVersion] = useState<RouterOSVersion>(activeRouter.osVersion);
  const [connectionMethod, setConnectionMethod] = useState<ConnectionMethod>(
    activeRouter.connectionMethod
  );
  const [host, setHost] = useState(activeRouter.host);
  const [port, setPort] = useState(activeRouter.port);
  const [apiUser, setApiUser] = useState(activeRouter.apiUser);
  const [apiPassword, setApiPassword] = useState(activeRouter.apiPassword || 'MikroCore@2026');
  const [enableCloudDdns, setEnableCloudDdns] = useState(
    activeRouter.osVersion === 'v7' || activeRouter.connectionMethod === 'cloud_ddns'
  );

  // Tenant-Isolated L2TP VPN state (MikroCore_VPN)
  const vpnIdentity = useMemo(() => deriveTenantVpnIdentity(user.tenantUuid), [user.tenantUuid]);
  const [vpnPass, setVpnPass] = useState<string>('');
  const [vpnBusy, setVpnBusy] = useState<'connect' | 'disconnect' | null>(null);
  const [vpnNotice, setVpnNotice] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    const cacheKey = `mikrocore_vpn_creds_${user.tenantUuid}`;

    const hydrateVpnCreds = async () => {
      let cachedPass = '';
      let cachedClientPass = '';
      try {
        const raw = localStorage.getItem(cacheKey);
        if (raw) {
          const parsed = JSON.parse(raw) as { vpnPass?: string; vpnClientPass?: string };
          cachedPass = parsed.vpnPass || '';
          cachedClientPass = parsed.vpnClientPass || '';
        }
      } catch {
        // ignore
      }
      if (!cancelled && cachedPass) {
        setVpnPass(cachedPass);
      }

      const cloudRes = await cloudFetchTenantVpnRecord(user.tenantUuid);
      if (cancelled) return;

      const finalRtrPass = cloudRes.vpnPass || cachedPass || generateVpnPassword(14);
      const finalCliPass = cloudRes.vpnClientPass || cachedClientPass || generateVpnPassword(14);

      setVpnPass(finalRtrPass);

      try {
        const prevRaw = localStorage.getItem(cacheKey);
        const prevParsed = prevRaw ? (JSON.parse(prevRaw) as Record<string, unknown>) : {};
        localStorage.setItem(
          cacheKey,
          JSON.stringify({
            ...prevParsed,
            vpnPass: finalRtrPass,
            vpnClientPass: finalCliPass,
          })
        );
      } catch {
        // ignore
      }

      if (!cloudRes.vpnPass || !cloudRes.vpnClientPass) {
        void cloudSaveTenantVpnRecord(user.tenantUuid, {
          vpnPass: finalRtrPass,
          vpnClientPass: finalCliPass,
          routerUser: vpnIdentity.routerUser,
          clientUser: vpnIdentity.clientUser,
          cleanId: vpnIdentity.cleanId,
          ...(cloudRes.wgPublicKey ? { wgPublicKey: cloudRes.wgPublicKey } : {}),
          ...(cloudRes.wgPrivateKey ? { wgPrivateKey: cloudRes.wgPrivateKey } : {}),
          ...(cloudRes.wgServerPublicKey ? { wgServerPublicKey: cloudRes.wgServerPublicKey } : {}),
          ...(cloudRes.wgSubnet ? { wgSubnet: cloudRes.wgSubnet, vpnSubnet: cloudRes.wgSubnet } : {}),
          ...(cloudRes.wgAddress ? { wgAddress: cloudRes.wgAddress } : {}),
        });
      }
    };

    void hydrateVpnCreds();
    return () => {
      cancelled = true;
    };
  }, [user.tenantUuid, vpnIdentity]);

  const syncFormToRouter = (r: RouterProfile) => {
    setName(r.name);
    setModel(r.model);
    setOsVersion(r.osVersion);
    setConnectionMethod(r.connectionMethod);
    setHost(r.host);
    setPort(r.port);
    setApiUser(r.apiUser);
    setApiPassword(r.apiPassword || 'MikroCore@2026');
    setEnableCloudDdns(r.osVersion === 'v7' || r.connectionMethod === 'cloud_ddns');
    setTestResult(null);
  };

  useEffect(() => {
    if (prevRouterIdRef.current !== activeRouter.id) {
      prevRouterIdRef.current = activeRouter.id;
      testReqIdRef.current += 1;
      vpnReqIdRef.current += 1;
      setTesting(false);
      setVpnBusy(null);
      setVpnNotice(null);
      syncFormToRouter(activeRouter);
    }
  }, [activeRouter]);

  const isVpnInterfaceConnected = useMemo(() => {
    const ifaces = liveTelemetry?.interfaces;
    if (!Array.isArray(ifaces) || ifaces.length === 0) return false;
    return ifaces.some(
      (iface) =>
        iface.running &&
        /mikrocore[-_ ]?vpn|l2tp-out|wg[-_ ]?mikrocore/i.test(String(iface.name || ''))
    );
  }, [liveTelemetry]);

  const handleCopyUuid = async () => {
    try {
      await navigator.clipboard.writeText(user.tenantUuid);
    } catch {
      // ignore
    }
    setCopiedUuid(true);
    setTimeout(() => setCopiedUuid(false), 1800);
  };

  const handleSaveCurrent = (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) return;
    const resolvedPort = Number(port) || (osVersion === 'v7' ? 80 : 8728);
    const updated = routers.map((r) =>
      r.id === activeRouter.id
        ? {
            ...r,
            name: sanitizeInput(name) || r.name,
            model: sanitizeInput(model) || r.model,
            osVersion,
            connectionMethod,
            host: sanitizeInput(host) || '192.168.88.1',
            port: resolvedPort,
            apiUser: sanitizeInput(apiUser) || 'mikrocore-api',
            apiPassword,
            useHttps: osVersion === 'v7' && resolvedPort !== 80,
          }
        : r
    );
    onSaveRouters(updated);
    setTestResult({
      ok: true,
      message:
        lang === 'ar' ? 'تم حفظ إعدادات السيرفر داخل مساحتك المعزولة.' : 'Server profile saved in isolated tenant storage.',
    });
  };

  const handleAddNewRouter = () => {
    if (readOnly) return;
    if (routers.length >= user.maxRouters) {
      setTestResult({
        ok: false,
        message:
          lang === 'ar'
            ? `وصلت للحد الأقصى المسموح (${user.maxRouters} أجهزة).`
            : `Router limit reached (${user.maxRouters} devices max).`,
      });
      return;
    }
    const newRouter: RouterProfile = {
      id: generateUUID(),
      name: `MikroTik-Node-${routers.length + 1}`,
      model: 'RB5009UG+S+IN',
      osVersion: 'v7',
      connectionMethod: 'local_ip',
      host: `192.168.${88 + routers.length}.1`,
      port: 80,
      apiUser: `mikrocore_${user.username}`,
      apiPassword: 'MikroCore@2026',
      useHttps: false,
      status: mode === 'sandbox' ? 'sandbox' : 'disconnected',
    };
    const next = [...routers, newRouter];
    onSaveRouters(next);
    onSelectRouter(newRouter.id);
    syncFormToRouter(newRouter);
  };

  const handleDeleteRouter = (id: string) => {
    if (readOnly) return;
    if (routers.length <= 1) return;
    const filtered = routers.filter((r) => r.id !== id);
    onSaveRouters(filtered);
    if (id === activeRouter.id) {
      onSelectRouter(filtered[0].id);
      syncFormToRouter(filtered[0]);
    }
  };

  const handleTestConnection = async () => {
    const reqId = ++testReqIdRef.current;
    const reqRouterId = activeRouter.id;
    setTesting(true);
    setTestResult(null);

    const resolvedPort = Number(port) || (osVersion === 'v7' ? 80 : 8728);
    const candidate: RouterProfile = {
      ...activeRouter,
      name,
      model,
      osVersion,
      connectionMethod,
      host,
      port: resolvedPort,
      apiUser,
      apiPassword,
      useHttps: osVersion === 'v7' && resolvedPort !== 80,
    };

    const cloudRes = await cloudFetchRouterTelemetry(user.tenantUuid, reqRouterId);
    if (reqId !== testReqIdRef.current || reqRouterId !== activeRouterIdRef.current) {
      return;
    }
    setTesting(false);

    if (cloudRes.ok && cloudRes.telemetry && cloudRes.isFresh) {
      const tel = cloudRes.telemetry;
      const ramTotalMb = tel.totalMem > 0 ? Math.round(tel.totalMem / (1024 * 1024)) : 0;
      const ramUsedMb =
        tel.totalMem > 0 ? Math.round((tel.totalMem - tel.freeMem) / (1024 * 1024)) : 0;
      const updated = routers.map((r) =>
        r.id === activeRouter.id
          ? {
              ...candidate,
              model: tel.board || candidate.model,
              status: 'connected' as const,
              lastConnectedAt: new Date(tel.timestamp).toISOString(),
            }
          : r
      );
      onSaveRouters(updated);
      onTelemetryDetected?.(tel);
      onSwitchToLiveMode?.();
      setTestResult({
        ok: true,
        message:
          lang === 'ar'
            ? `تم الاتصال الحي بالراوتر بنجاح عبر وكيل السحابة (${tel.board})!`
            : `Live Cloud Agent connected successfully (${tel.board})!`,
        boardInfo: `${tel.board} · v${tel.version} · CPU ${tel.cpu}% · RAM ${ramUsedMb}/${ramTotalMb}MB · Hotspot: ${tel.hotspot} · PPPoE: ${tel.ppp} · Uptime: ${tel.uptime}`,
      });
      return;
    }

    if (mode === 'sandbox') {
      const updated = routers.map((r) =>
        r.id === activeRouter.id
          ? { ...candidate, status: 'sandbox' as const, lastConnectedAt: new Date().toISOString() }
          : r
      );
      onSaveRouters(updated);
      setTestResult({
        ok: true,
        message:
          lang === 'ar'
            ? 'وضع المحاكاة جاهز — وللاتصال الحقيقي خلف أي شبكة، الصق سكريبت MikroCore_CloudAgent أدناه في Winbox New Terminal.'
            : 'Sandbox ready — to link a real router behind CGNAT/Starlink, paste the MikroCore_CloudAgent script below into Winbox New Terminal.',
        boardInfo: `${candidate.model} · RouterOS ${candidate.osVersion.toUpperCase()}`,
      });
      return;
    }

    const updated = routers.map((r) =>
      r.id === activeRouter.id ? { ...candidate, status: 'disconnected' as const } : r
    );
    onSaveRouters(updated);
    setTestResult({
      ok: false,
      message:
        lang === 'ar'
          ? 'لم يتم استلام نبضة حية من وكيل الراوتر (MikroCore_CloudAgent) بعد. انسخ السكريبت أدناه والصقه في Winbox New Terminal ثم أعد الفحص خلال ثوانٍ.'
          : 'No recent Cloud Agent heartbeat received yet. Paste the one-line script below into Winbox New Terminal and test again in a few seconds.',
    });
  };

  // Main MikroCore_CloudAgent one-line connection script (kept strictly untouched)
  const connectorScript = generateOneLineConnector({
    osVersion,
    tenantUuid: user.tenantUuid,
    routerId: activeRouter.id,
    apiUser,
    apiPassword,
    enableCloudDdns,
    port,
  });

  // Complete Tenant-Isolated L2TP VPN Script (MikroCore_VPN + v6/v7 return-path MikroCore_VPN_RT + TR-069 Option 43)
  const safeRtrPass = vpnPass || 'MikroCoreVpn2026';
  const vpnConnectScript = buildTenantL2tpClientEnableCommand({
    osVersion,
    routerUser: vpnIdentity.routerUser,
    vpnPass: safeRtrPass,
    serverIp: VPN_VPS_SERVER_IP,
  });
  const vpnDisconnectScript = buildTenantL2tpClientDisableCommand();

  const handleVpnAction = async (action: 'connect' | 'disconnect') => {
    if (readOnly || vpnBusy !== null) return;
    const reqId = ++vpnReqIdRef.current;
    const reqRouterId = activeRouter.id;
    const cmd = action === 'connect' ? vpnConnectScript : vpnDisconnectScript;
    setVpnBusy(action);
    setVpnNotice(null);

    if (mode === 'sandbox') {
      setVpnBusy(null);
      setVpnNotice({
        ok: true,
        text:
          action === 'connect'
            ? lang === 'ar'
              ? 'وضع المحاكاة: سكربت ربط نفق MikroCore-VPN (v6/v7 + TR-069) جاهز — انتقل للوضع الحي للتنفيذ الفوري.'
              : 'Sandbox mode: single-line MikroCore-VPN script (v6/v7 + TR-069) ready.'
            : lang === 'ar'
            ? 'وضع المحاكاة: سيتم إزالة عناصر MikroCore_VPN فقط دون المساس بأي إعدادات أخرى.'
            : 'Sandbox mode: Disconnect VPN removes ONLY MikroCore_VPN items safely.',
      });
      return;
    }

    const res = await cloudSendRouterCommand(user.tenantUuid, reqRouterId, cmd);
    if (reqId !== vpnReqIdRef.current || reqRouterId !== activeRouterIdRef.current) {
      return;
    }
    setVpnBusy(null);

    if (res.ok) {
      setVpnNotice({
        ok: true,
        text:
          action === 'connect'
            ? lang === 'ar'
              ? 'تم إرسال أمر ربط MikroCore-VPN بنجاح — سيتصل النفق خلال ثوانٍ مع تفعيل v6/v7 وفتح الصحون و TR-069 ✅'
              : 'MikroCore-VPN single-line command sent via cloudSendRouterCommand — connects in seconds (v6/v7 + MSS + TR-069) ✅'
            : lang === 'ar'
            ? 'تم إرسال أمر فصل وإلغاء ربط MikroCore-VPN بنجاح ✅'
            : 'Disconnect VPN single-line cleanup command sent via cloudSendRouterCommand ✅',
      });
    } else {
      setVpnNotice({
        ok: false,
        text: res.error || (lang === 'ar' ? 'تعذر إرسال الأمر للراوتر.' : 'Failed to dispatch command to router.'),
      });
    }
  };

  return (
    <div className="space-y-6">
      {/* Header + Tenant Isolation Banner */}
      <div className="noc-glass rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2.5">
            <Server className="h-5 w-5 text-cyan-400" />
            <span>
              {lang === 'ar'
                ? 'ربط السيرفر والعزل متعدد المستأجرين'
                : 'Server Connection & Multi-Tenant Isolation'}
            </span>
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            {lang === 'ar'
              ? 'اربط راوتر MikroTik عبر IP محلي (ستارلينك)، IP ثابت، أو MikroTik Cloud DDNS مع تمرير آمن عبر الجسر السحابي.'
              : 'Connect MikroTik via Local Starlink IP, Static Public IP, or Cloud DDNS routed securely through the Cloud Bridge.'}
          </p>
        </div>

        <div className="flex items-center gap-3 rounded-xl border border-cyan-500/30 bg-[#050A18]/80 px-4 py-2.5">
          <Shield className="h-4 w-4 text-emerald-400 shrink-0" />
          <div className="min-w-0">
            <p className="text-[10px] font-semibold text-slate-400">
              {lang === 'ar' ? 'معرّف العزل الخاص بك (Tenant UUID)' : 'Your Isolated Tenant UUID'}
            </p>
            <p className="truncate font-mono text-xs font-bold text-cyan-300" dir="ltr">
              {user.tenantUuid}
            </p>
          </div>
          <button
            type="button"
            onClick={handleCopyUuid}
            className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-200 hover:border-cyan-400 cursor-pointer"
            aria-label="Copy Tenant UUID"
          >
            {copiedUuid ? (
              <Check className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Saved Routers Strip */}
      <div className="flex flex-wrap items-center gap-2.5">
        {routers.map((r) => {
          const isSelected = r.id === activeRouter.id;
          return (
            <div
              key={r.id}
              className={`flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
                isSelected
                  ? 'border-cyan-400/60 bg-cyan-500/15 text-white'
                  : 'border-slate-800 bg-[#0B142B]/70 text-slate-300 hover:border-cyan-500/30'
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  onSelectRouter(r.id);
                  syncFormToRouter(r);
                }}
                className="flex items-center gap-2 cursor-pointer"
              >
                <Router className="h-3.5 w-3.5 text-cyan-400" />
                <span>{r.name}</span>
                <span className="font-mono text-[11px] text-slate-400" dir="ltr">
                  ({r.host})
                </span>
              </button>
              {routers.length > 1 && (
                <button
                  type="button"
                  onClick={() => handleDeleteRouter(r.id)}
                  className="text-slate-500 hover:text-rose-400 cursor-pointer"
                  aria-label={`Remove ${r.name}`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          );
        })}

        <button
          type="button"
          onClick={handleAddNewRouter}
          className="flex items-center gap-1.5 rounded-xl border border-dashed border-cyan-500/40 px-3.5 py-2 text-xs font-bold text-cyan-300 hover:bg-cyan-500/10 cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>
            {lang === 'ar' ? 'إضافة راوتر' : 'Add Router'} ({routers.length}/{user.maxRouters})
          </span>
        </button>
      </div>

      {/* Connection Form */}
      <form onSubmit={handleSaveCurrent} className="noc-glass rounded-2xl p-5 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-300">
              {lang === 'ar' ? 'اسم السيرفر' : 'Router Name'}
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-[#050A18]/85 px-3.5 py-2.5 text-xs text-white outline-none focus:border-cyan-400"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-300">
              {lang === 'ar' ? 'موديل الجهاز' : 'Hardware Model'}
            </label>
            <input
              type="text"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              dir="ltr"
              className="w-full rounded-xl border border-slate-700 bg-[#050A18]/85 px-3.5 py-2.5 text-xs text-white font-mono outline-none focus:border-cyan-400"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-300">
              {lang === 'ar' ? 'إصدار النظام' : 'RouterOS Version'}
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(['v7', 'v6'] as RouterOSVersion[]).map((ver) => (
                <button
                  key={ver}
                  type="button"
                  onClick={() => {
                    setOsVersion(ver);
                    setPort(ver === 'v7' ? 80 : 8728);
                  }}
                  className={`rounded-xl border py-2.5 text-xs font-bold transition cursor-pointer ${
                    osVersion === ver
                      ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                      : 'border-slate-700 bg-[#050A18]/70 text-slate-400 hover:text-white'
                  }`}
                >
                  RouterOS {ver.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-300">
              {lang === 'ar' ? 'طريقة الربط' : 'Connection Method'}
            </label>
            <select
              value={connectionMethod}
              onChange={(e) => {
                const val = e.target.value as ConnectionMethod;
                setConnectionMethod(val);
                setEnableCloudDdns(val === 'cloud_ddns');
              }}
              className="w-full rounded-xl border border-slate-700 bg-[#050A18]/85 px-3.5 py-2.5 text-xs text-white outline-none focus:border-cyan-400"
            >
              <option value="local_ip">
                {lang === 'ar' ? 'IP محلي / ستارلينك (LAN)' : 'Local IP / Starlink LAN'}
              </option>
              <option value="static_ip">
                {lang === 'ar' ? 'IP عام ثابت (Static Public)' : 'Static Public IP'}
              </option>
              <option value="cloud_ddns">
                {lang === 'ar' ? 'سحابة مايكروتك (Cloud DDNS)' : 'MikroTik Cloud DDNS'}
              </option>
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-300">
              {connectionMethod === 'cloud_ddns'
                ? lang === 'ar'
                  ? 'نطاق Cloud DDNS'
                  : 'Cloud DDNS Hostname'
                : lang === 'ar'
                ? 'عنوان IP السيرفر'
                : 'Router IP / Host'}
            </label>
            <input
              type="text"
              value={host}
              onChange={(e) => setHost(e.target.value)}
              placeholder={
                connectionMethod === 'cloud_ddns' ? 'xxxxxx.sn.mynetname.net' : '192.168.88.1'
              }
              dir="ltr"
              className="w-full rounded-xl border border-slate-700 bg-[#050A18]/85 px-3.5 py-2.5 text-xs text-white font-mono outline-none focus:border-cyan-400"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-300">
              {lang === 'ar' ? 'منفذ API / REST' : 'API / REST Port'}
            </label>
            <input
              type="number"
              value={port}
              onChange={(e) => setPort(Number(e.target.value))}
              dir="ltr"
              className="w-full rounded-xl border border-slate-700 bg-[#050A18]/85 px-3.5 py-2.5 text-xs text-white font-mono tabular-nums outline-none focus:border-cyan-400"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-300">
              {lang === 'ar' ? 'مستخدم API المعزول' : 'Isolated API Username'}
            </label>
            <input
              type="text"
              value={apiUser}
              onChange={(e) => setApiUser(e.target.value)}
              dir="ltr"
              className="w-full rounded-xl border border-slate-700 bg-[#050A18]/85 px-3.5 py-2.5 text-xs text-white font-mono outline-none focus:border-cyan-400"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-300">
              {lang === 'ar' ? 'كلمة مرور API' : 'API Password'}
            </label>
            <input
              type="password"
              value={apiPassword}
              onChange={(e) => setApiPassword(e.target.value)}
              dir="ltr"
              className="w-full rounded-xl border border-slate-700 bg-[#050A18]/85 px-3.5 py-2.5 text-xs text-white font-mono outline-none focus:border-cyan-400"
            />
          </div>
        </div>

        {testResult && (
          <div
            className={`rounded-xl border px-4 py-3 text-xs ${
              testResult.ok
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                : 'border-amber-500/40 bg-amber-500/10 text-amber-200'
            }`}
          >
            <p className="font-bold">{testResult.message}</p>
            {testResult.boardInfo && (
              <p className="mt-1 font-mono text-[11px] opacity-90" dir="ltr">
                {testResult.boardInfo}
              </p>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-cyan-200/90">
            <Globe className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
            <span>
              {lang === 'ar'
                ? 'وكيل الربط السحابي (RouterOS v6 & v7) — يعمل فوراً خلف CGNAT وستارلينك بدون Public IP أو فتح بورتات'
                : 'Universal Cloud Agent (RouterOS v6 & v7) — works behind CGNAT / Starlink with zero open ports'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={testing}
              onClick={handleTestConnection}
              className="flex items-center gap-2 rounded-xl border border-emerald-400/45 bg-emerald-500/15 px-4 py-2.5 text-xs font-bold text-emerald-200 transition hover:bg-emerald-500/25 cursor-pointer disabled:opacity-60"
            >
              <Wifi className="h-4 w-4" />
              <span>
                {testing
                  ? lang === 'ar'
                    ? 'جارٍ الفحص...'
                    : 'Testing...'
                  : lang === 'ar'
                  ? 'فحص الاتصال المباشر'
                  : 'Test Live Connection'}
              </span>
            </button>

            <button
              type="submit"
              className="rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-400 px-5 py-2.5 text-xs font-bold text-slate-950 transition hover:brightness-110 cursor-pointer"
            >
              {lang === 'ar' ? 'حفظ إعدادات السيرفر' : 'Save Server Profile'}
            </button>
          </div>
        </div>
      </form>

      {/* Personalized One-Line Connector Script (MikroCore_CloudAgent) */}
      <CodeTerminalBox
        title={
          lang === 'ar'
            ? 'سكربت الربط أحادي السطر (MikroCore_CloudAgent — الصقه في New Terminal داخل Winbox)'
            : 'MikroCore_CloudAgent Connector Script (Paste in Winbox New Terminal)'
        }
        code={connectorScript}
        filename={`connector_${activeRouter.name}.rsc`}
        lang={lang}
        mode={mode}
        activeRouter={{ ...activeRouter, osVersion, host, port, apiUser, apiPassword }}
        onSaveToVault={onSaveToVault}
        showRestApply={false}
      />

      {/* Complete Tenant-Isolated L2TP VPN Script (MikroCore_VPN + v6/v7 Return-Path + TR-069 Option 43) */}
      <div className="noc-glass rounded-2xl p-5 space-y-4 border border-cyan-500/25">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <KeyRound className="h-4.5 w-4.5 text-cyan-400 shrink-0" />
              <span>
                {lang === 'ar'
                  ? 'نفق L2TP VPN المعزول للمستأجر (MikroCore_VPN) + التسجيل التلقائي لـ TR-069'
                  : 'Tenant-Isolated L2TP VPN (MikroCore_VPN) & TR-069 Auto-Enroll'}
              </span>
            </h3>
            <p className="mt-1 text-xs text-slate-400 leading-relaxed">
              {lang === 'ar'
                ? 'ينشئ نفق MikroCore-VPN مع تجاوز FastTrack، وتوجيه عودة كامل (MikroCore_VPN_RT + MikroCore_VPN_Conn)، وضبط TCP MSS=1360 لفتح صحون Ubiquiti وراوترات المشتركين بسرعة فائقة لـ RouterOS v6 و v7 دون المساس ببوابات الإنترنت، مع تفعيل DHCP Option 43 للانضمام التلقائي لـ TR-069 ACS.'
                : 'Configures MikroCore-VPN with FastTrack bypass, full v6/v7 return-path policy routing (MikroCore_VPN_RT + MikroCore_VPN_Conn), and TCP MSS=1360 clamping for instant zero-fragmentation Ubiquiti/MikroTik/CPE access, plus safe TR-069 DHCP Option 43 auto-enrollment.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              data-testid="vpn-live-status-badge"
              className={`relative inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-extrabold ${
                isVpnInterfaceConnected
                  ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300'
                  : 'border-rose-400/45 bg-rose-500/12 text-rose-300'
              }`}
            >
              <span className="relative flex h-2.5 w-2.5 shrink-0">
                {isVpnInterfaceConnected && (
                  <span className="vpn-radar-ring absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                )}
                <span
                  className={`relative inline-flex h-2.5 w-2.5 rounded-full ${
                    isVpnInterfaceConnected ? 'bg-emerald-500' : 'bg-rose-500'
                  }`}
                />
              </span>
              <span>
                {isVpnInterfaceConnected
                  ? lang === 'ar'
                    ? 'متصل بالـ VPN 🟢'
                    : 'VPN Connected 🟢'
                  : lang === 'ar'
                  ? 'غير متصل 🔴'
                  : 'Disconnected 🔴'}
              </span>
            </span>

            <span className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 font-mono text-[11px] font-bold text-cyan-300" dir="ltr">
              RouterOS {osVersion.toUpperCase()} · {vpnIdentity.routerUser}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-xl border border-slate-800 bg-[#050A18]/85 p-3">
            <p className="text-[10px] text-slate-400">
              {lang === 'ar' ? 'خادم VPN السحابي (VPS)' : 'Cloud VPN Server'}
            </p>
            <p className="mt-1 font-mono text-xs font-bold text-cyan-300 tabular-nums" dir="ltr">
              {VPN_VPS_SERVER_IP}
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#050A18]/85 p-3">
            <p className="text-[10px] text-slate-400">
              {lang === 'ar' ? 'مستخدم الراوتر المعزول' : 'Isolated Router User'}
            </p>
            <p className="mt-1 font-mono text-xs font-bold text-white" dir="ltr">
              {vpnIdentity.routerUser}
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#050A18]/85 p-3">
            <p className="text-[10px] text-slate-400">
              {lang === 'ar' ? 'كلمة مرور النفق (vpnPass)' : 'Tunnel Password (vpnPass)'}
            </p>
            <p className="mt-1 font-mono text-xs font-bold text-emerald-300 truncate" dir="ltr">
              {safeRtrPass}
            </p>
          </div>
        </div>

        {vpnNotice && (
          <div
            className={`rounded-xl border px-4 py-2.5 text-xs font-semibold ${
              vpnNotice.ok
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                : 'border-rose-500/40 bg-rose-500/10 text-rose-200'
            }`}
          >
            {vpnNotice.text}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={vpnBusy !== null}
            onClick={() => void handleVpnAction('connect')}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-400 px-4 py-2.5 text-xs font-extrabold text-slate-950 hover:brightness-110 disabled:opacity-60 cursor-pointer"
          >
            <Play className="h-3.5 w-3.5" />
            <span>
              {vpnBusy === 'connect'
                ? lang === 'ar'
                  ? 'جارٍ إرسال أمر ربط VPN...'
                  : 'Sending Connect VPN...'
                : lang === 'ar'
                ? 'ربط VPN 🚀'
                : 'Connect VPN 🚀'}
            </span>
          </button>

          <button
            type="button"
            disabled={vpnBusy !== null}
            onClick={() => void handleVpnAction('disconnect')}
            className="inline-flex items-center gap-2 rounded-xl border border-rose-500/45 bg-rose-500/15 px-4 py-2.5 text-xs font-extrabold text-rose-200 hover:bg-rose-500/25 disabled:opacity-60 cursor-pointer"
          >
            <Unplug className="h-3.5 w-3.5" />
            <span>
              {vpnBusy === 'disconnect'
                ? lang === 'ar'
                  ? 'جارٍ إرسال أمر فصل VPN...'
                  : 'Sending Disconnect VPN...'
                : lang === 'ar'
                ? 'فصل VPN 🔌'
                : 'Disconnect VPN 🔌'}
            </span>
          </button>
        </div>

        <CodeTerminalBox
          title={
            lang === 'ar'
              ? `سكربت MikroCore_VPN الكامل (RouterOS ${osVersion.toUpperCase()} + Return-Path + TR-069)`
              : `Complete MikroCore_VPN Script (RouterOS ${osVersion.toUpperCase()} + Return-Path + TR-069)`
          }
          code={vpnConnectScript}
          filename={`mikrocore_vpn_${activeRouter.name}.rsc`}
          lang={lang}
          mode={mode}
          activeRouter={{ ...activeRouter, osVersion, host, port, apiUser, apiPassword }}
          tenantUuid={user.tenantUuid}
          onSaveToVault={onSaveToVault}
        />
      </div>
    </div>
  );
};
