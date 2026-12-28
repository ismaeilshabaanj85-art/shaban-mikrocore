import {
  CurrencyCode,
  RadiusBackupCardRow,
  RadiusCardDesignConfig,
  RadiusCloudCardRecord,
  RadiusDurationUnit,
  RadiusPlan,
  RadiusPppoeSubscriber,
  RadiusReseller,
  RadiusSessionLog,
  RadiusSetupState,
  RadiusTenantData,
  RadiusVoucher,
  RadiusVoucherMode,
  RadiusVoucherStatus,
  RouterOSVersion,
  SystemRadiusSettings,
} from '../types/mikrocore';
import { generateUUID, sanitizeCliToken, sanitizeInput } from '../utils/security';

export const DEFAULT_SYSTEM_RADIUS_SETTINGS: SystemRadiusSettings = {
  serverIp: '204.152.220.44',
  sharedSecret: 'ShabanRadius2026',
  coaPort: 3799,
};

export const RADIUS_DATA_COMMENT = 'MikroCore_RADIUS';
export const RADIUS_BRUTEFORCE_COMMENT = 'MikroCore_RADIUS_BruteForce';

export function computeDurationSeconds(value: number, unit: RadiusDurationUnit): number {
  const safeVal = Math.max(1, Math.floor(Number(value) || 1));
  if (unit === 'hours') return safeVal * 3600;
  if (unit === 'months') return safeVal * 30 * 86400;
  return safeVal * 86400;
}

export function formatRadiusDurationLabel(
  value: number,
  unit: RadiusDurationUnit,
  lang: 'ar' | 'en'
): string {
  const v = Math.max(1, Math.floor(Number(value) || 1));
  if (lang === 'ar') {
    if (unit === 'hours') return `${v} ساعة`;
    if (unit === 'months') return `${v} شهر`;
    return `${v} يوم`;
  }
  if (unit === 'hours') return `${v}h`;
  if (unit === 'months') return `${v}mo`;
  return `${v}d`;
}

export function computePlanRateLimitString(plan: Pick<RadiusPlan, 'downloadMbps' | 'uploadMbps' | 'burstDownMbps' | 'burstUpMbps'>): string {
  const down = Math.max(1, Math.round(plan.downloadMbps));
  const up = Math.max(1, Math.round(plan.uploadMbps));
  if (plan.burstDownMbps && plan.burstUpMbps && plan.burstDownMbps > down && plan.burstUpMbps > up) {
    const bDown = Math.round(plan.burstDownMbps);
    const bUp = Math.round(plan.burstUpMbps);
    const thDown = Math.max(1, Math.round(down * 0.8));
    const thUp = Math.max(1, Math.round(up * 0.8));
    return `${up}M/${down}M ${bUp}M/${bDown}M ${thUp}M/${thDown}M 16/16 8`;
  }
  return `${up}M/${down}M`;
}

/**
 * Generates a universal RouterOS v6 & v7 script that links the router to the central
 * Shaban Cloud RADIUS VPS without touching any pre-existing RADIUS entries or local secrets.
 */
export function buildRadiusLinkScript(params: {
  osVersion: RouterOSVersion;
  tenantUuid: string;
  routerId?: string;
  serialNumber?: string;
  settings?: SystemRadiusSettings;
  bruteForceShield?: boolean;
  parentTenantUuid?: string;
  branchId?: string;
}): string {
  const cfg = params.settings || DEFAULT_SYSTEM_RADIUS_SETTINGS;
  const serverIp = sanitizeCliToken(cfg.serverIp || DEFAULT_SYSTEM_RADIUS_SETTINGS.serverIp, '204.152.220.44');
  const sharedSecret = sanitizeCliToken(cfg.sharedSecret || DEFAULT_SYSTEM_RADIUS_SETTINGS.sharedSecret, 'ShabanRadius2026');
  const coaPort = Math.max(1024, Math.min(65535, Number(cfg.coaPort) || 3799));
  const safeTenant = sanitizeCliToken(params.tenantUuid, 'tenant');
  const safeRouterId = params.routerId ? sanitizeCliToken(params.routerId, '') : '';
  const safePresetSerial = params.serialNumber ? sanitizeCliToken(params.serialNumber, '') : '';
  const safeParent = params.parentTenantUuid ? sanitizeCliToken(params.parentTenantUuid, '') : '';
  const safeBranch = params.branchId ? sanitizeCliToken(params.branchId, '') : '';

  const lines: string[] = [
    `# === Shaban Cloud RADIUS | Universal Link (${params.osVersion.toUpperCase()}) ===`,
    `# Tenant Isolation NAS-Identifier: ${safeTenant}`,
    `:local rSerial "${safePresetSerial}"`,
    `:if ([:len $rSerial] = 0 || $rSerial = "none") do={ :do { :set rSerial [/system routerboard get serial-number] } on-error={} }`,
    `:if ([:len $rSerial] = 0 || $rSerial = "none") do={ :do { :set rSerial [/system license get software-id] } on-error={} }`,
    `:local effectiveNas "${safeTenant}"`,
    `:if ([:len $rSerial] > 0 && $rSerial != "none") do={ :set effectiveNas $rSerial }`,
    `:do { /radius remove [find comment="${RADIUS_DATA_COMMENT}"] } on-error={}`,
    `/radius add service=ppp,hotspot address=${serverIp} secret="${sharedSecret}" timeout=3s comment="${RADIUS_DATA_COMMENT}"`,
    `:do { /radius set [find comment="${RADIUS_DATA_COMMENT}"] nas-identifier=$effectiveNas } on-error={ :do { /radius set [find comment="${RADIUS_DATA_COMMENT}"] called-id=$effectiveNas } on-error={} }`,
    `/radius incoming set accept=yes port=${coaPort}`,
    `:do { /ip hotspot profile set [find] use-radius=yes radius-accounting=yes radius-interim-update=5m nas-port-type=wireless-802.11 } on-error={ :do { /ip hotspot profile set [find] use-radius=yes radius-accounting=yes } on-error={} }`,
    `:do { /ip hotspot profile set [find] radius-location-id="${safeTenant}" radius-location-name="${safeTenant}" } on-error={}`,
    `:do { /radius set [find comment="${RADIUS_DATA_COMMENT}"] src-address=0.0.0.0 } on-error={}`,
    `:do { /ppp aaa set use-radius=yes accounting=yes interim-update=5m } on-error={}`,
    `:do { /system note set note="nas-identifier=${safeTenant}" } on-error={}`,
    `:do { /ip firewall filter remove [find comment="${RADIUS_BRUTEFORCE_COMMENT}"] } on-error={}`,
  ];

  if (safeRouterId) {
    const serialUploadUrl = `https://shaban-mikrocore-default-rtdb.firebaseio.com/routers/${safeTenant}/${safeRouterId}/serial.json`;
    lines.push(
      `:if ([:len $rSerial] > 0 && $rSerial != "none") do={ :do { /tool fetch mode=https url="${serialUploadUrl}" http-method=put http-header-field="Content-Type: application/json" http-data=("\\"" . $rSerial . "\\"") output=none } on-error={} }`
    );
  }

  if (safeParent && safeBranch) {
    const branchSerialUrl = `https://shaban-mikrocore-default-rtdb.firebaseio.com/radius_data/${safeParent}/branches/${safeBranch}/bound_router_serial.json`;
    lines.push(
      `:if ([:len $rSerial] > 0 && $rSerial != "none") do={ :do { /tool fetch mode=https url="${branchSerialUrl}" http-method=put http-header-field="Content-Type: application/json" http-data=("\\"" . $rSerial . "\\"") output=none } on-error={} }`
    );
  }

  if (params.bruteForceShield) {
    lines.push(
      `# Optional Brute-Force Voucher Guessing Shield`,
      `/ip firewall filter add chain=input protocol=tcp dst-port=80,443,8291 connection-state=new connection-limit=25,32 action=add-src-to-address-list address-list=MikroCore_RADIUS_Watch address-list-timeout=2m comment="${RADIUS_BRUTEFORCE_COMMENT}"`,
      `/ip firewall filter add chain=input protocol=tcp dst-port=80,443 src-address-list=MikroCore_RADIUS_Watch action=drop comment="${RADIUS_BRUTEFORCE_COMMENT}"`
    );
  }

  return lines.join('\n');
}

/**
 * Generates a surgical unlink script that removes ONLY MikroCore_RADIUS entries
 * and never touches pre-existing RADIUS servers or local Hotspot/PPP secrets.
 */
export function buildRadiusUnlinkScript(): string {
  return [
    `# === Shaban Cloud RADIUS | Safe Unlink (Preserves Local Secrets & Other RADIUS Servers) ===`,
    `:do { /radius remove [find comment="${RADIUS_DATA_COMMENT}"] } on-error={}`,
    `:do { /ip firewall filter remove [find comment="${RADIUS_BRUTEFORCE_COMMENT}"] } on-error={}`,
  ].join('\n');
}

export function buildRadiusCoaKickScript(
  service: 'hotspot' | 'pppoe',
  username: string
): string {
  const safeUser = sanitizeCliToken(username, 'user');
  if (service === 'pppoe') {
    return `:do { /ppp active remove [find name="${safeUser}"] } on-error={}`;
  }
  return `:do { /ip hotspot active remove [find user="${safeUser}"] } on-error={}`;
}

function isPrivateLanIpv4(ip: string): boolean {
  const parts = ip.trim().split('.');
  if (parts.length !== 4) return false;
  const nums = parts.map((p) => (/^\d+$/.test(p) ? Number(p) : -1));
  if (nums.some((n) => n < 0 || n > 255)) return false;
  if (nums[0] === 10) return true;
  if (nums[0] === 192 && nums[1] === 168) return true;
  if (nums[0] === 172 && nums[1] >= 16 && nums[1] <= 31) return true;
  return false;
}

function inferGatewayFromLanIp(ip: string): string | null {
  const clean = ip.trim().split('/')[0];
  if (!isPrivateLanIpv4(clean)) return null;
  const parts = clean.split('.');
  return `${parts[0]}.${parts[1]}.${parts[2]}.1`;
}

export interface DetectedHotspotHost {
  host: string;
  source: 'custom' | 'sessions' | 'gateway' | 'router' | 'fallback';
}

export function detectHotspotLoginHost(params: {
  configuredDns?: string;
  activeSessions?: Array<{ address?: string; type?: string }>;
  ipTable?: Array<{ address?: string; source?: string }>;
  routerHost?: string;
}): DetectedHotspotHost {
  const rawConfigured = (params.configuredDns || '').trim();
  const isGenericDefault =
    !rawConfigured ||
    rawConfigured === 'login.mikrocore.net' ||
    rawConfigured === 'hotspot.local';

  if (!isGenericDefault) {
    return {
      host: rawConfigured.replace(/^https?:\/\//i, '').replace(/\/+$/, ''),
      source: 'custom',
    };
  }

  // 1. Derive Hotspot gateway directly from live hotspot sessions if present
  const hotspotSessions = (params.activeSessions || []).filter(
    (s) => (s.type || '').toLowerCase() === 'hotspot' && Boolean(s.address)
  );
  for (const ses of hotspotSessions) {
    const gw = inferGatewayFromLanIp(ses.address || '');
    if (gw) return { host: gw, source: 'sessions' };
  }

  // 2. Check router IP table (prefer static/bridge/hotspot LAN subnet gateway)
  for (const entry of params.ipTable || []) {
    const cleanIp = (entry.address || '').trim().split('/')[0];
    if (!cleanIp || cleanIp === '204.152.220.44') continue;
    const gw = inferGatewayFromLanIp(cleanIp);
    if (gw) return { host: gw, source: 'gateway' };
  }

  // 3. Check activeRouter.host if it's a private LAN IP or valid domain (excluding central VPS/sandbox placeholder)
  const cleanRouterHost = (params.routerHost || '').trim().replace(/^https?:\/\//i, '');
  if (
    cleanRouterHost &&
    cleanRouterHost !== '204.152.220.44' &&
    cleanRouterHost !== '192.168.88.1'
  ) {
    return { host: cleanRouterHost, source: 'router' };
  }
  if (cleanRouterHost === '192.168.88.1') {
    return { host: '192.168.88.1', source: 'router' };
  }

  // 4. Clean MikroTik standard fallback
  return { host: 'hotspot.local', source: 'fallback' };
}

export function buildHotspotQrLoginUrl(
  host: string,
  username: string,
  password: string
): string {
  const cleanHost =
    (host || 'hotspot.local')
      .trim()
      .replace(/^https?:\/\//i, '')
      .replace(/\/+$/, '') || 'hotspot.local';
  return `http://${cleanHost}/login?username=${encodeURIComponent(
    username
  )}&password=${encodeURIComponent(password)}`;
}

export function generateRadiusVoucherBatch(params: {
  count: number;
  prefix: string;
  codeLength: number;
  charsetMode: 'numeric' | 'alphanumeric';
  usernameOnly: boolean;
  voucherMode?: RadiusVoucherMode;
  plan: RadiusPlan;
  paymentType: 'cash' | 'debt';
  reseller?: RadiusReseller;
  existingCodes?: Set<string>;
}): RadiusVoucher[] {
  const safeCount = Math.max(1, Math.min(1000, Math.floor(params.count) || 1));
  const safeLen = Math.max(4, Math.min(12, Math.floor(params.codeLength) || 6));
  const cleanPrefix = sanitizeCliToken(params.prefix, '');
  const digits = '0123456789';
  const alpha = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  const pool = params.charsetMode === 'numeric' ? digits : alpha;

  const effectiveMode: RadiusVoucherMode =
    params.voucherMode ?? (params.usernameOnly ? 'pin_only' : 'user_pass');
  const isPinOnly = effectiveMode === 'pin_only';

  const seen = new Set<string>(params.existingCodes || []);
  const out: RadiusVoucher[] = [];
  const nowIso = new Date().toISOString();

  const randomToken = (len: number): string => {
    let s = '';
    for (let i = 0; i < len; i++) {
      s += pool.charAt(Math.floor(Math.random() * pool.length));
    }
    return s;
  };

  let guard = 0;
  while (out.length < safeCount && guard < safeCount * 30) {
    guard++;
    const code = `${cleanPrefix}${randomToken(safeLen)}`;
    if (seen.has(code)) continue;
    seen.add(code);
    const password = isPinOnly ? code : randomToken(Math.max(4, safeLen - 1));
    out.push({
      id: generateUUID(),
      code,
      password,
      usernameOnly: isPinOnly,
      voucherMode: effectiveMode,
      planId: params.plan.id,
      planName: params.plan.name,
      serviceMode: params.plan.serviceMode,
      speedLabel: `${params.plan.downloadMbps}M/${params.plan.uploadMbps}M`,
      validityMode: params.plan.validityMode,
      durationLabelAr: formatRadiusDurationLabel(params.plan.durationValue, params.plan.durationUnit, 'ar'),
      durationLabelEn: formatRadiusDurationLabel(params.plan.durationValue, params.plan.durationUnit, 'en'),
      durationSeconds: params.plan.durationSeconds,
      dataQuotaGb: params.plan.dataQuotaGb,
      price: params.plan.price,
      currency: params.plan.currency,
      paymentType: params.paymentType,
      resellerId: params.reseller?.id,
      resellerName: params.reseller?.name,
      status: 'new',
      usedBytes: 0,
      uptimeSeconds: 0,
      createdAt: nowIso,
    });
  }

  return out;
}

export interface SubscriberLifecycleInfo {
  status: 'online' | 'offline' | 'expired';
  remainingDays: number;
  expiringSoon24h: boolean;
  inGracePeriod: boolean;
}

export function getSubscriberLifecycleStatus(
  sub: RadiusPppoeSubscriber,
  nowMs: number = Date.now()
): SubscriberLifecycleInfo {
  const expiryEndMs = sub.expiryDate
    ? Date.parse(`${sub.expiryDate}T23:59:59Z`)
    : nowMs;
  const graceMs = sub.graceUntil ? Date.parse(sub.graceUntil) : 0;
  const effectiveEndMs = Math.max(
    Number.isFinite(expiryEndMs) ? expiryEndMs : nowMs,
    Number.isFinite(graceMs) ? graceMs : 0
  );
  const diffMs = effectiveEndMs - nowMs;
  const remainingDays = Math.ceil(diffMs / 86_400_000);
  const inGracePeriod = Boolean(graceMs && graceMs > nowMs && expiryEndMs < nowMs);
  const expired = diffMs < 0 || sub.disabled;
  const expiringSoon24h = !expired && diffMs <= 86_400_000;

  return {
    status: expired ? 'expired' : sub.isOnline ? 'online' : 'offline',
    remainingDays,
    expiringSoon24h,
    inGracePeriod,
  };
}

export function buildSubscriberWhatsAppReminderUrl(
  sub: RadiusPppoeSubscriber,
  networkTitle: string
): string {
  const digits = (sub.phone || '').replace(/[^\d]/g, '');
  const cleanTitle = sanitizeInput(networkTitle) || 'Shaban Network';
  const msg =
    `مرحباً ${sub.clientName}،\n` +
    `تذكير من شبكة ${cleanTitle}: اشتراك PPPoE (${sub.username}) على باقة ${sub.planName} (${sub.speedLabel}) ينتهي بتاريخ ${sub.expiryDate}.\n` +
    `قيمة الاشتراك: ${sub.price} ${sub.currency}. يرجى التجديد لتفادي توقف الخدمة.`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(msg)}`;
}

export interface RadiusKpiSummary {
  onlineTotal: number;
  onlineSubscribers: number;
  onlineVouchers: number;
  unusedVouchers: number;
  activeVouchers: number;
  expiredCount: number;
  expiringSoon24hCount: number;
  cashRevenueByCurrency: Record<CurrencyCode, number>;
  debtRevenueByCurrency: Record<CurrencyCode, number>;
}

export function computeRadiusKpis(params: {
  vouchers: RadiusVoucher[];
  subscribers: RadiusPppoeSubscriber[];
  sessions: RadiusSessionLog[];
  nowMs?: number;
}): RadiusKpiSummary {
  const nowMs = params.nowMs ?? Date.now();
  const onlineSubscribers = params.subscribers.filter(
    (s) => !s.disabled && getSubscriberLifecycleStatus(s, nowMs).status === 'online'
  ).length;
  const activeVouchers = params.vouchers.filter((v) => v.status === 'active').length;
  const unusedVouchers = params.vouchers.filter((v) => v.status === 'new').length;
  const onlineSessionVouchers = params.sessions.filter(
    (s) => s.status === 'online' && s.service === 'hotspot'
  ).length;
  const onlineVouchers = Math.max(activeVouchers, onlineSessionVouchers);

  let expiredCount = params.vouchers.filter((v) => v.status === 'expired').length;
  let expiringSoon24hCount = 0;

  for (const v of params.vouchers) {
    if (v.status === 'active' && v.expiresAt) {
      const rem = Date.parse(v.expiresAt) - nowMs;
      if (rem > 0 && rem <= 86_400_000) expiringSoon24hCount++;
    }
  }

  for (const sub of params.subscribers) {
    const lc = getSubscriberLifecycleStatus(sub, nowMs);
    if (lc.status === 'expired') expiredCount++;
    if (lc.expiringSoon24h) expiringSoon24hCount++;
  }

  const cashRevenueByCurrency: Record<CurrencyCode, number> = { USD: 0, SYP: 0, TRY: 0 };
  const debtRevenueByCurrency: Record<CurrencyCode, number> = { USD: 0, SYP: 0, TRY: 0 };

  for (const v of params.vouchers) {
    if (v.status === 'blocked') continue;
    const cur = v.currency || 'USD';
    if (v.paymentType === 'debt') {
      debtRevenueByCurrency[cur] = (debtRevenueByCurrency[cur] || 0) + (Number(v.price) || 0);
    } else {
      cashRevenueByCurrency[cur] = (cashRevenueByCurrency[cur] || 0) + (Number(v.price) || 0);
    }
  }

  for (const sub of params.subscribers) {
    const cur = sub.currency || 'USD';
    if (sub.paymentType === 'debt') {
      debtRevenueByCurrency[cur] = (debtRevenueByCurrency[cur] || 0) + (Number(sub.price) || 0);
    } else {
      cashRevenueByCurrency[cur] = (cashRevenueByCurrency[cur] || 0) + (Number(sub.price) || 0);
    }
  }

  return {
    onlineTotal: onlineSubscribers + onlineVouchers,
    onlineSubscribers,
    onlineVouchers,
    unusedVouchers,
    activeVouchers,
    expiredCount,
    expiringSoon24hCount,
    cashRevenueByCurrency,
    debtRevenueByCurrency,
  };
}

export function createDefaultRadiusCardDesign(
  networkName = 'Shaban Fiber & Starlink',
  supportPhone = '+963 945 597 617'
): RadiusCardDesignConfig {
  return {
    template: 'cyber_modern',
    paperMode: 'a4_24',
    networkName,
    supportPhone,
    hotspotDns: 'login.mikrocore.net',
    textColor: '#FFFFFF',
    accentColor: '#00E5FF',
    positions: {
      creds: { x: 8, y: 36 },
      speed: { x: 8, y: 18 },
      validity: { x: 8, y: 66 },
      price: { x: 74, y: 12 },
      qr: { x: 68, y: 40 },
    },
  };
}

export function createSeedRadiusPlans(): RadiusPlan[] {
  const nowIso = new Date().toISOString();
  return [
    {
      id: 'rplan_hs_24h',
      name: 'HS-4M-Day',
      serviceMode: 'hotspot',
      downloadMbps: 4,
      uploadMbps: 2,
      validityMode: 'calendar',
      durationValue: 24,
      durationUnit: 'hours',
      durationSeconds: 24 * 3600,
      dataQuotaGb: 5,
      sharedUsers: 1,
      price: 1,
      currency: 'USD',
      nightBoostEnabled: false,
      macLockEnabled: false,
      fupEnabled: false,
      rolloverEnabled: false,
      freezeOnOutage: false,
      antiSharingTtl: false,
      createdAt: nowIso,
    },
    {
      id: 'rplan_dual_7d',
      name: 'DUAL-8M-Week',
      serviceMode: 'both',
      downloadMbps: 8,
      uploadMbps: 4,
      validityMode: 'calendar',
      durationValue: 7,
      durationUnit: 'days',
      durationSeconds: 7 * 86400,
      dataQuotaGb: 35,
      sharedUsers: 2,
      price: 4,
      currency: 'USD',
      nightBoostEnabled: false,
      macLockEnabled: false,
      fupEnabled: false,
      rolloverEnabled: false,
      freezeOnOutage: false,
      antiSharingTtl: false,
      createdAt: nowIso,
    },
    {
      id: 'rplan_ppp_30d',
      name: 'HOME-16M-Monthly',
      serviceMode: 'pppoe',
      downloadMbps: 16,
      uploadMbps: 6,
      validityMode: 'calendar',
      durationValue: 1,
      durationUnit: 'months',
      durationSeconds: 30 * 86400,
      dataQuotaGb: 0,
      sharedUsers: 1,
      price: 15,
      currency: 'USD',
      nightBoostEnabled: false,
      macLockEnabled: false,
      fupEnabled: false,
      rolloverEnabled: false,
      freezeOnOutage: false,
      antiSharingTtl: false,
      createdAt: nowIso,
    },
  ];
}

export function createSeedRadiusTenantData(
  tenantUuid: string,
  networkName = 'Shaban Fiber & Starlink',
  supportPhone = '+963 945 597 617'
): RadiusTenantData {
  const plans = createSeedRadiusPlans();
  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  const in20Hours = new Date(now + 20 * 3600_000).toISOString().slice(0, 10);
  const in18Days = new Date(now + 18 * 86400_000).toISOString().slice(0, 10);
  const expiredDate = new Date(now - 2 * 86400_000).toISOString().slice(0, 10);

  const setup: RadiusSetupState = {
    linked: false,
    bruteForceShield: false,
  };

  const resellers: RadiusReseller[] = [
    {
      id: 'rad_res_1',
      name: 'أبو عمر للاتصالات',
      shopName: 'نقطة النور',
      phone: '963945112233',
      creditBalanceUsd: 50,
      debtUsd: 30,
      maxDebtUsd: 200,
      commissionPercent: 10,
      vouchersAllocated: 80,
      vouchersSold: 50,
      currency: 'USD',
      createdAt: nowIso,
    },
  ];

  const vouchers: RadiusVoucher[] = [
    {
      id: 'rv_1',
      code: 'MC-849201',
      password: 'MC-849201',
      usernameOnly: true,
      planId: plans[0].id,
      planName: plans[0].name,
      serviceMode: 'hotspot',
      speedLabel: '4M/2M',
      validityMode: 'calendar',
      durationLabelAr: '24 ساعة',
      durationLabelEn: '24h',
      durationSeconds: 86400,
      dataQuotaGb: 5,
      price: 1,
      currency: 'USD',
      paymentType: 'cash',
      status: 'new',
      usedBytes: 0,
      uptimeSeconds: 0,
      createdAt: nowIso,
    },
    {
      id: 'rv_2',
      code: 'MC-771530',
      password: 'MC-771530',
      usernameOnly: true,
      planId: plans[1].id,
      planName: plans[1].name,
      serviceMode: 'both',
      speedLabel: '8M/4M',
      validityMode: 'calendar',
      durationLabelAr: '7 يوم',
      durationLabelEn: '7d',
      durationSeconds: 7 * 86400,
      dataQuotaGb: 35,
      price: 4,
      currency: 'USD',
      paymentType: 'debt',
      resellerId: resellers[0].id,
      resellerName: resellers[0].name,
      status: 'active',
      usedBytes: 2_140_000_000,
      uptimeSeconds: 14_400,
      firstLoginAt: nowIso,
      expiresAt: new Date(now + 18 * 3600_000).toISOString(),
      createdAt: nowIso,
    },
    {
      id: 'rv_3',
      code: 'MC-102944',
      password: 'MC-102944',
      usernameOnly: true,
      planId: plans[0].id,
      planName: plans[0].name,
      serviceMode: 'hotspot',
      speedLabel: '4M/2M',
      validityMode: 'calendar',
      durationLabelAr: '24 ساعة',
      durationLabelEn: '24h',
      durationSeconds: 86400,
      dataQuotaGb: 5,
      price: 1,
      currency: 'USD',
      paymentType: 'cash',
      status: 'expired',
      usedBytes: 5_000_000_000,
      uptimeSeconds: 86400,
      firstLoginAt: new Date(now - 2 * 86400_000).toISOString(),
      expiresAt: new Date(now - 86400_000).toISOString(),
      createdAt: nowIso,
    },
  ];

  const subscribers: RadiusPppoeSubscriber[] = [
    {
      id: 'rsub_1',
      clientName: 'أحمد العلي',
      username: 'ppp_ahmad',
      password: '123456',
      phone: '963944123456',
      planId: plans[2].id,
      planName: plans[2].name,
      speedLabel: '16M/6M',
      price: 15,
      currency: 'USD',
      paymentType: 'cash',
      expiryDate: in18Days,
      macAddress: '48:8F:5A:12:44:91',
      macLocked: false,
      isOnline: true,
      disabled: false,
      usedBytes: 42_500_000_000,
      createdAt: nowIso,
    },
    {
      id: 'rsub_2',
      clientName: 'منزل أبو خالد',
      username: 'ppp_khaled',
      password: '654321',
      phone: '963933654321',
      planId: plans[2].id,
      planName: plans[2].name,
      speedLabel: '16M/6M',
      price: 15,
      currency: 'USD',
      paymentType: 'debt',
      expiryDate: in20Hours,
      macAddress: '74:83:C2:AA:11:02',
      macLocked: false,
      isOnline: false,
      disabled: false,
      usedBytes: 18_200_000_000,
      createdAt: nowIso,
    },
    {
      id: 'rsub_3',
      clientName: 'مكتب السلام',
      username: 'ppp_salam',
      password: '998877',
      phone: '963955221100',
      planId: plans[1].id,
      planName: plans[1].name,
      speedLabel: '8M/4M',
      price: 4,
      currency: 'USD',
      paymentType: 'cash',
      expiryDate: expiredDate,
      macLocked: false,
      isOnline: false,
      disabled: false,
      usedBytes: 9_100_000_000,
      createdAt: nowIso,
    },
  ];

  const sessions: RadiusSessionLog[] = [
    {
      id: 'rses_1',
      username: 'ppp_ahmad',
      service: 'pppoe',
      ipAddress: '10.10.20.14',
      macAddress: '48:8F:5A:12:44:91',
      nasIdentifier: tenantUuid,
      startTime: new Date(now - 3600_000 * 5).toISOString(),
      durationSeconds: 18_000,
      rxBytes: 3_420_000_000,
      txBytes: 410_000_000,
      status: 'online',
    },
    {
      id: 'rses_2',
      username: 'MC-771530',
      service: 'hotspot',
      ipAddress: '172.16.0.42',
      macAddress: 'A2:51:9B:08:77:C1',
      nasIdentifier: tenantUuid,
      startTime: new Date(now - 3600_000 * 2).toISOString(),
      durationSeconds: 7_200,
      rxBytes: 1_850_000_000,
      txBytes: 290_000_000,
      status: 'online',
    },
    {
      id: 'rses_3',
      username: 'MC-102944',
      service: 'hotspot',
      ipAddress: '172.16.0.19',
      macAddress: 'BC:24:11:9E:33:04',
      nasIdentifier: tenantUuid,
      startTime: new Date(now - 86400_000 * 2).toISOString(),
      endTime: new Date(now - 86400_000).toISOString(),
      durationSeconds: 86_400,
      rxBytes: 4_400_000_000,
      txBytes: 600_000_000,
      status: 'closed',
      terminateCause: 'Session-Timeout',
    },
  ];

  return {
    setup,
    plans,
    vouchers,
    subscribers,
    resellers,
    sessions,
    cardDesign: createDefaultRadiusCardDesign(networkName, supportPhone),
  };
}

// === Cloud RADIUS Backup, DMA CSV & Excel Bulk Import Engine ===

export function sanitizeFirebaseCardKey(username: string): string {
  const cleaned = String(username || '')
    .trim()
    .replace(/[.$#[\]/\s\u0000-\u001f\u007f]+/g, '_');
  return cleaned || `card_${Date.now()}`;
}

export function parseFlexibleDurationSeconds(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return Math.max(0, Math.round(raw));
  }
  const str = String(raw ?? '').trim().toLowerCase();
  if (!str) return 0;

  if (/^\d+(\.\d+)?$/.test(str)) {
    return Math.max(0, Math.round(Number(str)));
  }

  // RouterOS / DMA style: "1d 02:30:00" or "02:30:00"
  const hmsMatch = str.match(/^(?:(\d+)\s*d\s*)?(\d{1,3}):(\d{1,2}):(\d{1,2})$/);
  if (hmsMatch) {
    const days = Number(hmsMatch[1] || 0);
    const hrs = Number(hmsMatch[2] || 0);
    const mins = Number(hmsMatch[3] || 0);
    const secs = Number(hmsMatch[4] || 0);
    return Math.max(0, days * 86400 + hrs * 3600 + mins * 60 + secs);
  }

  // Human duration: "30d", "24h", "2w", "1mo"
  const unitMatch = str.match(/^(\d+(?:\.\d+)?)\s*(s|sec|secs|m|min|mins|h|hr|hrs|d|day|days|w|wk|mo|month|months)$/);
  if (unitMatch) {
    const val = Number(unitMatch[1]);
    const unit = unitMatch[2];
    if (unit.startsWith('mo')) return Math.round(val * 30 * 86400);
    if (unit.startsWith('w')) return Math.round(val * 7 * 86400);
    if (unit.startsWith('d')) return Math.round(val * 86400);
    if (unit.startsWith('h')) return Math.round(val * 3600);
    if (unit.startsWith('m')) return Math.round(val * 60);
    return Math.round(val);
  }

  return 0;
}

export function parseFlexibleBytes(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return Math.max(0, Math.round(raw));
  }
  const str = String(raw ?? '').trim().toLowerCase();
  if (!str) return 0;
  if (/^\d+(\.\d+)?$/.test(str)) {
    return Math.max(0, Math.round(Number(str)));
  }

  const match = str.match(/^(\d+(?:\.\d+)?)\s*(b|k|kb|m|mb|g|gb|t|tb)$/);
  if (!match) return 0;
  const val = Number(match[1]);
  const unit = match[2];
  if (unit.startsWith('t')) return Math.round(val * 1024 ** 4);
  if (unit.startsWith('g')) return Math.round(val * 1024 ** 3);
  if (unit.startsWith('m')) return Math.round(val * 1024 ** 2);
  if (unit.startsWith('k')) return Math.round(val * 1024);
  return Math.round(val);
}

export function normalizeImportedStatus(raw: unknown): RadiusVoucherStatus {
  const s = String(raw ?? '').trim().toLowerCase();
  if (!s) return 'new';
  if (s === '0' || s === 'false' || s.includes('block') || s.includes('disabl') || s.includes('محظور')) {
    return 'blocked';
  }
  if (s.includes('expir') || s.includes('منته')) {
    return 'expired';
  }
  if (s === 'new' || s === 'unused' || s.includes('جديد')) {
    return 'new';
  }
  if (s === '1' || s === 'true' || s.includes('activ') || s.includes('enabl') || s.includes('online') || s.includes('شغال')) {
    return 'active';
  }
  return 'new';
}

export function buildRadiusExportRows(params: {
  vouchers: RadiusVoucher[];
  subscribers?: RadiusPppoeSubscriber[];
  cards?: Record<string, RadiusCloudCardRecord>;
  nowMs?: number;
}): RadiusBackupCardRow[] {
  const { vouchers, subscribers = [], cards = {}, nowMs = Date.now() } = params;
  const rowsByUsername = new Map<string, RadiusBackupCardRow>();

  for (const v of vouchers) {
    const username = (v.code || '').trim();
    if (!username) continue;
    const totalDataBytes = v.dataQuotaGb > 0 ? Math.round(v.dataQuotaGb * 1024 ** 3) : 0;
    const remainingDataBytes =
      totalDataBytes > 0 ? Math.max(0, totalDataBytes - Math.max(0, Number(v.usedBytes) || 0)) : 0;
    const remainingTimeSeconds = Math.max(
      0,
      (Number(v.durationSeconds) || 0) - Math.max(0, Number(v.uptimeSeconds) || 0)
    );

    rowsByUsername.set(username.toLowerCase(), {
      username,
      password: v.password || v.code,
      package: v.planName || 'Default',
      service: v.serviceMode || 'hotspot',
      status: v.status || 'new',
      remaining_time_seconds: remainingTimeSeconds,
      remaining_data_bytes: remainingDataBytes,
      expiration_date: v.expiresAt || '',
      created_at: v.createdAt || new Date(nowMs).toISOString(),
    });
  }

  for (const sub of subscribers) {
    const username = (sub.username || '').trim();
    if (!username) continue;
    const key = username.toLowerCase();
    if (rowsByUsername.has(key)) continue;

    const expiryMs = sub.expiryDate ? Date.parse(sub.expiryDate) : NaN;
    const remainingTimeSeconds = Number.isFinite(expiryMs)
      ? Math.max(0, Math.floor((expiryMs - nowMs) / 1000))
      : 0;
    const status: RadiusVoucherStatus = sub.disabled
      ? 'blocked'
      : Number.isFinite(expiryMs) && expiryMs < nowMs
      ? 'expired'
      : sub.isOnline
      ? 'active'
      : 'new';

    rowsByUsername.set(key, {
      username,
      password: sub.password || sub.username,
      package: sub.planName || 'PPPoE',
      service: 'pppoe',
      status,
      remaining_time_seconds: remainingTimeSeconds,
      remaining_data_bytes: 0,
      expiration_date: sub.expiryDate || '',
      created_at: sub.createdAt || new Date(nowMs).toISOString(),
    });
  }

  for (const card of Object.values(cards || {})) {
    if (!card || !card.username) continue;
    const username = String(card.username).trim();
    if (!username) continue;
    const key = username.toLowerCase();
    if (rowsByUsername.has(key)) continue;
    rowsByUsername.set(key, {
      username,
      password: card.password || username,
      package: card.package || 'Default',
      service: card.service || 'hotspot',
      status: card.status || 'new',
      remaining_time_seconds: Math.max(0, Number(card.remaining_time_seconds) || 0),
      remaining_data_bytes: Math.max(0, Number(card.remaining_data_bytes) || 0),
      expiration_date: card.expiration_date || '',
      created_at: card.created_at || new Date(nowMs).toISOString(),
    });
  }

  return Array.from(rowsByUsername.values());
}

function escapeCsvCell(value: string | number): string {
  const raw = String(value ?? '');
  const s = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function serializeRadiusDmaCsv(rows: RadiusBackupCardRow[]): string {
  const headers = [
    'username',
    'password',
    'package',
    'service',
    'status',
    'remaining_time_seconds',
    'remaining_data_bytes',
    'expiration_date',
    'created_at',
  ];
  const lines = [headers.join(',')];
  for (const r of rows) {
    lines.push(
      [
        escapeCsvCell(r.username),
        escapeCsvCell(r.password),
        escapeCsvCell(r.package),
        escapeCsvCell(r.service),
        escapeCsvCell(r.status),
        escapeCsvCell(r.remaining_time_seconds),
        escapeCsvCell(r.remaining_data_bytes),
        escapeCsvCell(r.expiration_date),
        escapeCsvCell(r.created_at),
      ].join(',')
    );
  }
  return lines.join('\n');
}

function splitDelimitedLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }
    if (!inQuotes && ch === delimiter) {
      result.push(current.trim());
      current = '';
      continue;
    }
    current += ch;
  }
  result.push(current.trim());
  return result;
}

function detectDelimiter(sampleLine: string): string {
  const candidates = [',', ';', '\t', '|', ':'];
  let best = ',';
  let bestCount = 0;
  for (const delim of candidates) {
    const count = sampleLine.split(delim).length - 1;
    if (count > bestCount) {
      bestCount = count;
      best = delim;
    }
  }
  return best;
}

const KNOWN_HEADER_TOKENS = new Set([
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
  'password',
  'pass',
  'pwd',
  'secret',
  'package',
  'profile',
  'plan',
  'planname',
  'srvid',
  'srvname',
  'group',
  'groupname',
  'service',
  'servicemode',
  'status',
  'state',
  'enableuser',
  'enabled',
  'timeleft',
  'remainingtimeseconds',
  'uptimelimit',
  'sessiontimeout',
  'trafficleft',
  'remainingdatabytes',
  'downlimit',
  'datalimit',
  'expiration',
  'expirationdate',
  'expiresat',
  'expiry',
  'createdon',
  'createdat',
  'اسمالمستخدم',
  'اسمالبطاقة',
  'رقمالبطاقة',
  'الكرت',
  'الكود',
  'الاسم',
  'كلمةالمرور',
  'الباقة',
  'branch',
  'branchname',
  'branchid',
  'subbranch',
  'comment',
  'comments',
  'note',
  'notes',
  'الفرع',
  'اسمالفرع',
  'الشبكةالفرعية',
  'ملاحظات',
  'تعليق',
]);

function normalizeHeaderKey(raw: string): string {
  return String(raw || '')
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, '');
}

export function parseDmaDelimitedText(text: string): Record<string, string>[] {
  const cleanText = String(text || '').replace(/^\uFEFF/, '');
  const lines = cleanText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#'));

  if (lines.length === 0) return [];

  const delimiter = detectDelimiter(lines[0]);
  const firstCells = splitDelimitedLine(lines[0], delimiter);
  const hasHeader = firstCells.some((cell) => KNOWN_HEADER_TOKENS.has(normalizeHeaderKey(cell)));

  if (hasHeader) {
    const headers = firstCells.map((h) => h.trim());
    const out: Record<string, string>[] = [];
    for (let i = 1; i < lines.length; i += 1) {
      const cells = splitDelimitedLine(lines[i], delimiter);
      if (cells.every((c) => !c)) continue;
      const obj: Record<string, string> = {};
      headers.forEach((header, idx) => {
        if (header) {
          obj[header] = cells[idx] ?? '';
        }
      });
      out.push(obj);
    }
    return out;
  }

  // Headerless DMA / voucher list fallback:
  // Supports: "CODE" OR "USER,PASS,PACKAGE,TIME,DATA,EXPIRY[,BRANCH]" OR "USER:PASS"
  return lines.map((line) => {
    const lineDelim = detectDelimiter(line);
    const cells = lineDelim === ',' && !line.includes(',') ? [line] : splitDelimitedLine(line, lineDelim);
    return {
      username: cells[0] || '',
      password: cells[1] || cells[0] || '',
      package: cells[2] || '',
      remaining_time_seconds: cells[3] || '',
      remaining_data_bytes: cells[4] || '',
      expiration_date: cells[5] || '',
      ...(cells[6] ? { branch: cells[6] } : {}),
    };
  });
}

function pickField(row: Record<string, unknown>, aliases: string[]): unknown {
  const normalizedEntries = new Map<string, unknown>();
  for (const [k, v] of Object.entries(row)) {
    normalizedEntries.set(normalizeHeaderKey(k), v);
  }
  for (const alias of aliases) {
    const norm = normalizeHeaderKey(alias);
    if (normalizedEntries.has(norm)) {
      const val = normalizedEntries.get(norm);
      if (val !== undefined && val !== null && String(val).trim() !== '') {
        return val;
      }
    }
  }
  return '';
}

const NON_USERNAME_HEADER_TOKENS = new Set([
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
  'remainingtimeseconds',
  'timeleft',
  'uptimelimit',
  'sessiontimeout',
  'maxuptime',
  'limituptime',
  'durationseconds',
  'الوقتالمتبقي',
  'remainingdatabytes',
  'trafficleft',
  'downlimit',
  'datalimit',
  'quotabytes',
  'bytesleft',
  'dataquotabytes',
  'الحصةالمتبقية',
  'expirationdate',
  'expiration',
  'expiresat',
  'expires',
  'expiry',
  'validuntil',
  'تاريخالانتهاء',
  'createdat',
  'createdon',
  'created',
  'date',
  'تاريخالإنشاء',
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

function extractFallbackUsername(row: Record<string, unknown>): unknown {
  for (const [k, v] of Object.entries(row)) {
    const val = String(v ?? '').trim();
    if (!val) continue;
    if (!NON_USERNAME_HEADER_TOKENS.has(normalizeHeaderKey(k))) {
      return val;
    }
  }
  for (const v of Object.values(row)) {
    const val = String(v ?? '').trim();
    if (val) return val;
  }
  return '';
}

function buildAutoCreatedImportPlan(params: {
  name: string;
  service: 'hotspot' | 'pppoe' | 'both';
  durationSecondsHint: number;
  dataBytesHint: number;
  nowIso: string;
  existingIds: Set<string>;
}): RadiusPlan {
  const { name, service, durationSecondsHint, dataBytesHint, nowIso, existingIds } = params;
  const speedMatch = name.match(/(\d+(?:\.\d+)?)\s*(?:m|mb|mbps)/i);
  const downloadMbps = speedMatch ? Math.max(1, Math.min(1000, Math.round(Number(speedMatch[1])))) : 4;
  const uploadMbps = Math.max(1, Math.round(downloadMbps / 2));

  const effectiveSec = durationSecondsHint > 0 ? durationSecondsHint : 86400;
  let durationValue = 24;
  let durationUnit: 'hours' | 'days' | 'months' = 'hours';
  if (effectiveSec >= 30 * 86400 && effectiveSec % (30 * 86400) === 0) {
    durationUnit = 'months';
    durationValue = Math.max(1, Math.round(effectiveSec / (30 * 86400)));
  } else if (effectiveSec >= 86400) {
    durationUnit = 'days';
    durationValue = Math.max(1, Math.round(effectiveSec / 86400));
  } else {
    durationUnit = 'hours';
    durationValue = Math.max(1, Math.round(effectiveSec / 3600));
  }

  const baseSlug = sanitizeFirebaseCardKey(name).toLowerCase().slice(0, 32) || 'imported';
  let id = `rplan_imp_${baseSlug}`;
  let suffix = 2;
  while (existingIds.has(id)) {
    id = `rplan_imp_${baseSlug}_${suffix}`;
    suffix += 1;
  }
  existingIds.add(id);

  return {
    id,
    name: sanitizeInput(name) || name,
    serviceMode: service,
    downloadMbps,
    uploadMbps,
    validityMode: 'calendar',
    durationValue,
    durationUnit,
    durationSeconds: effectiveSec,
    dataQuotaGb: dataBytesHint > 0 ? Number((dataBytesHint / 1024 ** 3).toFixed(3)) : 0,
    sharedUsers: 1,
    price: 0,
    currency: 'USD',
    nightBoostEnabled: false,
    macLockEnabled: false,
    fupEnabled: false,
    rolloverEnabled: false,
    freezeOnOutage: false,
    antiSharingTtl: false,
    createdAt: nowIso,
  };
}

export function normalizeImportedCardRows(params: {
  rawRows: Record<string, unknown>[];
  plans: RadiusPlan[];
  overridePlanId?: string;
  nowIso?: string;
}): {
  rows: RadiusBackupCardRow[];
  vouchers: RadiusVoucher[];
  cardsMap: Record<string, RadiusCloudCardRecord>;
  skippedCount: number;
  autoCreatedPlans: RadiusPlan[];
} {
  const { rawRows, plans, overridePlanId, nowIso = new Date().toISOString() } = params;
  const nowMs = Date.parse(nowIso) || Date.now();
  const overridePlan = overridePlanId
    ? plans.find((p) => p.id === overridePlanId) || null
    : null;
  const fallbackPlan = overridePlan || plans[0] || null;
  const knownPlans: RadiusPlan[] = [...plans];
  const existingPlanIds = new Set<string>(knownPlans.map((p) => p.id));
  const autoCreatedPlans: RadiusPlan[] = [];

  const rows: RadiusBackupCardRow[] = [];
  const vouchers: RadiusVoucher[] = [];
  const cardsMap: Record<string, RadiusCloudCardRecord> = {};
  const seen = new Set<string>();
  let skippedCount = 0;

  for (let idx = 0; idx < rawRows.length; idx += 1) {
    const raw = rawRows[idx];
    if (!raw || typeof raw !== 'object') {
      skippedCount += 1;
      continue;
    }

    const pickedUsername = pickField(raw, [
      'username',
      'user',
      'user name',
      'name',
      'card',
      'code',
      'pin',
      'serial',
      'account',
      'id',
      'login',
      'اسم المستخدم',
      'اسم البطاقة',
      'رقم البطاقة',
      'الكرت',
      'الكود',
      'الاسم',
    ]);
    const rawUsername = String(pickedUsername ?? '').trim() !== ''
      ? pickedUsername
      : extractFallbackUsername(raw);
    const username = sanitizeInput(String(rawUsername || '')).trim();
    if (!username) {
      skippedCount += 1;
      continue;
    }

    const lowerUser = username.toLowerCase();
    if (seen.has(lowerUser)) {
      skippedCount += 1;
      continue;
    }
    seen.add(lowerUser);

    const rawPass = pickField(raw, ['password', 'pass', 'pwd', 'secret', 'كلمة المرور', 'كلمة السر']);
    const password = String(rawPass || '').trim() || username;

    const rawPkg = pickField(raw, [
      'package',
      'profile',
      'plan',
      'planname',
      'package/service',
      'srvid',
      'srvname',
      'group',
      'groupname',
      'الباقة',
      'البروفايل',
    ]);
    const importedPkgName = String(rawPkg || '').trim();

    const rawService = String(
      pickField(raw, ['service', 'servicemode', 'type', 'الخدمة']) || ''
    )
      .trim()
      .toLowerCase();
    const rawTime = pickField(raw, [
      'remaining_time_seconds',
      'timeleft',
      'uptime_limit',
      'session_timeout',
      'max_uptime',
      'limit_uptime',
      'duration_seconds',
      'الوقت المتبقي',
    ]);
    const parsedTime = parseFlexibleDurationSeconds(rawTime);
    const rawData = pickField(raw, [
      'remaining_data_bytes',
      'trafficleft',
      'downlimit',
      'datalimit',
      'quota_bytes',
      'bytes_left',
      'data_quota_bytes',
      'الحصة المتبقية',
    ]);
    const parsedDataBytes = parseFlexibleBytes(rawData);

    let matchedPlan: RadiusPlan | null = overridePlan;
    if (!matchedPlan) {
      if (importedPkgName) {
        matchedPlan =
          knownPlans.find(
            (p) =>
              p.name.trim().toLowerCase() === importedPkgName.toLowerCase() ||
              p.id.toLowerCase() === importedPkgName.toLowerCase()
          ) || null;
        if (!matchedPlan) {
          const inferredService: 'hotspot' | 'pppoe' | 'both' =
            rawService === 'pppoe' ? 'pppoe' : rawService === 'both' ? 'both' : 'hotspot';
          const created = buildAutoCreatedImportPlan({
            name: importedPkgName,
            service: inferredService,
            durationSecondsHint: parsedTime,
            dataBytesHint: parsedDataBytes,
            nowIso,
            existingIds: existingPlanIds,
          });
          knownPlans.push(created);
          autoCreatedPlans.push(created);
          matchedPlan = created;
        }
      } else {
        matchedPlan = fallbackPlan;
      }
    }

    const packageName = overridePlan
      ? overridePlan.name
      : importedPkgName || matchedPlan?.name || 'Imported';

    const service: 'hotspot' | 'pppoe' | 'both' =
      rawService === 'pppoe'
        ? 'pppoe'
        : rawService === 'both'
        ? 'both'
        : matchedPlan?.serviceMode || 'hotspot';

    const status = normalizeImportedStatus(
      pickField(raw, ['status', 'state', 'enableuser', 'enabled', 'active', 'الحالة'])
    );

    const planDurationSec = matchedPlan
      ? computeDurationSeconds(matchedPlan.durationValue, matchedPlan.durationUnit)
      : 86400;
    const remainingTimeSeconds =
      String(rawTime ?? '').trim() !== '' ? parsedTime : planDurationSec;

    const planDataBytes =
      matchedPlan && matchedPlan.dataQuotaGb > 0
        ? Math.round(matchedPlan.dataQuotaGb * 1024 ** 3)
        : 0;
    const remainingDataBytes =
      String(rawData ?? '').trim() !== '' ? parsedDataBytes : planDataBytes;

    const rawExpiry = pickField(raw, [
      'expiration_date',
      'expiration',
      'expires_at',
      'expires',
      'expiry',
      'valid_until',
      'تاريخ الانتهاء',
    ]);
    const expirationDate = String(rawExpiry || '').trim();

    const rawCreated = pickField(raw, ['created_at', 'createdon', 'created', 'date', 'تاريخ الإنشاء']);
    const createdAt = String(rawCreated || '').trim() || nowIso;

    const row: RadiusBackupCardRow = {
      username,
      password,
      package: packageName,
      service,
      status,
      remaining_time_seconds: remainingTimeSeconds,
      remaining_data_bytes: remainingDataBytes,
      expiration_date: expirationDate,
      created_at: createdAt,
    };
    rows.push(row);

    const firebaseKey = sanitizeFirebaseCardKey(username);
    const speedLabel = matchedPlan
      ? `${matchedPlan.downloadMbps}M/${matchedPlan.uploadMbps}M`
      : '4M/2M';

    cardsMap[firebaseKey] = {
      ...row,
      planId: matchedPlan?.id,
      speedLabel,
      price: matchedPlan?.price ?? 0,
      currency: matchedPlan?.currency ?? 'USD',
      paymentType: 'cash',
      updatedAt: nowMs,
    };

    const dataQuotaGb =
      remainingDataBytes > 0
        ? Number((remainingDataBytes / 1024 ** 3).toFixed(3))
        : matchedPlan?.dataQuotaGb ?? 0;

    vouchers.push({
      id: `imp_${firebaseKey}_${idx}`,
      code: username,
      password,
      usernameOnly: password === username,
      planId: matchedPlan?.id || 'imported',
      planName: packageName,
      serviceMode: service,
      speedLabel,
      validityMode: matchedPlan?.validityMode || 'calendar',
      durationLabelAr:
        remainingTimeSeconds >= 86400
          ? `${Math.max(1, Math.round(remainingTimeSeconds / 86400))} يوم`
          : `${Math.max(1, Math.round(remainingTimeSeconds / 3600))} ساعة`,
      durationLabelEn:
        remainingTimeSeconds >= 86400
          ? `${Math.max(1, Math.round(remainingTimeSeconds / 86400))}d`
          : `${Math.max(1, Math.round(remainingTimeSeconds / 3600))}h`,
      durationSeconds: remainingTimeSeconds || planDurationSec,
      dataQuotaGb,
      price: matchedPlan?.price ?? 0,
      currency: matchedPlan?.currency ?? 'USD',
      paymentType: 'cash',
      status,
      usedBytes: 0,
      uptimeSeconds: 0,
      expiresAt: expirationDate || undefined,
      createdAt,
    });
  }

  return { rows, vouchers, cardsMap, skippedCount, autoCreatedPlans };
}

