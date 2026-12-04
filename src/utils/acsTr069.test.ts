import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ACS_API_BASE_URL,
  acsFetchDevices,
  acsPostDeviceTask,
  buildAcsEnableRemoteAccessTask,
  buildAcsRebootTask,
  buildAcsWifiUpdateTask,
  matchAcsDevice,
  normalizeAcsDevice,
} from './acsTr069';

test('normalizeAcsDevice and matchAcsDevice handle TR-098 and TR-181 routers across IP, MAC, and Username', () => {
  const tpLinkRaw: Record<string, unknown> = {
    _id: 'C83A35-WR840N-SN001',
    _lastInform: '2026-12-04T11:30:00Z',
    _deviceId: {
      _Manufacturer: 'TP-Link',
      _ProductClass: 'TL-WR840N',
      _SerialNumber: 'SN001',
    },
    InternetGatewayDevice: {
      DeviceInfo: {
        Manufacturer: { _value: 'TP-Link' },
        ModelName: { _value: 'TL-WR840N' },
        SoftwareVersion: { _value: '0.9.1 4.16 v0001.0' },
        UpTime: { _value: 93780 },
      },
      X_TP_RemoteManagement: {
        Enable: { _value: false },
      },
      WANDevice: {
        '1': {
          WANConnectionDevice: {
            '1': {
              WANIPConnection: {
                '1': {
                  ExternalIPAddress: { _value: '10.200.12.44' },
                  MACAddress: { _value: 'C8:3A:35:AA:11:22' },
                },
              },
              WANPPPConnection: {
                '1': {
                  Username: { _value: 'ppp_ahmad' },
                },
              },
            },
          },
        },
      },
      LANDevice: {
        '1': {
          WLANConfiguration: {
            '1': {
              SSID: { _value: 'Home_WiFi' },
              TotalAssociations: { _value: 2 },
              PreSharedKey: {
                '1': {
                  KeyPassphrase: { _value: 'oldpass123' },
                },
              },
            },
          },
          Hosts: {
            Host: {
              '1': {
                Active: { _value: true },
                HostName: { _value: 'iPhone-15' },
                IPAddress: { _value: '192.168.0.101' },
                MACAddress: { _value: 'AA:BB:CC:11:22:33' },
              },
            },
          },
        },
      },
    },
  };

  const xiaomiTr181Raw: Record<string, unknown> = {
    _id: 'XM-AX3000-SN002',
    Device: {
      DeviceInfo: {
        Manufacturer: { _value: 'Xiaomi' },
        ModelName: { _value: 'AX3000T' },
        SoftwareVersion: { _value: '1.0.84' },
        UpTime: { _value: 3665 },
      },
      IP: {
        Interface: {
          '1': {
            IPv4Address: {
              '1': { IPAddress: { _value: '10.200.15.99' } },
            },
          },
        },
      },
      Ethernet: {
        Interface: {
          '1': { MACAddress: { _value: '44:22:11:99:88:77' } },
        },
      },
      WiFi: {
        SSID: { '1': { SSID: { _value: 'Xiaomi_5G' } } },
        AccessPoint: {
          '1': {
            AssociatedDeviceNumberOfEntries: { _value: 3 },
            Security: { KeyPassphrase: { _value: 'secret' } },
          },
        },
      },
    },
  };

  const d1 = normalizeAcsDevice(tpLinkRaw);
  const d2 = normalizeAcsDevice(xiaomiTr181Raw);

  assert.equal(d1.dataModel, 'TR-098');
  assert.equal(d1.vendor, 'TP-Link');
  assert.equal(d1.model, 'TL-WR840N');
  assert.equal(d1.uptimeFormatted, '1d 2h 3m');
  assert.equal(d1.wanIp, '10.200.12.44');
  assert.equal(d1.ssid, 'Home_WiFi');
  assert.equal(d1.wifiClientsCount, 1);

  assert.equal(d2.dataModel, 'TR-181');
  assert.equal(d2.vendor, 'Xiaomi');
  assert.equal(d2.wanIp, '10.200.15.99');
  assert.equal(d2.wifiClientsCount, 3);

  // Match by IP
  assert.equal(matchAcsDevice([d1, d2], { displayName: 'A', ip: '10.200.15.99' })?.deviceId, 'XM-AX3000-SN002');
  // Match by MAC
  assert.equal(
    matchAcsDevice([d1, d2], { displayName: 'A', ip: '', mac: 'c8-3a-35-aa-11-22' })?.deviceId,
    'C83A35-WR840N-SN001'
  );
  // Match by PPPoE username
  assert.equal(
    matchAcsDevice([d1, d2], { displayName: 'A', ip: '', username: 'PPP_AHMAD' })?.deviceId,
    'C83A35-WR840N-SN001'
  );

  // Task payload builders inspect device schema cleanly
  const wifiTask1 = buildAcsWifiUpdateTask(d1, 'NewHome', 'Pass12345');
  assert.equal(wifiTask1.name, 'setParameterValues');
  assert.deepEqual(wifiTask1.parameterValues, [
    ['InternetGatewayDevice.LANDevice.1.WLANConfiguration.1.SSID', 'NewHome', 'xsd:string'],
    [
      'InternetGatewayDevice.LANDevice.1.WLANConfiguration.1.PreSharedKey.1.KeyPassphrase',
      'Pass12345',
      'xsd:string',
    ],
  ]);

  const wifiTask2 = buildAcsWifiUpdateTask(d2, 'MiNew', 'Pass12345');
  assert.deepEqual(wifiTask2.parameterValues, [
    ['Device.WiFi.SSID.1.SSID', 'MiNew', 'xsd:string'],
    ['Device.WiFi.AccessPoint.1.Security.KeyPassphrase', 'Pass12345', 'xsd:string'],
  ]);

  const remoteTask1 = buildAcsEnableRemoteAccessTask(d1);
  assert.deepEqual(remoteTask1.parameterValues, [
    ['InternetGatewayDevice.X_TP_RemoteManagement.Enable', true, 'xsd:boolean'],
  ]);
  assert.deepEqual(buildAcsRebootTask(), { name: 'reboot' });
});

test('acsFetchDevices and acsPostDeviceTask communicate with GenieACS endpoints cleanly', async () => {
  const originalFetch = globalThis.fetch;
  const calls: Array<{ url: string; method: string; body?: string }> = [];

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method || 'GET').toUpperCase();
    calls.push({ url, method, body: typeof init?.body === 'string' ? init.body : undefined });

    if (url === `${ACS_API_BASE_URL}/devices` && method === 'GET') {
      return new Response(
        JSON.stringify([
          {
            _id: 'TENDA-001',
            InternetGatewayDevice: {
              DeviceInfo: { Manufacturer: { _value: 'Tenda' }, ModelName: { _value: 'F3' } },
              WANDevice: {
                '1': {
                  WANConnectionDevice: {
                    '1': {
                      WANIPConnection: { '1': { ExternalIPAddress: { _value: '10.200.5.5' } } },
                    },
                  },
                },
              },
            },
          },
        ]),
        { status: 200 }
      );
    }

    if (url.includes('/devices/TENDA-001/tasks?connection_request') && method === 'POST') {
      return new Response(JSON.stringify({ _id: 'task_1' }), { status: 200 });
    }

    return new Response('Not Found', { status: 404 });
  }) as typeof fetch;

  try {
    const fetchRes = await acsFetchDevices();
    assert.equal(fetchRes.ok, true);
    assert.equal(fetchRes.devices.length, 1);
    assert.equal(fetchRes.devices[0].vendor, 'Tenda');
    assert.equal(fetchRes.devices[0].wanIp, '10.200.5.5');

    const postRes = await acsPostDeviceTask('TENDA-001', buildAcsRebootTask());
    assert.equal(postRes.ok, true);
    assert.equal(
      calls.some(
        (c) =>
          c.method === 'POST' &&
          c.url === `${ACS_API_BASE_URL}/devices/TENDA-001/tasks?connection_request` &&
          c.body === '{"name":"reboot"}'
      ),
      true
    );

    // Simulate HTTPS mixed-content block
    const g = globalThis as unknown as { window?: { location?: { protocol: string } } };
    const prevWin = g.window;
    g.window = { location: { protocol: 'https:' } };
    globalThis.fetch = (async () => {
      throw new TypeError('Failed to fetch');
    }) as typeof fetch;
    try {
      const blockedRes = await acsFetchDevices();
      assert.equal(blockedRes.ok, false);
      assert.equal(blockedRes.mixedContentBlocked, true);
      assert.match(blockedRes.error || '', /Failed to fetch/);
    } finally {
      g.window = prevWin;
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
});
