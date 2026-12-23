import React, { useMemo, useState } from 'react';
import {
  KeyRound,
  Ban,
  CheckCircle2,
  Printer,
  QrCode,
  RotateCcw,
  Search,
  Ticket,
  Trash2,
  UserCheck,
} from 'lucide-react';
import {
  Language,
  RadiusCardDesignConfig,
  RadiusPlan,
  RadiusReseller,
  RadiusVoucher,
  RadiusVoucherMode,
  RadiusVoucherStatus,
} from '../../../types/mikrocore';
import {
  DetectedHotspotHost,
  formatRadiusDurationLabel,
  generateRadiusVoucherBatch,
} from '../../../engine/radiusEngine';
import { BranchTaggedVoucher } from '../../../engine/branchEngine';
import { RouterActiveSession } from '../../../utils/firebaseCloud';
import { RadiusPrintDesigner } from './RadiusPrintDesigner';

type VoucherStatusFilter = 'all' | 'online_now' | 'offline_active' | RadiusVoucherStatus;

interface RadiusVouchersTabProps {
  lang: Language;
  plans: RadiusPlan[];
  vouchers: BranchTaggedVoucher[];
  onSaveVouchers: (next: RadiusVoucher[]) => void;
  resellers: RadiusReseller[];
  onSaveResellers: (next: RadiusReseller[]) => void;
  cardDesign: RadiusCardDesignConfig;
  onUpdateCardDesign: (next: RadiusCardDesignConfig) => void;
  branchFilterBar?: React.ReactNode;
  onGenerateVouchersBatch?: (generated: RadiusVoucher[]) => void;
  onUpdateTaggedVoucher?: (voucher: BranchTaggedVoucher) => void;
  onClearVisibleVouchers?: () => void;
  activeSessions?: RouterActiveSession[];
  autoHotspotHost?: string;
  autoHotspotSource?: DetectedHotspotHost['source'];
  readOnly?: boolean;
}

export const RadiusVouchersTab: React.FC<RadiusVouchersTabProps> = ({
  lang,
  plans,
  vouchers,
  onSaveVouchers,
  resellers,
  onSaveResellers,
  cardDesign,
  onUpdateCardDesign,
  branchFilterBar,
  onGenerateVouchersBatch,
  onUpdateTaggedVoucher,
  onClearVisibleVouchers,
  activeSessions = [],
  autoHotspotHost,
  autoHotspotSource,
  readOnly = false,
}) => {
  const availablePlans = useMemo(
    () => plans.filter((p) => p.serviceMode === 'hotspot' || p.serviceMode === 'both'),
    [plans]
  );
  const selectablePlans = availablePlans.length > 0 ? availablePlans : plans;

  const [subView, setSubView] = useState<'batch' | 'designer'>('batch');
  const [selectedPlanId, setSelectedPlanId] = useState<string>(selectablePlans[0]?.id || '');
  const [batchCount, setBatchCount] = useState(24);
  const [voucherMode, setVoucherMode] = useState<RadiusVoucherMode>('pin_only');
  const [charsetMode, setCharsetMode] = useState<'numeric' | 'alphanumeric'>('alphanumeric');
  const [codeLength, setCodeLength] = useState(6);
  const [prefix, setPrefix] = useState('MC-');
  const [paymentType, setPaymentType] = useState<'cash' | 'debt'>('cash');
  const [resellerId, setResellerId] = useState<string>(resellers[0]?.id || '');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<VoucherStatusFilter>('all');
  const [batchNotice, setBatchNotice] = useState('');

  const liveSessionMap = useMemo(() => {
    const map = new Map<string, RouterActiveSession>();
    for (const session of activeSessions) {
      const key = session.user.trim().toLowerCase();
      if (key) map.set(key, session);
    }
    return map;
  }, [activeSessions]);

  const selectedPlan =
    selectablePlans.find((p) => p.id === selectedPlanId) || selectablePlans[0] || null;

  const handleGenerate = (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly || !selectedPlan) return;

    const assignedReseller =
      paymentType === 'debt'
        ? resellers.find((r) => r.id === resellerId) || resellers[0]
        : undefined;

    const existingCodes = new Set(vouchers.map((v) => v.code));
    const generated = generateRadiusVoucherBatch({
      count: batchCount,
      prefix,
      codeLength,
      charsetMode,
      usernameOnly: voucherMode === 'pin_only',
      voucherMode,
      plan: selectedPlan,
      paymentType,
      reseller: assignedReseller,
      existingCodes,
    });

    if (onGenerateVouchersBatch) {
      onGenerateVouchersBatch(generated);
    } else {
      const nextVouchers = [...generated, ...vouchers].slice(0, 1000);
      onSaveVouchers(nextVouchers);
    }

    if (assignedReseller) {
      const addedValue = generated.reduce((s, v) => s + (Number(v.price) || 0), 0);
      const nextResellers = resellers.map((r) =>
        r.id === assignedReseller.id
          ? {
              ...r,
              vouchersAllocated: r.vouchersAllocated + generated.length,
              debtUsd:
                selectedPlan.currency === 'USD'
                  ? Number((r.debtUsd + addedValue).toFixed(2))
                  : r.debtUsd,
            }
          : r
      );
      onSaveResellers(nextResellers);
    }

    setBatchNotice(
      lang === 'ar'
        ? `تم توليد ${generated.length} بطاقة على باقة ${selectedPlan.name} وحفظها في /radius_data ✅`
        : `Generated ${generated.length} vouchers on ${selectedPlan.name} ✅`
    );
    setTimeout(() => setBatchNotice(''), 4000);
  };

  const handleToggleBlock = (voucher: BranchTaggedVoucher) => {
    if (readOnly) return;
    const nextStatus: RadiusVoucherStatus =
      voucher.status === 'blocked' ? 'new' : 'blocked';
    const updated: BranchTaggedVoucher = { ...voucher, status: nextStatus };
    if (onUpdateTaggedVoucher) {
      onUpdateTaggedVoucher(updated);
    } else {
      onSaveVouchers(
        vouchers.map((v) => (v.id === voucher.id ? updated : v))
      );
    }
  };

  const handleResetVoucher = (voucher: BranchTaggedVoucher) => {
    if (readOnly) return;
    const resetItem: BranchTaggedVoucher = {
      ...voucher,
      status: 'new',
      usedBytes: 0,
      uptimeSeconds: 0,
      firstLoginAt: undefined,
      expiresAt: undefined,
    };
    if (onUpdateTaggedVoucher) {
      onUpdateTaggedVoucher(resetItem);
    } else {
      onSaveVouchers(
        vouchers.map((v) => (v.id === voucher.id ? resetItem : v))
      );
    }
  };

  const filteredVouchers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return vouchers.filter((v) => {
      const liveSession = liveSessionMap.get(v.code.trim().toLowerCase());
      if (statusFilter === 'online_now') {
        if (!liveSession) return false;
      } else if (statusFilter === 'offline_active') {
        if (v.status !== 'active' || liveSession) return false;
      } else if (statusFilter !== 'all' && v.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        v.code.toLowerCase().includes(q) ||
        v.planName.toLowerCase().includes(q) ||
        (v.resellerName || '').toLowerCase().includes(q) ||
        (liveSession?.address || '').toLowerCase().includes(q)
      );
    });
  }, [vouchers, searchQuery, statusFilter, liveSessionMap]);

  const statusPill = (v: BranchTaggedVoucher, liveSession?: RouterActiveSession) => {
    if (liveSession && v.status !== 'blocked' && v.status !== 'expired') {
      return (
        <div className="space-y-0.5">
          <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-bold text-emerald-300">
            {lang === 'ar' ? 'متصل الآن 🟢' : 'Online 🟢'}
          </span>
          <p className="font-mono text-[10px] text-cyan-300" dir="ltr">
            {liveSession.address || '—'} · {liveSession.uptime || '0s'}
          </p>
        </div>
      );
    }
    if (v.status === 'new') {
      return (
        <span className="inline-flex items-center gap-1 rounded-lg border border-indigo-400/35 bg-indigo-500/15 px-2 py-0.5 text-[11px] font-bold text-indigo-200">
          {lang === 'ar' ? 'جديدة / غير مستخدمة' : 'Unused'}
        </span>
      );
    }
    if (v.status === 'active') {
      return (
        <div className="space-y-0.5">
          <span className="inline-flex items-center gap-1 rounded-lg border border-slate-600 bg-slate-800/80 px-2 py-0.5 text-[11px] font-bold text-slate-300">
            {lang === 'ar' ? 'غير متصل ⚪' : 'Offline ⚪'}
          </span>
          {v.firstLoginAt && (
            <p className="font-mono text-[10px] text-slate-400" dir="ltr">
              {v.firstLoginAt.slice(0, 16).replace('T', ' ')}
            </p>
          )}
        </div>
      );
    }
    if (v.status === 'blocked') {
      return (
        <span className="inline-flex items-center gap-1 rounded-lg border border-amber-500/35 bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-300">
          {lang === 'ar' ? 'محظورة 🛑' : 'Blocked 🛑'}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-500/15 px-2 py-0.5 text-[11px] font-bold text-rose-300">
        {lang === 'ar' ? 'منتهية 🔴' : 'Expired 🔴'}
      </span>
    );
  };

  return (
    <div className="space-y-5">
      {/* Sub-view Switcher */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 rounded-xl border border-indigo-500/25 bg-[#0B142B] p-1">
          <button
            type="button"
            onClick={() => setSubView('batch')}
            className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
              subView === 'batch' ? 'bg-indigo-400 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            <Ticket className="h-3.5 w-3.5" />
            <span>{lang === 'ar' ? 'مولّد الدفعات وسجل البطاقات' : 'Batch Generator & Vouchers'}</span>
          </button>
          <button
            type="button"
            onClick={() => setSubView('designer')}
            className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
              subView === 'designer' ? 'bg-indigo-400 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            <Printer className="h-3.5 w-3.5" />
            <span>{lang === 'ar' ? 'مصمم البطاقات والطباعة 🖨️' : 'Custom Designer & Print 🖨️'}</span>
          </button>
        </div>

        <span className="text-xs text-slate-400">
          {lang === 'ar'
            ? `إجمالي البطاقات السحابية: ${vouchers.length}`
            : `Total Cloud Vouchers: ${vouchers.length}`}
        </span>
      </div>

      {subView === 'designer' ? (
        <RadiusPrintDesigner
          lang={lang}
          vouchers={vouchers}
          design={cardDesign}
          onUpdateDesign={onUpdateCardDesign}
          autoHotspotHost={autoHotspotHost}
          autoHotspotSource={autoHotspotSource}
          readOnly={readOnly}
        />
      ) : (
        <div className="space-y-6">
          {/* Batch Generator Form */}
          {!readOnly && (
          <form onSubmit={handleGenerate} className="noc-glass rounded-2xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-indigo-300 flex items-center gap-2">
                <Ticket className="h-4 w-4" />
                <span>
                  {lang === 'ar'
                    ? 'توليد دفعة بطاقات هوتسبوت سحابية (1 - 1,000)'
                    : 'Cloud Hotspot Voucher Batch Generator (1 - 1,000)'}
                </span>
              </h3>
              {selectedPlan && (
                <span className="font-mono text-[11px] text-cyan-300" dir="ltr">
                  {selectedPlan.downloadMbps}M/{selectedPlan.uploadMbps}M ·{' '}
                  {formatRadiusDurationLabel(selectedPlan.durationValue, selectedPlan.durationUnit, lang)} ·{' '}
                  {selectedPlan.price} {selectedPlan.currency}
                </span>
              )}
            </div>

            {batchNotice && (
              <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2 text-xs font-semibold text-emerald-200">
                {batchNotice}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label htmlFor="rv-plan" className="mb-1 block text-[11px] font-semibold text-slate-400">
                  {lang === 'ar' ? 'الباقة (من بروفايلاتك)' : 'Profile / Plan'}
                </label>
                <select
                  id="rv-plan"
                  value={selectedPlan?.id || ''}
                  onChange={(e) => setSelectedPlanId(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-[#050A18]/85 px-3 py-2 text-xs text-white"
                >
                  {selectablePlans.map((p, idx) => (
                    <option
                      key={`${(p as { branchId?: string }).branchId || 'root'}_${p.id}_${idx}`}
                      value={p.id}
                    >
                      {p.name} ({p.downloadMbps}M/{p.uploadMbps}M · {p.price} {p.currency})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="rv-count" className="mb-1 block text-[11px] font-semibold text-slate-400">
                  {lang === 'ar' ? 'عدد البطاقات (1 - 1000)' : 'Batch Count (1-1000)'}
                </label>
                <input
                  id="rv-count"
                  type="number"
                  min={1}
                  max={1000}
                  value={batchCount}
                  onChange={(e) => setBatchCount(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-700 bg-[#050A18]/85 px-3 py-2 font-mono text-xs text-white tabular-nums"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-400">
                  {lang === 'ar' ? 'نمط البطاقة والدخول' : 'Voucher Mode'}
                </label>
                <div
                  role="radiogroup"
                  aria-label={lang === 'ar' ? 'نمط البطاقة' : 'Voucher Mode'}
                  className="grid grid-cols-3 gap-1 rounded-xl border border-slate-700 bg-[#050A18]/85 p-1"
                >
                  {(
                    [
                      {
                        id: 'qr_only' as RadiusVoucherMode,
                        icon: <QrCode className="h-3.5 w-3.5 shrink-0" />,
                        ar: 'QR فقط',
                        en: 'QR Only',
                      },
                      {
                        id: 'pin_only' as RadiusVoucherMode,
                        icon: <UserCheck className="h-3.5 w-3.5 shrink-0" />,
                        ar: 'يوزر فقط',
                        en: 'PIN Only',
                      },
                      {
                        id: 'user_pass' as RadiusVoucherMode,
                        icon: <KeyRound className="h-3.5 w-3.5 shrink-0" />,
                        ar: 'يوزر + باس',
                        en: 'User+Pass',
                      },
                    ] as const
                  ).map((m) => {
                    const active = voucherMode === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => setVoucherMode(m.id)}
                        className={`flex items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-bold transition cursor-pointer whitespace-nowrap ${
                          active
                            ? 'bg-cyan-400 text-slate-950 shadow-sm'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        {m.icon}
                        <span>{lang === 'ar' ? m.ar : m.en}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label htmlFor="rv-charset" className="mb-1 block text-[11px] font-semibold text-slate-400">
                  {lang === 'ar' ? 'نوع الأحرف' : 'Charset'}
                </label>
                <select
                  id="rv-charset"
                  value={charsetMode}
                  onChange={(e) => setCharsetMode(e.target.value as 'numeric' | 'alphanumeric')}
                  className="w-full rounded-xl border border-slate-700 bg-[#050A18]/85 px-3 py-2 text-xs text-white"
                >
                  <option value="alphanumeric">
                    {lang === 'ar' ? 'أرقام + حروف' : 'Alphanumeric'}
                  </option>
                  <option value="numeric">{lang === 'ar' ? 'أرقام فقط' : 'Numeric Only'}</option>
                </select>
              </div>

              <div>
                <label htmlFor="rv-prefix" className="mb-1 block text-[11px] font-semibold text-slate-400">
                  {lang === 'ar' ? 'البادئة (Prefix)' : 'Custom Prefix'}
                </label>
                <input
                  id="rv-prefix"
                  type="text"
                  value={prefix}
                  onChange={(e) => setPrefix(e.target.value)}
                  dir="ltr"
                  className="w-full rounded-xl border border-slate-700 bg-[#050A18]/85 px-3 py-2 font-mono text-xs text-white"
                />
              </div>

              <div>
                <label htmlFor="rv-length" className="mb-1 block text-[11px] font-semibold text-slate-400">
                  {lang === 'ar' ? 'طول الرمز' : 'Code Length'}
                </label>
                <input
                  id="rv-length"
                  type="number"
                  min={4}
                  max={12}
                  value={codeLength}
                  onChange={(e) => setCodeLength(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-700 bg-[#050A18]/85 px-3 py-2 font-mono text-xs text-white tabular-nums"
                />
              </div>

              <div>
                <label htmlFor="rv-payment" className="mb-1 block text-[11px] font-semibold text-slate-400">
                  {lang === 'ar' ? 'طريقة الدفع / التوزيع' : 'Payment / Assignment'}
                </label>
                <select
                  id="rv-payment"
                  value={paymentType}
                  onChange={(e) => setPaymentType(e.target.value as 'cash' | 'debt')}
                  className="w-full rounded-xl border border-slate-700 bg-[#050A18]/85 px-3 py-2 text-xs text-white"
                >
                  <option value="cash">{lang === 'ar' ? 'نقدي مباشر (Cash)' : 'Cash Direct'}</option>
                  <option value="debt">
                    {lang === 'ar' ? 'آجل / ذمة موزع (Debt / Reseller)' : 'Debt / Reseller'}
                  </option>
                </select>
              </div>

              {paymentType === 'debt' ? (
                <div>
                  <label htmlFor="rv-reseller" className="mb-1 block text-[11px] font-semibold text-slate-400">
                    {lang === 'ar' ? 'الموزع المستلم' : 'Assigned Reseller'}
                  </label>
                  <select
                    id="rv-reseller"
                    value={resellerId}
                    onChange={(e) => setResellerId(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-[#050A18]/85 px-3 py-2 text-xs text-white"
                  >
                    {resellers.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name} ({r.shopName})
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="flex items-end">
                  <button
                    type="submit"
                    disabled={!selectedPlan}
                    className="w-full rounded-xl bg-gradient-to-r from-indigo-400 via-cyan-400 to-emerald-400 px-4 py-2.5 text-xs font-extrabold text-slate-950 hover:brightness-110 disabled:opacity-40 cursor-pointer"
                  >
                    {lang === 'ar' ? `توليد ${batchCount} بطاقة 🚀` : `Generate ${batchCount} Vouchers 🚀`}
                  </button>
                </div>
              )}
            </div>

            {paymentType === 'debt' && (
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={!selectedPlan}
                  className="rounded-xl bg-gradient-to-r from-indigo-400 via-cyan-400 to-emerald-400 px-6 py-2.5 text-xs font-extrabold text-slate-950 hover:brightness-110 disabled:opacity-40 cursor-pointer"
                >
                  {lang === 'ar' ? `توليد وتخصيص ${batchCount} بطاقة للموزع 🚀` : `Generate & Allocate ${batchCount} Vouchers 🚀`}
                </button>
              </div>
            )}
          </form>
          )}

          {/* Optional Master Reseller Branch Filter Bar */}
          {branchFilterBar}

          {/* Searchable Vouchers Table */}
          <div className="noc-glass rounded-2xl overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-cyan-500/20 px-4 py-3">
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-white">
                  {lang === 'ar' ? 'بطاقات الهوتسبوت السحابية' : 'Cloud Hotspot Vouchers'}
                </span>
                <span className="font-mono text-xs text-indigo-300 tabular-nums">
                  ({filteredVouchers.length})
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="h-3.5 w-3.5 text-slate-400 absolute top-2.5 start-3" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={lang === 'ar' ? 'بحث بالكود أو الموزع...' : 'Search code/reseller...'}
                    className="rounded-xl border border-slate-700 bg-[#050A18]/85 ps-8 pe-3 py-1.5 text-xs text-white outline-none focus:border-indigo-400"
                  />
                </div>

                <select
                  aria-label={lang === 'ar' ? 'تصفية الحالة' : 'Filter Status'}
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as VoucherStatusFilter)}
                  className="rounded-xl border border-slate-700 bg-[#050A18]/85 px-3 py-1.5 text-xs text-white"
                >
                  <option value="all">{lang === 'ar' ? 'كل الحالات' : 'All Statuses'}</option>
                  <option value="online_now">{lang === 'ar' ? 'متصل الآن 🟢' : 'Online Now 🟢'}</option>
                  <option value="offline_active">{lang === 'ar' ? 'مفعل / غير متصل ⚪' : 'Active / Offline ⚪'}</option>
                  <option value="new">{lang === 'ar' ? 'جديدة / غير مستخدمة' : 'Unused'}</option>
                  <option value="active">{lang === 'ar' ? 'شغالة (كلها)' : 'Active (All)'}</option>
                  <option value="expired">{lang === 'ar' ? 'منتهية 🔴' : 'Expired 🔴'}</option>
                  <option value="blocked">{lang === 'ar' ? 'محظورة 🛑' : 'Blocked 🛑'}</option>
                </select>

                <button
                  type="button"
                  onClick={() => setSubView('designer')}
                  className="flex items-center gap-1.5 rounded-xl border border-cyan-400/45 bg-cyan-500/15 px-3 py-1.5 text-xs font-bold text-cyan-200 hover:bg-cyan-500/25 cursor-pointer"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>{lang === 'ar' ? 'طباعة وتصميم 🖨️' : 'Design & Print 🖨️'}</span>
                </button>

                {!readOnly && vouchers.length > 0 && (
                  <button
                    type="button"
                    onClick={() => (onClearVisibleVouchers ? onClearVisibleVouchers() : onSaveVouchers([]))}
                    className="flex items-center gap-1 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-1.5 text-xs font-bold text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>{lang === 'ar' ? 'مسح الكل' : 'Clear'}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Quick Status Filter Pills */}
            <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-800/70 px-4 py-2 bg-[#050A18]/40">
              {(
                [
                  { id: 'all', ar: 'الكل', en: 'All' },
                  { id: 'online_now', ar: 'متصل الآن 🟢', en: 'Online 🟢' },
                  { id: 'offline_active', ar: 'غير متصل ⚪', en: 'Offline ⚪' },
                  { id: 'new', ar: 'غير مستخدمة', en: 'Unused' },
                  { id: 'expired', ar: 'منتهي 🔴', en: 'Expired 🔴' },
                  { id: 'blocked', ar: 'محظورة 🛑', en: 'Blocked 🛑' },
                ] as const
              ).map((pill) => {
                const active = statusFilter === pill.id;
                return (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setStatusFilter(pill.id)}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                      active
                        ? 'border-cyan-400 bg-cyan-400/20 text-cyan-200'
                        : 'border-slate-800 bg-slate-900/60 text-slate-400 hover:text-white'
                    }`}
                  >
                    {lang === 'ar' ? pill.ar : pill.en}
                  </button>
                );
              })}
            </div>

            {filteredVouchers.length === 0 ? (
              <p className="p-8 text-center text-xs text-slate-400">
                {lang === 'ar'
                  ? 'لا توجد بطاقات مطابقة للبحث.'
                  : 'No vouchers match the current filter.'}
              </p>
            ) : (
              <div className="max-h-96 overflow-auto">
                <table className="w-full text-start text-xs">
                  <thead className="sticky top-0 bg-slate-950/95 text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="px-4 py-2.5 text-start">{lang === 'ar' ? 'الكود' : 'Code'}</th>
                      <th className="px-4 py-2.5 text-start">{lang === 'ar' ? 'السر' : 'Pass'}</th>
                      <th className="px-4 py-2.5 text-start">{lang === 'ar' ? 'الباقة' : 'Plan'}</th>
                      <th className="px-4 py-2.5 text-start">{lang === 'ar' ? 'الحالة' : 'Status'}</th>
                      <th className="px-4 py-2.5 text-start">{lang === 'ar' ? 'الدفع / الموزع' : 'Payment'}</th>
                      <th className="px-4 py-2.5 text-start">{lang === 'ar' ? 'السعر' : 'Price'}</th>
                      {!readOnly && (
                        <th className="px-4 py-2.5 text-end">{lang === 'ar' ? 'إجراءات' : 'Actions'}</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {filteredVouchers.slice(0, 150).map((v, idx) => (
                      <tr key={`${v.branchId || 'root'}_${v.id}_${idx}`} className="hover:bg-indigo-500/5">
                        <td className="px-4 py-2.5 font-mono font-bold text-cyan-300" dir="ltr">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span>{v.code}</span>
                            {v.branchName && (
                              <span className="rounded-md border border-cyan-500/35 bg-cyan-500/10 px-1.5 py-0.5 font-sans text-[10px] font-bold text-cyan-200">
                                {v.branchName}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-2.5 font-mono text-slate-300" dir="ltr">
                          {v.voucherMode === 'qr_only' ? (
                            <span className="inline-flex items-center gap-1 rounded-md border border-cyan-400/35 bg-cyan-500/12 px-2 py-0.5 font-sans text-[10px] font-bold text-cyan-200">
                              <QrCode className="h-3 w-3" />
                              {lang === 'ar' ? 'QR فقط' : 'QR Only'}
                            </span>
                          ) : v.usernameOnly ? (
                            '—'
                          ) : (
                            v.password
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-slate-200">
                          {v.planName} <span className="text-[10px] text-slate-400">({v.speedLabel})</span>
                        </td>
                        <td className="px-4 py-2.5">
                          {statusPill(v, liveSessionMap.get(v.code.trim().toLowerCase()))}
                        </td>
                        <td className="px-4 py-2.5 text-slate-300">
                          {v.paymentType === 'debt'
                            ? `${lang === 'ar' ? 'آجل' : 'Debt'}${v.resellerName ? ` · ${v.resellerName}` : ''}`
                            : lang === 'ar'
                            ? 'نقدي'
                            : 'Cash'}
                        </td>
                        <td className="px-4 py-2.5 font-mono font-bold text-white tabular-nums" dir="ltr">
                          {v.price} {v.currency}
                        </td>
                        {!readOnly && (
                        <td className="px-4 py-2.5">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleToggleBlock(v)}
                              aria-label={`${v.status === 'blocked' ? 'Unblock' : 'Block'} ${v.code}`}
                              title={
                                v.status === 'blocked'
                                  ? lang === 'ar'
                                    ? 'إلغاء الحظر'
                                    : 'Unblock'
                                  : lang === 'ar'
                                  ? 'حظر البطاقة 🛑'
                                  : 'Block Voucher 🛑'
                              }
                              className={`rounded-lg border px-2 py-1 text-[11px] font-bold cursor-pointer ${
                                v.status === 'blocked'
                                  ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                                  : 'border-rose-500/35 bg-rose-500/10 text-rose-300'
                              }`}
                            >
                              {v.status === 'blocked' ? (
                                <CheckCircle2 className="h-3.5 w-3.5" />
                              ) : (
                                <Ban className="h-3.5 w-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleResetVoucher(v)}
                              aria-label={`Reset ${v.code}`}
                              title={lang === 'ar' ? 'إعادة تصفير البطاقة 🔄' : 'Reset Voucher 🔄'}
                              className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-cyan-300 hover:border-cyan-400/50 cursor-pointer"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
