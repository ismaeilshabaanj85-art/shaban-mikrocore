import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SYSTEM_RADIUS_SETTINGS,
  buildHotspotQrLoginUrl,
  buildRadiusCoaKickScript,
  buildRadiusExportRows,
  buildRadiusLinkScript,
  buildRadiusUnlinkScript,
  buildSubscriberWhatsAppReminderUrl,
  computeDurationSeconds,
  computePlanRateLimitString,
  computeRadiusKpis,
  createSeedRadiusTenantData,
  detectHotspotLoginHost,
  generateRadiusVoucherBatch,
  getSubscriberLifecycleStatus,
  normalizeImportedCardRows,
  parseDmaDelimitedText,
  parseFlexibleBytes,
  parseFlexibleDurationSeconds,
  sanitizeFirebaseCardKey,
  serializeRadiusDmaCsv,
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

test('RADIUS export rows & DMA CSV serialize/parse round-trip cleanly with Excel & DMA aliases', () => {
  const seed = createSeedRadiusTenantData('tenant-backup');
  const exportRows = buildRadiusExportRows({
    vouchers: seed.vouchers,
    subscribers: seed.subscribers,
    nowMs: Date.UTC(2026, 10, 28, 12, 0, 0),
  });

  // 3 seed vouchers + 3 seed PPPoE subscribers
  assert.equal(exportRows.length, 6);
  const firstVoucher = exportRows.find((r) => r.username === seed.vouchers[0].code);
  assert.ok(firstVoucher);
  assert.equal(firstVoucher.remaining_time_seconds, seed.vouchers[0].durationSeconds);
  assert.equal(firstVoucher.remaining_data_bytes > 0, true);

  const csv = serializeRadiusDmaCsv(exportRows);
  assert.equal(csv.startsWith('username,password,package,service,status,remaining_time_seconds,remaining_data_bytes,expiration_date,created_at'), true);

  const reparsed = parseDmaDelimitedText(csv);
  assert.equal(reparsed.length, 6);
  const normalized = normalizeImportedCardRows({
    rawRows: reparsed,
    plans: seed.plans,
  });
  assert.equal(normalized.rows.length, 6);
  assert.equal(Object.keys(normalized.cardsMap).length, 6);
});

test('DMA CSV/TXT & Excel aliases parse time, data quota, headerless lists, and sanitize Firebase keys', () => {
  const seed = createSeedRadiusTenantData('tenant-import');
  const dmaCsv = [
    'user;pass;srvid;enableuser;timeleft;trafficleft;expiration',
    'card.01#test;sec123;Gold-8M;1;1d 02:00:00;10GB;2027-02-01',
    'card_02;sec456;UnknownPkg;0;3600;500MB;2027-03-01',
    'card_02;dup;UnknownPkg;0;3600;500MB;2027-03-01',
  ].join('\n');

  const parsedDma = parseDmaDelimitedText(dmaCsv);
  assert.equal(parsedDma.length, 3);

  const normalized = normalizeImportedCardRows({
    rawRows: parsedDma,
    plans: seed.plans,
  });
  assert.equal(normalized.rows.length, 2);
  assert.equal(normalized.skippedCount, 1);
  assert.equal(normalized.rows[0].remaining_time_seconds, 86400 + 7200);
  assert.equal(normalized.rows[0].remaining_data_bytes, 10 * 1024 ** 3);
  assert.equal(normalized.rows[0].status, 'active');
  assert.equal(normalized.rows[1].status, 'blocked');
  assert.equal(normalized.rows[1].remaining_data_bytes, 500 * 1024 ** 2);

  const sanitizedKey = sanitizeFirebaseCardKey('card.01#test');
  assert.equal(/[.$#[\]/]/.test(sanitizedKey), false);
  assert.ok(normalized.cardsMap[sanitizedKey]);

  // Headerless TXT lines & override package test
  const headerless = parseDmaDelimitedText('PIN1001:PASS1\nPIN1002\n');
  const overrideRes = normalizeImportedCardRows({
    rawRows: headerless,
    plans: seed.plans,
    overridePlanId: seed.plans[1].id,
  });
  assert.equal(overrideRes.rows.length, 2);
  assert.equal(overrideRes.rows[0].package, seed.plans[1].name);
  assert.equal(overrideRes.rows[1].password, 'PIN1002');

  assert.equal(parseFlexibleDurationSeconds('48h'), 48 * 3600);
  assert.equal(parseFlexibleBytes('2.5G'), Math.round(2.5 * 1024 ** 3));
});

test('buildRadiusLinkScript reads routerboard serial-number with software-id fallback, sets /radius nas-identifier, and uploads serial when routerId is set', () => {
  const tenantUuid = 'tenant-serial-1';
  const script = buildRadiusLinkScript({
    osVersion: 'v7',
    tenantUuid,
    routerId: 'router_main_1',
    settings: DEFAULT_SYSTEM_RADIUS_SETTINGS,
    bruteForceShield: false,
  });

  assert.equal(script.includes('[/system routerboard get serial-number]'), true);
  assert.equal(script.includes('[/system license get software-id]'), true);
  assert.equal(script.includes('nas-identifier=$effectiveNas'), true);
  assert.equal(script.includes(`nas-identifier=${tenantUuid}`), true);
  assert.equal(
    script.includes(
      'https://shaban-mikrocore-default-rtdb.firebaseio.com/routers/tenant-serial-1/router_main_1/serial.json'
    ),
    true
  );
});

test('normalizeImportedCardRows detects Arabic headers, falls back to first non-empty column, and auto-creates missing profiles', () => {
  const seed = createSeedRadiusTenantData('tenant-ar-import');
  const rawRows = [
    {
      'رقم البطاقة': 'AR-1001',
      'كلمة المرور': 'PASS-1',
      'الباقة': 'Ultra-20M',
      'الوقت': '48h',
      'البيانات': '15GB',
    },
    {
      unrecognized_code_header: 'COL1-9902',
      notes: 'batch_jan',
      package: 'Ultra-20M',
    },
  ];

  const res = normalizeImportedCardRows({
    rawRows,
    plans: seed.plans,
  });

  assert.equal(res.rows.length, 2);
  assert.equal(res.vouchers[0].code, 'AR-1001');
  assert.equal(res.vouchers[0].password, 'PASS-1');
  assert.equal(res.vouchers[1].code, 'COL1-9902');
  assert.equal(res.autoCreatedPlans.length, 1);
  assert.equal(res.autoCreatedPlans[0].name, 'Ultra-20M');
  assert.equal(res.vouchers[0].planId, res.autoCreatedPlans[0].id);
  assert.equal(res.vouchers[1].planId, res.autoCreatedPlans[0].id);
});

test('Three-mode voucher generator (qr_only / pin_only / user_pass) and Hotspot host auto-detection work cleanly', () => {
  const seed = createSeedRadiusTenantData('tenant-qr');
  const plan = seed.plans[0];

  const qrBatch = generateRadiusVoucherBatch({
    count: 5,
    prefix: 'QR-',
    codeLength: 6,
    charsetMode: 'alphanumeric',
    usernameOnly: false,
    voucherMode: 'qr_only',
    plan,
    paymentType: 'cash',
  });
  assert.equal(qrBatch.length, 5);
  assert.equal(qrBatch[0].voucherMode, 'qr_only');
  assert.equal(qrBatch[0].usernameOnly, false);
  assert.notEqual(qrBatch[0].password, qrBatch[0].code);

  const pinBatch = generateRadiusVoucherBatch({
    count: 3,
    prefix: 'PIN-',
    codeLength: 6,
    charsetMode: 'numeric',
    usernameOnly: true,
    voucherMode: 'pin_only',
    plan,
    paymentType: 'cash',
  });
  assert.equal(pinBatch[0].voucherMode, 'pin_only');
  assert.equal(pinBatch[0].usernameOnly, true);
  assert.equal(pinBatch[0].password, pinBatch[0].code);

  // Hotspot host auto-detection priority
  const detectedFromSessions = detectHotspotLoginHost({
    activeSessions: [{ type: 'hotspot', address: '10.50.0.24' }],
    routerHost: '192.168.88.1',
  });
  assert.equal(detectedFromSessions.host, '10.50.0.1');
  assert.equal(detectedFromSessions.source, 'sessions');

  const detectedFromIpTable = detectHotspotLoginHost({
    ipTable: [{ address: '10.90.0.15', source: 'dhcp' }],
  });
  assert.equal(detectedFromIpTable.host, '10.90.0.1');
  assert.equal(detectedFromIpTable.source, 'gateway');

  const detectedFallback = detectHotspotLoginHost({});
  assert.equal(detectedFallback.host, 'hotspot.local');
  assert.equal(detectedFallback.source, 'fallback');

  const qrUrl = buildHotspotQrLoginUrl(detectedFromSessions.host, qrBatch[0].code, qrBatch[0].password);
  assert.equal(
    qrUrl,
    `http://10.50.0.1/login?username=${encodeURIComponent(qrBatch[0].code)}&password=${encodeURIComponent(qrBatch[0].password)}`
  );
});
