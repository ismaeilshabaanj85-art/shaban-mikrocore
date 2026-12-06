import React, { useMemo, useState } from 'react';
import {
  Ban,
  CalendarPlus,
  Clock,
  Download,
  Edit3,
  Globe,
  MessageCircle,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Unlock,
  Users,
} from 'lucide-react';
import {
  AppMode,
  Language,
  RadiusPlan,
  RadiusPppoeSubscriber,
  RouterProfile,
} from '../../../types/mikrocore';
import {
  buildRadiusCoaKickScript,
  buildSubscriberWhatsAppReminderUrl,
  getSubscriberLifecycleStatus,
} from '../../../engine/radiusEngine';
import {
  RouterActiveSession,
  RouterCloudInventory,
  cloudRequestInventorySync,
  cloudSendAndAwaitRouterCommand,
  cloudSendRouterCommand,
  ensureCpeProxyNatRuleOnce,
  openCustomerRouterPortal,
} from '../../../utils/firebaseCloud';
import { CustomerRouterTarget } from '../../../utils/acsTr069';
import { generateUUID, sanitizeInput } from '../../../utils/security';

interface RadiusPppoeTabProps {
  lang: Language;
  mode: AppMode;
  activeRouter: RouterProfile;
  tenantUuid: string;
  networkTitle: string;
  plans: RadiusPlan[];
  subscribers: RadiusPppoeSubscriber[];
  onSaveSubscribers: (next: RadiusPppoeSubscriber[]) => void;
  liveInventory: RouterCloudInventory | null;
  activeSessions?: RouterActiveSession[];
  onOpenCustomerRouter?: (target: CustomerRouterTarget) => void;
  readOnly?: boolean;
}

export const RadiusPppoeTab: React.FC<RadiusPppoeTabProps> = ({
  lang,
  mode,
  activeRouter,
  tenantUuid,
  networkTitle,
  plans,
  subscribers,
  onSaveSubscribers,
  liveInventory,
  activeSessions = [],
  onOpenCustomerRouter,
  readOnly = false,
}) => {
  const pppoePlans = useMemo(
    () => plans.filter((p) => p.serviceMode === 'pppoe' || p.serviceMode === 'both'),
    [plans]
  );
  const selectablePlans = pppoePlans.length > 0 ? pppoePlans : plans;

  const [editingId, setEditingId] = useState<string | null>(null);
  const [clientName, setClientName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('123456');
  const [phone, setPhone] = useState('+9639');
  const [staticIp, setStaticIp] = useState('');
  const [planId, setPlanId] = useState<string>(selectablePlans[0]?.id || '');
  const [paymentType, setPaymentType] = useState<'cash' | 'debt'>('cash');
  const [expiryDate, setExpiryDate] = useState(() =>
    new Date(Date.now() + 30 * 86400_000).toISOString().slice(0, 10)
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'online' | 'offline' | 'expired'>('all');
  const [importing, setImporting] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const liveSessionMap = useMemo(() => {
    const map = new Map<string, RouterActiveSession>();
    for (const s of activeSessions) {
      const key = s.user.trim().toLowerCase();
      if (key) map.set(key, s);
    }
    return map;
  }, [activeSessions]);

  const selectedPlan =
    selectablePlans.find((p) => p.id === planId) || selectablePlans[0] || null;

  const resetForm = () => {
    setEditingId(null);
    setClientName('');
    setUsername('');
    setPassword('123456');
    setPhone('+9639');
    setStaticIp('');
    setPaymentType('cash');
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) return;
    const cleanName = sanitizeInput(clientName);
    const cleanUser = sanitizeInput(username).replace(/\s+/g, '_');
    if (!cleanName || !cleanUser || !selectedPlan) {
      setNotice({
        ok: false,
        text:
          lang === 'ar'
            ? 'يرجى تعبئة اسم المشترك واسم المستخدم واختيار الباقة.'
            : 'Please fill subscriber name, username, and profile.',
      });
      return;
    }

    const existing = subscribers.find((s) => s.id === editingId);
    const entry: RadiusPppoeSubscriber = {
      id: editingId || generateUUID(),
      clientName: cleanName,
      username: cleanUser,
      password: password.trim() || '123456',
      phone: sanitizeInput(phone),
      staticIp: sanitizeInput(staticIp) || undefined,
      planId: selectedPlan.id,
      planName: selectedPlan.name,
      speedLabel: `${selectedPlan.downloadMbps}M/${selectedPlan.uploadMbps}M`,
      price: selectedPlan.price,
      currency: selectedPlan.currency,
      paymentType,
      expiryDate,
      graceUntil: existing?.graceUntil,
      macAddress: existing?.macAddress,
      macLocked: existing?.macLocked ?? selectedPlan.macLockEnabled,
      isOnline: existing?.isOnline ?? false,
      disabled: existing?.disabled ?? false,
      usedBytes: existing?.usedBytes ?? 0,
      createdAt: existing?.createdAt || new Date().toISOString(),
    };

    const next = editingId
      ? subscribers.map((s) => (s.id === editingId ? entry : s))
      : [entry, ...subscribers];
    onSaveSubscribers(next);
    setNotice({
      ok: true,
      text: editingId
        ? lang === 'ar'
          ? `تم تحديث بيانات المشترك ${entry.clientName} ✅`
          : `Updated subscriber ${entry.clientName} ✅`
        : lang === 'ar'
        ? `تم إضافة المشترك ${entry.clientName} إلى /radius_data/subscribers ✅`
        : `Added subscriber ${entry.clientName} ✅`,
    });
    resetForm();
  };

  const handleEdit = (sub: RadiusPppoeSubscriber) => {
    if (readOnly) return;
    setEditingId(sub.id);
    setClientName(sub.clientName);
    setUsername(sub.username);
    setPassword(sub.password);
    setPhone(sub.phone);
    setStaticIp(sub.staticIp || '');
    setPlanId(sub.planId);
    setPaymentType(sub.paymentType);
    setExpiryDate(sub.expiryDate);
  };

  const handleRenew30Days = (sub: RadiusPppoeSubscriber) => {
    if (readOnly) return;
    const today = new Date().toISOString().slice(0, 10);
    const base = sub.expiryDate > today ? sub.expiryDate : today;
    const d = new Date(`${base}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 30);
    const nextExpiry = d.toISOString().slice(0, 10);

    onSaveSubscribers(
      subscribers.map((s) =>
        s.id === sub.id
          ? { ...s, expiryDate: nextExpiry, disabled: false, graceUntil: undefined }
          : s
      )
    );
    setNotice({
      ok: true,
      text:
        lang === 'ar'
          ? `تم تجديد اشتراك ${sub.clientName} (+30 يوماً) حتى ${nextExpiry} 🔄`
          : `Renewed ${sub.clientName} (+30d) until ${nextExpiry} 🔄`,
    });
  };

  const handleGrace24h = (sub: RadiusPppoeSubscriber) => {
    if (readOnly) return;
    const graceUntil = new Date(Date.now() + 24 * 3600_000).toISOString();
    onSaveSubscribers(
      subscribers.map((s) =>
        s.id === sub.id ? { ...s, graceUntil, disabled: false } : s
      )
    );
    setNotice({
      ok: true,
      text:
        lang === 'ar'
          ? `تم منح مهلة طوارئ 24 ساعة للمشترك ${sub.clientName} ⏳`
          : `Granted 24h emergency grace extension to ${sub.clientName} ⏳`,
    });
  };

  const handleUnlockMac = (sub: RadiusPppoeSubscriber) => {
    if (readOnly) return;
    onSaveSubscribers(
      subscribers.map((s) =>
        s.id === sub.id ? { ...s, macAddress: '', macLocked: false } : s
      )
    );
    setNotice({
      ok: true,
      text:
        lang === 'ar'
          ? `تم فك ارتباط الماك (MAC Unlocked) للمشترك ${sub.clientName} 🔓`
          : `Unlocked MAC binding for ${sub.clientName} 🔓`,
    });
  };

  const handleKickOrDisable = async (sub: RadiusPppoeSubscriber) => {
    if (readOnly) return;
    const nextDisabled = !sub.disabled;
    onSaveSubscribers(
      subscribers.map((s) =>
        s.id === sub.id
          ? { ...s, disabled: nextDisabled, isOnline: nextDisabled ? false : s.isOnline }
          : s
      )
    );
    if (nextDisabled && mode === 'live') {
      await cloudSendAndAwaitRouterCommand(
        tenantUuid,
        activeRouter.id,
        buildRadiusCoaKickScript('pppoe', sub.username)
      );
    }
    setNotice({
      ok: true,
      text: nextDisabled
        ? lang === 'ar'
          ? `تم فصل وتعطيل المشترك ${sub.username} فوراً 🛑`
          : `Kicked & disabled ${sub.username} 🛑`
        : lang === 'ar'
        ? `تم إعادة تفعيل حساب ${sub.username} ✅`
        : `Re-enabled ${sub.username} ✅`,
    });
  };

  const handleImportFromRouter = async () => {
    if (readOnly) return;
    setImporting(true);
    setNotice(null);

    let accounts = (liveInventory?.injected_accounts || []).filter((a) => a.type === 'pppoe');
    if (mode === 'live' && accounts.length === 0) {
      const invRes = await cloudRequestInventorySync(tenantUuid, activeRouter.id);
      if (invRes.ok && invRes.inventory) {
        accounts = invRes.inventory.injected_accounts.filter((a) => a.type === 'pppoe');
      }
    }

    if (mode === 'sandbox' && accounts.length === 0) {
      accounts = [
        { name: 'ppp_imported_1', type: 'pppoe', profile: 'default', disabled: false },
        { name: 'ppp_imported_2', type: 'pppoe', profile: '16M', disabled: false },
      ];
    }

    const existingUsers = new Set(subscribers.map((s) => s.username.toLowerCase()));
    const fallbackPlan = selectablePlans[0];
    const in30Days = new Date(Date.now() + 30 * 86400_000).toISOString().slice(0, 10);

    const imported: RadiusPppoeSubscriber[] = accounts
      .filter((a) => a.name && !existingUsers.has(a.name.toLowerCase()))
      .map((a) => ({
        id: generateUUID(),
        clientName: a.name,
        username: a.name,
        password: 'imported',
        phone: '',
        planId: fallbackPlan?.id || 'rplan_ppp_30d',
        planName: fallbackPlan?.name || a.profile || 'PPPoE-Plan',
        speedLabel: fallbackPlan
          ? `${fallbackPlan.downloadMbps}M/${fallbackPlan.uploadMbps}M`
          : a.profile || '8M/4M',
        price: fallbackPlan?.price ?? 15,
        currency: fallbackPlan?.currency ?? 'USD',
        paymentType: 'cash',
        expiryDate: in30Days,
        macLocked: false,
        isOnline: false,
        disabled: a.disabled,
        usedBytes: 0,
        createdAt: new Date().toISOString(),
      }));

    setImporting(false);
    if (imported.length === 0) {
      setNotice({
        ok: true,
        text:
          lang === 'ar'
            ? 'جميع حسابات PPPoE المكتشفة على الراوتر مستوردة مسبقاً أو لا توجد حسابات جديدة.'
            : 'All discovered PPPoE secrets are already imported or none were found.',
      });
      return;
    }

    onSaveSubscribers([...imported, ...subscribers]);
    setNotice({
      ok: true,
      text:
        lang === 'ar'
          ? `تم استيراد ${imported.length} مشترك PPPoE من الراوتر بنجاح 🔄`
          : `Imported ${imported.length} PPPoE subscribers from router 🔄`,
    });
  };

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return subscribers.filter((s) => {
      const lc = getSubscriberLifecycleStatus(s);
      const liveSess = liveSessionMap.get(s.username.trim().toLowerCase());
      const isOnlineNow = (Boolean(liveSess) || lc.status === 'online') && !s.disabled;

      if (statusFilter === 'online' && !isOnlineNow) return false;
      if (statusFilter === 'expired' && lc.status !== 'expired') return false;
      if (statusFilter === 'offline' && (isOnlineNow || lc.status === 'expired')) return false;

      if (!q) return true;
      return (
        s.clientName.toLowerCase().includes(q) ||
        s.username.toLowerCase().includes(q) ||
        s.planName.toLowerCase().includes(q) ||
        (liveSess?.address || '').toLowerCase().includes(q)
      );
    });
  }, [subscribers, searchQuery, statusFilter, liveSessionMap]);

  return (
    <div className="space-y-5">
      {/* Add / Edit PPPoE Subscriber Form */}
      {!readOnly && (
      <form onSubmit={handleSave} className="noc-glass rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-bold text-indigo-300 flex items-center gap-2">
            <Plus className="h-4 w-4" />
            <span>
              {editingId
                ? lang === 'ar'
                  ? 'تعديل بيانات مشترك PPPoE'
                  : 'Edit PPPoE Subscriber'
                : lang === 'ar'
                ? 'إضافة مشترك منزلي (PPPoE Cloud RADIUS)'
                : 'Add PPPoE Home Subscriber'}
            </span>
          </h3>

          <button
            type="button"
            disabled={importing}
            onClick={handleImportFromRouter}
            className="flex items-center gap-1.5 rounded-xl border border-cyan-400/45 bg-cyan-500/15 px-3.5 py-2 text-xs font-bold text-cyan-200 hover:bg-cyan-500/25 disabled:opacity-50 cursor-pointer"
          >
            <Download className={`h-3.5 w-3.5 ${importing ? 'animate-spin' : ''}`} />
            <span>
              {importing
                ? lang === 'ar'
                  ? 'جارٍ الاستيراد...'
                  : 'Importing...'
                : lang === 'ar'
                ? 'استيراد الحسابات المحقونة من الراوتر 🔄'
                : 'Import Injected Router Accounts 🔄'}
            </span>
          </button>
        </div>

        {notice && (
          <div
            className={`rounded-xl border px-4 py-2 text-xs font-semibold ${
              notice.ok
                ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
                : 'border-rose-500/35 bg-rose-500/10 text-rose-200'
            }`}
          >
            {notice.text}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label htmlFor="rsub-name" className="mb-1 block text-[11px] font-semibold text-slate-400">
              {lang === 'ar' ? 'اسم المشترك' : 'Client Name'}
            </label>
            <input
              id="rsub-name"
              type="text"
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              placeholder={lang === 'ar' ? 'أبو خالد' : 'Ahmad Ali'}
              className="w-full rounded-xl border border-slate-700 bg-[#050A18]/85 px-3 py-2 text-xs text-white"
            />
          </div>

          <div>
            <label htmlFor="rsub-user" className="mb-1 block text-[11px] font-semibold text-slate-400">
              {lang === 'ar' ? 'اسم المستخدم PPPoE' : 'PPPoE Username'}
            </label>
            <input
              id="rsub-user"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="ppp_khaled"
              dir="ltr"
              className="w-full rounded-xl border border-slate-700 bg-[#050A18]/85 px-3 py-2 font-mono text-xs text-white"
            />
          </div>

          <div>
            <label htmlFor="rsub-pass" className="mb-1 block text-[11px] font-semibold text-slate-400">
              {lang === 'ar' ? 'كلمة السر' : 'Password'}
            </label>
            <input
              id="rsub-pass"
              type="text"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              dir="ltr"
              className="w-full rounded-xl border border-slate-700 bg-[#050A18]/85 px-3 py-2 font-mono text-xs text-white"
            />
          </div>

          <div>
            <label htmlFor="rsub-phone" className="mb-1 block text-[11px] font-semibold text-slate-400">
              {lang === 'ar' ? 'واتساب المشترك' : 'WhatsApp Phone'}
            </label>
            <input
              id="rsub-phone"
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              dir="ltr"
              className="w-full rounded-xl border border-slate-700 bg-[#050A18]/85 px-3 py-2 font-mono text-xs text-white"
            />
          </div>

          <div>
            <label htmlFor="rsub-plan" className="mb-1 block text-[11px] font-semibold text-slate-400">
              {lang === 'ar' ? 'الباقة (من بروفايلاتك)' : 'Subscriber Plan'}
            </label>
            <select
              id="rsub-plan"
              value={selectedPlan?.id || ''}
              onChange={(e) => setPlanId(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-[#050A18]/85 px-3 py-2 text-xs text-white"
            >
              {selectablePlans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.downloadMbps}M/{p.uploadMbps}M · {p.price} {p.currency})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="rsub-expiry" className="mb-1 block text-[11px] font-semibold text-slate-400">
              {lang === 'ar' ? 'تاريخ الانتهاء' : 'Expiry Date'}
            </label>
            <input
              id="rsub-expiry"
              type="date"
              value={expiryDate}
              onChange={(e) => setExpiryDate(e.target.value)}
              dir="ltr"
              className="w-full rounded-xl border border-slate-700 bg-[#050A18]/85 px-3 py-2 text-xs text-white"
            />
          </div>

          <div>
            <label htmlFor="rsub-pay" className="mb-1 block text-[11px] font-semibold text-slate-400">
              {lang === 'ar' ? 'حالة الدفع' : 'Payment Status'}
            </label>
            <select
              id="rsub-pay"
              value={paymentType}
              onChange={(e) => setPaymentType(e.target.value as 'cash' | 'debt')}
              className="w-full rounded-xl border border-slate-700 bg-[#050A18]/85 px-3 py-2 text-xs text-white"
            >
              <option value="cash">{lang === 'ar' ? 'مدفوع نقدي (Cash)' : 'Paid Cash'}</option>
              <option value="debt">{lang === 'ar' ? 'ذمة / آجل (Debt)' : 'Debt / Unpaid'}</option>
            </select>
          </div>

          <div>
            <label htmlFor="rsub-static-ip" className="mb-1 block text-[11px] font-semibold text-slate-400">
              {lang === 'ar' ? 'IP ثابت للراوتر (اختياري)' : 'Static Router IP (Optional)'}
            </label>
            <input
              id="rsub-static-ip"
              type="text"
              value={staticIp}
              onChange={(e) => setStaticIp(e.target.value)}
              placeholder="10.10.20.15"
              dir="ltr"
              className="w-full rounded-xl border border-slate-700 bg-[#050A18]/85 px-3 py-2 font-mono text-xs text-white"
            />
          </div>

          <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-4">
            <button
              type="submit"
              className="flex-1 rounded-xl bg-gradient-to-r from-indigo-400 to-emerald-400 px-4 py-2.5 text-xs font-extrabold text-slate-950 hover:brightness-110 cursor-pointer"
            >
              {editingId
                ? lang === 'ar'
                  ? 'حفظ التعديلات'
                  : 'Save Changes'
                : lang === 'ar'
                ? 'إضافة المشترك'
                : 'Add Subscriber'}
            </button>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="rounded-xl border border-slate-700 px-3 py-2.5 text-xs text-slate-300 hover:bg-slate-800 cursor-pointer"
              >
                {lang === 'ar' ? 'إلغاء' : 'Cancel'}
              </button>
            )}
          </div>
        </div>
      </form>
      )}

      {/* Subscribers Table */}
      <div className="noc-glass rounded-2xl overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-cyan-500/20 px-4 py-3">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-indigo-400" />
            <span className="text-sm font-bold text-white">
              {lang === 'ar' ? 'مشتركو المنازل والـ PPPoE' : 'PPPoE Cloud Subscribers'}
            </span>
            <span className="font-mono text-xs text-indigo-300 tabular-nums">
              ({filtered.length})
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap items-center gap-1">
              {(
                [
                  { id: 'all', ar: 'الكل', en: 'All' },
                  { id: 'online', ar: 'متصل الآن 🟢', en: 'Online 🟢' },
                  { id: 'offline', ar: 'غير متصل ⚪', en: 'Offline ⚪' },
                  { id: 'expired', ar: 'منتهي 🔴', en: 'Expired 🔴' },
                ] as const
              ).map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setStatusFilter(pill.id)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                    statusFilter === pill.id
                      ? 'border-cyan-400 bg-cyan-400/20 text-cyan-200'
                      : 'border-slate-800 bg-slate-900/60 text-slate-400 hover:text-white'
                  }`}
                >
                  {lang === 'ar' ? pill.ar : pill.en}
                </button>
              ))}
            </div>

            <div className="relative">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute top-2.5 start-3" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={lang === 'ar' ? 'بحث بالاسم أو اليوزر...' : 'Search name/username...'}
                className="rounded-xl border border-slate-700 bg-[#050A18]/85 ps-8 pe-3 py-1.5 text-xs text-white outline-none focus:border-indigo-400"
              />
            </div>
          </div>
        </div>

        {filtered.length === 0 ? (
          <p className="p-8 text-center text-xs text-slate-400">
            {lang === 'ar'
              ? 'لا يوجد مشتركو PPPoE بعد.'
              : 'No PPPoE subscribers found.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead className="border-b border-slate-800 bg-slate-950/70 text-slate-400">
                <tr>
                  <th className="px-4 py-3 text-start">{lang === 'ar' ? 'المشترك' : 'Subscriber'}</th>
                  <th className="px-4 py-3 text-start">{lang === 'ar' ? 'الباقة' : 'Plan'}</th>
                  <th className="px-4 py-3 text-start">{lang === 'ar' ? 'الحالة' : 'Status'}</th>
                  <th className="px-4 py-3 text-start">{lang === 'ar' ? 'الانتهاء والمتبقي' : 'Expiry & Days'}</th>
                  <th className="px-4 py-3 text-start">{lang === 'ar' ? 'الدفع' : 'Billing'}</th>
                  <th className="px-4 py-3 text-end">{lang === 'ar' ? 'إجراءات سريعة' : '1-Click Actions'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {filtered.map((sub) => {
                  const lc = getSubscriberLifecycleStatus(sub);
                  const liveSess = liveSessionMap.get(sub.username.trim().toLowerCase());
                  const isLiveOnline = (Boolean(liveSess) || lc.status === 'online') && !sub.disabled;
                  const cpeIp = liveSess?.address || sub.staticIp || '';
                  const canOpenRouter = Boolean(cpeIp || sub.macAddress || sub.username);
                  return (
                    <tr key={sub.id} className="hover:bg-indigo-500/5 transition">
                      <td className="px-4 py-3">
                        <p className="font-bold text-white">{sub.clientName}</p>
                        <p className="font-mono text-[11px] text-cyan-300" dir="ltr">
                          {sub.username}
                          {sub.macAddress ? ` · ${sub.macAddress}` : ''}
                          {!liveSess?.address && sub.staticIp ? ` · ${sub.staticIp}` : ''}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-200">{sub.planName}</p>
                        <p className="font-mono text-[11px] text-slate-400" dir="ltr">
                          {sub.speedLabel} · {sub.price} {sub.currency}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        {isLiveOnline ? (
                          <div className="space-y-0.5">
                            <span className="inline-flex items-center rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
                              {lang === 'ar' ? 'متصل الآن 🟢' : 'Online 🟢'}
                            </span>
                            {liveSess && (
                              <p className="font-mono text-[10px] text-cyan-300" dir="ltr">
                                {liveSess.address || '—'} · {liveSess.uptime || '0s'}
                              </p>
                            )}
                          </div>
                        ) : lc.status === 'expired' ? (
                          <span className="inline-flex items-center rounded-lg border border-rose-500/35 bg-rose-500/15 px-2.5 py-0.5 text-[11px] font-bold text-rose-300">
                            {sub.disabled
                              ? lang === 'ar'
                                ? 'معطّل 🛑'
                                : 'Disabled 🛑'
                              : lang === 'ar'
                              ? 'منتهي 🔴'
                              : 'Expired 🔴'}
                          </span>
                        ) : (
                          <div className="space-y-0.5">
                            <span className="inline-flex items-center rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-0.5 text-[11px] font-bold text-slate-300">
                              {lang === 'ar' ? 'غير متصل ⚪' : 'Offline ⚪'}
                            </span>
                            <p className="font-mono text-[10px] text-slate-400" dir="ltr">
                              {sub.expiryDate}
                            </p>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs tabular-nums" dir="ltr">
                        <p className="text-slate-200">{sub.expiryDate}</p>
                        <p
                          className={`text-[11px] font-bold ${
                            lc.remainingDays <= 0
                              ? 'text-rose-400'
                              : lc.expiringSoon24h
                              ? 'text-amber-300'
                              : 'text-emerald-300'
                          }`}
                        >
                          {lc.inGracePeriod
                            ? lang === 'ar'
                              ? 'مهلة 24 ساعة ⏳'
                              : '24h Grace ⏳'
                            : lc.remainingDays > 0
                            ? lang === 'ar'
                              ? `متبقي ${lc.remainingDays} يوم`
                              : `${lc.remainingDays}d left`
                            : lang === 'ar'
                            ? 'منتهي'
                            : 'Expired'}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-lg border px-2 py-0.5 text-[11px] font-bold ${
                            sub.paymentType === 'debt'
                              ? 'border-amber-500/35 bg-amber-500/15 text-amber-300'
                              : 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
                          }`}
                        >
                          {sub.paymentType === 'debt'
                            ? lang === 'ar'
                              ? 'آجل / ذمة'
                              : 'Debt'
                            : lang === 'ar'
                            ? 'نقدي'
                            : 'Cash'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center justify-end gap-1">
                          {canOpenRouter && (
                            <button
                              type="button"
                              onClick={() => {
                                const target: CustomerRouterTarget = {
                                  displayName: sub.clientName || sub.username,
                                  ip: cpeIp,
                                  mac: sub.macAddress,
                                  username: sub.username,
                                  sourceLabel: 'PPPoE',
                                };
                                if (onOpenCustomerRouter) {
                                  onOpenCustomerRouter(target);
                                } else {
                                  void ensureCpeProxyNatRuleOnce(tenantUuid, activeRouter.id, {
                                    waitMs: 0,
                                    commandSender: cloudSendRouterCommand,
                                  });
                                  openCustomerRouterPortal(tenantUuid, cpeIp, sub.username);
                                }
                              }}
                              title={
                                lang === 'ar'
                                  ? `التحكم براوتر المشترك (${cpeIp || sub.username}) 🌐`
                                  : `Control Customer Router (${cpeIp || sub.username}) 🌐`
                              }
                              aria-label={`Open Router ${sub.username}`}
                              className="inline-flex items-center gap-1 rounded-lg border border-sky-500/35 bg-sky-500/10 px-2 py-1 text-[11px] font-bold text-sky-300 hover:bg-sky-500/20 cursor-pointer"
                            >
                              <Globe className="h-3.5 w-3.5" />
                              <span className="hidden sm:inline">
                                {lang === 'ar' ? 'فتح الراوتر 🌐' : 'Open Router 🌐'}
                              </span>
                            </button>
                          )}
                          {!readOnly && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleEdit(sub)}
                                title={lang === 'ar' ? 'تعديل ✏️' : 'Edit ✏️'}
                                aria-label={`Edit ${sub.username}`}
                                className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-cyan-300 hover:border-cyan-400/50 cursor-pointer"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRenew30Days(sub)}
                                title={lang === 'ar' ? 'تجديد +30 يوم 🔄' : 'Renew +30 Days 🔄'}
                                aria-label={`Renew 30d ${sub.username}`}
                                className="flex items-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2 py-1 text-[11px] font-bold text-emerald-300 hover:bg-emerald-500/20 cursor-pointer"
                              >
                                <CalendarPlus className="h-3.5 w-3.5" />
                                <span>+30</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleGrace24h(sub)}
                                title={lang === 'ar' ? 'مهلة طوارئ 24 ساعة ⏳' : 'Emergency 24h Grace ⏳'}
                                aria-label={`Grace 24h ${sub.username}`}
                                className="rounded-lg border border-amber-500/35 bg-amber-500/10 p-1.5 text-amber-300 hover:bg-amber-500/20 cursor-pointer"
                              >
                                <Clock className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleUnlockMac(sub)}
                                title={lang === 'ar' ? 'فك قفل الماك 🔓' : 'Unlock MAC 🔓'}
                                aria-label={`Unlock MAC ${sub.username}`}
                                className="rounded-lg border border-indigo-500/35 bg-indigo-500/10 p-1.5 text-indigo-300 hover:bg-indigo-500/20 cursor-pointer"
                              >
                                <Unlock className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleKickOrDisable(sub)}
                                title={
                                  sub.disabled
                                    ? lang === 'ar'
                                      ? 'إعادة تفعيل'
                                      : 'Enable'
                                    : lang === 'ar'
                                    ? 'فصل وتعطيل فوري 🛑'
                                    : 'Instant Kick/Disable 🛑'
                                }
                                aria-label={`Kick or disable ${sub.username}`}
                                className="rounded-lg border border-rose-500/35 bg-rose-500/10 p-1.5 text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                              >
                                {sub.disabled ? (
                                  <RefreshCw className="h-3.5 w-3.5" />
                                ) : (
                                  <Ban className="h-3.5 w-3.5" />
                                )}
                              </button>
                            </>
                          )}
                          <a
                            href={buildSubscriberWhatsAppReminderUrl(sub, networkTitle)}
                            target="_blank"
                            rel="noopener noreferrer"
                            title={lang === 'ar' ? 'تذكير واتساب 💬' : 'WhatsApp Reminder 💬'}
                            aria-label={`WhatsApp ${sub.username}`}
                            className="rounded-lg border border-green-500/35 bg-green-500/10 p-1.5 text-green-300 hover:bg-green-500/20"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                          </a>
                          {!readOnly && (
                            <button
                              type="button"
                              onClick={() =>
                                onSaveSubscribers(subscribers.filter((s) => s.id !== sub.id))
                              }
                              aria-label={`Delete ${sub.username}`}
                              className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-400 hover:text-rose-300 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

    </div>
  );
};
