import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  PlugZap,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  Unplug,
} from 'lucide-react';
import {
  AppMode,
  Language,
  RadiusSetupState,
  RouterProfile,
  SystemRadiusSettings,
} from '../../../types/mikrocore';
import {
  buildRadiusLinkScript,
  buildRadiusUnlinkScript,
} from '../../../engine/radiusEngine';
import { fetchRouterSerialViaRest } from '../../../engine/networkEngine';
import {
  cloudBindBranchRouterSerialIfUnbound,
  cloudBindRouterSerialIfUnbound,
  cloudFetchBoundRouterSerial,
  cloudFetchBranchBoundRouterSerial,
  cloudFetchRouterSerial,
  cloudSendAndAwaitRouterCommand,
} from '../../../utils/firebaseCloud';
import { CodeTerminalBox } from '../../CodeTerminalBox';

interface RadiusSetupTabProps {
  lang: Language;
  mode: AppMode;
  activeRouter: RouterProfile;
  tenantUuid: string;
  branchContext?: { parentTenantUuid: string; branchId: string };
  radiusSettings: SystemRadiusSettings;
  setup: RadiusSetupState;
  liveTelemetrySerial?: string | null;
  boundSerial?: string | null;
  onBoundSerialDetected?: (serial: string) => void;
  onUpdateSetup: (next: RadiusSetupState) => void;
  onSaveToVault: (name: string, content: string, type: 'rsc' | 'backup') => void;
  readOnly?: boolean;
}

export const RadiusSetupTab: React.FC<RadiusSetupTabProps> = ({
  lang,
  mode,
  activeRouter,
  tenantUuid,
  branchContext,
  radiusSettings,
  setup,
  liveTelemetrySerial,
  boundSerial,
  onBoundSerialDetected,
  onUpdateSetup,
  onSaveToVault,
  readOnly = false,
}) => {
  const [busy, setBusy] = useState<'link' | 'unlink' | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [showCliPreview, setShowCliPreview] = useState(false);
  const [detectedSerial, setDetectedSerial] = useState<string | null>(
    () => boundSerial || setup.boundRouterSerial || liveTelemetrySerial || null
  );

  useEffect(() => {
    const candidate = boundSerial || setup.boundRouterSerial || liveTelemetrySerial || null;
    if (candidate) {
      setDetectedSerial(candidate);
    }
  }, [boundSerial, setup.boundRouterSerial, liveTelemetrySerial]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const res = branchContext
        ? await cloudFetchBranchBoundRouterSerial(
            branchContext.parentTenantUuid,
            branchContext.branchId
          )
        : await cloudFetchBoundRouterSerial(tenantUuid);
      if (cancelled || !res.ok || !res.boundSerial) return;
      setDetectedSerial(res.boundSerial);
      onBoundSerialDetected?.(res.boundSerial);
    })();
    return () => {
      cancelled = true;
    };
  }, [tenantUuid, branchContext?.parentTenantUuid, branchContext?.branchId, onBoundSerialDetected]);

  const linkScript = useMemo(
    () =>
      buildRadiusLinkScript({
        osVersion: activeRouter.osVersion,
        tenantUuid,
        routerId: activeRouter.id,
        serialNumber: detectedSerial || undefined,
        settings: radiusSettings,
        bruteForceShield: setup.bruteForceShield,
        parentTenantUuid: branchContext?.parentTenantUuid,
        branchId: branchContext?.branchId,
      }),
    [
      activeRouter.osVersion,
      activeRouter.id,
      tenantUuid,
      detectedSerial,
      radiusSettings,
      setup.bruteForceShield,
      branchContext?.parentTenantUuid,
      branchContext?.branchId,
    ]
  );

  const unlinkScript = useMemo(() => buildRadiusUnlinkScript(), []);

  const handleLinkRadius = async () => {
    if (readOnly) return;
    setBusy('link');
    setNotice({
      ok: true,
      text:
        lang === 'ar'
          ? `جارٍ قراءة سيريال الراوتر وربط الراديوس السحابي على ${activeRouter.name}...`
          : `Reading router serial & pushing Cloud RADIUS link to ${activeRouter.name}...`,
    });

    if (mode === 'sandbox') {
      const sandboxSerial =
        detectedSerial || `RB-${activeRouter.id.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase() || 'SN01'}-9A4F`;
      setDetectedSerial(sandboxSerial);
      onBoundSerialDetected?.(sandboxSerial);
      const next: RadiusSetupState = {
        ...setup,
        linked: true,
        linkedRouterId: activeRouter.id,
        linkedAt: new Date().toISOString(),
        boundRouterSerial: sandboxSerial,
      };
      onUpdateSetup(next);
      setBusy(null);
      setNotice({
        ok: true,
        text:
          lang === 'ar'
            ? `تم ربط الراوتر (${activeRouter.name}) بالراديوس السحابي في وضع المحاكاة! ✅ (NAS-Identifier Serial: ${sandboxSerial})`
            : `Linked ${activeRouter.name} to Cloud RADIUS in Sandbox Mode! ✅ (NAS-Identifier Serial: ${sandboxSerial})`,
      });
      return;
    }

    let resolvedSerial: string | null = liveTelemetrySerial || null;
    if (!resolvedSerial && activeRouter.osVersion === 'v7' && activeRouter.host) {
      try {
        resolvedSerial = await Promise.race([
          fetchRouterSerialViaRest(activeRouter),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 3500)),
        ]);
      } catch {
        resolvedSerial = null;
      }
    }

    const scriptToPush = buildRadiusLinkScript({
      osVersion: activeRouter.osVersion,
      tenantUuid,
      routerId: activeRouter.id,
      serialNumber: resolvedSerial || undefined,
      settings: radiusSettings,
      bruteForceShield: setup.bruteForceShield,
      parentTenantUuid: branchContext?.parentTenantUuid,
      branchId: branchContext?.branchId,
    });

    const res = await cloudSendAndAwaitRouterCommand(
      tenantUuid,
      activeRouter.id,
      scriptToPush,
      () => {
        setNotice({
          ok: true,
          text:
            lang === 'ar'
              ? 'تم رفع أمر الربط وسحب السيريال إلى قائمة التنفيذ السحابية — بانتظار تنفيذ الراوتر...'
              : 'RADIUS link script queued — waiting for router agent execution...',
        });
      }
    );

    if (!res.ok) {
      setBusy(null);
      setNotice({
        ok: false,
        text:
          lang === 'ar'
            ? `تعذر الإرسال للسحابة (${res.error || 'خطأ شبكة'}).`
            : `Cloud push failed (${res.error || 'network error'}).`,
      });
      return;
    }

    if (!resolvedSerial) {
      const serialRes = await cloudFetchRouterSerial(tenantUuid, activeRouter.id);
      if (serialRes.ok && serialRes.serialNumber) {
        resolvedSerial = serialRes.serialNumber;
      }
    }

    let serialBindNote = '';
    let bindConflict = false;
    let effectiveBoundSerial = setup.boundRouterSerial;

    if (resolvedSerial) {
      const bindRes = branchContext
        ? await cloudBindBranchRouterSerialIfUnbound(
            branchContext.parentTenantUuid,
            branchContext.branchId,
            resolvedSerial
          )
        : await cloudBindRouterSerialIfUnbound(tenantUuid, resolvedSerial);
      if (bindRes.conflict && bindRes.boundSerial) {
        bindConflict = true;
        effectiveBoundSerial = bindRes.boundSerial;
        setDetectedSerial(bindRes.boundSerial);
        serialBindNote =
          lang === 'ar'
            ? ` ⚠️ تنبيه: هذا الحساب مربوط مسبقاً بسيريال مختلف (${bindRes.boundSerial})، ولم يتم استبداله بالسيريال الجديد (${resolvedSerial}). يرجى طلب تصفير السيريال من الإدارة.`
            : ` ⚠️ Notice: Account is already bound to a different router serial (${bindRes.boundSerial}); new serial (${resolvedSerial}) was not overwritten.`;
      } else if (bindRes.ok && bindRes.boundSerial) {
        effectiveBoundSerial = bindRes.boundSerial;
        setDetectedSerial(bindRes.boundSerial);
        onBoundSerialDetected?.(bindRes.boundSerial);
        serialBindNote =
          lang === 'ar'
            ? ` (NAS-Identifier Serial: ${bindRes.boundSerial})`
            : ` (NAS-Identifier Serial: ${bindRes.boundSerial})`;
      }
    }

    setBusy(null);
    onUpdateSetup({
      ...setup,
      linked: true,
      linkedRouterId: activeRouter.id,
      linkedAt: new Date().toISOString(),
      ...(effectiveBoundSerial ? { boundRouterSerial: effectiveBoundSerial } : {}),
    });

    setNotice({
      ok: !bindConflict,
      text: res.executed
        ? lang === 'ar'
          ? `تم ربط الراوتر ${activeRouter.name} بالراديوس وتعيين NAS-Identifier بنجاح! ✅${serialBindNote}`
          : `Cloud RADIUS linked & NAS-Identifier applied on ${activeRouter.name}! ✅${serialBindNote}`
        : lang === 'ar'
        ? `تمت جدولة الربط وسيتفعل تلقائياً عند نبضة الوكيل التالية.${serialBindNote}`
        : `Link queued — router will apply automatically on next heartbeat.${serialBindNote}`,
    });
  };

  const handleUnlinkRadius = async () => {
    if (readOnly) return;
    setBusy('unlink');
    setNotice({
      ok: true,
      text:
        lang === 'ar'
          ? `جارٍ إزالة ربط MikroCore_RADIUS بأمان من ${activeRouter.name}...`
          : `Safely unlinking MikroCore_RADIUS from ${activeRouter.name}...`,
    });

    if (mode === 'sandbox') {
      onUpdateSetup({
        ...setup,
        linked: false,
      });
      setBusy(null);
      setNotice({
        ok: true,
        text:
          lang === 'ar'
            ? 'تم إلغاء ربط MikroCore_RADIUS مع الحفاظ على أي إعدادات راديوس أو مستخدمين محليين مسبقين. 🛑'
            : 'Unlinked MikroCore_RADIUS while preserving any existing RADIUS entries or local secrets. 🛑',
      });
      return;
    }

    const res = await cloudSendAndAwaitRouterCommand(
      tenantUuid,
      activeRouter.id,
      unlinkScript
    );

    setBusy(null);
    if (!res.ok) {
      setNotice({
        ok: false,
        text:
          lang === 'ar'
            ? `تعذر إرسال أمر الإلغاء (${res.error || 'خطأ شبكة'}).`
            : `Failed to push unlink command (${res.error || 'network error'}).`,
      });
      return;
    }

    onUpdateSetup({
      ...setup,
      linked: false,
    });
    setNotice({
      ok: true,
      text: res.executed
        ? lang === 'ar'
          ? 'تم حذف إدخال MikroCore_RADIUS فقط دون المساس بأي سيرفر راديوس آخر أو حسابات محلية. ✅'
          : 'Removed MikroCore_RADIUS entry only; pre-existing RADIUS entries and local secrets remain intact. ✅'
        : lang === 'ar'
        ? 'تم وضع أمر إلغاء الربط في قائمة التنفيذ السحابية.'
        : 'Unlink command queued for next agent heartbeat.',
    });
  };

  const handleToggleBruteForce = (checked: boolean) => {
    if (readOnly) return;
    onUpdateSetup({
      ...setup,
      bruteForceShield: checked,
    });
  };

  return (
    <div className="space-y-5">
      <div className="noc-glass rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <PlugZap className="h-5 w-5 text-indigo-400" />
                <span>
                  {lang === 'ar'
                    ? 'ربط السيرفر بالراديوس السحابي (Zero-Bloat Cloud RADIUS)'
                    : 'One-Click Cloud RADIUS Server Setup'}
                </span>
              </h3>
              <span
                data-testid="radius-link-status-badge"
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1 text-xs font-extrabold ${
                  setup.linked
                    ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-300'
                    : 'border-slate-700 bg-slate-900/80 text-slate-300'
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    setup.linked ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'
                  }`}
                />
                <span>
                  {setup.linked
                    ? lang === 'ar'
                      ? 'متصل بالراديوس السحابي'
                      : 'RADIUS Linked'
                    : lang === 'ar'
                    ? 'غير مربوط بعد'
                    : 'Not Linked'}
                </span>
              </span>
            </div>

            <p className="text-xs text-slate-400 leading-relaxed max-w-3xl">
              {lang === 'ar'
                ? 'يربط راوتر مايكروتك (v6 & v7) بسحابة Shaban RADIUS المركزية بضغطة زر مع تفعيل Incoming CoA (3799) وعزل المستأجر تلقائياً عبر NAS-Identifier دون إنشاء أي بروفايلات أو كروت داخل ذاكرة الراوتر ودون المساس بأي إعدادات سابقة.'
                : 'Connects MikroTik RouterOS v6 & v7 to Shaban Cloud RADIUS with CoA (port 3799) and strict NAS-Identifier tenant isolation without touching pre-existing RADIUS entries or local secrets.'}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <div className="rounded-xl border border-indigo-500/30 bg-[#050A18]/80 px-3.5 py-2 text-xs">
              <p className="text-[10px] font-semibold text-slate-400">
                {lang === 'ar' ? 'سيريال الراوتر (NAS-Identifier)' : 'Router Serial (NAS-Identifier)'}
              </p>
              <p
                data-testid="radius-bound-serial-value"
                className="mt-0.5 font-mono font-bold text-cyan-300 flex items-center gap-1.5"
                dir="ltr"
              >
                <Cpu className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
                <span>
                  {detectedSerial || (lang === 'ar' ? 'يُقرأ تلقائياً عند الربط' : 'Auto-detected on link')}
                </span>
              </p>
            </div>
            <div className="rounded-xl border border-indigo-500/30 bg-[#050A18]/80 px-3.5 py-2 text-xs">
              <p className="text-[10px] font-semibold text-slate-400">
                {lang === 'ar' ? 'معرّف المستأجر (Tenant UUID)' : 'Tenant UUID'}
              </p>
              <p className="mt-0.5 font-mono font-bold text-indigo-300" dir="ltr">
                {tenantUuid}
              </p>
            </div>
          </div>
        </div>

        {/* Primary 1-Click Actions */}
        <div className="flex flex-wrap items-center gap-3 pt-1">
          {!readOnly && (
            <>
              <button
                type="button"
                disabled={busy !== null}
                onClick={handleLinkRadius}
                className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-400 via-cyan-400 to-emerald-400 px-5 py-3 text-xs sm:text-sm font-extrabold text-slate-950 shadow-[0_0_24px_rgba(0,229,255,0.22)] transition hover:brightness-110 disabled:opacity-50 cursor-pointer"
              >
                <PlugZap className="h-4 w-4" />
                <span>
                  {busy === 'link'
                    ? lang === 'ar'
                      ? 'جارٍ الربط...'
                      : 'Linking...'
                    : lang === 'ar'
                    ? 'ربط السيرفر بالراديوس بضغطة زر 🚀'
                    : 'Link Server to Cloud RADIUS 🚀'}
                </span>
              </button>

              <button
                type="button"
                disabled={busy !== null}
                onClick={handleUnlinkRadius}
                className="flex items-center gap-2 rounded-xl border border-rose-500/45 bg-rose-500/15 px-4 py-3 text-xs sm:text-sm font-bold text-rose-200 transition hover:bg-rose-500/25 disabled:opacity-50 cursor-pointer"
              >
                <Unplug className="h-4 w-4" />
                <span>
                  {busy === 'unlink'
                    ? lang === 'ar'
                      ? 'جارٍ الإلغاء...'
                      : 'Unlinking...'
                    : lang === 'ar'
                    ? 'إلغاء ربط الراديوس 🛑'
                    : 'Unlink RADIUS 🛑'}
                </span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => setShowCliPreview((v) => !v)}
            className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-[#050A18]/80 px-3.5 py-3 text-xs font-bold text-slate-300 hover:border-cyan-400/50 hover:text-white cursor-pointer"
          >
            <Terminal className="h-3.5 w-3.5 text-cyan-400" />
            <span>
              {showCliPreview
                ? lang === 'ar'
                  ? 'إخفاء معاينة السكربت'
                  : 'Hide Script Preview'
                : lang === 'ar'
                ? 'معاينة أمر الربط اليدوي (Winbox)'
                : 'Preview Manual Winbox Script'}
            </span>
          </button>
        </div>

        {notice && (
          <div
            role="status"
            className={`rounded-xl border px-4 py-2.5 text-xs font-semibold ${
              notice.ok
                ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
                : 'border-amber-500/35 bg-amber-500/10 text-amber-200'
            }`}
          >
            {notice.text}
          </div>
        )}

        {/* Highlights */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
          <div className="rounded-xl border border-slate-800 bg-[#050A18]/70 p-3 text-xs">
            <p className="font-bold text-cyan-300 flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>{lang === 'ar' ? 'صفر تضخم على الراوتر' : 'Zero Router Bloat'}</span>
            </p>
            <p className="mt-1 text-[11px] text-slate-400">
              {lang === 'ar'
                ? 'لا يتم حقن أي بروفايلات أو كروت داخل ذاكرة MikroTik؛ المصادقة سحابية بالكامل.'
                : 'Zero local hotspot users or PPP profiles are created in router RAM/flash.'}
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#050A18]/70 p-3 text-xs">
            <p className="font-bold text-emerald-300 flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>{lang === 'ar' ? 'حماية الإعدادات السابقة' : 'Non-Destructive Link'}</span>
            </p>
            <p className="mt-1 text-[11px] text-slate-400">
              {lang === 'ar'
                ? 'عند الإلغاء يُحذف تعليق MikroCore_RADIUS فقط وتبقى كل السيرفرات والأسرار المحلية سليمة.'
                : 'Unlinking removes only MikroCore_RADIUS entries and preserves existing RADIUS & local secrets.'}
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#050A18]/70 p-3 text-xs">
            <p className="font-bold text-indigo-300 flex items-center gap-1.5">
              <PlugZap className="h-3.5 w-3.5" />
              <span>{lang === 'ar' ? 'توافق شامل v6 & v7 + CoA' : 'v6/v7 + CoA Port 3799'}</span>
            </p>
            <p className="mt-1 text-[11px] text-slate-400">
              {lang === 'ar'
                ? 'يفعّل الفصل الفوري CoA (3799) وربط Hotspot و PPP عبر السكربت الموحد.'
                : 'Arms CoA incoming port 3799 and enables use-radius=yes on Hotspot & PPP.'}
            </p>
          </div>
        </div>
      </div>

      {/* Optional Toggle (Default OFF): Brute-Force Voucher Guessing Shield */}
      <div className="noc-glass rounded-2xl p-5 border border-slate-800/90">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-sm font-bold text-white flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-amber-400" />
              <span>
                {lang === 'ar'
                  ? 'درع منع تخمين البطاقات (Brute-Force Voucher Guessing Shield)'
                  : 'Brute-Force Voucher Guessing Shield'}
              </span>
              <span className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-slate-300">
                {lang === 'ar' ? 'اختياري · مطفأ افتراضياً' : 'Optional · Default OFF'}
              </span>
            </p>
            <p className="text-xs text-slate-400">
              {lang === 'ar'
                ? 'يضيف قواعد جدار حماية لمنع محاولات التخمين المتكررة على بوابة الدخول وحظر العنوان المهاجم لمدة دقيقتين.'
                : 'Adds firewall rate-limiting rules to temporarily block IPs attempting rapid voucher guessing.'}
            </p>
          </div>

          <label className={`inline-flex items-center gap-2.5 select-none ${readOnly ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}>
            <input
              type="checkbox"
              disabled={readOnly}
              checked={setup.bruteForceShield}
              onChange={(e) => handleToggleBruteForce(e.target.checked)}
              className="h-4 w-4 accent-amber-400 rounded cursor-pointer disabled:cursor-not-allowed"
            />
            <span className="text-xs font-bold text-slate-200">
              {setup.bruteForceShield
                ? lang === 'ar'
                  ? 'مفعّل'
                  : 'Enabled'
                : lang === 'ar'
                ? 'مطفأ'
                : 'Disabled'}
            </span>
          </label>
        </div>
      </div>

      {showCliPreview && (
        <CodeTerminalBox
          title={
            lang === 'ar'
              ? `أمر ربط Cloud RADIUS الموحد (${activeRouter.osVersion.toUpperCase()})`
              : `Universal Cloud RADIUS Link Command (${activeRouter.osVersion.toUpperCase()})`
          }
          code={linkScript}
          filename={`MikroCore_RADIUS_${activeRouter.name}.rsc`}
          lang={lang}
          mode={mode}
          activeRouter={activeRouter}
          tenantUuid={tenantUuid}
          onSaveToVault={onSaveToVault}
        />
      )}
    </div>
  );
};
