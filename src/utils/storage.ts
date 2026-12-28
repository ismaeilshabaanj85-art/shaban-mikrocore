import {
  AuditLogEntry,
  BackupVaultItem,
  CaptivePortalConfig,
  CpeDevice,
  CustomerAccount,
  ExchangeRates,
  FinanceTransaction,
  GeneratedVoucher,
  PppoeSubscriber,
  RbacPermissionsMap,
  ResellerAccount,
  RouterProfile,
  SessionUser,
  SpeedProfile,
  SubscriptionSettings,
  TelegramBotConfig,
  TowerNode,
} from '../types/mikrocore';
import {
  ADMIN_INACTIVITY_TIMEOUT_MS,
  AdminLockoutState,
  LockoutState,
  constantTimeEqual,
  createEmptyAdminLockoutState,
  generateCryptoSalt,
  generateUUID,
  getTenantStorageKey,
  hmacSha256Sync,
  isAdminSessionExpired,
  sanitizeInput,
  sha256Hex,
  signHmacSha256WebCrypto,
  stripDangerousKeys,
  verifyHmacSha256WebCrypto,
} from './security';
import {
  cloudFetchAdminCredentials,
  cloudFetchBranchData,
  cloudFetchSubReseller,
  cloudFetchTenant,
  cloudFetchTenantAllowedModules,
  validateTenantLoginState,
  verifyAdminCredentialsAgainstRecord,
} from './firebaseCloud';
import { intersectHierarchicalModulePermissions } from './rbac';

const CUSTOMERS_KEY = 'mikrocore_sys_customers_v1';
const AUDIT_KEY = 'mikrocore_sys_audit_v1';
const LOCKOUT_KEY = 'mikrocore_sys_lockout_v1';
const ADMIN_LOCKOUT_KEY = 'mikrocore_admin_lockout_v1';
const ADMIN_ACTIVITY_KEY = 'mikrocore_admin_last_activity_v1';
const SESSION_KEY = 'mikrocore_sys_session_v1';
const SESSION_KEY_MAT = 'mikrocore_sys_session_k_v1';
const SESSION_INTEGRITY_DOMAIN = 'ShabanMikroCore::SessionIntegrity::v2';
const SUBSCRIPTION_SETTINGS_KEY = 'mikrocore_sys_subscription_settings_v1';

interface SignedSessionEnvelope {
  v: 2;
  payload: SessionUser;
  nonce: string;
  sig: string;
  hmacSig?: string;
}

function getSessionSecretKey(createIfMissing: boolean): string | null {
  try {
    const existing = localStorage.getItem(SESSION_KEY_MAT);
    if (existing && existing.length >= 16) return existing;
    if (!createIfMissing) return null;
    const generated = generateCryptoSalt(24);
    localStorage.setItem(SESSION_KEY_MAT, generated);
    return generated;
  } catch {
    return createIfMissing ? generateCryptoSalt(24) : null;
  }
}

function buildCanonicalSessionPayload(session: SessionUser): string {
  const sortedAllowed = Array.isArray(session.allowedModules)
    ? [...session.allowedModules].sort()
    : null;
  const permsSorted =
    session.modulePermissions && typeof session.modulePermissions === 'object'
      ? Object.keys(session.modulePermissions)
          .sort()
          .reduce<Record<string, string>>((acc, key) => {
            acc[key] = String((session.modulePermissions as Record<string, unknown>)[key] ?? '');
            return acc;
          }, {})
      : null;

  return JSON.stringify({
    role: session.role,
    username: session.username,
    tenantUuid: session.tenantUuid,
    accountType: session.accountType ?? null,
    branchId: session.branchId ?? null,
    parentTenantUuid: session.parentTenantUuid ?? null,
    expiryDate: session.expiryDate ?? null,
    maxRouters: session.maxRouters ?? 0,
    allowedModules: sortedAllowed,
    modulePermissions: permsSorted,
  });
}

function computeSessionSigningMaterial(keyMat: string, nonce: string): string {
  return `${SESSION_INTEGRITY_DOMAIN}:${keyMat}:${nonce}`;
}

function isPlainRecord(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

function isValidRecordArray(val: unknown): val is Record<string, unknown>[] {
  return Array.isArray(val) && val.every((item) => isPlainRecord(item));
}

function safeParse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return stripDangerousKeys(JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

export function loadSubscriptionSettings(): SubscriptionSettings {
  const saved = safeParse<Partial<SubscriptionSettings>>(
    localStorage.getItem(SUBSCRIPTION_SETTINGS_KEY),
    {}
  );
  return {
    monthlyPriceUsd:
      typeof saved.monthlyPriceUsd === 'number' && saved.monthlyPriceUsd > 0
        ? saved.monthlyPriceUsd
        : 30,
    whatsappNumber:
      typeof saved.whatsappNumber === 'string' && saved.whatsappNumber.trim().length > 0
        ? saved.whatsappNumber.replace(/[^\d]/g, '') || '963945597617'
        : '963945597617',
  };
}

export function saveSubscriptionSettings(settings: SubscriptionSettings): SubscriptionSettings {
  const clean: SubscriptionSettings = {
    monthlyPriceUsd: Math.max(1, Number(settings.monthlyPriceUsd) || 30),
    whatsappNumber: settings.whatsappNumber.replace(/[^\d]/g, '') || '963945597617',
  };
  localStorage.setItem(SUBSCRIPTION_SETTINGS_KEY, JSON.stringify(clean));
  return clean;
}

export function loadCustomers(): CustomerAccount[] {
  return safeParse<CustomerAccount[]>(localStorage.getItem(CUSTOMERS_KEY), []);
}

export function saveCustomers(customers: CustomerAccount[]): void {
  localStorage.setItem(CUSTOMERS_KEY, JSON.stringify(customers));
}

export function loadAuditLogs(): AuditLogEntry[] {
  return safeParse<AuditLogEntry[]>(localStorage.getItem(AUDIT_KEY), []);
}

export function appendAuditLog(entry: Omit<AuditLogEntry, 'id' | 'timestamp'>): AuditLogEntry[] {
  const logs = loadAuditLogs();
  const next: AuditLogEntry = {
    id: generateUUID(),
    timestamp: new Date().toISOString(),
    actor: sanitizeInput(entry.actor),
    tenantUuid: sanitizeInput(entry.tenantUuid),
    action: sanitizeInput(entry.action),
    severity: entry.severity,
    details: sanitizeInput(entry.details),
  };
  const updated = [next, ...logs].slice(0, 250);
  localStorage.setItem(AUDIT_KEY, JSON.stringify(updated));
  return updated;
}

export function loadLockoutState(): LockoutState {
  return safeParse<LockoutState>(localStorage.getItem(LOCKOUT_KEY), {
    failedAttempts: 0,
    lockedUntil: null,
  });
}

export function saveLockoutState(state: LockoutState): void {
  localStorage.setItem(LOCKOUT_KEY, JSON.stringify(state));
}

export function clearLockoutState(): void {
  localStorage.removeItem(LOCKOUT_KEY);
}

export function loadAdminLockoutState(): AdminLockoutState {
  return safeParse<AdminLockoutState>(
    localStorage.getItem(ADMIN_LOCKOUT_KEY),
    createEmptyAdminLockoutState()
  );
}

export function saveAdminLockoutState(state: AdminLockoutState): void {
  localStorage.setItem(ADMIN_LOCKOUT_KEY, JSON.stringify(state));
}

export function clearAdminLockoutState(): void {
  localStorage.removeItem(ADMIN_LOCKOUT_KEY);
}

export function loadAdminLastActivity(): number | null {
  const raw = localStorage.getItem(ADMIN_ACTIVITY_KEY);
  if (!raw) return null;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export function saveAdminLastActivity(tsMs: number = Date.now()): void {
  localStorage.setItem(ADMIN_ACTIVITY_KEY, String(tsMs));
}

export function clearAdminLastActivity(): void {
  localStorage.removeItem(ADMIN_ACTIVITY_KEY);
}

function clearTamperedSession(): void {
  try {
    localStorage.removeItem(SESSION_KEY);
    localStorage.removeItem(SESSION_KEY_MAT);
    clearAdminLastActivity();
  } catch {
    // ignore storage errors
  }
}

export function loadSession(): SessionUser | null {
  const envelope = safeParse<Partial<SignedSessionEnvelope> | null>(
    localStorage.getItem(SESSION_KEY),
    null
  );
  if (
    !envelope ||
    envelope.v !== 2 ||
    !isPlainRecord(envelope.payload) ||
    typeof envelope.sig !== 'string' ||
    typeof envelope.nonce !== 'string' ||
    !envelope.nonce
  ) {
    if (localStorage.getItem(SESSION_KEY)) {
      clearTamperedSession();
    }
    return null;
  }

  const keyMat = getSessionSecretKey(false);
  if (!keyMat) {
    clearTamperedSession();
    return null;
  }

  const session = envelope.payload as unknown as SessionUser;
  if (
    (session.role !== 'superadmin' && session.role !== 'customer') ||
    typeof session.tenantUuid !== 'string' ||
    !session.tenantUuid ||
    typeof session.username !== 'string' ||
    !session.username
  ) {
    clearTamperedSession();
    return null;
  }

  const signingKey = computeSessionSigningMaterial(keyMat, envelope.nonce);
  const canonical = buildCanonicalSessionPayload(session);
  const expectedSig = hmacSha256Sync(signingKey, canonical);
  if (!constantTimeEqual(expectedSig, envelope.sig)) {
    clearTamperedSession();
    return null;
  }

  if (session.role === 'superadmin') {
    const lastActivity = loadAdminLastActivity() ?? session.lastActivityAt;
    if (isAdminSessionExpired(lastActivity, Date.now(), ADMIN_INACTIVITY_TIMEOUT_MS)) {
      clearTamperedSession();
      return null;
    }
    return session;
  }

  const today = new Date().toISOString().slice(0, 10);
  if (session.accountType === 'sub_reseller' && session.branchId && session.parentTenantUuid) {
    if (session.expiryDate && session.expiryDate < today) {
      clearTamperedSession();
      return null;
    }
    try {
      const cachedStatus = localStorage.getItem(
        getTenantStorageKey(session.branchId, 'branch_status')
      );
      if (cachedStatus === 'paused') {
        clearTamperedSession();
        return null;
      }
    } catch {
      // ignore storage errors
    }
    return session;
  }

  const customers = loadCustomers();
  const found = customers.find(
    (c) =>
      c.username.toLowerCase() === session.username.toLowerCase() &&
      c.tenantUuid === session.tenantUuid
  );
  if (!found || found.status !== 'active') {
    clearTamperedSession();
    return null;
  }
  if (found.expiryDate && found.expiryDate < today) {
    clearTamperedSession();
    return null;
  }
  return session;
}

/**
 * Verifies the persisted session envelope synchronously and via Web Crypto HMAC-SHA256.
 * Immediately clears storage and returns false if any field was tampered with.
 */
export async function verifyStoredSessionIntegrity(): Promise<boolean> {
  const raw = localStorage.getItem(SESSION_KEY);
  if (!raw) return false;
  const envelope = safeParse<Partial<SignedSessionEnvelope> | null>(raw, null);
  if (
    !envelope ||
    envelope.v !== 2 ||
    !isPlainRecord(envelope.payload) ||
    typeof envelope.sig !== 'string' ||
    typeof envelope.nonce !== 'string' ||
    !envelope.nonce
  ) {
    clearTamperedSession();
    return false;
  }
  const keyMat = getSessionSecretKey(false);
  if (!keyMat) {
    clearTamperedSession();
    return false;
  }
  const signingKey = computeSessionSigningMaterial(keyMat, envelope.nonce);
  const canonical = buildCanonicalSessionPayload(envelope.payload as unknown as SessionUser);
  const syncExpected = hmacSha256Sync(signingKey, canonical);
  if (!constantTimeEqual(syncExpected, envelope.sig)) {
    clearTamperedSession();
    return false;
  }
  if (typeof envelope.hmacSig === 'string' && envelope.hmacSig.length > 0) {
    const webCryptoValid = await verifyHmacSha256WebCrypto(
      signingKey,
      canonical,
      envelope.hmacSig
    );
    if (!webCryptoValid) {
      clearTamperedSession();
      return false;
    }
  }
  return true;
}

/**
 * Re-verifies sub-reseller paused/expiry status against Firebase on reload.
 */
export async function reverifySubResellerSessionStatus(
  session: SessionUser
): Promise<{ active: boolean; reason?: 'paused' | 'expired' }> {
  if (session.accountType !== 'sub_reseller' || !session.branchId || !session.parentTenantUuid) {
    return { active: true };
  }
  const today = new Date().toISOString().slice(0, 10);
  if (session.expiryDate && session.expiryDate < today) {
    clearTamperedSession();
    return { active: false, reason: 'expired' };
  }
  try {
    const [subRes, branchRes] = await Promise.all([
      cloudFetchSubReseller(session.username),
      cloudFetchBranchData(session.parentTenantUuid, session.branchId),
    ]);
    const isPaused =
      (subRes.ok && subRes.subReseller?.status === 'paused') ||
      (branchRes.ok && branchRes.branch?.status === 'paused');
    if (isPaused) {
      try {
        localStorage.setItem(getTenantStorageKey(session.branchId, 'branch_status'), 'paused');
      } catch {
        // ignore
      }
      clearTamperedSession();
      return { active: false, reason: 'paused' };
    }
    const latestExpiry =
      (subRes.ok && subRes.subReseller?.expiryDate) ||
      session.expiryDate;
    if (latestExpiry && latestExpiry < today) {
      clearTamperedSession();
      return { active: false, reason: 'expired' };
    }
    if (subRes.ok || branchRes.ok) {
      try {
        localStorage.setItem(getTenantStorageKey(session.branchId, 'branch_status'), 'active');
      } catch {
        // ignore
      }
    }
  } catch {
    // Allow offline continuation when cloud is unreachable
  }
  return { active: true };
}

export function saveSession(user: SessionUser | null): void {
  if (!user) {
    clearTamperedSession();
    return;
  }
  const enriched: SessionUser =
    user.role === 'superadmin' ? { ...user, lastActivityAt: Date.now() } : { ...user };
  if (enriched.role === 'superadmin' && enriched.lastActivityAt) {
    saveAdminLastActivity(enriched.lastActivityAt);
  }
  if (
    enriched.accountType === 'sub_reseller' &&
    enriched.branchId
  ) {
    try {
      localStorage.setItem(getTenantStorageKey(enriched.branchId, 'branch_status'), 'active');
    } catch {
      // ignore
    }
  }

  const keyMat = getSessionSecretKey(true) || generateCryptoSalt(24);
  const nonce = generateCryptoSalt(16);
  const signingKey = computeSessionSigningMaterial(keyMat, nonce);
  const canonical = buildCanonicalSessionPayload(enriched);
  const sig = hmacSha256Sync(signingKey, canonical);
  const envelope: SignedSessionEnvelope = {
    v: 2,
    payload: enriched,
    nonce,
    sig,
  };
  localStorage.setItem(SESSION_KEY, JSON.stringify(envelope));

  // Attach real Web Crypto HMAC-SHA256 digest asynchronously without blocking sync callers
  void signHmacSha256WebCrypto(signingKey, canonical)
    .then((hmacSig) => {
      try {
        const current = safeParse<Partial<SignedSessionEnvelope> | null>(
          localStorage.getItem(SESSION_KEY),
          null
        );
        if (!current || current.v !== 2 || current.nonce !== nonce) return;
        localStorage.setItem(
          SESSION_KEY,
          JSON.stringify({ ...current, hmacSig })
        );
      } catch {
        // ignore storage errors
      }
    })
    .catch(() => {
      // Keep sync HMAC signature if SubtleCrypto is unavailable
    });
}

export type AuthResult =
  | { ok: true; user: SessionUser }
  | {
      ok: false;
      reason: 'invalid' | 'suspended' | 'expired' | 'branch_paused' | 'admin_unconfigured' | 'network';
    };

export async function authenticateUser(
  usernameRaw: string,
  passwordRaw: string,
  isSuperAdminMode: boolean
): Promise<AuthResult> {
  const username = sanitizeInput(usernameRaw).toLowerCase();

  if (isSuperAdminMode) {
    const credsRes = await cloudFetchAdminCredentials();
    if (!credsRes.ok) {
      return { ok: false, reason: 'network' };
    }
    if (!credsRes.credentials) {
      return { ok: false, reason: 'admin_unconfigured' };
    }

    const verified = await verifyAdminCredentialsAgainstRecord(
      credsRes.credentials,
      username,
      passwordRaw
    );
    if (verified) {
      const now = Date.now();
      const adminUser: SessionUser = {
        role: 'superadmin',
        username,
        displayName: 'Super Admin',
        tenantUuid: '00000000-0000-4000-8000-000000000001',
        maxRouters: 999,
        lastActivityAt: now,
      };
      appendAuditLog({
        actor: username,
        tenantUuid: adminUser.tenantUuid,
        action: 'SUPER_ADMIN_LOGIN',
        severity: 'info',
        details: `Super Admin authenticated via salted SHA-256 at ${new Date(now).toISOString()}`,
      });
      return { ok: true, user: adminUser };
    }
    appendAuditLog({
      actor: username || 'unknown',
      tenantUuid: 'system',
      action: 'FAILED_ADMIN_LOGIN',
      severity: 'critical',
      details: `Invalid Admin login attempt at ${new Date().toISOString()}`,
    });
    return { ok: false, reason: 'invalid' };
  }

  const passwordHash = await sha256Hex(passwordRaw);

  const localCustomers = loadCustomers();
  const cloudRes = await cloudFetchTenant(username);

  let account: CustomerAccount | null = null;
  if (cloudRes.ok) {
    if (!cloudRes.tenant) {
      const pruned = localCustomers.filter((c) => c.username.toLowerCase() !== username);
      if (pruned.length !== localCustomers.length) {
        saveCustomers(pruned);
      }

      // Check whether username belongs to a Master Reseller Sub-Branch (/sub_resellers/{username})
      const subRes = await cloudFetchSubReseller(username);
      if (subRes.ok && subRes.subReseller) {
        const sub = subRes.subReseller;
        if (!constantTimeEqual(passwordHash, sub.passwordHash)) {
          appendAuditLog({
            actor: sub.username,
            tenantUuid: sub.branchId,
            action: 'SUB_RESELLER_BAD_PASS',
            severity: 'warning',
            details: 'Incorrect password entered for sub-reseller account',
          });
          return { ok: false, reason: 'invalid' };
        }
        let branchPaused = sub.status === 'paused';
        let branchAllowedModules: string[] | undefined = undefined;
        let branchModulePermissions: RbacPermissionsMap | undefined = undefined;
        let parentAllowedModules: string[] | undefined = undefined;
        let parentModulePermissions: RbacPermissionsMap | undefined = undefined;
        if (!branchPaused) {
          const [branchRes, parentModRes] = await Promise.all([
            cloudFetchBranchData(sub.parentTenantUuid, sub.branchId),
            cloudFetchTenantAllowedModules(sub.parentTenantUuid),
          ]);
          if (branchRes.ok && branchRes.branch) {
            if (branchRes.branch.status === 'paused') {
              branchPaused = true;
            }
            branchAllowedModules = branchRes.branch.allowedModules;
            branchModulePermissions = branchRes.branch.modulePermissions;
          }
          if (parentModRes.ok) {
            parentAllowedModules = parentModRes.allowedModules;
            parentModulePermissions = parentModRes.modulePermissions;
          }
        }
        if (branchPaused) {
          appendAuditLog({
            actor: sub.username,
            tenantUuid: sub.branchId,
            action: 'SUB_RESELLER_BLOCKED_PAUSED',
            severity: 'warning',
            details: `Paused branch ${sub.branchName} attempted login`,
          });
          return { ok: false, reason: 'branch_paused' };
        }
        const todayYmd = new Date().toISOString().slice(0, 10);
        if (sub.expiryDate && sub.expiryDate < todayYmd) {
          return { ok: false, reason: 'expired' };
        }
        appendAuditLog({
          actor: sub.username,
          tenantUuid: sub.branchId,
          action: 'SUB_RESELLER_LOGIN',
          severity: 'info',
          details: `Sub-reseller branch ${sub.branchName} signed in under parent ${sub.parentTenantUuid}`,
        });
        const rawChildModules =
          sub.allowedModules !== undefined ? sub.allowedModules : branchAllowedModules;
        const rawChildPerms =
          sub.modulePermissions !== undefined ? sub.modulePermissions : branchModulePermissions;
        const resolved = intersectHierarchicalModulePermissions({
          parentAllowedModules,
          parentModulePermissions,
          childAllowedModules: rawChildModules,
          childModulePermissions: rawChildPerms,
        });
        return {
          ok: true,
          user: {
            role: 'customer',
            accountType: 'sub_reseller',
            username: sub.username,
            displayName: sub.branchName,
            tenantUuid: sub.branchId,
            parentTenantUuid: sub.parentTenantUuid,
            branchId: sub.branchId,
            branchName: sub.branchName,
            maxRouters: 5,
            expiryDate: sub.expiryDate,
            ...(resolved.allowedModules !== undefined
              ? { allowedModules: resolved.allowedModules }
              : {}),
            ...(resolved.modulePermissions !== undefined
              ? { modulePermissions: resolved.modulePermissions }
              : {}),
          },
        };
      }

      appendAuditLog({
        actor: username || 'unknown',
        tenantUuid: 'system',
        action: 'FAILED_LOGIN',
        severity: 'warning',
        details: 'Unknown username attempted cloud login',
      });
      return { ok: false, reason: 'invalid' };
    }
    account = cloudRes.tenant;
  } else {
    account = localCustomers.find((c) => c.username.toLowerCase() === username) || null;
    if (!account) {
      appendAuditLog({
        actor: username || 'unknown',
        tenantUuid: 'system',
        action: 'FAILED_LOGIN',
        severity: 'warning',
        details: 'Unknown username attempted login',
      });
      return { ok: false, reason: 'invalid' };
    }
  }

  const upsertLocalCustomer = (entry: CustomerAccount) => {
    const idx = localCustomers.findIndex(
      (c) => c.username.toLowerCase() === entry.username.toLowerCase()
    );
    const nextList = [...localCustomers];
    if (idx === -1) {
      nextList.unshift(entry);
    } else {
      nextList[idx] = entry;
    }
    saveCustomers(nextList);
  };

  const validation = validateTenantLoginState(account, passwordHash);
  if (!validation.ok) {
    if (validation.reason === 'invalid') {
      appendAuditLog({
        actor: account.username,
        tenantUuid: account.tenantUuid,
        action: 'FAILED_LOGIN_BAD_PASS',
        severity: 'warning',
        details: 'Incorrect password entered',
      });
      return { ok: false, reason: 'invalid' };
    }
    if (cloudRes.ok) {
      upsertLocalCustomer(account);
    }
    if (validation.reason === 'suspended') {
      appendAuditLog({
        actor: account.username,
        tenantUuid: account.tenantUuid,
        action: 'LOGIN_BLOCKED_SUSPENDED',
        severity: 'warning',
        details: 'Suspended account attempted access',
      });
      return { ok: false, reason: 'suspended' };
    }
    appendAuditLog({
      actor: account.username,
      tenantUuid: account.tenantUuid,
      action: 'LOGIN_BLOCKED_EXPIRED',
      severity: 'warning',
      details: `Subscription expired on ${account.expiryDate}`,
    });
    return { ok: false, reason: 'expired' };
  }

  const syncedAccount: CustomerAccount = {
    ...account,
    lastLoginAt: new Date().toISOString(),
  };
  upsertLocalCustomer(syncedAccount);

  appendAuditLog({
    actor: syncedAccount.username,
    tenantUuid: syncedAccount.tenantUuid,
    action: 'TENANT_LOGIN',
    severity: 'info',
    details: `Tenant ${syncedAccount.customerName} signed in (${cloudRes.ok ? 'cloud' : 'offline cache'})`,
  });

  return {
    ok: true,
    user: {
      role: 'customer',
      accountType: syncedAccount.accountType === 'reseller' ? 'reseller' : 'standard',
      username: syncedAccount.username,
      displayName: syncedAccount.customerName,
      tenantUuid: syncedAccount.tenantUuid,
      maxRouters: syncedAccount.maxRouters,
      expiryDate: syncedAccount.expiryDate,
      ...(syncedAccount.allowedModules !== undefined
        ? { allowedModules: syncedAccount.allowedModules }
        : {}),
      ...(syncedAccount.modulePermissions !== undefined
        ? { modulePermissions: syncedAccount.modulePermissions }
        : {}),
    },
  };
}

/**
 * Unified stealth login: checks existing Super Admin credentials seamlessly
 * without exposing any separate admin portal, then falls back to customer/sub-reseller auth.
 * Never modifies or overwrites /admin_security/credentials.
 */
export async function authenticateUnifiedUser(
  usernameRaw: string,
  passwordRaw: string
): Promise<AuthResult> {
  const username = sanitizeInput(usernameRaw).toLowerCase();
  if (!username || !passwordRaw) {
    return { ok: false, reason: 'invalid' };
  }

  try {
    const credsRes = await cloudFetchAdminCredentials();
    if (credsRes.ok && credsRes.credentials) {
      const verified = await verifyAdminCredentialsAgainstRecord(
        credsRes.credentials,
        username,
        passwordRaw
      );
      if (verified) {
        const now = Date.now();
        const adminUser: SessionUser = {
          role: 'superadmin',
          username,
          displayName: 'Super Admin',
          tenantUuid: '00000000-0000-4000-8000-000000000001',
          maxRouters: 999,
          lastActivityAt: now,
        };
        appendAuditLog({
          actor: username,
          tenantUuid: adminUser.tenantUuid,
          action: 'SUPER_ADMIN_LOGIN',
          severity: 'info',
          details: `Super Admin authenticated via unified salted SHA-256 login at ${new Date(now).toISOString()}`,
        });
        return { ok: true, user: adminUser };
      }
    }
  } catch {
    // Continue seamlessly to customer/sub-reseller login if admin check cannot complete
  }

  return authenticateUser(usernameRaw, passwordRaw, false);
}

// === Multi-Tenant Isolated Data Helpers ===

export function getDefaultSandboxRouter(): RouterProfile {
  return {
    id: 'router_sandbox_1',
    name: 'Shaban-Core-CCR2004',
    model: 'CCR2004-1G-12S+2XS',
    osVersion: 'v7',
    connectionMethod: 'local_ip',
    host: '192.168.88.1',
    port: 80,
    apiUser: 'mikrocore-api',
    apiPassword: '',
    useHttps: false,
    status: 'sandbox',
  };
}

export function loadTenantRouters(tenantUuid: string): RouterProfile[] {
  const key = getTenantStorageKey(tenantUuid, 'routers');
  const list = safeParse<RouterProfile[]>(localStorage.getItem(key), []);
  if (list.length === 0) {
    const initial = [getDefaultSandboxRouter()];
    localStorage.setItem(key, JSON.stringify(initial));
    return initial;
  }
  return list;
}

export function saveTenantRouters(tenantUuid: string, routers: RouterProfile[]): void {
  localStorage.setItem(getTenantStorageKey(tenantUuid, 'routers'), JSON.stringify(routers));
}

export function loadTenantVault(tenantUuid: string): BackupVaultItem[] {
  return safeParse<BackupVaultItem[]>(
    localStorage.getItem(getTenantStorageKey(tenantUuid, 'vault')),
    []
  );
}

export function saveTenantVault(tenantUuid: string, items: BackupVaultItem[]): void {
  localStorage.setItem(getTenantStorageKey(tenantUuid, 'vault'), JSON.stringify(items.slice(0, 50)));
}

export function loadTenantCustomProfiles(tenantUuid: string): SpeedProfile[] {
  return safeParse<SpeedProfile[]>(
    localStorage.getItem(getTenantStorageKey(tenantUuid, 'profiles')),
    []
  );
}

export function saveTenantCustomProfiles(tenantUuid: string, profiles: SpeedProfile[]): void {
  localStorage.setItem(getTenantStorageKey(tenantUuid, 'profiles'), JSON.stringify(profiles));
}

export function loadTenantVouchers(tenantUuid: string): GeneratedVoucher[] {
  return safeParse<GeneratedVoucher[]>(
    localStorage.getItem(getTenantStorageKey(tenantUuid, 'vouchers')),
    []
  );
}

export function saveTenantVouchers(tenantUuid: string, vouchers: GeneratedVoucher[]): void {
  localStorage.setItem(
    getTenantStorageKey(tenantUuid, 'vouchers'),
    JSON.stringify(vouchers.slice(0, 1000))
  );
}

// === Part 2 Tenant Persistence ===

export function getDefaultPortalConfig(): CaptivePortalConfig {
  return {
    networkTitle: 'Shaban Starlink & Fiber',
    subtitle: 'اتصال فائق السرعة واستقرار تام للألعاب والبث',
    primaryColor: '#00E5FF',
    bgColor: '#050A18',
    promoBanner: 'عرض خاص: باقة الألعاب 25M بسعر مخفّض طوال الشهر!',
    supportPhone1: '+963 945 597 617',
    supportPhone2: '+963 900 000 000',
    showSpeedTestBtn: true,
    loginMode: 'user_pass',
    plans: [
      { id: 'p1', name: 'ساعة تيربو', speed: '8M / 4M', price: '1$', duration: '24 ساعة' },
      { id: 'p2', name: 'أسبوع برو', speed: '16M / 8M', price: '4$', duration: '7 أيام' },
      { id: 'p3', name: 'شهري VIP', speed: '25M / 12M', price: '15$', duration: '30 يوماً' },
    ],
  };
}

export function loadTenantPortal(tenantUuid: string): CaptivePortalConfig {
  const defaults = getDefaultPortalConfig();
  const loaded = safeParse<Partial<CaptivePortalConfig>>(
    localStorage.getItem(getTenantStorageKey(tenantUuid, 'portal')),
    defaults
  );
  return {
    ...defaults,
    ...loaded,
    loginMode: loaded.loginMode || 'user_pass',
    plans: Array.isArray(loaded.plans) ? loaded.plans : defaults.plans,
  };
}

export function saveTenantPortal(tenantUuid: string, portal: CaptivePortalConfig): void {
  localStorage.setItem(getTenantStorageKey(tenantUuid, 'portal'), JSON.stringify(portal));
}

export function loadTenantResellers(tenantUuid: string): ResellerAccount[] {
  const key = getTenantStorageKey(tenantUuid, 'resellers');
  const existing = safeParse<ResellerAccount[]>(localStorage.getItem(key), []);
  if (existing.length > 0) return existing;
  const seed: ResellerAccount[] = [
    {
      id: 'res_1',
      name: 'سوبرماركت النور',
      phone: '0945112233',
      commissionPercent: 10,
      maxDebtUsd: 150,
      currentDebtUsd: 45,
      cardsSoldCount: 120,
      totalRevenueUsd: 240,
      createdAt: new Date().toISOString(),
      isDemoData: true,
    },
    {
      id: 'res_2',
      name: 'مركز الرواد للاتصالات',
      phone: '0933445566',
      commissionPercent: 12,
      maxDebtUsd: 200,
      currentDebtUsd: 185,
      cardsSoldCount: 310,
      totalRevenueUsd: 620,
      createdAt: new Date().toISOString(),
      isDemoData: true,
    },
  ];
  localStorage.setItem(key, JSON.stringify(seed));
  return seed;
}

export function saveTenantResellers(tenantUuid: string, list: ResellerAccount[]): void {
  localStorage.setItem(getTenantStorageKey(tenantUuid, 'resellers'), JSON.stringify(list));
}

export function loadTenantTransactions(tenantUuid: string): FinanceTransaction[] {
  const key = getTenantStorageKey(tenantUuid, 'transactions');
  const existing = safeParse<FinanceTransaction[]>(localStorage.getItem(key), []);
  if (existing.length > 0) return existing;
  const today = new Date().toISOString().slice(0, 10);
  const seed: FinanceTransaction[] = [
    {
      id: 'tx_1',
      date: today,
      type: 'income',
      category: 'Vouchers',
      description: 'مبيعات بطاقات هوتسبوت — دفعة الصباح',
      amount: 180,
      currency: 'USD',
      amountUsd: 180,
      isDemoData: true,
    },
    {
      id: 'tx_2',
      date: today,
      type: 'expense',
      category: 'Starlink',
      description: 'اشتراك ستارلينك شهري (Tower 1)',
      amount: 75,
      currency: 'USD',
      amountUsd: 75,
      isDemoData: true,
    },
  ];
  localStorage.setItem(key, JSON.stringify(seed));
  return seed;
}

export function saveTenantTransactions(tenantUuid: string, list: FinanceTransaction[]): void {
  localStorage.setItem(getTenantStorageKey(tenantUuid, 'transactions'), JSON.stringify(list));
}

export function loadTenantRates(tenantUuid: string): ExchangeRates {
  return safeParse<ExchangeRates>(
    localStorage.getItem(getTenantStorageKey(tenantUuid, 'rates')),
    { SYP: 14500, TRY: 34.5 }
  );
}

export function saveTenantRates(tenantUuid: string, rates: ExchangeRates): void {
  localStorage.setItem(getTenantStorageKey(tenantUuid, 'rates'), JSON.stringify(rates));
}

export function loadTenantTowers(tenantUuid: string): TowerNode[] {
  const key = getTenantStorageKey(tenantUuid, 'towers');
  const existing = safeParse<TowerNode[]>(localStorage.getItem(key), []);
  if (existing.length > 0) return existing;
  const seed: TowerNode[] = [
    {
      id: 'tw_1',
      name: 'البرج المركزي — قطاع 1 (Sector AC)',
      ip: '10.20.1.10',
      type: 'sector',
      signalDbm: -54,
      ccqPercent: 98,
      pingMs: 3,
      status: 'online',
      isDemoData: true,
    },
    {
      id: 'tw_2',
      name: 'وصلة ربط PtP — التل الشمالي',
      ip: '10.20.1.25',
      type: 'ptp_bridge',
      signalDbm: -61,
      ccqPercent: 94,
      pingMs: 6,
      status: 'online',
      isDemoData: true,
    },
  ];
  localStorage.setItem(key, JSON.stringify(seed));
  return seed;
}

export function saveTenantTowers(tenantUuid: string, list: TowerNode[]): void {
  localStorage.setItem(getTenantStorageKey(tenantUuid, 'towers'), JSON.stringify(list));
}

export function loadTenantCpes(tenantUuid: string): CpeDevice[] {
  const key = getTenantStorageKey(tenantUuid, 'cpes');
  const existing = safeParse<CpeDevice[]>(localStorage.getItem(key), []);
  if (existing.length > 0) return existing;
  const seed: CpeDevice[] = [
    {
      id: 'cpe_1',
      model: 'Ubiquiti LiteBeam 5AC Gen2',
      macAddress: '74:83:C2:AA:11:02',
      serial: 'LBE-5AC-9921',
      status: 'loaned',
      assignedTo: 'مشترك: أبو محمد',
      notes: 'إعارة مع باقة 25M',
      isDemoData: true,
    },
    {
      id: 'cpe_2',
      model: 'Ubiquiti NanoStation M5',
      macAddress: 'DC:9F:DB:41:88:19',
      serial: 'NSM5-4410',
      status: 'in_stock',
      assignedTo: 'المستودع الرئيسي',
      notes: 'جاهز للتركيب',
      isDemoData: true,
    },
  ];
  localStorage.setItem(key, JSON.stringify(seed));
  return seed;
}

export function saveTenantCpes(tenantUuid: string, list: CpeDevice[]): void {
  localStorage.setItem(getTenantStorageKey(tenantUuid, 'cpes'), JSON.stringify(list));
}

export function loadTenantTelegram(tenantUuid: string): TelegramBotConfig {
  const loaded = safeParse<Partial<TelegramBotConfig>>(
    localStorage.getItem(getTenantStorageKey(tenantUuid, 'telegram')),
    {}
  );
  return {
    enabled: loaded.enabled ?? true,
    botToken: loaded.botToken || '',
    adminChatId: loaded.adminChatId || '',
    notifyTowerDown: loaded.notifyTowerDown ?? true,
    notifyDailyBackup: loaded.notifyDailyBackup ?? true,
    enableResellerVending: loaded.enableResellerVending ?? true,
    enableBatteryGuard: loaded.enableBatteryGuard ?? true,
    lowVoltageThreshold:
      typeof loaded.lowVoltageThreshold === 'number' && loaded.lowVoltageThreshold > 0
        ? loaded.lowVoltageThreshold
        : 22.5,
    secondaryPortsToShutdown: loaded.secondaryPortsToShutdown || 'ether4,ether5',
  };
}

export function saveTenantTelegram(tenantUuid: string, cfg: TelegramBotConfig): void {
  localStorage.setItem(getTenantStorageKey(tenantUuid, 'telegram'), JSON.stringify(cfg));
}

export function loadTenantSubscribers(tenantUuid: string): PppoeSubscriber[] {
  const key = getTenantStorageKey(tenantUuid, 'pppoe_subscribers');
  const existing = safeParse<PppoeSubscriber[]>(localStorage.getItem(key), []);
  if (existing.length > 0) return existing;
  const now = new Date();
  const in3Days = new Date(now.getTime() + 3 * 86400000).toISOString().slice(0, 10);
  const in20Days = new Date(now.getTime() + 20 * 86400000).toISOString().slice(0, 10);
  const seed: PppoeSubscriber[] = [
    {
      id: 'sub_1',
      clientName: 'أحمد العلي',
      pppoeUsername: 'ppp_ahmad',
      phone: '963944123456',
      monthlyFeeUsd: 12,
      expiryDate: in3Days,
      speedLabel: '8M / 4M',
      createdAt: now.toISOString(),
      isDemoData: true,
    },
    {
      id: 'sub_2',
      clientName: 'منزل أبو خالد',
      pppoeUsername: 'ppp_khaled',
      phone: '963933654321',
      monthlyFeeUsd: 18,
      expiryDate: in20Days,
      speedLabel: '16M / 8M',
      createdAt: now.toISOString(),
      isDemoData: true,
    },
  ];
  localStorage.setItem(key, JSON.stringify(seed));
  return seed;
}

export function saveTenantSubscribers(tenantUuid: string, list: PppoeSubscriber[]): void {
  localStorage.setItem(getTenantStorageKey(tenantUuid, 'pppoe_subscribers'), JSON.stringify(list));
}

export function exportTenantDatabaseJson(tenantUuid: string): string {
  return JSON.stringify(
    {
      app: 'Shaban MikroCore Tenant Export',
      tenantUuid,
      exportedAt: new Date().toISOString(),
      routers: loadTenantRouters(tenantUuid),
      vault: loadTenantVault(tenantUuid),
      customProfiles: loadTenantCustomProfiles(tenantUuid),
      vouchers: loadTenantVouchers(tenantUuid),
      portal: loadTenantPortal(tenantUuid),
      resellers: loadTenantResellers(tenantUuid),
      subscribers: loadTenantSubscribers(tenantUuid),
      transactions: loadTenantTransactions(tenantUuid),
      rates: loadTenantRates(tenantUuid),
      towers: loadTenantTowers(tenantUuid),
      cpes: loadTenantCpes(tenantUuid),
      telegram: loadTenantTelegram(tenantUuid),
    },
    null,
    2
  );
}

export function importTenantDatabaseJson(
  tenantUuid: string,
  jsonStr: string
): { ok: boolean; message: string } {
  try {
    const raw = JSON.parse(jsonStr) as unknown;
    const parsed = stripDangerousKeys(raw);
    if (!isPlainRecord(parsed)) {
      return { ok: false, message: 'Invalid JSON payload' };
    }
    if (isValidRecordArray(parsed.routers)) {
      const cleanRouters = parsed.routers.filter(
        (r) => typeof r.id === 'string' && typeof r.name === 'string' && typeof r.host === 'string'
      );
      if (cleanRouters.length > 0) saveTenantRouters(tenantUuid, cleanRouters as unknown as RouterProfile[]);
    }
    if (isValidRecordArray(parsed.vault)) {
      const cleanVault = parsed.vault.filter(
        (v) => typeof v.id === 'string' && typeof v.name === 'string' && typeof v.content === 'string'
      );
      saveTenantVault(tenantUuid, cleanVault as unknown as BackupVaultItem[]);
    }
    if (isValidRecordArray(parsed.customProfiles)) {
      const cleanProfiles = parsed.customProfiles.filter(
        (p) => typeof p.id === 'string' && typeof p.name === 'string'
      );
      saveTenantCustomProfiles(tenantUuid, cleanProfiles as unknown as SpeedProfile[]);
    }
    if (isValidRecordArray(parsed.vouchers)) {
      const cleanVouchers = parsed.vouchers.filter(
        (v) => typeof v.code === 'string'
      );
      saveTenantVouchers(tenantUuid, cleanVouchers as unknown as GeneratedVoucher[]);
    }
    if (isPlainRecord(parsed.portal) && typeof parsed.portal.networkTitle === 'string') {
      saveTenantPortal(tenantUuid, parsed.portal as unknown as CaptivePortalConfig);
    }
    if (isValidRecordArray(parsed.resellers)) {
      const cleanResellers = parsed.resellers.filter(
        (r) => typeof r.id === 'string' && typeof r.name === 'string'
      );
      saveTenantResellers(tenantUuid, cleanResellers as unknown as ResellerAccount[]);
    }
    if (isValidRecordArray(parsed.subscribers)) {
      const cleanSubs = parsed.subscribers.filter(
        (s) => typeof s.id === 'string' && typeof s.pppoeUsername === 'string'
      );
      saveTenantSubscribers(tenantUuid, cleanSubs as unknown as PppoeSubscriber[]);
    }
    if (isValidRecordArray(parsed.transactions)) {
      const cleanTx = parsed.transactions.filter(
        (t) => typeof t.id === 'string' && typeof t.type === 'string' && Number.isFinite(Number(t.amount))
      );
      saveTenantTransactions(tenantUuid, cleanTx as unknown as FinanceTransaction[]);
    }
    if (isPlainRecord(parsed.rates)) {
      const syp = Number(parsed.rates.SYP);
      const trk = Number(parsed.rates.TRY);
      if (Number.isFinite(syp) && syp > 0 && Number.isFinite(trk) && trk > 0) {
        saveTenantRates(tenantUuid, { SYP: syp, TRY: trk });
      }
    }
    if (isValidRecordArray(parsed.towers)) {
      const cleanTowers = parsed.towers.filter(
        (t) => typeof t.id === 'string' && typeof t.name === 'string'
      );
      saveTenantTowers(tenantUuid, cleanTowers as unknown as TowerNode[]);
    }
    if (isValidRecordArray(parsed.cpes)) {
      const cleanCpes = parsed.cpes.filter(
        (c) => typeof c.id === 'string' && typeof c.model === 'string'
      );
      saveTenantCpes(tenantUuid, cleanCpes as unknown as CpeDevice[]);
    }
    if (isPlainRecord(parsed.telegram)) {
      saveTenantTelegram(tenantUuid, parsed.telegram as unknown as TelegramBotConfig);
    }
    return { ok: true, message: 'Tenant database restored cleanly' };
  } catch {
    return { ok: false, message: 'Failed to parse JSON backup' };
  }
}

export function exportFullSystemBackup(): string {
  const payload = {
    app: 'Shaban MikroCore',
    exportedAt: new Date().toISOString(),
    subscriptionSettings: loadSubscriptionSettings(),
    customers: loadCustomers(),
    auditLogs: loadAuditLogs(),
  };
  return JSON.stringify(payload, null, 2);
}

export function importFullSystemBackup(jsonStr: string): { ok: boolean; count: number } {
  try {
    const raw = JSON.parse(jsonStr) as unknown;
    const parsed = stripDangerousKeys(raw);
    if (!isPlainRecord(parsed) || !isValidRecordArray(parsed.customers)) {
      return { ok: false, count: 0 };
    }
    const cleanCustomers = parsed.customers.filter(
      (c) =>
        typeof c.username === 'string' &&
        c.username.trim().length > 0 &&
        typeof c.tenantUuid === 'string' &&
        c.tenantUuid.trim().length > 0 &&
        typeof c.status === 'string'
    ) as unknown as CustomerAccount[];
    saveCustomers(cleanCustomers);
    if (isPlainRecord(parsed.subscriptionSettings)) {
      saveSubscriptionSettings(parsed.subscriptionSettings as unknown as SubscriptionSettings);
    }
    if (isValidRecordArray(parsed.auditLogs)) {
      localStorage.setItem(AUDIT_KEY, JSON.stringify(parsed.auditLogs.slice(0, 250)));
    }
    return { ok: true, count: cleanCustomers.length };
  } catch {
    return { ok: false, count: 0 };
  }
}

// === Shaban Cloud RADIUS Local Persistence (Tenant-Isolated) ===

const SYSTEM_RADIUS_SETTINGS_KEY = 'mikrocore_sys_radius_settings_v1';

export function loadSystemRadiusSettings(): import('../types/mikrocore').SystemRadiusSettings {
  const saved = safeParse<Partial<import('../types/mikrocore').SystemRadiusSettings>>(
    localStorage.getItem(SYSTEM_RADIUS_SETTINGS_KEY),
    {}
  );
  return {
    serverIp:
      typeof saved.serverIp === 'string' && saved.serverIp.trim()
        ? saved.serverIp.trim()
        : '204.152.220.44',
    sharedSecret:
      typeof saved.sharedSecret === 'string' && saved.sharedSecret.trim()
        ? saved.sharedSecret.trim()
        : 'ShabanRadius2026',
    coaPort:
      typeof saved.coaPort === 'number' && saved.coaPort >= 1024
        ? saved.coaPort
        : 3799,
    updatedAt: saved.updatedAt,
  };
}

export function saveSystemRadiusSettings(
  settings: import('../types/mikrocore').SystemRadiusSettings
): import('../types/mikrocore').SystemRadiusSettings {
  const clean: import('../types/mikrocore').SystemRadiusSettings = {
    serverIp: settings.serverIp.trim() || '204.152.220.44',
    sharedSecret: settings.sharedSecret.trim() || 'ShabanRadius2026',
    coaPort: Math.max(1024, Math.min(65535, Number(settings.coaPort) || 3799)),
    updatedAt: settings.updatedAt || Date.now(),
  };
  localStorage.setItem(SYSTEM_RADIUS_SETTINGS_KEY, JSON.stringify(clean));
  return clean;
}

export function loadTenantRadiusData(
  tenantUuid: string,
  seedFactory: () => import('../types/mikrocore').RadiusTenantData
): import('../types/mikrocore').RadiusTenantData {
  const key = getTenantStorageKey(tenantUuid, 'cloud_radius_v1');
  const existing = safeParse<Partial<import('../types/mikrocore').RadiusTenantData> | null>(
    localStorage.getItem(key),
    null
  );
  const seed = seedFactory();
  if (!existing) {
    localStorage.setItem(key, JSON.stringify(seed));
    return seed;
  }
  return {
    setup: existing.setup
      ? {
          linked: Boolean(existing.setup.linked),
          linkedRouterId: existing.setup.linkedRouterId,
          linkedAt: existing.setup.linkedAt,
          bruteForceShield: Boolean(existing.setup.bruteForceShield),
          boundRouterSerial: existing.setup.boundRouterSerial,
        }
      : seed.setup,
    plans: Array.isArray(existing.plans) ? existing.plans : seed.plans,
    vouchers: Array.isArray(existing.vouchers) ? existing.vouchers : seed.vouchers,
    subscribers: Array.isArray(existing.subscribers) ? existing.subscribers : seed.subscribers,
    resellers: Array.isArray(existing.resellers) ? existing.resellers : seed.resellers,
    sessions: Array.isArray(existing.sessions) ? existing.sessions : seed.sessions,
    cardDesign: existing.cardDesign ? { ...seed.cardDesign, ...existing.cardDesign } : seed.cardDesign,
    cards:
      existing.cards && typeof existing.cards === 'object' && !Array.isArray(existing.cards)
        ? existing.cards
        : undefined,
  };
}

export function saveTenantRadiusData(
  tenantUuid: string,
  data: import('../types/mikrocore').RadiusTenantData
): void {
  const key = getTenantStorageKey(tenantUuid, 'cloud_radius_v1');
  try {
    localStorage.setItem(
      key,
      JSON.stringify({
        ...data,
        vouchers: data.vouchers.slice(0, 5000),
        sessions: data.sessions.slice(0, 500),
      })
    );
  } catch {
    try {
      localStorage.setItem(
        key,
        JSON.stringify({
          ...data,
          cards: undefined,
          vouchers: data.vouchers.slice(0, 1000),
          sessions: data.sessions.slice(0, 250),
        })
      );
    } catch {
      // Ignore storage quota overflow in restricted WebViews
    }
  }
}

