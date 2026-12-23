import React, { useMemo, useState } from 'react';
import { Activity, Download, ReceiptText, Search } from 'lucide-react';
import {
  CurrencyCode,
  Language,
  RadiusPppoeSubscriber,
  RadiusSessionLog,
  RadiusVoucher,
} from '../../../types/mikrocore';
import { computeRadiusKpis } from '../../../engine/radiusEngine';

interface RadiusReportsTabProps {
  lang: Language;
  sessions: RadiusSessionLog[];
  vouchers: RadiusVoucher[];
  subscribers: RadiusPppoeSubscriber[];
}

function formatGb(bytes: number): string {
  return `${(Math.max(0, bytes) / 1_073_741_824).toFixed(2)} GB`;
}

export const RadiusReportsTab: React.FC<RadiusReportsTabProps> = ({
  lang,
  sessions,
  vouchers,
  subscribers,
}) => {
  const [serviceFilter, setServiceFilter] = useState<'all' | 'hotspot' | 'pppoe'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [period, setPeriod] = useState<'daily' | 'monthly'>('daily');

  const periodVouchers = useMemo(() => {
    const now = Date.now();
    const todayYmd = new Date(now).toISOString().slice(0, 10);
    const thirtyDaysAgoMs = now - 30 * 86_400_000;
    return vouchers.filter((v) => {
      if (!v.createdAt) return period === 'monthly';
      if (period === 'daily') {
        return v.createdAt.slice(0, 10) === todayYmd;
      }
      const createdMs = Date.parse(v.createdAt);
      return Number.isNaN(createdMs) ? true : createdMs >= thirtyDaysAgoMs;
    });
  }, [vouchers, period]);

  const kpis = useMemo(
    () => computeRadiusKpis({ vouchers: periodVouchers, subscribers, sessions }),
    [periodVouchers, subscribers, sessions]
  );

  const filteredSessions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sessions.filter((s) => {
      if (serviceFilter !== 'all' && s.service !== serviceFilter) return false;
      if (!q) return true;
      return (
        s.username.toLowerCase().includes(q) ||
        s.ipAddress.toLowerCase().includes(q) ||
        s.macAddress.toLowerCase().includes(q)
      );
    });
  }, [sessions, serviceFilter, searchQuery]);

  const totalConsumptionBytes = useMemo(
    () => sessions.reduce((sum, s) => sum + (s.rxBytes || 0) + (s.txBytes || 0), 0),
    [sessions]
  );

  const currencies: CurrencyCode[] = ['USD', 'SYP', 'TRY'];

  const handleExportCsv = () => {
    const csvCell = (val: string | number) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const header = 'Username,Service,IP,MAC,Status,RX_Bytes,TX_Bytes,Duration_Sec,StartTime\n';
    const rows = filteredSessions
      .map((s) =>
        [
          csvCell(s.username),
          csvCell(s.service),
          csvCell(s.ipAddress),
          csvCell(s.macAddress),
          csvCell(s.status),
          s.rxBytes,
          s.txBytes,
          s.durationSeconds,
          csvCell(s.startTime),
        ].join(',')
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Shaban_RADIUS_Sessions_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="space-y-5">
      {/* Financial Revenue Reports Grouped by Currency */}
      <div className="noc-glass rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-bold text-emerald-300 flex items-center gap-2">
            <ReceiptText className="h-4 w-4" />
            <span>
              {lang === 'ar'
                ? 'التقارير المالية المجمعة حسب العملة (نقدي + ذمم)'
                : 'Financial Revenue Reports Grouped by Currency (Cash vs Debt)'}
            </span>
          </h3>

          <div className="flex items-center gap-1 rounded-xl border border-slate-700 bg-[#050A18] p-1 text-xs">
            <button
              type="button"
              onClick={() => setPeriod('daily')}
              className={`rounded-lg px-3 py-1 font-bold cursor-pointer ${
                period === 'daily' ? 'bg-indigo-400 text-slate-950' : 'text-slate-300'
              }`}
            >
              {lang === 'ar' ? 'يومي' : 'Daily'}
            </button>
            <button
              type="button"
              onClick={() => setPeriod('monthly')}
              className={`rounded-lg px-3 py-1 font-bold cursor-pointer ${
                period === 'monthly' ? 'bg-indigo-400 text-slate-950' : 'text-slate-300'
              }`}
            >
              {lang === 'ar' ? 'شهري' : 'Monthly'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {currencies.map((cur) => {
            const cash = kpis.cashRevenueByCurrency[cur] || 0;
            const debt = kpis.debtRevenueByCurrency[cur] || 0;
            const total = cash + debt;
            return (
              <div
                key={cur}
                className="rounded-2xl border border-slate-800 bg-[#050A18]/80 p-4 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-extrabold text-indigo-300">{cur}</span>
                  <span className="text-[11px] text-slate-400">
                    {period === 'daily'
                      ? lang === 'ar'
                        ? 'تقرير اليوم'
                        : 'Today'
                      : lang === 'ar'
                      ? 'التراكمي الشهري'
                      : 'Monthly Total'}
                  </span>
                </div>
                <p className="font-mono text-xl font-black text-white tabular-nums" dir="ltr">
                  {total.toLocaleString()} {cur}
                </p>
                <div className="flex items-center justify-between text-[11px] pt-1 border-t border-slate-800">
                  <span className="text-emerald-300">
                    {lang === 'ar' ? 'نقدي:' : 'Cash:'} {cash.toLocaleString()}
                  </span>
                  <span className="text-amber-300">
                    {lang === 'ar' ? 'ذمم:' : 'Debt:'} {debt.toLocaleString()}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Active & Historical Session Logs */}
      <div className="noc-glass rounded-2xl overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-cyan-500/20 px-4 py-3">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-cyan-400" />
            <span className="text-sm font-bold text-white">
              {lang === 'ar'
                ? 'سجل الجلسات واستهلاك البيانات (RADIUS Accounting)'
                : 'Active & Historical Session Logs'}
            </span>
            <span className="font-mono text-xs text-cyan-300 tabular-nums" dir="ltr">
              {formatGb(totalConsumptionBytes)}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute top-2.5 start-3" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={lang === 'ar' ? 'بحث بالمستخدم أو IP...' : 'Search user / IP...'}
                className="rounded-xl border border-slate-700 bg-[#050A18]/85 ps-8 pe-3 py-1.5 text-xs text-white"
              />
            </div>
            <select
              aria-label={lang === 'ar' ? 'نوع الخدمة' : 'Service Filter'}
              value={serviceFilter}
              onChange={(e) => setServiceFilter(e.target.value as 'all' | 'hotspot' | 'pppoe')}
              className="rounded-xl border border-slate-700 bg-[#050A18]/85 px-3 py-1.5 text-xs text-white"
            >
              <option value="all">{lang === 'ar' ? 'الكل' : 'All'}</option>
              <option value="hotspot">Hotspot</option>
              <option value="pppoe">PPPoE</option>
            </select>
            <button
              type="button"
              onClick={handleExportCsv}
              className="flex items-center gap-1.5 rounded-xl border border-cyan-500/35 bg-cyan-500/15 px-3 py-1.5 text-xs font-bold text-cyan-200 hover:bg-cyan-500/25 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>CSV</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead className="border-b border-slate-800 bg-slate-950/70 text-slate-400">
              <tr>
                <th className="px-4 py-3 text-start">{lang === 'ar' ? 'المستخدم' : 'Username'}</th>
                <th className="px-4 py-3 text-start">{lang === 'ar' ? 'الخدمة' : 'Service'}</th>
                <th className="px-4 py-3 text-start">IP / MAC</th>
                <th className="px-4 py-3 text-start">{lang === 'ar' ? 'الاستهلاك' : 'Data Usage'}</th>
                <th className="px-4 py-3 text-start">{lang === 'ar' ? 'المدة' : 'Duration'}</th>
                <th className="px-4 py-3 text-end">{lang === 'ar' ? 'الحالة' : 'State'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {filteredSessions.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-xs text-slate-400">
                    {lang === 'ar'
                      ? 'لا توجد جلسات مطابقة للبحث أو الفلتر الحالي.'
                      : 'No sessions match the current search or filter.'}
                  </td>
                </tr>
              ) : (
                filteredSessions.map((s) => (
                  <tr key={s.id} className="hover:bg-indigo-500/5">
                    <td className="px-4 py-2.5 font-mono font-bold text-cyan-300" dir="ltr">
                      {s.username}
                    </td>
                    <td className="px-4 py-2.5 uppercase font-mono text-[11px] text-indigo-300">
                      {s.service}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[11px] text-slate-300" dir="ltr">
                      {s.ipAddress} · {s.macAddress}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs text-emerald-300 tabular-nums" dir="ltr">
                      ↓ {formatGb(s.rxBytes)} / ↑ {formatGb(s.txBytes)}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-slate-300 tabular-nums" dir="ltr">
                      {Math.round(s.durationSeconds / 60)}m
                    </td>
                    <td className="px-4 py-2.5 text-end">
                      <span
                        className={`rounded-lg border px-2 py-0.5 text-[11px] font-bold ${
                          s.status === 'online'
                            ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
                            : 'border-slate-700 bg-slate-900 text-slate-400'
                        }`}
                      >
                        {s.status === 'online'
                          ? lang === 'ar'
                            ? 'نشط 🟢'
                            : 'Online 🟢'
                          : s.terminateCause || (lang === 'ar' ? 'مغلق' : 'Closed')}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
