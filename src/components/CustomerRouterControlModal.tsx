import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  ExternalLink,
  Globe,
  Loader2,
  RefreshCw,
  RotateCcw,
  Router,
  ShieldCheck,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import { Language } from '../types/mikrocore';
import {
  ACS_API_BASE_URL,
  ACS_CWMP_URL,
  CustomerRouterTarget,
  NormalizedAcsDevice,
  acsFetchDevices,
  acsPostDeviceTask,
  buildAcsEnableRemoteAccessTask,
  buildAcsRebootTask,
  buildAcsWifiUpdateTask,
  matchAcsDevice,
} from '../utils/acsTr069';
import {
  buildCpeProxyUrl,
  cloudSendRouterCommand,
  ensureCpeProxyNatRuleOnce,
  openUrlInNewTab,
} from '../utils/firebaseCloud';

interface CustomerRouterControlModalProps {
  isOpen: boolean;
  onClose: () => void;
  lang: Language;
  tenantUuid: string;
  routerId: string;
  target: CustomerRouterTarget | null;
}

export const CustomerRouterControlModal: React.FC<CustomerRouterControlModalProps> = ({
  isOpen,
  onClose,
  lang,
  tenantUuid,
  routerId,
  target,
}) => {
  const isAr = lang === 'ar';

  const [loadingAcs, setLoadingAcs] = useState(false);
  const [acsError, setAcsError] = useState<string | null>(null);
  const [mixedContentBlocked, setMixedContentBlocked] = useState(false);
  const [matchedDevice, setMatchedDevice] = useState<NormalizedAcsDevice | null>(null);
  const [allDevicesCount, setAllDevicesCount] = useState(0);

  const [enrollStatus, setEnrollStatus] = useState<'idle' | 'syncing' | 'ready' | 'error'>('idle');
  const [wifiSsid, setWifiSsid] = useState('');
  const [wifiPassword, setWifiPassword] = useState('');
  const [busyAction, setBusyAction] = useState<'wifi' | 'web' | 'reboot' | null>(null);
  const [confirmReboot, setConfirmReboot] = useState(false);
  const [showClients, setShowClients] = useState(false);
  const [actionNotice, setActionNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const effectiveIp = useMemo(() => {
    const tIp = (target?.ip || '').trim();
    if (tIp) return tIp;
    return matchedDevice?.wanIp || '';
  }, [target?.ip, matchedDevice?.wanIp]);

  const directProxyUrl = useMemo(
    () => buildCpeProxyUrl(tenantUuid, effectiveIp),
    [tenantUuid, effectiveIp]
  );

  const syncAcsAndEnroll = useCallback(async () => {
    if (!target) return;
    setLoadingAcs(true);
    setAcsError(null);
    setMixedContentBlocked(false);

    // 1. Idempotent one-time MikroTik enrollment (DHCP Option 43 + NAT Masquerade) via cloudSendRouterCommand
    setEnrollStatus('syncing');
    const enrollPromise = ensureCpeProxyNatRuleOnce(tenantUuid, routerId, {
      waitMs: 0,
      commandSender: cloudSendRouterCommand,
    });

    // 2. Query GenieACS devices & match by IP / MAC / Username
    const [enrollRes, acsRes] = await Promise.all([enrollPromise, acsFetchDevices()]);

    setEnrollStatus(enrollRes.ok ? 'ready' : 'error');

    if (!acsRes.ok) {
      setMatchedDevice(null);
      setAllDevicesCount(0);
      setMixedContentBlocked(Boolean(acsRes.mixedContentBlocked));
      setAcsError(acsRes.error || 'ACS unreachable');
      setLoadingAcs(false);
      return;
    }

    setAllDevicesCount(acsRes.devices.length);
    const match = matchAcsDevice(acsRes.devices, target);
    setMatchedDevice(match);
    setWifiSsid(match?.ssid || '');
    setLoadingAcs(false);
  }, [target, tenantUuid, routerId]);

  useEffect(() => {
    if (!isOpen || !target) return;
    setMatchedDevice(null);
    setAcsError(null);
    setMixedContentBlocked(false);
    setActionNotice(null);
    setConfirmReboot(false);
    setShowClients(false);
    setWifiSsid('');
    setWifiPassword('');
    void syncAcsAndEnroll();
  }, [isOpen, target, syncAcsAndEnroll]);

  if (!isOpen || !target) return null;

  const handleUpdateWifi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!matchedDevice) return;
    const cleanSsid = wifiSsid.trim();
    const cleanPass = wifiPassword.trim();
    if (!cleanSsid) {
      setActionNotice({
        ok: false,
        text: isAr ? 'أدخل اسم شبكة Wi-Fi الجديد أولاً' : 'Please enter the new Wi-Fi SSID',
      });
      return;
    }
    if (cleanPass.length < 8) {
      setActionNotice({
        ok: false,
        text: isAr
          ? 'كلمة مرور Wi-Fi يجب أن تكون 8 أحرف على الأقل'
          : 'Wi-Fi password must be at least 8 characters',
      });
      return;
    }

    setBusyAction('wifi');
    setActionNotice(null);
    const task = buildAcsWifiUpdateTask(matchedDevice, cleanSsid, cleanPass);
    const res = await acsPostDeviceTask(matchedDevice.deviceId, task);
    setBusyAction(null);

    if (res.ok) {
      setActionNotice({
        ok: true,
        text: isAr
          ? `تم إرسال تحديث Wi-Fi (${cleanSsid}) بنجاح عبر TR-069 ✅`
          : `Wi-Fi settings (${cleanSsid}) pushed via TR-069 ✅`,
      });
      setMatchedDevice((prev) => (prev ? { ...prev, ssid: cleanSsid } : prev));
    } else {
      setActionNotice({
        ok: false,
        text: res.mixedContentBlocked
          ? isAr
            ? 'حظر المتصفح إرسال أمر HTTP من صفحة HTTPS — فعّل "المحتوى غير الآمن" من إعدادات الموقع أو استخدم الفتح المباشر أعلاه.'
            : 'Browser blocked HTTP task from HTTPS — allow Insecure Content in Site Settings or use Direct Web Access above.'
          : isAr
          ? `تعذر تحديث Wi-Fi عبر TR-069: ${res.error || 'خطأ'}`
          : `TR-069 Wi-Fi update failed: ${res.error || 'Error'}`,
      });
    }
  };

  const handleEnableRemoteWebAndOpen = async () => {
    if (!matchedDevice) return;
    setBusyAction('web');
    setActionNotice(null);
    const task = buildAcsEnableRemoteAccessTask(matchedDevice);
    const res = await acsPostDeviceTask(matchedDevice.deviceId, task);

    if (!res.ok) {
      setBusyAction(null);
      setActionNotice({
        ok: false,
        text: res.mixedContentBlocked
          ? isAr
            ? 'حظر المتصفح إرسال أمر HTTP من صفحة HTTPS — فعّل "المحتوى غير الآمن" من إعدادات الموقع أو افتح رابط الويب المباشر أعلاه.'
            : 'Browser blocked HTTP task from HTTPS — allow Insecure Content in Site Settings or open Direct Web Access above.'
          : isAr
          ? `تعذر تفعيل الإدارة عن بعد عبر TR-069: ${res.error || 'خطأ'}`
          : `Failed to enable Remote Web Access via TR-069: ${res.error || 'Error'}`,
      });
      return;
    }

    setActionNotice({
      ok: true,
      text: isAr
        ? 'تم تفعيل الإدارة عن بعد عبر TR-069، جاري فتح صفحة الراوتر...'
        : 'Remote Web Management enabled via TR-069, opening full UI...',
    });

    await new Promise((resolve) => setTimeout(resolve, 2500));
    setBusyAction(null);
    if (directProxyUrl) {
      openUrlInNewTab(directProxyUrl);
    }
  };

  const handleRemoteReboot = async () => {
    if (!matchedDevice) return;
    if (!confirmReboot) {
      setConfirmReboot(true);
      return;
    }
    setBusyAction('reboot');
    setConfirmReboot(false);
    setActionNotice(null);
    const res = await acsPostDeviceTask(matchedDevice.deviceId, buildAcsRebootTask());
    setBusyAction(null);

    if (res.ok) {
      setActionNotice({
        ok: true,
        text: isAr
          ? 'تم إرسال أمر إعادة تشغيل راوتر المشترك عبر TR-069 🔄'
          : 'Remote Reboot task sent via TR-069 🔄',
      });
    } else {
      setActionNotice({
        ok: false,
        text: res.mixedContentBlocked
          ? isAr
            ? 'حظر المتصفح إرسال أمر HTTP من صفحة HTTPS — فعّل "المحتوى غير الآمن" من إعدادات الموقع.'
            : 'Browser blocked HTTP task from HTTPS — allow Insecure Content in Site Settings.'
          : isAr
          ? `فشل إرسال أمر إعادة التشغيل: ${res.error || 'خطأ'}`
          : `Remote Reboot failed: ${res.error || 'Error'}`,
      });
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label={
        isAr
          ? 'التحكم عن بعد براوتر المشترك (TR-069 & Web)'
          : 'Customer Router Remote Control (TR-069 & Web)'
      }
    >
      <div className="noc-glass bg-white dark:bg-slate-900 w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-800/80 px-5 py-4">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Router className="h-5 w-5 text-sky-400 shrink-0" />
              <h3 className="text-base font-extrabold text-white truncate">
                {isAr
                  ? 'التحكم الذكي براوتر المشترك (TR-069 & Web)'
                  : 'Customer Router Remote Control (TR-069 & Web)'}
              </h3>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-slate-300" dir="ltr">
              <span className="rounded-md border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-sky-300 font-bold">
                {target.displayName}
              </span>
              {effectiveIp && (
                <span className="rounded-md border border-slate-700 bg-slate-900/70 px-2 py-0.5">
                  IP: {effectiveIp}
                </span>
              )}
              {target.mac && (
                <span className="rounded-md border border-slate-700 bg-slate-900/70 px-2 py-0.5">
                  MAC: {target.mac}
                </span>
              )}
              {target.username && (
                <span className="rounded-md border border-slate-700 bg-slate-900/70 px-2 py-0.5">
                  User: {target.username}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void syncAcsAndEnroll()}
              disabled={loadingAcs}
              title={isAr ? 'تحديث بيانات TR-069' : 'Refresh TR-069 Status'}
              className="rounded-xl border border-slate-700 bg-slate-900/80 p-2 text-slate-300 hover:border-sky-400/50 hover:text-sky-300 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${loadingAcs ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="rounded-xl border border-slate-700 bg-slate-900/80 p-2 text-slate-300 hover:border-rose-400/50 hover:text-rose-300 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 overflow-y-auto">
          {/* MikroTik Auto-ACS Option 43 + NAT Status */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800/80 bg-[#050A18]/60 px-3.5 py-2.5 text-xs">
            <div className="flex items-center gap-2">
              <ShieldCheck
                className={`h-4 w-4 shrink-0 ${
                  enrollStatus === 'ready'
                    ? 'text-emerald-400'
                    : enrollStatus === 'error'
                    ? 'text-amber-400'
                    : 'text-sky-400'
                }`}
              />
              <span className="text-slate-300">
                {enrollStatus === 'syncing'
                  ? isAr
                    ? 'جاري تفعيل DHCP Option 43 (ACS) وقاعدة NAT على الميكروتك...'
                    : 'Syncing MikroTik DHCP Option 43 (ACS) & NAT rule...'
                  : enrollStatus === 'ready'
                  ? isAr
                    ? 'الميكروتك جاهز: DHCP Option 43 (ACS) + NAT Masquerade مفعّلان'
                    : 'MikroTik Ready: DHCP Option 43 (ACS) & NAT Masquerade active'
                  : isAr
                  ? 'تعذر الوصول الفوري للراوتر السحابي (متاح فتح الويب المباشر)'
                  : 'Cloud Agent offline — Direct Proxy & cached ACS remain available'}
              </span>
            </div>
            <span className="font-mono text-[10px] text-sky-300" dir="ltr">
              ACS: {ACS_CWMP_URL}
            </span>
          </div>

          {actionNotice && (
            <div
              className={`rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
                actionNotice.ok
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                  : 'border-rose-500/40 bg-rose-500/15 text-rose-200'
              }`}
            >
              {actionNotice.text}
            </div>
          )}

          {/* Direct Web Launcher (always accessible) */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-500/30 bg-sky-500/10 p-3.5">
            <div className="space-y-0.5 min-w-0">
              <p className="text-xs font-extrabold text-sky-200">
                {isAr ? 'الوصول المباشر لصفحة الراوتر (CPE Web Proxy)' : 'Direct CPE Web Access'}
              </p>
              <p className="font-mono text-[11px] text-slate-300 truncate" dir="ltr">
                {directProxyUrl || (isAr ? 'لا يوجد IP متاح لهذا المشترك حالياً' : 'No active IP for direct proxy')}
              </p>
            </div>
            {directProxyUrl ? (
              <a
                href={directProxyUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-sky-400 transition shrink-0"
              >
                <Globe className="h-3.5 w-3.5" />
                <span>{isAr ? 'فتح صفحة الويب مباشرة 🌐' : 'Open Direct Web Page 🌐'}</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            ) : (
              <span className="rounded-xl border border-slate-700 px-3 py-2 text-[11px] text-slate-400">
                {isAr ? 'يتطلب عنوان IP' : 'Requires IP'}
              </span>
            )}
          </div>

          {/* TR-069 Device Panel */}
          {loadingAcs ? (
            <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-slate-800/80 bg-[#050A18]/55 py-10 text-xs text-slate-300">
              <Loader2 className="h-6 w-6 animate-spin text-sky-400" />
              <span>
                {isAr
                  ? 'جاري البحث عن راوتر المشترك في سيرفر TR-069 ACS...'
                  : 'Querying TR-069 ACS server for customer router...'}
              </span>
            </div>
          ) : matchedDevice ? (
            <div className="space-y-4">
              {/* Device Info Grid */}
              <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                    <span className="text-xs font-extrabold text-emerald-300">
                      {isAr ? 'متصل بنظام TR-069 ACS السحابي' : 'Enrolled & Matched in TR-069 ACS'}
                    </span>
                    <span className="rounded-md border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] text-emerald-200">
                      {matchedDevice.dataModel}
                    </span>
                  </div>
                  <span className="font-mono text-[11px] text-slate-400 truncate max-w-[240px]" dir="ltr">
                    ID: {matchedDevice.deviceId}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                  <div className="rounded-xl border border-slate-800/80 bg-[#050A18]/70 p-2.5">
                    <p className="text-[10px] text-slate-400">
                      {isAr ? 'الشركة والموديل' : 'Vendor & Model'}
                    </p>
                    <p className="font-bold text-white truncate mt-0.5">
                      {matchedDevice.vendor} {matchedDevice.model}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-800/80 bg-[#050A18]/70 p-2.5">
                    <p className="text-[10px] text-slate-400 flex items-center gap-1">
                      <Cpu className="h-3 w-3" /> {isAr ? 'البرنامج الثابت' : 'Firmware'}
                    </p>
                    <p className="font-mono font-bold text-sky-300 truncate mt-0.5" dir="ltr">
                      {matchedDevice.firmware}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-800/80 bg-[#050A18]/70 p-2.5">
                    <p className="text-[10px] text-slate-400">{isAr ? 'مدة التشغيل' : 'Uptime'}</p>
                    <p className="font-mono font-bold text-emerald-300 mt-0.5" dir="ltr">
                      {matchedDevice.uptimeFormatted}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-800/80 bg-[#050A18]/70 p-2.5">
                    <p className="text-[10px] text-slate-400">WAN IP</p>
                    <p className="font-mono font-bold text-cyan-300 truncate mt-0.5" dir="ltr">
                      {matchedDevice.wanIp || effectiveIp || '—'}
                    </p>
                  </div>
                </div>

                {/* Connected Wi-Fi Clients Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800/80 bg-[#050A18]/60 px-3 py-2 text-xs">
                  <div className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-indigo-400" />
                    <span className="font-bold text-slate-200">
                      {isAr ? 'أجهزة Wi-Fi المتصلة:' : 'Connected Wi-Fi Clients:'}{' '}
                      <span className="font-mono text-indigo-300">
                        {matchedDevice.wifiClientsCount}
                      </span>
                    </span>
                    {matchedDevice.ssid && (
                      <span className="font-mono text-[11px] text-slate-400" dir="ltr">
                        · SSID: {matchedDevice.ssid}
                      </span>
                    )}
                  </div>
                  {matchedDevice.wifiClients.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowClients((v) => !v)}
                      className="text-[11px] font-bold text-sky-300 hover:underline cursor-pointer"
                    >
                      {showClients
                        ? isAr
                          ? 'إخفاء القائمة'
                          : 'Hide list'
                        : isAr
                        ? 'عرض الأجهزة المتصلة'
                        : 'View clients'}
                    </button>
                  )}
                </div>

                {showClients && matchedDevice.wifiClients.length > 0 && (
                  <div className="rounded-xl border border-slate-800 bg-[#050A18]/80 divide-y divide-slate-800/70 max-h-40 overflow-y-auto text-[11px]">
                    {matchedDevice.wifiClients.map((cl, idx) => (
                      <div
                        key={`${cl.macAddress}_${idx}`}
                        className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5"
                      >
                        <span className="font-semibold text-white">{cl.hostName}</span>
                        <span className="font-mono text-slate-300" dir="ltr">
                          {cl.ipAddress} · {cl.macAddress}
                          {cl.signalDbm ? ` · ${cl.signalDbm} dBm` : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 1-Click TR-069 Cloud Actions */}
              <div className="space-y-3">
                {/* Action 1: Change Wi-Fi Name & Password */}
                <form
                  onSubmit={(e) => void handleUpdateWifi(e)}
                  className="rounded-2xl border border-indigo-500/30 bg-indigo-500/5 p-4 space-y-3"
                >
                  <div className="flex items-center gap-2 text-xs font-extrabold text-indigo-300">
                    <Wifi className="h-4 w-4" />
                    <span>
                      {isAr
                        ? '1. تغيير اسم وكلمة سر الواي فاي مباشرة (TR-069) 📶'
                        : '1. Change Wi-Fi Name & Password 📶'}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      value={wifiSsid}
                      onChange={(e) => setWifiSsid(e.target.value)}
                      placeholder={isAr ? 'اسم الشبكة الجديد (SSID)' : 'New Wi-Fi SSID'}
                      className="rounded-xl border border-slate-700 bg-[#050A18]/85 px-3 py-2 text-xs text-white outline-none focus:border-indigo-400"
                    />
                    <input
                      type="text"
                      value={wifiPassword}
                      onChange={(e) => setWifiPassword(e.target.value)}
                      placeholder={
                        isAr ? 'كلمة المرور الجديدة (8+ أحرف)' : 'New Wi-Fi Password (8+ chars)'
                      }
                      className="rounded-xl border border-slate-700 bg-[#050A18]/85 px-3 py-2 text-xs font-mono text-white outline-none focus:border-indigo-400"
                      dir="ltr"
                    />
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={busyAction !== null}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-500 px-4 py-2 text-xs font-extrabold text-white hover:bg-indigo-400 disabled:opacity-50 cursor-pointer"
                    >
                      {busyAction === 'wifi' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Wifi className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {isAr ? 'تطبيق إعدادات Wi-Fi عن بعد 📶' : 'Push Wi-Fi via TR-069 📶'}
                      </span>
                    </button>
                  </div>
                </form>

                {/* Action 2 & Action 3 Buttons */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    disabled={busyAction !== null || !directProxyUrl}
                    onClick={() => void handleEnableRemoteWebAndOpen()}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-sky-500/40 bg-sky-500/15 px-4 py-2.5 text-xs font-extrabold text-sky-200 hover:bg-sky-500/25 disabled:opacity-50 cursor-pointer"
                  >
                    {busyAction === 'web' ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Globe className="h-4 w-4" />
                    )}
                    <span>
                      {isAr
                        ? 'تفعيل الإدارة عن بعد وفتح الصفحة الكاملة 🌐'
                        : 'Enable Remote Web Management & Open Full UI 🌐'}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void handleRemoteReboot()}
                    className={`inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-extrabold disabled:opacity-50 cursor-pointer ${
                      confirmReboot
                        ? 'border-rose-400 bg-rose-500 text-white'
                        : 'border-rose-500/40 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25'
                    }`}
                  >
                    {busyAction === 'reboot' ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <RotateCcw className="h-4 w-4" />
                    )}
                    <span>
                      {confirmReboot
                        ? isAr
                          ? 'تأكيد إعادة تشغيل الراوتر؟'
                          : 'Confirm Remote Reboot?'
                        : isAr
                        ? 'إعادة تشغيل الراوتر عن بعد 🔄'
                        : 'Remote Reboot Router 🔄'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4 space-y-3 text-xs">
              <p className="font-extrabold text-amber-300">
                {mixedContentBlocked
                  ? isAr
                    ? 'حظر المتصفح اتصال HTTP المختلط بخدمة TR-069 ACS (Mixed Content)'
                    : 'Browser Blocked HTTP Mixed Content to TR-069 ACS'
                  : acsError
                  ? isAr
                    ? 'تعذر الوصول الفوري لخدمة TR-069 ACS'
                    : 'Unable to Reach TR-069 ACS Directly'
                  : isAr
                  ? 'لم يتم العثور على هذا الراوتر بعد في سيرفر TR-069 ACS'
                  : 'Router not yet registered in TR-069 ACS'}
              </p>

              {mixedContentBlocked || acsError ? (
                <>
                  <p className="text-slate-300 leading-relaxed">
                    {mixedContentBlocked
                      ? isAr
                        ? 'للسماح بالتحكم المباشر عبر TR-069 من داخل صفحة HTTPS: اضغط أيقونة القفل/الإعدادات بجانب شريط العنوان ← إعدادات الموقع (Site settings) ← المحتوى غير الآمن (Insecure content) ← سماح (Allow)، ثم اضغط تحديث. كما يمكنك فتح الروابط المباشرة أدناه فوراً.'
                        : 'To enable TR-069 ACS queries from this HTTPS page: click the lock/tune icon in the browser address bar → Site settings → Insecure content → Allow, then click Refresh. You can also open the direct links below.'
                      : isAr
                      ? `تفاصيل الاستعلام (${acsError}): تأكد من السماح بالمحتوى غير الآمن (Allow Insecure Content) إذا كنت تتصفح عبر HTTPS، أو استخدم الروابط المباشرة أدناه.`
                      : `ACS query notice (${acsError}): If browsing over HTTPS, allow Insecure Content in Site Settings or use the direct links below.`}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={`${ACS_API_BASE_URL}/devices`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3 py-2 text-[11px] font-bold text-amber-200 hover:bg-amber-500/25 transition"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>
                        {isAr ? 'فتح رابط ACS API مباشرة ↗' : 'Open Direct ACS API Link ↗'}
                      </span>
                    </a>
                    {directProxyUrl && (
                      <a
                        href={directProxyUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-500/15 px-3 py-2 text-[11px] font-bold text-sky-200 hover:bg-sky-500/25 transition"
                      >
                        <Globe className="h-3.5 w-3.5" />
                        <span>
                          {isAr ? 'فتح راوتر المشترك مباشرة 🌐' : 'Open Direct CPE Proxy 🌐'}
                        </span>
                      </a>
                    )}
                  </div>
                </>
              ) : (
                <p className="text-slate-300 leading-relaxed">
                  {isAr
                    ? `تم إرسال أمر DHCP Option 43 (${ACS_CWMP_URL}) إلى الميكروتك (${allDevicesCount} أجهزة مسجلة في ACS حالياً). سيتصل راوتر المشترك تلقائياً عند تجديد DHCP أو إعادة التشغيل.`
                    : `MikroTik DHCP Option 43 (${ACS_CWMP_URL}) has been provisioned (${allDevicesCount} devices currently registered in ACS). Customer routers enroll automatically on DHCP renewal or reboot.`}
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
