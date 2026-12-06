import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Cpu,
  ExternalLink,
  GitBranch,
  Lock,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  ShieldCheck,
  Terminal,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import {
  ALL_RBAC_MODULE_GROUPS,
  Language,
  ModuleAccessLevel,
  RadiusPlan,
  RadiusSubBranch,
  RbacModuleGroup,
  RbacPermissionsMap,
  RouterOSVersion,
  SystemRadiusSettings,
} from '../../../types/mikrocore';
import {
  buildBranchOneLineConnectorScript,
  computeBranchStats,
  createCleanBranchRadiusData,
} from '../../../engine/branchEngine';
import { buildRadiusLinkScript } from '../../../engine/radiusEngine';
import {
  BranchLiveRouterStatus,
  cloudBindBranchRouterSerialIfUnbound,
  cloudDeleteBranch,
  cloudFetchBranchLiveStatus,
  cloudFetchSubReseller,
  cloudFetchTenant,
  cloudPatchBranch,
  cloudPatchSubReseller,
  cloudPutBranch,
  cloudPutSubReseller,
  cloudSendAndAwaitRouterCommand,
} from '../../../utils/firebaseCloud';
import {
  RBAC_GROUP_DEFINITIONS,
  capAccessLevel,
  deriveAllowedModulesFromPermissions,
  filterDelegatableModulePermissions,
  resolvePermissionsMap,
} from '../../../utils/rbac';
import { generateUUID, sanitizeCliToken, sanitizeInput, sha256Hex } from '../../../utils/security';

interface RadiusBranchesTabProps {
  lang: Language;
  parentTenantUuid: string;
  parentExpiryDate?: string;
  parentAllowedModules?: string[];
  parentModulePermissions?: RbacPermissionsMap;
  masterPlans: RadiusPlan[];
  radiusSettings: SystemRadiusSettings;
  branches: RadiusSubBranch[];
  branchLiveStatuses: Record<string, BranchLiveRouterStatus>;
  onRefreshBranches: () => Promise<void>;
  onBranchesChanged: (next: RadiusSubBranch[]) => void;
  onBranchLiveStatusUpdated: (branchId: string, status: BranchLiveRouterStatus) => void;
  onOpenBranchRadius: (branchId: string) => void;
  readOnly?: boolean;
}

const ACCESS_RANK: Record<ModuleAccessLevel, number> = {
  locked: 0,
  view_only: 1,
  full: 2,
};

export const RadiusBranchesTab: React.FC<RadiusBranchesTabProps> = ({
  lang,
  parentTenantUuid,
  parentExpiryDate,
  parentAllowedModules,
  parentModulePermissions,
  masterPlans,
  radiusSettings,
  branches,
  branchLiveStatuses,
  onRefreshBranches,
  onBranchesChanged,
  onBranchLiveStatusUpdated,
  onOpenBranchRadius,
  readOnly = false,
}) => {
  const parentEffectiveMap = resolvePermissionsMap(
    parentModulePermissions,
    parentAllowedModules,
    'full'
  );

  const [showAddForm, setShowAddForm] = useState(false);
  const [branchName, setBranchName] = useState('');
  const [subUsername, setSubUsername] = useState('');
  const [subPassword, setSubPassword] = useState('');
  const [newBranchPerms, setNewBranchPerms] = useState<Record<RbacModuleGroup, ModuleAccessLevel>>(
    () => ({ ...parentEffectiveMap })
  );
  const [creating, setCreating] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [linkingBranchId, setLinkingBranchId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const [connectorModalBranch, setConnectorModalBranch] = useState<RadiusSubBranch | null>(null);
  const [connectorOs, setConnectorOs] = useState<RouterOSVersion>('v7');
  const [copiedScript, setCopiedScript] = useState(false);

  const [editingPermissionsBranch, setEditingPermissionsBranch] =
    useState<RadiusSubBranch | null>(null);
  const [editingPermissionsMap, setEditingPermissionsMap] = useState<
    Record<RbacModuleGroup, ModuleAccessLevel>
  >(() => ({ ...parentEffectiveMap }));
  const [savingPermissions, setSavingPermissions] = useState(false);

  const [deletingBranchTarget, setDeletingBranchTarget] = useState<RadiusSubBranch | null>(null);
  const [deletingBranchBusy, setDeletingBranchBusy] = useState(false);

  useEffect(() => {
    setCopiedScript(false);
  }, [connectorModalBranch?.branchId, connectorOs]);

  const setCreatePermissionLevel = (key: RbacModuleGroup, level: ModuleAccessLevel) => {
    const capped = capAccessLevel(parentEffectiveMap[key], level);
    setNewBranchPerms((prev) => ({ ...prev, [key]: capped }));
  };

  const openPermissionsModal = (branch: RadiusSubBranch) => {
    if (readOnly) return;
    const initialMap = filterDelegatableModulePermissions(
      parentModulePermissions,
      parentAllowedModules,
      branch.modulePermissions,
      branch.allowedModules
    );
    setEditingPermissionsMap(initialMap);
    setEditingPermissionsBranch(branch);
  };

  const handleSaveBranchPermissions = async () => {
    if (readOnly || !editingPermissionsBranch) return;
    const filteredPerms = filterDelegatableModulePermissions(
      parentModulePermissions,
      parentAllowedModules,
      editingPermissionsMap
    );
    const filteredModules = deriveAllowedModulesFromPermissions(filteredPerms);
    setSavingPermissions(true);
    try {
      const [subRes, brRes] = await Promise.all([
        cloudPatchSubReseller(editingPermissionsBranch.username, {
          allowedModules: filteredModules,
          modulePermissions: filteredPerms,
        }),
        cloudPatchBranch(parentTenantUuid, editingPermissionsBranch.branchId, {
          allowedModules: filteredModules,
          modulePermissions: filteredPerms,
        }),
      ]);
      if (!subRes.ok || !brRes.ok) {
        setNotice({
          ok: false,
          text:
            lang === 'ar'
              ? 'تعذر حفظ صلاحيات الشبكة الفرعية في السحابة.'
              : 'Failed to save branch permissions in cloud.',
        });
        return;
      }
      onBranchesChanged(
        branches.map((b) =>
          b.branchId === editingPermissionsBranch.branchId
            ? { ...b, allowedModules: filteredModules, modulePermissions: filteredPerms }
            : b
        )
      );
      setNotice({
        ok: true,
        text:
          lang === 'ar'
            ? `تم تحديث صلاحيات الفرع "${editingPermissionsBranch.branchName}" بنجاح ✅`
            : `Updated permissions for "${editingPermissionsBranch.branchName}" ✅`,
      });
      setEditingPermissionsBranch(null);
    } finally {
      setSavingPermissions(false);
    }
  };

  const handleConfirmDeleteBranch = async () => {
    if (readOnly || !deletingBranchTarget) return;
    setDeletingBranchBusy(true);
    try {
      const res = await cloudDeleteBranch(
        parentTenantUuid,
        deletingBranchTarget.branchId,
        deletingBranchTarget.username
      );
      if (!res.ok) {
        setNotice({
          ok: false,
          text:
            lang === 'ar'
              ? `تعذر حذف الشبكة الفرعية (${res.error || 'خطأ شبكة'}).`
              : `Failed to delete branch (${res.error || 'network error'}).`,
        });
        return;
      }
      onBranchesChanged(
        branches.filter((b) => b.branchId !== deletingBranchTarget.branchId)
      );
      setNotice({
        ok: true,
        text:
          lang === 'ar'
            ? `تم حذف الشبكة الفرعية "${deletingBranchTarget.branchName}" وحسابها نهائياً 🗑️`
            : `Permanently deleted branch "${deletingBranchTarget.branchName}" 🗑️`,
      });
      setDeletingBranchTarget(null);
    } finally {
      setDeletingBranchBusy(false);
    }
  };

  const handleRefreshAll = async () => {
    setRefreshing(true);
    try {
      await onRefreshBranches();
    } finally {
      setRefreshing(false);
    }
  };

  const handleCreateBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) return;
    const cleanName = sanitizeInput(branchName);
    const cleanUser = sanitizeInput(subUsername).toLowerCase();

    if (!cleanName || !cleanUser || !subPassword.trim()) {
      setNotice({
        ok: false,
        text:
          lang === 'ar'
            ? 'يرجى إدخال اسم الشبكة الفرعية واسم المستخدم وكلمة المرور.'
            : 'Please enter branch name, sub-reseller username, and password.',
      });
      return;
    }

    if (cleanUser.length < 3) {
      setNotice({
        ok: false,
        text:
          lang === 'ar'
            ? 'اسم المستخدم يجب أن يتكون من 3 أحرف على الأقل.'
            : 'Username must be at least 3 characters.',
      });
      return;
    }

    if (branches.some((b) => b.username.toLowerCase() === cleanUser)) {
      setNotice({
        ok: false,
        text:
          lang === 'ar'
            ? 'اسم مستخدم الموزع الفرعي موجود مسبقاً في شبكتك.'
            : 'This sub-reseller username already exists in your branches.',
      });
      return;
    }

    setCreating(true);
    setNotice(null);

    try {
      const [tenantCheck, subCheck] = await Promise.all([
        cloudFetchTenant(cleanUser),
        cloudFetchSubReseller(cleanUser),
      ]);

      if ((tenantCheck.ok && tenantCheck.tenant) || (subCheck.ok && subCheck.subReseller)) {
        setNotice({
          ok: false,
          text:
            lang === 'ar'
              ? 'اسم المستخدم مسجل مسبقاً في المنصة — اختر اسماً آخر.'
              : 'Username is already registered on the platform — please choose another.',
        });
        setCreating(false);
        return;
      }

      const branchId = sanitizeCliToken(`br_${generateUUID().replace(/-/g, '').slice(0, 12)}`, `br_${Date.now()}`);
      const passwordHash = await sha256Hex(subPassword);
      const nowIso = new Date().toISOString();
      const cleanData = createCleanBranchRadiusData({
        branchId,
        branchName: cleanName,
        inheritedPlans: masterPlans,
      });

      const grantedPerms = filterDelegatableModulePermissions(
        parentModulePermissions,
        parentAllowedModules,
        newBranchPerms
      );
      const grantedModules = deriveAllowedModulesFromPermissions(grantedPerms);

      const newBranch: RadiusSubBranch = {
        ...cleanData,
        branchId,
        parentTenantUuid,
        branchName: cleanName,
        username: cleanUser,
        status: 'active',
        allowedModules: grantedModules,
        modulePermissions: grantedPerms,
        createdAt: nowIso,
      };

      const [subRes, branchRes] = await Promise.all([
        cloudPutSubReseller({
          username: cleanUser,
          passwordHash,
          parentTenantUuid,
          branchId,
          branchName: cleanName,
          status: 'active',
          expiryDate: parentExpiryDate,
          allowedModules: grantedModules,
          modulePermissions: grantedPerms,
          createdAt: nowIso,
        }),
        cloudPutBranch(parentTenantUuid, newBranch),
      ]);

      if (!subRes.ok || !branchRes.ok) {
        setNotice({
          ok: false,
          text:
            lang === 'ar'
              ? `تعذر حفظ الشبكة الفرعية في السحابة (${subRes.error || branchRes.error || 'خطأ شبكة'}).`
              : `Failed to save sub-branch to Firebase (${subRes.error || branchRes.error || 'network error'}).`,
        });
        setCreating(false);
        return;
      }

      onBranchesChanged([newBranch, ...branches]);
      setBranchName('');
      setSubUsername('');
      setSubPassword('');
      setNewBranchPerms({ ...parentEffectiveMap });
      setShowAddForm(false);
      setNotice({
        ok: true,
        text:
          lang === 'ar'
            ? `تم إنشاء الشبكة الفرعية "${cleanName}" (@${cleanUser}) بنجاح ✅`
            : `Created sub-branch "${cleanName}" (@${cleanUser}) successfully ✅`,
      });
    } finally {
      setCreating(false);
    }
  };

  const handleToggleBranchStatus = async (branch: RadiusSubBranch) => {
    if (readOnly) return;
    const nextStatus: 'active' | 'paused' = branch.status === 'paused' ? 'active' : 'paused';
    setTogglingId(branch.branchId);
    try {
      const [subRes, brRes] = await Promise.all([
        cloudPatchSubReseller(branch.username, { status: nextStatus }),
        cloudPatchBranch(parentTenantUuid, branch.branchId, { status: nextStatus }),
      ]);
      if (!subRes.ok || !brRes.ok) {
        setNotice({
          ok: false,
          text:
            lang === 'ar'
              ? 'تعذر تحديث حالة الشبكة الفرعية في السحابة.'
              : 'Failed to update branch status in cloud.',
        });
        return;
      }
      onBranchesChanged(
        branches.map((b) =>
          b.branchId === branch.branchId ? { ...b, status: nextStatus } : b
        )
      );
      setNotice({
        ok: true,
        text:
          nextStatus === 'paused'
            ? lang === 'ar'
              ? `تم إيقاف الشبكة الفرعية "${branch.branchName}" مؤقتاً ⏸️`
              : `Paused branch "${branch.branchName}" ⏸️`
            : lang === 'ar'
            ? `تم تفعيل الشبكة الفرعية "${branch.branchName}" ▶️`
            : `Activated branch "${branch.branchName}" ▶️`,
      });
    } finally {
      setTogglingId(null);
    }
  };

  const handleConnectBranchRouter = async (branch: RadiusSubBranch) => {
    if (readOnly) return;
    setLinkingBranchId(branch.branchId);
    setConnectorModalBranch(branch);
    try {
      const liveRes = await cloudFetchBranchLiveStatus(branch.branchId);
      if (!liveRes.ok) return;

      onBranchLiveStatusUpdated(branch.branchId, liveRes.status);

      if (liveRes.status.online && liveRes.status.routerId) {
        const scriptToPush = buildRadiusLinkScript({
          osVersion: connectorOs,
          tenantUuid: branch.branchId,
          routerId: liveRes.status.routerId,
          serialNumber: liveRes.status.serialNumber || undefined,
          settings: radiusSettings,
          bruteForceShield: false,
          parentTenantUuid,
          branchId: branch.branchId,
        });

        await cloudSendAndAwaitRouterCommand(
          branch.branchId,
          liveRes.status.routerId,
          scriptToPush
        );

        let updatedSerial = branch.bound_router_serial;
        if (liveRes.status.serialNumber) {
          const bindRes = await cloudBindBranchRouterSerialIfUnbound(
            parentTenantUuid,
            branch.branchId,
            liveRes.status.serialNumber
          );
          if (bindRes.ok && bindRes.boundSerial) {
            updatedSerial = bindRes.boundSerial;
          } else if (bindRes.conflict && bindRes.boundSerial) {
            updatedSerial = bindRes.boundSerial;
          }
        }

        const nextSetup = {
          ...branch.setup,
          bruteForceShield: Boolean(branch.setup?.bruteForceShield),
          linked: true,
          linkedRouterId: liveRes.status.routerId,
          linkedAt: new Date().toISOString(),
          ...(updatedSerial ? { boundRouterSerial: updatedSerial } : {}),
        };
        await cloudPatchBranch(parentTenantUuid, branch.branchId, {
          setup: nextSetup,
          ...(updatedSerial ? { bound_router_serial: updatedSerial } : {}),
        });

        onBranchesChanged(
          branches.map((b) =>
            b.branchId === branch.branchId
              ? {
                  ...b,
                  setup: nextSetup,
                  ...(updatedSerial ? { bound_router_serial: updatedSerial } : {}),
                }
              : b
          )
        );

        setNotice({
          ok: true,
          text:
            lang === 'ar'
              ? `تم ربط راوتر الفرع "${branch.branchName}" بسيرفر الراديوس السحابي وحفظ السيريال تلقائياً ⚡`
              : `Auto-bound Cloud RADIUS & router serial for "${branch.branchName}" ⚡`,
        });
      }
    } finally {
      setLinkingBranchId(null);
    }
  };

  const connectorScript = connectorModalBranch
    ? buildBranchOneLineConnectorScript({
        osVersion: connectorOs,
        parentTenantUuid,
        branchId: connectorModalBranch.branchId,
        branchName: connectorModalBranch.branchName,
        routerId: branchLiveStatuses[connectorModalBranch.branchId]?.routerId || 'router_sandbox_1',
        serialNumber:
          branchLiveStatuses[connectorModalBranch.branchId]?.serialNumber ||
          connectorModalBranch.bound_router_serial,
        settings: radiusSettings,
      })
    : '';

  const handleCopyConnectorScript = async () => {
    if (!connectorScript) return;
    try {
      await navigator.clipboard.writeText(connectorScript);
      setCopiedScript(true);
      setTimeout(() => setCopiedScript(false), 2500);
    } catch {
      // ignore clipboard errors in restricted environments
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="noc-glass rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4 border border-indigo-400/25">
        <div className="space-y-1">
          <h3 className="text-base font-extrabold text-white flex items-center gap-2">
            <GitBranch className="h-5 w-5 text-cyan-400" />
            <span>
              {lang === 'ar'
                ? 'إدارة الشبكات الفرعية للموزع الرئيسي'
                : 'Master Reseller Sub-Branches'}
            </span>
            <span className="rounded-lg border border-indigo-400/35 bg-indigo-500/15 px-2 py-0.5 font-mono text-xs text-indigo-200 tabular-nums">
              {branches.length}
            </span>
          </h3>
          <p className="text-xs text-slate-400">
            {lang === 'ar'
              ? 'أنشئ حسابات فرعية لموزعيك، راقب حالة راوتراتهم ومبيعاتهم لحظياً، واربط كل فرع بسيرفر الراديوس السحابي بضغطة زر.'
              : 'Provision isolated sub-reseller branches, monitor router connectivity & sales live, and link each branch router to Cloud RADIUS.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleRefreshAll}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-[#050A18]/80 px-3.5 py-2.5 text-xs font-bold text-slate-200 hover:border-cyan-400/50 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>{lang === 'ar' ? 'تحديث الحالة' : 'Refresh'}</span>
          </button>

          {!readOnly && (
            <button
              type="button"
              data-testid="add-branch-toggle-btn"
              onClick={() => setShowAddForm((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-400 px-4 py-2.5 text-xs font-extrabold text-slate-950 shadow-[0_0_20px_rgba(0,229,255,0.22)] hover:brightness-110 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>{lang === 'ar' ? '+ إضافة شبكة فرعية' : '+ Add Sub-Branch'}</span>
            </button>
          )}
        </div>
      </div>

      {notice && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-2.5 text-xs font-semibold ${
            notice.ok
              ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
              : 'border-rose-500/35 bg-rose-500/10 text-rose-200'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Create Sub-Branch Form */}
      {showAddForm && !readOnly && (
        <form
          onSubmit={handleCreateBranch}
          data-testid="create-branch-form"
          className="noc-glass rounded-2xl p-5 space-y-4 border border-cyan-400/40"
        >
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-bold text-cyan-300 flex items-center gap-2">
              <Plus className="h-4 w-4" />
              <span>
                {lang === 'ar' ? 'إنشاء شبكة فرعية جديدة' : 'Create New Sub-Branch'}
              </span>
            </h4>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="rounded-lg border border-slate-700 p-1 text-slate-400 hover:text-white cursor-pointer"
              aria-label={lang === 'ar' ? 'إغلاق' : 'Close'}
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
            <div>
              <label
                htmlFor="branch-name-input"
                className="mb-1 block text-[11px] font-semibold text-slate-300"
              >
                {lang === 'ar' ? 'اسم الشبكة الفرعية' : 'Branch Name'}
              </label>
              <input
                id="branch-name-input"
                type="text"
                value={branchName}
                onChange={(e) => setBranchName(e.target.value)}
                placeholder={lang === 'ar' ? 'فرع ريف حلب' : 'North Branch'}
                className="w-full rounded-xl border border-slate-700 bg-[#050A18]/90 px-3 py-2.5 text-xs text-white outline-none focus:border-cyan-400"
              />
            </div>

            <div>
              <label
                htmlFor="branch-username-input"
                className="mb-1 block text-[11px] font-semibold text-slate-300"
              >
                {lang === 'ar' ? 'اسم مستخدم الموزع الفرعي' : 'Sub-Reseller Username'}
              </label>
              <input
                id="branch-username-input"
                type="text"
                dir="ltr"
                value={subUsername}
                onChange={(e) => setSubUsername(e.target.value)}
                placeholder="branch_north"
                className="w-full rounded-xl border border-slate-700 bg-[#050A18]/90 px-3 py-2.5 font-mono text-xs text-white outline-none focus:border-cyan-400"
              />
            </div>

            <div>
              <label
                htmlFor="branch-password-input"
                className="mb-1 block text-[11px] font-semibold text-slate-300"
              >
                {lang === 'ar' ? 'كلمة المرور' : 'Sub-Reseller Password'}
              </label>
              <input
                id="branch-password-input"
                type="password"
                dir="ltr"
                value={subPassword}
                onChange={(e) => setSubPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-slate-700 bg-[#050A18]/90 px-3 py-2.5 text-xs text-white outline-none focus:border-cyan-400"
              />
            </div>

            <button
              type="submit"
              disabled={creating}
              data-testid="submit-create-branch-btn"
              className="rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-400 px-4 py-2.5 text-xs font-extrabold text-slate-950 hover:brightness-110 disabled:opacity-50 cursor-pointer"
            >
              {creating
                ? lang === 'ar'
                  ? 'جارٍ الإنشاء...'
                  : 'Creating...'
                : lang === 'ar'
                ? 'حفظ وإنشاء الفرع ✅'
                : 'Create Sub-Branch ✅'}
            </button>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 space-y-2.5">
            <p className="text-[11px] font-bold text-cyan-300">
              {lang === 'ar'
                ? 'صلاحيات الموزع الفرعي (كامل ✅ / مشاهدة فقط 👁️ / مقفل 🔒 — مقيدة بصلاحياتك):'
                : 'Sub-Branch Permissions (Full ✅ / View-Only 👁️ / Locked 🔒 — Scoped to your tier):'}
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {RBAC_GROUP_DEFINITIONS.map((grp) => {
                const parentLevel = parentEffectiveMap[grp.key];
                const parentLocked = parentLevel === 'locked';
                const currentLevel = capAccessLevel(parentLevel, newBranchPerms[grp.key] ?? parentLevel);
                return (
                  <div
                    key={grp.key}
                    data-testid={`branch-create-rbac-${grp.key}`}
                    className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                      parentLocked
                        ? 'border-slate-800 bg-slate-950/60 text-slate-500 opacity-75'
                        : currentLevel === 'full'
                        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-100'
                        : currentLevel === 'view_only'
                        ? 'border-amber-500/40 bg-amber-500/10 text-amber-100'
                        : 'border-rose-500/35 bg-rose-500/10 text-rose-200'
                    }`}
                  >
                    <span className="truncate">{lang === 'ar' ? grp.labelAr : grp.labelEn}</span>
                    {parentLocked ? (
                      <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 text-[10px] text-amber-300">
                        🔒 {lang === 'ar' ? 'مقفل من الإدارة' : 'Locked by Admin'}
                      </span>
                    ) : (
                      <div className="flex items-center gap-1 shrink-0">
                        {(
                          [
                            { id: 'full', ar: 'كامل ✅', en: 'Full ✅', cls: 'bg-emerald-500 text-slate-950 border-emerald-400' },
                            { id: 'view_only', ar: 'مشاهدة 👁️', en: 'View 👁️', cls: 'bg-amber-400 text-slate-950 border-amber-300' },
                            { id: 'locked', ar: 'مقفل 🔒', en: 'Locked 🔒', cls: 'bg-rose-500 text-white border-rose-400' },
                          ] as const
                        ).map((opt) => {
                          const disabled = ACCESS_RANK[opt.id] > ACCESS_RANK[parentLevel];
                          const selected = currentLevel === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              disabled={disabled}
                              onClick={() => setCreatePermissionLevel(grp.key, opt.id)}
                              className={`rounded-lg border px-2 py-1 text-[10px] font-extrabold transition ${
                                disabled
                                  ? 'border-slate-800 bg-slate-950 text-slate-600 opacity-45 cursor-not-allowed'
                                  : selected
                                  ? `${opt.cls} cursor-pointer`
                                  : 'border-slate-700 bg-slate-900/70 text-slate-400 hover:text-white cursor-pointer'
                              }`}
                            >
                              {lang === 'ar' ? opt.ar : opt.en}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </form>
      )}

      {/* Sub-Branches Cards Grid */}
      {branches.length === 0 ? (
        <div className="noc-glass rounded-2xl p-10 text-center space-y-2 border border-slate-800">
          <GitBranch className="h-8 w-8 text-indigo-400 mx-auto opacity-80" />
          <p className="text-sm font-bold text-white">
            {lang === 'ar'
              ? 'لا توجد شبكات فرعية مسجلة بعد'
              : 'No sub-branches created yet'}
          </p>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            {lang === 'ar'
              ? 'اضغط على "+ إضافة شبكة فرعية" لإنشاء أول حساب موزع فرعي معزول بالكامل.'
              : 'Click "+ Add Sub-Branch" above to provision your first isolated sub-reseller branch.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {branches.map((branch) => {
            const stats = computeBranchStats(branch);
            const live = branchLiveStatuses[branch.branchId];
            const isOnline = Boolean(live?.online);
            const displaySerial =
              live?.serialNumber ||
              branch.bound_router_serial ||
              branch.setup?.boundRouterSerial ||
              '';
            const isPaused = branch.status === 'paused';

            return (
              <div
                key={branch.branchId}
                data-testid={`branch-card-${branch.branchId}`}
                className={`noc-glass rounded-2xl p-5 space-y-4 border transition ${
                  isPaused
                    ? 'border-amber-500/40 bg-amber-950/10'
                    : isOnline
                    ? 'border-emerald-400/35'
                    : 'border-slate-800'
                }`}
              >
                {/* Top Card Header */}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <h4 className="text-sm font-extrabold text-white truncate">
                      {branch.branchName}
                    </h4>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono" dir="ltr">
                      <span className="text-cyan-300">@{branch.username}</span>
                      <span className="text-slate-600">·</span>
                      <span className="text-slate-400">{branch.branchId}</span>
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <span
                      data-testid={`branch-live-badge-${branch.branchId}`}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-0.5 text-[11px] font-extrabold ${
                        isOnline
                          ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                          : 'border-rose-500/35 bg-rose-500/10 text-rose-300'
                      }`}
                    >
                      {isOnline
                        ? lang === 'ar'
                          ? 'متصل 🟢'
                          : 'Online 🟢'
                        : lang === 'ar'
                        ? 'غير متصل 🔴'
                        : 'Offline 🔴'}
                    </span>

                    {isPaused && (
                      <span className="rounded-md border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                        {lang === 'ar' ? 'موقوف مؤقتاً' : 'Paused'}
                      </span>
                    )}
                  </div>
                </div>

                {/* Bound Router Serial Row */}
                <div className="rounded-xl border border-slate-800 bg-[#050A18]/75 px-3 py-2 flex items-center justify-between gap-2 text-xs">
                  <span className="text-slate-400 flex items-center gap-1.5">
                    <Cpu className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
                    <span>{lang === 'ar' ? 'سيريال الراوتر:' : 'Router Serial:'}</span>
                  </span>
                  <span
                    data-testid={`branch-serial-${branch.branchId}`}
                    dir="ltr"
                    className="font-mono font-bold text-cyan-200 truncate"
                  >
                    {displaySerial || (lang === 'ar' ? 'غير مربوط بعد' : 'Unbound')}
                  </span>
                </div>

                {/* Accurate Branch Stats */}
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl border border-slate-800 bg-[#050A18]/75 p-2.5">
                    <p className="text-[10px] font-semibold text-slate-400">
                      {lang === 'ar' ? 'شغالة' : 'Active'}
                    </p>
                    <p
                      data-testid={`branch-stat-active-${branch.branchId}`}
                      className="mt-0.5 font-mono text-base font-black text-cyan-300 tabular-nums"
                    >
                      {stats.activeCards}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-[#050A18]/75 p-2.5">
                    <p className="text-[10px] font-semibold text-slate-400">
                      {lang === 'ar' ? 'جديدة' : 'Unused'}
                    </p>
                    <p
                      data-testid={`branch-stat-unused-${branch.branchId}`}
                      className="mt-0.5 font-mono text-base font-black text-emerald-300 tabular-nums"
                    >
                      {stats.unusedCards}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-[#050A18]/75 p-2.5">
                    <p className="text-[10px] font-semibold text-slate-400">
                      {lang === 'ar' ? 'المبيعات' : 'Sales'}
                    </p>
                    <p
                      data-testid={`branch-stat-sales-${branch.branchId}`}
                      dir="ltr"
                      className="mt-0.5 font-mono text-sm font-black text-amber-300 tabular-nums truncate"
                    >
                      {stats.primarySalesTotal} {stats.primaryCurrency}
                    </p>
                  </div>
                </div>

                {/* 3 Clear Actions */}
                <div className="grid grid-cols-1 gap-2 pt-1">
                  {!readOnly && (
                    <button
                      type="button"
                      disabled={linkingBranchId === branch.branchId}
                      data-testid={`branch-link-btn-${branch.branchId}`}
                      onClick={() => handleConnectBranchRouter(branch)}
                      className="flex items-center justify-center gap-1.5 rounded-xl border border-cyan-400/45 bg-cyan-500/15 px-3 py-2 text-xs font-extrabold text-cyan-200 hover:bg-cyan-500/25 cursor-pointer disabled:opacity-50"
                    >
                      <Zap className="h-3.5 w-3.5" />
                      <span>
                        {linkingBranchId === branch.branchId
                          ? lang === 'ar'
                            ? 'جارٍ الربط...'
                            : 'Linking...'
                          : lang === 'ar'
                          ? 'ربط راوتر الفرع ⚡'
                          : 'Link Branch Router ⚡'}
                      </span>
                    </button>
                  )}

                  <div className={readOnly ? 'grid grid-cols-1 gap-2' : 'grid grid-cols-2 gap-2'}>
                    <button
                      type="button"
                      data-testid={`branch-open-radius-btn-${branch.branchId}`}
                      onClick={() => onOpenBranchRadius(branch.branchId)}
                      className="flex items-center justify-center gap-1 rounded-xl bg-gradient-to-r from-indigo-400 to-cyan-400 px-2 py-2 text-[11px] font-extrabold text-slate-950 hover:brightness-110 cursor-pointer whitespace-nowrap"
                    >
                      <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        {lang === 'ar' ? 'فتح راديوس الفرع 📋' : 'Open RADIUS 📋'}
                      </span>
                    </button>

                    {!readOnly && (
                      <button
                        type="button"
                        disabled={togglingId === branch.branchId}
                        data-testid={`branch-toggle-status-btn-${branch.branchId}`}
                        onClick={() => handleToggleBranchStatus(branch)}
                        className={`flex items-center justify-center gap-1 rounded-xl border px-2 py-2 text-[11px] font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap ${
                          isPaused
                            ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                            : 'border-amber-400/45 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                        }`}
                      >
                        {isPaused ? (
                          <>
                            <PlayCircle className="h-3.5 w-3.5 shrink-0" />
                            <span>{lang === 'ar' ? 'تفعيل ▶️' : 'Activate ▶️'}</span>
                          </>
                        ) : (
                          <>
                            <PauseCircle className="h-3.5 w-3.5 shrink-0" />
                            <span>{lang === 'ar' ? 'إيقاف مؤقت ⏸️' : 'Pause ⏸️'}</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>

                  {!readOnly && (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        data-testid={`branch-permissions-btn-${branch.branchId}`}
                        onClick={() => openPermissionsModal(branch)}
                        className="flex items-center justify-center gap-1 rounded-xl border border-indigo-400/40 bg-indigo-500/10 px-2 py-2 text-[11px] font-bold text-indigo-200 hover:bg-indigo-500/20 cursor-pointer whitespace-nowrap"
                      >
                        <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          {lang === 'ar' ? 'الصلاحيات' : 'Permissions'}
                          {branch.allowedModules ? ` (${branch.allowedModules.length})` : ''}
                        </span>
                      </button>

                      <button
                        type="button"
                        data-testid={`branch-delete-btn-${branch.branchId}`}
                        onClick={() => setDeletingBranchTarget(branch)}
                        className="flex items-center justify-center gap-1 rounded-xl border border-rose-500/40 bg-rose-500/10 px-2 py-2 text-[11px] font-bold text-rose-300 hover:bg-rose-500/25 cursor-pointer whitespace-nowrap"
                      >
                        <Trash2 className="h-3.5 w-3.5 shrink-0" />
                        <span>{lang === 'ar' ? 'حذف الشبكة الفرعية' : 'Delete Branch'}</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* WinBox Branch Router Auto-Connector Script Modal */}
      {connectorModalBranch && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="branch-connector-modal"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4"
        >
          <div className="noc-glass w-full max-w-2xl rounded-3xl border border-cyan-400/40 p-5 sm:p-6 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h4 className="text-base font-extrabold text-white flex items-center gap-2">
                  <Terminal className="h-4 w-4 text-cyan-400" />
                  <span>
                    {lang === 'ar'
                      ? `ربط راوتر الفرع: ${connectorModalBranch.branchName}`
                      : `Link Branch Router: ${connectorModalBranch.branchName}`}
                  </span>
                </h4>
                <p className="mt-1 text-xs text-slate-400">
                  {lang === 'ar'
                    ? 'انسخ هذا الأمر والصقه في WinBox New Terminal على راوتر الفرع لتفعيل Cloud Agent وربط الراديوس (204.152.220.44) وسحب السيريال تلقائياً.'
                    : 'Paste this command into WinBox New Terminal on the branch router to activate Cloud Agent telemetry, Cloud RADIUS (204.152.220.44), and automatic serial binding.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setConnectorModalBranch(null)}
                className="rounded-xl border border-slate-700 p-1.5 text-slate-300 hover:text-white cursor-pointer"
                aria-label={lang === 'ar' ? 'إغلاق' : 'Close'}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-1 rounded-xl border border-slate-700 bg-[#050A18] p-1">
                {(['v7', 'v6'] as RouterOSVersion[]).map((ver) => (
                  <button
                    key={ver}
                    type="button"
                    onClick={() => setConnectorOs(ver)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                      connectorOs === ver
                        ? 'bg-cyan-400 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    RouterOS {ver.toUpperCase()}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={handleCopyConnectorScript}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-400 px-4 py-2 text-xs font-extrabold text-slate-950 hover:brightness-110 cursor-pointer"
              >
                {copiedScript ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>
                  {copiedScript
                    ? lang === 'ar'
                      ? 'تم النسخ ✅'
                      : 'Copied ✅'
                    : lang === 'ar'
                    ? 'نسخ أمر WinBox'
                    : 'Copy WinBox Script'}
                </span>
              </button>
            </div>

            <pre
              dir="ltr"
              data-testid="branch-connector-script"
              className="max-h-72 overflow-auto rounded-2xl border border-cyan-500/25 bg-[#040814] p-4 font-mono text-[11px] leading-relaxed text-cyan-200 whitespace-pre-wrap break-all"
            >
              {connectorScript}
            </pre>
          </div>
        </div>
      )}

      {/* Edit Sub-Branch RBAC Permissions Modal */}
      {editingPermissionsBranch && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="branch-permissions-modal"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4"
        >
          <div className="noc-glass w-full max-w-lg rounded-3xl border border-indigo-400/40 p-5 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h4 className="text-base font-extrabold text-white flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-indigo-300" />
                  <span>
                    {lang === 'ar'
                      ? `صلاحيات الفرع: ${editingPermissionsBranch.branchName}`
                      : `Branch Permissions: ${editingPermissionsBranch.branchName}`}
                  </span>
                </h4>
                <p className="mt-1 text-xs text-slate-400">
                  {lang === 'ar'
                    ? 'يمكنك تفويض الأقسام المصرح لك بها فقط لهذا الموزع الفرعي.'
                    : 'Only modules granted to your Master Reseller account can be delegated.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingPermissionsBranch(null)}
                className="rounded-xl border border-slate-700 p-1.5 text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2 max-h-80 overflow-y-auto pe-1">
              {RBAC_GROUP_DEFINITIONS.map((grp) => {
                const parentLevel = parentEffectiveMap[grp.key];
                const parentLocked = parentLevel === 'locked';
                const currentLevel = capAccessLevel(
                  parentLevel,
                  editingPermissionsMap[grp.key] ?? parentLevel
                );
                return (
                  <div
                    key={grp.key}
                    data-testid={`branch-edit-rbac-${grp.key}`}
                    className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-bold transition ${
                      parentLocked
                        ? 'border-slate-800 bg-slate-950/70 text-slate-500 opacity-70'
                        : currentLevel === 'full'
                        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-100'
                        : currentLevel === 'view_only'
                        ? 'border-amber-500/40 bg-amber-500/10 text-amber-100'
                        : 'border-rose-500/35 bg-rose-500/10 text-rose-200'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      {parentLocked && <Lock className="h-3.5 w-3.5 text-amber-400 shrink-0" />}
                      <span className="truncate">{lang === 'ar' ? grp.labelAr : grp.labelEn}</span>
                    </span>
                    {parentLocked ? (
                      <span className="text-[10px] font-semibold text-amber-400">
                        {lang === 'ar' ? '🔒 غير مفعل من الإدارة' : '🔒 Not Licensed'}
                      </span>
                    ) : (
                      <div className="flex items-center gap-1 shrink-0">
                        {(
                          [
                            { id: 'full', ar: 'كامل ✅', en: 'Full ✅', cls: 'bg-emerald-500 text-slate-950 border-emerald-400' },
                            { id: 'view_only', ar: 'مشاهدة 👁️', en: 'View 👁️', cls: 'bg-amber-400 text-slate-950 border-amber-300' },
                            { id: 'locked', ar: 'مقفل 🔒', en: 'Locked 🔒', cls: 'bg-rose-500 text-white border-rose-400' },
                          ] as const
                        ).map((opt) => {
                          const disabled = ACCESS_RANK[opt.id] > ACCESS_RANK[parentLevel];
                          const selected = currentLevel === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              disabled={disabled}
                              data-testid={`branch-edit-rbac-${grp.key}-${opt.id}`}
                              onClick={() =>
                                setEditingPermissionsMap((prev) => ({
                                  ...prev,
                                  [grp.key]: capAccessLevel(parentLevel, opt.id),
                                }))
                              }
                              className={`rounded-lg border px-2 py-1 text-[10px] font-extrabold transition ${
                                disabled
                                  ? 'border-slate-800 bg-slate-950 text-slate-600 opacity-45 cursor-not-allowed'
                                  : selected
                                  ? `${opt.cls} cursor-pointer`
                                  : 'border-slate-700 bg-slate-900/70 text-slate-400 hover:text-white cursor-pointer'
                              }`}
                            >
                              {lang === 'ar' ? opt.ar : opt.en}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingPermissionsBranch(null)}
                className="rounded-xl border border-slate-700 px-4 py-2 text-xs font-bold text-slate-300 hover:bg-slate-800 cursor-pointer"
              >
                {lang === 'ar' ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={savingPermissions}
                onClick={handleSaveBranchPermissions}
                data-testid="save-branch-permissions-btn"
                className="rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-400 px-5 py-2 text-xs font-extrabold text-slate-950 hover:brightness-110 disabled:opacity-50 cursor-pointer"
              >
                {savingPermissions
                  ? lang === 'ar'
                    ? 'جارٍ الحفظ...'
                    : 'Saving...'
                  : lang === 'ar'
                  ? 'حفظ الصلاحيات ✅'
                  : 'Save Permissions ✅'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Permanent Delete Branch Confirmation Modal */}
      {deletingBranchTarget && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="branch-delete-confirm-modal"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4"
        >
          <div className="noc-glass w-full max-w-md rounded-3xl border border-rose-500/45 p-5 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <h4 className="text-base font-extrabold text-rose-300 flex items-center gap-2">
                  <Trash2 className="h-4 w-4" />
                  <span>
                    {lang === 'ar'
                      ? 'تأكيد حذف الشبكة الفرعية نهائياً'
                      : 'Confirm Permanent Branch Deletion'}
                  </span>
                </h4>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {lang === 'ar'
                    ? `سيتم حذف الشبكة الفرعية "${deletingBranchTarget.branchName}" (@${deletingBranchTarget.username}) وكافة بياناتها من سحابة Firebase نهائياً ولا يمكن التراجع عن هذا الإجراء.`
                    : `This will permanently delete branch "${deletingBranchTarget.branchName}" (@${deletingBranchTarget.username}) and its login credentials from Firebase RTDB.`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDeletingBranchTarget(null)}
                className="rounded-xl border border-slate-700 p-1.5 text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeletingBranchTarget(null)}
                className="rounded-xl border border-slate-700 px-4 py-2 text-xs font-bold text-slate-300 hover:bg-slate-800 cursor-pointer"
              >
                {lang === 'ar' ? 'تراجع' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={deletingBranchBusy}
                onClick={handleConfirmDeleteBranch}
                data-testid="confirm-delete-branch-btn"
                className="rounded-xl bg-rose-600 px-5 py-2 text-xs font-extrabold text-white hover:bg-rose-500 disabled:opacity-50 cursor-pointer"
              >
                {deletingBranchBusy
                  ? lang === 'ar'
                    ? 'جارٍ الحذف...'
                    : 'Deleting...'
                  : lang === 'ar'
                  ? 'نعم، حذف نهائي 🗑️'
                  : 'Yes, Delete Permanently 🗑️'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
