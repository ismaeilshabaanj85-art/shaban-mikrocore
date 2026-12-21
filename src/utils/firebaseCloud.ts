import {
  AccountType,
  CustomerAccount,
  RadiusSubBranch,
  RadiusTenantData,
  RbacPermissionsMap,
  SubModulePermissionsMap,
  SubResellerAuthRecord,
} from '../types/mikrocore';
import {
  AdminLockoutState,
  constantTimeEqual,
  createEmptyAdminLockoutState,
  generateCryptoSalt,
  generateUUID,
  hashSaltedSha256,
  sanitizeCliToken,
  sanitizeInput,
  verifySaltedSha256,
} from './security';
import {
  sanitizeAllowedModules,
  sanitizeModulePermissions,
  sanitizeSubModulePermissions,
} from './rbac';

export const FIREBASE_RTDB_URL = 'https://shaban-mikrocore-default-rtdb.firebaseio.com';

export interface CloudTenantRecord {
  id: string;
  uid?: string;
  tenantUuid?: string;
  username: string;
  passwordHash: string;
  networkName: string;
  customerName?: string;
  maxRouters: number;
  expiresAt: string; // YYYY-MM-DD
  expiryDate?: string;
  isActive: boolean;
  status?: 'active' | 'suspended';
  accountType?: AccountType;
  allowedModules?: string[];
  modulePermissions?: RbacPermissionsMap;
  subModulePermissions?: SubModulePermissionsMap;
  createdAt: string;
  updatedAt?: number;
}

export function toCloudTenantRecord(account: CustomerAccount): CloudTenantRecord {
  const cleanName = sanitizeInput(account.customerName);
  const resolvedAccountType: AccountType =
    account.accountType === 'reseller' ? 'reseller' : 'standard';
  const normalizedModules = sanitizeAllowedModules(account.allowedModules);
  const normalizedPerms = sanitizeModulePermissions(account.modulePermissions);
  const normalizedSubPerms = sanitizeSubModulePermissions(account.subModulePermissions);
  return {
    id: account.id,
    uid: account.tenantUuid,
    tenantUuid: account.tenantUuid,
    username: sanitizeInput(account.username).toLowerCase(),
    passwordHash: account.passwordHash,
    networkName: cleanName,
    customerName: cleanName,
    maxRouters: Math.max(1, Math.min(500, Number(account.maxRouters) || 1)),
    expiresAt: account.expiryDate,
    expiryDate: account.expiryDate,
    isActive: account.status === 'active',
    status: account.status === 'suspended' ? 'suspended' : 'active',
    accountType: resolvedAccountType,
    ...(normalizedModules !== undefined ? { allowedModules: normalizedModules } : {}),
    ...(normalizedPerms !== undefined ? { modulePermissions: normalizedPerms } : {}),
    ...(normalizedSubPerms !== undefined ? { subModulePermissions: normalizedSubPerms } : {}),
    createdAt: account.createdAt,
    updatedAt: Date.now(),
  };
}

export function fromCloudTenantRecord(
  rec: Partial<CloudTenantRecord>,
  fallbackKey?: string
): CustomerAccount | null {
  const looksLikeUuid =
    typeof fallbackKey === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(fallbackKey.trim());
  const uname = sanitizeInput(
    String(rec.username || (!looksLikeUuid ? fallbackKey : '') || '')
  ).toLowerCase();
  if (!uname || !rec.passwordHash) return null;
  const resolvedUuid = String(
    rec.tenantUuid || rec.uid || rec.id || (looksLikeUuid ? fallbackKey : '') || generateUUID()
  );
  const id = String(rec.id || resolvedUuid);
  const isSuspended = rec.isActive === false || rec.status === 'suspended';
  const allowedModules = sanitizeAllowedModules(rec.allowedModules);
  const modulePermissions = sanitizeModulePermissions(rec.modulePermissions);
  const subModulePermissions = sanitizeSubModulePermissions(rec.subModulePermissions);
  return {
    id,
    tenantUuid: resolvedUuid,
    username: uname,
    passwordHash: String(rec.passwordHash),
    customerName: sanitizeInput(String(rec.networkName || rec.customerName || uname)),
    maxRouters: Math.max(1, Math.min(500, Number(rec.maxRouters) || 1)),
    expiryDate: String(rec.expiresAt || rec.expiryDate || ''),
    status: isSuspended ? 'suspended' : 'active',
    accountType: rec.accountType === 'reseller' ? 'reseller' : 'standard',
    ...(allowedModules !== undefined ? { allowedModules } : {}),
    ...(modulePermissions !== undefined ? { modulePermissions } : {}),
    ...(subModulePermissions !== undefined ? { subModulePermissions } : {}),
    createdAt: String(rec.createdAt || new Date().toISOString()),
  };
}

export type TenantValidationResult =
  | { ok: true }
  | { ok: false; reason: 'invalid' | 'suspended' | 'expired' };

export function validateTenantLoginState(
  account: CustomerAccount | null,
  passwordHash: string,
  todayYmd: string = new Date().toISOString().slice(0, 10)
): TenantValidationResult {
  if (!account) return { ok: false, reason: 'invalid' };
  if (!constantTimeEqual(passwordHash, account.passwordHash)) {
    return { ok: false, reason: 'invalid' };
  }
  if (account.status !== 'active') {
    return { ok: false, reason: 'suspended' };
  }
  if (account.expiryDate && account.expiryDate < todayYmd) {
    return { ok: false, reason: 'expired' };
  }
  return { ok: true };
}

/**
 * Sanitizes a Firebase Realtime Database path key by replacing forbidden characters
 * (., #, $, [, ], /, \, whitespace, and ASCII control chars) with underscores (_)
 * while preserving UTF-8 characters (e.g. Arabic) and keeping the exact `username`
 * field inside the saved record for login matching.
 */
export function sanitizeFirebasePathKey(rawKey: string, fallback = 'user'): string {
  const cleaned = sanitizeInput(String(rawKey || ''))
    .trim()
    .replace(/[.$#[\]/\\\s\u0000-\u001f\u007f]+/g, '_');
  return cleaned || fallback;
}

function getTenantEndpoint(keyRaw: string): string {
  const safeKey = sanitizeFirebasePathKey(String(keyRaw || '').toLowerCase(), 'user');
  return `${FIREBASE_RTDB_URL}/tenants/${encodeURIComponent(safeKey)}.json`;
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs = 7000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function cloudFetchAllTenants(): Promise<{
  ok: boolean;
  tenants: CustomerAccount[];
  error?: string;
}> {
  try {
    const [tenantsRes, usersRes] = await Promise.all([
      fetchWithTimeout(`${FIREBASE_RTDB_URL}/tenants.json`, {
        method: 'GET',
        cache: 'no-store',
      }),
      fetchWithTimeout(`${FIREBASE_RTDB_URL}/users.json`, {
        method: 'GET',
        cache: 'no-store',
      }).catch(() => null),
    ]);

    if (!tenantsRes.ok && (!usersRes || !usersRes.ok)) {
      return { ok: false, tenants: [], error: `HTTP ${tenantsRes.status}` };
    }

    const byKey = new Map<string, CustomerAccount>();
    const mergeRecord = (mapped: CustomerAccount) => {
      const dedupeKey = mapped.username.toLowerCase() || mapped.tenantUuid;
      const existing = byKey.get(dedupeKey);
      if (!existing) {
        byKey.set(dedupeKey, mapped);
        return;
      }
      // Merge so reseller role and complete fields are never lost across /tenants and /users
      const mergedModules =
        mapped.allowedModules !== undefined ? mapped.allowedModules : existing.allowedModules;
      const mergedPerms =
        mapped.modulePermissions !== undefined
          ? mapped.modulePermissions
          : existing.modulePermissions;
      const mergedSubPerms =
        mapped.subModulePermissions !== undefined
          ? mapped.subModulePermissions
          : existing.subModulePermissions;
      byKey.set(dedupeKey, {
        ...existing,
        ...mapped,
        ...(mergedModules !== undefined ? { allowedModules: mergedModules } : {}),
        ...(mergedPerms !== undefined ? { modulePermissions: mergedPerms } : {}),
        ...(mergedSubPerms !== undefined ? { subModulePermissions: mergedSubPerms } : {}),
        accountType:
          existing.accountType === 'reseller' || mapped.accountType === 'reseller'
            ? 'reseller'
            : 'standard',
      });
    };

    if (tenantsRes.ok) {
      const rawTenants = (await tenantsRes.json()) as Record<string, Partial<CloudTenantRecord>> | null;
      if (rawTenants && typeof rawTenants === 'object') {
        for (const [key, val] of Object.entries(rawTenants)) {
          if (!val || typeof val !== 'object') continue;
          const mapped = fromCloudTenantRecord(val, key);
          if (mapped) mergeRecord(mapped);
        }
      }
    }

    if (usersRes && usersRes.ok) {
      const rawUsers = (await usersRes.json()) as Record<string, Partial<CloudTenantRecord>> | null;
      if (rawUsers && typeof rawUsers === 'object') {
        for (const [uid, val] of Object.entries(rawUsers)) {
          if (!val || typeof val !== 'object') continue;
          const mapped = fromCloudTenantRecord(val, uid);
          if (mapped) mergeRecord(mapped);
        }
      }
    }

    const list = Array.from(byKey.values());
    list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    return { ok: true, tenants: list };
  } catch (err) {
    return {
      ok: false,
      tenants: [],
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}

export async function cloudFetchTenant(usernameLower: string): Promise<{
  ok: boolean;
  tenant: CustomerAccount | null;
  error?: string;
}> {
  const clean = sanitizeInput(usernameLower).toLowerCase();
  if (!clean) return { ok: true, tenant: null };

  try {
    const res = await fetchWithTimeout(getTenantEndpoint(clean), {
      method: 'GET',
      cache: 'no-store',
    });
    if (!res.ok) {
      return { ok: false, tenant: null, error: `HTTP ${res.status}` };
    }
    const raw = (await res.json()) as Partial<CloudTenantRecord> | null;
    if (raw && typeof raw === 'object') {
      const mapped = fromCloudTenantRecord(raw, clean);
      if (mapped && mapped.username.toLowerCase() === clean) {
        return { ok: true, tenant: mapped };
      }
    }
    // Fallback: check merged /tenants and /users (in case record was saved by tenantUuid/uid key or sanitized-key collision)
    const allRes = await cloudFetchAllTenants();
    if (allRes.ok) {
      const match = allRes.tenants.find((t) => t.username.toLowerCase() === clean) || null;
      return { ok: true, tenant: match };
    }
    return { ok: true, tenant: null };
  } catch (err) {
    return {
      ok: false,
      tenant: null,
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}

export async function cloudFetchTenantAllowedModules(
  tenantUuid: string
): Promise<{ ok: boolean; allowedModules?: string[]; modulePermissions?: RbacPermissionsMap }> {
  const safeUid = sanitizeFirebasePathKey(sanitizeCliToken(tenantUuid, 'tenant'), 'tenant');
  try {
    const [modRes, permRes] = await Promise.all([
      fetchWithTimeout(
        `${FIREBASE_RTDB_URL}/tenants/${encodeURIComponent(safeUid)}/allowedModules.json`,
        { method: 'GET', cache: 'no-store' }
      ),
      fetchWithTimeout(
        `${FIREBASE_RTDB_URL}/tenants/${encodeURIComponent(safeUid)}/modulePermissions.json`,
        { method: 'GET', cache: 'no-store' }
      ).catch(() => null),
    ]);
    if (!modRes.ok) return { ok: false };
    const raw = (await modRes.json()) as unknown;
    const sanitized = sanitizeAllowedModules(raw);
    const rawPerms = permRes && permRes.ok ? ((await permRes.json()) as unknown) : undefined;
    const sanitizedPerms = sanitizeModulePermissions(rawPerms);
    return {
      ok: true,
      ...(sanitized !== undefined ? { allowedModules: sanitized } : {}),
      ...(sanitizedPerms !== undefined ? { modulePermissions: sanitizedPerms } : {}),
    };
  } catch {
    return { ok: false };
  }
}

export async function cloudPutTenant(
  account: CustomerAccount
): Promise<{ ok: boolean; error?: string }> {
  const payload = toCloudTenantRecord(account);
  const safeUid = sanitizeFirebasePathKey(sanitizeCliToken(account.tenantUuid, 'tenant'), 'tenant');
  const safeUserKey = sanitizeFirebasePathKey(payload.username, 'user');
  const body = JSON.stringify(payload);
  try {
    const requests: Promise<Response>[] = [
      // Save complete user object (with accountType) to /users/{uid}.json without clobbering VPN/serial keys
      fetchWithTimeout(getTenantUserCloudUrl(safeUid), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body,
      }),
      // Save complete user object to /tenants/{tenantUuid}.json
      fetchWithTimeout(
        `${FIREBASE_RTDB_URL}/tenants/${encodeURIComponent(safeUid)}.json`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body,
        }
      ),
    ];
    // Maintain sanitized username-keyed index at /tenants/{sanitizedKey}.json for fast login lookup
    if (payload.username && safeUserKey.toLowerCase() !== safeUid.toLowerCase()) {
      requests.push(
        fetchWithTimeout(getTenantEndpoint(payload.username), {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body,
        })
      );
    }

    const responses = await Promise.all(requests);
    const failed = responses.find((r) => !r.ok);
    return failed ? { ok: false, error: `HTTP ${failed.status}` } : { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
  }
}

export async function cloudPatchTenant(
  usernameLower: string,
  patch: Partial<CloudTenantRecord>,
  tenantUuid?: string
): Promise<{ ok: boolean; error?: string }> {
  const body = JSON.stringify({ ...patch, updatedAt: Date.now() });
  try {
    const requests: Promise<Response>[] = [];
    const cleanUser = sanitizeInput(usernameLower).toLowerCase();
    const safeUserKey = cleanUser ? sanitizeFirebasePathKey(cleanUser, 'user') : '';
    if (cleanUser) {
      requests.push(
        fetchWithTimeout(getTenantEndpoint(cleanUser), {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body,
        })
      );
    }
    if (tenantUuid) {
      const safeUid = sanitizeFirebasePathKey(sanitizeCliToken(tenantUuid, 'tenant'), 'tenant');
      requests.push(
        fetchWithTimeout(getTenantUserCloudUrl(safeUid), {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body,
        })
      );
      if (safeUid.toLowerCase() !== safeUserKey.toLowerCase()) {
        requests.push(
          fetchWithTimeout(
            `${FIREBASE_RTDB_URL}/tenants/${encodeURIComponent(safeUid)}.json`,
            {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body,
            }
          )
        );
      }
    }
    if (requests.length === 0) return { ok: true };
    const responses = await Promise.all(requests);
    const failed = responses.find((r) => !r.ok);
    return failed ? { ok: false, error: `HTTP ${failed.status}` } : { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
  }
}

export async function cloudDeleteTenant(
  usernameLower: string,
  tenantUuid?: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    const cleanUser = sanitizeInput(usernameLower).toLowerCase();
    const safeUserKey = cleanUser ? sanitizeFirebasePathKey(cleanUser, 'user') : '';
    const requests: Promise<Response>[] = [];

    if (tenantUuid) {
      const safeUid = sanitizeFirebasePathKey(sanitizeCliToken(tenantUuid, 'tenant'), 'tenant');
      requests.push(
        fetchWithTimeout(`${FIREBASE_RTDB_URL}/users/${encodeURIComponent(safeUid)}.json`, {
          method: 'DELETE',
        }),
        fetchWithTimeout(`${FIREBASE_RTDB_URL}/tenants/${encodeURIComponent(safeUid)}.json`, {
          method: 'DELETE',
        }),
        fetchWithTimeout(`${FIREBASE_RTDB_URL}/radius_data/${encodeURIComponent(safeUid)}.json`, {
          method: 'DELETE',
        })
      );
      if (cleanUser && safeUserKey.toLowerCase() !== safeUid.toLowerCase()) {
        requests.push(
          fetchWithTimeout(getTenantEndpoint(cleanUser), {
            method: 'DELETE',
          })
        );
      }
    } else if (cleanUser) {
      requests.push(
        fetchWithTimeout(getTenantEndpoint(cleanUser), {
          method: 'DELETE',
        })
      );
    }

    if (requests.length === 0) return { ok: true };
    const responses = await Promise.all(requests);
    const failed = responses.find((r) => !r.ok);
    return failed ? { ok: false, error: `HTTP ${failed.status}` } : { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
  }
}

// === Router-to-Firebase Cloud Agent Telemetry, Inventory & Command Queue ===

export interface RouterActiveSession {
  user: string;
  type: 'hotspot' | 'pppoe';
  address: string;
  mac: string;
  uptime: string;
}

export interface RouterInterfaceStatus {
  name: string;
  running: boolean;
}

export interface RouterCloudTelemetry {
  board: string;
  version: string;
  cpu: number;
  freeMem: number;
  totalMem: number;
  uptime: string;
  temp: number | null;
  volt: number | null;
  rxBps: number;
  txBps: number;
  pingMs: number | null;
  interfaces: RouterInterfaceStatus[];
  hotspot: number;
  ppp: number;
  active_sessions: RouterActiveSession[];
  serialNumber?: string;
  timestamp: number;
}

export interface RouterInjectedAccount {
  name: string;
  type: 'hotspot' | 'pppoe';
  profile: string;
  disabled: boolean;
}

export interface RouterDishNeighbor {
  identity: string;
  address: string;
  mac: string;
  interface: string;
  platform: string;
}

export interface RouterIpEntry {
  address: string;
  mac: string;
  hostName: string;
  status: string;
  source?: string;
}

export interface RouterLogEntry {
  time: string;
  topics: string;
  message: string;
}

export interface RouterCloudInventory {
  injected_accounts: RouterInjectedAccount[];
  dishes: RouterDishNeighbor[];
  ip_table: RouterIpEntry[];
  logs: RouterLogEntry[];
  timestamp: number;
}

export function parseTelemetryNumber(val: unknown): number | null {
  if (val === null || val === undefined) return null;
  if (typeof val === 'number') return Number.isFinite(val) ? val : null;
  const str = String(val).trim();
  if (!str || str.toLowerCase() === 'null' || str.toLowerCase() === 'none') return null;
  const match = str.match(/-?\d+(\.\d+)?/);
  if (!match) return null;
  const num = Number(match[0]);
  return Number.isFinite(num) ? num : null;
}

export function parseRouterOsPingMs(val: unknown): number | null {
  if (val === null || val === undefined) return null;
  if (typeof val === 'number') return Number.isFinite(val) && val >= 0 ? Math.round(val) : null;
  const str = String(val).trim();
  if (!str || str.toLowerCase() === 'null' || str.toLowerCase() === 'timeout') return null;
  // Format like 00:00:00.024 or 00:00:01.250
  const colonMatch = str.match(/(\d+):(\d+):(\d+(?:\.\d+)?)/);
  if (colonMatch) {
    const hrs = Number(colonMatch[1]);
    const mins = Number(colonMatch[2]);
    const secs = Number(colonMatch[3]);
    const totalMs = (hrs * 3600 + mins * 60 + secs) * 1000;
    return Number.isFinite(totalMs) ? Math.max(1, Math.round(totalMs)) : null;
  }
  // Format like "24ms" or "24ms150us"
  const msMatch = str.match(/(\d+(?:\.\d+)?)\s*ms/i);
  if (msMatch) {
    return Math.max(1, Math.round(Number(msMatch[1])));
  }
  // Format like "450us"
  const usMatch = str.match(/(\d+(?:\.\d+)?)\s*us/i);
  if (usMatch) {
    return Math.max(1, Math.round(Number(usMatch[1]) / 1000));
  }
  const plain = Number(str);
  return Number.isFinite(plain) && plain >= 0 ? Math.round(plain) : null;
}

export function detectIpConflicts(ipTable: RouterIpEntry[]): string[] {
  const ipToMacs = new Map<string, Set<string>>();
  for (const row of ipTable) {
    const ip = (row.address || '').trim();
    const mac = (row.mac || '').trim().toUpperCase();
    if (!ip || !mac) continue;
    if (!ipToMacs.has(ip)) ipToMacs.set(ip, new Set());
    ipToMacs.get(ip)!.add(mac);
  }
  const conflicts: string[] = [];
  for (const [ip, macs] of ipToMacs.entries()) {
    if (macs.size > 1) conflicts.push(ip);
  }
  return conflicts;
}

export function evaluateRouterAlerts(params: {
  telemetry: RouterCloudTelemetry | null;
  routerName: string;
  isConnected: boolean;
  wasConnected: boolean;
  lowVoltageThreshold?: number;
  nowMs?: number;
}): import('../types/mikrocore').NocAlertItem[] {
  const {
    telemetry,
    routerName,
    isConnected,
    wasConnected,
    lowVoltageThreshold = 22.5,
    nowMs = Date.now(),
  } = params;
  const alerts: import('../types/mikrocore').NocAlertItem[] = [];

  if (wasConnected && !isConnected) {
    alerts.push({
      id: 'router_offline',
      severity: 'critical',
      titleAr: 'انقطع الاتصال بالراوتر',
      titleEn: 'Router Went Offline',
      detailAr: `توقفت نبضات الوكيل السحابي من الراوتر ${routerName} لأكثر من 60 ثانية.`,
      detailEn: `Cloud Agent heartbeat from ${routerName} stopped for over 60s.`,
      timestamp: nowMs,
    });
  }

  if (!telemetry || !isConnected) return alerts;

  if (telemetry.pingMs === null) {
    alerts.push({
      id: 'wan_packet_loss',
      severity: 'critical',
      titleAr: 'فقدان حزم أو انقطاع الإنترنت (Ping Timeout)',
      titleEn: 'Internet Packet Loss / Ping Timeout',
      detailAr: `تعذر وصول الراوتر ${routerName} إلى 1.1.1.1 — تحقق من خط الإنترنت أو الـ WAN.`,
      detailEn: `${routerName} failed to ping 1.1.1.1 — check WAN uplink.`,
      timestamp: nowMs,
    });
  } else if (telemetry.pingMs > 150) {
    alerts.push({
      id: 'high_latency',
      severity: 'warning',
      titleAr: `ارتفاع زمن الاستجابة (${telemetry.pingMs} ms)`,
      titleEn: `High Internet Latency (${telemetry.pingMs} ms)`,
      detailAr: `تجاوز البنق الحد الموصى به (>150ms) على ${routerName}.`,
      detailEn: `Latency exceeded 150ms threshold on ${routerName}.`,
      timestamp: nowMs,
    });
  }

  const downWan = telemetry.interfaces.filter(
    (iface) =>
      !iface.running &&
      /^(ether1|wan|starlink|pppoe|lte|sfp)/i.test(iface.name)
  );
  if (downWan.length > 0) {
    const names = downWan.map((i) => i.name).join(', ');
    alerts.push({
      id: `wan_down_${names}`,
      severity: 'critical',
      titleAr: `انقطاع منفذ الخط (${names})`,
      titleEn: `WAN Line Down (${names})`,
      detailAr: `الحالة غير متصلة (Not Running) للمنفذ: ${names}.`,
      detailEn: `Interface link dropped on: ${names}.`,
      timestamp: nowMs,
    });
  }

  if (telemetry.cpu > 85) {
    alerts.push({
      id: 'high_cpu',
      severity: 'critical',
      titleAr: `ضغط معالج مرتفع (${telemetry.cpu}%)`,
      titleEn: `High CPU Load (${telemetry.cpu}%)`,
      detailAr: `تجاوز استهلاك المعالج 85% على ${routerName}.`,
      detailEn: `CPU load exceeded 85% on ${routerName}.`,
      timestamp: nowMs,
    });
  }

  if (telemetry.temp !== null && telemetry.temp > 65) {
    alerts.push({
      id: 'high_temp',
      severity: 'critical',
      titleAr: `ارتفاع حرارة الراوتر (${telemetry.temp}°C)`,
      titleEn: `High Router Temperature (${telemetry.temp}°C)`,
      detailAr: `تجاوزت حرارة المعالج/اللوحة 65°C على ${routerName}.`,
      detailEn: `Hardware temperature exceeded 65°C on ${routerName}.`,
      timestamp: nowMs,
    });
  }

  if (telemetry.volt !== null && telemetry.volt > 0 && telemetry.volt < lowVoltageThreshold) {
    alerts.push({
      id: 'low_battery_voltage',
      severity: 'critical',
      titleAr: `انخفاض جهد البطارية (${telemetry.volt}V)`,
      titleEn: `Low Battery Voltage (${telemetry.volt}V)`,
      detailAr: `هبط الجهد على ${routerName} دون الحد الآمن (${lowVoltageThreshold}V) — يُنصح بتشغيل حارس البطارية.`,
      detailEn: `Voltage on ${routerName} dropped below ${lowVoltageThreshold}V threshold.`,
      timestamp: nowMs,
    });
  }

  return alerts;
}

export function getRouterCloudBase(tenantUuid: string, routerId: string): string {
  const safeTenant = sanitizeCliToken(tenantUuid, 'tenant');
  const safeRouterId = sanitizeCliToken(routerId, 'router_sandbox_1');
  return `${FIREBASE_RTDB_URL}/routers/${encodeURIComponent(safeTenant)}/${encodeURIComponent(safeRouterId)}`;
}

export function isTelemetryFresh(
  telemetry: Partial<RouterCloudTelemetry> | null | undefined,
  nowMs: number = Date.now(),
  maxAgeMs: number = 60_000
): boolean {
  if (!telemetry || typeof telemetry !== 'object') return false;
  if (!telemetry.board || typeof telemetry.board !== 'string') return false;
  if (typeof telemetry.timestamp !== 'number' || !Number.isFinite(telemetry.timestamp)) {
    return false;
  }
  return Math.abs(nowMs - telemetry.timestamp) <= maxAgeMs;
}

export async function cloudFetchRouterTelemetry(
  tenantUuid: string,
  routerId: string
): Promise<{
  ok: boolean;
  telemetry: RouterCloudTelemetry | null;
  isFresh: boolean;
  error?: string;
}> {
  try {
    const res = await fetchWithTimeout(
      `${getRouterCloudBase(tenantUuid, routerId)}/telemetry.json`,
      { method: 'GET', cache: 'no-store' }
    );
    if (!res.ok) {
      return { ok: false, telemetry: null, isFresh: false, error: `HTTP ${res.status}` };
    }
    const raw = (await res.json()) as Record<string, unknown> | null;
    if (!raw || typeof raw !== 'object' || !raw.board) {
      return { ok: true, telemetry: null, isFresh: false };
    }

    const rawSessions = Array.isArray(raw.active_sessions) ? raw.active_sessions : [];
    const active_sessions: RouterActiveSession[] = rawSessions
      .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
      .map((s) => ({
        user: String(s.user || ''),
        type: s.type === 'pppoe' ? 'pppoe' : 'hotspot',
        address: String(s.address || ''),
        mac: String(s.mac || ''),
        uptime: String(s.uptime || ''),
      }));

    const rawIfaces = Array.isArray(raw.interfaces) ? raw.interfaces : [];
    const interfaces: RouterInterfaceStatus[] = rawIfaces
      .filter((i): i is Record<string, unknown> => Boolean(i && typeof i === 'object'))
      .map((i) => ({
        name: String(i.name || ''),
        running: Boolean(i.running),
      }));

    const rawSerial = typeof raw.serial === 'string' ? raw.serial : typeof raw.serialNumber === 'string' ? raw.serialNumber : '';
    const cleanSerial = rawSerial.trim() && rawSerial.trim().toLowerCase() !== 'none' ? rawSerial.trim() : undefined;

    const telemetry: RouterCloudTelemetry = {
      board: String(raw.board),
      version: String(raw.version || ''),
      cpu: Number(raw.cpu) || 0,
      freeMem: Number(raw.freeMem) || 0,
      totalMem: Number(raw.totalMem) || 0,
      uptime: String(raw.uptime || '0s'),
      temp: parseTelemetryNumber(raw.temp),
      volt: parseTelemetryNumber(raw.volt),
      rxBps: Math.max(0, parseTelemetryNumber(raw.rxBps) ?? 0),
      txBps: Math.max(0, parseTelemetryNumber(raw.txBps) ?? 0),
      pingMs: parseRouterOsPingMs(raw.pingMs),
      interfaces,
      hotspot: Number(raw.hotspot) || 0,
      ppp: Number(raw.ppp) || 0,
      active_sessions,
      ...(cleanSerial ? { serialNumber: cleanSerial } : {}),
      timestamp: typeof raw.timestamp === 'number' ? raw.timestamp : 0,
    };
    return {
      ok: true,
      telemetry,
      isFresh: isTelemetryFresh(telemetry),
    };
  } catch (err) {
    return {
      ok: false,
      telemetry: null,
      isFresh: false,
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}

export async function cloudFetchRouterInventory(
  tenantUuid: string,
  routerId: string
): Promise<{ ok: boolean; inventory: RouterCloudInventory | null; error?: string }> {
  try {
    const res = await fetchWithTimeout(
      `${getRouterCloudBase(tenantUuid, routerId)}/inventory.json`,
      { method: 'GET', cache: 'no-store' }
    );
    if (!res.ok) {
      return { ok: false, inventory: null, error: `HTTP ${res.status}` };
    }
    const raw = (await res.json()) as Record<string, unknown> | null;
    if (!raw || typeof raw !== 'object') {
      return { ok: true, inventory: null };
    }

    const injected_accounts: RouterInjectedAccount[] = (
      Array.isArray(raw.injected_accounts) ? raw.injected_accounts : []
    )
      .filter((a): a is Record<string, unknown> => Boolean(a && typeof a === 'object'))
      .map((a) => ({
        name: String(a.name || ''),
        type: a.type === 'pppoe' ? 'pppoe' : 'hotspot',
        profile: String(a.profile || 'default'),
        disabled: Boolean(a.disabled),
      }));

    const dishes: RouterDishNeighbor[] = (Array.isArray(raw.dishes) ? raw.dishes : [])
      .filter((d): d is Record<string, unknown> => Boolean(d && typeof d === 'object'))
      .map((d) => ({
        identity: String(d.identity || ''),
        address: String(d.address || ''),
        mac: String(d.mac || ''),
        interface: String(d.interface || ''),
        platform: String(d.platform || ''),
      }));

    const ip_table: RouterIpEntry[] = (Array.isArray(raw.ip_table) ? raw.ip_table : [])
      .filter((ip): ip is Record<string, unknown> => Boolean(ip && typeof ip === 'object'))
      .map((ip) => ({
        address: String(ip.address || ''),
        mac: String(ip.mac || ''),
        hostName: String(ip.hostName || ''),
        status: String(ip.status || ''),
        source: ip.source ? String(ip.source) : undefined,
      }));

    const logs: RouterLogEntry[] = (Array.isArray(raw.logs) ? raw.logs : [])
      .filter((l): l is Record<string, unknown> => Boolean(l && typeof l === 'object'))
      .map((l) => ({
        time: String(l.time || ''),
        topics: String(l.topics || ''),
        message: String(l.message || ''),
      }));

    return {
      ok: true,
      inventory: {
        injected_accounts,
        dishes,
        ip_table,
        logs,
        timestamp: typeof raw.timestamp === 'number' ? raw.timestamp : Date.now(),
      },
    };
  } catch (err) {
    return {
      ok: false,
      inventory: null,
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}

export async function cloudSendRouterCommand(
  tenantUuid: string,
  routerId: string,
  commandScript: string
): Promise<{ ok: boolean; error?: string }> {
  const cleanScript = commandScript.trim();
  if (!cleanScript) {
    return { ok: false, error: 'Empty command script' };
  }
  try {
    const res = await fetchWithTimeout(
      `${getRouterCloudBase(tenantUuid, routerId)}/command.json`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cleanScript),
      }
    );
    return res.ok ? { ok: true } : { ok: false, error: `HTTP ${res.status}` };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}

export const sendCloudCommand = cloudSendRouterCommand;

export async function cloudWaitForCommandExecution(
  tenantUuid: string,
  routerId: string,
  timeoutMs: number = 16_000,
  pollIntervalMs: number = 1_500
): Promise<{ executed: boolean; timedOut: boolean; error?: string }> {
  const startedAt = Date.now();
  const endpoint = `${getRouterCloudBase(tenantUuid, routerId)}/command.json`;

  while (Date.now() - startedAt < timeoutMs) {
    await new Promise((r) => setTimeout(r, pollIntervalMs));
    try {
      const res = await fetchWithTimeout(endpoint, { method: 'GET', cache: 'no-store' });
      if (res.ok) {
        const val = await res.json();
        if (val === null || val === '') {
          return { executed: true, timedOut: false };
        }
      }
    } catch {
      // keep polling until timeout
    }
  }
  return { executed: false, timedOut: true };
}

export async function cloudSendAndAwaitRouterCommand(
  tenantUuid: string,
  routerId: string,
  commandScript: string,
  onQueued?: () => void
): Promise<{ ok: boolean; executed: boolean; timedOut: boolean; error?: string }> {
  const sendRes = await cloudSendRouterCommand(tenantUuid, routerId, commandScript);
  if (!sendRes.ok) {
    return { ok: false, executed: false, timedOut: false, error: sendRes.error };
  }
  onQueued?.();
  const waitRes = await cloudWaitForCommandExecution(tenantUuid, routerId);
  return {
    ok: true,
    executed: waitRes.executed,
    timedOut: waitRes.timedOut,
    error: waitRes.error,
  };
}

export async function cloudRequestInventorySync(
  tenantUuid: string,
  routerId: string,
  onQueued?: () => void
): Promise<{
  ok: boolean;
  executed: boolean;
  inventory: RouterCloudInventory | null;
  error?: string;
}> {
  const cmdRes = await cloudSendAndAwaitRouterCommand(
    tenantUuid,
    routerId,
    'SYNC_INVENTORY',
    onQueued
  );
  if (!cmdRes.ok) {
    return { ok: false, executed: false, inventory: null, error: cmdRes.error };
  }
  const invRes = await cloudFetchRouterInventory(tenantUuid, routerId);
  return {
    ok: invRes.ok,
    executed: cmdRes.executed,
    inventory: invRes.inventory,
    error: invRes.error,
  };
}

// === Global Owner Update Broadcast ===

export async function cloudFetchSystemBroadcast(): Promise<{
  ok: boolean;
  broadcast: import('../types/mikrocore').SystemBroadcast | null;
  error?: string;
}> {
  try {
    const res = await fetchWithTimeout(`${FIREBASE_RTDB_URL}/system_broadcast.json`, {
      method: 'GET',
      cache: 'no-store',
    });
    if (!res.ok) {
      return { ok: false, broadcast: null, error: `HTTP ${res.status}` };
    }
    const raw = (await res.json()) as Record<string, unknown> | null;
    if (!raw || typeof raw !== 'object' || !raw.id || !raw.message) {
      return { ok: true, broadcast: null };
    }
    return {
      ok: true,
      broadcast: {
        id: String(raw.id),
        title: String(raw.title || ''),
        message: String(raw.message || ''),
        timestamp: typeof raw.timestamp === 'number' ? raw.timestamp : Date.now(),
      },
    };
  } catch (err) {
    return {
      ok: false,
      broadcast: null,
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}

export async function cloudPublishSystemBroadcast(
  title: string,
  message: string
): Promise<{
  ok: boolean;
  broadcast?: import('../types/mikrocore').SystemBroadcast;
  error?: string;
}> {
  const cleanTitle = sanitizeInput(title);
  const cleanMessage = sanitizeInput(message);
  if (!cleanTitle || !cleanMessage) {
    return { ok: false, error: 'Title and message are required' };
  }
  const broadcast: import('../types/mikrocore').SystemBroadcast = {
    id: generateUUID(),
    title: cleanTitle,
    message: cleanMessage,
    timestamp: Date.now(),
  };
  try {
    const res = await fetchWithTimeout(`${FIREBASE_RTDB_URL}/system_broadcast.json`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(broadcast),
    });
    return res.ok ? { ok: true, broadcast } : { ok: false, error: `HTTP ${res.status}` };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}

export async function cloudFetchRouterPublicInfo(
  tenantUuid: string,
  routerId: string
): Promise<{
  ok: boolean;
  info: import('../types/mikrocore').RouterPublicInfo | null;
  error?: string;
}> {
  try {
    const res = await fetchWithTimeout(
      `${getRouterCloudBase(tenantUuid, routerId)}/public_info.json`,
      { method: 'GET', cache: 'no-store' }
    );
    if (!res.ok) {
      return { ok: false, info: null, error: `HTTP ${res.status}` };
    }
    const raw = (await res.json()) as Record<string, unknown> | null;
    if (!raw || typeof raw !== 'object') {
      return { ok: true, info: null };
    }
    const directIp = String(raw.directIp || '').trim();
    const directInterface = String(raw.directInterface || '').trim();
    const cloudExitIp = String(raw.cloudExitIp || '').trim();
    const rawPublicIp = String(raw.publicIp || '').trim();
    const cloudDns = String(raw.cloudDns || '').trim();
    const publicIp = directIp || rawPublicIp || cloudExitIp;
    if (!publicIp && !cloudDns) {
      return { ok: true, info: null };
    }
    return {
      ok: true,
      info: {
        publicIp,
        ...(directIp ? { directIp } : {}),
        ...(directInterface ? { directInterface } : {}),
        ...(cloudExitIp ? { cloudExitIp } : {}),
        cloudDns,
        updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : Date.now(),
      },
    };
  } catch (err) {
    return {
      ok: false,
      info: null,
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}

export async function cloudFetchRouterTopology(
  tenantUuid: string,
  routerId: string
): Promise<{
  ok: boolean;
  raw: Record<string, unknown> | null;
  error?: string;
}> {
  try {
    const res = await fetchWithTimeout(
      `${getRouterCloudBase(tenantUuid, routerId)}/topology.json`,
      { method: 'GET', cache: 'no-store' }
    );
    if (!res.ok) {
      return { ok: false, raw: null, error: `HTTP ${res.status}` };
    }
    const raw = (await res.json()) as Record<string, unknown> | null;
    if (!raw || typeof raw !== 'object') {
      return { ok: true, raw: null };
    }
    return { ok: true, raw };
  } catch (err) {
    return {
      ok: false,
      raw: null,
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}

// === Shaban Cloud RADIUS Firebase RTDB Endpoints ===

export const DEFAULT_RADIUS_SETTINGS: import('../types/mikrocore').SystemRadiusSettings = {
  serverIp: '204.152.220.44',
  sharedSecret: 'ShabanRadius2026',
  coaPort: 3799,
};

export async function cloudFetchSystemRadiusSettings(): Promise<{
  ok: boolean;
  settings: import('../types/mikrocore').SystemRadiusSettings;
  error?: string;
}> {
  try {
    const res = await fetchWithTimeout(`${FIREBASE_RTDB_URL}/system_settings/radius.json`, {
      method: 'GET',
      cache: 'no-store',
    });
    if (!res.ok) {
      return { ok: false, settings: { ...DEFAULT_RADIUS_SETTINGS }, error: `HTTP ${res.status}` };
    }
    const raw = (await res.json()) as Partial<import('../types/mikrocore').SystemRadiusSettings> | null;
    if (!raw || typeof raw !== 'object') {
      return { ok: true, settings: { ...DEFAULT_RADIUS_SETTINGS } };
    }
    return {
      ok: true,
      settings: {
        serverIp: sanitizeInput(String(raw.serverIp || DEFAULT_RADIUS_SETTINGS.serverIp)),
        sharedSecret: String(raw.sharedSecret || DEFAULT_RADIUS_SETTINGS.sharedSecret).trim(),
        coaPort: Math.max(1024, Math.min(65535, Number(raw.coaPort) || 3799)),
        updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : undefined,
      },
    };
  } catch (err) {
    return {
      ok: false,
      settings: { ...DEFAULT_RADIUS_SETTINGS },
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}

export async function cloudSaveSystemRadiusSettings(
  settings: import('../types/mikrocore').SystemRadiusSettings
): Promise<{
  ok: boolean;
  settings: import('../types/mikrocore').SystemRadiusSettings;
  error?: string;
}> {
  const payload: import('../types/mikrocore').SystemRadiusSettings = {
    serverIp: sanitizeCliToken(settings.serverIp, DEFAULT_RADIUS_SETTINGS.serverIp),
    sharedSecret: sanitizeCliToken(settings.sharedSecret, DEFAULT_RADIUS_SETTINGS.sharedSecret),
    coaPort: Math.max(1024, Math.min(65535, Number(settings.coaPort) || 3799)),
    updatedAt: Date.now(),
  };
  try {
    const res = await fetchWithTimeout(`${FIREBASE_RTDB_URL}/system_settings/radius.json`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return res.ok ? { ok: true, settings: payload } : { ok: false, settings: payload, error: `HTTP ${res.status}` };
  } catch (err) {
    return {
      ok: false,
      settings: payload,
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}

export function getRadiusTenantCloudBase(tenantUuid: string): string {
  const safeTenant = sanitizeCliToken(tenantUuid, 'tenant');
  return `${FIREBASE_RTDB_URL}/radius_data/${encodeURIComponent(safeTenant)}`;
}

export async function cloudFetchRadiusTenantData(
  tenantUuid: string
): Promise<{
  ok: boolean;
  data: Partial<import('../types/mikrocore').RadiusTenantData> | null;
  error?: string;
}> {
  try {
    const res = await fetchWithTimeout(`${getRadiusTenantCloudBase(tenantUuid)}.json`, {
      method: 'GET',
      cache: 'no-store',
    });
    if (!res.ok) {
      return { ok: false, data: null, error: `HTTP ${res.status}` };
    }
    const raw = (await res.json()) as Partial<import('../types/mikrocore').RadiusTenantData> | null;
    if (!raw || typeof raw !== 'object') {
      return { ok: true, data: null };
    }
    return { ok: true, data: raw };
  } catch (err) {
    return {
      ok: false,
      data: null,
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}

export async function cloudSaveRadiusSection<
  K extends keyof import('../types/mikrocore').RadiusTenantData
>(
  tenantUuid: string,
  section: K,
  value: import('../types/mikrocore').RadiusTenantData[K]
): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetchWithTimeout(
      `${getRadiusTenantCloudBase(tenantUuid)}/${encodeURIComponent(String(section))}.json`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(value),
      }
    );
    return res.ok ? { ok: true } : { ok: false, error: `HTTP ${res.status}` };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}

export async function cloudBatchPatchRadiusCards(
  tenantUuid: string,
  cardsMap: Record<string, import('../types/mikrocore').RadiusCloudCardRecord>,
  chunkSize: number = 4000,
  branchContext?: { parentTenantUuid: string; branchId: string }
): Promise<{
  ok: boolean;
  count: number;
  batches: number;
  elapsedMs: number;
  error?: string;
}> {
  const startedAt = Date.now();
  const entries = Object.entries(cardsMap);
  if (entries.length === 0) {
    return { ok: true, count: 0, batches: 0, elapsedMs: 0 };
  }

  const endpoint = branchContext
    ? `${getRadiusBranchCloudBase(branchContext.parentTenantUuid, branchContext.branchId)}/cards.json`
    : `${getRadiusTenantCloudBase(tenantUuid)}/cards.json`;
  const effectiveChunk = Math.max(100, chunkSize);
  const chunks: Array<Record<string, import('../types/mikrocore').RadiusCloudCardRecord>> = [];

  for (let i = 0; i < entries.length; i += effectiveChunk) {
    chunks.push(Object.fromEntries(entries.slice(i, i + effectiveChunk)));
  }

  try {
    const results = await Promise.all(
      chunks.map(async (chunk) => {
        const res = await fetchWithTimeout(
          endpoint,
          {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(chunk),
          },
          25000
        );
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        return true;
      })
    );

    return {
      ok: results.every(Boolean),
      count: entries.length,
      batches: chunks.length,
      elapsedMs: Date.now() - startedAt,
    };
  } catch (err) {
    return {
      ok: false,
      count: 0,
      batches: chunks.length,
      elapsedMs: Date.now() - startedAt,
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}

// === Tenant-Isolated VPN & WireGuard Credentials (/users/{tenantUuid}) ===

export interface TenantVpnRecord {
  ok: boolean;
  vpnPass?: string;
  vpnClientPass?: string;
  wgPrivateKey?: string;
  wgPublicKey?: string;
  wgServerPublicKey?: string;
  vpnSubnet?: number;
  wgSubnet?: number;
  wgAddress?: string;
  updatedAt?: number;
  error?: string;
}

export function getTenantUserCloudUrl(tenantUuid: string): string {
  const safeTenant = sanitizeFirebasePathKey(sanitizeCliToken(tenantUuid, 'tenant'), 'tenant');
  return `${FIREBASE_RTDB_URL}/users/${encodeURIComponent(safeTenant)}.json`;
}

export async function cloudFetchAllTenantUidsShallow(): Promise<string[]> {
  try {
    const res = await fetchWithTimeout(`${FIREBASE_RTDB_URL}/users.json?shallow=true`, {
      method: 'GET',
      cache: 'no-store',
    });
    if (!res.ok) return [];
    const raw = (await res.json()) as Record<string, unknown> | null;
    if (!raw || typeof raw !== 'object') return [];
    return Object.keys(raw).sort((a, b) => a.localeCompare(b));
  } catch {
    return [];
  }
}

export async function cloudFetchTenantVpnRecord(tenantUuid: string): Promise<TenantVpnRecord> {
  try {
    const res = await fetchWithTimeout(getTenantUserCloudUrl(tenantUuid), {
      method: 'GET',
      cache: 'no-store',
    });
    if (!res.ok) {
      return { ok: false, error: `HTTP ${res.status}` };
    }
    const raw = (await res.json()) as Record<string, unknown> | null;
    if (!raw || typeof raw !== 'object') {
      return { ok: true };
    }
    const vpnPass = typeof raw.vpnPass === 'string' && raw.vpnPass.trim() ? raw.vpnPass.trim() : undefined;
    const vpnClientPass =
      typeof raw.vpnClientPass === 'string' && raw.vpnClientPass.trim()
        ? raw.vpnClientPass.trim()
        : undefined;
    const wgPrivateKey =
      typeof raw.wgPrivateKey === 'string' && raw.wgPrivateKey.trim() ? raw.wgPrivateKey.trim() : undefined;
    const wgPublicKey =
      typeof raw.wgPublicKey === 'string' && raw.wgPublicKey.trim() ? raw.wgPublicKey.trim() : undefined;
    const wgServerPublicKey =
      typeof raw.wgServerPublicKey === 'string' && raw.wgServerPublicKey.trim()
        ? raw.wgServerPublicKey.trim()
        : undefined;
    const vpnSubnet =
      typeof raw.vpnSubnet === 'number' && Number.isFinite(raw.vpnSubnet)
        ? raw.vpnSubnet
        : undefined;
    const wgSubnet =
      typeof raw.wgSubnet === 'number' && Number.isFinite(raw.wgSubnet)
        ? raw.wgSubnet
        : vpnSubnet;
    const wgAddress =
      typeof raw.wgAddress === 'string' && raw.wgAddress.trim() ? raw.wgAddress.trim() : undefined;

    return {
      ok: true,
      vpnPass,
      vpnClientPass,
      wgPrivateKey,
      wgPublicKey,
      wgServerPublicKey,
      vpnSubnet,
      wgSubnet,
      wgAddress,
      updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : undefined,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}

export async function cloudSaveTenantVpnRecord(
  tenantUuid: string,
  payload: {
    vpnPass: string;
    vpnClientPass: string;
    routerUser: string;
    clientUser: string;
    cleanId: string;
    wgPrivateKey?: string;
    wgPublicKey?: string;
    wgServerPublicKey?: string;
    vpnSubnet?: number;
    wgSubnet?: number;
    wgAddress?: string;
  }
): Promise<{ ok: boolean; error?: string }> {
  try {
    const resolvedSubnet = payload.vpnSubnet ?? payload.wgSubnet;
    const bodyPayload: Record<string, unknown> = {
      ...payload,
      ...(resolvedSubnet !== undefined ? { vpnSubnet: resolvedSubnet, wgSubnet: resolvedSubnet } : {}),
      updatedAt: Date.now(),
    };
    Object.keys(bodyPayload).forEach((k) => {
      if (bodyPayload[k] === undefined || bodyPayload[k] === '') {
        delete bodyPayload[k];
      }
    });
    const res = await fetchWithTimeout(getTenantUserCloudUrl(tenantUuid), {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(bodyPayload),
    });
    return res.ok ? { ok: true } : { ok: false, error: `HTTP ${res.status}` };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}

export interface SystemWireGuardConfig {
  serverPublicKey: string;
  endpoint?: string;
  updatedAt?: number;
}

export async function cloudFetchSystemWireGuardConfig(): Promise<{
  ok: boolean;
  config: SystemWireGuardConfig | null;
  error?: string;
}> {
  try {
    const res = await fetchWithTimeout(`${FIREBASE_RTDB_URL}/system_settings/wireguard.json`, {
      method: 'GET',
      cache: 'no-store',
    });
    if (!res.ok) {
      return { ok: false, config: null, error: `HTTP ${res.status}` };
    }
    const raw = (await res.json()) as Record<string, unknown> | null;
    if (!raw || typeof raw !== 'object') {
      return { ok: true, config: null };
    }
    const serverPublicKey =
      typeof raw.serverPublicKey === 'string' ? raw.serverPublicKey.trim() : '';
    const endpoint = typeof raw.endpoint === 'string' && raw.endpoint.trim() ? raw.endpoint.trim() : undefined;
    return {
      ok: true,
      config: {
        serverPublicKey,
        endpoint,
        updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : undefined,
      },
    };
  } catch (err) {
    return {
      ok: false,
      config: null,
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}

export async function cloudSaveTenantWgPublicKey(
  tenantUuid: string,
  wgPublicKey: string
): Promise<{ ok: boolean; error?: string }> {
  const safeTenant = sanitizeFirebasePathKey(sanitizeCliToken(tenantUuid, 'tenant'), 'tenant');
  const trimmed = (wgPublicKey || '').trim();
  if (!trimmed) return { ok: false, error: 'Empty wgPublicKey' };
  try {
    const res = await fetchWithTimeout(
      `${FIREBASE_RTDB_URL}/users/${encodeURIComponent(safeTenant)}/wgPublicKey.json`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(trimmed),
      }
    );
    return res.ok ? { ok: true } : { ok: false, error: `HTTP ${res.status}` };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}

export async function cloudSaveSystemWireGuardConfig(
  serverPublicKey: string,
  endpoint: string = '204.152.220.44:51820'
): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetchWithTimeout(`${FIREBASE_RTDB_URL}/system_settings/wireguard.json`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        serverPublicKey: serverPublicKey.trim(),
        endpoint: endpoint.trim(),
        updatedAt: Date.now(),
      }),
    });
    return res.ok ? { ok: true } : { ok: false, error: `HTTP ${res.status}` };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}

// === Router Serial (NAS-Identifier) Binding & Subscription Auto-Resume ===

function normalizeSerialValue(raw: unknown): string | null {
  if (typeof raw !== 'string' && typeof raw !== 'number') return null;
  const cleaned = sanitizeCliToken(String(raw), '').trim();
  if (!cleaned || cleaned.toLowerCase() === 'none' || cleaned.toLowerCase() === 'null') {
    return null;
  }
  return cleaned;
}

export async function cloudFetchRouterSerial(
  tenantUuid: string,
  routerId: string
): Promise<{ ok: boolean; serialNumber: string | null; error?: string }> {
  try {
    const res = await fetchWithTimeout(`${getRouterCloudBase(tenantUuid, routerId)}/serial.json`, {
      method: 'GET',
      cache: 'no-store',
    });
    if (!res.ok) {
      return { ok: false, serialNumber: null, error: `HTTP ${res.status}` };
    }
    const raw = await res.json();
    const directSerial = normalizeSerialValue(raw);
    if (directSerial) {
      return { ok: true, serialNumber: directSerial };
    }
    const telRes = await cloudFetchRouterTelemetry(tenantUuid, routerId);
    return {
      ok: true,
      serialNumber: telRes.telemetry?.serialNumber ? normalizeSerialValue(telRes.telemetry.serialNumber) : null,
    };
  } catch (err) {
    return {
      ok: false,
      serialNumber: null,
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}

export async function cloudFetchBoundRouterSerial(
  tenantUuid: string
): Promise<{ ok: boolean; boundSerial: string | null; error?: string }> {
  const safeTenant = sanitizeFirebasePathKey(sanitizeCliToken(tenantUuid, 'tenant'), 'tenant');
  try {
    const userRes = await fetchWithTimeout(
      `${FIREBASE_RTDB_URL}/users/${encodeURIComponent(safeTenant)}/bound_router_serial.json`,
      { method: 'GET', cache: 'no-store' }
    );
    if (!userRes.ok) {
      return { ok: false, boundSerial: null, error: `HTTP ${userRes.status}` };
    }
    const userSerial = normalizeSerialValue(await userRes.json());
    if (userSerial) {
      return { ok: true, boundSerial: userSerial };
    }
    const radiusRes = await fetchWithTimeout(
      `${getRadiusTenantCloudBase(safeTenant)}/bound_router_serial.json`,
      { method: 'GET', cache: 'no-store' }
    );
    if (!radiusRes.ok) {
      return { ok: true, boundSerial: null };
    }
    return { ok: true, boundSerial: normalizeSerialValue(await radiusRes.json()) };
  } catch (err) {
    return {
      ok: false,
      boundSerial: null,
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}

/**
 * Binds `bound_router_serial` into /users/{uid}/bound_router_serial and
 * /radius_data/{tenantUuid}/bound_router_serial ONLY if not already bound
 * to a different serial number.
 */
export async function cloudBindRouterSerialIfUnbound(
  tenantUuid: string,
  serialNumber: string
): Promise<{
  ok: boolean;
  conflict?: boolean;
  boundSerial?: string;
  attemptedSerial?: string;
  error?: string;
}> {
  const cleanSerial = normalizeSerialValue(serialNumber);
  if (!cleanSerial) {
    return { ok: false, error: 'Invalid or empty router serial number' };
  }
  const safeTenant = sanitizeFirebasePathKey(sanitizeCliToken(tenantUuid, 'tenant'), 'tenant');

  try {
    const existingRes = await cloudFetchBoundRouterSerial(safeTenant);
    if (!existingRes.ok) {
      return { ok: false, error: existingRes.error || 'Failed to check bound serial' };
    }

    if (
      existingRes.boundSerial &&
      existingRes.boundSerial.toLowerCase() !== cleanSerial.toLowerCase()
    ) {
      return {
        ok: false,
        conflict: true,
        boundSerial: existingRes.boundSerial,
        attemptedSerial: cleanSerial,
      };
    }

    const patchBody = JSON.stringify({
      bound_router_serial: cleanSerial,
      serialUpdatedAt: Date.now(),
    });
    const [uRes, rRes] = await Promise.all([
      fetchWithTimeout(getTenantUserCloudUrl(safeTenant), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: patchBody,
      }),
      fetchWithTimeout(`${getRadiusTenantCloudBase(safeTenant)}.json`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: patchBody,
      }),
    ]);

    if (!uRes.ok || !rRes.ok) {
      return {
        ok: false,
        error: `HTTP ${!uRes.ok ? uRes.status : rRes.status}`,
      };
    }
    return { ok: true, boundSerial: cleanSerial };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}

/**
 * Clears bound_router_serial from both /users/{uid} and /radius_data/{tenantUuid}
 * so the tenant can bind a replacement MikroTik router cleanly.
 */
export async function cloudResetBoundRouterSerial(
  tenantUuid: string
): Promise<{ ok: boolean; error?: string }> {
  const safeTenant = sanitizeFirebasePathKey(sanitizeCliToken(tenantUuid, 'tenant'), 'tenant');
  try {
    const [uRes, rRes] = await Promise.all([
      fetchWithTimeout(
        `${FIREBASE_RTDB_URL}/users/${encodeURIComponent(safeTenant)}/bound_router_serial.json`,
        { method: 'DELETE' }
      ),
      fetchWithTimeout(
        `${getRadiusTenantCloudBase(safeTenant)}/bound_router_serial.json`,
        { method: 'DELETE' }
      ),
    ]);
    if (!uRes.ok || !rRes.ok) {
      return { ok: false, error: `HTTP ${!uRes.ok ? uRes.status : rRes.status}` };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}

export async function cloudFetchAllBoundRouterSerials(): Promise<{
  ok: boolean;
  serialsByTenant: Record<string, string>;
  error?: string;
}> {
  try {
    const res = await fetchWithTimeout(`${FIREBASE_RTDB_URL}/users.json`, {
      method: 'GET',
      cache: 'no-store',
    });
    if (!res.ok) {
      return { ok: false, serialsByTenant: {}, error: `HTTP ${res.status}` };
    }
    const raw = (await res.json()) as Record<string, Record<string, unknown>> | null;
    if (!raw || typeof raw !== 'object') {
      return { ok: true, serialsByTenant: {} };
    }
    const serialsByTenant: Record<string, string> = {};
    for (const [uid, rec] of Object.entries(raw)) {
      if (!rec || typeof rec !== 'object') continue;
      const serial = normalizeSerialValue(rec.bound_router_serial);
      if (serial) {
        serialsByTenant[uid] = serial;
      }
    }
    return { ok: true, serialsByTenant };
  } catch (err) {
    return {
      ok: false,
      serialsByTenant: {},
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}

export function computeSubscriptionDisplayStatus(
  account: Pick<CustomerAccount, 'status' | 'expiryDate'>,
  todayYmd: string = new Date().toISOString().slice(0, 10)
): 'active' | 'expired' | 'suspended' {
  if (account.status === 'suspended') return 'suspended';
  if (account.expiryDate && account.expiryDate < todayYmd) return 'expired';
  return 'active';
}

export function applySubscriptionExtension(
  account: CustomerAccount,
  nextExpiryDate: string,
  todayYmd: string = new Date().toISOString().slice(0, 10)
): CustomerAccount {
  const shouldResume = Boolean(nextExpiryDate && nextExpiryDate >= todayYmd);
  return {
    ...account,
    expiryDate: nextExpiryDate,
    status: shouldResume ? 'active' : account.status,
  };
}

/**
 * Non-destructively updates ONLY subscription metadata on /radius_data/{tenantUuid}
 * and /users/{tenantUuid} so all RADIUS cards, vouchers, plans, and subscribers remain 100% intact.
 */
export async function cloudSyncTenantSubscriptionStatus(
  tenantUuid: string,
  subscriptionStatus: 'active' | 'expired' | 'suspended',
  expiryDate: string
): Promise<{ ok: boolean; error?: string }> {
  const safeTenant = sanitizeFirebasePathKey(sanitizeCliToken(tenantUuid, 'tenant'), 'tenant');
  const body = JSON.stringify({
    subscriptionStatus,
    subscriptionExpiryDate: expiryDate,
    subscriptionUpdatedAt: Date.now(),
  });
  try {
    const [rRes, uRes] = await Promise.all([
      fetchWithTimeout(`${getRadiusTenantCloudBase(safeTenant)}.json`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body,
      }),
      fetchWithTimeout(getTenantUserCloudUrl(safeTenant), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body,
      }),
    ]);
    if (!rRes.ok || !uRes.ok) {
      return { ok: false, error: `HTTP ${!rRes.ok ? rRes.status : uRes.status}` };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}

// === Hardened Admin Security (Salted SHA-256 Credentials & Firebase Rate Limiting) ===

export interface AdminSecurityCredentialsRecord {
  salt: string;
  usernameHash: string;
  passwordHash: string;
  username?: string; // legacy compatibility read-only fallback if externally provisioned
  algorithm: 'SHA-256-salted';
  createdAt: string;
  updatedAt: string;
}

export async function cloudFetchAdminCredentials(): Promise<{
  ok: boolean;
  credentials: AdminSecurityCredentialsRecord | null;
  error?: string;
}> {
  try {
    const res = await fetchWithTimeout(`${FIREBASE_RTDB_URL}/admin_security/credentials.json`, {
      method: 'GET',
      cache: 'no-store',
    });
    if (!res.ok) {
      return { ok: false, credentials: null, error: `HTTP ${res.status}` };
    }
    const raw = (await res.json()) as Partial<AdminSecurityCredentialsRecord> | null;
    if (!raw || typeof raw !== 'object' || !raw.salt || !raw.passwordHash) {
      return { ok: true, credentials: null };
    }
    return {
      ok: true,
      credentials: {
        salt: String(raw.salt),
        usernameHash: raw.usernameHash ? String(raw.usernameHash) : '',
        passwordHash: String(raw.passwordHash),
        ...(typeof raw.username === 'string' && raw.username.trim()
          ? { username: sanitizeInput(raw.username).toLowerCase() }
          : {}),
        algorithm: 'SHA-256-salted',
        createdAt: String(raw.createdAt || ''),
        updatedAt: String(raw.updatedAt || ''),
      },
    };
  } catch (err) {
    return {
      ok: false,
      credentials: null,
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}

export async function verifyAdminCredentialsAgainstRecord(
  creds: AdminSecurityCredentialsRecord,
  usernameRaw: string,
  passwordRaw: string
): Promise<boolean> {
  const cleanUsername = sanitizeInput(usernameRaw).toLowerCase();
  if (!cleanUsername || !passwordRaw) return false;
  const userOk = creds.usernameHash
    ? await verifySaltedSha256(creds.salt, cleanUsername, creds.usernameHash)
    : Boolean(creds.username && constantTimeEqual(cleanUsername, creds.username.toLowerCase()));
  if (!userOk) return false;
  return verifySaltedSha256(creds.salt, passwordRaw, creds.passwordHash);
}

export async function cloudInitializeAdminCredentials(
  usernameRaw: string,
  passwordRaw: string
): Promise<{ ok: boolean; alreadyExists?: boolean; error?: string }> {
  const cleanUsername = sanitizeInput(usernameRaw).toLowerCase();
  if (!cleanUsername || cleanUsername.length < 3 || passwordRaw.length < 8) {
    return { ok: false, error: 'Username (>=3 chars) and password (>=8 chars) are required' };
  }

  const existing = await cloudFetchAdminCredentials();
  if (!existing.ok) {
    return { ok: false, error: existing.error || 'Failed to verify existing credentials' };
  }
  if (existing.credentials) {
    return { ok: false, alreadyExists: true, error: 'Admin credentials already initialized' };
  }

  const salt = generateCryptoSalt(16);
  const [usernameHash, passwordHash] = await Promise.all([
    hashSaltedSha256(salt, cleanUsername),
    hashSaltedSha256(salt, passwordRaw),
  ]);
  const nowIso = new Date().toISOString();
  const payload: AdminSecurityCredentialsRecord = {
    salt,
    usernameHash,
    passwordHash,
    algorithm: 'SHA-256-salted',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  try {
    const res = await fetchWithTimeout(`${FIREBASE_RTDB_URL}/admin_security/credentials.json`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return res.ok ? { ok: true } : { ok: false, error: `HTTP ${res.status}` };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}

export async function cloudUpdateAdminCredentials(params: {
  currentPassword: string;
  newUsername: string;
  newPassword: string;
}): Promise<{
  ok: boolean;
  reason?: 'invalid_current' | 'invalid_input' | 'uninitialized' | 'network';
  updatedUsername?: string;
  error?: string;
}> {
  const cleanNewUser = sanitizeInput(params.newUsername).toLowerCase();
  if (!cleanNewUser || cleanNewUser.length < 3 || !params.newPassword || params.newPassword.length < 8) {
    return { ok: false, reason: 'invalid_input', error: 'Username >=3 and password >=8 required' };
  }

  const currentRes = await cloudFetchAdminCredentials();
  if (!currentRes.ok) {
    return { ok: false, reason: 'network', error: currentRes.error };
  }
  if (!currentRes.credentials) {
    return { ok: false, reason: 'uninitialized', error: 'Admin credentials not initialized' };
  }

  const currentPassOk = await verifySaltedSha256(
    currentRes.credentials.salt,
    params.currentPassword,
    currentRes.credentials.passwordHash
  );
  if (!currentPassOk) {
    return { ok: false, reason: 'invalid_current', error: 'Current password is incorrect' };
  }

  const nextSalt = generateCryptoSalt(16);
  const [nextUsernameHash, nextPasswordHash] = await Promise.all([
    hashSaltedSha256(nextSalt, cleanNewUser),
    hashSaltedSha256(nextSalt, params.newPassword),
  ]);
  const payload: AdminSecurityCredentialsRecord = {
    salt: nextSalt,
    usernameHash: nextUsernameHash,
    passwordHash: nextPasswordHash,
    algorithm: 'SHA-256-salted',
    createdAt: currentRes.credentials.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  try {
    const res = await fetchWithTimeout(`${FIREBASE_RTDB_URL}/admin_security/credentials.json`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return res.ok
      ? { ok: true, updatedUsername: cleanNewUser }
      : { ok: false, reason: 'network', error: `HTTP ${res.status}` };
  } catch (err) {
    return {
      ok: false,
      reason: 'network',
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}

export async function cloudFetchAdminRateLimit(): Promise<{
  ok: boolean;
  state: AdminLockoutState | null;
  error?: string;
}> {
  try {
    const res = await fetchWithTimeout(`${FIREBASE_RTDB_URL}/admin_security/rate_limit.json`, {
      method: 'GET',
      cache: 'no-store',
    });
    if (!res.ok) {
      return { ok: false, state: null, error: `HTTP ${res.status}` };
    }
    const raw = (await res.json()) as Partial<AdminLockoutState> | null;
    if (!raw || typeof raw !== 'object') {
      return { ok: true, state: createEmptyAdminLockoutState() };
    }
    return {
      ok: true,
      state: {
        failedAttempts: Math.max(0, Number(raw.failedAttempts) || 0),
        lockedUntil: typeof raw.lockedUntil === 'number' ? raw.lockedUntil : null,
        lastFailedAt: typeof raw.lastFailedAt === 'number' ? raw.lastFailedAt : null,
        recentFailures: Array.isArray(raw.recentFailures)
          ? raw.recentFailures.filter((n): n is number => typeof n === 'number' && Number.isFinite(n))
          : [],
      },
    };
  } catch (err) {
    return {
      ok: false,
      state: null,
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}

export async function cloudSaveAdminRateLimit(
  state: AdminLockoutState
): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetchWithTimeout(`${FIREBASE_RTDB_URL}/admin_security/rate_limit.json`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        failedAttempts: state.failedAttempts,
        lockedUntil: state.lockedUntil,
        lastFailedAt: state.lastFailedAt,
        recentFailures: state.recentFailures.slice(-20),
        updatedAt: Date.now(),
      }),
    });
    return res.ok ? { ok: true } : { ok: false, error: `HTTP ${res.status}` };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}

export async function cloudLogAdminFailedAttempt(entry: {
  timestamp: number;
  attemptsCount: number;
  lockedUntil: number | null;
}): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetchWithTimeout(`${FIREBASE_RTDB_URL}/admin_security/failed_attempts.json`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        timestamp: entry.timestamp,
        isoTimestamp: new Date(entry.timestamp).toISOString(),
        attemptsCount: entry.attemptsCount,
        lockedUntil: entry.lockedUntil,
      }),
    });
    return res.ok ? { ok: true } : { ok: false, error: `HTTP ${res.status}` };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}

export async function cloudClearAdminRateLimit(): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetchWithTimeout(`${FIREBASE_RTDB_URL}/admin_security/rate_limit.json`, {
      method: 'DELETE',
    });
    return res.ok ? { ok: true } : { ok: false, error: `HTTP ${res.status}` };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}

// === Master Reseller & Sub-Branch RTDB Helpers ===

function getSubResellerEndpoint(usernameLower: string): string {
  const safeKey = sanitizeFirebasePathKey(String(usernameLower || '').toLowerCase(), 'sub_reseller');
  return `${FIREBASE_RTDB_URL}/sub_resellers/${encodeURIComponent(safeKey)}.json`;
}

export function getRadiusBranchCloudBase(parentTenantUuid: string, branchId: string): string {
  const safeParent = sanitizeFirebasePathKey(sanitizeCliToken(parentTenantUuid, 'parent'), 'parent');
  const safeBranch = sanitizeFirebasePathKey(sanitizeCliToken(branchId, 'branch'), 'branch');
  return `${getRadiusTenantCloudBase(safeParent)}/branches/${encodeURIComponent(safeBranch)}`;
}

function mapSubResellerRecord(
  raw: Partial<SubResellerAuthRecord>,
  fallbackUsername: string
): SubResellerAuthRecord | null {
  if (!raw || typeof raw !== 'object' || !raw.passwordHash || !raw.parentTenantUuid || !raw.branchId) {
    return null;
  }
  const allowedModules = sanitizeAllowedModules(raw.allowedModules);
  const modulePermissions = sanitizeModulePermissions(raw.modulePermissions);
  const subModulePermissions = sanitizeSubModulePermissions(raw.subModulePermissions);
  return {
    username: sanitizeInput(String(raw.username || fallbackUsername)).toLowerCase(),
    passwordHash: String(raw.passwordHash),
    parentTenantUuid: sanitizeFirebasePathKey(
      sanitizeCliToken(String(raw.parentTenantUuid), 'parent'),
      'parent'
    ),
    branchId: sanitizeFirebasePathKey(sanitizeCliToken(String(raw.branchId), 'branch'), 'branch'),
    branchName: sanitizeInput(String(raw.branchName || fallbackUsername)),
    status: raw.status === 'paused' ? 'paused' : 'active',
    expiryDate: typeof raw.expiryDate === 'string' && raw.expiryDate ? raw.expiryDate : undefined,
    ...(allowedModules !== undefined ? { allowedModules } : {}),
    ...(modulePermissions !== undefined ? { modulePermissions } : {}),
    ...(subModulePermissions !== undefined ? { subModulePermissions } : {}),
    createdAt: String(raw.createdAt || new Date().toISOString()),
  };
}

export async function cloudFetchSubReseller(usernameLower: string): Promise<{
  ok: boolean;
  subReseller: SubResellerAuthRecord | null;
  error?: string;
}> {
  const clean = sanitizeInput(usernameLower).toLowerCase();
  if (!clean) return { ok: true, subReseller: null };
  try {
    const res = await fetchWithTimeout(getSubResellerEndpoint(clean), {
      method: 'GET',
      cache: 'no-store',
    });
    if (!res.ok) {
      return { ok: false, subReseller: null, error: `HTTP ${res.status}` };
    }
    const raw = (await res.json()) as Partial<SubResellerAuthRecord> | null;
    const direct = raw ? mapSubResellerRecord(raw, clean) : null;
    if (direct && direct.username === clean) {
      return { ok: true, subReseller: direct };
    }
    if (direct && direct.username !== clean) {
      // Sanitized key collision with another username: fallback scan /sub_resellers.json for exact match
      try {
        const allRes = await fetchWithTimeout(`${FIREBASE_RTDB_URL}/sub_resellers.json`, {
          method: 'GET',
          cache: 'no-store',
        });
        if (allRes.ok) {
          const allRaw = (await allRes.json()) as Record<string, Partial<SubResellerAuthRecord>> | null;
          if (allRaw && typeof allRaw === 'object') {
            for (const [k, val] of Object.entries(allRaw)) {
              const candidate = val ? mapSubResellerRecord(val, k) : null;
              if (candidate && candidate.username === clean) {
                return { ok: true, subReseller: candidate };
              }
            }
          }
        }
      } catch {
        // ignore fallback scan failure
      }
    }
    return { ok: true, subReseller: null };
  } catch (err) {
    return {
      ok: false,
      subReseller: null,
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}

export async function cloudPutSubReseller(
  record: SubResellerAuthRecord
): Promise<{ ok: boolean; error?: string }> {
  const cleanUser = sanitizeInput(record.username).toLowerCase();
  const payload: SubResellerAuthRecord = {
    ...record,
    username: cleanUser,
    parentTenantUuid: sanitizeFirebasePathKey(
      sanitizeCliToken(record.parentTenantUuid, 'parent'),
      'parent'
    ),
    branchId: sanitizeFirebasePathKey(sanitizeCliToken(record.branchId, 'branch'), 'branch'),
    branchName: sanitizeInput(record.branchName) || cleanUser,
    status: record.status === 'paused' ? 'paused' : 'active',
  };
  try {
    const res = await fetchWithTimeout(getSubResellerEndpoint(cleanUser), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return res.ok ? { ok: true } : { ok: false, error: `HTTP ${res.status}` };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
  }
}

export async function cloudPatchSubReseller(
  usernameLower: string,
  patch: Partial<SubResellerAuthRecord>
): Promise<{ ok: boolean; error?: string }> {
  const cleanUser = sanitizeInput(usernameLower).toLowerCase();
  try {
    const res = await fetchWithTimeout(getSubResellerEndpoint(cleanUser), {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    return res.ok ? { ok: true } : { ok: false, error: `HTTP ${res.status}` };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
  }
}

function normalizeBranchRecord(raw: Partial<RadiusSubBranch>, fallbackBranchId: string): RadiusSubBranch | null {
  if (!raw || typeof raw !== 'object') return null;
  const branchId = sanitizeCliToken(String(raw.branchId || fallbackBranchId), fallbackBranchId);
  const parentTenantUuid = sanitizeCliToken(String(raw.parentTenantUuid || ''), 'parent');
  const allowedModules = sanitizeAllowedModules(raw.allowedModules);
  const modulePermissions = sanitizeModulePermissions(raw.modulePermissions);
  const subModulePermissions = sanitizeSubModulePermissions(raw.subModulePermissions);
  return {
    branchId,
    parentTenantUuid,
    branchName: sanitizeInput(String(raw.branchName || branchId)),
    username: sanitizeInput(String(raw.username || branchId)).toLowerCase(),
    status: raw.status === 'paused' ? 'paused' : 'active',
    bound_router_serial:
      typeof raw.bound_router_serial === 'string' && raw.bound_router_serial.trim()
        ? raw.bound_router_serial.trim()
        : undefined,
    ...(allowedModules !== undefined ? { allowedModules } : {}),
    ...(modulePermissions !== undefined ? { modulePermissions } : {}),
    ...(subModulePermissions !== undefined ? { subModulePermissions } : {}),
    createdAt: String(raw.createdAt || new Date().toISOString()),
    setup: raw.setup
      ? {
          linked: Boolean(raw.setup.linked),
          linkedRouterId: raw.setup.linkedRouterId,
          linkedAt: raw.setup.linkedAt,
          bruteForceShield: Boolean(raw.setup.bruteForceShield),
          boundRouterSerial: raw.setup.boundRouterSerial,
        }
      : { linked: false, bruteForceShield: false },
    plans: Array.isArray(raw.plans) ? raw.plans : [],
    vouchers: Array.isArray(raw.vouchers) ? raw.vouchers : [],
    subscribers: Array.isArray(raw.subscribers) ? raw.subscribers : [],
    resellers: Array.isArray(raw.resellers) ? raw.resellers : [],
    sessions: Array.isArray(raw.sessions) ? raw.sessions : [],
    cardDesign: raw.cardDesign,
    cards: raw.cards && typeof raw.cards === 'object' && !Array.isArray(raw.cards) ? raw.cards : undefined,
  };
}

export async function cloudFetchAllBranches(parentTenantUuid: string): Promise<{
  ok: boolean;
  branches: RadiusSubBranch[];
  error?: string;
}> {
  try {
    const res = await fetchWithTimeout(`${getRadiusTenantCloudBase(parentTenantUuid)}/branches.json`, {
      method: 'GET',
      cache: 'no-store',
    });
    if (!res.ok) {
      return { ok: false, branches: [], error: `HTTP ${res.status}` };
    }
    const raw = (await res.json()) as Record<string, Partial<RadiusSubBranch>> | null;
    if (!raw || typeof raw !== 'object') {
      return { ok: true, branches: [] };
    }
    const branches: RadiusSubBranch[] = [];
    for (const [key, val] of Object.entries(raw)) {
      const normalized = normalizeBranchRecord(val, key);
      if (normalized) {
        branches.push({
          ...normalized,
          parentTenantUuid: normalized.parentTenantUuid || sanitizeCliToken(parentTenantUuid, 'parent'),
        });
      }
    }
    branches.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    return { ok: true, branches };
  } catch (err) {
    return {
      ok: false,
      branches: [],
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}

export async function cloudFetchBranchData(
  parentTenantUuid: string,
  branchId: string
): Promise<{
  ok: boolean;
  branch: RadiusSubBranch | null;
  error?: string;
}> {
  try {
    const res = await fetchWithTimeout(`${getRadiusBranchCloudBase(parentTenantUuid, branchId)}.json`, {
      method: 'GET',
      cache: 'no-store',
    });
    if (!res.ok) {
      return { ok: false, branch: null, error: `HTTP ${res.status}` };
    }
    const raw = (await res.json()) as Partial<RadiusSubBranch> | null;
    if (!raw || typeof raw !== 'object') {
      return { ok: true, branch: null };
    }
    return { ok: true, branch: normalizeBranchRecord(raw, branchId) };
  } catch (err) {
    return {
      ok: false,
      branch: null,
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}

export async function cloudPutBranch(
  parentTenantUuid: string,
  branch: RadiusSubBranch
): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetchWithTimeout(`${getRadiusBranchCloudBase(parentTenantUuid, branch.branchId)}.json`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(branch),
    });
    return res.ok ? { ok: true } : { ok: false, error: `HTTP ${res.status}` };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
  }
}

export async function cloudPatchBranch(
  parentTenantUuid: string,
  branchId: string,
  patch: Partial<RadiusSubBranch>
): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetchWithTimeout(`${getRadiusBranchCloudBase(parentTenantUuid, branchId)}.json`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    return res.ok ? { ok: true } : { ok: false, error: `HTTP ${res.status}` };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
  }
}

export async function cloudDeleteBranch(
  parentTenantUuid: string,
  branchId: string,
  subResellerUsername?: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    const requests: Promise<Response>[] = [
      fetchWithTimeout(`${getRadiusBranchCloudBase(parentTenantUuid, branchId)}.json`, {
        method: 'DELETE',
      }),
    ];
    const cleanSub = sanitizeInput(String(subResellerUsername || '')).toLowerCase();
    if (cleanSub) {
      requests.push(
        fetchWithTimeout(getSubResellerEndpoint(cleanSub), {
          method: 'DELETE',
        })
      );
    }
    const responses = await Promise.all(requests);
    const failed = responses.find((r) => !r.ok);
    return failed ? { ok: false, error: `HTTP ${failed.status}` } : { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
  }
}

export async function cloudSaveBranchRadiusSection<K extends keyof RadiusTenantData>(
  parentTenantUuid: string,
  branchId: string,
  section: K,
  value: RadiusTenantData[K]
): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetchWithTimeout(
      `${getRadiusBranchCloudBase(parentTenantUuid, branchId)}/${encodeURIComponent(String(section))}.json`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(value),
      }
    );
    return res.ok ? { ok: true } : { ok: false, error: `HTTP ${res.status}` };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
  }
}

export async function cloudFetchBranchBoundRouterSerial(
  parentTenantUuid: string,
  branchId: string
): Promise<{ ok: boolean; boundSerial: string | null; error?: string }> {
  try {
    const res = await fetchWithTimeout(
      `${getRadiusBranchCloudBase(parentTenantUuid, branchId)}/bound_router_serial.json`,
      { method: 'GET', cache: 'no-store' }
    );
    if (!res.ok) {
      return { ok: false, boundSerial: null, error: `HTTP ${res.status}` };
    }
    return { ok: true, boundSerial: normalizeSerialValue(await res.json()) };
  } catch (err) {
    return {
      ok: false,
      boundSerial: null,
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}

export async function cloudBindBranchRouterSerialIfUnbound(
  parentTenantUuid: string,
  branchId: string,
  serialNumber: string
): Promise<{
  ok: boolean;
  conflict?: boolean;
  boundSerial?: string;
  attemptedSerial?: string;
  error?: string;
}> {
  const cleanSerial = normalizeSerialValue(serialNumber);
  if (!cleanSerial) {
    return { ok: false, error: 'Invalid or empty router serial number' };
  }
  try {
    const existingRes = await cloudFetchBranchBoundRouterSerial(parentTenantUuid, branchId);
    if (!existingRes.ok) {
      return { ok: false, error: existingRes.error || 'Failed to check branch serial' };
    }
    if (
      existingRes.boundSerial &&
      existingRes.boundSerial.toLowerCase() !== cleanSerial.toLowerCase()
    ) {
      return {
        ok: false,
        conflict: true,
        boundSerial: existingRes.boundSerial,
        attemptedSerial: cleanSerial,
      };
    }
    const patchBody = JSON.stringify({
      bound_router_serial: cleanSerial,
      serialUpdatedAt: Date.now(),
    });
    const res = await fetchWithTimeout(`${getRadiusBranchCloudBase(parentTenantUuid, branchId)}.json`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: patchBody,
    });
    return res.ok ? { ok: true, boundSerial: cleanSerial } : { ok: false, error: `HTTP ${res.status}` };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
  }
}

export interface BranchLiveRouterStatus {
  online: boolean;
  routerId: string | null;
  serialNumber: string | null;
  board: string | null;
  lastHeartbeatMs: number | null;
}

export async function cloudFetchBranchLiveStatus(
  branchId: string,
  nowMs: number = Date.now()
): Promise<{ ok: boolean; status: BranchLiveRouterStatus; error?: string }> {
  const safeBranch = sanitizeCliToken(branchId, 'branch');
  const empty: BranchLiveRouterStatus = {
    online: false,
    routerId: null,
    serialNumber: null,
    board: null,
    lastHeartbeatMs: null,
  };
  try {
    const res = await fetchWithTimeout(
      `${FIREBASE_RTDB_URL}/routers/${encodeURIComponent(safeBranch)}.json`,
      { method: 'GET', cache: 'no-store' }
    );
    if (!res.ok) {
      return { ok: false, status: empty, error: `HTTP ${res.status}` };
    }
    const raw = (await res.json()) as Record<string, Record<string, unknown>> | null;
    if (!raw || typeof raw !== 'object') {
      return { ok: true, status: empty };
    }

    let best: BranchLiveRouterStatus = empty;
    for (const [routerId, node] of Object.entries(raw)) {
      if (!node || typeof node !== 'object') continue;
      const telemetry =
        node.telemetry && typeof node.telemetry === 'object'
          ? (node.telemetry as Partial<RouterCloudTelemetry> & { serial?: string })
          : null;
      const ts = typeof telemetry?.timestamp === 'number' ? telemetry.timestamp : 0;
      const serialCandidate =
        normalizeSerialValue(node.serial) ||
        normalizeSerialValue(telemetry?.serialNumber) ||
        normalizeSerialValue(telemetry?.serial);
      const boardCandidate =
        typeof telemetry?.board === 'string' && telemetry.board.trim() ? telemetry.board.trim() : null;
      const online = isTelemetryFresh(telemetry, nowMs, 60_000);

      if (
        !best.routerId ||
        (online && !best.online) ||
        ts > (best.lastHeartbeatMs || 0)
      ) {
        best = {
          online,
          routerId,
          serialNumber: serialCandidate,
          board: boardCandidate,
          lastHeartbeatMs: ts || null,
        };
      }
    }
    return { ok: true, status: best };
  } catch (err) {
    return {
      ok: false,
      status: empty,
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}

// === Zero-IP Customer CPE Proxy Helper ===

export const CPE_PROXY_BASE_URL = 'http://204.152.220.44:8080/cpe-proxy';
export const CPE_UI_BASE_URL = 'http://204.152.220.44:8080/cpe-ui';

export function buildCpeProxyUrl(tenantUuid: string, ip: string): string {
  const cleanIp = sanitizeInput(String(ip || '')).trim();
  const cleanTenant = sanitizeCliToken(String(tenantUuid || ''), '');
  if (!cleanIp || !cleanTenant) return '';
  if (!/^(?:\d{1,3}\.){3}\d{1,3}$/.test(cleanIp) && !/^[a-zA-Z0-9._:-]+$/.test(cleanIp)) {
    return '';
  }
  return `${CPE_PROXY_BASE_URL}/${encodeURIComponent(cleanTenant)}/${encodeURIComponent(cleanIp)}`;
}

export function buildCpeUiPortalUrl(
  tenantUuid: string,
  ip: string,
  username?: string
): string {
  const cleanTenant = sanitizeInput(String(tenantUuid || '')).trim();
  const cleanIp = sanitizeInput(String(ip || '')).trim();
  const cleanUser = sanitizeInput(String(username || '')).trim();
  if (!cleanTenant) return '';
  return `${CPE_UI_BASE_URL}?tenant=${encodeURIComponent(cleanTenant)}&ip=${encodeURIComponent(cleanIp)}&user=${encodeURIComponent(cleanUser)}`;
}

export function openCustomerRouterPortal(
  tenantUuid: string,
  ip: string,
  username?: string
): string {
  const url = buildCpeUiPortalUrl(tenantUuid, ip, username);
  if (!url || typeof window === 'undefined') return url;
  const popup = window.open(url, '_blank', 'noopener,noreferrer');
  if (!popup) {
    openUrlInNewTab(url);
  }
  return url;
}

export const CPE_PROXY_SRC_NAT_COMMAND =
  ':if ([/ip dhcp-server option find name="shaban-acs"] = "") do={/ip dhcp-server option add name="shaban-acs" code=43 value="0x011d687474703a2f2f3230342e3135322e3232302e34343a37353437"; /ip dhcp-server network set [find] dhcp-option=shaban-acs}; :if ([/ip firewall nat find comment="Shaban-CPE-Proxy"] = "") do={/ip firewall nat add chain=srcnat src-address=10.200.0.0/16 action=masquerade comment="Shaban-CPE-Proxy" place-before=0}';

export const ACS_AND_CPE_PROXY_ENROLL_COMMAND = CPE_PROXY_SRC_NAT_COMMAND;

export const CPE_PROXY_FIRST_CLICK_WAIT_MS = 2500;

const inFlightCpeProxyNatKeys = new Set<string>();

export function getCpeProxyNatStorageKey(tenantUuid: string, routerId: string): string {
  const safeTenant = sanitizeFirebasePathKey(sanitizeCliToken(tenantUuid, 'tenant'), 'tenant');
  const safeRouter = sanitizeFirebasePathKey(sanitizeCliToken(routerId, 'default'), 'default');
  return `mikrocore_cpe_acs_nat_sent_${safeTenant}_${safeRouter}`;
}

export function hasCpeProxyNatRuleBeenSent(tenantUuid: string, routerId: string): boolean {
  const safeTenant = sanitizeFirebasePathKey(sanitizeCliToken(String(tenantUuid || ''), ''), '');
  const safeRouter = sanitizeFirebasePathKey(sanitizeCliToken(String(routerId || ''), ''), '');
  if (!safeTenant || !safeRouter) return false;
  const storageKey = getCpeProxyNatStorageKey(safeTenant, safeRouter);
  const storage =
    typeof globalThis !== 'undefined' && 'localStorage' in globalThis
      ? globalThis.localStorage
      : null;
  try {
    return Boolean(storage && storage.getItem(storageKey));
  } catch {
    return false;
  }
}

export function openUrlInNewTab(url: string): void {
  if (typeof document === 'undefined' || !url) return;
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.target = '_blank';
  anchor.rel = 'noopener noreferrer';
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
}

export async function ensureCpeProxyNatRuleOnce(
  tenantUuid: string,
  routerId: string,
  options?: {
    waitMs?: number;
    commandSender?: (
      tenantUuid: string,
      routerId: string,
      commandScript: string
    ) => Promise<{ ok: boolean; error?: string }>;
  }
): Promise<{ sent: boolean; skipped?: boolean; waitedMs?: number; ok: boolean; error?: string }> {
  const safeTenant = sanitizeFirebasePathKey(sanitizeCliToken(String(tenantUuid || ''), ''), '');
  const safeRouter = sanitizeFirebasePathKey(sanitizeCliToken(String(routerId || ''), ''), '');
  if (!safeTenant || !safeRouter) {
    return { sent: false, skipped: true, ok: false, error: 'Missing tenantUuid or routerId' };
  }

  const storageKey = getCpeProxyNatStorageKey(safeTenant, safeRouter);
  const storage =
    typeof globalThis !== 'undefined' && 'localStorage' in globalThis
      ? globalThis.localStorage
      : null;

  try {
    if (storage && storage.getItem(storageKey)) {
      return { sent: false, skipped: true, waitedMs: 0, ok: true };
    }
  } catch {
    // Ignore storage access errors in restricted environments
  }

  if (inFlightCpeProxyNatKeys.has(storageKey)) {
    return { sent: false, skipped: true, waitedMs: 0, ok: true };
  }

  const sender = options?.commandSender ?? sendCloudCommand;
  const waitMs =
    typeof options?.waitMs === 'number' && options.waitMs >= 0
      ? options.waitMs
      : CPE_PROXY_FIRST_CLICK_WAIT_MS;

  inFlightCpeProxyNatKeys.add(storageKey);
  try {
    const res = await sender(safeTenant, safeRouter, CPE_PROXY_SRC_NAT_COMMAND);
    if (res.ok) {
      if (storage) {
        try {
          storage.setItem(storageKey, '1');
        } catch {
          // Ignore storage write errors
        }
      }
      if (waitMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, waitMs));
      }
      return { sent: true, waitedMs: waitMs, ok: true };
    }
    return { sent: true, waitedMs: 0, ok: false, error: res.error };
  } finally {
    inFlightCpeProxyNatKeys.delete(storageKey);
  }
}

export async function openCpeProxyRouterTab(params: {
  tenantUuid: string;
  routerId: string;
  proxyUrl: string;
  event?: { preventDefault: () => void };
  onPreparingChange?: (preparing: boolean) => void;
  waitMs?: number;
  commandSender?: (
    tenantUuid: string,
    routerId: string,
    commandScript: string
  ) => Promise<{ ok: boolean; error?: string }>;
}): Promise<{ openedInNewTab: boolean; waitedMs: number }> {
  const {
    tenantUuid,
    routerId,
    proxyUrl,
    event,
    onPreparingChange,
    waitMs = CPE_PROXY_FIRST_CLICK_WAIT_MS,
    commandSender = sendCloudCommand,
  } = params;
  if (!proxyUrl) {
    return { openedInNewTab: false, waitedMs: 0 };
  }
  if (hasCpeProxyNatRuleBeenSent(tenantUuid, routerId)) {
    return { openedInNewTab: true, waitedMs: 0 };
  }

  event?.preventDefault();
  onPreparingChange?.(true);
  try {
    const res = await ensureCpeProxyNatRuleOnce(tenantUuid, routerId, {
      waitMs,
      commandSender,
    });
    openUrlInNewTab(proxyUrl);
    return { openedInNewTab: true, waitedMs: res.waitedMs || 0 };
  } finally {
    onPreparingChange?.(false);
  }
}

// === Enterprise FTTH & OLT Pro (/ftth_data/{tenantUuid}) ===

export function getFtthTenantCloudBase(tenantUuid: string): string {
  const safeTenant = sanitizeFirebasePathKey(sanitizeCliToken(tenantUuid, 'tenant'), 'tenant');
  return `${FIREBASE_RTDB_URL}/ftth_data/${encodeURIComponent(safeTenant)}`;
}

export async function cloudFetchFtthData(tenantUuid: string): Promise<{
  ok: boolean;
  data: import('../types/mikrocore').FtthTenantData;
  error?: string;
}> {
  const empty: import('../types/mikrocore').FtthTenantData = {
    olts: {},
    pon_ports: {},
    discovered_onts: {},
    subscribers: {},
    fat_boxes: {},
    field_tickets: {},
  };
  try {
    const res = await fetchWithTimeout(`${getFtthTenantCloudBase(tenantUuid)}.json`, {
      method: 'GET',
      cache: 'no-store',
    });
    if (!res.ok) {
      return { ok: false, data: empty, error: `HTTP ${res.status}` };
    }
    const raw = (await res.json()) as Partial<import('../types/mikrocore').FtthTenantData> | null;
    if (!raw || typeof raw !== 'object') {
      return { ok: true, data: empty };
    }
    return {
      ok: true,
      data: {
        olts: raw.olts && typeof raw.olts === 'object' ? raw.olts : {},
        pon_ports: raw.pon_ports && typeof raw.pon_ports === 'object' ? raw.pon_ports : {},
        discovered_onts:
          raw.discovered_onts && typeof raw.discovered_onts === 'object' ? raw.discovered_onts : {},
        subscribers: raw.subscribers && typeof raw.subscribers === 'object' ? raw.subscribers : {},
        fat_boxes: raw.fat_boxes && typeof raw.fat_boxes === 'object' ? raw.fat_boxes : {},
        field_tickets:
          raw.field_tickets && typeof raw.field_tickets === 'object' ? raw.field_tickets : {},
      },
    };
  } catch (err) {
    return {
      ok: false,
      data: empty,
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}

export async function cloudPutFtthItem<
  K extends keyof import('../types/mikrocore').FtthTenantData
>(
  tenantUuid: string,
  section: K,
  itemId: string,
  item: import('../types/mikrocore').FtthTenantData[K][string]
): Promise<{ ok: boolean; error?: string }> {
  const safeId = sanitizeFirebasePathKey(sanitizeCliToken(itemId, 'item'), 'item');
  try {
    const res = await fetchWithTimeout(
      `${getFtthTenantCloudBase(tenantUuid)}/${encodeURIComponent(String(section))}/${encodeURIComponent(safeId)}.json`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(item),
      }
    );
    return res.ok ? { ok: true } : { ok: false, error: `HTTP ${res.status}` };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
  }
}

export async function cloudDeleteFtthItem(
  tenantUuid: string,
  section: keyof import('../types/mikrocore').FtthTenantData,
  itemId: string
): Promise<{ ok: boolean; error?: string }> {
  const safeId = sanitizeFirebasePathKey(sanitizeCliToken(itemId, 'item'), 'item');
  try {
    const res = await fetchWithTimeout(
      `${getFtthTenantCloudBase(tenantUuid)}/${encodeURIComponent(String(section))}/${encodeURIComponent(safeId)}.json`,
      { method: 'DELETE' }
    );
    return res.ok ? { ok: true } : { ok: false, error: `HTTP ${res.status}` };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
  }
}

export async function cloudSendFtthOltCommand(
  tenantUuid: string,
  command: import('../types/mikrocore').FtthOltCommand
): Promise<{ ok: boolean; error?: string }> {
  const safeCmdId = sanitizeFirebasePathKey(sanitizeCliToken(command.id, 'cmd'), 'cmd');
  try {
    const res = await fetchWithTimeout(
      `${getFtthTenantCloudBase(tenantUuid)}/olt_commands/${encodeURIComponent(safeCmdId)}.json`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(command),
      }
    );
    return res.ok ? { ok: true } : { ok: false, error: `HTTP ${res.status}` };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
  }
}

// === Global Free AI Key Config (/system_settings/ai_config) ===

export const DEFAULT_SYSTEM_AI_CONFIG: import('../types/mikrocore').SystemAiConfig = {
  provider: 'gemini',
  apiKey: '',
  model: 'gemini-2.5-flash',
  enabled: true,
};

export async function cloudFetchSystemAiConfig(): Promise<{
  ok: boolean;
  config: import('../types/mikrocore').SystemAiConfig;
  error?: string;
}> {
  try {
    const res = await fetchWithTimeout(`${FIREBASE_RTDB_URL}/system_settings/ai_config.json`, {
      method: 'GET',
      cache: 'no-store',
    });
    if (!res.ok) {
      return { ok: false, config: { ...DEFAULT_SYSTEM_AI_CONFIG }, error: `HTTP ${res.status}` };
    }
    const raw = (await res.json()) as Partial<import('../types/mikrocore').SystemAiConfig> | null;
    if (!raw || typeof raw !== 'object') {
      return { ok: true, config: { ...DEFAULT_SYSTEM_AI_CONFIG } };
    }
    const provider = raw.provider === 'groq' ? 'groq' : 'gemini';
    const defaultModel = provider === 'groq' ? 'llama-3.3-70b-versatile' : 'gemini-2.5-flash';
    return {
      ok: true,
      config: {
        provider,
        apiKey: String(raw.apiKey || '').trim(),
        model: String(raw.model || defaultModel).trim() || defaultModel,
        enabled: raw.enabled !== false,
        updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : undefined,
      },
    };
  } catch (err) {
    return {
      ok: false,
      config: { ...DEFAULT_SYSTEM_AI_CONFIG },
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}

export async function cloudSaveSystemAiConfig(
  config: import('../types/mikrocore').SystemAiConfig
): Promise<{
  ok: boolean;
  config: import('../types/mikrocore').SystemAiConfig;
  error?: string;
}> {
  const provider = config.provider === 'groq' ? 'groq' : 'gemini';
  const defaultModel = provider === 'groq' ? 'llama-3.3-70b-versatile' : 'gemini-2.5-flash';
  const payload: import('../types/mikrocore').SystemAiConfig = {
    provider,
    apiKey: String(config.apiKey || '').trim(),
    model: sanitizeInput(String(config.model || defaultModel)).trim() || defaultModel,
    enabled: config.enabled !== false,
    updatedAt: Date.now(),
  };
  try {
    const res = await fetchWithTimeout(`${FIREBASE_RTDB_URL}/system_settings/ai_config.json`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return res.ok
      ? { ok: true, config: payload }
      : { ok: false, config: payload, error: `HTTP ${res.status}` };
  } catch (err) {
    return {
      ok: false,
      config: payload,
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}









