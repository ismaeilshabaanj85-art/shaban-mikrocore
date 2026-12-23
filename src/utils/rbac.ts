import {
  ALL_RBAC_MODULE_GROUPS,
  Language,
  ModuleAccessLevel,
  ModuleId,
  RbacModuleGroup,
  RbacPermissionsMap,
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

export interface RbacSubFeatureDefinition {
  key: string;
  labelAr: string;
  labelEn: string;
}

export const RBAC_SUB_FEATURES: Record<RbacModuleGroup, RbacSubFeatureDefinition[]> = {
  mikrotik: [
    { key: 'mt_tower_map', labelAr: 'خريطة الأبراج والروابط 🛰️', labelEn: 'Tower Map & Links' },
    { key: 'mt_ismaeil_lb', labelAr: 'طريقة إسماعيل بالدمج', labelEn: "Ismaeil's Method LB" },
    { key: 'mt_pcc_security', labelAr: 'دمج الخطوط والحماية (PCC)', labelEn: 'Multi-WAN PCC & Shield' },
    { key: 'mt_troubleshooter', labelAr: 'تعديلات ومساعدات + التيرمينال', labelEn: 'Troubleshooter & Terminal' },
    { key: 'mt_public_ip', labelAr: 'جلب الآيبي العالمي', labelEn: 'Public IP & DDNS' },
    { key: 'mt_starlink_quota', labelAr: 'حماية حصة الستارلينك', labelEn: 'Starlink Quota Saver' },
    { key: 'mt_quota_guard', labelAr: 'حارس الحصص والتصغير التلقائي', labelEn: 'Smart Quota Guard' },
    { key: 'mt_loop_protect', labelAr: 'الحماية من الحلقات وعواصف البث', labelEn: 'Loop & Storm Protect' },
    { key: 'mt_maintenance_mode', labelAr: 'وضع الصيانة الطارئة', labelEn: 'Emergency Maintenance' },
    { key: 'mt_portal', labelAr: 'مصمم صفحة الهوتسبوت', labelEn: 'Hotspot Portal Designer' },
    { key: 'mt_sim', labelAr: 'محاكي ميكروتك البصري', labelEn: 'MikroTik Visual Lab' },
    { key: 'mt_subscribers', labelAr: 'إدارة المشتركين والحسابات', labelEn: 'Subscribers & Accounts' },
    { key: 'mt_wizard', labelAr: 'المعالج التلقائي (Zero-Touch)', labelEn: 'Zero-Touch Wizard' },
    { key: 'mt_speedtest', labelAr: 'قياس السرعة وفحص الخطوط', labelEn: 'SpeedTest Pro' },
  ],
  radius: [
    { key: 'rad_setup', labelAr: 'نظرة عامة وربط الراديوس', labelEn: 'Overview & RADIUS Setup' },
    { key: 'rad_profiles', labelAr: 'البروفايلات والباقات', labelEn: 'Profiles & Packages' },
    { key: 'rad_vouchers', labelAr: 'بطاقات الهوتسبوت ومصمم الطباعة', labelEn: 'Vouchers & Print Studio' },
    { key: 'rad_pppoe', labelAr: 'مشتركو المنازل والـ PPPoE', labelEn: 'Home PPPoE Subscribers' },
    { key: 'rad_resellers', labelAr: 'الموزعون ونقاط البيع', labelEn: 'Resellers & POS' },
    { key: 'rad_branches', labelAr: 'الشبكات الفرعية والموزعون الفرعيون', labelEn: 'Sub-Branches & Permissions' },
    { key: 'rad_reports', labelAr: 'سجل الجلسات والتقارير المالية', labelEn: 'Sessions & Financial Reports' },
  ],
  ftth: [
    { key: 'ftth_olt', labelAr: 'إدارة OLT / ONU', labelEn: 'OLT / ONU Management' },
    { key: 'ftth_fat', labelAr: 'علب التوزيع FAT Boxes', labelEn: 'FAT Distribution Boxes' },
    { key: 'ftth_optical', labelAr: 'حاسبة الإشارة الضوئية', labelEn: 'Optical Budget Calculator' },
    { key: 'ftth_sim', labelAr: 'محاكي FTTH الضوئي', labelEn: 'FTTH Visual Simulator' },
  ],
  cisco: [
    { key: 'cisco_gen', labelAr: 'مولّد الأوامر', labelEn: 'CLI Command Generator' },
    { key: 'cisco_vlan', labelAr: 'التوجيه والـ VLAN', labelEn: 'Routing & VLANs' },
    { key: 'cisco_sim', labelAr: 'محاكي سيسكو البصري', labelEn: 'Cisco Visual Lab' },
  ],
  ubiquiti: [
    { key: 'ubnt_setup', labelAr: 'البرمجة من الصفر', labelEn: 'EdgeOS / UniFi Setup' },
    { key: 'ubnt_links', labelAr: 'الصحون والروابط', labelEn: 'Dishes & Wireless Links' },
    { key: 'ubnt_sim', labelAr: 'محاكي يوبيكويتي والصحون', labelEn: 'Ubiquiti Visual Lab' },
  ],
  pfsense: [
    { key: 'pf_multiwan', labelAr: 'سيرفر التوزيع والـ Multi-WAN', labelEn: 'Multi-WAN Load Balancing' },
    { key: 'pf_fw', labelAr: 'الجدار الناري', labelEn: 'Firewall Rules' },
    { key: 'pf_sim', labelAr: 'محاكي pfSense', labelEn: 'pfSense Visual Lab' },
  ],
  huawei_zte: [
    { key: 'hz_olt', labelAr: 'برمجة OLT', labelEn: 'OLT Provisioning' },
    { key: 'hz_dba', labelAr: 'بروفايلات DBA/Line/Service', labelEn: 'DBA / Line / Service Profiles' },
    { key: 'hz_sim', labelAr: 'محاكي OLT', labelEn: 'OLT Visual Lab' },
  ],
  towers_finance: [
    { key: 'tf_towers', labelAr: 'إدارة الأبراج والمعدات', labelEn: 'Towers & Hardware Stock' },
    { key: 'tf_finance', labelAr: 'الصندوق والمحاسبة (POS)', labelEn: 'Finance & POS Ledger' },
  ],
};

const ALL_SUB_FEATURE_KEYS: ReadonlySet<string> = new Set(
  Object.values(RBAC_SUB_FEATURES).flatMap((list) => list.map((f) => f.key))
);

export function sanitizeSubModulePermissions(
  raw: unknown
): Partial<Record<string, ModuleAccessLevel>> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: Partial<Record<string, ModuleAccessLevel>> = {};
  let count = 0;
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!ALL_SUB_FEATURE_KEYS.has(key)) continue;
    if (val === 'full' || val === 'view_only' || val === 'locked') {
      out[key] = val;
      count += 1;
    }
  }
  return count > 0 ? out : undefined;
}

export function resolveSubModuleLevel(
  subMap: Partial<Record<string, ModuleAccessLevel>> | undefined,
  parentGroupLevel: ModuleAccessLevel,
  subKey: string
): ModuleAccessLevel {
  const requested = subMap?.[subKey] ?? parentGroupLevel;
  return capAccessLevel(parentGroupLevel, requested);
}

const ACCESS_RANK: Record<ModuleAccessLevel, number> = {
  locked: 0,
  view_only: 1,
  full: 2,
};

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

export function sanitizeModulePermissions(
  raw: unknown
): RbacPermissionsMap | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const validGroups = new Set<string>(ALL_RBAC_MODULE_GROUPS);
  const out: RbacPermissionsMap = {};
  let count = 0;
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!validGroups.has(key)) continue;
    if (val === 'full' || val === 'view_only' || val === 'locked') {
      out[key as RbacModuleGroup] = val;
      count += 1;
    }
  }
  return count > 0 ? out : undefined;
}

export function createFullPermissionsMap(
  defaultLevel: ModuleAccessLevel = 'full'
): Record<RbacModuleGroup, ModuleAccessLevel> {
  const out = {} as Record<RbacModuleGroup, ModuleAccessLevel>;
  for (const g of ALL_RBAC_MODULE_GROUPS) {
    out[g] = defaultLevel;
  }
  return out;
}

export function resolvePermissionsMap(
  modulePermissions?: unknown,
  allowedModules?: unknown,
  fallbackLevel: ModuleAccessLevel = 'full'
): Record<RbacModuleGroup, ModuleAccessLevel> {
  const cleanMap = sanitizeModulePermissions(modulePermissions);
  const cleanAllowed = sanitizeAllowedModules(allowedModules);
  const allowedSet = cleanAllowed ? new Set(cleanAllowed) : null;

  const out = {} as Record<RbacModuleGroup, ModuleAccessLevel>;
  for (const g of ALL_RBAC_MODULE_GROUPS) {
    const mapLevel = cleanMap?.[g];
    if (allowedSet) {
      if (!allowedSet.has(g)) {
        out[g] = 'locked';
      } else {
        out[g] = mapLevel === 'view_only' ? 'view_only' : 'full';
      }
    } else if (mapLevel) {
      out[g] = mapLevel;
    } else {
      out[g] = fallbackLevel;
    }
  }
  return out;
}

export function deriveAllowedModulesFromPermissions(
  perms: RbacPermissionsMap | Record<RbacModuleGroup, ModuleAccessLevel>
): RbacModuleGroup[] {
  return ALL_RBAC_MODULE_GROUPS.filter((g) => {
    const level = perms[g];
    return level === 'full' || level === 'view_only';
  });
}

export function capAccessLevel(
  parentLevel: ModuleAccessLevel,
  requestedLevel: ModuleAccessLevel
): ModuleAccessLevel {
  return ACCESS_RANK[requestedLevel] <= ACCESS_RANK[parentLevel]
    ? requestedLevel
    : parentLevel;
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

export function filterDelegatableModulePermissions(
  parentModulePermissions: unknown,
  parentAllowedModules: unknown,
  requestedModulePermissions: unknown,
  requestedAllowedModules?: unknown
): Record<RbacModuleGroup, ModuleAccessLevel> {
  const parentMap = resolvePermissionsMap(parentModulePermissions, parentAllowedModules, 'full');
  const reqMap = resolvePermissionsMap(
    requestedModulePermissions,
    requestedAllowedModules,
    'full'
  );
  const out = {} as Record<RbacModuleGroup, ModuleAccessLevel>;
  for (const g of ALL_RBAC_MODULE_GROUPS) {
    out[g] = capAccessLevel(parentMap[g], reqMap[g]);
  }
  return out;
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

export function intersectHierarchicalModulePermissions(params: {
  parentModulePermissions?: unknown;
  parentAllowedModules?: unknown;
  childModulePermissions?: unknown;
  childAllowedModules?: unknown;
}): {
  allowedModules?: string[];
  modulePermissions?: RbacPermissionsMap;
} {
  const cleanParentPerms = sanitizeModulePermissions(params.parentModulePermissions);
  const cleanChildPerms = sanitizeModulePermissions(params.childModulePermissions);
  const cleanParentAllowed = sanitizeAllowedModules(params.parentAllowedModules);
  const cleanChildAllowed = sanitizeAllowedModules(params.childAllowedModules);

  if (
    !cleanParentPerms &&
    !cleanChildPerms &&
    cleanParentAllowed === undefined &&
    cleanChildAllowed === undefined
  ) {
    return {};
  }

  const parentMap = resolvePermissionsMap(cleanParentPerms, cleanParentAllowed, 'full');
  const childMap = resolvePermissionsMap(cleanChildPerms, cleanChildAllowed, 'full');

  const effectiveMap = {} as Record<RbacModuleGroup, ModuleAccessLevel>;
  for (const g of ALL_RBAC_MODULE_GROUPS) {
    effectiveMap[g] = capAccessLevel(parentMap[g], childMap[g]);
  }

  return {
    allowedModules: deriveAllowedModulesFromPermissions(effectiveMap),
    modulePermissions: effectiveMap,
  };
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
    moduleId === 'ai_assistant' ||
    moduleId === 'video_library'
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

export function getModuleGroupAccessLevel(
  user: Pick<SessionUser, 'role' | 'allowedModules' | 'modulePermissions'> | null | undefined,
  group: RbacModuleGroup
): ModuleAccessLevel {
  if (!user) return 'locked';
  if (user.role === 'superadmin') return 'full';

  const permLevel = user.modulePermissions?.[group];
  if (permLevel === 'locked') return 'locked';

  if (user.allowedModules !== undefined && !user.allowedModules.includes(group)) {
    return 'locked';
  }

  if (permLevel === 'view_only') return 'view_only';
  if (permLevel === 'full') return 'full';

  // Legacy accounts without modulePermissions / allowedModules keep full access
  return 'full';
}

export function getModuleAccessLevel(
  user:
    | Pick<SessionUser, 'role' | 'allowedModules' | 'modulePermissions' | 'accountType' | 'branchId'>
    | null
    | undefined,
  moduleId: ModuleId
): ModuleAccessLevel {
  if (!user) return 'locked';
  if (moduleId === 'rbac_center') {
    return canAccessPermissionsPanel(user) ? 'full' : 'locked';
  }
  const group = getModuleRbacGroup(moduleId);
  if (group === 'admin') return user.role === 'superadmin' ? 'full' : 'locked';
  if (group === 'public') return 'full';
  return getModuleGroupAccessLevel(user, group);
}

export function isModuleGroupAuthorized(
  user: Pick<SessionUser, 'role' | 'allowedModules' | 'modulePermissions'> | null | undefined,
  group: RbacModuleGroup
): boolean {
  return getModuleGroupAccessLevel(user, group) !== 'locked';
}

export function isModuleGroupReadOnly(
  user: Pick<SessionUser, 'role' | 'allowedModules' | 'modulePermissions'> | null | undefined,
  group: RbacModuleGroup
): boolean {
  return getModuleGroupAccessLevel(user, group) === 'view_only';
}

export function isModuleAuthorized(
  user:
    | Pick<SessionUser, 'role' | 'allowedModules' | 'modulePermissions' | 'accountType' | 'branchId'>
    | null
    | undefined,
  moduleId: ModuleId
): boolean {
  return getModuleAccessLevel(user, moduleId) !== 'locked';
}

export function isModuleReadOnly(
  user:
    | Pick<SessionUser, 'role' | 'allowedModules' | 'modulePermissions' | 'accountType' | 'branchId'>
    | null
    | undefined,
  moduleId: ModuleId
): boolean {
  return getModuleAccessLevel(user, moduleId) === 'view_only';
}

export function getFirstAuthorizedModule(
  user: Pick<SessionUser, 'role' | 'allowedModules' | 'modulePermissions'>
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

