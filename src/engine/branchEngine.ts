import {
  CurrencyCode,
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
