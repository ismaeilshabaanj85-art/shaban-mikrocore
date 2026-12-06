import React, { useState } from 'react';
import { Coins, Plus, Store, Ticket, Trash2 } from 'lucide-react';
import {
  CurrencyCode,
  Language,
  RadiusPlan,
  RadiusReseller,
  RadiusVoucher,
} from '../../../types/mikrocore';
import { generateRadiusVoucherBatch } from '../../../engine/radiusEngine';
import { generateUUID, sanitizeInput } from '../../../utils/security';

interface RadiusResellersTabProps {
  lang: Language;
  resellers: RadiusReseller[];
  onSaveResellers: (next: RadiusReseller[]) => void;
  plans: RadiusPlan[];
  vouchers: RadiusVoucher[];
  onSaveVouchers: (next: RadiusVoucher[]) => void;
  readOnly?: boolean;
}

export const RadiusResellersTab: React.FC<RadiusResellersTabProps> = ({
  lang,
  resellers,
  onSaveResellers,
  plans,
  vouchers,
  onSaveVouchers,
  readOnly = false,
}) => {
  const [name, setName] = useState('');
  const [shopName, setShopName] = useState('');
  const [phone, setPhone] = useState('');
  const [creditBalanceUsd, setCreditBalanceUsd] = useState(50);
  const [maxDebtUsd, setMaxDebtUsd] = useState(200);
  const [commissionPercent, setCommissionPercent] = useState(10);
  const [currency, setCurrency] = useState<CurrencyCode>('USD');

  // Batch Allocation to Reseller
  const [targetResellerId, setTargetResellerId] = useState(resellers[0]?.id || '');
  const [allocPlanId, setAllocPlanId] = useState(plans[0]?.id || '');
  const [allocCount, setAllocCount] = useState(20);
  const [allocPayment, setAllocPayment] = useState<'cash' | 'debt'>('debt');
  const [settleAmount, setSettleAmount] = useState(20);
  const [notice, setNotice] = useState('');

  const handleAddReseller = (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) return;
    const cleanName = sanitizeInput(name);
    if (!cleanName) return;
    const item: RadiusReseller = {
      id: generateUUID(),
      name: cleanName,
      shopName: sanitizeInput(shopName) || cleanName,
      phone: sanitizeInput(phone) || '-',
      creditBalanceUsd: Math.max(0, Number(creditBalanceUsd) || 0),
      debtUsd: 0,
      maxDebtUsd: Math.max(10, Number(maxDebtUsd) || 100),
      commissionPercent: Math.max(0, Math.min(50, Number(commissionPercent) || 0)),
      vouchersAllocated: 0,
      vouchersSold: 0,
      currency,
      createdAt: new Date().toISOString(),
    };
    const next = [item, ...resellers];
    onSaveResellers(next);
    setTargetResellerId(item.id);
    setName('');
    setShopName('');
    setPhone('');
  };

  const handleAllocateBatch = (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) return;
    const reseller = resellers.find((r) => r.id === targetResellerId) || resellers[0];
    const plan = plans.find((p) => p.id === allocPlanId) || plans[0];
    if (!reseller || !plan) return;

    const batch = generateRadiusVoucherBatch({
      count: allocCount,
      prefix: 'POS-',
      codeLength: 6,
      charsetMode: 'alphanumeric',
      usernameOnly: true,
      plan,
      paymentType: allocPayment,
      reseller,
      existingCodes: new Set(vouchers.map((v) => v.code)),
    });

    onSaveVouchers([...batch, ...vouchers].slice(0, 1000));

    const totalPrice = batch.reduce((s, v) => s + (Number(v.price) || 0), 0);
    const netAfterComm = totalPrice * (1 - reseller.commissionPercent / 100);
    onSaveResellers(
      resellers.map((r) =>
        r.id === reseller.id
          ? {
              ...r,
              vouchersAllocated: r.vouchersAllocated + batch.length,
              debtUsd:
                allocPayment === 'debt' && plan.currency === 'USD'
                  ? Number((r.debtUsd + netAfterComm).toFixed(2))
                  : r.debtUsd,
              vouchersSold:
                allocPayment === 'cash' ? r.vouchersSold + batch.length : r.vouchersSold,
            }
          : r
      )
    );

    setNotice(
      lang === 'ar'
        ? `تم تسليم ${batch.length} بطاقة للموزع ${reseller.name} (${allocPayment === 'debt' ? 'ذمة/آجل' : 'نقدي'}) ✅`
        : `Allocated ${batch.length} vouchers to ${reseller.name} (${allocPayment}) ✅`
    );
    setTimeout(() => setNotice(''), 4000);
  };

  const handleSettleDebt = (reseller: RadiusReseller) => {
    if (readOnly) return;
    const pay = Math.max(1, Math.min(reseller.debtUsd, Number(settleAmount) || 0));
    if (pay <= 0) return;
    onSaveResellers(
      resellers.map((r) =>
        r.id === reseller.id
          ? {
              ...r,
              debtUsd: Number(Math.max(0, r.debtUsd - pay).toFixed(2)),
              creditBalanceUsd: Number((r.creditBalanceUsd + pay).toFixed(2)),
            }
          : r
      )
    );
    setNotice(
      lang === 'ar'
        ? `تم تسديد $${pay} من ذمة ${reseller.name} بنجاح ✅`
        : `Settled $${pay} for ${reseller.name} ✅`
    );
  };

  return (
    <div className="space-y-5">
      {notice && (
        <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs font-semibold text-emerald-200">
          {notice}
        </div>
      )}

      {!readOnly && (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Add Reseller / POS Shop */}
        <form onSubmit={handleAddReseller} className="noc-glass rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-indigo-300 flex items-center gap-2">
            <Plus className="h-4 w-4" />
            <span>
              {lang === 'ar' ? 'إضافة موزع / نقطة بيع جديدة' : 'Add Sub-Reseller / POS Shop'}
            </span>
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">
                {lang === 'ar' ? 'اسم الموزع' : 'Reseller Name'}
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={lang === 'ar' ? 'محل النور' : 'Noor Shop'}
                className="w-full rounded-xl border border-slate-700 bg-[#050A18]/85 px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">
                {lang === 'ar' ? 'اسم المتجر / النقطة' : 'Shop Name'}
              </label>
              <input
                type="text"
                value={shopName}
                onChange={(e) => setShopName(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-[#050A18]/85 px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">
                {lang === 'ar' ? 'رقم الهاتف' : 'Phone'}
              </label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                dir="ltr"
                className="w-full rounded-xl border border-slate-700 bg-[#050A18]/85 px-3 py-2 font-mono text-xs text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">
                {lang === 'ar' ? 'نسبة العمولة (%)' : 'Commission (%)'}
              </label>
              <input
                type="number"
                min={0}
                max={50}
                value={commissionPercent}
                onChange={(e) => setCommissionPercent(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-700 bg-[#050A18]/85 px-3 py-2 font-mono text-xs text-white tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">
                {lang === 'ar' ? 'الرصيد الافتتاحي ($)' : 'Credit Balance ($)'}
              </label>
              <input
                type="number"
                min={0}
                value={creditBalanceUsd}
                onChange={(e) => setCreditBalanceUsd(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-700 bg-[#050A18]/85 px-3 py-2 font-mono text-xs text-white tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">
                {lang === 'ar' ? 'سقف الدين ($)' : 'Max Debt Limit ($)'}
              </label>
              <input
                type="number"
                min={10}
                value={maxDebtUsd}
                onChange={(e) => setMaxDebtUsd(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-700 bg-[#050A18]/85 px-3 py-2 font-mono text-xs text-white tabular-nums"
              />
            </div>
          </div>

          <button
            type="submit"
            className="w-full rounded-xl bg-gradient-to-r from-indigo-400 to-cyan-400 px-4 py-2.5 text-xs font-extrabold text-slate-950 hover:brightness-110 cursor-pointer"
          >
            {lang === 'ar' ? 'حفظ الموزع الجديد' : 'Create Reseller Account'}
          </button>
        </form>

        {/* Batch Voucher Allocation */}
        <form onSubmit={handleAllocateBatch} className="noc-glass rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-emerald-300 flex items-center gap-2">
            <Ticket className="h-4 w-4" />
            <span>
              {lang === 'ar' ? 'تخصيص دفعة بطاقات لموزع (كاش / ذمة)' : 'Batch Voucher Allocation (Cash vs Debt)'}
            </span>
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">
                {lang === 'ar' ? 'اختر الموزع' : 'Select Reseller'}
              </label>
              <select
                value={targetResellerId}
                onChange={(e) => setTargetResellerId(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-[#050A18]/85 px-3 py-2 text-xs text-white"
              >
                {resellers.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} ({r.shopName})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">
                {lang === 'ar' ? 'اختر الباقة' : 'Select Plan'}
              </label>
              <select
                value={allocPlanId}
                onChange={(e) => setAllocPlanId(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-[#050A18]/85 px-3 py-2 text-xs text-white"
              >
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.price} {p.currency})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">
                {lang === 'ar' ? 'عدد البطاقات' : 'Quantity'}
              </label>
              <input
                type="number"
                min={1}
                max={500}
                value={allocCount}
                onChange={(e) => setAllocCount(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-700 bg-[#050A18]/85 px-3 py-2 font-mono text-xs text-white tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">
                {lang === 'ar' ? 'نوع الحساب' : 'Ledger Type'}
              </label>
              <select
                value={allocPayment}
                onChange={(e) => setAllocPayment(e.target.value as 'cash' | 'debt')}
                className="w-full rounded-xl border border-slate-700 bg-[#050A18]/85 px-3 py-2 text-xs text-white"
              >
                <option value="debt">{lang === 'ar' ? 'ذمة / آجل (Debt)' : 'On Debt'}</option>
                <option value="cash">{lang === 'ar' ? 'مدفوع نقداً (Cash)' : 'Paid Cash'}</option>
              </select>
            </div>
          </div>

          <button
            type="submit"
            disabled={resellers.length === 0 || plans.length === 0}
            className="w-full rounded-xl bg-gradient-to-r from-emerald-400 to-cyan-400 px-4 py-2.5 text-xs font-extrabold text-slate-950 hover:brightness-110 disabled:opacity-40 cursor-pointer"
          >
            {lang === 'ar' ? 'توليد وتسليم الدفعة للموزع 🚀' : 'Allocate Voucher Batch 🚀'}
          </button>

          <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between gap-2 text-xs">
            <span className="text-slate-400">
              {lang === 'ar' ? 'مبلغ تسديد الذمة السريع ($):' : 'Quick Debt Settlement ($):'}
            </span>
            <input
              type="number"
              min={1}
              value={settleAmount}
              onChange={(e) => setSettleAmount(Number(e.target.value))}
              className="w-24 rounded-lg border border-slate-700 bg-[#050A18] px-2.5 py-1 font-mono text-xs text-white"
            />
          </div>
        </form>
      </div>
      )}

      {/* Resellers Ledger Table */}
      <div className="noc-glass rounded-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-cyan-500/20 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Store className="h-4 w-4 text-indigo-400" />
            <h3 className="text-sm font-bold text-white">
              {lang === 'ar' ? 'دفتر الموزعين ونقاط البيع' : 'Resellers & POS Credit/Debt Ledger'}
            </h3>
          </div>
          <span className="font-mono text-xs text-indigo-300">{resellers.length}</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead className="border-b border-slate-800 bg-slate-950/70 text-slate-400">
              <tr>
                <th className="px-4 py-3 text-start">{lang === 'ar' ? 'الموزع / المتجر' : 'Reseller'}</th>
                <th className="px-4 py-3 text-start">{lang === 'ar' ? 'الرصيد' : 'Credit'}</th>
                <th className="px-4 py-3 text-start">{lang === 'ar' ? 'الذمة / السقف' : 'Debt / Limit'}</th>
                <th className="px-4 py-3 text-start">{lang === 'ar' ? 'العمولة' : 'Comm.'}</th>
                <th className="px-4 py-3 text-start">{lang === 'ar' ? 'البطاقات المخصصة' : 'Allocated'}</th>
                {!readOnly && (
                  <th className="px-4 py-3 text-end">{lang === 'ar' ? 'إجراءات' : 'Actions'}</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {resellers.map((r) => (
                <tr key={r.id} className="hover:bg-indigo-500/5">
                  <td className="px-4 py-3">
                    <p className="font-bold text-white">{r.name}</p>
                    <p className="text-[11px] text-slate-400">
                      {r.shopName} · <span dir="ltr">{r.phone}</span>
                    </p>
                  </td>
                  <td className="px-4 py-3 font-mono font-bold text-emerald-300 tabular-nums" dir="ltr">
                    ${r.creditBalanceUsd.toFixed(2)}
                  </td>
                  <td className="px-4 py-3 font-mono tabular-nums" dir="ltr">
                    <span className={r.debtUsd > r.maxDebtUsd * 0.8 ? 'text-rose-400 font-bold' : 'text-amber-300 font-bold'}>
                      ${r.debtUsd.toFixed(2)}
                    </span>{' '}
                    <span className="text-slate-500">/ ${r.maxDebtUsd}</span>
                  </td>
                  <td className="px-4 py-3 font-mono text-cyan-300">{r.commissionPercent}%</td>
                  <td className="px-4 py-3 font-mono text-slate-200 tabular-nums">
                    {r.vouchersAllocated}
                  </td>
                  {!readOnly && (
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1.5">
                      {r.debtUsd > 0 && (
                        <button
                          type="button"
                          onClick={() => handleSettleDebt(r)}
                          className="flex items-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-300 hover:bg-emerald-500/25 cursor-pointer"
                        >
                          <Coins className="h-3 w-3" />
                          <span>{lang === 'ar' ? 'تسديد' : 'Settle'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onSaveResellers(resellers.filter((x) => x.id !== r.id))}
                        aria-label={`Delete reseller ${r.name}`}
                        className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-1.5 text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
