import {
  ALL_RBAC_MODULE_GROUPS,
  Language,
  ModuleId,
  RbacModuleGroup,
  SessionUser,
} from '../types/mikrocore';

export interface RbacGroupDefinition {
  key: RbacModuleGroup;
  labelAr: string;
  labelEn: string;
  shortAr: string;
  shortEn: string;
}

export const RBAC_GROUP_DEFINITIONS: RbacGroupDefinition[] = [
  {
    key: 'mikrotik',
    labelAr: 'مجموعة مايكروتك (MikroTik Suite)',
    labelEn: 'MikroTik Suite',
    shortAr: 'مايكروتك',
    shortEn: 'MikroTik',
  },
  {
    key: 'radius',
    labelAr: 'مجموعة الراديوس السحابي (Cloud RADIUS)',
    labelEn: 'Cloud RADIUS',
    shortAr: 'الراديوس',
    shortEn: 'RADIUS',
  },
  {
    key: 'ftth',
    labelAr: 'الألياف الضوئية (FTTH & OLT Pro)',
    labelEn: 'FTTH & OLT Pro',
    shortAr: 'FTTH & OLT',
    shortEn: 'FTTH & OLT',
  },
  {
    key: 'cisco',
    labelAr: 'قسم سيسكو (Cisco Pro)',
    labelEn: 'Cisco Pro',
    shortAr: 'سيسكو',
    shortEn: 'Cisco',
  },
  {
    key: 'ubiquiti',
    labelAr: 'قسم يوبيكويتي (Ubiquiti EdgeOS / UniFi)',
    labelEn: 'Ubiquiti (EdgeOS / UniFi)',
    shortAr: 'Ubiquiti',
    shortEn: 'Ubiquiti',
  },
  {
    key: 'pfsense',
    labelAr: 'قسم جدران الحماية (pfSense / OPNsense)',
    labelEn: 'pfSense / OPNsense',
    shortAr: 'pfSense / OPNsense',
    shortEn: 'pfSense / OPNsense',
  },
  {
    key: 'huawei_zte',
    labelAr: 'قسم هواوي و ZTE (OLT & BRAS)',
    labelEn: 'Huawei / ZTE (OLT & BRAS)',
    shortAr: 'Huawei / ZTE OLT',
    shortEn: 'Huawei / ZTE',
  },
  {
    key: 'towers_finance',
    labelAr: 'الأبراج والمحاسبة (Towers & POS)',
    labelEn: 'Towers & POS',
    shortAr: 'الأبراج والمالية',
    shortEn: 'Towers & POS',
  },
];

export function sanitizeAllowedModules(
  raw: unknown
): RbacModuleGroup[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const valid = new Set<string>(ALL_RBAC_MODULE_GROUPS);
  const out: RbacModuleGroup[] = [];
  for (const item of raw) {
    if (typeof item === 'string' && valid.has(item) && !out.includes(item as RbacModuleGroup)) {
      out.push(item as RbacModuleGroup);
    }
  }
  return out;
}

/**
 * 2-Tier Hierarchical Permission Delegation:
 * A Master Distributor can ONLY delegate vendor/module permissions that are
 * enabled on their own account by Super Admin.
 */
export function filterDelegatablePermissions(
  parentAllowedModules: unknown,
  requestedModules: unknown
): RbacModuleGroup[] {
  const cleanParent = sanitizeAllowedModules(parentAllowedModules);
  const cleanRequested = sanitizeAllowedModules(requestedModules);
  if (cleanParent === undefined) {
    return cleanRequested ?? [...ALL_RBAC_MODULE_GROUPS];
  }
  const parentSet = new Set(cleanParent);
  const base = cleanRequested ?? cleanParent;
  return base.filter((group) => parentSet.has(group));
}

/**
 * Computes effective runtime permissions for a sub-distributor / staff user
 * by intersecting their assigned modules with their Master Distributor's live permissions.
 */
export function intersectHierarchicalPermissions(
  parentAllowedModules: unknown,
  childAllowedModules: unknown
): string[] | undefined {
  const cleanParent = sanitizeAllowedModules(parentAllowedModules);
  const cleanChild = sanitizeAllowedModules(childAllowedModules);

  if (cleanParent === undefined && cleanChild === undefined) {
    return undefined;
  }
  if (cleanParent === undefined) {
    return cleanChild;
  }
  if (cleanChild === undefined) {
    return cleanParent;
  }
  const parentSet = new Set(cleanParent);
  return cleanChild.filter((g) => parentSet.has(g));
}

export function getRbacGroupLabel(group: RbacModuleGroup, lang: Language): string {
  const found = RBAC_GROUP_DEFINITIONS.find((g) => g.key === group);
  if (!found) return group;
  return lang === 'ar' ? found.shortAr : found.shortEn;
}

export function canAccessPermissionsPanel(
  user: Pick<SessionUser, 'role' | 'accountType' | 'branchId'> | null | undefined
): boolean {
  if (!user) return false;
  if (user.role === 'superadmin') return true;
  return user.accountType === 'reseller' && !user.branchId;
}

export function getModuleRbacGroup(
  moduleId: ModuleId
): RbacModuleGroup | 'public' | 'admin' {
  if (moduleId === 'admin' || moduleId === 'rbac_center') return 'admin';
  if (
    moduleId === 'sandbox' ||
    moduleId === 'calculator' ||
    moduleId === 'vault' ||
    moduleId === 'guide' ||
    moduleId === 'connection' ||
    moduleId === 'ai_assistant'
  ) {
    return 'public';
  }
  if (moduleId === 'ftth_core') return 'ftth';
  if (moduleId === 'ubiquiti_pro') return 'ubiquiti';
  if (moduleId === 'pfsense_pro') return 'pfsense';
  if (moduleId === 'huawei_zte_pro') return 'huawei_zte';
  if (moduleId === 'towers' || moduleId === 'finance') return 'towers_finance';
  if (
    moduleId === 'cisco' ||
    moduleId === 'cisco_vlans' ||
    moduleId === 'cisco_l2' ||
    moduleId === 'cisco_lacp' ||
    moduleId === 'cisco_routing' ||
    moduleId === 'cisco_qos'
  ) {
    return 'cisco';
  }
  if (
    moduleId === 'radius_setup' ||
    moduleId === 'radius_profiles' ||
    moduleId === 'radius_vouchers' ||
    moduleId === 'radius_pppoe' ||
    moduleId === 'radius_resellers' ||
    moduleId === 'radius_reports' ||
    moduleId === 'radius_branches'
  ) {
    return 'radius';
  }
  return 'mikrotik';
}

export function isModuleGroupAuthorized(
  user: Pick<SessionUser, 'role' | 'allowedModules'> | null | undefined,
  group: RbacModuleGroup
): boolean {
  if (!user) return false;
  if (user.role === 'superadmin') return true;
  // Legacy accounts without allowedModules keep full access for 100% backward compatibility
  if (user.allowedModules === undefined) return true;
  return user.allowedModules.includes(group);
}

export function isModuleAuthorized(
  user:
    | Pick<SessionUser, 'role' | 'allowedModules' | 'accountType' | 'branchId'>
    | null
    | undefined,
  moduleId: ModuleId
): boolean {
  if (!user) return false;
  if (moduleId === 'rbac_center') return canAccessPermissionsPanel(user);
  const group = getModuleRbacGroup(moduleId);
  if (group === 'admin') return user.role === 'superadmin';
  if (group === 'public') return true;
  return isModuleGroupAuthorized(user, group);
}

export function getFirstAuthorizedModule(
  user: Pick<SessionUser, 'role' | 'allowedModules'>
): ModuleId {
  if (user.role === 'superadmin') return 'admin';
  if (isModuleGroupAuthorized(user, 'mikrotik')) return 'noc';
  if (isModuleGroupAuthorized(user, 'radius')) return 'radius_setup';
  if (isModuleGroupAuthorized(user, 'ftth')) return 'ftth_core';
  if (isModuleGroupAuthorized(user, 'cisco')) return 'cisco_vlans';
  if (isModuleGroupAuthorized(user, 'ubiquiti')) return 'ubiquiti_pro';
  if (isModuleGroupAuthorized(user, 'pfsense')) return 'pfsense_pro';
  if (isModuleGroupAuthorized(user, 'huawei_zte')) return 'huawei_zte_pro';
  if (isModuleGroupAuthorized(user, 'towers_finance')) return 'towers';
  return 'sandbox';
}
