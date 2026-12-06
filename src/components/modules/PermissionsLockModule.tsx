import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  GitBranch,
  Lock,
  ShieldCheck,
  Unlock,
} from 'lucide-react';
import {
  Language,
  RadiusPlan,
  RadiusSubBranch,
  SessionUser,
  SystemRadiusSettings,
} from '../../types/mikrocore';
import {
  DEFAULT_SYSTEM_RADIUS_SETTINGS,
  createSeedRadiusTenantData,
} from '../../engine/radiusEngine';
import {
  BranchLiveRouterStatus,
  cloudFetchAllBranches,
  cloudFetchBranchLiveStatus,
  cloudFetchRadiusTenantData,
  cloudFetchSystemRadiusSettings,
} from '../../utils/firebaseCloud';
import {
  RBAC_GROUP_DEFINITIONS,
  getModuleGroupAccessLevel,
} from '../../utils/rbac';
import { loadSystemRadiusSettings, loadTenantRadiusData } from '../../utils/storage';
import { SuperAdminPanel } from '../SuperAdminPanel';
import { RadiusBranchesTab } from './radius/RadiusBranchesTab';

interface PermissionsLockModuleProps {
  lang: Language;
  user: SessionUser;
  onAdminUsernameChanged: (nextUsername: string) => void;
  onNavigateToRadiusVouchers?: () => void;
}

export const PermissionsLockModule: React.FC<PermissionsLockModuleProps> = ({
  lang,
  user,
  onAdminUsernameChanged,
  onNavigateToRadiusVouchers,
}) => {
  const isAr = lang === 'ar';
  const isSuperAdmin = user.role === 'superadmin';
  const isMasterReseller = user.role !== 'superadmin' && user.accountType === 'reseller';

  const [branches, setBranches] = useState<RadiusSubBranch[]>([]);
  const [branchLiveStatuses, setBranchLiveStatuses] = useState<
    Record<string, BranchLiveRouterStatus>
  >({});
  const [masterPlans, setMasterPlans] = useState<RadiusPlan[]>(
    () => createSeedRadiusTenantData(user.tenantUuid).plans
  );
  const [radiusSettings, setRadiusSettings] = useState<SystemRadiusSettings>(() =>
    loadSystemRadiusSettings() || { ...DEFAULT_SYSTEM_RADIUS_SETTINGS }
  );

  const loadMasterDelegationData = useCallback(async () => {
    if (!isMasterReseller) return;
    const [branchesRes, radiusRes, settingsRes] = await Promise.all([
      cloudFetchAllBranches(user.tenantUuid),
      cloudFetchRadiusTenantData(user.tenantUuid),
      cloudFetchSystemRadiusSettings(),
    ]);

    if (branchesRes.ok) {
      setBranches(branchesRes.branches);
      const statusEntries = await Promise.all(
        branchesRes.branches.map(async (br) => {
          const live = await cloudFetchBranchLiveStatus(br.branchId);
          return [br.branchId, live.status] as const;
        })
      );
      const nextStatuses: Record<string, BranchLiveRouterStatus> = {};
      for (const [bId, status] of statusEntries) {
        nextStatuses[bId] = status;
      }
      setBranchLiveStatuses(nextStatuses);
    }

    if (radiusRes.ok && radiusRes.data?.plans?.length) {
      setMasterPlans(radiusRes.data.plans);
    } else {
      const localRadius = loadTenantRadiusData(user.tenantUuid, () =>
        createSeedRadiusTenantData(user.tenantUuid)
      );
      if (localRadius.plans.length > 0) setMasterPlans(localRadius.plans);
    }

    if (settingsRes.ok && settingsRes.settings) {
      setRadiusSettings(settingsRes.settings);
    }
  }, [isMasterReseller, user.tenantUuid]);

  useEffect(() => {
    void loadMasterDelegationData();
  }, [loadMasterDelegationData]);

  // Tier 1: Super Admin Full 2-Tier Control Panel
  if (isSuperAdmin) {
    return (
      <div className="space-y-4" data-testid="permissions-lock-superadmin">
        <SuperAdminPanel
          lang={lang}
          currentAdminUsername={user.username}
          onAdminUsernameChanged={onAdminUsernameChanged}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="permissions-lock-center">
      {/* Header Banner */}
      <div className="noc-glass rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-amber-400/35 bg-amber-500/15 text-amber-300 shrink-0">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-extrabold text-white">
                {isAr
                  ? 'مركز الصلاحيات والقفل الهرمي (2-Tier RBAC 🔒)'
                  : '2-Tier Permissions & Module Lock Center 🔒'}
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {isMasterReseller
                  ? isAr
                    ? 'حساب موزع رئيسي: يمكنك تفويض الأقسام المفتوحة لديك فقط لفروعك وموزعيك الفرعيين.'
                    : 'Master Reseller Tier: Delegate only your authorized modules to sub-branches.'
                  : isAr
                  ? 'عرض صلاحيات حسابك الحالية والأقسام المفتوحة والمقفلة (🔒) الممنوحة لك.'
                  : 'Inspect your active RBAC entitlements and locked modules (🔒).'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/35 bg-cyan-500/12 px-3 py-1.5 font-bold text-cyan-200">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>
                {user.accountType === 'reseller'
                  ? isAr
                    ? 'موزع رئيسي (Master Reseller)'
                    : 'Master Reseller'
                  : user.accountType === 'sub_reseller'
                  ? isAr
                    ? 'موزع فرعي (Sub-Reseller)'
                    : 'Sub-Reseller'
                  : isAr
                  ? 'مشغل شبكة قياسي (Standard)'
                  : 'Standard Operator'}
              </span>
            </span>
            {user.expiryDate && (
              <span
                dir="ltr"
                className="rounded-xl border border-slate-700 bg-[#050A18]/85 px-3 py-1.5 font-mono text-[11px] text-slate-300"
              >
                EXP: {user.expiryDate}
              </span>
            )}
          </div>
        </div>

        {/* Module Lock Matrix */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-800/80">
          {RBAC_GROUP_DEFINITIONS.map((group) => {
            const level = getModuleGroupAccessLevel(user, group.key);
            return (
              <div
                key={group.key}
                data-testid={`rbac-matrix-card-${group.key}`}
                className={`rounded-xl border p-3.5 flex items-center justify-between gap-2.5 ${
                  level === 'full'
                    ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-100'
                    : level === 'view_only'
                    ? 'border-amber-500/35 bg-amber-500/10 text-amber-100'
                    : 'border-rose-500/35 bg-rose-500/10 text-rose-100 opacity-85'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-xs font-extrabold truncate">
                    {isAr ? group.labelAr : group.labelEn}
                  </p>
                  <p className="text-[11px] mt-0.5 opacity-85">
                    {level === 'full'
                      ? isAr
                        ? 'كامل الصلاحيات ✅'
                        : 'Full Access ✅'
                      : level === 'view_only'
                      ? isAr
                        ? 'مشاهدة فقط — بدون تعديل 👁️'
                        : 'View-Only (No Edits) 👁️'
                      : isAr
                      ? 'مقفل 🔒 من الإدارة'
                      : 'Locked 🔒 by Tier Admin'}
                  </p>
                </div>
                <span
                  className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
                    level === 'full'
                      ? 'border-emerald-400/40 bg-emerald-500/20 text-emerald-300'
                      : level === 'view_only'
                      ? 'border-amber-400/40 bg-amber-500/20 text-amber-300'
                      : 'border-rose-400/40 bg-rose-500/20 text-rose-300'
                  }`}
                >
                  {level === 'full' ? (
                    <Unlock className="h-4 w-4" />
                  ) : level === 'view_only' ? (
                    <Eye className="h-4 w-4" />
                  ) : (
                    <Lock className="h-4 w-4" />
                  )}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Tier 2 Delegation Console for Master Resellers */}
      {isMasterReseller && (
        <div className="space-y-3">
          <div className="flex items-center gap-2 px-1 text-xs font-bold text-cyan-300">
            <GitBranch className="h-4 w-4" />
            <span>
              {isAr
                ? 'توزيع الصلاحيات وإدارة قفل الفروع (Tier 2 Delegation)'
                : 'Sub-Branch Permissions Delegation (Tier 2)'}
            </span>
          </div>
          <RadiusBranchesTab
            lang={lang}
            parentTenantUuid={user.tenantUuid}
            parentExpiryDate={user.expiryDate}
            parentAllowedModules={user.allowedModules}
            parentModulePermissions={user.modulePermissions}
            masterPlans={masterPlans}
            radiusSettings={radiusSettings}
            branches={branches}
            branchLiveStatuses={branchLiveStatuses}
            onRefreshBranches={loadMasterDelegationData}
            onBranchesChanged={setBranches}
            onBranchLiveStatusUpdated={(bId, status) =>
              setBranchLiveStatuses((prev) => ({ ...prev, [bId]: status }))
            }
            onOpenBranchRadius={() => onNavigateToRadiusVouchers?.()}
          />
        </div>
      )}

      {!isMasterReseller && (
        <div className="noc-glass rounded-2xl p-5 flex items-start gap-3 text-xs text-slate-300">
          <CheckCircle2 className="h-4 w-4 text-cyan-400 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            {isAr
              ? `يتم تطبيق الصلاحيات هرمياً بشكل لحظي. أي قسم يظهر عليه رمز القفل (🔒) لا يمكن فتحه إلا بعد تفعيله من مدير المنصة${
                  user.parentTenantUuid ? ' أو الموزع الرئيسي التابع له' : ''
                }.`
              : `Hierarchical RBAC locks are enforced in real time across all workspaces. Contact your platform administrator${
                  user.parentTenantUuid ? ' or Master Distributor' : ''
                } to unlock restricted (🔒) modules.`}
          </p>
        </div>
      )}
    </div>
  );
};
