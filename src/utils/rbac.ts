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

export function getRbacGroupLabel(group: RbacModuleGroup, lang: Language): string {
  const found = RBAC_GROUP_DEFINITIONS.find((g) => g.key === group);
  if (!found) return group;
  return lang === 'ar' ? found.shortAr : found.shortEn;
}

export function getModuleRbacGroup(
  moduleId: ModuleId
): RbacModuleGroup | 'public' | 'admin' {
  if (moduleId === 'admin') return 'admin';
  if (
    moduleId === 'sandbox' ||
    moduleId === 'calculator' ||
    moduleId === 'vault' ||
    moduleId === 'guide'
  ) {
    return 'public';
  }
  if (moduleId === 'ftth_core') return 'ftth';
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
  user: Pick<SessionUser, 'role' | 'allowedModules'> | null | undefined,
  moduleId: ModuleId
): boolean {
  if (!user) return false;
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
  if (isModuleGroupAuthorized(user, 'towers_finance')) return 'towers';
  return 'sandbox';
}
