import {
  CurrencyCode,
  RadiusCardDesignConfig,
  RadiusDurationUnit,
  RadiusPlan,
  RadiusPppoeSubscriber,
  RadiusReseller,
  RadiusSessionLog,
  RadiusSetupState,
  RadiusTenantData,
  RadiusVoucher,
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
  settings?: SystemRadiusSettings;
  bruteForceShield?: boolean;
}): string {
  const cfg = params.settings || DEFAULT_SYSTEM_RADIUS_SETTINGS;
  const serverIp = sanitizeCliToken(cfg.serverIp || DEFAULT_SYSTEM_RADIUS_SETTINGS.serverIp, '204.152.220.44');
  const sharedSecret = sanitizeCliToken(cfg.sharedSecret || DEFAULT_SYSTEM_RADIUS_SETTINGS.sharedSecret, 'ShabanRadius2026');
  const coaPort = Math.max(1024, Math.min(65535, Number(cfg.coaPort) || 3799));
  const safeTenant = sanitizeCliToken(params.tenantUuid, 'tenant');

  const lines: string[] = [
    `# === Shaban Cloud RADIUS | Universal Link (${params.osVersion.toUpperCase()}) ===`,
    `# Tenant Isolation NAS-Identifier: ${safeTenant}`,
    `:do { /radius remove [find comment="${RADIUS_DATA_COMMENT}"] } on-error={}`,
    `/radius add service=ppp,hotspot address=${serverIp} secret="${sharedSecret}" timeout=3s comment="${RADIUS_DATA_COMMENT}"`,
    `/radius incoming set accept=yes port=${coaPort}`,
    `:do { /ip hotspot profile set [find] use-radius=yes radius-accounting=yes radius-interim-update=5m nas-port-type=wireless-802.11 } on-error={ :do { /ip hotspot profile set [find] use-radius=yes radius-accounting=yes } on-error={} }`,
    `:do { /ip hotspot profile set [find] radius-location-id="${safeTenant}" radius-location-name="${safeTenant}" } on-error={}`,
    `:do { /radius set [find comment="${RADIUS_DATA_COMMENT}"] src-address=0.0.0.0 } on-error={}`,
    `:do { /ppp aaa set use-radius=yes accounting=yes interim-update=5m } on-error={}`,
    `:do { /system note set note="nas-identifier=${safeTenant}" } on-error={}`,
    `:do { /ip firewall filter remove [find comment="${RADIUS_BRUTEFORCE_COMMENT}"] } on-error={}`,
  ];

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

export function generateRadiusVoucherBatch(params: {
  count: number;
  prefix: string;
  codeLength: number;
  charsetMode: 'numeric' | 'alphanumeric';
  usernameOnly: boolean;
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
    const password = params.usernameOnly ? code : randomToken(Math.max(4, safeLen - 1));
    out.push({
      id: generateUUID(),
      code,
      password,
      usernameOnly: params.usernameOnly,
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
