import {
  CurrencyCode,
  RadiusBackupCardRow,
  RadiusCloudCardRecord,
  RadiusPlan,
  RadiusSubBranch,
  RadiusTenantData,
  RadiusVoucher,
  RadiusVoucherStatus,
  RouterOSVersion,
  SystemRadiusSettings,
} from '../types/mikrocore';
import { sanitizeCliToken, sanitizeInput } from '../utils/security';
import {
  DEFAULT_SYSTEM_RADIUS_SETTINGS,
  buildRadiusLinkScript,
  createDefaultRadiusCardDesign,
  sanitizeFirebaseCardKey,
} from './radiusEngine';
import { generateOneLineConnector } from './networkEngine';

export interface BranchStatsSummary {
  totalCards: number;
  activeCards: number;
  unusedCards: number;
  expiredOrBlockedCards: number;
  salesByCurrency: Record<CurrencyCode, number>;
  primaryCurrency: CurrencyCode;
  primarySalesTotal: number;
}

export interface BranchTaggedPlan extends RadiusPlan {
  branchId?: string;
  branchName?: string;
}

export interface BranchTaggedVoucher extends RadiusVoucher {
  branchId?: string;
  branchName?: string;
}

export const BRANCH_ONLINE_WINDOW_MS = 60_000;

export function isBranchRouterOnline(
  lastTelemetryTimestampMs: number | null | undefined,
  nowMs: number = Date.now()
): boolean {
  if (!lastTelemetryTimestampMs || !Number.isFinite(lastTelemetryTimestampMs)) return false;
  return nowMs - lastTelemetryTimestampMs <= BRANCH_ONLINE_WINDOW_MS;
}

export function createCleanBranchRadiusData(params: {
  branchId: string;
  branchName: string;
  inheritedPlans?: RadiusPlan[];
  supportPhone?: string;
}): RadiusTenantData {
  const plans = Array.isArray(params.inheritedPlans)
    ? params.inheritedPlans.map((p) => ({ ...p }))
    : [];
  return {
    setup: {
      linked: false,
      linkedRouterId: 'router_sandbox_1',
      bruteForceShield: false,
    },
    plans,
    vouchers: [],
    subscribers: [],
    resellers: [],
    sessions: [],
    cardDesign: createDefaultRadiusCardDesign(
      sanitizeInput(params.branchName) || 'Sub-Branch Network',
      params.supportPhone || ''
    ),
  };
}

/**
 * Computes accurate Active Cards, Unused Cards, and Total Sales for a sub-branch,
 * deduplicating across `vouchers` and synced `cards` map by username/code.
 */
export function computeBranchStats(branch: Pick<RadiusSubBranch, 'vouchers' | 'cards'>): BranchStatsSummary {
  const seenCodes = new Set<string>();
  let activeCards = 0;
  let unusedCards = 0;
  let expiredOrBlockedCards = 0;
  const salesByCurrency: Record<CurrencyCode, number> = { USD: 0, SYP: 0, TRY: 0 };

  const tallyEntry = (
    rawCode: string,
    status: RadiusVoucherStatus | undefined,
    price: number | undefined,
    currency: CurrencyCode | undefined
  ) => {
    const codeKey = String(rawCode || '').trim().toLowerCase();
    if (!codeKey || seenCodes.has(codeKey)) return;
    seenCodes.add(codeKey);

    const st: RadiusVoucherStatus = status || 'new';
    if (st === 'active') {
      activeCards += 1;
    } else if (st === 'new') {
      unusedCards += 1;
    } else {
      expiredOrBlockedCards += 1;
    }

    // Count sold/consumed cards (active or expired) toward branch sales; fallback gracefully if price > 0
    if (st === 'active' || st === 'expired') {
      const cur: CurrencyCode = currency === 'SYP' || currency === 'TRY' ? currency : 'USD';
      salesByCurrency[cur] = Number(((salesByCurrency[cur] || 0) + Math.max(0, Number(price) || 0)).toFixed(2));
    }
  };

  for (const v of branch.vouchers || []) {
    tallyEntry(v.code, v.status, v.price, v.currency);
  }

  for (const card of Object.values(branch.cards || {})) {
    if (!card) continue;
    tallyEntry(card.username, card.status, card.price, card.currency);
  }

  const primaryCurrency: CurrencyCode =
    salesByCurrency.USD > 0
      ? 'USD'
      : salesByCurrency.SYP > 0
      ? 'SYP'
      : salesByCurrency.TRY > 0
      ? 'TRY'
      : 'USD';

  return {
    totalCards: seenCodes.size,
    activeCards,
    unusedCards,
    expiredOrBlockedCards,
    salesByCurrency,
    primaryCurrency,
    primarySalesTotal: salesByCurrency[primaryCurrency] || 0,
  };
}

/**
 * Aggregates plans across the Master Reseller root and all sub-branches, or filters to one branch.
 */
export function aggregateMasterAndBranchPlans(params: {
  masterPlans: RadiusPlan[];
  branches: RadiusSubBranch[];
  filterBranchId: 'all' | string;
}): BranchTaggedPlan[] {
  const { masterPlans, branches, filterBranchId } = params;
  if (filterBranchId !== 'all') {
    const target = branches.find((b) => b.branchId === filterBranchId);
    if (!target) return [];
    return (target.plans || []).map((p) => ({
      ...p,
      branchId: target.branchId,
      branchName: target.branchName,
    }));
  }

  const out: BranchTaggedPlan[] = masterPlans.map((p) => ({ ...p }));
  for (const branch of branches) {
    for (const p of branch.plans || []) {
      out.push({
        ...p,
        branchId: branch.branchId,
        branchName: branch.branchName,
      });
    }
  }
  return out;
}

/**
 * Aggregates vouchers across the Master Reseller root and all sub-branches, or filters to one branch.
 */
export function aggregateMasterAndBranchVouchers(params: {
  masterVouchers: RadiusVoucher[];
  branches: RadiusSubBranch[];
  filterBranchId: 'all' | string;
}): BranchTaggedVoucher[] {
  const { masterVouchers, branches, filterBranchId } = params;
  if (filterBranchId !== 'all') {
    const target = branches.find((b) => b.branchId === filterBranchId);
    if (!target) return [];
    return (target.vouchers || []).map((v) => ({
      ...v,
      branchId: target.branchId,
      branchName: target.branchName,
    }));
  }

  const out: BranchTaggedVoucher[] = masterVouchers.map((v) => ({ ...v }));
  for (const branch of branches) {
    for (const v of branch.vouchers || []) {
      out.push({
        ...v,
        branchId: branch.branchId,
        branchName: branch.branchName,
      });
    }
  }
  return out;
}

/**
 * Generates a single pasteable WinBox terminal script for a sub-branch router that:
 * 1. Arms the Cloud Agent telemetry & command poller under /routers/{branchId}/{routerId}
 * 2. Configures Cloud RADIUS (204.152.220.44 + CoA 3799 + NAS-Identifier = Router Serial)
 * 3. Automatically uploads the branch router serial to /radius_data/{parentTenantUuid}/branches/{branchId}/bound_router_serial.json
 */
export function buildBranchOneLineConnectorScript(params: {
  osVersion?: RouterOSVersion;
  parentTenantUuid: string;
  branchId: string;
  branchName: string;
  routerId?: string;
  serialNumber?: string;
  settings?: SystemRadiusSettings;
}): string {
  const safeParent = sanitizeCliToken(params.parentTenantUuid, 'parent');
  const safeBranch = sanitizeCliToken(params.branchId, 'branch');
  const safeRouterId = sanitizeCliToken(params.routerId || 'router_sandbox_1', 'router_sandbox_1');
  const osVersion = params.osVersion || 'v7';

  const agentScript = generateOneLineConnector({
    osVersion,
    tenantUuid: safeBranch,
    routerId: safeRouterId,
    apiUser: `mc_${safeBranch.slice(0, 10)}`,
    apiPassword: `MC#${safeBranch.slice(0, 8)}`,
    enableCloudDdns: osVersion === 'v7',
    port: osVersion === 'v7' ? 80 : 8728,
  });

  const radiusScript = buildRadiusLinkScript({
    osVersion,
    tenantUuid: safeBranch,
    routerId: safeRouterId,
    serialNumber: params.serialNumber,
    settings: params.settings || DEFAULT_SYSTEM_RADIUS_SETTINGS,
    bruteForceShield: false,
    parentTenantUuid: safeParent,
    branchId: safeBranch,
  });

  return [
    `# === Shaban MikroCore Sub-Branch Auto-Connector (${sanitizeInput(params.branchName)}) ===`,
    agentScript,
    '',
    radiusScript,
  ].join('\n');
}

export type BranchImportCandidate = Pick<
  RadiusSubBranch,
  'branchId' | 'branchName' | 'username'
>;

export interface RoutedImportRowTarget {
  username: string;
  branchId: string | 'main';
  branchName: string;
  matchedByRow: boolean;
}

export interface RoutedBranchImportBucket {
  branchId: string;
  branchName: string;
  vouchers: RadiusVoucher[];
  cardsMap: Record<string, RadiusCloudCardRecord>;
}

export interface RoutedImportBatch {
  main: {
    vouchers: RadiusVoucher[];
    cardsMap: Record<string, RadiusCloudCardRecord>;
  };
  byBranch: Record<string, RoutedBranchImportBucket>;
  rowTargets: RoutedImportRowTarget[];
  autoMatchedCount: number;
}

function normalizeImportHeader(raw: string): string {
  return String(raw || '')
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, '');
}

const IMPORT_USERNAME_KEYS = new Set([
  'username',
  'user',
  'name',
  'card',
  'code',
  'pin',
  'serial',
  'account',
  'id',
  'login',
  'اسمالمستخدم',
  'اسمالبطاقة',
  'رقمالبطاقة',
  'الكرت',
  'الكود',
  'الاسم',
]);

const IMPORT_NON_USERNAME_KEYS = new Set([
  'password',
  'pass',
  'pwd',
  'secret',
  'كلمةالمرور',
  'كلمةالسر',
  'package',
  'profile',
  'plan',
  'planname',
  'packageservice',
  'srvid',
  'srvname',
  'group',
  'groupname',
  'الباقة',
  'البروفايل',
  'service',
  'servicemode',
  'type',
  'الخدمة',
  'status',
  'state',
  'enableuser',
  'enabled',
  'active',
  'الحالة',
  'branch',
  'branchname',
  'branchid',
  'subbranch',
  'comment',
  'comments',
  'note',
  'notes',
  'reseller',
  'location',
  'الفرع',
  'اسمالفرع',
  'الشبكةالفرعية',
  'ملاحظة',
  'ملاحظات',
  'تعليق',
]);

const IMPORT_BRANCH_KEYS_PRIORITY = [
  'branch',
  'branchname',
  'branchid',
  'subbranch',
  'comment',
  'comments',
  'note',
  'notes',
  'reseller',
  'location',
  'الفرع',
  'اسمالفرع',
  'الشبكةالفرعية',
  'ملاحظة',
  'ملاحظات',
  'تعليق',
];

function extractFirstMatchingUsername(row: Record<string, unknown>): string {
  for (const [k, v] of Object.entries(row)) {
    if (IMPORT_USERNAME_KEYS.has(normalizeImportHeader(k))) {
      const clean = sanitizeInput(String(v || '')).trim().toLowerCase();
      if (clean) return clean;
    }
  }
  for (const [k, v] of Object.entries(row)) {
    if (!IMPORT_NON_USERNAME_KEYS.has(normalizeImportHeader(k))) {
      const clean = sanitizeInput(String(v || '')).trim().toLowerCase();
      if (clean) return clean;
    }
  }
  for (const v of Object.values(row)) {
    const clean = sanitizeInput(String(v || '')).trim().toLowerCase();
    if (clean) return clean;
  }
  return '';
}

function extractBranchCommentCandidates(row: Record<string, unknown>): string[] {
  const byNormKey = new Map<string, string>();
  for (const [k, v] of Object.entries(row)) {
    const val = sanitizeInput(String(v ?? '')).trim();
    if (val) {
      byNormKey.set(normalizeImportHeader(k), val);
    }
  }
  const out: string[] = [];
  for (const key of IMPORT_BRANCH_KEYS_PRIORITY) {
    const found = byNormKey.get(key);
    if (found) out.push(found);
  }
  return out;
}

/**
 * Matches a CSV/Excel row's branch/comment/notes column against the Master Reseller's sub-branches.
 * Prefers exact match (branchId, branchName, or @username), then longest comment substring match.
 */
export function matchBranchFromImportRow(
  rawRow: Record<string, unknown>,
  branches: BranchImportCandidate[]
): { branchId: string; branchName: string } | null {
  if (!rawRow || typeof rawRow !== 'object' || branches.length === 0) return null;
  const candidates = extractBranchCommentCandidates(rawRow);
  if (candidates.length === 0) return null;

  // Pass 1: exact match against branchId, branchName, or username
  for (const rawVal of candidates) {
    const lower = rawVal.trim().toLowerCase();
    const withoutAt = lower.replace(/^@+/, '');
    if (!withoutAt) continue;

    for (const b of branches) {
      const bId = b.branchId.trim().toLowerCase();
      const bName = b.branchName.trim().toLowerCase();
      const bUser = b.username.trim().toLowerCase().replace(/^@+/, '');
      if (lower === bId || lower === bName || withoutAt === bUser) {
        return { branchId: b.branchId, branchName: b.branchName };
      }
    }
  }

  // Pass 2: comment/note substring match (longest branchName / username wins)
  let bestMatch: { branchId: string; branchName: string; score: number } | null = null;
  for (const rawVal of candidates) {
    const lower = rawVal.trim().toLowerCase();
    for (const b of branches) {
      const bId = b.branchId.trim().toLowerCase();
      const bName = b.branchName.trim().toLowerCase();
      const bUser = b.username.trim().toLowerCase().replace(/^@+/, '');

      if (bId.length >= 4 && lower.includes(bId)) {
        const score = 1000 + bId.length;
        if (!bestMatch || score > bestMatch.score) {
          bestMatch = { branchId: b.branchId, branchName: b.branchName, score };
        }
      }
      if (bName.length >= 2 && lower.includes(bName)) {
        const score = 500 + bName.length;
        if (!bestMatch || score > bestMatch.score) {
          bestMatch = { branchId: b.branchId, branchName: b.branchName, score };
        }
      }
      if (bUser.length >= 2 && (lower.includes(`@${bUser}`) || lower.split(/[\s,;|:/()[\]]+/).includes(bUser))) {
        const score = 400 + bUser.length;
        if (!bestMatch || score > bestMatch.score) {
          bestMatch = { branchId: b.branchId, branchName: b.branchName, score };
        }
      }
    }
  }

  return bestMatch ? { branchId: bestMatch.branchId, branchName: bestMatch.branchName } : null;
}

/**
 * Splits normalized imported cards/vouchers into Master root vs specific sub-branches.
 * Row-level branch/comment matches take priority so mixed multi-branch backups auto-route
 * each card to its exact original branch; unmatched rows fall back to `selectedTargetBranchId`.
 */
export function routeImportedCardsToBranches(params: {
  rawRows: Record<string, unknown>[];
  normalized: {
    rows: RadiusBackupCardRow[];
    vouchers: RadiusVoucher[];
    cardsMap: Record<string, RadiusCloudCardRecord>;
  };
  branches: BranchImportCandidate[];
  selectedTargetBranchId: 'main' | string;
  mainLabel?: string;
}): RoutedImportBatch {
  const {
    rawRows,
    normalized,
    branches,
    selectedTargetBranchId,
    mainLabel = 'الشبكة الرئيسية',
  } = params;

  const rawByUsername = new Map<string, Record<string, unknown>>();
  for (const raw of rawRows) {
    if (!raw || typeof raw !== 'object') continue;
    const uname = extractFirstMatchingUsername(raw);
    if (uname && !rawByUsername.has(uname)) {
      rawByUsername.set(uname, raw);
    }
  }

  const fallbackBranch =
    selectedTargetBranchId !== 'main'
      ? branches.find((b) => b.branchId === selectedTargetBranchId) || null
      : null;

  const mainVouchers: RadiusVoucher[] = [];
  const mainCardsMap: Record<string, RadiusCloudCardRecord> = {};
  const byBranch: Record<string, RoutedBranchImportBucket> = {};
  const rowTargets: RoutedImportRowTarget[] = [];
  let autoMatchedCount = 0;

  for (const voucher of normalized.vouchers) {
    const unameLower = voucher.code.trim().toLowerCase();
    const rawRow = rawByUsername.get(unameLower);
    const matched = rawRow ? matchBranchFromImportRow(rawRow, branches) : null;

    const firebaseKey = sanitizeFirebaseCardKey(voucher.code);
    const sourceCard = normalized.cardsMap[firebaseKey];

    const targetBranch = matched || (fallbackBranch ? { branchId: fallbackBranch.branchId, branchName: fallbackBranch.branchName } : null);
    if (matched) {
      autoMatchedCount += 1;
    }

    if (targetBranch) {
      if (!byBranch[targetBranch.branchId]) {
        byBranch[targetBranch.branchId] = {
          branchId: targetBranch.branchId,
          branchName: targetBranch.branchName,
          vouchers: [],
          cardsMap: {},
        };
      }
      const routedVoucher: RadiusVoucher = {
        ...voucher,
        branchId: targetBranch.branchId,
      };
      byBranch[targetBranch.branchId].vouchers.push(routedVoucher);
      if (sourceCard) {
        byBranch[targetBranch.branchId].cardsMap[firebaseKey] = {
          ...sourceCard,
          branchId: targetBranch.branchId,
        };
      }
      rowTargets.push({
        username: voucher.code,
        branchId: targetBranch.branchId,
        branchName: targetBranch.branchName,
        matchedByRow: Boolean(matched),
      });
    } else {
      const cleanMainVoucher: RadiusVoucher = { ...voucher };
      delete cleanMainVoucher.branchId;
      mainVouchers.push(cleanMainVoucher);
      if (sourceCard) {
        const cleanMainCard: RadiusCloudCardRecord = { ...sourceCard };
        delete cleanMainCard.branchId;
        mainCardsMap[firebaseKey] = cleanMainCard;
      }
      rowTargets.push({
        username: voucher.code,
        branchId: 'main',
        branchName: mainLabel,
        matchedByRow: false,
      });
    }
  }

  return {
    main: {
      vouchers: mainVouchers,
      cardsMap: mainCardsMap,
    },
    byBranch,
    rowTargets,
    autoMatchedCount,
  };
}
