import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FIREBASE_RTDB_URL,
  applySubscriptionExtension,
  cloudBatchPatchRadiusCards,
  cloudBindRouterSerialIfUnbound,
  cloudClearAdminRateLimit,
  cloudFetchAdminCredentials,
  cloudFetchAdminRateLimit,
  cloudFetchAllBoundRouterSerials,
  cloudFetchAllTenantUidsShallow,
  cloudFetchRouterInventory,
  cloudFetchRouterTelemetry,
  cloudFetchRouterTopology,
  cloudFetchSystemBroadcast,
  cloudFetchSystemWireGuardConfig,
  cloudFetchTenantVpnRecord,
  cloudInitializeAdminCredentials,
  cloudLogAdminFailedAttempt,
  cloudPublishSystemBroadcast,
  cloudRequestInventorySync,
  cloudResetBoundRouterSerial,
  cloudSaveAdminRateLimit,
  cloudSaveSystemWireGuardConfig,
  cloudSaveTenantVpnRecord,
  cloudSaveTenantWgPublicKey,
  cloudSendAndAwaitRouterCommand,
  cloudSyncTenantSubscriptionStatus,
  cloudUpdateAdminCredentials,
  computeSubscriptionDisplayStatus,
  detectIpConflicts,
  evaluateRouterAlerts,
  fromCloudTenantRecord,
  getRouterCloudBase,
  getTenantUserCloudUrl,
  isTelemetryFresh,
  parseRouterOsPingMs,
  parseTelemetryNumber,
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





