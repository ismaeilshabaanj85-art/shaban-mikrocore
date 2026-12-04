import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CPE_PROXY_FIRST_CLICK_WAIT_MS,
  CPE_PROXY_SRC_NAT_COMMAND,
  CPE_UI_BASE_URL,
  FIREBASE_RTDB_URL,
  applySubscriptionExtension,
  buildCpeProxyUrl,
  buildCpeUiPortalUrl,
  cloudBatchPatchRadiusCards,
  cloudBindBranchRouterSerialIfUnbound,
  cloudBindRouterSerialIfUnbound,
  cloudClearAdminRateLimit,
  cloudDeleteBranch,
  cloudDeleteFtthItem,
  cloudDeleteTenant,
  cloudFetchAdminCredentials,
  cloudFetchAdminRateLimit,
  cloudFetchAllBoundRouterSerials,
  cloudFetchAllBranches,
  cloudFetchAllTenants,
  cloudFetchAllTenantUidsShallow,
  cloudFetchBranchBoundRouterSerial,
  cloudFetchBranchData,
  cloudFetchBranchLiveStatus,
  cloudFetchFtthData,
  cloudFetchRouterInventory,
  cloudFetchRouterTelemetry,
  cloudFetchRouterTopology,
  cloudFetchSubReseller,
  cloudFetchSystemAiConfig,
  cloudFetchSystemBroadcast,
  cloudFetchSystemWireGuardConfig,
  cloudFetchTenant,
  cloudFetchTenantVpnRecord,
  cloudInitializeAdminCredentials,
  cloudLogAdminFailedAttempt,
  cloudPatchBranch,
  cloudPatchSubReseller,
  cloudPatchTenant,
  cloudPublishSystemBroadcast,
  cloudPutBranch,
  cloudPutFtthItem,
  cloudPutSubReseller,
  cloudPutTenant,
  cloudRequestInventorySync,
  cloudResetBoundRouterSerial,
  cloudSaveAdminRateLimit,
  cloudSaveBranchRadiusSection,
  cloudSaveSystemAiConfig,
  cloudSaveSystemWireGuardConfig,
  cloudSaveTenantVpnRecord,
  cloudSaveTenantWgPublicKey,
  cloudSendAndAwaitRouterCommand,
  cloudSendFtthOltCommand,
  cloudSyncTenantSubscriptionStatus,
  cloudUpdateAdminCredentials,
  computeSubscriptionDisplayStatus,
  detectIpConflicts,
  ensureCpeProxyNatRuleOnce,
  evaluateRouterAlerts,
  fromCloudTenantRecord,
  getCpeProxyNatStorageKey,
  getRadiusBranchCloudBase,
  getRouterCloudBase,
  getTenantUserCloudUrl,
  hasCpeProxyNatRuleBeenSent,
  isTelemetryFresh,
  openCpeProxyRouterTab,
  parseRouterOsPingMs,
  parseTelemetryNumber,
  sanitizeFirebasePathKey,
  sendCloudCommand,
  toCloudTenantRecord,
  validateTenantLoginState,
  verifyAdminCredentialsAgainstRecord,
} from './firebaseCloud';
import { fetchRouterSerialViaRest } from '../engine/networkEngine';
import { evaluateAdminLoginFailure, createEmptyAdminLockoutState, sha256Hex } from './security';
import { CustomerAccount, RouterProfile } from '../types/mikrocore';

test('toCloudTenantRecord and fromCloudTenantRecord round-trip RTDB tenant schema cleanly', async () => {
  const passwordHash = await sha256Hex('ClientPass#123');
  const account: CustomerAccount = {
    id: 'acc-1',
    tenantUuid: 'uuid-tenant-1',
    username: 'StarNet_SY',
    passwordHash,
    customerName: 'شبكة النجم السريع',
    maxRouters: 10,
    expiryDate: '2027-06-01',
    status: 'active',
    createdAt: '2026-11-27T00:00:00.000Z',
  };

  assert.equal(FIREBASE_RTDB_URL, 'https://shaban-mikrocore-default-rtdb.firebaseio.com');

  const cloud = toCloudTenantRecord(account);
  assert.equal(cloud.username, 'starnet_sy');
  assert.equal(cloud.networkName, 'شبكة النجم السريع');
  assert.equal(cloud.expiresAt, '2027-06-01');
  assert.equal(cloud.isActive, true);
  assert.equal(cloud.passwordHash, passwordHash);

  const restored = fromCloudTenantRecord(cloud, 'starnet_sy');
  assert.ok(restored);
  assert.equal(restored.username, 'starnet_sy');
  assert.equal(restored.customerName, 'شبكة النجم السريع');
  assert.equal(restored.expiryDate, '2027-06-01');
  assert.equal(restored.status, 'active');
  assert.equal(restored.tenantUuid, 'uuid-tenant-1');
});

test('validateTenantLoginState enforces password, active status, and subscription expiry', async () => {
  const goodHash = await sha256Hex('Secret123');
  const badHash = await sha256Hex('WrongPass');

  const base: CustomerAccount = {
    id: 'acc-2',
    tenantUuid: 'uuid-2',
    username: 'syria_wisp',
    passwordHash: goodHash,
    customerName: 'Syria WISP',
    maxRouters: 5,
    expiryDate: '2026-12-31',
    status: 'active',
    createdAt: '2026-11-01T00:00:00.000Z',
  };

  assert.deepEqual(validateTenantLoginState(base, goodHash, '2026-11-27'), { ok: true });
  assert.deepEqual(validateTenantLoginState(base, badHash, '2026-11-27'), {
    ok: false,
    reason: 'invalid',
  });
  assert.deepEqual(
    validateTenantLoginState({ ...base, status: 'suspended' }, goodHash, '2026-11-27'),
    { ok: false, reason: 'suspended' }
  );
  assert.deepEqual(
    validateTenantLoginState({ ...base, expiryDate: '2026-11-26' }, goodHash, '2026-11-27'),
    { ok: false, reason: 'expired' }
  );
});

test('getRouterCloudBase and isTelemetryFresh validate Cloud Agent telemetry paths and 60s window', () => {
  const base = getRouterCloudBase('tenant-uuid-1', 'router_1');
  assert.equal(
    base,
    'https://shaban-mikrocore-default-rtdb.firebaseio.com/routers/tenant-uuid-1/router_1'
  );

  const now = 1_700_000_000_000;
  assert.equal(isTelemetryFresh({ board: 'RB1100AHx4', timestamp: now - 15_000 }, now), true);
  assert.equal(isTelemetryFresh({ board: 'RB1100AHx4', timestamp: now - 65_000 }, now), false);
  assert.equal(isTelemetryFresh({ board: '', timestamp: now }, now), false);
  assert.equal(isTelemetryFresh(null, now), false);
});

test('cloudFetchRouterTelemetry and cloudSendAndAwaitRouterCommand interact with RTDB endpoints cleanly', async () => {
  const originalFetch = globalThis.fetch;
  const calls: Array<{ url: string; method: string; body?: string }> = [];
  let commandPollCount = 0;

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method || 'GET';
    calls.push({ url, method, body: typeof init?.body === 'string' ? init.body : undefined });

    if (url.endsWith('/telemetry.json') && method === 'GET') {
      return new Response(
        JSON.stringify({
          board: 'RB1100AHx4',
          version: '7.16',
          cpu: 28,
          freeMem: 3000000000,
          totalMem: 4000000000,
          uptime: '5d 04:10:00',
          hotspot: 85,
          ppp: 32,
          timestamp: Date.now() - 4000,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (url.endsWith('/command.json') && method === 'PUT') {
      return new Response(JSON.stringify('/system note set note="ok"'), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (url.endsWith('/command.json') && method === 'GET') {
      commandPollCount += 1;
      return new Response(JSON.stringify(null), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return new Response('null', { status: 404 });
  }) as typeof fetch;

  try {
    const telRes = await cloudFetchRouterTelemetry('tenant-abc', 'r1');
    assert.equal(telRes.ok, true);
    assert.equal(telRes.isFresh, true);
    assert.equal(telRes.telemetry?.board, 'RB1100AHx4');
    assert.equal(telRes.telemetry?.hotspot, 85);

    let queuedCallbackFired = false;
    const cmdRes = await cloudSendAndAwaitRouterCommand(
      'tenant-abc',
      'r1',
      '/ip hotspot user add name="MC-100"',
      () => {
        queuedCallbackFired = true;
      }
    );

    assert.equal(queuedCallbackFired, true);
    assert.equal(cmdRes.ok, true);
    assert.equal(cmdRes.executed, true);
    assert.equal(commandPollCount, 1);
    assert.equal(calls.some((c) => c.method === 'PUT' && c.url.endsWith('/command.json')), true);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('parseTelemetryNumber, parseRouterOsPingMs, detectIpConflicts, and evaluateRouterAlerts handle edge cases accurately', () => {
  assert.equal(parseTelemetryNumber(null), null);
  assert.equal(parseTelemetryNumber('null'), null);
  assert.equal(parseTelemetryNumber('none'), null);
  assert.equal(parseTelemetryNumber(42), 42);
  assert.equal(parseTelemetryNumber('42C'), 42);
  assert.equal(parseTelemetryNumber('24.2V'), 24.2);

  assert.equal(parseRouterOsPingMs(null), null);
  assert.equal(parseRouterOsPingMs('timeout'), null);
  assert.equal(parseRouterOsPingMs(24), 24);
  assert.equal(parseRouterOsPingMs('24ms'), 24);
  assert.equal(parseRouterOsPingMs('00:00:00.024'), 24);
  assert.equal(parseRouterOsPingMs('450us'), 1);

  const conflicts = detectIpConflicts([
    { address: '192.168.88.10', mac: 'AA:BB:CC:00:00:01', hostName: 'PC1', status: 'bound' },
    { address: '192.168.88.10', mac: 'AA:BB:CC:00:00:02', hostName: 'Intruder', status: 'arp' },
    { address: '192.168.88.11', mac: 'AA:BB:CC:00:00:03', hostName: 'Phone', status: 'bound' },
    { address: '192.168.88.11', mac: 'aa:bb:cc:00:00:03', hostName: 'Phone', status: 'arp' },
  ]);
  assert.deepEqual(conflicts, ['192.168.88.10']);

  const offlineAlerts = evaluateRouterAlerts({
    telemetry: null,
    routerName: 'Tower-A',
    isConnected: false,
    wasConnected: true,
    nowMs: 1000,
  });
  assert.equal(offlineAlerts.some((a) => a.id === 'router_offline'), true);

  const criticalAlerts = evaluateRouterAlerts({
    telemetry: {
      board: 'RB5009',
      version: '7.16',
      cpu: 91,
      freeMem: 512000,
      totalMem: 1024000,
      uptime: '1d',
      temp: 71,
      volt: 24,
      rxBps: 50_000_000,
      txBps: 10_000_000,
      pingMs: 185,
      interfaces: [{ name: 'ether1-WAN', running: false }],
      hotspot: 10,
      ppp: 5,
      active_sessions: [],
      timestamp: 1000,
    },
    routerName: 'Tower-A',
    isConnected: true,
    wasConnected: true,
    nowMs: 1000,
  });
  assert.equal(criticalAlerts.some((a) => a.id === 'high_latency'), true);
  assert.equal(criticalAlerts.some((a) => a.id === 'wan_down_ether1-WAN'), true);
  assert.equal(criticalAlerts.some((a) => a.id === 'high_cpu'), true);
  assert.equal(criticalAlerts.some((a) => a.id === 'high_temp'), true);

  const timeoutAlerts = evaluateRouterAlerts({
    telemetry: {
      board: 'hEX',
      version: '6.49',
      cpu: 15,
      freeMem: 100,
      totalMem: 256,
      uptime: '2h',
      temp: null,
      volt: 21.8,
      rxBps: 1000,
      txBps: 500,
      pingMs: null,
      interfaces: [{ name: 'ether1-WAN', running: true }],
      hotspot: 0,
      ppp: 0,
      active_sessions: [],
      timestamp: 1000,
    },
    routerName: 'Tower-B',
    isConnected: true,
    wasConnected: true,
    lowVoltageThreshold: 22.5,
    nowMs: 1000,
  });
  assert.equal(timeoutAlerts.some((a) => a.id === 'wan_packet_loss'), true);
  assert.equal(timeoutAlerts.some((a) => a.id === 'low_battery_voltage'), true);
});

test('cloudFetchRouterInventory, cloudRequestInventorySync, and system broadcast endpoints work via mocked fetch', async () => {
  const originalFetch = globalThis.fetch;
  let storedBroadcast: Record<string, unknown> | null = null;

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method || 'GET';

    if (url.endsWith('/command.json') && method === 'PUT') {
      return new Response(init?.body || '""', { status: 200 });
    }
    if (url.endsWith('/command.json') && method === 'GET') {
      return new Response('null', { status: 200 });
    }
    if (url.endsWith('/inventory.json') && method === 'GET') {
      return new Response(
        JSON.stringify({
          injected_accounts: [{ name: 'MC-101', type: 'hotspot', profile: '8M-Plus', disabled: false }],
          dishes: [{ identity: 'Dish-North', address: '10.10.1.5', mac: 'AA:11:22:33:44:55', interface: 'ether2', platform: 'MikroTik' }],
          ip_table: [{ address: '192.168.88.20', mac: '11:22:33:44:55:66', hostName: 'Client', status: 'bound' }],
          logs: [{ time: '10:00:00', topics: 'hotspot,info', message: 'MC-101 logged in' }],
          timestamp: 1_700_000_000_000,
        }),
        { status: 200 }
      );
    }
    if (url.endsWith('/system_broadcast.json') && method === 'PUT') {
      storedBroadcast = JSON.parse(String(init?.body || '{}'));
      return new Response(JSON.stringify(storedBroadcast), { status: 200 });
    }
    if (url.endsWith('/system_broadcast.json') && method === 'GET') {
      return new Response(JSON.stringify(storedBroadcast), { status: 200 });
    }
    return new Response('null', { status: 404 });
  }) as typeof fetch;

  try {
    const invOnly = await cloudFetchRouterInventory('tenant-x', 'r1');
    assert.equal(invOnly.ok, true);
    assert.equal(invOnly.inventory?.injected_accounts.length, 1);
    assert.equal(invOnly.inventory?.dishes[0].identity, 'Dish-North');

    let queued = false;
    const syncRes = await cloudRequestInventorySync('tenant-x', 'r1', () => {
      queued = true;
    });
    assert.equal(queued, true);
    assert.equal(syncRes.ok, true);
    assert.equal(syncRes.executed, true);
    assert.equal(syncRes.inventory?.logs[0].message, 'MC-101 logged in');

    const pubRes = await cloudPublishSystemBroadcast('تحديث v2.5', 'تمت إضافة مراقبة الصحون');
    assert.equal(pubRes.ok, true);
    assert.ok(pubRes.broadcast?.id);

    const fetched = await cloudFetchSystemBroadcast();
    assert.equal(fetched.ok, true);
    assert.equal(fetched.broadcast?.title, 'تحديث v2.5');
    assert.equal(fetched.broadcast?.message, 'تمت إضافة مراقبة الصحون');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('cloudFetchRouterTopology fetches structured topology.json cleanly', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.endsWith('/topology.json')) {
      return new Response(
        JSON.stringify({
          routerInfo: { board: 'RB4011', version: '7.16', cpu: 20, freeMem: 500000, totalMem: 1000000 },
          interfaces: [{ name: 'ether1', type: 'ether', running: true, disabled: false, rxByte: 100, txByte: 50 }],
          neighbors: [],
          timestamp: 1700000000000,
        }),
        { status: 200 }
      );
    }
    return new Response('null', { status: 404 });
  }) as typeof fetch;

  try {
    const res = await cloudFetchRouterTopology('tenant-topo', 'r1');
    assert.equal(res.ok, true);
    assert.ok(res.raw);
    assert.equal((res.raw?.routerInfo as { board: string }).board, 'RB4011');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('cloudFetchTenantVpnRecord and cloudSaveTenantVpnRecord persist vpnPass and vpnClientPass under /users/{tenantUuid}', async () => {
  const originalFetch = globalThis.fetch;
  let storedUserRecord: Record<string, unknown> | null = null;

  assert.equal(
    getTenantUserCloudUrl('tenant-abc-123'),
    `${FIREBASE_RTDB_URL}/users/tenant-abc-123.json`
  );

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method || 'GET';
    if (url.endsWith('/users/tenant-abc-123.json') && method === 'PATCH') {
      storedUserRecord = JSON.parse(String(init?.body || '{}'));
      return new Response(JSON.stringify(storedUserRecord), { status: 200 });
    }
    if (url.endsWith('/users/tenant-abc-123.json') && method === 'GET') {
      return new Response(JSON.stringify(storedUserRecord), { status: 200 });
    }
    return new Response('null', { status: 404 });
  }) as typeof fetch;

  try {
    const saveRes = await cloudSaveTenantVpnRecord('tenant-abc-123', {
      vpnPass: 'RtrPass999',
      vpnClientPass: 'CliPass888',
      routerUser: 'rtr_tenantabc123',
      clientUser: 'usr_tenantabc123',
      cleanId: 'tenantabc123',
    });
    assert.equal(saveRes.ok, true);

    const fetchRes = await cloudFetchTenantVpnRecord('tenant-abc-123');
    assert.equal(fetchRes.ok, true);
    assert.equal(fetchRes.vpnPass, 'RtrPass999');
    assert.equal(fetchRes.vpnClientPass, 'CliPass888');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('WireGuard system settings, 10.201 address, and /users/{tenantUuid}/wgPublicKey persist via RTDB', async () => {
  const originalFetch = globalThis.fetch;
  let wgSettings: Record<string, unknown> | null = null;
  let tenantRecord: Record<string, unknown> | null = null;
  let directWgPublicKey: unknown = null;

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method || 'GET';
    if (url.endsWith('/system_settings/wireguard.json') && method === 'PUT') {
      wgSettings = JSON.parse(String(init?.body || '{}'));
      return new Response(JSON.stringify(wgSettings), { status: 200 });
    }
    if (url.endsWith('/system_settings/wireguard.json') && method === 'GET') {
      return new Response(JSON.stringify(wgSettings), { status: 200 });
    }
    if (url.endsWith('/users/tenant-wg-1/wgPublicKey.json') && method === 'PUT') {
      directWgPublicKey = JSON.parse(String(init?.body || '""'));
      return new Response(JSON.stringify(directWgPublicKey), { status: 200 });
    }
    if (url.endsWith('/users.json?shallow=true') && method === 'GET') {
      return new Response(JSON.stringify({ 'tenant-wg-0': true, 'tenant-wg-1': true }), { status: 200 });
    }
    if (url.endsWith('/users/tenant-wg-1.json') && method === 'PATCH') {
      tenantRecord = JSON.parse(String(init?.body || '{}'));
      return new Response(JSON.stringify(tenantRecord), { status: 200 });
    }
    if (url.endsWith('/users/tenant-wg-1.json') && method === 'GET') {
      return new Response(JSON.stringify(tenantRecord), { status: 200 });
    }
    return new Response('null', { status: 404 });
  }) as typeof fetch;

  try {
    const uids = await cloudFetchAllTenantUidsShallow();
    assert.deepEqual(uids, ['tenant-wg-0', 'tenant-wg-1']);

    const saveSys = await cloudSaveSystemWireGuardConfig('PCc4kmHhuN3geEvc3n9dQOPnF1+dvp+BP06kvYwOinI=');
    assert.equal(saveSys.ok, true);

    const fetchSys = await cloudFetchSystemWireGuardConfig();
    assert.equal(fetchSys.ok, true);
    assert.equal(fetchSys.config?.serverPublicKey, 'PCc4kmHhuN3geEvc3n9dQOPnF1+dvp+BP06kvYwOinI=');

    const saveTenant = await cloudSaveTenantVpnRecord('tenant-wg-1', {
      vpnPass: 'RtrPass',
      vpnClientPass: 'CliPass',
      routerUser: 'rtr_tenantwg1',
      clientUser: 'usr_tenantwg1',
      cleanId: 'tenantwg1',
      wgPrivateKey: 'PRIV_KEY_BASE64==',
      wgPublicKey: 'PUB_KEY_BASE64==',
      vpnSubnet: 18,
      wgAddress: '10.201.18.2/32',
    });
    assert.equal(saveTenant.ok, true);

    const pubSave = await cloudSaveTenantWgPublicKey('tenant-wg-1', 'PUB_KEY_BASE64==');
    assert.equal(pubSave.ok, true);
    assert.equal(directWgPublicKey, 'PUB_KEY_BASE64==');

    const fetchTenant = await cloudFetchTenantVpnRecord('tenant-wg-1');
    assert.equal(fetchTenant.ok, true);
    assert.equal(fetchTenant.vpnSubnet, 18);
    assert.equal(fetchTenant.wgSubnet, 18);
    assert.equal(fetchTenant.wgAddress, '10.201.18.2/32');
    assert.equal(fetchTenant.wgPrivateKey, 'PRIV_KEY_BASE64==');
    assert.equal(fetchTenant.wgPublicKey, 'PUB_KEY_BASE64==');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('cloudBatchPatchRadiusCards executes fast atomic PATCH to /radius_data/{tenantUuid}/cards.json', async () => {
  const originalFetch = globalThis.fetch;
  const patchCalls: Array<{ url: string; method: string; keys: string[] }> = [];

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method || 'GET';
    const body = JSON.parse(String(init?.body || '{}')) as Record<string, unknown>;
    patchCalls.push({ url, method, keys: Object.keys(body) });
    return new Response(JSON.stringify(body), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;

  try {
    const cardsMap: Record<string, import('../types/mikrocore').RadiusCloudCardRecord> = {};
    for (let i = 0; i < 250; i += 1) {
      cardsMap[`CARD_${i}`] = {
        username: `CARD_${i}`,
        password: `P${i}`,
        package: 'Gold-8M',
        service: 'hotspot',
        status: 'new',
        remaining_time_seconds: 86400,
        remaining_data_bytes: 5_000_000_000,
        expiration_date: '2027-01-01',
        created_at: '2026-11-29T00:00:00.000Z',
        updatedAt: Date.now(),
      };
    }

    const res = await cloudBatchPatchRadiusCards('tenant-batch-1', cardsMap, 150);
    assert.equal(res.ok, true);
    assert.equal(res.count, 250);
    assert.equal(res.batches, 2);
    assert.equal(patchCalls.length, 2);
    assert.equal(patchCalls[0].method, 'PATCH');
    assert.equal(
      patchCalls[0].url,
      'https://shaban-mikrocore-default-rtdb.firebaseio.com/radius_data/tenant-batch-1/cards.json'
    );
    assert.equal(patchCalls[0].keys.length, 150);
    assert.equal(patchCalls[1].keys.length, 100);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('cloudBindRouterSerialIfUnbound prevents overwriting a different serial and cloudResetBoundRouterSerial clears both paths', async () => {
  const originalFetch = globalThis.fetch;
  let userSerial: string | null = null;
  let radiusSerial: string | null = null;
  const usersMap: Record<string, Record<string, unknown>> = {};

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method || 'GET';

    if (url.endsWith('/users/tenant-ser-1/bound_router_serial.json')) {
      if (method === 'GET') return new Response(JSON.stringify(userSerial), { status: 200 });
      if (method === 'DELETE') {
        userSerial = null;
        delete usersMap['tenant-ser-1'];
        return new Response('null', { status: 200 });
      }
    }
    if (url.endsWith('/radius_data/tenant-ser-1/bound_router_serial.json')) {
      if (method === 'GET') return new Response(JSON.stringify(radiusSerial), { status: 200 });
      if (method === 'DELETE') {
        radiusSerial = null;
        return new Response('null', { status: 200 });
      }
    }
    if (url.endsWith('/users/tenant-ser-1.json') && method === 'PATCH') {
      const body = JSON.parse(String(init?.body || '{}')) as { bound_router_serial?: string };
      if (body.bound_router_serial) {
        userSerial = body.bound_router_serial;
        usersMap['tenant-ser-1'] = { bound_router_serial: userSerial };
      }
      return new Response(JSON.stringify(body), { status: 200 });
    }
    if (url.endsWith('/radius_data/tenant-ser-1.json') && method === 'PATCH') {
      const body = JSON.parse(String(init?.body || '{}')) as { bound_router_serial?: string };
      if (body.bound_router_serial) radiusSerial = body.bound_router_serial;
      return new Response(JSON.stringify(body), { status: 200 });
    }
    if (url.endsWith('/users.json') && method === 'GET') {
      return new Response(JSON.stringify(usersMap), { status: 200 });
    }
    return new Response('null', { status: 200 });
  }) as typeof fetch;

  try {
    // 1. Bind initial serial
    const bind1 = await cloudBindRouterSerialIfUnbound('tenant-ser-1', 'RB4011-AA11BB22');
    assert.equal(bind1.ok, true);
    assert.equal(userSerial, 'RB4011-AA11BB22');
    assert.equal(radiusSerial, 'RB4011-AA11BB22');

    // 2. Verify all-bound serials map
    const listRes = await cloudFetchAllBoundRouterSerials();
    assert.equal(listRes.ok, true);
    assert.equal(listRes.serialsByTenant['tenant-ser-1'], 'RB4011-AA11BB22');

    // 3. Reject binding a different serial without overwriting
    const conflictRes = await cloudBindRouterSerialIfUnbound('tenant-ser-1', 'CHR-NEW9999');
    assert.equal(conflictRes.ok, false);
    assert.equal(conflictRes.conflict, true);
    assert.equal(conflictRes.boundSerial, 'RB4011-AA11BB22');
    assert.equal(userSerial, 'RB4011-AA11BB22');

    // 4. Reset serial clears both Firebase paths and allows binding new router
    const resetRes = await cloudResetBoundRouterSerial('tenant-ser-1');
    assert.equal(resetRes.ok, true);
    assert.equal(userSerial, null);
    assert.equal(radiusSerial, null);

    const bind2 = await cloudBindRouterSerialIfUnbound('tenant-ser-1', 'CHR-NEW9999');
    assert.equal(bind2.ok, true);
    assert.equal(userSerial, 'CHR-NEW9999');
    assert.equal(radiusSerial, 'CHR-NEW9999');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('fetchRouterSerialViaRest falls back from /system/routerboard serial-number to /system/license software-id for CHR/x86', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    const targetUrl = String((init?.headers as Record<string, string>)['X-Target-Url'] || '');
    if (targetUrl.endsWith('/rest/system/routerboard')) {
      return new Response(JSON.stringify({ 'routerboard': 'no', 'serial-number': '' }), { status: 200 });
    }
    if (targetUrl.endsWith('/rest/system/license')) {
      return new Response(JSON.stringify({ 'software-id': 'CHR-X86-AB12', level: 'p10' }), { status: 200 });
    }
    return new Response('null', { status: 404 });
  }) as typeof fetch;

  try {
    const router: RouterProfile = {
      id: 'r-chr-1',
      name: 'CHR-Core',
      model: 'CHR',
      osVersion: 'v7',
      connectionMethod: 'static_ip',
      host: '198.51.100.10',
      port: 443,
      apiUser: 'admin',
      apiPassword: 'secret',
      useHttps: true,
      status: 'connected',
    };
    const serial = await fetchRouterSerialViaRest(router);
    assert.equal(serial, 'CHR-X86-AB12');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Subscription expiry preserves RADIUS data intact and extension automatically resumes active status', async () => {
  const originalFetch = globalThis.fetch;
  const radiusNode: Record<string, unknown> = {
    cards: { CARD100: { username: 'CARD100', status: 'new' } },
    plans: [{ id: 'p1', name: 'Gold' }],
  };

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method || 'GET';
    if (url.endsWith('/radius_data/tenant-sub-1.json') && method === 'PATCH') {
      const patch = JSON.parse(String(init?.body || '{}')) as Record<string, unknown>;
      Object.assign(radiusNode, patch);
      return new Response(JSON.stringify(radiusNode), { status: 200 });
    }
    if (url.endsWith('/users/tenant-sub-1.json') && method === 'PATCH') {
      return new Response(String(init?.body || '{}'), { status: 200 });
    }
    return new Response('null', { status: 404 });
  }) as typeof fetch;

  try {
    const expiredAccount: CustomerAccount = {
      id: 'c1',
      tenantUuid: 'tenant-sub-1',
      username: 'sub1',
      passwordHash: 'hash',
      customerName: 'Sub One',
      maxRouters: 3,
      expiryDate: '2026-11-01',
      status: 'suspended',
      createdAt: '2026-01-01T00:00:00.000Z',
    };

    assert.equal(computeSubscriptionDisplayStatus({ status: 'active', expiryDate: '2026-11-01' }, '2026-11-30'), 'expired');

    // Extending expiry automatically resumes active status
    const resumed = applySubscriptionExtension(expiredAccount, '2026-12-30', '2026-11-30');
    assert.equal(resumed.status, 'active');
    assert.equal(resumed.expiryDate, '2026-12-30');
    assert.equal(computeSubscriptionDisplayStatus(resumed, '2026-11-30'), 'active');

    // Syncing status uses PATCH only, keeping existing RADIUS cards & plans 100% intact
    const syncRes = await cloudSyncTenantSubscriptionStatus('tenant-sub-1', 'active', '2026-12-30');
    assert.equal(syncRes.ok, true);
    assert.equal(radiusNode.subscriptionStatus, 'active');
    assert.deepEqual(radiusNode.cards, { CARD100: { username: 'CARD100', status: 'new' } });
    assert.deepEqual(radiusNode.plans, [{ id: 'p1', name: 'Gold' }]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Firebase admin_security salted credentials initialize, verify, update, and enforce rate limits cleanly', async () => {
  const originalFetch = globalThis.fetch;
  let storedCreds: Record<string, unknown> | null = null;
  let storedRateLimit: Record<string, unknown> | null = null;
  const failedAttemptLogs: Array<Record<string, unknown>> = [];

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method || 'GET';

    if (url.endsWith('/admin_security/credentials.json')) {
      if (method === 'GET') return new Response(JSON.stringify(storedCreds), { status: 200 });
      if (method === 'PUT') {
        storedCreds = JSON.parse(String(init?.body || 'null'));
        return new Response(JSON.stringify(storedCreds), { status: 200 });
      }
    }
    if (url.endsWith('/admin_security/rate_limit.json')) {
      if (method === 'GET') return new Response(JSON.stringify(storedRateLimit), { status: 200 });
      if (method === 'PUT') {
        storedRateLimit = JSON.parse(String(init?.body || 'null'));
        return new Response(JSON.stringify(storedRateLimit), { status: 200 });
      }
      if (method === 'DELETE') {
        storedRateLimit = null;
        return new Response('null', { status: 200 });
      }
    }
    if (url.endsWith('/admin_security/failed_attempts.json') && method === 'POST') {
      failedAttemptLogs.push(JSON.parse(String(init?.body || '{}')));
      return new Response(JSON.stringify({ name: `log_${failedAttemptLogs.length}` }), { status: 200 });
    }
    return new Response('null', { status: 404 });
  }) as typeof fetch;

  try {
    // 1. Initially unconfigured
    const initial = await cloudFetchAdminCredentials();
    assert.equal(initial.ok, true);
    assert.equal(initial.credentials, null);

    // 2. First-run initialize with salted SHA-256
    const initRes = await cloudInitializeAdminCredentials('NocRootAdmin', 'StrongInitPass#1');
    assert.equal(initRes.ok, true);
    const savedRecord = storedCreds as Record<string, unknown> | null;
    assert.ok(savedRecord);
    assert.equal(savedRecord.algorithm, 'SHA-256-salted');
    assert.notEqual(savedRecord.passwordHash, 'StrongInitPass#1');

    // Prevent double-initialize overwrite
    const dupInit = await cloudInitializeAdminCredentials('attacker', 'AttackerPass#9');
    assert.equal(dupInit.ok, false);
    assert.equal(dupInit.alreadyExists, true);

    // 3. Verify credentials
    const fetched = await cloudFetchAdminCredentials();
    assert.ok(fetched.credentials);
    assert.equal(
      await verifyAdminCredentialsAgainstRecord(fetched.credentials, 'nocrootadmin', 'StrongInitPass#1'),
      true
    );
    assert.equal(
      await verifyAdminCredentialsAgainstRecord(fetched.credentials, 'nocrootadmin', 'WrongPass'),
      false
    );

    // 4. Update username & password requires valid current password
    const badUpdate = await cloudUpdateAdminCredentials({
      currentPassword: 'WrongCurrentPassword',
      newUsername: 'updatedroot',
      newPassword: 'NewStrongPass#2026',
    });
    assert.equal(badUpdate.ok, false);
    assert.equal(badUpdate.reason, 'invalid_current');

    const goodUpdate = await cloudUpdateAdminCredentials({
      currentPassword: 'StrongInitPass#1',
      newUsername: 'UpdatedRoot',
      newPassword: 'NewStrongPass#2026',
    });
    assert.equal(goodUpdate.ok, true);
    assert.equal(goodUpdate.updatedUsername, 'updatedroot');

    const refetched = await cloudFetchAdminCredentials();
    assert.ok(refetched.credentials);
    assert.equal(
      await verifyAdminCredentialsAgainstRecord(refetched.credentials, 'updatedroot', 'NewStrongPass#2026'),
      true
    );
    assert.equal(
      await verifyAdminCredentialsAgainstRecord(refetched.credentials, 'nocrootadmin', 'StrongInitPass#1'),
      false
    );

    // 5. Rate-limit & failed attempt timestamp persistence
    let lockState = createEmptyAdminLockoutState();
    for (let i = 0; i < 3; i++) {
      const ts = 1_700_000_000_000 + i * 1000;
      lockState = evaluateAdminLoginFailure(lockState, ts);
      await cloudLogAdminFailedAttempt({
        timestamp: ts,
        attemptsCount: lockState.failedAttempts,
        lockedUntil: lockState.lockedUntil,
      });
    }
    assert.equal(failedAttemptLogs.length, 3);
    assert.ok(lockState.lockedUntil);
    await cloudSaveAdminRateLimit(lockState);

    const fetchedLock = await cloudFetchAdminRateLimit();
    assert.equal(fetchedLock.ok, true);
    assert.equal(fetchedLock.state?.failedAttempts, 3);
    assert.equal(fetchedLock.state?.lockedUntil, lockState.lockedUntil);

    await cloudClearAdminRateLimit();
    const clearedLock = await cloudFetchAdminRateLimit();
    assert.equal(clearedLock.state?.failedAttempts, 0);
    assert.equal(clearedLock.state?.lockedUntil, null);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Master Reseller accountType, Sub-Reseller auth, branch RTDB sync, live 60s status, and branch serial binding work cleanly', async () => {
  const originalFetch = globalThis.fetch;
  const subResellers: Record<string, Record<string, unknown>> = {};
  const branches: Record<string, Record<string, unknown>> = {};
  const routersByBranch: Record<string, Record<string, unknown>> = {};

  const resellerAccount: CustomerAccount = {
    id: 'res-1',
    tenantUuid: 'master-uuid-1',
    username: 'MasterISP',
    passwordHash: 'hash-master',
    customerName: 'Master Network',
    maxRouters: 20,
    expiryDate: '2027-12-31',
    status: 'active',
    accountType: 'reseller',
    createdAt: '2026-11-30T00:00:00.000Z',
  };
  const cloudRec = toCloudTenantRecord(resellerAccount);
  assert.equal(cloudRec.accountType, 'reseller');
  const restoredReseller = fromCloudTenantRecord(cloudRec, 'masterisp');
  assert.equal(restoredReseller?.accountType, 'reseller');

  const standardRec = toCloudTenantRecord({ ...resellerAccount, accountType: undefined });
  assert.equal(standardRec.accountType, 'standard');
  assert.equal(fromCloudTenantRecord({ ...cloudRec, accountType: undefined }, 'std')?.accountType, 'standard');

  assert.equal(
    getRadiusBranchCloudBase('master-uuid-1', 'br_north'),
    'https://shaban-mikrocore-default-rtdb.firebaseio.com/radius_data/master-uuid-1/branches/br_north'
  );

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method || 'GET';

    const subMatch = url.match(/\/sub_resellers\/([^/.]+)\.json$/);
    if (subMatch) {
      const key = decodeURIComponent(subMatch[1]);
      if (method === 'PUT') {
        subResellers[key] = JSON.parse(String(init?.body || '{}'));
        return new Response(JSON.stringify(subResellers[key]), { status: 200 });
      }
      if (method === 'PATCH') {
        subResellers[key] = { ...(subResellers[key] || {}), ...JSON.parse(String(init?.body || '{}')) };
        return new Response(JSON.stringify(subResellers[key]), { status: 200 });
      }
      if (method === 'GET') {
        return new Response(JSON.stringify(subResellers[key] || null), { status: 200 });
      }
    }

    if (url.endsWith('/radius_data/master-uuid-1/branches.json') && method === 'GET') {
      return new Response(JSON.stringify(branches), { status: 200 });
    }

    const brSectionMatch = url.match(/\/radius_data\/master-uuid-1\/branches\/([^/]+)\/([^/.]+)\.json$/);
    if (brSectionMatch) {
      const bId = decodeURIComponent(brSectionMatch[1]);
      const sec = decodeURIComponent(brSectionMatch[2]);
      if (method === 'GET') {
        return new Response(JSON.stringify(branches[bId]?.[sec] ?? null), { status: 200 });
      }
      if (method === 'PUT') {
        branches[bId] = { ...(branches[bId] || {}), [sec]: JSON.parse(String(init?.body || 'null')) };
        return new Response(JSON.stringify(branches[bId][sec]), { status: 200 });
      }
    }

    const brRootMatch = url.match(/\/radius_data\/master-uuid-1\/branches\/([^/.]+)\.json$/);
    if (brRootMatch) {
      const bId = decodeURIComponent(brRootMatch[1]);
      if (method === 'GET') {
        return new Response(JSON.stringify(branches[bId] || null), { status: 200 });
      }
      if (method === 'PUT') {
        branches[bId] = JSON.parse(String(init?.body || '{}'));
        return new Response(JSON.stringify(branches[bId]), { status: 200 });
      }
      if (method === 'PATCH') {
        branches[bId] = { ...(branches[bId] || {}), ...JSON.parse(String(init?.body || '{}')) };
        return new Response(JSON.stringify(branches[bId]), { status: 200 });
      }
    }

    if (url.endsWith('/routers/br_north.json') && method === 'GET') {
      return new Response(JSON.stringify(routersByBranch['br_north'] || null), { status: 200 });
    }

    return new Response('null', { status: 404 });
  }) as typeof fetch;

  try {
    const putSub = await cloudPutSubReseller({
      username: 'north_sub',
      passwordHash: 'sub-hash-1',
      parentTenantUuid: 'master-uuid-1',
      branchId: 'br_north',
      branchName: 'North Branch',
      status: 'active',
      expiryDate: '2027-12-31',
      createdAt: '2026-11-30T00:00:00.000Z',
    });
    assert.equal(putSub.ok, true);

    const putBranch = await cloudPutBranch('master-uuid-1', {
      branchId: 'br_north',
      parentTenantUuid: 'master-uuid-1',
      branchName: 'North Branch',
      username: 'north_sub',
      status: 'active',
      createdAt: '2026-11-30T00:00:00.000Z',
      setup: { linked: false, bruteForceShield: false },
      plans: [],
      vouchers: [],
      subscribers: [],
      resellers: [],
      sessions: [],
      cardDesign: {
        template: 'cyber_modern',
        paperMode: 'a4_24',
        networkName: 'North Branch',
        supportPhone: '',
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
      },
    });
    assert.equal(putBranch.ok, true);

    const fetchedSub = await cloudFetchSubReseller('north_sub');
    assert.equal(fetchedSub.ok, true);
    assert.equal(fetchedSub.subReseller?.branchId, 'br_north');
    assert.equal(fetchedSub.subReseller?.status, 'active');

    const allBranches = await cloudFetchAllBranches('master-uuid-1');
    assert.equal(allBranches.ok, true);
    assert.equal(allBranches.branches.length, 1);

    await cloudPatchSubReseller('north_sub', { status: 'paused' });
    await cloudPatchBranch('master-uuid-1', 'br_north', { status: 'paused' });
    assert.equal((await cloudFetchSubReseller('north_sub')).subReseller?.status, 'paused');
    assert.equal((await cloudFetchBranchData('master-uuid-1', 'br_north')).branch?.status, 'paused');

    await cloudSaveBranchRadiusSection('master-uuid-1', 'br_north', 'vouchers', [
      {
        id: 'bv1',
        code: 'BR-1001',
        password: 'BR-1001',
        usernameOnly: true,
        planId: 'p1',
        planName: '4M-Day',
        serviceMode: 'hotspot',
        speedLabel: '4M/2M',
        validityMode: 'calendar',
        durationLabelAr: '1 يوم',
        durationLabelEn: '1d',
        durationSeconds: 86400,
        dataQuotaGb: 2,
        price: 2,
        currency: 'USD',
        paymentType: 'cash',
        status: 'new',
        usedBytes: 0,
        uptimeSeconds: 0,
        createdAt: '2026-11-30T00:00:00.000Z',
      },
    ]);
    const refreshedBranch = await cloudFetchBranchData('master-uuid-1', 'br_north');
    assert.equal(refreshedBranch.branch?.vouchers?.length, 1);
    assert.equal(refreshedBranch.branch?.vouchers?.[0]?.code, 'BR-1001');

    const now = 1_700_000_000_000;
    routersByBranch['br_north'] = {
      router_sandbox_1: {
        serial: 'BR-SERIAL-7788',
        telemetry: {
          board: 'hAP ac2',
          timestamp: now - 25_000,
        },
      },
    };
    const liveOnline = await cloudFetchBranchLiveStatus('br_north', now);
    assert.equal(liveOnline.ok, true);
    assert.equal(liveOnline.status.online, true);
    assert.equal(liveOnline.status.serialNumber, 'BR-SERIAL-7788');

    const liveOffline = await cloudFetchBranchLiveStatus('br_north', now + 90_000);
    assert.equal(liveOffline.status.online, false);

    const bBind1 = await cloudBindBranchRouterSerialIfUnbound('master-uuid-1', 'br_north', 'BR-SERIAL-7788');
    assert.equal(bBind1.ok, true);
    assert.equal((await cloudFetchBranchBoundRouterSerial('master-uuid-1', 'br_north')).boundSerial, 'BR-SERIAL-7788');

    const bConflict = await cloudBindBranchRouterSerialIfUnbound('master-uuid-1', 'br_north', 'OTHER-999');
    assert.equal(bConflict.ok, false);
    assert.equal(bConflict.conflict, true);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Super Admin tenant persistence writes /users/{uid} + /tenants/{uid}, preserves reseller on reload, and permanently DELETEs all paths', async () => {
  const originalFetch = globalThis.fetch;
  const usersStore: Record<string, Record<string, unknown>> = {
    '11111111-1111-4111-8111-111111111111': {
      wgPublicKey: 'PRESERVED_WG_KEY',
      vpnSubnet: 19,
    },
  };
  const tenantsStore: Record<string, Record<string, unknown>> = {};
  const radiusStore: Record<string, Record<string, unknown>> = {
    '11111111-1111-4111-8111-111111111111': { cards: { c1: { code: 'CARD1' } } },
    '22222222-2222-4222-8222-222222222222': { cards: { c2: { code: 'CARD2' } } },
  };
  const deletedUrls: string[] = [];
  let failDeleteForUid = '';

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = String(input);
    const method = (init?.method || 'GET').toUpperCase();
    const jsonRes = (body: unknown, status = 200) =>
      new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
      });

    if (url === `${FIREBASE_RTDB_URL}/tenants.json` && method === 'GET') {
      return jsonRes(tenantsStore);
    }
    if (url === `${FIREBASE_RTDB_URL}/users.json` && method === 'GET') {
      return jsonRes(usersStore);
    }

    const userMatch = url.match(/\/users\/([^/]+)\.json$/);
    if (userMatch) {
      const uid = decodeURIComponent(userMatch[1]);
      if (method === 'PATCH') {
        const body = JSON.parse(String(init?.body || '{}')) as Record<string, unknown>;
        usersStore[uid] = { ...(usersStore[uid] || {}), ...body };
        return jsonRes(usersStore[uid]);
      }
      if (method === 'PUT') {
        const body = JSON.parse(String(init?.body || '{}')) as Record<string, unknown>;
        usersStore[uid] = body;
        return jsonRes(usersStore[uid]);
      }
      if (method === 'DELETE') {
        deletedUrls.push(`/users/${uid}.json`);
        if (failDeleteForUid && uid === failDeleteForUid) {
          return jsonRes({ error: 'Simulated RTDB failure' }, 500);
        }
        delete usersStore[uid];
        return jsonRes(null);
      }
      if (method === 'GET') {
        return jsonRes(usersStore[uid] ?? null);
      }
    }

    const tenantMatch = url.match(/\/tenants\/([^/]+)\.json$/);
    if (tenantMatch) {
      const key = decodeURIComponent(tenantMatch[1]);
      if (method === 'GET') {
        return jsonRes(tenantsStore[key] ?? null);
      }
      if (method === 'PUT') {
        const body = JSON.parse(String(init?.body || '{}')) as Record<string, unknown>;
        tenantsStore[key] = body;
        return jsonRes(tenantsStore[key]);
      }
      if (method === 'PATCH') {
        const body = JSON.parse(String(init?.body || '{}')) as Record<string, unknown>;
        tenantsStore[key] = { ...(tenantsStore[key] || {}), ...body };
        return jsonRes(tenantsStore[key]);
      }
      if (method === 'DELETE') {
        deletedUrls.push(`/tenants/${key}.json`);
        delete tenantsStore[key];
        return jsonRes(null);
      }
    }

    const radiusMatch = url.match(/\/radius_data\/([^/]+)\.json$/);
    if (radiusMatch) {
      const uid = decodeURIComponent(radiusMatch[1]);
      if (method === 'DELETE') {
        deletedUrls.push(`/radius_data/${uid}.json`);
        delete radiusStore[uid];
        return jsonRes(null);
      }
    }

    return jsonRes(null);
  }) as typeof fetch;

  try {
    const passHash = await sha256Hex('ResellerPass#1');
    const resellerAcc: CustomerAccount = {
      id: '11111111-1111-4111-8111-111111111111',
      tenantUuid: '11111111-1111-4111-8111-111111111111',
      username: 'master_reseller',
      passwordHash: passHash,
      customerName: 'شبكة الموزع الرئيسي',
      maxRouters: 10,
      expiryDate: '2027-01-01',
      status: 'active',
      accountType: 'reseller',
      createdAt: '2026-11-30T01:00:00.000Z',
    };
    const standardAcc: CustomerAccount = {
      id: '22222222-2222-4222-8222-222222222222',
      tenantUuid: '22222222-2222-4222-8222-222222222222',
      username: 'std_user',
      passwordHash: passHash,
      customerName: 'شبكة عادية',
      maxRouters: 3,
      expiryDate: '2027-01-01',
      status: 'active',
      accountType: 'standard',
      createdAt: '2026-11-30T02:00:00.000Z',
    };

    const putReseller = await cloudPutTenant(resellerAcc);
    const putStandard = await cloudPutTenant(standardAcc);
    assert.equal(putReseller.ok, true);
    assert.equal(putStandard.ok, true);

    // /users/{uid} has full record + reseller accountType while preserving sibling VPN keys
    const savedUser = usersStore['11111111-1111-4111-8111-111111111111'];
    assert.equal(savedUser.accountType, 'reseller');
    assert.equal(savedUser.username, 'master_reseller');
    assert.equal(savedUser.wgPublicKey, 'PRESERVED_WG_KEY');
    assert.equal(savedUser.vpnSubnet, 19);
    // /tenants/{tenantUuid} also has complete record
    assert.equal(tenantsStore['11111111-1111-4111-8111-111111111111']?.accountType, 'reseller');
    assert.equal(tenantsStore['master_reseller']?.accountType, 'reseller');

    // Simulate reload where /tenants/{username} lacks accountType or only /users/{uid} has reseller
    tenantsStore['master_reseller'] = {
      ...tenantsStore['master_reseller'],
      accountType: 'standard',
    };
    const fetchedAll = await cloudFetchAllTenants();
    assert.equal(fetchedAll.ok, true);
    assert.equal(fetchedAll.tenants.length, 2);
    const reloadedReseller = fetchedAll.tenants.find((t) => t.username === 'master_reseller');
    const reloadedStandard = fetchedAll.tenants.find((t) => t.username === 'std_user');
    assert.equal(reloadedReseller?.accountType, 'reseller');
    assert.equal(reloadedStandard?.accountType, 'standard');

    // cloudPatchTenant propagates status/expiry updates to /users/{uid}, /tenants/{uid}, and /tenants/{username}
    const patchRes = await cloudPatchTenant(
      'master_reseller',
      { isActive: false, status: 'suspended' },
      '11111111-1111-4111-8111-111111111111'
    );
    assert.equal(patchRes.ok, true);
    assert.equal(usersStore['11111111-1111-4111-8111-111111111111'].isActive, false);
    assert.equal(tenantsStore['11111111-1111-4111-8111-111111111111'].isActive, false);

    // Failed DELETE aborts cleanly and reports ok: false
    failDeleteForUid = '11111111-1111-4111-8111-111111111111';
    const failedDel = await cloudDeleteTenant('master_reseller', '11111111-1111-4111-8111-111111111111');
    assert.equal(failedDel.ok, false);
    failDeleteForUid = '';
    deletedUrls.length = 0;

    // Successful permanent DELETE wipes /users/{uid}, /tenants/{uid}, /radius_data/{uid}, and /tenants/{username}
    const delRes = await cloudDeleteTenant('std_user', '22222222-2222-4222-8222-222222222222');
    assert.equal(delRes.ok, true);
    assert.ok(deletedUrls.includes('/users/22222222-2222-4222-8222-222222222222.json'));
    assert.ok(deletedUrls.includes('/tenants/22222222-2222-4222-8222-222222222222.json'));
    assert.ok(deletedUrls.includes('/radius_data/22222222-2222-4222-8222-222222222222.json'));
    assert.ok(deletedUrls.includes('/tenants/std_user.json'));

    // Reload after delete never resurrects std_user
    const afterDelete = await cloudFetchAllTenants();
    assert.equal(afterDelete.ok, true);
    assert.equal(afterDelete.tenants.length, 1);
    assert.equal(afterDelete.tenants[0].username, 'master_reseller');
    assert.equal(afterDelete.tenants[0].accountType, 'reseller');
    const lookupDeleted = await cloudFetchTenant('std_user');
    assert.equal(lookupDeleted.ok, true);
    assert.equal(lookupDeleted.tenant, null);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('sanitizeFirebasePathKey and tenant/sub-reseller RTDB helpers support dots, spaces, Arabic, and special symbols while preserving exact username', async () => {
  const originalFetch = globalThis.fetch;
  const usersStore: Record<string, Record<string, unknown>> = {};
  const tenantsStore: Record<string, Record<string, unknown>> = {};
  const subResellersStore: Record<string, Record<string, unknown>> = {};
  const requestedKeys: string[] = [];

  // Unit checks for sanitizeFirebasePathKey
  assert.equal(sanitizeFirebasePathKey('ali.shaban'), 'ali_shaban');
  assert.equal(sanitizeFirebasePathKey('ali shaban 2026'), 'ali_shaban_2026');
  assert.equal(sanitizeFirebasePathKey('أحمد.الشبكة 1'), 'أحمد_الشبكة_1');
  assert.equal(sanitizeFirebasePathKey('net#1$[test]/v2\\x'), 'net_1_test_v2_x');
  assert.equal(/[.$#[\]/\\\s]/.test(sanitizeFirebasePathKey('a.b#c$d[e]/f g')), false);

  const assertValidRtdbKey = (key: string) => {
    assert.equal(/[.$#[\]/\\\s\u0000-\u001f\u007f]/.test(key), false, `Forbidden char in RTDB key: ${key}`);
  };

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = String(input);
    const method = (init?.method || 'GET').toUpperCase();
    const jsonRes = (body: unknown, status = 200) =>
      new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
      });

    if (url === `${FIREBASE_RTDB_URL}/tenants.json` && method === 'GET') {
      return jsonRes(tenantsStore);
    }
    if (url === `${FIREBASE_RTDB_URL}/users.json` && method === 'GET') {
      return jsonRes(usersStore);
    }
    if (url === `${FIREBASE_RTDB_URL}/sub_resellers.json` && method === 'GET') {
      return jsonRes(subResellersStore);
    }

    const userMatch = url.match(/\/users\/([^/]+)\.json$/);
    if (userMatch) {
      const key = decodeURIComponent(userMatch[1]);
      assertValidRtdbKey(key);
      requestedKeys.push(`/users/${key}`);
      if (method === 'PATCH') {
        usersStore[key] = { ...(usersStore[key] || {}), ...JSON.parse(String(init?.body || '{}')) };
        return jsonRes(usersStore[key]);
      }
      if (method === 'PUT') {
        usersStore[key] = JSON.parse(String(init?.body || '{}'));
        return jsonRes(usersStore[key]);
      }
      if (method === 'DELETE') {
        delete usersStore[key];
        return jsonRes(null);
      }
      if (method === 'GET') return jsonRes(usersStore[key] ?? null);
    }

    const tenantMatch = url.match(/\/tenants\/([^/]+)\.json$/);
    if (tenantMatch) {
      const key = decodeURIComponent(tenantMatch[1]);
      assertValidRtdbKey(key);
      requestedKeys.push(`/tenants/${key}`);
      if (method === 'PUT') {
        tenantsStore[key] = JSON.parse(String(init?.body || '{}'));
        return jsonRes(tenantsStore[key]);
      }
      if (method === 'PATCH') {
        tenantsStore[key] = { ...(tenantsStore[key] || {}), ...JSON.parse(String(init?.body || '{}')) };
        return jsonRes(tenantsStore[key]);
      }
      if (method === 'DELETE') {
        delete tenantsStore[key];
        return jsonRes(null);
      }
      if (method === 'GET') return jsonRes(tenantsStore[key] ?? null);
    }

    const subMatch = url.match(/\/sub_resellers\/([^/]+)\.json$/);
    if (subMatch) {
      const key = decodeURIComponent(subMatch[1]);
      assertValidRtdbKey(key);
      requestedKeys.push(`/sub_resellers/${key}`);
      if (method === 'PUT') {
        subResellersStore[key] = JSON.parse(String(init?.body || '{}'));
        return jsonRes(subResellersStore[key]);
      }
      if (method === 'PATCH') {
        subResellersStore[key] = { ...(subResellersStore[key] || {}), ...JSON.parse(String(init?.body || '{}')) };
        return jsonRes(subResellersStore[key]);
      }
      if (method === 'GET') return jsonRes(subResellersStore[key] ?? null);
    }

    const radiusMatch = url.match(/\/radius_data\/([^/]+)\.json$/);
    if (radiusMatch && method === 'DELETE') {
      return jsonRes(null);
    }

    return jsonRes(null, 404);
  }) as typeof fetch;

  try {
    const passHash = await sha256Hex('Pass#2026');
    const specialTenants: CustomerAccount[] = [
      {
        id: 't-dot',
        tenantUuid: 'uuid.with.dots',
        username: 'Ali.Shaban',
        passwordHash: passHash,
        customerName: 'شبكة علي',
        maxRouters: 5,
        expiryDate: '2027-12-31',
        status: 'active',
        accountType: 'standard',
        createdAt: '2026-11-30T00:00:00.000Z',
      },
      {
        id: 't-ar',
        tenantUuid: '33333333-3333-4333-8333-333333333333',
        username: 'أحمد.نت 2026',
        passwordHash: passHash,
        customerName: 'شبكة أحمد',
        maxRouters: 8,
        expiryDate: '2027-12-31',
        status: 'active',
        accountType: 'reseller',
        createdAt: '2026-11-30T01:00:00.000Z',
      },
      {
        id: 't-sym',
        tenantUuid: '44444444-4444-4444-8444-444444444444',
        username: 'net#1$[core]/v2',
        passwordHash: passHash,
        customerName: 'Core Sym',
        maxRouters: 3,
        expiryDate: '2027-12-31',
        status: 'active',
        accountType: 'standard',
        createdAt: '2026-11-30T02:00:00.000Z',
      },
    ];

    for (const acc of specialTenants) {
      const res = await cloudPutTenant(acc);
      assert.equal(res.ok, true);
    }

    // Saved keys are sanitized, while exact `username` inside each record is preserved
    assert.equal(usersStore['uuid_with_dots']?.username, 'ali.shaban');
    assert.equal(tenantsStore['ali_shaban']?.username, 'ali.shaban');
    assert.equal(tenantsStore['أحمد_نت_2026']?.username, 'أحمد.نت 2026');
    assert.equal(tenantsStore['net_1_core_v2']?.username, 'net#1$[core]/v2');

    // Login lookups match exact preserved username
    const fetchDot = await cloudFetchTenant('ali.shaban');
    assert.equal(fetchDot.ok, true);
    assert.equal(fetchDot.tenant?.username, 'ali.shaban');

    const fetchAr = await cloudFetchTenant('أحمد.نت 2026');
    assert.equal(fetchAr.ok, true);
    assert.equal(fetchAr.tenant?.username, 'أحمد.نت 2026');
    assert.equal(fetchAr.tenant?.accountType, 'reseller');

    const fetchSym = await cloudFetchTenant('net#1$[core]/v2');
    assert.equal(fetchSym.ok, true);
    assert.equal(fetchSym.tenant?.username, 'net#1$[core]/v2');

    // Collision guard: querying 'ali_shaban' must NOT falsely return 'ali.shaban'
    const fetchColliding = await cloudFetchTenant('ali_shaban');
    assert.equal(fetchColliding.ok, true);
    assert.equal(fetchColliding.tenant, null);

    // Sub-Reseller with dots, spaces, Arabic, and special symbols
    const subPutAr = await cloudPutSubReseller({
      username: 'فرع.الشمال 1',
      passwordHash: passHash,
      parentTenantUuid: '33333333-3333-4333-8333-333333333333',
      branchId: 'br_ar_1',
      branchName: 'فرع الشمال',
      status: 'active',
      createdAt: '2026-11-30T03:00:00.000Z',
    });
    assert.equal(subPutAr.ok, true);
    assert.equal(subResellersStore['فرع_الشمال_1']?.username, 'فرع.الشمال 1');

    const subPutSym = await cloudPutSubReseller({
      username: 'sub.user #1$[a]/b',
      passwordHash: passHash,
      parentTenantUuid: '33333333-3333-4333-8333-333333333333',
      branchId: 'br_sym_1',
      branchName: 'Sym Branch',
      status: 'active',
      createdAt: '2026-11-30T04:00:00.000Z',
    });
    assert.equal(subPutSym.ok, true);
    assert.equal(subResellersStore['sub_user_1_a_b']?.username, 'sub.user #1$[a]/b');

    const subFetchAr = await cloudFetchSubReseller('فرع.الشمال 1');
    assert.equal(subFetchAr.ok, true);
    assert.equal(subFetchAr.subReseller?.username, 'فرع.الشمال 1');

    const subFetchSym = await cloudFetchSubReseller('sub.user #1$[a]/b');
    assert.equal(subFetchSym.ok, true);
    assert.equal(subFetchSym.subReseller?.username, 'sub.user #1$[a]/b');

    // Patch and delete work on sanitized paths
    const patchSym = await cloudPatchSubReseller('sub.user #1$[a]/b', { status: 'paused' });
    assert.equal(patchSym.ok, true);
    assert.equal((await cloudFetchSubReseller('sub.user #1$[a]/b')).subReseller?.status, 'paused');

    const delSym = await cloudDeleteTenant('net#1$[core]/v2', '44444444-4444-4444-8444-444444444444');
    assert.equal(delSym.ok, true);
    assert.equal((await cloudFetchTenant('net#1$[core]/v2')).tenant, null);
    assert.ok(requestedKeys.length > 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('allowedModules RBAC permissions persist through tenant/sub-reseller round-trip and cloudDeleteBranch wipes branch + login paths', async () => {
  const originalFetch = globalThis.fetch;
  const deletedPaths: string[] = [];

  const rbacAcc: CustomerAccount = {
    id: 'acc-rbac-1',
    tenantUuid: 'uuid-rbac-1',
    username: 'rbac_master',
    passwordHash: 'hash',
    customerName: 'RBAC Master',
    maxRouters: 5,
    expiryDate: '2027-12-31',
    status: 'active',
    accountType: 'reseller',
    allowedModules: ['radius', 'ftth'],
    createdAt: '2026-12-01T00:00:00.000Z',
  };
  const cloudRec = toCloudTenantRecord(rbacAcc);
  assert.deepEqual(cloudRec.allowedModules, ['radius', 'ftth']);
  const restored = fromCloudTenantRecord(cloudRec, 'rbac_master');
  assert.deepEqual(restored?.allowedModules, ['radius', 'ftth']);

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method || 'GET').toUpperCase();
    if (method === 'DELETE') {
      deletedPaths.push(url.replace(FIREBASE_RTDB_URL, ''));
      return new Response('null', { status: 200 });
    }
    return new Response('null', { status: 200 });
  }) as typeof fetch;

  try {
    const delRes = await cloudDeleteBranch('uuid-rbac-1', 'br_del_1', 'sub.del');
    assert.equal(delRes.ok, true);
    assert.ok(deletedPaths.includes('/radius_data/uuid-rbac-1/branches/br_del_1.json'));
    assert.ok(deletedPaths.includes('/sub_resellers/sub_del.json'));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Zero-IP CPE Proxy URL builder, /ftth_data/{tenantUuid}, and /system_settings/ai_config.json helpers work properly', async () => {
  assert.equal(
    buildCpeProxyUrl('tenant-abc-1', '10.20.0.55'),
    'http://204.152.220.44:8080/cpe-proxy/tenant-abc-1/10.20.0.55'
  );
  assert.equal(buildCpeProxyUrl('tenant-abc-1', ''), '');

  const originalFetch = globalThis.fetch;
  const store: Record<string, unknown> = {};

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method || 'GET').toUpperCase();
    const path = url.replace(FIREBASE_RTDB_URL, '');

    if (method === 'PUT') {
      store[path] = JSON.parse(String(init?.body || 'null'));
      return new Response(JSON.stringify(store[path]), { status: 200 });
    }
    if (method === 'DELETE') {
      delete store[path];
      return new Response('null', { status: 200 });
    }
    if (path === '/ftth_data/t_ftth_1.json') {
      return new Response(
        JSON.stringify({
          olts: {
            olt_1: {
              id: 'olt_1',
              name: 'Core-MA5608T',
              vendor: 'Huawei',
              localIp: '10.10.1.2',
              port: 23,
              username: 'root',
              password: 'pw',
              status: 'online',
              createdAt: '2026-12-01T00:00:00Z',
            },
          },
          subscribers: {},
          fat_boxes: {},
          field_tickets: {},
          pon_ports: {},
          discovered_onts: {},
        }),
        { status: 200 }
      );
    }
    if (path === '/system_settings/ai_config.json') {
      return new Response(JSON.stringify(store[path] ?? null), { status: 200 });
    }
    return new Response('null', { status: 200 });
  }) as typeof fetch;

  try {
    const putOlt = await cloudPutFtthItem('t_ftth_1', 'olts', 'olt_1', {
      id: 'olt_1',
      name: 'Core-MA5608T',
      vendor: 'Huawei',
      localIp: '10.10.1.2',
      port: 23,
      username: 'root',
      password: 'pw',
      status: 'syncing',
      createdAt: '2026-12-01T00:00:00Z',
    });
    assert.equal(putOlt.ok, true);
    assert.ok(store['/ftth_data/t_ftth_1/olts/olt_1.json']);

    const syncCmd = await cloudSendFtthOltCommand('t_ftth_1', {
      id: 'cmd_1',
      oltId: 'olt_1',
      oltName: 'Core-MA5608T',
      vendor: 'Huawei',
      action: 'SYNC_OPTICAL_SIGNALS',
      status: 'pending',
      requestedAt: Date.now(),
    });
    assert.equal(syncCmd.ok, true);
    assert.ok(store['/ftth_data/t_ftth_1/olt_commands/cmd_1.json']);

    const ftthData = await cloudFetchFtthData('t_ftth_1');
    assert.equal(ftthData.ok, true);
    assert.equal(ftthData.data.olts.olt_1?.name, 'Core-MA5608T');

    const delOlt = await cloudDeleteFtthItem('t_ftth_1', 'olts', 'olt_1');
    assert.equal(delOlt.ok, true);
    assert.equal(store['/ftth_data/t_ftth_1/olts/olt_1.json'], undefined);

    const saveAi = await cloudSaveSystemAiConfig({
      provider: 'groq',
      apiKey: 'gsk_12345',
      model: 'llama-3.3-70b-versatile',
      enabled: true,
    });
    assert.equal(saveAi.ok, true);

    const fetchAi = await cloudFetchSystemAiConfig();
    assert.equal(fetchAi.ok, true);
    assert.equal(fetchAi.config.provider, 'groq');
    assert.equal(fetchAi.config.apiKey, 'gsk_12345');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('FTTH extended workflow persists UPDATE_WIFI commands, FAT faultyPorts/address, and field ticket pre/post dBm', async () => {
  const originalFetch = globalThis.fetch;
  const store: Record<string, unknown> = {};

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method || 'GET').toUpperCase();
    const path = url.replace(FIREBASE_RTDB_URL, '');

    if (method === 'PUT') {
      store[path] = JSON.parse(String(init?.body || 'null'));
      return new Response(JSON.stringify(store[path]), { status: 200 });
    }
    if (path === '/ftth_data/t_ftth_ext.json') {
      return new Response(
        JSON.stringify({
          olts: {},
          pon_ports: {},
          discovered_onts: {},
          subscribers: {},
          fat_boxes: {
            fat_01: store['/ftth_data/t_ftth_ext/fat_boxes/fat_01.json'] ?? null,
          },
          field_tickets: {
            tkt_01: store['/ftth_data/t_ftth_ext/field_tickets/tkt_01.json'] ?? null,
          },
        }),
        { status: 200 }
      );
    }
    return new Response('null', { status: 200 });
  }) as typeof fetch;

  try {
    const wifiCmd = await cloudSendFtthOltCommand('t_ftth_ext', {
      id: 'wifi_1',
      oltId: 'olt_1',
      oltName: 'Core-MA5608T',
      vendor: 'Huawei',
      action: 'UPDATE_WIFI',
      payload: { ontSerial: '485754439B21F401', ssid: 'Client_5G', wifiPassword: 'StrongPassword1' },
      status: 'pending',
      requestedAt: Date.now(),
    });
    assert.equal(wifiCmd.ok, true);
    assert.equal(
      (store['/ftth_data/t_ftth_ext/olt_commands/wifi_1.json'] as { action?: string })?.action,
      'UPDATE_WIFI'
    );

    const fatPut = await cloudPutFtthItem('t_ftth_ext', 'fat_boxes', 'fat_01', {
      id: 'fat_01',
      code: 'FAT-01',
      name: 'Midan Square',
      address: 'Main St Block 4',
      splitterRatio: '1:16',
      ponPort: '0/1/0',
      gpsCoords: '36.2025, 37.1350',
      faultyPorts: [4, 12],
      createdAt: '2026-12-04T00:00:00Z',
    });
    assert.equal(fatPut.ok, true);

    const tktPut = await cloudPutFtthItem('t_ftth_ext', 'field_tickets', 'tkt_01', {
      id: 'tkt_01',
      subscriberName: 'Ahmad',
      fatBoxId: 'FAT-01',
      gpsCoords: '36.2025, 37.1350',
      preRepairDbm: -34.2,
      postRepairDbm: -19.1,
      issueType: 'fiber_cut',
      priority: 'high',
      status: 'resolved',
      description: 'Re-spliced drop cable',
      assignedTech: 'Omar',
      createdAt: '2026-12-04T00:00:00Z',
    });
    assert.equal(tktPut.ok, true);

    const fetched = await cloudFetchFtthData('t_ftth_ext');
    assert.equal(fetched.ok, true);
    assert.deepEqual(fetched.data.fat_boxes.fat_01?.faultyPorts, [4, 12]);
    assert.equal(fetched.data.fat_boxes.fat_01?.address, 'Main St Block 4');
    assert.equal(fetched.data.field_tickets.tkt_01?.preRepairDbm, -34.2);
    assert.equal(fetched.data.field_tickets.tkt_01?.postRepairDbm, -19.1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('ensureCpeProxyNatRuleOnce and openCpeProxyRouterTab send exact :if Shaban-CPE-Proxy command via sendCloudCommand and wait 2500ms on first click only', async () => {
  const originalFetch = globalThis.fetch;
  const storageDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const memStorage = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    writable: true,
    value: {
      getItem: (k: string) => memStorage.get(k) ?? null,
      setItem: (k: string, v: string) => {
        memStorage.set(k, String(v));
      },
      removeItem: (k: string) => {
        memStorage.delete(k);
      },
      clear: () => {
        memStorage.clear();
      },
    },
  });

  const sentCalls: Array<{ url: string; method: string; body: string }> = [];
  let failNext = true;

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method || 'GET').toUpperCase();
    const body = typeof init?.body === 'string' ? init.body : '';
    sentCalls.push({ url, method, body });
    if (failNext) {
      failNext = false;
      return new Response('err', { status: 500 });
    }
    return new Response(body, { status: 200 });
  }) as typeof fetch;

  try {
    assert.equal(CPE_PROXY_FIRST_CLICK_WAIT_MS, 2500);
    assert.equal(
      CPE_PROXY_SRC_NAT_COMMAND,
      ':if ([/ip dhcp-server option find name="shaban-acs"] = "") do={/ip dhcp-server option add name="shaban-acs" code=43 value="0x011d687474703a2f2f3230342e3135322e3232302e34343a37353437"; /ip dhcp-server network set [find] dhcp-option=shaban-acs}; :if ([/ip firewall nat find comment="Shaban-CPE-Proxy"] = "") do={/ip firewall nat add chain=srcnat src-address=10.200.0.0/16 action=masquerade comment="Shaban-CPE-Proxy" place-before=0}'
    );

    // 1. Transient error does NOT mark localStorage so user can retry
    const failedTry = await ensureCpeProxyNatRuleOnce('tenant-cpe-1', 'router_1', {
      waitMs: 0,
      commandSender: sendCloudCommand,
    });
    assert.equal(failedTry.sent, true);
    assert.equal(failedTry.ok, false);
    assert.equal(hasCpeProxyNatRuleBeenSent('tenant-cpe-1', 'router_1'), false);

    // 2. First successful click calls preventDefault, sends exact command string, and waits 2500ms
    let prevented = false;
    const states: boolean[] = [];
    const startedAt = Date.now();
    const firstClick = await openCpeProxyRouterTab({
      tenantUuid: 'tenant-cpe-1',
      routerId: 'router_1',
      proxyUrl: 'http://204.152.220.44:8080/cpe-proxy/tenant-cpe-1/10.200.0.15',
      event: {
        preventDefault: () => {
          prevented = true;
        },
      },
      onPreparingChange: (p) => states.push(p),
      commandSender: sendCloudCommand,
    });
    const elapsedMs = Date.now() - startedAt;

    assert.equal(prevented, true);
    assert.deepEqual(states, [true, false]);
    assert.equal(firstClick.openedInNewTab, true);
    assert.equal(firstClick.waitedMs, 2500);
    assert.ok(elapsedMs >= 2450, `Expected >=2450ms wait, got ${elapsedMs}ms`);
    assert.equal(sentCalls.length, 2);
    assert.equal(
      sentCalls[1].url,
      `${FIREBASE_RTDB_URL}/routers/tenant-cpe-1/router_1/command.json`
    );
    assert.equal(sentCalls[1].method, 'PUT');
    assert.equal(JSON.parse(sentCalls[1].body), CPE_PROXY_SRC_NAT_COMMAND);
    assert.equal(hasCpeProxyNatRuleBeenSent('tenant-cpe-1', 'router_1'), true);
    assert.equal(memStorage.get(getCpeProxyNatStorageKey('tenant-cpe-1', 'router_1')), '1');

    // 3. Subsequent click for same routerId does NOT preventDefault, skips command, and waits 0ms
    let secondPrevented = false;
    const secondClick = await openCpeProxyRouterTab({
      tenantUuid: 'tenant-cpe-1',
      routerId: 'router_1',
      proxyUrl: 'http://204.152.220.44:8080/cpe-proxy/tenant-cpe-1/10.200.0.15',
      event: {
        preventDefault: () => {
          secondPrevented = true;
        },
      },
      commandSender: sendCloudCommand,
    });
    assert.equal(secondPrevented, false);
    assert.equal(secondClick.waitedMs, 0);
    assert.equal(sentCalls.length, 2);

    // 4. Different routerId dispatches its own one-time command
    const otherRouter = await ensureCpeProxyNatRuleOnce('tenant-cpe-1', 'router_2', {
      waitMs: 10,
      commandSender: sendCloudCommand,
    });
    assert.equal(otherRouter.sent, true);
    assert.equal(otherRouter.ok, true);
    assert.equal(sentCalls.length, 3);
    assert.equal(
      sentCalls[2].url,
      `${FIREBASE_RTDB_URL}/routers/tenant-cpe-1/router_2/command.json`
    );
  } finally {
    globalThis.fetch = originalFetch;
    if (storageDescriptor) {
      Object.defineProperty(globalThis, 'localStorage', storageDescriptor);
    } else {
      delete (globalThis as { localStorage?: unknown }).localStorage;
    }
  }
});

test('buildCpeUiPortalUrl constructs direct same-origin HTTP portal URLs with safe encoding', () => {
  assert.equal(CPE_UI_BASE_URL, 'http://204.152.220.44:8080/cpe-ui');
  assert.equal(
    buildCpeUiPortalUrl('tenant-abc-123', '10.10.20.14', 'ahmad_pppoe'),
    'http://204.152.220.44:8080/cpe-ui?tenant=tenant-abc-123&ip=10.10.20.14&user=ahmad_pppoe'
  );
  assert.equal(
    buildCpeUiPortalUrl('tenant 1', '', undefined),
    'http://204.152.220.44:8080/cpe-ui?tenant=tenant%201&ip=&user='
  );
  assert.equal(buildCpeUiPortalUrl('', '10.10.20.14', 'user'), '');
});
