import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  GitMerge,
  Play,
  ShieldCheck,
  Square,
  Zap,
} from 'lucide-react';
import {
  AppMode,
  IsmaeilLbWan,
  Language,
  RouterOSVersion,
  RouterProfile,
} from '../../types/mikrocore';
import { cloudSendAndAwaitRouterCommand } from '../../utils/firebaseCloud';
import {
  buildIsmaeilLbDisableCommand,
  buildIsmaeilLbEnableCommand,
} from '../../engine/enterpriseToolsEngine';
import { CodeTerminalBox } from '../CodeTerminalBox';

interface IsmaeilLoadBalancingModuleProps {
  lang: Language;
  mode: AppMode;
  activeRouter: RouterProfile;
  tenantUuid: string;
  onSaveToVault?: (name: string, content: string, type: 'rsc' | 'backup') => void;
  readOnly?: boolean;
}

export const IsmaeilLoadBalancingModule: React.FC<IsmaeilLoadBalancingModuleProps> = ({
  lang,
  mode,
  activeRouter,
  tenantUuid,
  onSaveToVault,
  readOnly = false,
}) => {
  const [osVersion, setOsVersion] = useState<RouterOSVersion>(activeRouter.osVersion);
  const [wanCount, setWanCount] = useState<2 | 3>(2);
  const [lanBridge, setLanBridge] = useState<string>('bridge-LAN');
  const [lanSubnet, setLanSubnet] = useState<string>('192.168.88.0/24');
  const [prioritizeGamingVoip, setPrioritizeGamingVoip] = useState<boolean>(true);
  const [wans, setWans] = useState<IsmaeilLbWan[]>([
    {
      id: 'wan1',
      label: 'WAN 1 (Starlink / Fiber)',
      interfaceName: 'ether1',
      gateway: '192.168.1.1',
      weight: 1,
    },
    {
      id: 'wan2',
      label: 'WAN 2 (Fiber / Starlink)',
      interfaceName: 'ether2',
      gateway: '192.168.2.1',
      weight: 1,
    },
    {
      id: 'wan3',
      label: 'WAN 3 (Backup / Extra)',
      interfaceName: 'ether3',
      gateway: '192.168.3.1',
      weight: 1,
    },
  ]);

  const [busyKey, setBusyKey] = useState<string>('');
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const updateWan = (index: number, patch: Partial<IsmaeilLbWan>) => {
    setWans((prev) => prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item)));
  };

  const applyScript = useMemo(
    () =>
      buildIsmaeilLbEnableCommand({
        osVersion,
        lanBridge,
        lanSubnet,
        wanCount,
        wans,
        prioritizeGamingVoip,
      }),
    [lanBridge, lanSubnet, osVersion, prioritizeGamingVoip, wanCount, wans]
  );

  const rollbackScript = useMemo(() => buildIsmaeilLbDisableCommand(), []);

  const pushCommand = async (key: string, script: string, okAr: string, okEn: string) => {
    if (readOnly) return;
    setBusyKey(key);
    setFeedback({
      ok: true,
      text:
        lang === 'ar'
          ? 'جارٍ إرسال الأوامر إلى الراوتر عبر command.json...'
          : 'Pushing commands to router via command.json...',
    });
    const res = await cloudSendAndAwaitRouterCommand(tenantUuid, activeRouter.id, script);
    setBusyKey('');
    if (!res.ok) {
      setFeedback({
        ok: false,
        text:
          lang === 'ar'
            ? `تعذر إرسال الأمر: ${res.error || 'خطأ شبكة'}`
            : `Push failed: ${res.error || 'Network error'}`,
      });
      return;
    }
    setFeedback({
      ok: true,
      text:
        mode === 'sandbox'
          ? lang === 'ar'
            ? `${okAr} (تمت المحاكاة وإيداع الأمر في قائمة الانتظار)`
            : `${okEn} (Sandbox / queued)`
          : res.executed
          ? lang === 'ar'
            ? `${okAr} — تم التنفيذ الفوري على الراوتر ✅`
            : `${okEn} — executed on router ✅`
          : lang === 'ar'
          ? `${okAr} — في انتظار نبضة الوكيل القادمة ⏳`
          : `${okEn} — queued for next heartbeat ⏳`,
    });
  };

  const visibleWans = wans.slice(0, wanCount);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2.5">
            <GitMerge className="h-5 w-5 text-cyan-400" />
            <span>
              {lang === 'ar'
                ? 'طريقة اسماعيل بالدمج (PCC + Auto-Failover)'
                : "Ismaeil's Method Load Balancing (PCC + Auto-Failover)"}
            </span>
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            {lang === 'ar'
              ? 'دمج ذكي لخطين أو 3 خطوط إنترنت (ستارلينك / فايبر) مع ثبات جلسات البنوك وأولوية الألعاب والتبديل التلقائي عند الانقطاع.'
              : 'Smart 2- or 3-WAN PCC balancing (Starlink / Fiber) with sticky HTTPS/banking sessions, gaming/VoIP priority, and automatic failover.'}
          </p>
        </div>

        {/* RouterOS v6 / v7 Selector */}
        <div
          role="group"
          aria-label="RouterOS Version"
          className="inline-flex items-center rounded-xl border border-cyan-500/25 bg-[#050A18]/90 p-1 gap-1"
        >
          {(['v7', 'v6'] as const).map((ver) => (
            <button
              key={ver}
              type="button"
              onClick={() => setOsVersion(ver)}
              className={`rounded-lg px-3 py-1.5 font-mono text-xs font-bold transition cursor-pointer ${
                osVersion === ver
                  ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/45'
                  : 'text-slate-400 hover:text-white border border-transparent'
              }`}
            >
              RouterOS {ver.toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      {/* Clear Arabic Guide Card */}
      <div className="rounded-2xl border border-cyan-500/30 bg-cyan-500/10 p-5 text-xs text-cyan-100 leading-relaxed space-y-2.5">
        <p className="text-sm font-extrabold text-cyan-300">
          {lang === 'ar'
            ? 'ما هي طريقة اسماعيل بالدمج وكيف تحمي شبكتك؟'
            : "How Ismaeil's Method Works"}
        </p>
        <p>
          {lang === 'ar'
            ? 'تدمج طريقة اسماعيل خطين أو 3 خطوط إنترنت (ستارلينك أو فايبر) بتقنية PCC Load Balancing + Auto-Failover لتحصل على سرعة مجمّعة واستقرار كامل دون أي تعارض:'
            : "Ismaeil's Method combines 2 or 3 Starlink/Fiber WAN lines using PCC Load Balancing + Auto-Failover for aggregated throughput and zero-drop stability:"}
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-1 text-slate-200">
          <div className="flex items-start gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
            <span>
              {lang === 'ar'
                ? 'ثبات جلسات البنوك و HTTPS بدون تسجيل خروج أو تقطيع عبر المصنف both-addresses-and-ports.'
                : 'Sticky banking & HTTPS sessions without disconnects via both-addresses-and-ports.'}
            </span>
          </div>
          <div className="flex items-start gap-2">
            <Zap className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
            <span>
              {lang === 'ar'
                ? 'أولوية قصوى لحزم الألعاب والمكالمات (PUBG / FreeFire / VoIP) لأقل بنق واستجابة فورية.'
                : 'Prioritizes low-ping gaming and VoIP UDP streams for consistent latency.'}
            </span>
          </div>
          <div className="flex items-start gap-2">
            <GitMerge className="h-4 w-4 text-cyan-400 shrink-0 mt-0.5" />
            <span>
              {lang === 'ar'
                ? 'تبديل تلقائي فوري (Auto-Failover) لجميع المشتركين عبر check-gateway=ping إذا سقط أي خط.'
                : 'Instant Auto-Failover via check-gateway=ping if any WAN line drops.'}
            </span>
          </div>
          <div className="flex items-start gap-2">
            <ShieldCheck className="h-4 w-4 text-cyan-300 shrink-0 mt-0.5" />
            <span>
              {lang === 'ar'
                ? 'تراجع آمن 100%: كل قاعدة ومسار موسوم بـ comment="Ismaeil_LB" للحذف النظيف دون لمس أي قاعدة أخرى.'
                : '100% safe rollback: every rule & route is tagged comment="Ismaeil_LB" for clean removal.'}
            </span>
          </div>
        </div>
      </div>

      {feedback && (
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
      )}

      {/* Simple Configuration Panel */}
      <div className="noc-glass rounded-2xl p-5 space-y-5">
        <fieldset disabled={readOnly} className="space-y-5 border-0 p-0 m-0">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-300">
              {lang === 'ar' ? 'عدد خطوط الدمج:' : 'WAN Lines Count:'}
            </span>
            <div className="inline-flex rounded-xl border border-slate-700 bg-[#050A18] p-1 gap-1">
              <button
                type="button"
                onClick={() => setWanCount(2)}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                  wanCount === 2
                    ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/45'
                    : 'text-slate-400 hover:text-white border border-transparent'
                }`}
              >
                {lang === 'ar' ? 'خطان (2 WAN)' : '2 WAN Lines'}
              </button>
              <button
                type="button"
                onClick={() => setWanCount(3)}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                  wanCount === 3
                    ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/45'
                    : 'text-slate-400 hover:text-white border border-transparent'
                }`}
              >
                {lang === 'ar' ? '3 خطوط (3 WAN)' : '3 WAN Lines'}
              </button>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs font-semibold text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={prioritizeGamingVoip}
              onChange={(e) => setPrioritizeGamingVoip(e.target.checked)}
              className="h-4 w-4 rounded border-slate-600 accent-cyan-400"
            />
            <span>
              {lang === 'ar'
                ? 'تمييز وأولوية الألعاب و VoIP'
                : 'Prioritize Low-Ping Gaming & VoIP'}
            </span>
          </label>
        </div>

        {/* LAN Bridge & Subnet */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label
              htmlFor="ismaeil-lan-bridge"
              className="mb-1 block text-[11px] font-semibold text-slate-400"
            >
              {lang === 'ar' ? 'جسر المشتركين (LAN Bridge)' : 'LAN Bridge Interface'}
            </label>
            <input
              id="ismaeil-lan-bridge"
              type="text"
              value={lanBridge}
              onChange={(e) => setLanBridge(e.target.value)}
              dir="ltr"
              className="w-full rounded-xl border border-slate-700 bg-[#050A18]/85 px-3 py-2 font-mono text-xs text-white"
            />
          </div>
          <div>
            <label
              htmlFor="ismaeil-lan-subnet"
              className="mb-1 block text-[11px] font-semibold text-slate-400"
            >
              {lang === 'ar' ? 'شبكة المشتركين المحلية (LAN Subnet)' : 'LAN Local Subnet'}
            </label>
            <input
              id="ismaeil-lan-subnet"
              type="text"
              value={lanSubnet}
              onChange={(e) => setLanSubnet(e.target.value)}
              dir="ltr"
              className="w-full rounded-xl border border-slate-700 bg-[#050A18]/85 px-3 py-2 font-mono text-xs text-white"
            />
          </div>
        </div>

        {/* WAN Lines Grid */}
        <div className={`grid grid-cols-1 ${wanCount === 3 ? 'lg:grid-cols-3' : 'md:grid-cols-2'} gap-3.5`}>
          {visibleWans.map((wan, idx) => (
            <div
              key={wan.id}
              className="rounded-xl border border-slate-800 bg-[#050A18]/80 p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-extrabold text-cyan-300" dir="ltr">
                  WAN {idx + 1}
                </p>
                <span className="font-mono text-[10px] text-slate-400" dir="ltr">
                  Ismaeil_WAN{idx + 1}
                </span>
              </div>

              <div>
                <label
                  htmlFor={`ismaeil-wan-if-${idx}`}
                  className="mb-1 block text-[11px] text-slate-400"
                >
                  {lang === 'ar' ? 'منفذ الخط (Interface)' : 'WAN Interface'}
                </label>
                <input
                  id={`ismaeil-wan-if-${idx}`}
                  type="text"
                  value={wan.interfaceName}
                  onChange={(e) => updateWan(idx, { interfaceName: e.target.value })}
                  dir="ltr"
                  className="w-full rounded-xl border border-slate-700 bg-[#050A18] px-3 py-2 font-mono text-xs text-white"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label
                    htmlFor={`ismaeil-wan-gw-${idx}`}
                    className="mb-1 block text-[11px] text-slate-400"
                  >
                    {lang === 'ar' ? 'البوابة (Gateway IP)' : 'Gateway IP'}
                  </label>
                  <input
                    id={`ismaeil-wan-gw-${idx}`}
                    type="text"
                    value={wan.gateway}
                    onChange={(e) => updateWan(idx, { gateway: e.target.value })}
                    dir="ltr"
                    className="w-full rounded-xl border border-slate-700 bg-[#050A18] px-3 py-2 font-mono text-xs text-emerald-300"
                  />
                </div>
                <div>
                  <label
                    htmlFor={`ismaeil-wan-wt-${idx}`}
                    className="mb-1 block text-[11px] text-slate-400"
                  >
                    {lang === 'ar' ? 'الوزن' : 'Weight'}
                  </label>
                  <input
                    id={`ismaeil-wan-wt-${idx}`}
                    type="number"
                    min={1}
                    max={4}
                    value={wan.weight || 1}
                    onChange={(e) =>
                      updateWan(idx, { weight: Math.max(1, Math.min(4, Number(e.target.value) || 1)) })
                    }
                    className="w-full rounded-xl border border-slate-700 bg-[#050A18] px-3 py-2 font-mono text-xs text-cyan-300 tabular-nums"
                  />
                </div>
              </div>
            </div>
          ))}
        </div>

        </fieldset>

        {/* Apply & Safe Rollback Action Buttons */}
        {!readOnly && (
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              disabled={busyKey === 'lb_apply'}
              onClick={() =>
                pushCommand(
                  'lb_apply',
                  applyScript,
                  `تم تطبيق طريقة اسماعيل بالدمج على ${wanCount} خطوط`,
                  `Applied Ismaeil's Method Load Balancing across ${wanCount} WAN lines`
                )
              }
              className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-400 px-5 py-3 text-xs font-extrabold text-slate-950 shadow-lg hover:brightness-110 disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              <Play className="h-4 w-4" />
              <span>
                {lang === 'ar'
                  ? 'تطبيق طريقة اسماعيل بالدمج 🚀'
                  : "Apply Ismaeil's Method 🚀"}
              </span>
            </button>

            <button
              type="button"
              disabled={busyKey === 'lb_rollback'}
              onClick={() =>
                pushCommand(
                  'lb_rollback',
                  rollbackScript,
                  'تم التراجع وحذف قواعد ومسارات Ismaeil_LB فقط بأمان',
                  'Rolled back and removed ONLY Ismaeil_LB items safely'
                )
              }
              className="flex items-center gap-2 rounded-xl border border-rose-500/45 bg-rose-500/15 px-5 py-3 text-xs font-extrabold text-rose-200 hover:bg-rose-500/25 disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              <Square className="h-4 w-4" />
              <span>
                {lang === 'ar'
                  ? 'تراجع / إلغاء الدمج 🛑'
                  : 'Rollback / Remove Load Balancing 🛑'}
              </span>
            </button>
          </div>
        )}
      </div>

      {/* Script Preview & Cloud/Vault Actions */}
      <CodeTerminalBox
        title={
          lang === 'ar'
            ? `سكريبت طريقة اسماعيل بالدمج (${osVersion.toUpperCase()} · Tag: Ismaeil_LB)`
            : `Ismaeil's Method PCC Script (${osVersion.toUpperCase()} · Tag: Ismaeil_LB)`
        }
        code={applyScript}
        filename={`ismaeil_lb_${wanCount}wan_${osVersion}.rsc`}
        lang={lang}
        mode={mode}
        activeRouter={activeRouter}
        tenantUuid={tenantUuid}
        onSaveToVault={readOnly ? undefined : onSaveToVault}
        readOnly={readOnly}
      />
    </div>
  );
};
