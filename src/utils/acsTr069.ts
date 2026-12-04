import { sanitizeInput } from './security';

export const ACS_API_BASE_URL = 'http://204.152.220.44:8080/acs-api';
export const ACS_CWMP_URL = 'http://204.152.220.44:7547';

export interface CustomerRouterTarget {
  displayName: string;
  ip: string;
  mac?: string;
  username?: string;
  sourceLabel?: string;
}

export interface AcsWifiClient {
  hostName: string;
  ipAddress: string;
  macAddress: string;
  interfaceType?: string;
  signalDbm?: string;
}

export interface NormalizedAcsDevice {
  deviceId: string;
  dataModel: 'TR-098' | 'TR-181';
  vendor: string;
  model: string;
  firmware: string;
  serialNumber: string;
  uptimeSeconds: number | null;
  uptimeFormatted: string;
  wanIp: string;
  wanIps: string[];
  macAddresses: string[];
  pppoeUsernames: string[];
  ssid: string;
  wifiClientsCount: number;
  wifiClients: AcsWifiClient[];
  remoteAccessEnabled: boolean | null;
  lastInform: string | null;
  rawDevice: Record<string, unknown>;
}

export interface AcsTaskPayload {
  name: 'setParameterValues' | 'reboot' | 'refreshObject';
  parameterValues?: Array<[string, string | boolean | number, string]>;
  objectName?: string;
}

function isPlainRecord(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

function unwrapAcsNode(node: unknown): unknown {
  if (isPlainRecord(node) && '_value' in node) {
    return node._value;
  }
  return node;
}

export function readAcsValue(device: Record<string, unknown>, dotPath: string): unknown {
  if (dotPath in device) {
    const direct = unwrapAcsNode(device[dotPath]);
    if (direct !== undefined) return direct;
  }

  const parts = dotPath.split('.');
  let current: unknown = device;
  for (const part of parts) {
    if (!isPlainRecord(current)) return undefined;
    current = current[part];
  }
  return unwrapAcsNode(current);
}

export function hasAcsPath(device: Record<string, unknown>, dotPath: string): boolean {
  if (dotPath in device) return true;
  const parts = dotPath.split('.');
  let current: unknown = device;
  for (const part of parts) {
    if (!isPlainRecord(current) || !(part in current)) return false;
    current = current[part];
  }
  return current !== undefined;
}

function readAcsString(device: Record<string, unknown>, dotPath: string): string {
  const val = readAcsValue(device, dotPath);
  if (val === undefined || val === null) return '';
  return sanitizeInput(String(val)).trim();
}

function readAcsNumber(device: Record<string, unknown>, dotPath: string): number | null {
  const val = readAcsValue(device, dotPath);
  if (val === undefined || val === null || val === '') return null;
  const num = Number(val);
  return Number.isFinite(num) ? num : null;
}

function readAcsBoolean(device: Record<string, unknown>, dotPath: string): boolean | null {
  const val = readAcsValue(device, dotPath);
  if (typeof val === 'boolean') return val;
  if (val === 'true' || val === '1' || val === 1) return true;
  if (val === 'false' || val === '0' || val === 0) return false;
  return null;
}

export function normalizeMacAddress(mac: string): string {
  const hex = String(mac || '')
    .toLowerCase()
    .replace(/[^0-9a-f]/g, '');
  if (hex.length !== 12) return '';
  return hex.match(/.{2}/g)?.join(':') || '';
}

export function formatAcsUptime(uptimeSeconds: number | null): string {
  if (uptimeSeconds === null || !Number.isFinite(uptimeSeconds) || uptimeSeconds < 0) {
    return '—';
  }
  const total = Math.floor(uptimeSeconds);
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (days > 0) return `${days}d ${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m ${secs}s`;
}

function isInstanceKey(key: string): boolean {
  return !key.startsWith('_') && /^\d+$/.test(key);
}

function collectInstanceRecords(parent: unknown): Array<Record<string, unknown>> {
  if (!isPlainRecord(parent)) return [];
  const out: Array<Record<string, unknown>> = [];
  for (const [k, v] of Object.entries(parent)) {
    if (isInstanceKey(k) && isPlainRecord(v)) {
      out.push(v);
    }
  }
  return out;
}

export function normalizeAcsDevice(raw: Record<string, unknown>): NormalizedAcsDevice {
  const deviceIdMeta = isPlainRecord(raw._deviceId) ? raw._deviceId : {};
  const deviceId =
    sanitizeInput(String(raw._id || deviceIdMeta._SerialNumber || '')).trim() || 'unknown-device';

  const hasIgd = isPlainRecord(raw.InternetGatewayDevice);
  const hasDeviceRoot = isPlainRecord(raw.Device);
  const dataModel: 'TR-098' | 'TR-181' = hasDeviceRoot && !hasIgd ? 'TR-181' : 'TR-098';

  const vendor =
    readAcsString(raw, 'InternetGatewayDevice.DeviceInfo.Manufacturer') ||
    readAcsString(raw, 'Device.DeviceInfo.Manufacturer') ||
    sanitizeInput(String(deviceIdMeta._Manufacturer || '')).trim() ||
    'Unknown Vendor';

  const model =
    readAcsString(raw, 'InternetGatewayDevice.DeviceInfo.ModelName') ||
    readAcsString(raw, 'Device.DeviceInfo.ModelName') ||
    sanitizeInput(String(deviceIdMeta._ProductClass || '')).trim() ||
    'CPE Router';

  const firmware =
    readAcsString(raw, 'InternetGatewayDevice.DeviceInfo.SoftwareVersion') ||
    readAcsString(raw, 'Device.DeviceInfo.SoftwareVersion') ||
    '—';

  const serialNumber =
    readAcsString(raw, 'InternetGatewayDevice.DeviceInfo.SerialNumber') ||
    readAcsString(raw, 'Device.DeviceInfo.SerialNumber') ||
    sanitizeInput(String(deviceIdMeta._SerialNumber || '')).trim() ||
    deviceId;

  const uptimeSeconds =
    readAcsNumber(raw, 'InternetGatewayDevice.DeviceInfo.UpTime') ??
    readAcsNumber(raw, 'Device.DeviceInfo.UpTime');

  const wanIps: string[] = [];
  const macAddresses: string[] = [];
  const pppoeUsernames: string[] = [];

  const pushIp = (val: unknown) => {
    const s = sanitizeInput(String(unwrapAcsNode(val) || '')).trim();
    if (/^(?:\d{1,3}\.){3}\d{1,3}$/.test(s) && s !== '0.0.0.0' && s !== '127.0.0.1') {
      if (!wanIps.includes(s)) wanIps.push(s);
    }
  };
  const pushMac = (val: unknown) => {
    const m = normalizeMacAddress(String(unwrapAcsNode(val) || ''));
    if (m && !macAddresses.includes(m)) macAddresses.push(m);
  };
  const pushUser = (val: unknown) => {
    const u = sanitizeInput(String(unwrapAcsNode(val) || '')).trim();
    if (u && !pppoeUsernames.includes(u)) pppoeUsernames.push(u);
  };

  // Priority explicit TR-098 path
  pushIp(
    readAcsValue(
      raw,
      'InternetGatewayDevice.WANDevice.1.WANConnectionDevice.1.WANIPConnection.1.ExternalIPAddress'
    )
  );
  pushIp(
    readAcsValue(
      raw,
      'InternetGatewayDevice.WANDevice.1.WANConnectionDevice.1.WANPPPConnection.1.ExternalIPAddress'
    )
  );

  // Walk all TR-098 WANDevice instances
  const igd = isPlainRecord(raw.InternetGatewayDevice) ? raw.InternetGatewayDevice : null;
  if (igd) {
    for (const wanDev of collectInstanceRecords(igd.WANDevice)) {
      for (const connDev of collectInstanceRecords(wanDev.WANConnectionDevice)) {
        for (const ipConn of collectInstanceRecords(connDev.WANIPConnection)) {
          pushIp(ipConn.ExternalIPAddress);
          pushMac(ipConn.MACAddress);
        }
        for (const pppConn of collectInstanceRecords(connDev.WANPPPConnection)) {
          pushIp(pppConn.ExternalIPAddress);
          pushMac(pppConn.MACAddress);
          pushUser(pppConn.Username);
        }
      }
    }
    const lan1 = isPlainRecord(igd.LANDevice) && isPlainRecord(igd.LANDevice['1']) ? igd.LANDevice['1'] : null;
    if (lan1) {
      if (isPlainRecord(lan1.LANHostConfigManagement)) {
        pushMac(lan1.LANHostConfigManagement.MACAddress);
      }
      for (const eth of collectInstanceRecords(lan1.LANEthernetInterfaceConfig)) {
        pushMac(eth.MACAddress);
      }
      for (const wlan of collectInstanceRecords(lan1.WLANConfiguration)) {
        pushMac(wlan.BSSID);
      }
    }
  }

  // Walk all TR-181 Device.IP.Interface / Ethernet / PPP instances
  const devRoot = isPlainRecord(raw.Device) ? raw.Device : null;
  if (devRoot) {
    const ipObj = isPlainRecord(devRoot.IP) ? devRoot.IP : null;
    if (ipObj) {
      for (const iface of collectInstanceRecords(ipObj.Interface)) {
        for (const v4 of collectInstanceRecords(iface.IPv4Address)) {
          pushIp(v4.IPAddress);
        }
      }
    }
    const ethObj = isPlainRecord(devRoot.Ethernet) ? devRoot.Ethernet : null;
    if (ethObj) {
      for (const iface of collectInstanceRecords(ethObj.Interface)) {
        pushMac(iface.MACAddress);
      }
    }
    const pppObj = isPlainRecord(devRoot.PPP) ? devRoot.PPP : null;
    if (pppObj) {
      for (const iface of collectInstanceRecords(pppObj.Interface)) {
        pushUser(iface.Username);
      }
    }
  }

  pushMac(deviceIdMeta._MAC);
  pushMac(raw._mac);

  const ssid =
    readAcsString(raw, 'InternetGatewayDevice.LANDevice.1.WLANConfiguration.1.SSID') ||
    readAcsString(raw, 'Device.WiFi.SSID.1.SSID') ||
    '';

  // Connected Wi-Fi / LAN clients
  const wifiClients: AcsWifiClient[] = [];
  const seenClientMacs = new Set<string>();

  if (igd && isPlainRecord(igd.LANDevice) && isPlainRecord(igd.LANDevice['1'])) {
    const lan1 = igd.LANDevice['1'] as Record<string, unknown>;
    const hostsNode = isPlainRecord(lan1.Hosts) ? lan1.Hosts : null;
    for (const host of collectInstanceRecords(hostsNode?.Host)) {
      const active = unwrapAcsNode(host.Active);
      if (active === false || active === 'false' || active === 0 || active === '0') continue;
      const mac = normalizeMacAddress(String(unwrapAcsNode(host.MACAddress) || ''));
      const ip = sanitizeInput(String(unwrapAcsNode(host.IPAddress) || '')).trim();
      const hostName = sanitizeInput(String(unwrapAcsNode(host.HostName) || '')).trim() || 'Client';
      const ifType = sanitizeInput(String(unwrapAcsNode(host.InterfaceType) || '')).trim();
      if (mac && seenClientMacs.has(mac)) continue;
      if (mac) seenClientMacs.add(mac);
      if (ip || mac) {
        wifiClients.push({
          hostName,
          ipAddress: ip || '—',
          macAddress: mac || '—',
          interfaceType: ifType || 'Wi-Fi',
        });
      }
    }

    for (const wlan of collectInstanceRecords(lan1.WLANConfiguration)) {
      for (const assoc of collectInstanceRecords(wlan.AssociatedDevice)) {
        const mac = normalizeMacAddress(String(unwrapAcsNode(assoc.AssociatedDeviceMACAddress) || ''));
        const ip = sanitizeInput(String(unwrapAcsNode(assoc.AssociatedDeviceIPAddress) || '')).trim();
        const sig = sanitizeInput(String(unwrapAcsNode(assoc.X_TP_RSSI) || unwrapAcsNode(assoc.SignalStrength) || '')).trim();
        if (mac && seenClientMacs.has(mac)) continue;
        if (mac) seenClientMacs.add(mac);
        if (mac || ip) {
          wifiClients.push({
            hostName: 'Wi-Fi Client',
            ipAddress: ip || '—',
            macAddress: mac || '—',
            interfaceType: '802.11',
            signalDbm: sig || undefined,
          });
        }
      }
    }
  }

  if (devRoot) {
    const hostsObj = isPlainRecord(devRoot.Hosts) ? devRoot.Hosts : null;
    for (const host of collectInstanceRecords(hostsObj?.Host)) {
      const active = unwrapAcsNode(host.Active);
      if (active === false || active === 'false' || active === 0 || active === '0') continue;
      const mac = normalizeMacAddress(String(unwrapAcsNode(host.PhysAddress) || ''));
      const ip = sanitizeInput(String(unwrapAcsNode(host.IPAddress) || '')).trim();
      const hostName = sanitizeInput(String(unwrapAcsNode(host.HostName) || '')).trim() || 'Client';
      if (mac && seenClientMacs.has(mac)) continue;
      if (mac) seenClientMacs.add(mac);
      if (ip || mac) {
        wifiClients.push({
          hostName,
          ipAddress: ip || '—',
          macAddress: mac || '—',
          interfaceType: 'Wi-Fi',
        });
      }
    }
  }

  const totalAssocCount =
    readAcsNumber(raw, 'InternetGatewayDevice.LANDevice.1.WLANConfiguration.1.TotalAssociations') ??
    readAcsNumber(raw, 'Device.WiFi.AccessPoint.1.AssociatedDeviceNumberOfEntries');

  const wifiClientsCount =
    wifiClients.length > 0
      ? wifiClients.length
      : totalAssocCount !== null && totalAssocCount >= 0
      ? totalAssocCount
      : 0;

  const remoteAccessEnabled =
    readAcsBoolean(raw, 'InternetGatewayDevice.UserInterface.RemoteAccess.Enable') ??
    readAcsBoolean(raw, 'InternetGatewayDevice.X_TP_RemoteManagement.Enable') ??
    readAcsBoolean(raw, 'Device.UserInterface.RemoteAccess.Enable');

  const lastInform =
    typeof raw._lastInform === 'string' && raw._lastInform.trim() ? raw._lastInform.trim() : null;

  return {
    deviceId,
    dataModel,
    vendor,
    model,
    firmware,
    serialNumber,
    uptimeSeconds,
    uptimeFormatted: formatAcsUptime(uptimeSeconds),
    wanIp: wanIps[0] || '',
    wanIps,
    macAddresses,
    pppoeUsernames,
    ssid,
    wifiClientsCount,
    wifiClients,
    remoteAccessEnabled,
    lastInform,
    rawDevice: raw,
  };
}

export function matchAcsDevice(
  devices: NormalizedAcsDevice[],
  target: CustomerRouterTarget
): NormalizedAcsDevice | null {
  const cleanIp = sanitizeInput(target.ip || '').trim();
  const cleanMac = normalizeMacAddress(target.mac || '');
  const cleanUser = sanitizeInput(target.username || '').trim().toLowerCase();

  if (cleanIp) {
    const ipMatch = devices.find((d) => d.wanIps.includes(cleanIp) || d.wanIp === cleanIp);
    if (ipMatch) return ipMatch;
  }

  if (cleanMac) {
    const macMatch = devices.find((d) => d.macAddresses.includes(cleanMac));
    if (macMatch) return macMatch;
  }

  if (cleanUser) {
    const userMatch = devices.find((d) =>
      d.pppoeUsernames.some((u) => u.toLowerCase() === cleanUser)
    );
    if (userMatch) return userMatch;
  }

  return null;
}

export function buildAcsWifiUpdateTask(
  device: NormalizedAcsDevice,
  ssid: string,
  password: string
): AcsTaskPayload {
  const cleanSsid = sanitizeInput(ssid).trim();
  const cleanPass = password.trim();

  if (device.dataModel === 'TR-181') {
    const passPath = hasAcsPath(
      device.rawDevice,
      'Device.WiFi.AccessPoint.1.Security.PreSharedKey'
    )
      ? 'Device.WiFi.AccessPoint.1.Security.PreSharedKey'
      : 'Device.WiFi.AccessPoint.1.Security.KeyPassphrase';

    return {
      name: 'setParameterValues',
      parameterValues: [
        ['Device.WiFi.SSID.1.SSID', cleanSsid, 'xsd:string'],
        [passPath, cleanPass, 'xsd:string'],
      ],
    };
  }

  let passPath = 'InternetGatewayDevice.LANDevice.1.WLANConfiguration.1.PreSharedKey.1.KeyPassphrase';
  if (
    !hasAcsPath(device.rawDevice, passPath) &&
    hasAcsPath(
      device.rawDevice,
      'InternetGatewayDevice.LANDevice.1.WLANConfiguration.1.PreSharedKey.1.PreSharedKey'
    )
  ) {
    passPath = 'InternetGatewayDevice.LANDevice.1.WLANConfiguration.1.PreSharedKey.1.PreSharedKey';
  } else if (
    !hasAcsPath(device.rawDevice, passPath) &&
    hasAcsPath(device.rawDevice, 'InternetGatewayDevice.LANDevice.1.WLANConfiguration.1.KeyPassphrase')
  ) {
    passPath = 'InternetGatewayDevice.LANDevice.1.WLANConfiguration.1.KeyPassphrase';
  }

  return {
    name: 'setParameterValues',
    parameterValues: [
      ['InternetGatewayDevice.LANDevice.1.WLANConfiguration.1.SSID', cleanSsid, 'xsd:string'],
      [passPath, cleanPass, 'xsd:string'],
    ],
  };
}

export function buildAcsEnableRemoteAccessTask(device: NormalizedAcsDevice): AcsTaskPayload {
  if (device.dataModel === 'TR-181') {
    return {
      name: 'setParameterValues',
      parameterValues: [['Device.UserInterface.RemoteAccess.Enable', true, 'xsd:boolean']],
    };
  }

  const candidatePaths = [
    'InternetGatewayDevice.UserInterface.RemoteAccess.Enable',
    'InternetGatewayDevice.X_TP_RemoteManagement.Enable',
    'InternetGatewayDevice.DeviceInfo.X_CT-COM_ServiceManage.WebEnable',
    'InternetGatewayDevice.X_HW_Security.AclServices.HTTPWanEnable',
    'InternetGatewayDevice.X_TENDA_RemoteWeb.Enable',
  ];

  const matched = candidatePaths.filter((p) => hasAcsPath(device.rawDevice, p));
  const pathsToSet =
    matched.length > 0 ? matched : ['InternetGatewayDevice.UserInterface.RemoteAccess.Enable'];

  return {
    name: 'setParameterValues',
    parameterValues: pathsToSet.map((p) => [p, true, 'xsd:boolean']),
  };
}

export function buildAcsRebootTask(): AcsTaskPayload {
  return { name: 'reboot' };
}

export function isMixedContentBlockedError(err: unknown, targetUrl: string): boolean {
  const msg = err instanceof Error ? err.message : String(err || '');
  const isHttpsPage =
    typeof window !== 'undefined' &&
    typeof window.location !== 'undefined' &&
    window.location.protocol === 'https:';
  const isHttpTarget = targetUrl.trim().toLowerCase().startsWith('http://');
  const looksBlocked =
    /failed to fetch|networkerror|load failed|mixed content|insecure|blocked/i.test(msg);
  return Boolean(isHttpsPage && isHttpTarget && looksBlocked);
}

export async function acsFetchDevices(
  baseUrl: string = ACS_API_BASE_URL
): Promise<{
  ok: boolean;
  devices: NormalizedAcsDevice[];
  error?: string;
  mixedContentBlocked?: boolean;
}> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(`${baseUrl}/devices`, {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!res.ok) {
      return { ok: false, devices: [], error: `ACS HTTP ${res.status}` };
    }
    const raw = (await res.json()) as unknown;
    const list = Array.isArray(raw) ? raw : [];
    const devices = list
      .filter((item): item is Record<string, unknown> => isPlainRecord(item))
      .map((item) => normalizeAcsDevice(item));
    return { ok: true, devices };
  } catch (err) {
    const mixedContentBlocked = isMixedContentBlockedError(err, baseUrl);
    return {
      ok: false,
      devices: [],
      mixedContentBlocked,
      error: err instanceof Error ? err.message : 'ACS network unreachable',
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function acsPostDeviceTask(
  deviceId: string,
  task: AcsTaskPayload,
  baseUrl: string = ACS_API_BASE_URL
): Promise<{
  ok: boolean;
  status?: number;
  error?: string;
  mixedContentBlocked?: boolean;
}> {
  const cleanId = sanitizeInput(deviceId).trim();
  if (!cleanId) {
    return { ok: false, error: 'Missing TR-069 Device ID' };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const res = await fetch(
      `${baseUrl}/devices/${encodeURIComponent(cleanId)}/tasks?connection_request`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(task),
        signal: controller.signal,
      }
    );
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      return {
        ok: false,
        status: res.status,
        error: errText ? `HTTP ${res.status}: ${errText.slice(0, 120)}` : `HTTP ${res.status}`,
      };
    }
    return { ok: true, status: res.status };
  } catch (err) {
    const mixedContentBlocked = isMixedContentBlockedError(err, baseUrl);
    return {
      ok: false,
      mixedContentBlocked,
      error: err instanceof Error ? err.message : 'ACS task dispatch failed',
    };
  } finally {
    clearTimeout(timer);
  }
}
