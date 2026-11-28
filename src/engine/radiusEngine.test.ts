import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SYSTEM_RADIUS_SETTINGS,
  buildRadiusCoaKickScript,
  buildRadiusLinkScript,
  buildRadiusUnlinkScript,
  buildSubscriberWhatsAppReminderUrl,
  computeDurationSeconds,
  computePlanRateLimitString,
  computeRadiusKpis,
  createSeedRadiusTenantData,
  generateRadiusVoucherBatch,
  getSubscriberLifecycleStatus,
} from './radiusEngine';

test('RADIUS Link & Unlink scripts strictly preserve existing RADIUS entries and local secrets', () => {
  const tenantUuid = 'tenant-alpha-991';
  const v7Link = buildRadiusLinkScript({
    osVersion: 'v7',
    tenantUuid,
    settings: DEFAULT_SYSTEM_RADIUS_SETTINGS,
    bruteForceShield: false,
  });

  assert.equal(v7Link.includes('address=204.152.220.44'), true);
  assert.equal(v7Link.includes('secret="ShabanRadius2026"'), true);
  assert.equal(v7Link.includes('comment="MikroCore_RADIUS"'), true);
  assert.equal(v7Link.includes('/radius incoming set accept=yes port=3799'), true);
  assert.equal(v7Link.includes(`nas-identifier=${tenantUuid}`), true);
  assert.equal(v7Link.includes('use-radius=yes'), true);
  assert.equal(v7Link.includes('/ip hotspot user add'), false);
  assert.equal(v7Link.includes('/ppp secret add'), false);
  assert.equal(v7Link.includes('connection-limit=25,32'), false);

  const v6WithShield = buildRadiusLinkScript({
    osVersion: 'v6',
    tenantUuid,
    bruteForceShield: true,
  });
  assert.equal(v6WithShield.includes('MikroCore_RADIUS_BruteForce'), true);
  assert.equal(v6WithShield.includes('RouterOS') || v6WithShield.includes('V6'), true);

  const unlink = buildRadiusUnlinkScript();
  assert.equal(unlink.includes('/radius remove [find comment="MikroCore_RADIUS"]'), true);
  assert.equal(unlink.includes('/radius remove [find]'), false);

  assert.equal(
    buildRadiusCoaKickScript('pppoe', 'ppp_ahmad').includes('/ppp active remove [find name="ppp_ahmad"]'),
    true
  );
  assert.equal(
    buildRadiusCoaKickScript('hotspot', 'MC-100').includes('/ip hotspot active remove [find user="MC-100"]'),
    true
  );
});

test('Seed RADIUS data strictly defaults all optional advanced toggles to OFF (false)', () => {
  const seed = createSeedRadiusTenantData('tenant-123');
  assert.equal(seed.setup.bruteForceShield, false);
  assert.equal(seed.plans.length >= 3, true);
  for (const plan of seed.plans) {
    assert.equal(plan.nightBoostEnabled, false);
    assert.equal(plan.macLockEnabled, false);
    assert.equal(plan.fupEnabled, false);
    assert.equal(plan.rolloverEnabled, false);
  }
});

test('Batch voucher generator creates unique vouchers up to 1000 with username-only and username+pass modes', () => {
  const seed = createSeedRadiusTenantData('tenant-abc');
  const plan = seed.plans[0];

  const userOnlyBatch = generateRadiusVoucherBatch({
    count: 50,
    prefix: 'SH-',
    codeLength: 6,
    charsetMode: 'numeric',
    usernameOnly: true,
    plan,
    paymentType: 'cash',
  });
  assert.equal(userOnlyBatch.length, 50);
  const codes = new Set(userOnlyBatch.map((v) => v.code));
  assert.equal(codes.size, 50);
  assert.equal(userOnlyBatch[0].code.startsWith('SH-'), true);
  assert.equal(userOnlyBatch[0].password, userOnlyBatch[0].code);
  assert.match(userOnlyBatch[0].code.slice(3), /^\d{6}$/);

  const userPassBatch = generateRadiusVoucherBatch({
    count: 15,
    prefix: 'VIP-',
    codeLength: 8,
    charsetMode: 'alphanumeric',
    usernameOnly: false,
    plan,
    paymentType: 'debt',
    reseller: seed.resellers[0],
  });
  assert.equal(userPassBatch.length, 15);
  assert.equal(userPassBatch[0].usernameOnly, false);
  assert.equal(userPassBatch[0].paymentType, 'debt');
  assert.equal(userPassBatch[0].resellerId, seed.resellers[0].id);
});

test('RADIUS KPIs, duration, rate-limit, and subscriber lifecycle compute accurately', () => {
  const nowMs = Date.UTC(2026, 10, 28, 12, 0, 0);
  const seed = createSeedRadiusTenantData('tenant-kpi');
  // Adjust dates relative to deterministic nowMs
  seed.subscribers[0].expiryDate = '2026-12-15';
  seed.subscribers[0].isOnline = true;
  seed.subscribers[1].expiryDate = '2026-11-28'; // expires within 24h
  seed.subscribers[1].isOnline = false;
  seed.subscribers[2].expiryDate = '2026-11-20'; // expired
  seed.subscribers[2].isOnline = false;

  const kpis = computeRadiusKpis({
    vouchers: seed.vouchers,
    subscribers: seed.subscribers,
    sessions: seed.sessions,
    nowMs,
  });

  assert.equal(kpis.onlineSubscribers, 1);
  assert.equal(kpis.unusedVouchers, 1);
  assert.equal(kpis.activeVouchers, 1);
  assert.equal(kpis.expiredCount >= 2, true);
  assert.equal(kpis.expiringSoon24hCount >= 1, true);
  assert.equal(kpis.cashRevenueByCurrency.USD > 0, true);
  assert.equal(kpis.debtRevenueByCurrency.USD > 0, true);

  assert.equal(computeDurationSeconds(24, 'hours'), 86400);
  assert.equal(computeDurationSeconds(7, 'days'), 7 * 86400);
  assert.equal(computeDurationSeconds(1, 'months'), 30 * 86400);

  assert.equal(
    computePlanRateLimitString({ downloadMbps: 10, uploadMbps: 4 }),
    '4M/10M'
  );
  assert.equal(
    computePlanRateLimitString({ downloadMbps: 10, uploadMbps: 4, burstDownMbps: 20, burstUpMbps: 8 }),
    '4M/10M 8M/20M 3M/8M 16/16 8'
  );

  const lcExpiring = getSubscriberLifecycleStatus(seed.subscribers[1], nowMs);
  assert.equal(lcExpiring.status, 'offline');
  assert.equal(lcExpiring.expiringSoon24h, true);

  const waUrl = buildSubscriberWhatsAppReminderUrl(seed.subscribers[0], 'Shaban Net');
  assert.equal(waUrl.startsWith('https://wa.me/963944123456?text='), true);
  assert.equal(decodeURIComponent(waUrl).includes('ppp_ahmad'), true);
});
