import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  CalendarPlus,
  Cloud,
  CloudOff,
  Download,
  Edit3,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Megaphone,
  MessageCircle,
  Plus,
  RefreshCw,
  Send,
  Shield,
  Sparkles,
  Trash2,
  Upload,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react';
import {
  ALL_RBAC_MODULE_GROUPS,
  AccountType,
  AiProvider,
  AuditLogEntry,
  CustomerAccount,
  Language,
  ModuleAccessLevel,
  RbacModuleGroup,
  SubscriptionSettings,
  SystemAiConfig,
  SystemRadiusSettings,
} from '../types/mikrocore';
import { useT } from '../i18n/translations';
import {
  RBAC_GROUP_DEFINITIONS,
  createFullPermissionsMap,
  deriveAllowedModulesFromPermissions,
  resolvePermissionsMap,
} from '../utils/rbac';
import { generateUUID, sanitizeInput, sha256Hex } from '../utils/security';
import {
  DEFAULT_SYSTEM_AI_CONFIG,
  applySubscriptionExtension,
  cloudDeleteTenant,
  cloudFetchAllBoundRouterSerials,
  cloudFetchAllTenants,
  cloudFetchSubReseller,
  cloudFetchSystemAiConfig,
  cloudFetchSystemBroadcast,
  cloudFetchSystemRadiusSettings,
  cloudPatchTenant,
  cloudPublishSystemBroadcast,
  cloudPutTenant,
  cloudResetBoundRouterSerial,
  cloudSaveSystemAiConfig,
  cloudSaveSystemRadiusSettings,
  cloudSyncTenantSubscriptionStatus,
  cloudUpdateAdminCredentials,
  computeSubscriptionDisplayStatus,
  sanitizeFirebasePathKey,
} from '../utils/firebaseCloud';
import {
  appendAuditLog,
  exportFullSystemBackup,
  importFullSystemBackup,
  loadAuditLogs,
  loadCustomers,
  loadSubscriptionSettings,
  loadSystemRadiusSettings,
  saveCustomers,
  saveSubscriptionSettings,
  saveSystemRadiusSettings,
} from '../utils/storage';

interface SuperAdminPanelProps {
  lang: Language;
  currentAdminUsername?: string;
  onAdminUsernameChanged?: (nextUsername: string) => void;
}

export const SuperAdminPanel: React.FC<SuperAdminPanelProps> = ({
  lang,
  currentAdminUsername,
  onAdminUsernameChanged,
}) => {
  const t = useT(lang);
  const actorName = (currentAdminUsername || 'superadmin').trim();
  const [customers, setCustomers] = useState<CustomerAccount[]>(() => loadCustomers());
  const [logs, setLogs] = useState<AuditLogEntry[]>(() => loadAuditLogs());
  const [subSettings, setSubSettings] = useState<SubscriptionSettings>(() =>
    loadSubscriptionSettings()
  );
  const [subSavedMsg, setSubSavedMsg] = useState('');
  const [radiusSettings, setRadiusSettings] = useState<SystemRadiusSettings>(() =>
    loadSystemRadiusSettings()
  );
  const [radiusSaving, setRadiusSaving] = useState(false);
  const [radiusSavedMsg, setRadiusSavedMsg] = useState('');

  const [aiConfig, setAiConfig] = useState<SystemAiConfig>(() => ({ ...DEFAULT_SYSTEM_AI_CONFIG }));
  const [aiSaving, setAiSaving] = useState(false);
  const [aiSavedMsg, setAiSavedMsg] = useState('');
  const [showAiKey, setShowAiKey] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [accountType, setAccountType] = useState<AccountType>('standard');
  const [modulePermissions, setModulePermissions] = useState<
    Record<RbacModuleGroup, ModuleAccessLevel>
  >(() => createFullPermissionsMap('full'));
  const [maxRouters, setMaxRouters] = useState(5);
  const [expiryDate, setExpiryDate] = useState(() => {
    const d = new Date();
    d.setFullYear(d.getFullYear() + 1);
    return d.toISOString().slice(0, 10);
  });
  const [statusMsg, setStatusMsg] = useState('');
  const [cloudState, setCloudState] = useState<'syncing' | 'synced' | 'offline'>('syncing');
  const [broadcastTitle, setBroadcastTitle] = useState('تحديث جديد لمنصة Shaban MikroCore');
  const [broadcastMessage, setBroadcastMessage] = useState('');
  const [broadcastPublishing, setBroadcastPublishing] = useState(false);
  const [broadcastStatus, setBroadcastStatus] = useState('');
  const [boundSerials, setBoundSerials] = useState<Record<string, string>>({});
  const [resettingSerialId, setResettingSerialId] = useState<string | null>(null);
  const [savingCustomer, setSavingCustomer] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [activeBroadcast, setActiveBroadcast] = useState<{
    id: string;
    title: string;
    message: string;
    timestamp: number;
  } | null>(null);

  const [adminCurrentPassword, setAdminCurrentPassword] = useState('');
  const [adminNewUsername, setAdminNewUsername] = useState(currentAdminUsername || '');
  const [adminNewPassword, setAdminNewPassword] = useState('');
  const [adminConfirmPassword, setAdminConfirmPassword] = useState('');
  const [adminCredsSaving, setAdminCredsSaving] = useState(false);
  const [adminCredsStatus, setAdminCredsStatus] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  const syncFromCloud = useCallback(async (showFeedback = false) => {
    setCloudState('syncing');
    const [res, serialsRes] = await Promise.all([
      cloudFetchAllTenants(),
      cloudFetchAllBoundRouterSerials(),
    ]);
    if (serialsRes.ok) {
      setBoundSerials(serialsRes.serialsByTenant);
    }
    if (res.ok) {
      saveCustomers(res.tenants);
      setCustomers(res.tenants);
      setCloudState('synced');
      if (showFeedback) {
        setStatusMsg(
          lang === 'ar'
            ? `تمت مزامنة ${res.tenants.length} حساب من سحابة Firebase بنجاح.`
            : `Synced ${res.tenants.length} tenant accounts from Firebase Cloud.`
        );
      }
    } else {
      setCloudState('offline');
      if (showFeedback) {
        setStatusMsg(
          lang === 'ar'
            ? 'تعذر الوصول إلى السحابة حالياً — يتم استخدام النسخة المحلية.'
            : 'Cloud unreachable — using local backup cache.'
        );
      }
    }
  }, [lang]);

  useEffect(() => {
    let active = true;
    (async () => {
      const [res, bcRes, radRes, serialsRes, aiRes] = await Promise.all([
        cloudFetchAllTenants(),
        cloudFetchSystemBroadcast(),
        cloudFetchSystemRadiusSettings(),
        cloudFetchAllBoundRouterSerials(),
        cloudFetchSystemAiConfig(),
      ]);
      if (!active) return;
      if (serialsRes.ok) {
        setBoundSerials(serialsRes.serialsByTenant);
      }
      if (res.ok) {
        saveCustomers(res.tenants);
        setCustomers(res.tenants);
        setCloudState('synced');
      } else {
        setCloudState('offline');
      }
      if (bcRes.ok && bcRes.broadcast) {
        setActiveBroadcast(bcRes.broadcast);
      }
      if (radRes.ok) {
        const saved = saveSystemRadiusSettings(radRes.settings);
        setRadiusSettings(saved);
      }
      if (aiRes.ok) {
        setAiConfig(aiRes.config);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handlePublishBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!broadcastTitle.trim() || !broadcastMessage.trim()) {
      setBroadcastStatus(
        lang === 'ar'
          ? 'يرجى إدخال عنوان التحديث وتفاصيل الإشعار.'
          : 'Please enter both broadcast title and message.'
      );
      return;
    }
    setBroadcastPublishing(true);
    setBroadcastStatus('');
    const res = await cloudPublishSystemBroadcast(broadcastTitle, broadcastMessage);
    setBroadcastPublishing(false);
    if (res.ok && res.broadcast) {
      setActiveBroadcast(res.broadcast);
      setBroadcastMessage('');
      setLogs(
        appendAuditLog({
          actor: actorName,
          tenantUuid: 'global',
          action: 'SYSTEM_BROADCAST_PUBLISHED',
          severity: 'info',
          details: `Broadcast "${res.broadcast.title}" sent to all clients`,
        })
      );
      setBroadcastStatus(
        lang === 'ar'
          ? 'تم إرسال إشعار التحديث العام لجميع أجهزة المشتركين بنجاح! 📢'
          : 'Global update broadcast sent to all subscriber devices! 📢'
      );
    } else {
      setBroadcastStatus(
        lang === 'ar'
          ? `تعذر إرسال الإشعار العام (${res.error || 'خطأ شبكة'}).`
          : `Failed to publish broadcast (${res.error || 'network error'}).`
      );
    }
  };

  const handleSaveSubscription = (e: React.FormEvent) => {
    e.preventDefault();
    const saved = saveSubscriptionSettings(subSettings);
    setSubSettings(saved);
    setLogs(
      appendAuditLog({
        actor: actorName,
        tenantUuid: 'admin',
        action: 'SUBSCRIPTION_SETTINGS_UPDATED',
        severity: 'info',
        details: `Updated plan $${saved.monthlyPriceUsd}/mo · WhatsApp ${saved.whatsappNumber}`,
      })
    );
    setSubSavedMsg(
      lang === 'ar'
        ? 'تم تحديث إعدادات الاشتراك والواتساب وستظهر فوراً في شاشة الدخول.'
        : 'Subscription price & WhatsApp updated immediately for the Login Gate.'
    );
    setTimeout(() => setSubSavedMsg(''), 3500);
  };

  const handleSaveRadiusSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setRadiusSaving(true);
    setRadiusSavedMsg('');
    const cloudRes = await cloudSaveSystemRadiusSettings(radiusSettings);
    const saved = saveSystemRadiusSettings(cloudRes.settings);
    setRadiusSettings(saved);
    setRadiusSaving(false);
    setLogs(
      appendAuditLog({
        actor: actorName,
        tenantUuid: 'system_settings',
        action: 'CENTRAL_RADIUS_SETTINGS_UPDATED',
        severity: 'info',
        details: `Updated VPS RADIUS (${saved.serverIp}:${saved.coaPort}) · ${cloudRes.ok ? 'cloud synced' : 'local cache'}`,
      })
    );
    setRadiusSavedMsg(
      cloudRes.ok
        ? lang === 'ar'
          ? 'تم حفظ إعدادات سيرفر الراديوس المركزي في /system_settings/radius.json بنجاح ✅'
          : 'Central VPS RADIUS settings saved to /system_settings/radius.json ✅'
        : lang === 'ar'
        ? `تم الحفظ محلياً (تعذر الوصول إلى السحابة: ${cloudRes.error || 'خطأ شبكة'}).`
        : `Saved locally (cloud offline: ${cloudRes.error || 'network error'}).`
    );
    setTimeout(() => setRadiusSavedMsg(''), 4500);
  };

  const handleSaveAiConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setAiSaving(true);
    setAiSavedMsg('');
    const cloudRes = await cloudSaveSystemAiConfig(aiConfig);
    setAiConfig(cloudRes.config);
    setAiSaving(false);
    setLogs(
      appendAuditLog({
        actor: actorName,
        tenantUuid: 'system_settings',
        action: 'SYSTEM_AI_CONFIG_UPDATED',
        severity: 'info',
        details: `Updated ismaeil AI (${cloudRes.config.provider} · ${cloudRes.config.model} · ${cloudRes.config.enabled ? 'enabled' : 'disabled'})`,
      })
    );
    setAiSavedMsg(
      cloudRes.ok
        ? lang === 'ar'
          ? 'تم حفظ مفتاح وإعدادات ismaeil AI في /system_settings/ai_config.json بنجاح ✅'
          : 'Saved ismaeil AI Free Key Config to /system_settings/ai_config.json ✅'
        : lang === 'ar'
        ? `تعذر حفظ الإعدادات على السحابة: ${cloudRes.error || 'خطأ شبكة'}`
        : `Failed to save AI config: ${cloudRes.error || 'network error'}`
    );
    setTimeout(() => setAiSavedMsg(''), 4500);
  };

  const handleUpdateAdminCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanNewUser = sanitizeInput(adminNewUsername).toLowerCase();
    if (!cleanNewUser || cleanNewUser.length < 3) {
      setAdminCredsStatus({
        ok: false,
        text:
          lang === 'ar'
            ? 'يجب أن يتكون اسم مستخدم الإدارة من 3 أحرف على الأقل.'
            : 'Admin username must be at least 3 characters.',
      });
      return;
    }
    if (!adminCurrentPassword) {
      setAdminCredsStatus({
        ok: false,
        text:
          lang === 'ar'
            ? 'يرجى إدخال كلمة المرور الحالية للتحقق.'
            : 'Please enter your current password to verify.',
      });
      return;
    }
    if (adminNewPassword.length < 8) {
      setAdminCredsStatus({
        ok: false,
        text:
          lang === 'ar'
            ? 'كلمة المرور الجديدة يجب ألا تقل عن 8 أحرف.'
            : 'New password must be at least 8 characters.',
      });
      return;
    }
    if (adminNewPassword !== adminConfirmPassword) {
      setAdminCredsStatus({
        ok: false,
        text:
          lang === 'ar'
            ? 'تأكيد كلمة المرور الجديدة غير متطابق.'
            : 'New password confirmation does not match.',
      });
      return;
    }

    setAdminCredsSaving(true);
    setAdminCredsStatus(null);
    const res = await cloudUpdateAdminCredentials({
      currentPassword: adminCurrentPassword,
      newUsername: cleanNewUser,
      newPassword: adminNewPassword,
    });
    setAdminCredsSaving(false);

    if (!res.ok) {
      const errText =
        res.reason === 'invalid_current'
          ? lang === 'ar'
            ? 'كلمة المرور الحالية غير صحيحة.'
            : 'Current password is incorrect.'
          : res.reason === 'network'
          ? lang === 'ar'
            ? `تعذر تحديث البيانات في السحابة (${res.error || 'خطأ شبكة'}).`
            : `Failed to update cloud credentials (${res.error || 'network error'}).`
          : lang === 'ar'
          ? res.error || 'تعذر تحديث بيانات الإدارة.'
          : res.error || 'Failed to update admin credentials.';
      setAdminCredsStatus({ ok: false, text: errText });
      return;
    }

    const updatedUser = res.updatedUsername || cleanNewUser;
    setAdminCurrentPassword('');
    setAdminNewPassword('');
    setAdminConfirmPassword('');
    setAdminNewUsername(updatedUser);
    onAdminUsernameChanged?.(updatedUser);

    setLogs(
      appendAuditLog({
        actor: updatedUser,
        tenantUuid: 'admin_security',
        action: 'ADMIN_CREDENTIALS_UPDATED',
        severity: 'warning',
        details: `Admin username & salted SHA-256 credentials updated at ${new Date().toISOString()}`,
      })
    );
    setAdminCredsStatus({
      ok: true,
      text:
        lang === 'ar'
          ? `تم تحديث اسم مستخدم الإدارة (${updatedUser}) وكلمة المرور بنجاح وتشفيرهما في Firebase 🔒`
          : `Admin credentials updated (${updatedUser}) and stored with salted SHA-256 in Firebase 🔒`,
    });
  };

  const resetForm = () => {
    setEditingId(null);
    setUsername('');
    setPassword('');
    setCustomerName('');
    setAccountType('standard');
    setModulePermissions(createFullPermissionsMap('full'));
    setMaxRouters(5);
  };

  const setGroupAccessLevel = (groupKey: RbacModuleGroup, level: ModuleAccessLevel) => {
    setModulePermissions((prev) => ({ ...prev, [groupKey]: level }));
  };

  const handleSaveCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUser = sanitizeInput(username).toLowerCase();
    const cleanName = sanitizeInput(customerName);
    if (!cleanUser || !cleanName || (!editingId && !password)) {
      setStatusMsg(
        lang === 'ar'
          ? 'يرجى تعبئة اسم المستخدم واسم العميل وكلمة المرور.'
          : 'Please complete username, customer name, and password.'
      );
      return;
    }

    if (currentAdminUsername && cleanUser === currentAdminUsername.toLowerCase()) {
      setStatusMsg(
        lang === 'ar'
          ? 'اسم المستخدم محجوز للإدارة العليا.'
          : 'This username is reserved for Super Admin.'
      );
      return;
    }

    if (editingId) {
      const prevAccount = customers.find((c) => c.id === editingId);
      if (prevAccount && prevAccount.username.toLowerCase() !== cleanUser) {
        const subCheck = await cloudFetchSubReseller(cleanUser);
        if (subCheck.ok && subCheck.subReseller) {
          setStatusMsg(
            lang === 'ar'
              ? 'اسم المستخدم مستخدم مسبقاً لحساب موزع فرعي.'
              : 'Username is already in use by a sub-reseller branch.'
          );
          return;
        }
      }
      const todayYmd = new Date().toISOString().slice(0, 10);
      let updatedAccount: CustomerAccount | null = null;
      const updated = await Promise.all(
        customers.map(async (c) => {
          if (c.id !== editingId) return c;
          const nextHash = password ? await sha256Hex(password) : c.passwordHash;
          const extended = applySubscriptionExtension(c, expiryDate, todayYmd);
          const nextAllowedModules = deriveAllowedModulesFromPermissions(modulePermissions);
          updatedAccount = {
            ...extended,
            username: cleanUser,
            customerName: cleanName,
            passwordHash: nextHash,
            accountType,
            allowedModules: nextAllowedModules,
            modulePermissions: { ...modulePermissions },
            maxRouters: Math.max(1, Math.min(500, Number(maxRouters) || 1)),
          };
          return updatedAccount;
        })
      );
      saveCustomers(updated);
      setCustomers(updated);

      let cloudOk = true;
      if (updatedAccount) {
        if (
          prevAccount &&
          sanitizeFirebasePathKey(prevAccount.username.toLowerCase(), 'user') !==
            sanitizeFirebasePathKey(cleanUser, 'user')
        ) {
          await cloudDeleteTenant(prevAccount.username);
        }
        const resolvedSubStatus = computeSubscriptionDisplayStatus(updatedAccount, todayYmd);
        const [cloudRes] = await Promise.all([
          cloudPutTenant(updatedAccount),
          cloudSyncTenantSubscriptionStatus(
            (updatedAccount as CustomerAccount).tenantUuid,
            resolvedSubStatus,
            (updatedAccount as CustomerAccount).expiryDate
          ),
        ]);
        cloudOk = cloudRes.ok;
        setCloudState(cloudOk ? 'synced' : 'offline');
      }

      setLogs(
        appendAuditLog({
          actor: actorName,
          tenantUuid: 'admin',
          action: 'CUSTOMER_UPDATED',
          severity: 'info',
          details: `Updated tenant account ${cleanUser} (${cloudOk ? 'cloud synced' : 'local cache'})`,
        })
      );
      setStatusMsg(
        cloudOk
          ? lang === 'ar'
            ? 'تم تحديث بيانات العميل ومزامنتها مع سحابة Firebase بنجاح.'
            : 'Customer account updated and synced to Firebase Cloud.'
          : lang === 'ar'
          ? 'تم التحديث محلياً (تعذر الاتصال بالسحابة حالياً).'
          : 'Updated locally (cloud unreachable).'
      );
      resetForm();
      return;
    }

    if (customers.some((c) => c.username.toLowerCase() === cleanUser)) {
      setStatusMsg(
        lang === 'ar' ? 'اسم المستخدم موجود مسبقاً.' : 'Username already exists.'
      );
      return;
    }

    const subCollision = await cloudFetchSubReseller(cleanUser);
    if (subCollision.ok && subCollision.subReseller) {
      setStatusMsg(
        lang === 'ar'
          ? 'اسم المستخدم مستخدم مسبقاً لحساب موزع فرعي.'
          : 'Username is already in use by a sub-reseller branch.'
      );
      return;
    }

    const passwordHash = await sha256Hex(password);
    const resolvedAccountType: AccountType =
      accountType === 'reseller' ? 'reseller' : 'standard';
    const nextAllowedModules = deriveAllowedModulesFromPermissions(modulePermissions);
    const newAccount: CustomerAccount = {
      id: generateUUID(),
      tenantUuid: generateUUID(),
      username: cleanUser,
      passwordHash,
      customerName: cleanName,
      accountType: resolvedAccountType,
      allowedModules: nextAllowedModules,
      modulePermissions: { ...modulePermissions },
      maxRouters: Math.max(1, Math.min(500, Number(maxRouters) || 1)),
      expiryDate,
      status: 'active',
      createdAt: new Date().toISOString(),
    };

    setSavingCustomer(true);
    const cloudRes = await cloudPutTenant(newAccount);
    setSavingCustomer(false);
    setCloudState(cloudRes.ok ? 'synced' : 'offline');

    const nextList = [newAccount, ...customers];
    saveCustomers(nextList);
    setCustomers(nextList);

    setLogs(
      appendAuditLog({
        actor: actorName,
        tenantUuid: newAccount.tenantUuid,
        action: 'CUSTOMER_CREATED',
        severity: 'info',
        details: `Created tenant ${cleanName} (${cleanUser}) [${resolvedAccountType}] · ${cloudRes.ok ? 'cloud synced' : 'local cache'}`,
      })
    );
    setStatusMsg(
      cloudRes.ok
        ? lang === 'ar'
          ? `تم إنشاء حساب ${cleanName} ومزامنته مع سحابة Firebase فوراً.`
          : `Created ${cleanName} and synced immediately to Firebase Cloud.`
        : lang === 'ar'
        ? `تم إنشاء حساب ${cleanName} محلياً (السحابة غير متاحة حالياً).`
        : `Created ${cleanName} locally (cloud offline).`
    );
    resetForm();
  };

  const renewThirtyDays = async (account: CustomerAccount) => {
    const todayYmd = new Date().toISOString().slice(0, 10);
    const baseYmd = account.expiryDate && account.expiryDate > todayYmd ? account.expiryDate : todayYmd;
    const baseDate = new Date(`${baseYmd}T00:00:00Z`);
    baseDate.setUTCDate(baseDate.getUTCDate() + 30);
    const nextExpiry = baseDate.toISOString().slice(0, 10);

    const updatedAccount = applySubscriptionExtension(account, nextExpiry, todayYmd);
    const nextList = customers.map((c) => (c.id === account.id ? updatedAccount : c));
    saveCustomers(nextList);
    setCustomers(nextList);

    const [cloudRes] = await Promise.all([
      cloudPatchTenant(
        account.username,
        {
          expiresAt: nextExpiry,
          expiryDate: nextExpiry,
          isActive: true,
          status: 'active',
        },
        account.tenantUuid
      ),
      cloudSyncTenantSubscriptionStatus(account.tenantUuid, 'active', nextExpiry),
    ]);
    setCloudState(cloudRes.ok ? 'synced' : 'offline');

    setLogs(
      appendAuditLog({
        actor: actorName,
        tenantUuid: account.tenantUuid,
        action: 'CUSTOMER_RENEWED_30D',
        severity: 'info',
        details: `${account.username} extended +30d -> ${nextExpiry} (auto-resumed active; RADIUS data intact · ${cloudRes.ok ? 'cloud synced' : 'local'})`,
      })
    );
    setStatusMsg(
      lang === 'ar'
        ? `تم تمديد اشتراك ${account.customerName} (+30 يوماً) حتى ${nextExpiry} واستعادة الحالة النشطة مع بقاء كافة الكروت والباقات سليمة ✅.`
        : `Renewed ${account.customerName} (+30 days) until ${nextExpiry} and resumed active status with all RADIUS data intact ✅.`
    );
  };

  const handleResetRouterSerial = async (account: CustomerAccount) => {
    setResettingSerialId(account.tenantUuid);
    const res = await cloudResetBoundRouterSerial(account.tenantUuid);
    setResettingSerialId(null);

    setBoundSerials((prev) => {
      const next = { ...prev };
      delete next[account.tenantUuid];
      return next;
    });
    const nextList = customers.map((c) =>
      c.id === account.id ? { ...c, boundRouterSerial: undefined } : c
    );
    saveCustomers(nextList);
    setCustomers(nextList);

    setLogs(
      appendAuditLog({
        actor: actorName,
        tenantUuid: account.tenantUuid,
        action: 'ROUTER_SERIAL_RESET',
        severity: 'warning',
        details: `Cleared bound_router_serial for ${account.username} (${res.ok ? 'cloud synced' : 'local fallback'})`,
      })
    );
    setStatusMsg(
      res.ok
        ? lang === 'ar'
          ? `تم تصفير سيريال الراوتر للعميل ${account.customerName} بنجاح 🔄 — يمكنه الآن ربط جهاز جديد.`
          : `Reset router serial for ${account.customerName} 🔄 — client can now bind replacement hardware.`
        : lang === 'ar'
        ? `تعذر تصفير السيريال على السحابة (${res.error || 'خطأ شبكة'}).`
        : `Failed to clear serial in cloud (${res.error || 'network error'}).`
    );
  };

  const toggleStatus = async (account: CustomerAccount) => {
    const nextStatus: 'active' | 'suspended' =
      account.status === 'active' ? 'suspended' : 'active';
    const nextList = customers.map((c) =>
      c.id === account.id ? { ...c, status: nextStatus } : c
    );
    saveCustomers(nextList);
    setCustomers(nextList);

    const todayYmd = new Date().toISOString().slice(0, 10);
    const displayStatus = computeSubscriptionDisplayStatus(
      { status: nextStatus, expiryDate: account.expiryDate },
      todayYmd
    );
    const [cloudRes] = await Promise.all([
      cloudPatchTenant(
        account.username,
        {
          isActive: nextStatus === 'active',
          status: nextStatus,
        },
        account.tenantUuid
      ),
      cloudSyncTenantSubscriptionStatus(account.tenantUuid, displayStatus, account.expiryDate),
    ]);
    setCloudState(cloudRes.ok ? 'synced' : 'offline');

    setLogs(
      appendAuditLog({
        actor: actorName,
        tenantUuid: account.tenantUuid,
        action: nextStatus === 'active' ? 'CUSTOMER_ACTIVATED' : 'CUSTOMER_SUSPENDED',
        severity: nextStatus === 'active' ? 'info' : 'warning',
        details: `${account.username} -> ${nextStatus} (${cloudRes.ok ? 'cloud synced' : 'local'})`,
      })
    );
  };

  const deleteCustomer = async (account: CustomerAccount) => {
    setDeletingId(account.id);
    const cloudRes = await cloudDeleteTenant(account.username, account.tenantUuid);
    setDeletingId(null);

    if (!cloudRes.ok) {
      setCloudState('offline');
      setStatusMsg(
        lang === 'ar'
          ? `تعذر حذف ${account.customerName} من سحابة Firebase (${cloudRes.error || 'خطأ شبكة'}) — أعد المحاولة.`
          : `Failed to delete ${account.customerName} from Firebase Cloud (${cloudRes.error || 'network error'}).`
      );
      return;
    }

    const nextList = customers.filter((c) => c.id !== account.id);
    saveCustomers(nextList);
    setCustomers(nextList);
    setBoundSerials((prev) => {
      const next = { ...prev };
      delete next[account.tenantUuid];
      return next;
    });
    setCloudState('synced');

    setLogs(
      appendAuditLog({
        actor: actorName,
        tenantUuid: account.tenantUuid,
        action: 'CUSTOMER_DELETED',
        severity: 'critical',
        details: `Permanently deleted tenant ${account.username} (${account.tenantUuid}) from /users, /tenants, and /radius_data`,
      })
    );
    setStatusMsg(
      lang === 'ar'
        ? `تم حذف حساب ${account.customerName} نهائياً من قاعدة البيانات ✅`
        : `Permanently deleted ${account.customerName} from Firebase Cloud ✅`
    );
  };

  const startEdit = (account: CustomerAccount) => {
    setEditingId(account.id);
    setUsername(account.username);
    setCustomerName(account.customerName);
    setAccountType(account.accountType === 'reseller' ? 'reseller' : 'standard');
    setModulePermissions(
      resolvePermissionsMap(account.modulePermissions, account.allowedModules, 'full')
    );
    setMaxRouters(account.maxRouters);
    setExpiryDate(account.expiryDate);
    setPassword('');
  };

  const handleExportSystem = () => {
    const json = exportFullSystemBackup();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `MikroCore_SystemBackup_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleImportSystem = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = importFullSystemBackup(String(reader.result || ''));
      if (res.ok) {
        setCustomers(loadCustomers());
        setLogs(loadAuditLogs());
        setSubSettings(loadSubscriptionSettings());
        setStatusMsg(
          lang === 'ar'
            ? `تم استعادة ${res.count} حساب عميل بنجاح.`
            : `Restored ${res.count} customer accounts successfully.`
        );
      } else {
        setStatusMsg(
          lang === 'ar' ? 'ملف النسخة الاحتياطية غير صالح.' : 'Invalid backup JSON file.'
        );
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-white flex items-center gap-2.5">
            <Shield className="h-6 w-6 text-amber-400" />
            <span>
              {lang === 'ar'
                ? 'لوحة تحكم السوبر أدمن — إسماعيل شعبان'
                : 'Super Admin Control Panel — Ismaeil Shaban'}
            </span>
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            {lang === 'ar'
              ? 'إدارة حسابات العملاء، التشفير، أسعار الاشتراك، العزل متعدد المستأجرين، وسجلات الأمان.'
              : 'Manage tenant credentials, subscription pricing, multi-tenant isolation, and security audit logs.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold ${
              cloudState === 'synced'
                ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                : cloudState === 'syncing'
                ? 'border-cyan-500/35 bg-cyan-500/10 text-cyan-200'
                : 'border-amber-500/35 bg-amber-500/10 text-amber-200'
            }`}
          >
            {cloudState === 'offline' ? (
              <CloudOff className="h-3.5 w-3.5" />
            ) : (
              <Cloud className="h-3.5 w-3.5" />
            )}
            <span>
              {cloudState === 'synced'
                ? lang === 'ar'
                  ? 'Firebase متزامن'
                  : 'Firebase Synced'
                : cloudState === 'syncing'
                ? lang === 'ar'
                  ? 'جارٍ المزامنة...'
                  : 'Syncing...'
                : lang === 'ar'
                ? 'نسخة محلية'
                : 'Local Backup'}
            </span>
          </div>

          <button
            type="button"
            onClick={() => syncFromCloud(true)}
            disabled={cloudState === 'syncing'}
            className="flex items-center gap-1.5 rounded-xl border border-indigo-500/35 bg-indigo-500/15 px-3.5 py-2 text-xs font-bold text-indigo-200 hover:bg-indigo-500/25 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${cloudState === 'syncing' ? 'animate-spin' : ''}`} />
            <span>{lang === 'ar' ? 'مزامنة السحابة' : 'Sync Cloud'}</span>
          </button>

          <button
            type="button"
            onClick={handleExportSystem}
            className="flex items-center gap-1.5 rounded-xl border border-cyan-500/35 bg-cyan-500/15 px-3.5 py-2 text-xs font-bold text-cyan-200 hover:bg-cyan-500/25 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{lang === 'ar' ? 'تصدير نسخة النظام' : 'Export System JSON'}</span>
          </button>

          <label className="flex items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/15 px-3.5 py-2 text-xs font-bold text-emerald-200 hover:bg-emerald-500/25 cursor-pointer">
            <Upload className="h-3.5 w-3.5" />
            <span>{lang === 'ar' ? 'استيراد نسخة' : 'Import JSON'}</span>
            <input
              type="file"
              accept=".json,application/json"
              onChange={handleImportSystem}
              className="hidden"
            />
          </label>
        </div>
      </div>

      {/* Global Owner Update Broadcast Box */}
      <form onSubmit={handlePublishBroadcast} className="noc-glass rounded-2xl p-5 space-y-3 border border-cyan-400/35">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-cyan-300 flex items-center gap-2">
            <Megaphone className="h-4 w-4 text-amber-300" />
            <span>
              {lang === 'ar'
                ? 'إرسال إشعار تحديث عام لجميع المشتركين 📢'
                : 'Send Global Update Broadcast to All Subscribers 📢'}
            </span>
          </h3>
          {activeBroadcast && (
            <span className="text-[11px] font-mono text-slate-400">
              {lang === 'ar' ? 'آخر بث:' : 'Latest:'}{' '}
              {new Date(activeBroadcast.timestamp).toLocaleString()}
            </span>
          )}
        </div>

        {broadcastStatus && (
          <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2 text-xs text-emerald-200">
            {broadcastStatus}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-400">
              {lang === 'ar' ? 'عنوان التحديث' : 'Update Title'}
            </label>
            <input
              type="text"
              value={broadcastTitle}
              onChange={(e) => setBroadcastTitle(e.target.value)}
              placeholder={lang === 'ar' ? 'تحديث جديد في النظام' : 'System Update'}
              className="w-full rounded-xl border border-slate-700 bg-[#050A18]/90 px-3 py-2 text-xs text-white outline-none focus:border-cyan-400"
            />
          </div>
          <div className="md:col-span-2">
            <label className="mb-1 block text-[11px] font-semibold text-slate-400">
              {lang === 'ar' ? 'رسالة التحديث للمشتركين' : 'Broadcast Message'}
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={broadcastMessage}
                onChange={(e) => setBroadcastMessage(e.target.value)}
                placeholder={
                  lang === 'ar'
                    ? 'اكتب تفاصيل التحديث أو الميزة الجديدة لتظهر فوراً في أجهزة جميع المشتركين...'
                    : 'Write update details to show across all customer devices...'
                }
                className="flex-1 rounded-xl border border-slate-700 bg-[#050A18]/90 px-3 py-2 text-xs text-white outline-none focus:border-cyan-400"
              />
              <button
                type="submit"
                disabled={broadcastPublishing}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-cyan-400 px-4 py-2 text-xs font-bold text-slate-950 hover:brightness-110 disabled:opacity-60 cursor-pointer whitespace-nowrap"
              >
                <Send className="h-3.5 w-3.5" />
                <span>
                  {broadcastPublishing
                    ? lang === 'ar'
                      ? 'جارٍ الإرسال...'
                      : 'Broadcasting...'
                    : lang === 'ar'
                    ? 'إرسال إشعار تحديث عام لجميع المشتركين 📢'
                    : 'Broadcast Global Update 📢'}
                </span>
              </button>
            </div>
          </div>
        </div>
      </form>

      {/* Subscription & Contact Settings */}
      <form onSubmit={handleSaveSubscription} className="noc-glass rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-emerald-300 flex items-center gap-2">
            <MessageCircle className="h-4 w-4" />
            <span>
              {lang === 'ar'
                ? 'إعدادات الاشتراك والتواصل'
                : 'Subscription & Contact Settings'}
            </span>
          </h3>
        </div>

        {subSavedMsg && (
          <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2 text-xs text-emerald-200">
            {subSavedMsg}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-400">
              {lang === 'ar' ? 'سعر الاشتراك الشهري ($)' : 'Monthly Subscription Price (USD)'}
            </label>
            <input
              type="number"
              min={1}
              value={subSettings.monthlyPriceUsd}
              onChange={(e) =>
                setSubSettings({ ...subSettings, monthlyPriceUsd: Number(e.target.value) })
              }
              dir="ltr"
              className="w-full rounded-xl border border-slate-700 bg-[#050A18]/90 px-3 py-2 font-mono text-xs text-white tabular-nums outline-none focus:border-emerald-400"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-400">
              {lang === 'ar' ? 'رقم واتساب للتفعيل (مع الرمز الدولي)' : 'WhatsApp Number (International)'}
            </label>
            <input
              type="text"
              value={subSettings.whatsappNumber}
              onChange={(e) =>
                setSubSettings({ ...subSettings, whatsappNumber: e.target.value })
              }
              dir="ltr"
              placeholder="963945597617"
              className="w-full rounded-xl border border-slate-700 bg-[#050A18]/90 px-3 py-2 font-mono text-xs text-white outline-none focus:border-emerald-400"
            />
          </div>

          <button
            type="submit"
            className="rounded-xl bg-emerald-400 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-300 cursor-pointer"
          >
            {lang === 'ar' ? 'حفظ إعدادات الاشتراك' : 'Save Subscription Settings'}
          </button>
        </div>
      </form>

      {/* Central VPS RADIUS Settings (Super Admin Only) */}
      <form
        onSubmit={handleSaveRadiusSettings}
        className="noc-glass rounded-2xl p-5 space-y-3 border border-indigo-400/35"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-indigo-300 flex items-center gap-2">
            <Shield className="h-4 w-4 text-indigo-300" />
            <span>
              {lang === 'ar'
                ? 'إعدادات سيرفر الراديوس المركزي (VPS RADIUS — حصرياً للسوبر أدمن)'
                : 'Central VPS RADIUS Server Settings (Super Admin Only)'}
            </span>
          </h3>
          <span className="font-mono text-[11px] text-slate-400" dir="ltr">
            /system_settings/radius.json
          </span>
        </div>

        {radiusSavedMsg && (
          <div className="rounded-xl border border-indigo-500/35 bg-indigo-500/10 px-4 py-2 text-xs text-indigo-200">
            {radiusSavedMsg}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
          <div>
            <label
              htmlFor="admin-radius-ip"
              className="mb-1 block text-[11px] font-semibold text-slate-400"
            >
              {lang === 'ar' ? 'عنوان IP لسيرفر الراديوس (VPS)' : 'RADIUS Server IP'}
            </label>
            <input
              id="admin-radius-ip"
              type="text"
              value={radiusSettings.serverIp}
              onChange={(e) =>
                setRadiusSettings({ ...radiusSettings, serverIp: e.target.value })
              }
              dir="ltr"
              placeholder="204.152.220.44"
              className="w-full rounded-xl border border-slate-700 bg-[#050A18]/90 px-3 py-2 font-mono text-xs text-white outline-none focus:border-indigo-400"
            />
          </div>

          <div>
            <label
              htmlFor="admin-radius-secret"
              className="mb-1 block text-[11px] font-semibold text-slate-400"
            >
              {lang === 'ar' ? 'المفتاح السري المشترك (Shared Secret)' : 'Shared Secret'}
            </label>
            <input
              id="admin-radius-secret"
              type="text"
              value={radiusSettings.sharedSecret}
              onChange={(e) =>
                setRadiusSettings({ ...radiusSettings, sharedSecret: e.target.value })
              }
              dir="ltr"
              placeholder="ShabanRadius2026"
              className="w-full rounded-xl border border-slate-700 bg-[#050A18]/90 px-3 py-2 font-mono text-xs text-white outline-none focus:border-indigo-400"
            />
          </div>

          <div>
            <label
              htmlFor="admin-radius-coa"
              className="mb-1 block text-[11px] font-semibold text-slate-400"
            >
              {lang === 'ar' ? 'بورت CoA / Incoming' : 'Incoming CoA Port'}
            </label>
            <input
              id="admin-radius-coa"
              type="number"
              min={1024}
              max={65535}
              value={radiusSettings.coaPort}
              onChange={(e) =>
                setRadiusSettings({ ...radiusSettings, coaPort: Number(e.target.value) })
              }
              dir="ltr"
              className="w-full rounded-xl border border-slate-700 bg-[#050A18]/90 px-3 py-2 font-mono text-xs text-white tabular-nums outline-none focus:border-indigo-400"
            />
          </div>

          <button
            type="submit"
            disabled={radiusSaving}
            className="rounded-xl bg-gradient-to-r from-indigo-400 to-cyan-400 px-4 py-2 text-xs font-bold text-slate-950 hover:brightness-110 disabled:opacity-50 cursor-pointer"
          >
            {radiusSaving
              ? lang === 'ar'
                ? 'جارٍ الحفظ...'
                : 'Saving...'
              : lang === 'ar'
              ? 'حفظ إعدادات الراديوس المركزي'
              : 'Save Central RADIUS Settings'}
          </button>
        </div>
      </form>

      {/* ismaeil AI Free Key Config (/system_settings/ai_config.json) */}
      <form
        onSubmit={handleSaveAiConfig}
        className="noc-glass rounded-2xl p-5 border border-sky-500/35 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-sky-300 flex items-center gap-2">
            <Sparkles className="h-4 w-4" />
            <span>
              {lang === 'ar'
                ? 'إعدادات الذكاء الاصطناعي المجاني (ismaeil AI Free Key Config)'
                : 'ismaeil AI Free Key Config (/system_settings/ai_config.json)'}
            </span>
          </h3>
          <span className="font-mono text-[11px] text-sky-300/80" dir="ltr">
            /system_settings/ai_config.json
          </span>
        </div>

        <p className="text-xs text-slate-300">
          {lang === 'ar'
            ? 'أضف مفتاح Gemini المجاني (AI Studio) أو Groq لتشغيل المساعد الهندسي السحابي لجميع المشتركين مع تفعيل التحويل التلقائي للوضع المحلي في حال غياب المفتاح.'
            : 'Configure a free Google Gemini or Groq API key to power Cloud Engineering Diagnostics across all users, with seamless fallback to the local offline engine.'}
        </p>

        {aiSavedMsg && (
          <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2 text-xs text-emerald-200">
            {aiSavedMsg}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-2">
            <label
              htmlFor="admin-ai-provider"
              className="mb-1 block text-[11px] font-semibold text-slate-400"
            >
              {lang === 'ar' ? 'مزود الخدمة' : 'Provider'}
            </label>
            <select
              id="admin-ai-provider"
              value={aiConfig.provider}
              onChange={(e) => {
                const nextProvider = e.target.value as AiProvider;
                setAiConfig({
                  ...aiConfig,
                  provider: nextProvider,
                  model:
                    nextProvider === 'groq' ? 'llama-3.3-70b-versatile' : 'gemini-2.5-flash',
                });
              }}
              className="w-full rounded-xl border border-slate-700 bg-[#050A18]/90 px-3 py-2 text-xs text-white outline-none focus:border-sky-400"
            >
              <option value="gemini">Google Gemini (Free)</option>
              <option value="groq">Groq Cloud (Free)</option>
            </select>
          </div>

          <div className="md:col-span-3">
            <label
              htmlFor="admin-ai-model"
              className="mb-1 block text-[11px] font-semibold text-slate-400"
            >
              {lang === 'ar' ? 'الموديل' : 'Model Name'}
            </label>
            <input
              id="admin-ai-model"
              type="text"
              value={aiConfig.model}
              onChange={(e) => setAiConfig({ ...aiConfig, model: e.target.value })}
              dir="ltr"
              placeholder={
                aiConfig.provider === 'groq' ? 'llama-3.3-70b-versatile' : 'gemini-2.5-flash'
              }
              className="w-full rounded-xl border border-slate-700 bg-[#050A18]/90 px-3 py-2 font-mono text-xs text-white outline-none focus:border-sky-400"
            />
          </div>

          <div className="md:col-span-4">
            <label
              htmlFor="admin-ai-key"
              className="mb-1 block text-[11px] font-semibold text-slate-400"
            >
              {lang === 'ar' ? 'مفتاح API المجاني' : 'Free API Key'}
            </label>
            <div className="relative">
              <input
                id="admin-ai-key"
                type={showAiKey ? 'text' : 'password'}
                value={aiConfig.apiKey}
                onChange={(e) => setAiConfig({ ...aiConfig, apiKey: e.target.value })}
                dir="ltr"
                placeholder={aiConfig.provider === 'groq' ? 'gsk_...' : 'AIza...'}
                className="w-full rounded-xl border border-slate-700 bg-[#050A18]/90 px-3 py-2 pe-9 font-mono text-xs text-white outline-none focus:border-sky-400"
              />
              <button
                type="button"
                onClick={() => setShowAiKey((s) => !s)}
                aria-label="Toggle API Key visibility"
                className="absolute inset-y-0 end-2 flex items-center text-slate-400 hover:text-white cursor-pointer"
              >
                {showAiKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>

          <div className="md:col-span-3 flex items-center gap-2">
            <label className="flex items-center gap-2 rounded-xl border border-slate-700 bg-[#050A18]/90 px-3 py-2 text-xs text-slate-200 cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={aiConfig.enabled}
                onChange={(e) => setAiConfig({ ...aiConfig, enabled: e.target.checked })}
                className="h-3.5 w-3.5 accent-sky-400"
              />
              <span>{lang === 'ar' ? 'مفعّل' : 'Enabled'}</span>
            </label>

            <button
              type="submit"
              disabled={aiSaving}
              className="flex-1 rounded-xl bg-gradient-to-r from-sky-400 to-emerald-400 px-3.5 py-2 text-xs font-extrabold text-slate-950 hover:brightness-110 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              {aiSaving
                ? lang === 'ar'
                  ? 'جارٍ الحفظ...'
                  : 'Saving...'
                : lang === 'ar'
                ? 'حفظ مفتاح AI'
                : 'Save AI Config'}
            </button>
          </div>
        </div>
      </form>

      {/* Create / Edit Customer Form */}
      <div className="noc-glass rounded-2xl p-5">
        <h3 className="mb-4 text-sm font-bold text-cyan-300 flex items-center gap-2">
          <Plus className="h-4 w-4" />
          <span>
            {editingId
              ? lang === 'ar'
                ? 'تعديل بيانات العميل'
                : 'Edit Customer Account'
              : lang === 'ar'
              ? 'إنشاء حساب عميل جديد'
              : 'Create New Customer Account'}
          </span>
        </h3>

        {statusMsg && (
          <div className="mb-4 rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-4 py-2.5 text-xs text-cyan-200">
            {statusMsg}
          </div>
        )}

        <form onSubmit={handleSaveCustomer} className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-7 gap-3">
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-400">
              {lang === 'ar' ? 'اسم العميل / الشبكة' : 'Customer Name'}
            </label>
            <input
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder={lang === 'ar' ? 'شبكة النجم السريع' : 'Starlink Net'}
              className="w-full rounded-xl border border-slate-700 bg-[#050A18]/90 px-3 py-2 text-xs text-white outline-none focus:border-cyan-400"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-400">
              {t.username}
            </label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="client_net"
              dir="ltr"
              className="w-full rounded-xl border border-slate-700 bg-[#050A18]/90 px-3 py-2 text-xs text-white outline-none focus:border-cyan-400"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-400">
              {t.password} {editingId ? (lang === 'ar' ? '(اختياري)' : '(optional)') : ''}
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              dir="ltr"
              className="w-full rounded-xl border border-slate-700 bg-[#050A18]/90 px-3 py-2 text-xs text-white outline-none focus:border-cyan-400"
            />
          </div>

          <div>
            <label
              htmlFor="admin-customer-account-type"
              className="mb-1 block text-[11px] font-semibold text-slate-400"
            >
              {lang === 'ar' ? 'نوع الحساب' : 'Account Type'}
            </label>
            <select
              id="admin-customer-account-type"
              data-testid="admin-account-type-select"
              value={accountType}
              onChange={(e) => setAccountType(e.target.value === 'reseller' ? 'reseller' : 'standard')}
              className="w-full rounded-xl border border-slate-700 bg-[#050A18]/90 px-3 py-2 text-xs font-bold text-white outline-none focus:border-cyan-400"
            >
              <option value="standard">
                {lang === 'ar' ? 'رسمي عادي' : 'Standard'}
              </option>
              <option value="reseller">
                {lang === 'ar' ? 'موزع رئيسي' : 'Master Reseller'}
              </option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-400">
              {lang === 'ar' ? 'أقصى عدد راوترات' : 'Max Routers'}
            </label>
            <input
              type="number"
              min={1}
              max={500}
              value={maxRouters}
              onChange={(e) => setMaxRouters(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-700 bg-[#050A18]/90 px-3 py-2 text-xs text-white tabular-nums outline-none focus:border-cyan-400"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-400">
              {lang === 'ar' ? 'تاريخ انتهاء الاشتراك' : 'Expiry Date'}
            </label>
            <input
              type="date"
              value={expiryDate}
              onChange={(e) => setExpiryDate(e.target.value)}
              dir="ltr"
              className="w-full rounded-xl border border-slate-700 bg-[#050A18]/90 px-3 py-2 text-xs text-white outline-none focus:border-cyan-400"
            />
          </div>

          <div className="md:col-span-3 lg:col-span-7 rounded-xl border border-slate-800 bg-slate-950/55 p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-cyan-300">
                {lang === 'ar'
                  ? 'مصفوفة الصلاحيات الممنوحة للحساب (كامل ✅ / مشاهدة فقط 👁️ / مقفل 🔒)'
                  : 'Granted Module Permissions (Full ✅ / View-Only 👁️ / Locked 🔒)'}
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setModulePermissions(createFullPermissionsMap('full'))}
                  className="rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2 py-1 text-[10px] font-bold text-emerald-300 hover:bg-emerald-500/20 cursor-pointer"
                >
                  {lang === 'ar' ? 'الكل كامل ✅' : 'All Full ✅'}
                </button>
                <button
                  type="button"
                  onClick={() => setModulePermissions(createFullPermissionsMap('view_only'))}
                  className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-2 py-1 text-[10px] font-bold text-amber-300 hover:bg-amber-500/20 cursor-pointer"
                >
                  {lang === 'ar' ? 'الكل مشاهدة 👁️' : 'All View-Only 👁️'}
                </button>
                <button
                  type="button"
                  onClick={() => setModulePermissions(createFullPermissionsMap('locked'))}
                  className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-2 py-1 text-[10px] font-bold text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                >
                  {lang === 'ar' ? 'قفل الكل 🔒' : 'Lock All 🔒'}
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {RBAC_GROUP_DEFINITIONS.map((grp) => {
                const level = modulePermissions[grp.key] ?? 'full';
                return (
                  <div
                    key={grp.key}
                    data-testid={`admin-rbac-row-${grp.key}`}
                    className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                      level === 'full'
                        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-100'
                        : level === 'view_only'
                        ? 'border-amber-500/40 bg-amber-500/10 text-amber-100'
                        : 'border-rose-500/35 bg-rose-500/10 text-rose-200'
                    }`}
                  >
                    <span className="truncate">{lang === 'ar' ? grp.labelAr : grp.labelEn}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      {(
                        [
                          {
                            id: 'full',
                            ar: 'كامل ✅',
                            en: 'Full ✅',
                            activeCls: 'bg-emerald-500 text-slate-950 border-emerald-400',
                          },
                          {
                            id: 'view_only',
                            ar: 'مشاهدة 👁️',
                            en: 'View 👁️',
                            activeCls: 'bg-amber-400 text-slate-950 border-amber-300',
                          },
                          {
                            id: 'locked',
                            ar: 'مقفل 🔒',
                            en: 'Locked 🔒',
                            activeCls: 'bg-rose-500 text-white border-rose-400',
                          },
                        ] as const
                      ).map((opt) => {
                        const isSelected = level === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            data-testid={`admin-rbac-level-${grp.key}-${opt.id}`}
                            onClick={() => setGroupAccessLevel(grp.key, opt.id)}
                            className={`rounded-lg border px-2 py-1 text-[10px] font-extrabold transition cursor-pointer ${
                              isSelected
                                ? opt.activeCls
                                : 'border-slate-700 bg-slate-900/70 text-slate-400 hover:text-white'
                            }`}
                          >
                            {lang === 'ar' ? opt.ar : opt.en}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="md:col-span-3 lg:col-span-7 flex items-center gap-2">
            <button
              type="submit"
              disabled={savingCustomer}
              className="rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-400 px-6 py-2 text-xs font-bold text-slate-950 hover:brightness-110 disabled:opacity-50 cursor-pointer"
            >
              {savingCustomer
                ? lang === 'ar'
                  ? 'جارٍ الحفظ...'
                  : 'Saving...'
                : editingId
                ? t.save
                : lang === 'ar'
                ? 'إضافة العميل'
                : 'Add Tenant'}
            </button>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="rounded-xl border border-slate-700 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800 cursor-pointer"
              >
                {t.cancel}
              </button>
            )}
          </div>
        </form>
      </div>

      {/* Customers Table */}
      <div className="noc-glass rounded-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-cyan-500/20 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-cyan-400" />
            <h3 className="text-sm font-bold text-white">
              {lang === 'ar' ? 'حسابات العملاء المسجلين' : 'Provisioned Customer Tenants'}
            </h3>
          </div>
          <span className="text-xs font-mono text-slate-400 tabular-nums">
            {customers.length}
          </span>
        </div>

        {customers.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">
            {lang === 'ar'
              ? 'لا توجد حسابات عملاء بعد. أنشئ أول حساب عميل من النموذج أعلاه.'
              : 'No customer accounts created yet. Use the form above to provision your first tenant.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead className="border-b border-slate-800 bg-slate-950/60 text-slate-400">
                <tr>
                  <th className="px-4 py-3 text-start font-semibold">
                    {lang === 'ar' ? 'العميل' : 'Customer'}
                  </th>
                  <th className="px-4 py-3 text-start font-semibold">{t.username}</th>
                  <th className="px-4 py-3 text-start font-semibold">
                    {lang === 'ar' ? 'نوع الحساب' : 'Type'}
                  </th>
                  <th className="px-4 py-3 text-start font-semibold">Tenant UUID</th>
                  <th className="px-4 py-3 text-start font-semibold">
                    {lang === 'ar' ? 'سيريال الراوتر (Serial)' : 'Serial Number'}
                  </th>
                  <th className="px-4 py-3 text-start font-semibold">
                    {lang === 'ar' ? 'الراوترات' : 'Routers'}
                  </th>
                  <th className="px-4 py-3 text-start font-semibold">
                    {lang === 'ar' ? 'الانتهاء' : 'Expiry'}
                  </th>
                  <th className="px-4 py-3 text-start font-semibold">
                    {lang === 'ar' ? 'الحالة' : 'Status'}
                  </th>
                  <th className="px-4 py-3 text-end font-semibold">
                    {lang === 'ar' ? 'إجراءات' : 'Actions'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {customers.map((c) => {
                  const todayYmd = new Date().toISOString().slice(0, 10);
                  const displayStatus = computeSubscriptionDisplayStatus(c, todayYmd);
                  const customerSerial = boundSerials[c.tenantUuid] || c.boundRouterSerial || '';
                  const isMasterReseller = c.accountType === 'reseller';
                  return (
                  <tr key={c.id} className="hover:bg-cyan-500/5 transition">
                    <td className="px-4 py-3 font-semibold text-white">{c.customerName}</td>
                    <td className="px-4 py-3 font-mono text-cyan-300" dir="ltr">
                      {c.username}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col gap-1">
                        <span
                          data-testid={`admin-account-type-${c.username}`}
                          className={`inline-block w-fit rounded-lg border px-2 py-0.5 text-[11px] font-bold whitespace-nowrap ${
                            isMasterReseller
                              ? 'border-indigo-400/45 bg-indigo-500/15 text-indigo-200'
                              : 'border-slate-700 bg-slate-900/80 text-slate-300'
                          }`}
                        >
                          {isMasterReseller
                            ? lang === 'ar'
                              ? 'موزع رئيسي'
                              : 'Master Reseller'
                            : lang === 'ar'
                            ? 'رسمي عادي'
                            : 'Standard'}
                        </span>
                        <span className="text-[10px] font-mono text-slate-400">
                          {c.allowedModules === undefined
                            ? lang === 'ar'
                              ? 'صلاحية كاملة'
                              : 'Full Access'
                            : `${c.allowedModules.length}/${ALL_RBAC_MODULE_GROUPS.length} ${
                                lang === 'ar' ? 'أقسام' : 'Modules'
                              }`}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-400" dir="ltr">
                      {c.tenantUuid.slice(0, 13)}...
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px]" dir="ltr">
                      {customerSerial ? (
                        <span
                          data-testid={`admin-serial-${c.username}`}
                          className="inline-block rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 font-bold text-cyan-200"
                        >
                          {customerSerial}
                        </span>
                      ) : (
                        <span className="text-slate-500">
                          {lang === 'ar' ? 'غير مربوط' : 'Unbound'}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-slate-200">
                      {c.maxRouters}
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-slate-300" dir="ltr">
                      {c.expiryDate}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        data-testid={`admin-status-${c.username}`}
                        className={`text-xs font-bold ${
                          displayStatus === 'active'
                            ? 'text-emerald-400'
                            : displayStatus === 'expired'
                            ? 'text-amber-300'
                            : 'text-rose-400'
                        }`}
                      >
                        {displayStatus === 'active'
                          ? lang === 'ar'
                            ? 'نشط'
                            : 'Active'
                          : displayStatus === 'expired'
                          ? lang === 'ar'
                            ? 'منتهي (البيانات محفوظة)'
                            : 'Expired (Data Intact)'
                          : lang === 'ar'
                          ? 'موقوف'
                          : 'Suspended'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5 flex-wrap">
                        <button
                          type="button"
                          disabled={resettingSerialId === c.tenantUuid}
                          onClick={() => handleResetRouterSerial(c)}
                          className="flex items-center gap-1 rounded-lg border border-cyan-500/35 bg-cyan-500/10 px-2 py-1 text-[11px] font-bold text-cyan-200 hover:bg-cyan-500/20 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                          title={
                            lang === 'ar'
                              ? 'تصفير السيريال للسماح بربط راوتر بديل'
                              : 'Reset bound router serial for hardware replacement'
                          }
                          aria-label={`Reset Serial ${c.username}`}
                        >
                          <span>{lang === 'ar' ? 'تصفير السيريال 🔄' : 'Reset Serial 🔄'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => renewThirtyDays(c)}
                          className="flex items-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2 py-1 text-[11px] font-bold text-emerald-300 hover:bg-emerald-500/20 cursor-pointer"
                          title={lang === 'ar' ? 'تمديد الاشتراك +30 يوماً' : 'Extend +30 Days'}
                          aria-label={`Renew 30d ${c.username}`}
                        >
                          <CalendarPlus className="h-3.5 w-3.5" />
                          <span>+30{lang === 'ar' ? 'ي' : 'd'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleStatus(c)}
                          className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-200 hover:border-cyan-500/40 cursor-pointer"
                          title={c.status === 'active' ? t.suspend : t.activate}
                          aria-label={`Toggle ${c.username}`}
                        >
                          {c.status === 'active' ? (
                            <UserX className="h-3.5 w-3.5 text-amber-400" />
                          ) : (
                            <UserCheck className="h-3.5 w-3.5 text-emerald-400" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => startEdit(c)}
                          className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-cyan-300 hover:border-cyan-500/40 cursor-pointer"
                          title={t.edit}
                          aria-label={`Edit ${c.username}`}
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={deletingId === c.id}
                          data-testid={`admin-delete-${c.username}`}
                          onClick={() => deleteCustomer(c)}
                          className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-1.5 text-rose-300 hover:bg-rose-500/20 disabled:opacity-50 cursor-pointer"
                          title={t.delete}
                          aria-label={`Delete ${c.username}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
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

      {/* Admin Security & Credentials Management */}
      <form
        onSubmit={handleUpdateAdminCredentials}
        className="noc-glass rounded-2xl p-5 space-y-4 border border-amber-400/35"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-amber-300 flex items-center gap-2">
            <Lock className="h-4 w-4 text-amber-300" />
            <span>
              {lang === 'ar'
                ? 'أمان وحساب السوبر أدمن (تغيير اسم المستخدم وكلمة المرور)'
                : 'Admin Security & Credentials'}
            </span>
          </h3>
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-slate-300" dir="ltr">
            <span className="rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-0.5 text-emerald-300">
              Salted SHA-256
            </span>
            <span className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-2.5 py-0.5 text-amber-200">
              3-Try / 15m Lockout
            </span>
            <span className="rounded-lg border border-cyan-500/35 bg-cyan-500/10 px-2.5 py-0.5 text-cyan-200">
              30m Idle Auto-Lock
            </span>
          </div>
        </div>

        {adminCredsStatus && (
          <div
            role="status"
            data-testid="admin-creds-status"
            className={`rounded-xl border px-4 py-2.5 text-xs ${
              adminCredsStatus.ok
                ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
                : 'border-rose-500/35 bg-rose-500/10 text-rose-200'
            }`}
          >
            {adminCredsStatus.text}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
          <div>
            <label
              htmlFor="admin-sec-current-password"
              className="mb-1 block text-[11px] font-semibold text-slate-400"
            >
              {lang === 'ar' ? 'كلمة المرور الحالية' : 'Current Password'}
            </label>
            <input
              id="admin-sec-current-password"
              type="password"
              autoComplete="current-password"
              value={adminCurrentPassword}
              onChange={(e) => setAdminCurrentPassword(e.target.value)}
              disabled={adminCredsSaving}
              placeholder="••••••••"
              dir="ltr"
              className="w-full rounded-xl border border-slate-700 bg-[#050A18]/90 px-3 py-2 text-xs text-white outline-none focus:border-amber-400"
            />
          </div>

          <div>
            <label
              htmlFor="admin-sec-new-username"
              className="mb-1 block text-[11px] font-semibold text-slate-400"
            >
              {lang === 'ar' ? 'اسم المستخدم الجديد' : 'New Admin Username'}
            </label>
            <input
              id="admin-sec-new-username"
              type="text"
              autoComplete="username"
              value={adminNewUsername}
              onChange={(e) => setAdminNewUsername(e.target.value)}
              disabled={adminCredsSaving}
              placeholder="superadmin"
              dir="ltr"
              className="w-full rounded-xl border border-slate-700 bg-[#050A18]/90 px-3 py-2 font-mono text-xs text-white outline-none focus:border-amber-400"
            />
          </div>

          <div>
            <label
              htmlFor="admin-sec-new-password"
              className="mb-1 block text-[11px] font-semibold text-slate-400"
            >
              {lang === 'ar' ? 'كلمة المرور الجديدة (8+)' : 'New Password (8+)'}
            </label>
            <input
              id="admin-sec-new-password"
              type="password"
              autoComplete="new-password"
              value={adminNewPassword}
              onChange={(e) => setAdminNewPassword(e.target.value)}
              disabled={adminCredsSaving}
              placeholder="••••••••••••"
              dir="ltr"
              className="w-full rounded-xl border border-slate-700 bg-[#050A18]/90 px-3 py-2 text-xs text-white outline-none focus:border-amber-400"
            />
          </div>

          <div>
            <label
              htmlFor="admin-sec-confirm-password"
              className="mb-1 block text-[11px] font-semibold text-slate-400"
            >
              {lang === 'ar' ? 'تأكيد كلمة المرور' : 'Confirm New Password'}
            </label>
            <input
              id="admin-sec-confirm-password"
              type="password"
              autoComplete="new-password"
              value={adminConfirmPassword}
              onChange={(e) => setAdminConfirmPassword(e.target.value)}
              disabled={adminCredsSaving}
              placeholder="••••••••••••"
              dir="ltr"
              className="w-full rounded-xl border border-slate-700 bg-[#050A18]/90 px-3 py-2 text-xs text-white outline-none focus:border-amber-400"
            />
          </div>

          <button
            id="admin-sec-submit-btn"
            type="submit"
            disabled={adminCredsSaving}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 px-4 py-2 text-xs font-bold text-slate-950 hover:brightness-110 disabled:opacity-50 cursor-pointer"
          >
            <KeyRound className="h-3.5 w-3.5" />
            <span>
              {adminCredsSaving
                ? lang === 'ar'
                  ? 'جارٍ التحديث...'
                  : 'Updating...'
                : lang === 'ar'
                ? 'تحديث بيانات الأدمن 🔒'
                : 'Update Admin Credentials 🔒'}
            </span>
          </button>
        </div>
      </form>

      {/* Security Audit Logs */}
      <div className="noc-glass rounded-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-cyan-500/20 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-emerald-400" />
            <h3 className="text-sm font-bold text-white">
              {lang === 'ar' ? 'سجلات التدقيق الأمني' : 'System Security Audit Logs'}
            </h3>
          </div>
          <span className="text-xs font-mono text-slate-400 tabular-nums">{logs.length}</span>
        </div>

        <div className="max-h-64 overflow-y-auto divide-y divide-slate-800/60">
          {logs.length === 0 ? (
            <p className="p-6 text-center text-xs text-slate-500">
              {lang === 'ar' ? 'لا توجد سجلات بعد.' : 'No security events logged yet.'}
            </p>
          ) : (
            logs.slice(0, 40).map((log) => (
              <div
                key={log.id}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`font-mono font-bold ${
                      log.severity === 'critical'
                        ? 'text-rose-400'
                        : log.severity === 'warning'
                        ? 'text-amber-400'
                        : 'text-emerald-400'
                    }`}
                  >
                    {log.action}
                  </span>
                  <span className="text-slate-300 truncate">{log.details}</span>
                </div>
                <span className="font-mono text-[11px] text-slate-500 tabular-nums" dir="ltr">
                  {log.actor} · {new Date(log.timestamp).toLocaleTimeString()}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
