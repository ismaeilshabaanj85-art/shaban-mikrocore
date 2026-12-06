import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Edit3,
  Layers,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  CurrencyCode,
  Language,
  RadiusDurationUnit,
  RadiusPlan,
  RadiusServiceMode,
  RadiusValidityMode,
} from '../../../types/mikrocore';
import {
  computeDurationSeconds,
  computePlanRateLimitString,
  formatRadiusDurationLabel,
} from '../../../engine/radiusEngine';
import { BranchTaggedPlan } from '../../../engine/branchEngine';
import { generateUUID, sanitizeInput } from '../../../utils/security';

interface RadiusProfilesTabProps {
  lang: Language;
  plans: BranchTaggedPlan[];
  onSavePlans: (plans: RadiusPlan[]) => void;
  branchFilterBar?: React.ReactNode;
  onUpsertPlan?: (plan: RadiusPlan, isEdit: boolean, targetBranchId?: string) => void;
  onDeleteTaggedPlan?: (plan: BranchTaggedPlan) => void;
  readOnly?: boolean;
}

export const RadiusProfilesTab: React.FC<RadiusProfilesTabProps> = ({
  lang,
  plans,
  onSavePlans,
  branchFilterBar,
  onUpsertPlan,
  onDeleteTaggedPlan,
  readOnly = false,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [serviceMode, setServiceMode] = useState<RadiusServiceMode>('both');
  const [downloadMbps, setDownloadMbps] = useState(8);
  const [uploadMbps, setUploadMbps] = useState(4);
  const [burstDownMbps, setBurstDownMbps] = useState<string>('');
  const [burstUpMbps, setBurstUpMbps] = useState<string>('');
  const [validityMode, setValidityMode] = useState<RadiusValidityMode>('calendar');
  const [durationValue, setDurationValue] = useState(30);
  const [durationUnit, setDurationUnit] = useState<RadiusDurationUnit>('days');
  const [dataQuotaGb, setDataQuotaGb] = useState(0);
  const [sharedUsers, setSharedUsers] = useState(1);
  const [price, setPrice] = useState(10);
  const [currency, setCurrency] = useState<CurrencyCode>('USD');

  // Collapsible Optional Advanced Toggles (ALL default OFF / false)
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [nightBoostEnabled, setNightBoostEnabled] = useState(false);
  const [nightBoostDownMbps, setNightBoostDownMbps] = useState(16);
  const [nightBoostUpMbps, setNightBoostUpMbps] = useState(8);
  const [macLockEnabled, setMacLockEnabled] = useState(false);
  const [fupEnabled, setFupEnabled] = useState(false);
  const [fupDownMbps, setFupDownMbps] = useState(1);
  const [fupUpMbps, setFupUpMbps] = useState(1);
  const [rolloverEnabled, setRolloverEnabled] = useState(false);
  const [freezeOnOutage, setFreezeOnOutage] = useState(false);
  const [antiSharingTtl, setAntiSharingTtl] = useState(false);

  const [formNotice, setFormNotice] = useState('');

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setServiceMode('both');
    setDownloadMbps(8);
    setUploadMbps(4);
    setBurstDownMbps('');
    setBurstUpMbps('');
    setValidityMode('calendar');
    setDurationValue(30);
    setDurationUnit('days');
    setDataQuotaGb(0);
    setSharedUsers(1);
    setPrice(10);
    setCurrency('USD');
    setNightBoostEnabled(false);
    setNightBoostDownMbps(16);
    setNightBoostUpMbps(8);
    setMacLockEnabled(false);
    setFupEnabled(false);
    setFupDownMbps(1);
    setFupUpMbps(1);
    setRolloverEnabled(false);
    setFreezeOnOutage(false);
    setAntiSharingTtl(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) return;
    const cleanName = sanitizeInput(name);
    if (!cleanName) {
      setFormNotice(
        lang === 'ar' ? 'يرجى إدخال اسم الباقة أولاً.' : 'Please enter a profile name.'
      );
      return;
    }

    const down = Math.max(1, Number(downloadMbps) || 1);
    const up = Math.max(1, Number(uploadMbps) || 1);
    const bDown = burstDownMbps.trim() ? Math.max(down, Number(burstDownMbps) || 0) : undefined;
    const bUp = burstUpMbps.trim() ? Math.max(up, Number(burstUpMbps) || 0) : undefined;

    const plan: RadiusPlan = {
      id: editingId || generateUUID(),
      name: cleanName,
      serviceMode,
      downloadMbps: down,
      uploadMbps: up,
      ...(bDown && bUp ? { burstDownMbps: bDown, burstUpMbps: bUp } : {}),
      validityMode,
      durationValue: Math.max(1, Number(durationValue) || 1),
      durationUnit,
      durationSeconds: computeDurationSeconds(durationValue, durationUnit),
      dataQuotaGb: Math.max(0, Number(dataQuotaGb) || 0),
      sharedUsers: Math.max(1, Math.min(50, Number(sharedUsers) || 1)),
      price: Math.max(0, Number(price) || 0),
      currency,
      nightBoostEnabled,
      ...(nightBoostEnabled
        ? {
            nightBoostDownMbps: Math.max(down, Number(nightBoostDownMbps) || down),
            nightBoostUpMbps: Math.max(up, Number(nightBoostUpMbps) || up),
          }
        : {}),
      macLockEnabled,
      fupEnabled,
      ...(fupEnabled
        ? {
            fupDownMbps: Math.max(1, Number(fupDownMbps) || 1),
            fupUpMbps: Math.max(1, Number(fupUpMbps) || 1),
          }
        : {}),
      rolloverEnabled,
      freezeOnOutage,
      antiSharingTtl,
      createdAt:
        plans.find((p) => p.id === editingId)?.createdAt || new Date().toISOString(),
    };

    if (onUpsertPlan) {
      const existingPlan = editingId ? plans.find((p) => p.id === editingId) : undefined;
      onUpsertPlan(plan, Boolean(editingId), existingPlan?.branchId);
    } else {
      const next = editingId
        ? plans.map((p) => (p.id === editingId ? plan : p))
        : [plan, ...plans];
      onSavePlans(next);
    }
    setFormNotice(
      editingId
        ? lang === 'ar'
          ? `تم تحديث الباقة "${plan.name}" وحفظها في السحابة ✅`
          : `Updated profile "${plan.name}" ✅`
        : lang === 'ar'
        ? `تم إنشاء الباقة "${plan.name}" وحفظها في السحابة ✅`
        : `Created profile "${plan.name}" ✅`
    );
    resetForm();
    setTimeout(() => setFormNotice(''), 3500);
  };

  const handleEdit = (p: BranchTaggedPlan) => {
    if (readOnly) return;
    setEditingId(p.id);
    setName(p.name);
    setServiceMode(p.serviceMode);
    setDownloadMbps(p.downloadMbps);
    setUploadMbps(p.uploadMbps);
    setBurstDownMbps(p.burstDownMbps ? String(p.burstDownMbps) : '');
    setBurstUpMbps(p.burstUpMbps ? String(p.burstUpMbps) : '');
    setValidityMode(p.validityMode);
    setDurationValue(p.durationValue);
    setDurationUnit(p.durationUnit);
    setDataQuotaGb(p.dataQuotaGb);
    setSharedUsers(p.sharedUsers);
    setPrice(p.price);
    setCurrency(p.currency);
    setNightBoostEnabled(Boolean(p.nightBoostEnabled));
    setNightBoostDownMbps(p.nightBoostDownMbps || p.downloadMbps * 2);
    setNightBoostUpMbps(p.nightBoostUpMbps || p.uploadMbps * 2);
    setMacLockEnabled(Boolean(p.macLockEnabled));
    setFupEnabled(Boolean(p.fupEnabled));
    setFupDownMbps(p.fupDownMbps || 1);
    setFupUpMbps(p.fupUpMbps || 1);
    setRolloverEnabled(Boolean(p.rolloverEnabled));
    setFreezeOnOutage(Boolean(p.freezeOnOutage));
    setAntiSharingTtl(Boolean(p.antiSharingTtl));
    if (
      p.nightBoostEnabled ||
      p.macLockEnabled ||
      p.fupEnabled ||
      p.rolloverEnabled ||
      p.freezeOnOutage ||
      p.antiSharingTtl
    ) {
      setAdvancedOpen(true);
    }
  };

  const handleDelete = (plan: BranchTaggedPlan) => {
    if (readOnly) return;
    if (onDeleteTaggedPlan) {
      onDeleteTaggedPlan(plan);
    } else {
      onSavePlans(plans.filter((p) => p.id !== plan.id));
    }
  };

  const serviceModeBadge = (mode: RadiusServiceMode) => {
    if (mode === 'hotspot') return lang === 'ar' ? 'Hotspot فقط' : 'Hotspot Only';
    if (mode === 'pppoe') return lang === 'ar' ? 'PPPoE فقط' : 'PPPoE Only';
    return lang === 'ar' ? 'مشترك (PPPoE + Hotspot)' : 'Shared (Both)';
  };

  return (
    <div className="space-y-5">
      {!readOnly && (
      <form onSubmit={handleSubmit} className="noc-glass rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-indigo-300 flex items-center gap-2">
            <Plus className="h-4 w-4" />
            <span>
              {editingId
                ? lang === 'ar'
                  ? 'تعديل باقة راديوس سحابية'
                  : 'Edit Cloud RADIUS Profile'
                : lang === 'ar'
                ? 'منشئ البروفايلات والباقات السحابي'
                : 'Cloud RADIUS Profile & Plan Builder'}
            </span>
          </h3>
          <span className="text-[11px] text-slate-400">
            {lang === 'ar'
              ? 'يُحفظ مباشرة في سحابة الراديوس دون استهلاك ذاكرة الراوتر'
              : 'Stored strictly in Cloud RADIUS (/radius_data)'}
          </span>
        </div>

        {formNotice && (
          <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2 text-xs font-semibold text-emerald-200">
            {formNotice}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label htmlFor="rplan-name" className="mb-1 block text-[11px] font-semibold text-slate-400">
              {lang === 'ar' ? 'اسم الباقة (Profile Name)' : 'Profile Name'}
            </label>
            <input
              id="rplan-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="VIP-10M-Monthly"
              dir="ltr"
              className="w-full rounded-xl border border-slate-700 bg-[#050A18]/85 px-3 py-2 font-mono text-xs text-white outline-none focus:border-indigo-400"
            />
          </div>

          <div>
            <label htmlFor="rplan-service" className="mb-1 block text-[11px] font-semibold text-slate-400">
              {lang === 'ar' ? 'نطاق الخدمة (Service Mode)' : 'Service Mode'}
            </label>
            <select
              id="rplan-service"
              value={serviceMode}
              onChange={(e) => setServiceMode(e.target.value as RadiusServiceMode)}
              className="w-full rounded-xl border border-slate-700 bg-[#050A18]/85 px-3 py-2 text-xs text-white"
            >
              <option value="hotspot">{lang === 'ar' ? 'Hotspot فقط' : 'Hotspot Only'}</option>
              <option value="pppoe">{lang === 'ar' ? 'PPPoE فقط' : 'PPPoE Only'}</option>
              <option value="both">
                {lang === 'ar' ? 'مشترك (PPPoE + Hotspot معاً)' : 'Shared (PPPoE + Hotspot)'}
              </option>
            </select>
          </div>

          <div>
            <label htmlFor="rplan-down" className="mb-1 block text-[11px] font-semibold text-slate-400">
              {lang === 'ar' ? 'سرعة التنزيل (Download Mbps)' : 'Download (Mbps)'}
            </label>
            <input
              id="rplan-down"
              type="number"
              min={1}
              value={downloadMbps}
              onChange={(e) => setDownloadMbps(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-700 bg-[#050A18]/85 px-3 py-2 font-mono text-xs text-white tabular-nums"
            />
          </div>

          <div>
            <label htmlFor="rplan-up" className="mb-1 block text-[11px] font-semibold text-slate-400">
              {lang === 'ar' ? 'سرعة الرفع (Upload Mbps)' : 'Upload (Mbps)'}
            </label>
            <input
              id="rplan-up"
              type="number"
              min={1}
              value={uploadMbps}
              onChange={(e) => setUploadMbps(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-700 bg-[#050A18]/85 px-3 py-2 font-mono text-xs text-white tabular-nums"
            />
          </div>

          <div>
            <label htmlFor="rplan-burst-down" className="mb-1 block text-[11px] font-semibold text-slate-400">
              {lang === 'ar' ? 'انطلاق Burst تنزيل (اختياري Mbps)' : 'Burst Down (Optional Mbps)'}
            </label>
            <input
              id="rplan-burst-down"
              type="number"
              min={0}
              value={burstDownMbps}
              onChange={(e) => setBurstDownMbps(e.target.value)}
              placeholder="—"
              className="w-full rounded-xl border border-slate-700 bg-[#050A18]/85 px-3 py-2 font-mono text-xs text-white tabular-nums"
            />
          </div>

          <div>
            <label htmlFor="rplan-burst-up" className="mb-1 block text-[11px] font-semibold text-slate-400">
              {lang === 'ar' ? 'انطلاق Burst رفع (اختياري Mbps)' : 'Burst Up (Optional Mbps)'}
            </label>
            <input
              id="rplan-burst-up"
              type="number"
              min={0}
              value={burstUpMbps}
              onChange={(e) => setBurstUpMbps(e.target.value)}
              placeholder="—"
              className="w-full rounded-xl border border-slate-700 bg-[#050A18]/85 px-3 py-2 font-mono text-xs text-white tabular-nums"
            />
          </div>

          <div>
            <label htmlFor="rplan-validity" className="mb-1 block text-[11px] font-semibold text-slate-400">
              {lang === 'ar' ? 'نظام احتساب الصلاحية' : 'Validity Mode'}
            </label>
            <select
              id="rplan-validity"
              value={validityMode}
              onChange={(e) => setValidityMode(e.target.value as RadiusValidityMode)}
              className="w-full rounded-xl border border-slate-700 bg-[#050A18]/85 px-3 py-2 text-xs text-white"
            >
              <option value="calendar">
                {lang === 'ar'
                  ? 'صلاحية تقويمية مستمرة من أول دخول (Calendar Validity)'
                  : 'Calendar Validity (From First Login)'}
              </option>
              <option value="uptime">
                {lang === 'ar'
                  ? 'ساعات استهلاك فعلية (Active Uptime)'
                  : 'Active Uptime Hours'}
              </option>
            </select>
          </div>

          <div>
            <label htmlFor="rplan-duration" className="mb-1 block text-[11px] font-semibold text-slate-400">
              {lang === 'ar' ? 'المدة' : 'Duration'}
            </label>
            <div className="flex gap-2">
              <input
                id="rplan-duration"
                type="number"
                min={1}
                value={durationValue}
                onChange={(e) => setDurationValue(Number(e.target.value))}
                className="w-24 rounded-xl border border-slate-700 bg-[#050A18]/85 px-3 py-2 font-mono text-xs text-white tabular-nums"
              />
              <select
                aria-label={lang === 'ar' ? 'وحدة المدة' : 'Duration Unit'}
                value={durationUnit}
                onChange={(e) => setDurationUnit(e.target.value as RadiusDurationUnit)}
                className="flex-1 rounded-xl border border-slate-700 bg-[#050A18]/85 px-2.5 py-2 text-xs text-white"
              >
                <option value="hours">{lang === 'ar' ? 'ساعات' : 'Hours'}</option>
                <option value="days">{lang === 'ar' ? 'أيام' : 'Days'}</option>
                <option value="months">{lang === 'ar' ? 'أشهر' : 'Months'}</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="rplan-quota" className="mb-1 block text-[11px] font-semibold text-slate-400">
              {lang === 'ar' ? 'حجم البيانات GB (0 = غير محدود)' : 'Data Quota GB (0 = Unlimited)'}
            </label>
            <input
              id="rplan-quota"
              type="number"
              min={0}
              value={dataQuotaGb}
              onChange={(e) => setDataQuotaGb(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-700 bg-[#050A18]/85 px-3 py-2 font-mono text-xs text-white tabular-nums"
            />
          </div>

          <div>
            <label htmlFor="rplan-shared" className="mb-1 block text-[11px] font-semibold text-slate-400">
              {lang === 'ar' ? 'الأجهزة المتزامنة (Shared Users)' : 'Max Concurrent Devices'}
            </label>
            <input
              id="rplan-shared"
              type="number"
              min={1}
              max={50}
              value={sharedUsers}
              onChange={(e) => setSharedUsers(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-700 bg-[#050A18]/85 px-3 py-2 font-mono text-xs text-white tabular-nums"
            />
          </div>

          <div>
            <label htmlFor="rplan-price" className="mb-1 block text-[11px] font-semibold text-slate-400">
              {lang === 'ar' ? 'السعر' : 'Price'}
            </label>
            <input
              id="rplan-price"
              type="number"
              min={0}
              step="any"
              value={price}
              onChange={(e) => setPrice(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-700 bg-[#050A18]/85 px-3 py-2 font-mono text-xs text-white tabular-nums"
            />
          </div>

          <div>
            <label htmlFor="rplan-currency" className="mb-1 block text-[11px] font-semibold text-slate-400">
              {lang === 'ar' ? 'العملة' : 'Currency'}
            </label>
            <select
              id="rplan-currency"
              value={currency}
              onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
              className="w-full rounded-xl border border-slate-700 bg-[#050A18]/85 px-3 py-2 text-xs text-white"
            >
              <option value="USD">USD ($)</option>
              <option value="SYP">SYP (ل.س)</option>
              <option value="TRY">TRY (₺)</option>
            </select>
          </div>
        </div>

        {/* Collapsible Optional Advanced Features (All Default OFF) */}
        <div className="rounded-xl border border-slate-800 bg-[#050A18]/65 overflow-hidden">
          <button
            type="button"
            aria-expanded={advancedOpen}
            onClick={() => setAdvancedOpen((o) => !o)}
            className="flex w-full items-center justify-between px-4 py-3 text-xs font-bold text-slate-300 hover:text-white cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <Sparkles className="h-3.5 w-3.5 text-amber-400" />
              <span>
                {lang === 'ar'
                  ? 'خيارات متقدمة اختيارية (مطفأة افتراضياً)'
                  : 'Optional Advanced Features (Default OFF)'}
              </span>
            </span>
            {advancedOpen ? (
              <ChevronUp className="h-4 w-4 text-slate-400" />
            ) : (
              <ChevronDown className="h-4 w-4 text-slate-400" />
            )}
          </button>

          {advancedOpen && (
            <div className="border-t border-slate-800 p-4 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl border border-slate-800 bg-[#0B142B]/70 p-3 space-y-2">
                <label className="flex items-center justify-between gap-2 cursor-pointer">
                  <span className="font-bold text-cyan-200">
                    {lang === 'ar'
                      ? 'مضاعفة السرعة الليلية (1:00 AM - 8:00 AM)'
                      : 'Night Speed Boost (1:00 AM - 8:00 AM)'}
                  </span>
                  <input
                    type="checkbox"
                    checked={nightBoostEnabled}
                    onChange={(e) => setNightBoostEnabled(e.target.checked)}
                    className="h-4 w-4 accent-cyan-400 cursor-pointer"
                  />
                </label>
                {nightBoostEnabled && (
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <input
                      type="number"
                      min={1}
                      value={nightBoostDownMbps}
                      onChange={(e) => setNightBoostDownMbps(Number(e.target.value))}
                      aria-label="Night Boost Down Mbps"
                      className="rounded-lg border border-slate-700 bg-[#050A18] px-2.5 py-1.5 font-mono text-xs text-white"
                      placeholder="Down Mbps"
                    />
                    <input
                      type="number"
                      min={1}
                      value={nightBoostUpMbps}
                      onChange={(e) => setNightBoostUpMbps(Number(e.target.value))}
                      aria-label="Night Boost Up Mbps"
                      className="rounded-lg border border-slate-700 bg-[#050A18] px-2.5 py-1.5 font-mono text-xs text-white"
                      placeholder="Up Mbps"
                    />
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-slate-800 bg-[#0B142B]/70 p-3 space-y-2">
                <label className="flex items-center justify-between gap-2 cursor-pointer">
                  <span className="font-bold text-amber-200">
                    {lang === 'ar'
                      ? 'قفل الماك التلقائي عند أول دخول (Auto MAC Lock)'
                      : 'Auto MAC Lock on First Login'}
                  </span>
                  <input
                    type="checkbox"
                    checked={macLockEnabled}
                    onChange={(e) => setMacLockEnabled(e.target.checked)}
                    className="h-4 w-4 accent-amber-400 cursor-pointer"
                  />
                </label>
                <p className="text-[11px] text-slate-400">
                  {lang === 'ar'
                    ? 'يربط البطاقة أو الحساب بأول MAC Address يتصل به تلقائياً.'
                    : 'Binds Calling-Station-Id MAC address on first authentication.'}
                </p>
              </div>

              <div className="rounded-xl border border-slate-800 bg-[#0B142B]/70 p-3 space-y-2">
                <label className="flex items-center justify-between gap-2 cursor-pointer">
                  <span className="font-bold text-emerald-200">
                    {lang === 'ar'
                      ? 'الاستخدام العادل بعد انتهاء الكوتا (FUP Reduced Speed)'
                      : 'FUP Post-Quota Reduced Speed'}
                  </span>
                  <input
                    type="checkbox"
                    checked={fupEnabled}
                    onChange={(e) => setFupEnabled(e.target.checked)}
                    className="h-4 w-4 accent-emerald-400 cursor-pointer"
                  />
                </label>
                {fupEnabled && (
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <input
                      type="number"
                      min={1}
                      value={fupDownMbps}
                      onChange={(e) => setFupDownMbps(Number(e.target.value))}
                      aria-label="FUP Down Mbps"
                      className="rounded-lg border border-slate-700 bg-[#050A18] px-2.5 py-1.5 font-mono text-xs text-white"
                      placeholder="FUP Down"
                    />
                    <input
                      type="number"
                      min={1}
                      value={fupUpMbps}
                      onChange={(e) => setFupUpMbps(Number(e.target.value))}
                      aria-label="FUP Up Mbps"
                      className="rounded-lg border border-slate-700 bg-[#050A18] px-2.5 py-1.5 font-mono text-xs text-white"
                      placeholder="FUP Up"
                    />
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-slate-800 bg-[#0B142B]/70 p-3 space-y-2">
                <label className="flex items-center justify-between gap-2 cursor-pointer">
                  <span className="font-bold text-indigo-200">
                    {lang === 'ar'
                      ? 'ترحيل الرصيد المتبقي عند التجديد (Rollover Quota)'
                      : 'Rollover Remaining Quota on Renewal'}
                  </span>
                  <input
                    type="checkbox"
                    checked={rolloverEnabled}
                    onChange={(e) => setRolloverEnabled(e.target.checked)}
                    className="h-4 w-4 accent-indigo-400 cursor-pointer"
                  />
                </label>
                <p className="text-[11px] text-slate-400">
                  {lang === 'ar'
                    ? 'يرحّل الجيجابايت المتبقية للشهر التالي في حال التجديد قبل الانتهاء.'
                    : 'Carries over unused GB into the next cycle if renewed early.'}
                </p>
              </div>

              <div className="rounded-xl border border-slate-800 bg-[#0B142B]/70 p-3 space-y-2">
                <label className="flex items-center justify-between gap-2 cursor-pointer">
                  <span className="font-bold text-cyan-200">
                    {lang === 'ar'
                      ? 'تجميد الوقت عند انقطاع الإنترنت/الكهرباء'
                      : 'Freeze Validity on Outage / Blackout'}
                  </span>
                  <input
                    type="checkbox"
                    checked={freezeOnOutage}
                    onChange={(e) => setFreezeOnOutage(e.target.checked)}
                    data-testid="rplan-freeze-outage-toggle"
                    className="h-4 w-4 accent-cyan-400 cursor-pointer"
                  />
                </label>
                <p className="text-[11px] text-slate-400">
                  {lang === 'ar'
                    ? 'يعلّق احتساب مدة البطاقة تلقائياً أثناء فترات انقطاع الكهرباء أو الخط الرئيسي.'
                    : 'Automatically pauses validity countdown during tower power or WAN outages.'}
                </p>
              </div>

              <div className="rounded-xl border border-slate-800 bg-[#0B142B]/70 p-3 space-y-2">
                <label className="flex items-center justify-between gap-2 cursor-pointer">
                  <span className="font-bold text-rose-200">
                    {lang === 'ar'
                      ? 'حماية ضد توزيع الراوترات TTL Lock'
                      : 'Anti-Sharing Router Lock (TTL Lock)'}
                  </span>
                  <input
                    type="checkbox"
                    checked={antiSharingTtl}
                    onChange={(e) => setAntiSharingTtl(e.target.checked)}
                    data-testid="rplan-ttl-lock-toggle"
                    className="h-4 w-4 accent-rose-400 cursor-pointer"
                  />
                </label>
                <p className="text-[11px] text-slate-400">
                  {lang === 'ar'
                    ? 'يمنع إعادة توزيع الإنترنت عبر راوتر ثانوي أو نقطة بث خلف المشترك.'
                    : 'Prevents downstream router NAT sharing via RouterOS mangle TTL enforcement.'}
                </p>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2">
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="rounded-xl border border-slate-700 px-4 py-2 text-xs font-bold text-slate-300 hover:bg-slate-800 cursor-pointer"
            >
              {lang === 'ar' ? 'إلغاء التعديل' : 'Cancel'}
            </button>
          )}
          <button
            type="submit"
            className="rounded-xl bg-gradient-to-r from-indigo-400 to-cyan-400 px-5 py-2.5 text-xs font-extrabold text-slate-950 hover:brightness-110 cursor-pointer"
          >
            {editingId
              ? lang === 'ar'
                ? 'حفظ تعديلات الباقة'
                : 'Save Profile Changes'
              : lang === 'ar'
              ? 'إنشاء وحفظ الباقة في السحابة'
              : 'Create & Save Cloud Profile'}
          </button>
        </div>
      </form>
      )}

      {/* Created Profiles Grid */}
      {branchFilterBar}

      <div className="noc-glass rounded-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-cyan-500/20 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-indigo-400" />
            <h3 className="text-sm font-bold text-white">
              {lang === 'ar' ? 'الباقات المسجلة في سحابة الراديوس' : 'Tenant Cloud RADIUS Profiles'}
            </h3>
          </div>
          <span className="font-mono text-xs text-indigo-300 tabular-nums">{plans.length}</span>
        </div>

        {plans.length === 0 ? (
          <p className="p-8 text-center text-xs text-slate-400">
            {lang === 'ar'
              ? 'لا توجد باقات بعد. أنشئ أول باقة من النموذج أعلاه.'
              : 'No profiles created yet. Use the form above to add one.'}
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 p-4">
            {plans.map((p, idx) => (
              <div
                key={`${p.branchId || 'root'}_${p.id}_${idx}`}
                className="rounded-2xl border border-slate-800 bg-[#050A18]/80 p-4 space-y-2.5 hover:border-indigo-400/40 transition"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-mono text-sm font-extrabold text-white truncate" dir="ltr">
                      {p.name}
                    </p>
                    <p className="mt-0.5 text-[11px] font-semibold text-indigo-300">
                      {serviceModeBadge(p.serviceMode)}
                    </p>
                    {p.branchName && (
                      <span className="mt-1 inline-block rounded-md border border-cyan-500/35 bg-cyan-500/10 px-2 py-0.5 text-[10px] font-bold text-cyan-200">
                        {p.branchName}
                      </span>
                    )}
                  </div>
                  <span className="rounded-lg border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-1 font-mono text-xs font-extrabold text-emerald-300 tabular-nums shrink-0">
                    {p.price} {p.currency}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-300">
                  <div>
                    <span className="text-slate-500">{lang === 'ar' ? 'السرعة:' : 'Speed:'}</span>{' '}
                    <span className="font-mono text-cyan-300" dir="ltr">
                      {p.downloadMbps}M / {p.uploadMbps}M
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500">{lang === 'ar' ? 'المدة:' : 'Duration:'}</span>{' '}
                    <span>{formatRadiusDurationLabel(p.durationValue, p.durationUnit, lang)}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">{lang === 'ar' ? 'الكوتا:' : 'Quota:'}</span>{' '}
                    <span className="font-mono">
                      {p.dataQuotaGb > 0 ? `${p.dataQuotaGb} GB` : lang === 'ar' ? 'مفتوح' : 'Unlimited'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500">{lang === 'ar' ? 'الأجهزة:' : 'Devices:'}</span>{' '}
                    <span className="font-mono">{p.sharedUsers}</span>
                  </div>
                </div>

                <div className="text-[10px] font-mono text-slate-400 bg-slate-950/70 rounded-lg px-2.5 py-1.5 truncate" dir="ltr">
                  Rate-Limit: {computePlanRateLimitString(p)} ·{' '}
                  {p.validityMode === 'calendar' ? 'Calendar' : 'Active-Uptime'}
                </div>

                {(p.nightBoostEnabled ||
                  p.macLockEnabled ||
                  p.fupEnabled ||
                  p.rolloverEnabled ||
                  p.freezeOnOutage ||
                  p.antiSharingTtl) && (
                  <div className="flex flex-wrap gap-1.5 text-[10px]">
                    {p.nightBoostEnabled && (
                      <span className="rounded-md bg-cyan-500/15 px-2 py-0.5 text-cyan-300 font-semibold">
                        Night Boost
                      </span>
                    )}
                    {p.macLockEnabled && (
                      <span className="rounded-md bg-amber-500/15 px-2 py-0.5 text-amber-300 font-semibold">
                        MAC Lock
                      </span>
                    )}
                    {p.fupEnabled && (
                      <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-emerald-300 font-semibold">
                        FUP {p.fupDownMbps}M
                      </span>
                    )}
                    {p.rolloverEnabled && (
                      <span className="rounded-md bg-indigo-500/15 px-2 py-0.5 text-indigo-300 font-semibold">
                        Rollover
                      </span>
                    )}
                    {p.freezeOnOutage && (
                      <span className="rounded-md bg-sky-500/15 px-2 py-0.5 text-sky-300 font-semibold">
                        {lang === 'ar' ? 'تجميد الانقطاع' : 'Outage Freeze'}
                      </span>
                    )}
                    {p.antiSharingTtl && (
                      <span className="rounded-md bg-rose-500/15 px-2 py-0.5 text-rose-300 font-semibold">
                        TTL Lock
                      </span>
                    )}
                  </div>
                )}

                {!readOnly && (
                <div className="flex items-center justify-end gap-1.5 pt-1 border-t border-slate-800/80">
                  <button
                    type="button"
                    onClick={() => handleEdit(p)}
                    aria-label={`Edit profile ${p.name}`}
                    className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-cyan-300 hover:border-cyan-400/50 cursor-pointer"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(p)}
                    aria-label={`Delete profile ${p.name}`}
                    className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-1.5 text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
