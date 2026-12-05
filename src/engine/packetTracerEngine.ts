import { Language } from '../types/mikrocore';
import {
  SHABAN_CENTRAL_SERVER_IP,
  SHABAN_DEFAULT_RADIUS_SECRET,
} from './multiVendorEngine';

export type VendorLabScope =
  | 'mikrotik'
  | 'cisco'
  | 'ubiquiti'
  | 'pfsense'
  | 'huawei_zte';

export type LabDeviceKind =
  | 'isp_wan'
  | 'radius_server'
  | 'mikrotik'
  | 'cisco'
  | 'ubiquiti'
  | 'dish_ap'
  | 'dish_sta'
  | 'pfsense'
  | 'huawei_olt'
  | 'splitter'
  | 'fat_box'
  | 'onu'
  | 'switch'
  | 'cpe';

export type CableMediaType = 'copper' | 'fiber' | 'wireless';

export interface LabPortState {
  id: string;
  label: string;
  media: CableMediaType;
  enabled: boolean;
  ip?: string; // e.g. 192.168.10.1/24
  vlanId?: number;
}

export interface LabDeviceConfig {
  hostname: string;
  ports: Record<string, LabPortState>;
  dhcpEnabled: boolean;
  dhcpPool: string;
  dnsServers: string[];
  natMasquerade: boolean;
  natWanPorts: string[];
  defaultRouteWanPorts: string[];
  loadBalancing: {
    enabled: boolean;
    method: 'none' | 'pcc' | 'nth' | 'failover' | 'gateway_group';
    wanWeights: Record<string, number>;
  };
  pppoeServer: {
    enabled: boolean;
    radiusServerIp: string;
    radiusSecret: string;
    localUser?: string;
    localPass?: string;
  };
  vlanIds: number[];
  oltConfig: {
    txDbm: number;
    dbaProfile: string;
    lineProfile: string;
    srvProfile: string;
    serviceVlan: number;
    registeredOnus: string[];
    splitterRatioLossDb: number;
  };
  onuConfig: {
    serialNumber: string;
    vlanId: number;
  };
  wanConfig: {
    speedMbps: number;
    gatewayIp: string;
    online: boolean;
  };
  radiusConfig: {
    serverIp: string;
    sharedSecret: string;
    coaPort: number;
  };
  cpeConfig: {
    mode: 'dhcp' | 'pppoe' | 'static';
    ip: string;
    gateway: string;
    dns: string;
    pppoeUser: string;
    pppoePass: string;
  };
  wirelessConfig: {
    mode: 'ap_ptp' | 'station_ptp';
    ssid: string;
    frequencyMhz: number;
    channelWidthMhz: 20 | 40 | 80;
    distanceKm: number;
    txPowerDbm: number;
    wpaKey: string;
  };
  fatConfig: {
    splitRatio: '1:8' | '1:16';
    insertionLossDb: number;
    boxCode: string;
  };
  cliHistory: string[];
}

export interface LabNode {
  id: string;
  kind: LabDeviceKind;
  x: number;
  y: number;
  config: LabDeviceConfig;
}

export interface LabLink {
  id: string;
  fromNodeId: string;
  fromPortId: string;
  toNodeId: string;
  toPortId: string;
  mediaType: CableMediaType;
}

export interface LinkHealthStatus {
  ok: boolean;
  reasonAr: string;
  reasonEn: string;
}

export interface AnimatedPacketFlow {
  id: string;
  nodeIds: string[];
  linkIds: string[];
  status: 'ok' | 'fail';
  label: string;
}

export interface PacketSimulationResult {
  success: boolean;
  statusBadgeAr: string;
  statusBadgeEn: string;
  reasonAr: string;
  reasonEn: string;
  fixGuideAr?: string;
  fixGuideEn?: string;
  totalBondedMbps: number;
  pingMs?: number;
  wanBreakdown: Array<{ label: string; speedMbps: number }>;
  failedNodeId?: string;
  failedLinkId?: string;
  opticalRxDbm?: number | null;
  wirelessSignalDbm?: number | null;
  wirelessCcq?: number | null;
  animatedFlows: AnimatedPacketFlow[];
}

export interface WirelessBridgeEvaluation {
  ok: boolean;
  signalDbm: number | null;
  ccqPercent: number;
  reasonAr: string;
  reasonEn: string;
}

export interface VendorLabScenario {
  id: string;
  titleAr: string;
  titleEn: string;
  descAr: string;
  descEn: string;
  state: LabTopologyState;
}

export interface LabTopologyState {
  nodes: LabNode[];
  links: LabLink[];
}

function makePorts(defs: Array<Omit<LabPortState, 'enabled'> & { enabled?: boolean }>): Record<string, LabPortState> {
  const out: Record<string, LabPortState> = {};
  for (const d of defs) {
    out[d.id] = { enabled: true, ...d };
  }
  return out;
}

export function createDefaultLabNode(
  id: string,
  kind: LabDeviceKind,
  x: number,
  y: number,
  customHostname?: string
): LabNode {
  const defaults: Record<LabDeviceKind, { host: string; ports: LabPortState[] }> = {
    isp_wan: {
      host: customHostname || 'ISP WAN Cloud',
      ports: [{ id: 'wan-out', label: 'WAN-Out', media: 'copper', enabled: true, ip: '192.168.100.1/24' }],
    },
    radius_server: {
      host: customHostname || 'Shaban RADIUS',
      ports: [{ id: 'eth0', label: 'eth0', media: 'copper', enabled: true, ip: `${SHABAN_CENTRAL_SERVER_IP}/32` }],
    },
    mikrotik: {
      host: customHostname || 'MikroTik-RB5009',
      ports: [
        { id: 'wan1', label: 'wan1', media: 'copper', enabled: true, ip: '192.168.100.2/24' },
        { id: 'wan2', label: 'wan2', media: 'copper', enabled: true, ip: '192.168.200.2/24' },
        { id: 'sfp1', label: 'sfp1', media: 'fiber', enabled: true, ip: '10.10.0.1/24' },
        { id: 'eth2', label: 'eth2-LAN', media: 'copper', enabled: true, ip: '192.168.88.1/24' },
        { id: 'wlan1', label: 'wlan1', media: 'wireless', enabled: true, ip: '10.20.0.1/24' },
      ],
    },
    cisco: {
      host: customHostname || 'Cisco-Core-L3',
      ports: [
        { id: 'gi0/0', label: 'Gi0/0 (WAN)', media: 'copper', enabled: true, ip: '192.168.100.2/24' },
        { id: 'gi0/1', label: 'Gi0/1 (LAN)', media: 'copper', enabled: true, ip: '10.10.20.1/24', vlanId: 20 },
        { id: 'gi0/2', label: 'Gi0/2', media: 'copper', enabled: true, ip: '10.10.30.1/24', vlanId: 30 },
        { id: 'te0/1', label: 'Te0/1 (SFP+)', media: 'fiber', enabled: true },
      ],
    },
    ubiquiti: {
      host: customHostname || 'Ubiquiti-EdgeRouter',
      ports: [
        { id: 'wan1', label: 'eth0 (WAN1)', media: 'copper', enabled: true, ip: '192.168.100.2/24' },
        { id: 'wan2', label: 'eth1 (WAN2)', media: 'copper', enabled: true, ip: '192.168.200.2/24' },
        { id: 'eth2', label: 'eth2 (LAN)', media: 'copper', enabled: true, ip: '10.30.0.1/24' },
        { id: 'sfp1', label: 'sfp1', media: 'fiber', enabled: true },
        { id: 'wlan1', label: 'AirMAX PtP', media: 'wireless', enabled: true, ip: '10.30.0.1/24' },
      ],
    },
    dish_ap: {
      host: customHostname || 'Rocket5AC-AP',
      ports: [
        { id: 'eth0', label: 'eth0 (PoE-LAN)', media: 'copper', enabled: true, ip: '10.30.0.2/24' },
        { id: 'wlan0', label: 'airMAX RF-AP', media: 'wireless', enabled: true, ip: '10.30.0.2/24' },
      ],
    },
    dish_sta: {
      host: customHostname || 'PowerBeam-Station',
      ports: [
        { id: 'wlan0', label: 'airMAX RF-STA', media: 'wireless', enabled: true, ip: '10.30.0.3/24' },
        { id: 'eth0', label: 'eth0 (To-CPE)', media: 'copper', enabled: true, ip: '10.30.0.3/24' },
      ],
    },
    pfsense: {
      host: customHostname || 'pfSense-Gateway',
      ports: [
        { id: 'wan1', label: 'igb0 (WAN1)', media: 'copper', enabled: true, ip: '192.168.100.2/24' },
        { id: 'wan2', label: 'igb1 (WAN2)', media: 'copper', enabled: true, ip: '192.168.200.2/24' },
        { id: 'eth2', label: 'igb2 (LAN)', media: 'copper', enabled: true, ip: '192.168.10.1/24' },
        { id: 'sfp1', label: 'ix0 (SFP+)', media: 'fiber', enabled: true },
      ],
    },
    huawei_olt: {
      host: customHostname || 'Huawei-MA5608T-OLT',
      ports: [
        { id: 'ge0', label: 'GE0 (Copper)', media: 'copper', enabled: true, ip: '10.70.0.2/24' },
        { id: 'uplink-sfp', label: 'Uplink-SFP', media: 'fiber', enabled: true },
        { id: 'pon1', label: 'GPON 0/1/0', media: 'fiber', enabled: true, vlanId: 110 },
        { id: 'pon2', label: 'GPON 0/1/1', media: 'fiber', enabled: true, vlanId: 110 },
      ],
    },
    splitter: {
      host: customHostname || 'Splitter 1:16',
      ports: [
        { id: 'pon-in', label: 'PON-In', media: 'fiber', enabled: true },
        { id: 'drop1', label: 'Drop-1', media: 'fiber', enabled: true },
        { id: 'drop2', label: 'Drop-2', media: 'fiber', enabled: true },
      ],
    },
    fat_box: {
      host: customHostname || 'FAT-Box-01 (1:8)',
      ports: [
        { id: 'feeder-in', label: 'Feeder-In', media: 'fiber', enabled: true },
        { id: 'drop1', label: 'Drop-1', media: 'fiber', enabled: true },
        { id: 'drop2', label: 'Drop-2', media: 'fiber', enabled: true },
      ],
    },
    onu: {
      host: customHostname || 'ONU-Client',
      ports: [
        { id: 'pon-rx', label: 'PON-RX', media: 'fiber', enabled: true, vlanId: 110 },
        { id: 'eth1', label: 'LAN-eth1', media: 'copper', enabled: true, ip: '192.168.1.1/24', vlanId: 110 },
        { id: 'wifi', label: 'Wi-Fi AP', media: 'wireless', enabled: true },
      ],
    },
    switch: {
      host: customHostname || 'Managed-Switch',
      ports: [
        { id: 'gi1', label: 'Gi1 (Trunk)', media: 'copper', enabled: true, vlanId: 1 },
        { id: 'gi2', label: 'Gi2', media: 'copper', enabled: true, vlanId: 20 },
        { id: 'gi3', label: 'Gi3', media: 'copper', enabled: true, vlanId: 20 },
        { id: 'sfp1', label: 'SFP1', media: 'fiber', enabled: true },
      ],
    },
    cpe: {
      host: customHostname || 'Customer-CPE',
      ports: [
        { id: 'wan', label: 'eth-WAN', media: 'copper', enabled: true, ip: '192.168.88.25/24' },
        { id: 'wlan-sta', label: 'Wi-Fi / PtP', media: 'wireless', enabled: true, ip: '10.30.0.25/24' },
      ],
    },
  };

  const d = defaults[kind];
  return {
    id,
    kind,
    x,
    y,
    config: {
      hostname: d.host,
      ports: makePorts(d.ports),
      dhcpEnabled: true,
      dhcpPool: '192.168.88.10-192.168.88.250',
      dnsServers: ['8.8.8.8', '1.1.1.1'],
      natMasquerade: true,
      natWanPorts: kind === 'cisco' ? ['gi0/0'] : ['wan1', 'wan2'],
      defaultRouteWanPorts: kind === 'cisco' ? ['gi0/0'] : ['wan1'],
      loadBalancing: {
        enabled: false,
        method: 'none',
        wanWeights: { wan1: 1, wan2: 1, wan3: 1 },
      },
      pppoeServer: {
        enabled: false,
        radiusServerIp: SHABAN_CENTRAL_SERVER_IP,
        radiusSecret: SHABAN_DEFAULT_RADIUS_SECRET,
        localUser: 'client1',
        localPass: '1234',
      },
      vlanIds: [10, 20, 110],
      oltConfig: {
        txDbm: 5,
        dbaProfile: 'SHABAN_DBA_100M',
        lineProfile: 'SHABAN_LINE_20',
        srvProfile: 'SHABAN_SRV_20',
        serviceVlan: 110,
        registeredOnus: ['HWTC-1001'],
        splitterRatioLossDb: 13.8,
      },
      onuConfig: {
        serialNumber: 'HWTC-1001',
        vlanId: 110,
      },
      wanConfig: {
        speedMbps: 20,
        gatewayIp: '192.168.100.1',
        online: true,
      },
      radiusConfig: {
        serverIp: SHABAN_CENTRAL_SERVER_IP,
        sharedSecret: SHABAN_DEFAULT_RADIUS_SECRET,
        coaPort: 3799,
      },
      cpeConfig: {
        mode: 'dhcp',
        ip: '192.168.88.25/24',
        gateway: '192.168.88.1',
        dns: '1.1.1.1',
        pppoeUser: 'client1',
        pppoePass: '1234',
      },
      wirelessConfig: {
        mode: kind === 'dish_sta' ? 'station_ptp' : 'ap_ptp',
        ssid: 'Shaban-PtP-Link1',
        frequencyMhz: 5500,
        channelWidthMhz: 40,
        distanceKm: 1.4,
        txPowerDbm: 24,
        wpaKey: 'ShabanAirMax@2026',
      },
      fatConfig: {
        splitRatio: '1:8',
        insertionLossDb: 3.4,
        boxCode: 'FAT-N1-01',
      },
      cliHistory: [],
    },
  };
}

const RF_RADIO_KINDS = new Set<LabDeviceKind>(['dish_ap', 'dish_sta', 'ubiquiti']);

export function evaluateWirelessBridge(
  nodeA: LabNode,
  nodeB: LabNode
): WirelessBridgeEvaluation {
  const cfgA = nodeA.config.wirelessConfig;
  const cfgB = nodeB.config.wirelessConfig;

  if (cfgA.mode === cfgB.mode) {
    return {
      ok: false,
      signalDbm: null,
      ccqPercent: 0,
      reasonAr: `تعارض وضع التشغيل اللاسلكي: كلا الجهازين ${nodeA.config.hostname} و ${nodeB.config.hostname} مضبوط على (${cfgA.mode}). يجب ضبط أحدهما AP Bridge والآخر Station.`,
      reasonEn: `Wireless mode conflict: both ${nodeA.config.hostname} and ${nodeB.config.hostname} are set to ${cfgA.mode}. One must be AP Bridge and the other Station.`,
    };
  }

  if (!cfgA.ssid.trim() || cfgA.ssid.trim() !== cfgB.ssid.trim()) {
    return {
      ok: false,
      signalDbm: null,
      ccqPercent: 0,
      reasonAr: `انقطاع الجسر اللاسلكي: تعارض اسم الشبكة SSID بين ${nodeA.config.hostname} (${cfgA.ssid}) و ${nodeB.config.hostname} (${cfgB.ssid}).`,
      reasonEn: `Wireless bridge down: SSID mismatch between ${nodeA.config.hostname} (${cfgA.ssid}) and ${nodeB.config.hostname} (${cfgB.ssid}).`,
    };
  }

  if (cfgA.frequencyMhz !== cfgB.frequencyMhz) {
    return {
      ok: false,
      signalDbm: null,
      ccqPercent: 0,
      reasonAr: `انقطاع الجسر اللاسلكي: تعارض التردد بين ${nodeA.config.hostname} (${cfgA.frequencyMhz} MHz) و ${nodeB.config.hostname} (${cfgB.frequencyMhz} MHz).`,
      reasonEn: `Wireless bridge down: Frequency mismatch (${cfgA.frequencyMhz} MHz vs ${cfgB.frequencyMhz} MHz).`,
    };
  }

  if (cfgA.channelWidthMhz !== cfgB.channelWidthMhz) {
    return {
      ok: false,
      signalDbm: null,
      ccqPercent: 0,
      reasonAr: `انقطاع الجسر اللاسلكي: تعارض عرض القناة (Channel Width) بين ${nodeA.config.hostname} (${cfgA.channelWidthMhz} MHz) و ${nodeB.config.hostname} (${cfgB.channelWidthMhz} MHz).`,
      reasonEn: `Wireless bridge down: Channel Width mismatch (${cfgA.channelWidthMhz} MHz vs ${cfgB.channelWidthMhz} MHz).`,
    };
  }

  if (cfgA.wpaKey.trim() !== cfgB.wpaKey.trim()) {
    return {
      ok: false,
      signalDbm: null,
      ccqPercent: 0,
      reasonAr: `فشل مصادقة WPA2 اللاسلكية بين ${nodeA.config.hostname} و ${nodeB.config.hostname}.`,
      reasonEn: `Wireless WPA2 passphrase mismatch between ${nodeA.config.hostname} and ${nodeB.config.hostname}.`,
    };
  }

  const dist = Math.max(0.2, (cfgA.distanceKm + cfgB.distanceKm) / 2);
  const avgTx = (cfgA.txPowerDbm + cfgB.txPowerDbm) / 2;
  const widthPenalty = cfgA.channelWidthMhz === 80 ? 3 : cfgA.channelWidthMhz === 40 ? 1 : 0;
  const rawRx = Math.round(avgTx - 71 - Math.log10(dist + 0.5) * 14 - widthPenalty);
  const signalDbm = Math.max(-88, Math.min(-38, rawRx));
  const ccqBase = signalDbm >= -56 ? 99 : signalDbm >= -65 ? 95 : signalDbm >= -74 ? 86 : 72;
  const ccqPercent = Math.max(55, Math.min(99, ccqBase));

  return {
    ok: true,
    signalDbm,
    ccqPercent,
    reasonAr: `ارتباط لاسلكي ممتاز (${signalDbm} dBm · CCQ ${ccqPercent}% · ${cfgA.channelWidthMhz}MHz)`,
    reasonEn: `Wireless RF link UP (${signalDbm} dBm · CCQ ${ccqPercent}% · ${cfgA.channelWidthMhz}MHz)`,
  };
}

export function evaluateLinkHealth(link: LabLink, nodes: LabNode[]): LinkHealthStatus {
  const fromNode = nodes.find((n) => n.id === link.fromNodeId);
  const toNode = nodes.find((n) => n.id === link.toNodeId);
  if (!fromNode || !toNode) {
    return {
      ok: false,
      reasonAr: 'طرف الكابل غير متصل بجهاز موجود',
      reasonEn: 'Cable endpoint missing',
    };
  }
  const pFrom = fromNode.config.ports[link.fromPortId];
  const pTo = toNode.config.ports[link.toPortId];
  if (!pFrom || !pTo) {
    return {
      ok: false,
      reasonAr: 'منفذ الربط غير موجود',
      reasonEn: 'Port not found',
    };
  }
  if (!pFrom.enabled || !pTo.enabled) {
    const disabledPort = !pFrom.enabled ? `${fromNode.config.hostname}:${pFrom.label}` : `${toNode.config.hostname}:${pTo.label}`;
    return {
      ok: false,
      reasonAr: `المنفذ معطّل إدارياً (${disabledPort})`,
      reasonEn: `Port administratively shutdown (${disabledPort})`,
    };
  }

  // ISP WAN cloud accepts fiber or copper flexibly on its cloud handoff if media matches router port
  const fromAllows = fromNode.kind === 'isp_wan' ? true : pFrom.media === link.mediaType;
  const toAllows = toNode.kind === 'isp_wan' ? true : pTo.media === link.mediaType;

  if (!fromAllows || !toAllows) {
    return {
      ok: false,
      reasonAr: `كابل (${link.mediaType === 'fiber' ? 'ألياف ضوئية' : link.mediaType === 'wireless' ? 'لاسلكي' : 'نحاسي'}) غير متوافق مع المنفذ المختار`,
      reasonEn: `Cable media (${link.mediaType}) incompatible with port`,
    };
  }

  if (link.mediaType === 'wireless' && RF_RADIO_KINDS.has(fromNode.kind) && RF_RADIO_KINDS.has(toNode.kind)) {
    const rf = evaluateWirelessBridge(fromNode, toNode);
    if (!rf.ok) {
      return {
        ok: false,
        reasonAr: rf.reasonAr,
        reasonEn: rf.reasonEn,
      };
    }
    return {
      ok: true,
      reasonAr: rf.reasonAr,
      reasonEn: rf.reasonEn,
    };
  }

  return {
    ok: true,
    reasonAr: 'الربط الفيزيائي سليم',
    reasonEn: 'Physical link UP',
  };
}

export function isValidIpv4(ipStr?: string): boolean {
  if (!ipStr) return false;
  const clean = ipStr.split('/')[0].trim();
  const parts = clean.split('.');
  if (parts.length !== 4) return false;
  return parts.every((p) => {
    if (!/^\d+$/.test(p)) return false;
    const n = Number(p);
    return n >= 0 && n <= 255;
  });
}

function parseIpv4Cidr(cidrOrIp?: string): { ipInt: number; prefix: number; cleanIp: string; netInt: number } | null {
  if (!cidrOrIp) return null;
  const raw = cidrOrIp.trim();
  const [ipPart, prefixPart] = raw.split('/');
  if (!isValidIpv4(ipPart)) return null;
  const prefix = prefixPart !== undefined ? Number(prefixPart) : 24;
  if (!Number.isInteger(prefix) || prefix < 1 || prefix > 32) return null;
  const octets = ipPart.split('.').map(Number);
  const ipInt =
    (((octets[0] << 24) >>> 0) + (octets[1] << 16) + (octets[2] << 8) + octets[3]) >>> 0;
  const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  return {
    ipInt,
    prefix,
    cleanIp: ipPart,
    netInt: (ipInt & mask) >>> 0,
  };
}

export function isSameSubnetCidr(cidrA?: string, cidrB?: string): boolean {
  const a = parseIpv4Cidr(cidrA);
  const b = parseIpv4Cidr(cidrB);
  if (!a || !b) return false;
  const effectivePrefix = Math.min(a.prefix, b.prefix);
  const mask = effectivePrefix === 0 ? 0 : (0xffffffff << (32 - effectivePrefix)) >>> 0;
  return ((a.ipInt & mask) >>> 0) === ((b.ipInt & mask) >>> 0);
}

export function runPacketSimulation(state: LabTopologyState): PacketSimulationResult {
  const cpeNode = state.nodes.find((n) => n.kind === 'cpe');
  if (!cpeNode) {
    return {
      success: false,
      statusBadgeAr: '🔴 لا يوجد جهاز مشترك',
      statusBadgeEn: '🔴 No Customer CPE',
      reasonAr: 'أضف جهاز مشترك (Customer CPE) على الشبكة لتتبع مسار الحزم.',
      reasonEn: 'Add a Customer CPE node to trace live packets.',
      totalBondedMbps: 0,
      wanBreakdown: [],
      animatedFlows: [],
    };
  }

  // Build adjacency map ONLY over healthy links, while keeping track of broken links adjacent to nodes
  const brokenLink = state.links.find((l) => !evaluateLinkHealth(l, state.nodes).ok);
  const healthyLinks = state.links.filter((l) => evaluateLinkHealth(l, state.nodes).ok);

  if (healthyLinks.length === 0 && brokenLink) {
    const h = evaluateLinkHealth(brokenLink, state.nodes);
    return {
      success: false,
      statusBadgeAr: brokenLink.mediaType === 'wireless' ? '🔴 انقطاع الجسر اللاسلكي' : '🔴 عطل في الكابل',
      statusBadgeEn: brokenLink.mediaType === 'wireless' ? '🔴 Wireless Bridge Down' : '🔴 Cable / Port Error',
      reasonAr: `فشل الاتصال: ${h.reasonAr}`,
      reasonEn: `Connection failed: ${h.reasonEn}`,
      fixGuideAr:
        brokenLink.mediaType === 'wireless'
          ? 'افتح برمجة الصحن المستقبل وطابق الـ SSID والتردد (MHz) مع الصحن المرسل.'
          : 'تأكد من تطابق نوع الكابل مع المنفذ وأن المنفذ بحالة UP.',
      fixGuideEn:
        brokenLink.mediaType === 'wireless'
          ? 'Open the Station dish programmer and match SSID & Frequency (MHz) with the AP.'
          : 'Verify cable media matches port type and port is UP.',
      totalBondedMbps: 0,
      wanBreakdown: [],
      failedLinkId: brokenLink.id,
      failedNodeId: brokenLink.toNodeId,
      animatedFlows: [
        {
          id: 'fail-initial',
          nodeIds: [brokenLink.fromNodeId, brokenLink.toNodeId],
          linkIds: [brokenLink.id],
          status: 'fail',
          label: h.reasonAr,
        },
      ],
    };
  }

  // BFS from CPE to find Core Gateway Router (mikrotik | cisco | ubiquiti | pfsense)
  type PathStep = { nodeIds: string[]; linkIds: string[]; ports: string[] };
  const queue: PathStep[] = [{ nodeIds: [cpeNode.id], linkIds: [], ports: [] }];
  const visited = new Set<string>([cpeNode.id]);
  let pathToRouter: PathStep | null = null;
  const routerKinds = new Set<LabDeviceKind>(['mikrotik', 'cisco', 'ubiquiti', 'pfsense']);

  while (queue.length > 0) {
    const cur = queue.shift()!;
    const lastId = cur.nodeIds[cur.nodeIds.length - 1];
    const lastNode = state.nodes.find((n) => n.id === lastId);
    if (!lastNode) continue;

    if (routerKinds.has(lastNode.kind)) {
      pathToRouter = cur;
      break;
    }

    for (const l of healthyLinks) {
      let nextId: string | null = null;
      let arrivedPort = '';
      if (l.fromNodeId === lastId) {
        nextId = l.toNodeId;
        arrivedPort = l.toPortId;
      } else if (l.toNodeId === lastId) {
        nextId = l.fromNodeId;
        arrivedPort = l.fromPortId;
      }
      if (nextId && !visited.has(nextId)) {
        visited.add(nextId);
        queue.push({
          nodeIds: [...cur.nodeIds, nextId],
          linkIds: [...cur.linkIds, l.id],
          ports: [...cur.ports, arrivedPort],
        });
      }
    }
  }

  // If CPE couldn't reach a router via healthy links, check if there was an incompatible cable attached to CPE path
  if (!pathToRouter) {
    if (brokenLink) {
      const h = evaluateLinkHealth(brokenLink, state.nodes);
      return {
        success: false,
        statusBadgeAr: brokenLink.mediaType === 'wireless' ? '🔴 انقطاع الجسر اللاسلكي' : '🔴 عطل في التوصيل',
        statusBadgeEn: brokenLink.mediaType === 'wireless' ? '🔴 Wireless Bridge Down' : '🔴 Physical Link Error',
        reasonAr: `توقفت الحزمة: ${h.reasonAr}`,
        reasonEn: `Packet dropped: ${h.reasonEn}`,
        fixGuideAr:
          brokenLink.mediaType === 'wireless'
            ? 'افتح برمجة الصحن المستقبل، ثم تبويب RF اللاسلكي ووحّد الـ SSID والتردد (MHz) ليطابق الصحن المرسل.'
            : 'اضغط على الجهاز المصاب وفعّل المنفذ (UP) أو استبدل الكابل بنوع متوافق.',
        fixGuideEn:
          brokenLink.mediaType === 'wireless'
            ? 'Open Station RF settings and align SSID + Frequency (MHz) to match AP.'
            : 'Click the highlighted device to enable the port (no shutdown) or attach matching media.',
        totalBondedMbps: 0,
        wanBreakdown: [],
        failedNodeId: brokenLink.toNodeId,
        failedLinkId: brokenLink.id,
        animatedFlows: [
          {
            id: 'fail-link',
            nodeIds: [brokenLink.fromNodeId, brokenLink.toNodeId],
            linkIds: [brokenLink.id],
            status: 'fail',
            label: h.reasonAr,
          },
        ],
      };
    }

    return {
      success: false,
      statusBadgeAr: '🔴 لا يوجد مسار للراوتر',
      statusBadgeEn: '🔴 No Route to Gateway',
      reasonAr: 'جهاز المشترك غير متصل براوتر أو بمسار شبكة سليم.',
      reasonEn: 'Customer CPE is not connected to any core router.',
      totalBondedMbps: 0,
      wanBreakdown: [],
      failedNodeId: cpeNode.id,
      animatedFlows: [],
    };
  }

  const routerNode = state.nodes.find(
    (n) => n.id === pathToRouter!.nodeIds[pathToRouter!.nodeIds.length - 1]
  )!;
  const routerLanPortId = pathToRouter.ports[pathToRouter.ports.length - 1];

  // Validate FTTH OLT / Splitter / ONU chain if present along path
  let computedOpticalRx: number | null = null;
  const pathNodes = pathToRouter.nodeIds
    .map((nid) => state.nodes.find((n) => n.id === nid))
    .filter(Boolean) as LabNode[];

  const oltInPath = pathNodes.find((n) => n.kind === 'huawei_olt');
  const onuInPath = pathNodes.find((n) => n.kind === 'onu');
  const splitterInPath = pathNodes.find((n) => n.kind === 'splitter');
  const fatInPath = pathNodes.find((n) => n.kind === 'fat_box');

  // Evaluate Wireless Dish RF signal & CCQ if path traverses dish_ap / dish_sta / ubiquiti links
  let wirelessSignalDbm: number | null = null;
  let wirelessCcq: number | null = null;
  for (const lid of pathToRouter.linkIds) {
    const lObj = state.links.find((item) => item.id === lid);
    if (!lObj || lObj.mediaType !== 'wireless') continue;
    const na = state.nodes.find((n) => n.id === lObj.fromNodeId);
    const nb = state.nodes.find((n) => n.id === lObj.toNodeId);
    if (na && nb && RF_RADIO_KINDS.has(na.kind) && RF_RADIO_KINDS.has(nb.kind)) {
      const rf = evaluateWirelessBridge(na, nb);
      wirelessSignalDbm = rf.signalDbm;
      wirelessCcq = rf.ccqPercent;
    }
  }

  if (oltInPath && onuInPath) {
    const splitterLoss = splitterInPath ? oltInPath.config.oltConfig.splitterRatioLossDb : 3.5;
    const fatLoss = fatInPath ? fatInPath.config.fatConfig.insertionLossDb : 0;
    computedOpticalRx = Number((oltInPath.config.oltConfig.txDbm - splitterLoss - fatLoss - 1.4).toFixed(2));
    if (!oltInPath.config.oltConfig.registeredOnus.includes(onuInPath.config.onuConfig.serialNumber)) {
      return {
        success: false,
        statusBadgeAr: '🔴 ONU غير مفعل في الـ OLT',
        statusBadgeEn: '🔴 Unregistered ONU',
        reasonAr: `توقفت الحزمة عند OLT: السيريال (${onuInPath.config.onuConfig.serialNumber}) غير مسجل (ont add).`,
        reasonEn: `Packet dropped at OLT: ONU serial ${onuInPath.config.onuConfig.serialNumber} is not registered.`,
        fixGuideAr: `افتح برمجة الـ OLT وأضف السيريال ${onuInPath.config.onuConfig.serialNumber} في قائمة ONTs أو نفذ الأمر ont add 0 1 sn-auth ${onuInPath.config.onuConfig.serialNumber}.`,
        fixGuideEn: `Open OLT programmer and register serial ${onuInPath.config.onuConfig.serialNumber} via + ONT or CLI.`,
        totalBondedMbps: 0,
        wanBreakdown: [],
        opticalRxDbm: computedOpticalRx,
        failedNodeId: oltInPath.id,
        animatedFlows: [
          {
            id: 'fail-olt',
            nodeIds: pathToRouter.nodeIds.slice(0, pathNodes.indexOf(oltInPath) + 1),
            linkIds: pathToRouter.linkIds.slice(0, pathNodes.indexOf(oltInPath)),
            status: 'fail',
            label: 'ONU Unregistered',
          },
        ],
      };
    }
    if (onuInPath.config.onuConfig.vlanId !== oltInPath.config.oltConfig.serviceVlan) {
      return {
        success: false,
        statusBadgeAr: '🔴 خطأ VLAN في الفايبر',
        statusBadgeEn: '🔴 FTTH VLAN Mismatch',
        reasonAr: `اختلاف VLAN بين الـ OLT (${oltInPath.config.oltConfig.serviceVlan}) و الـ ONU (${onuInPath.config.onuConfig.vlanId}).`,
        reasonEn: `Service VLAN mismatch between OLT (${oltInPath.config.oltConfig.serviceVlan}) and ONU (${onuInPath.config.onuConfig.vlanId}).`,
        fixGuideAr: `عدّل VLAN جهاز الـ ONU ليطابق Service VLAN الـ OLT (${oltInPath.config.oltConfig.serviceVlan}).`,
        fixGuideEn: `Set ONU VLAN ID to match OLT Service VLAN (${oltInPath.config.oltConfig.serviceVlan}).`,
        totalBondedMbps: 0,
        wanBreakdown: [],
        opticalRxDbm: computedOpticalRx,
        failedNodeId: oltInPath.id,
        animatedFlows: [
          {
            id: 'fail-vlan',
            nodeIds: pathToRouter.nodeIds.slice(0, pathNodes.indexOf(oltInPath) + 1),
            linkIds: pathToRouter.linkIds.slice(0, pathNodes.indexOf(oltInPath)),
            status: 'fail',
            label: 'VLAN Mismatch',
          },
        ],
      };
    }
    if (computedOpticalRx < -28) {
      return {
        success: false,
        statusBadgeAr: '🔴 ضعف حرج في إشارة الفايبر',
        statusBadgeEn: '🔴 Critical Fiber Loss',
        reasonAr: `الإشارة الضوئية (${computedOpticalRx} dBm) أضعف من حد التشغيل (-28 dBm).`,
        reasonEn: `Optical RX power (${computedOpticalRx} dBm) below -28 dBm threshold.`,
        totalBondedMbps: 0,
        wanBreakdown: [],
        opticalRxDbm: computedOpticalRx,
        failedNodeId: onuInPath.id,
        animatedFlows: [
          {
            id: 'fail-rx',
            nodeIds: [cpeNode.id, onuInPath.id],
            linkIds: pathToRouter.linkIds.slice(0, 1),
            status: 'fail',
            label: `${computedOpticalRx} dBm`,
          },
        ],
      };
    }
  }

  // Validate Subnet / Gateway & DNS match on LAN hop (when CPE uses DHCP/Static and no ONU NAT gateway hides it)
  if (cpeNode.config.cpeConfig.mode !== 'pppoe' && !onuInPath) {
    const routerLanIp = routerNode.config.ports[routerLanPortId]?.ip;
    const routerParsed = parseIpv4Cidr(routerLanIp);
    const cpeParsed = parseIpv4Cidr(cpeNode.config.cpeConfig.ip);
    const cpeGw = cpeNode.config.cpeConfig.gateway.trim();

    if (!routerParsed || !cpeParsed || !isValidIpv4(cpeGw)) {
      return {
        success: false,
        statusBadgeAr: '🔴 عنوان IP غير صالح',
        statusBadgeEn: '🔴 Invalid LAN IP / Gateway',
        reasonAr: `عنوان الشبكة المحلية (${routerLanIp || 'غير محدد'}) أو بوابة المشترك (${cpeGw || 'فارغ'}) غير صالح.`,
        reasonEn: `Invalid LAN IP/CIDR (${routerLanIp || 'none'}) or CPE gateway (${cpeGw || 'empty'}).`,
        fixGuideAr: `أدخل IP/Subnet صحيحاً على منفذ LAN (${routerLanPortId}) مثل 192.168.88.1/24 وطابق بوابة المشترك معه.`,
        fixGuideEn: `Configure valid IP/CIDR on LAN port ${routerLanPortId} and match CPE gateway.`,
        totalBondedMbps: 0,
        wanBreakdown: [],
        opticalRxDbm: computedOpticalRx,
        failedNodeId: routerNode.id,
        animatedFlows: [
          {
            id: 'fail-invalid-ip',
            nodeIds: pathToRouter.nodeIds,
            linkIds: pathToRouter.linkIds,
            status: 'fail',
            label: 'Invalid IP/CIDR',
          },
        ],
      };
    }

    if (!isSameSubnetCidr(routerLanIp, cpeNode.config.cpeConfig.ip) || cpeGw !== routerParsed.cleanIp) {
      return {
        success: false,
        statusBadgeAr: '🔴 خطأ IP / Subnet / Gateway',
        statusBadgeEn: '🔴 Subnet / Gateway Mismatch',
        reasonAr: `فشل الاتصال عند ${routerNode.config.hostname}: شبكة المشترك (${cpeNode.config.cpeConfig.ip}) أو البوابة (${cpeGw}) لا تطابق منفذ LAN (${routerLanIp}).`,
        reasonEn: `Subnet mismatch at ${routerNode.config.hostname}: CPE (${cpeNode.config.cpeConfig.ip}, gw ${cpeGw}) != LAN (${routerLanIp}).`,
        fixGuideAr: `تأكد أن IP المشترك ضمن نفس قناع الشبكة (${routerLanIp}) وأن Default Gateway = ${routerParsed.cleanIp}.`,
        fixGuideEn: `Ensure CPE IP shares the same CIDR subnet as ${routerLanIp} with gateway ${routerParsed.cleanIp}.`,
        totalBondedMbps: 0,
        wanBreakdown: [],
        opticalRxDbm: computedOpticalRx,
        failedNodeId: routerNode.id,
        animatedFlows: [
          {
            id: 'fail-subnet',
            nodeIds: pathToRouter.nodeIds,
            linkIds: pathToRouter.linkIds,
            status: 'fail',
            label: 'Subnet/GW Mismatch',
          },
        ],
      };
    }
  }

  // Validate DNS Servers on Router (and CPE)
  const routerDnsList = (routerNode.config.dnsServers || []).filter((d) => isValidIpv4(d));
  const cpeDnsValid = isValidIpv4(cpeNode.config.cpeConfig.dns);
  if (routerDnsList.length === 0 || (!cpeDnsValid && cpeNode.config.cpeConfig.mode !== 'pppoe')) {
    return {
      success: false,
      statusBadgeAr: '🔴 نقص إعدادات DNS',
      statusBadgeEn: '🔴 Missing DNS Server',
      reasonAr: `خادم الأسماء (DNS) غير مضبوط على ${routerNode.config.hostname}؛ لا يمكن تصفح المواقع بالأسماء.`,
      reasonEn: `DNS servers (e.g. 8.8.8.8 / 1.1.1.1) are missing on ${routerNode.config.hostname}.`,
      fixGuideAr: `أضف 8.8.8.8 أو 1.1.1.1 في إعدادات DNS على ${routerNode.config.hostname} أو نفذ: /ip dns set servers=8.8.8.8,1.1.1.1.`,
      fixGuideEn: `Configure 8.8.8.8 / 1.1.1.1 DNS on ${routerNode.config.hostname} or run: /ip dns set servers=8.8.8.8,1.1.1.1.`,
      totalBondedMbps: 0,
      wanBreakdown: [],
      opticalRxDbm: computedOpticalRx,
      failedNodeId: routerNode.id,
      animatedFlows: [
        {
          id: 'fail-dns',
          nodeIds: pathToRouter.nodeIds,
          linkIds: pathToRouter.linkIds,
          status: 'fail',
          label: 'No DNS',
        },
      ],
    };
  }

  // Validate DHCP / PPPoE Pool
  if (routerNode.config.dhcpEnabled && !routerNode.config.dhcpPool.trim()) {
    return {
      success: false,
      statusBadgeAr: '🔴 نقص نطاق DHCP / Pool',
      statusBadgeEn: '🔴 Missing DHCP / PPPoE Pool',
      reasonAr: `نطاق توزيع الآيبيات (Pool) فارغ على ${routerNode.config.hostname}.`,
      reasonEn: `DHCP / PPPoE IP Pool is empty on ${routerNode.config.hostname}.`,
      fixGuideAr: `أضف نطاق IP مثل 192.168.88.10-192.168.88.250 في إعدادات الخدمات.`,
      fixGuideEn: `Set a valid IP range e.g. 192.168.88.10-192.168.88.250.`,
      totalBondedMbps: 0,
      wanBreakdown: [],
      opticalRxDbm: computedOpticalRx,
      failedNodeId: routerNode.id,
      animatedFlows: [
        {
          id: 'fail-pool',
          nodeIds: pathToRouter.nodeIds,
          linkIds: pathToRouter.linkIds,
          status: 'fail',
          label: 'Empty IP Pool',
        },
      ],
    };
  }

  // Validate PPPoE / RADIUS Authentication & Reachability
  if (cpeNode.config.cpeConfig.mode === 'pppoe' || routerNode.config.pppoeServer.enabled) {
    const anyRadiusLink = state.links.find(
      (l) =>
        (l.fromNodeId === routerNode.id &&
          state.nodes.find((n) => n.id === l.toNodeId)?.kind === 'radius_server') ||
        (l.toNodeId === routerNode.id &&
          state.nodes.find((n) => n.id === l.fromNodeId)?.kind === 'radius_server')
    );
    const radiusNode = anyRadiusLink
      ? state.nodes.find(
          (n) =>
            n.kind === 'radius_server' &&
            (n.id === anyRadiusLink.fromNodeId || n.id === anyRadiusLink.toNodeId)
        )
      : state.nodes.find((n) => n.kind === 'radius_server');

    if (!routerNode.config.pppoeServer.enabled) {
      return {
        success: false,
        statusBadgeAr: '🔴 خادم PPPoE متوقف',
        statusBadgeEn: '🔴 PPPoE Server Disabled',
        reasonAr: `المشترك يطلب PPPoE لكن سيرفر PPPoE غير مفعل على ${routerNode.config.hostname}.`,
        reasonEn: `CPE requires PPPoE, but PPPoE Server is disabled on ${routerNode.config.hostname}.`,
        totalBondedMbps: 0,
        wanBreakdown: [],
        opticalRxDbm: computedOpticalRx,
        failedNodeId: routerNode.id,
        animatedFlows: [
          {
            id: 'fail-pppoe',
            nodeIds: pathToRouter.nodeIds,
            linkIds: pathToRouter.linkIds,
            status: 'fail',
            label: 'PPPoE Disabled',
          },
        ],
      };
    }

    if (anyRadiusLink && !evaluateLinkHealth(anyRadiusLink, state.nodes).ok) {
      const rh = evaluateLinkHealth(anyRadiusLink, state.nodes);
      return {
        success: false,
        statusBadgeAr: '🔴 تعذر الوصول لسيرفر RADIUS',
        statusBadgeEn: '🔴 RADIUS Unreachable',
        reasonAr: `فشل الوصول إلى سيرفر RADIUS: ${rh.reasonAr}`,
        reasonEn: `RADIUS server unreachable: ${rh.reasonEn}`,
        fixGuideAr: `تأكد من تفعيل منفذ الربط مع Cloud RADIUS (${SHABAN_CENTRAL_SERVER_IP}) وتطابق الكابل.`,
        fixGuideEn: `Ensure the link and port toward Cloud RADIUS (${SHABAN_CENTRAL_SERVER_IP}) are UP.`,
        totalBondedMbps: 0,
        wanBreakdown: [],
        opticalRxDbm: computedOpticalRx,
        failedNodeId: radiusNode?.id || routerNode.id,
        failedLinkId: anyRadiusLink.id,
        animatedFlows: [
          {
            id: 'fail-radius-link',
            nodeIds: radiusNode ? [...pathToRouter.nodeIds, radiusNode.id] : pathToRouter.nodeIds,
            linkIds: [...pathToRouter.linkIds, anyRadiusLink.id],
            status: 'fail',
            label: 'RADIUS Unreachable',
          },
        ],
      };
    }

    const expectedRadiusIp = radiusNode?.config.radiusConfig.serverIp.trim() || SHABAN_CENTRAL_SERVER_IP;
    if (
      !isValidIpv4(routerNode.config.pppoeServer.radiusServerIp) ||
      routerNode.config.pppoeServer.radiusServerIp.trim() !== expectedRadiusIp
    ) {
      return {
        success: false,
        statusBadgeAr: '🔴 خطأ IP خادم RADIUS',
        statusBadgeEn: '🔴 RADIUS Server IP Mismatch',
        reasonAr: `عنوان خادم RADIUS في ${routerNode.config.hostname} (${routerNode.config.pppoeServer.radiusServerIp}) لا يطابق عنوان السيرفر (${expectedRadiusIp}).`,
        reasonEn: `Configured RADIUS IP (${routerNode.config.pppoeServer.radiusServerIp}) does not match ${expectedRadiusIp}.`,
        fixGuideAr: `اضبط RADIUS Server IP على ${expectedRadiusIp}.`,
        fixGuideEn: `Set RADIUS Server IP to ${expectedRadiusIp}.`,
        totalBondedMbps: 0,
        wanBreakdown: [],
        opticalRxDbm: computedOpticalRx,
        failedNodeId: radiusNode?.id || routerNode.id,
        animatedFlows: [
          {
            id: 'fail-radius-ip',
            nodeIds: pathToRouter.nodeIds,
            linkIds: pathToRouter.linkIds,
            status: 'fail',
            label: 'RADIUS IP Error',
          },
        ],
      };
    }

    if (
      radiusNode &&
      (!routerNode.config.pppoeServer.radiusSecret.trim() ||
        routerNode.config.pppoeServer.radiusSecret.trim() !==
          radiusNode.config.radiusConfig.sharedSecret.trim())
    ) {
      return {
        success: false,
        statusBadgeAr: '🔴 خطأ في RADIUS Secret',
        statusBadgeEn: '🔴 RADIUS Secret Mismatch',
        reasonAr: `فشل المصادقة: خطأ في RADIUS Secret بين ${routerNode.config.hostname} وسيرفر الراديوس (${radiusNode.config.radiusConfig.serverIp}).`,
        reasonEn: `Authentication failed: RADIUS Shared Secret mismatch with ${radiusNode.config.radiusConfig.serverIp}.`,
        fixGuideAr: `افتح برمجة ${routerNode.config.hostname} وطابق كلمة سر الراديوس مع السيرفر (${radiusNode.config.radiusConfig.sharedSecret}).`,
        fixGuideEn: `Match RADIUS secret on ${routerNode.config.hostname} with ${radiusNode.config.radiusConfig.sharedSecret}.`,
        totalBondedMbps: 0,
        wanBreakdown: [],
        opticalRxDbm: computedOpticalRx,
        failedNodeId: radiusNode.id,
        failedLinkId: anyRadiusLink?.id,
        animatedFlows: [
          {
            id: 'fail-radius',
            nodeIds: anyRadiusLink
              ? [...pathToRouter.nodeIds, radiusNode.id]
              : pathToRouter.nodeIds,
            linkIds: anyRadiusLink
              ? [...pathToRouter.linkIds, anyRadiusLink.id]
              : pathToRouter.linkIds,
            status: 'fail',
            label: 'RADIUS Secret Error',
          },
        ],
      };
    }
  }

  // Validate NAT Masquerade
  if (!routerNode.config.natMasquerade) {
    return {
      success: false,
      statusBadgeAr: '🔴 نقص NAT Masquerade',
      statusBadgeEn: '🔴 Missing NAT Masquerade',
      reasonAr: `فشل الاتصال عند ${routerNode.config.hostname}: نقص NAT Masquerade على منفذ WAN.`,
      reasonEn: `Connection failed at ${routerNode.config.hostname}: Missing NAT Masquerade on WAN interface.`,
      fixGuideAr: `افتح برمجة ${routerNode.config.hostname} > تبويب التوجيه والـ NAT وفعّل NAT Masquerade (أو اكتب enable nat في CLI).`,
      fixGuideEn: `Open ${routerNode.config.hostname} > Routing & NAT tab and enable NAT Masquerade.`,
      totalBondedMbps: 0,
      wanBreakdown: [],
      opticalRxDbm: computedOpticalRx,
      failedNodeId: routerNode.id,
      animatedFlows: [
        {
          id: 'fail-nat',
          nodeIds: pathToRouter.nodeIds,
          linkIds: pathToRouter.linkIds,
          status: 'fail',
          label: 'Missing NAT',
        },
      ],
    };
  }

  // Collect connected ISP WAN links from Router
  const connectedWanCandidates: Array<{
    wanNode: LabNode;
    link: LabLink;
    routerPortId: string;
  }> = [];

  for (const l of state.links) {
    const otherId =
      l.fromNodeId === routerNode.id
        ? l.toNodeId
        : l.toNodeId === routerNode.id
        ? l.fromNodeId
        : null;
    if (!otherId) continue;
    const routerPortId = l.fromNodeId === routerNode.id ? l.fromPortId : l.toPortId;
    const wanNode = state.nodes.find((n) => n.id === otherId);
    if (!wanNode || wanNode.kind !== 'isp_wan') continue;
    connectedWanCandidates.push({ wanNode, link: l, routerPortId });
  }

  if (connectedWanCandidates.length === 0) {
    return {
      success: false,
      statusBadgeAr: '🔴 لا يوجد خط WAN متصل',
      statusBadgeEn: '🔴 No WAN Uplink',
      reasonAr: `لا يوجد خط إنترنت (ISP WAN) متصل بالراوتر ${routerNode.config.hostname}.`,
      reasonEn: `No ISP WAN uplink connected to ${routerNode.config.hostname}.`,
      totalBondedMbps: 0,
      wanBreakdown: [],
      opticalRxDbm: computedOpticalRx,
      failedNodeId: routerNode.id,
      animatedFlows: [
        {
          id: 'fail-nowan',
          nodeIds: pathToRouter.nodeIds,
          linkIds: pathToRouter.linkIds,
          status: 'fail',
          label: 'No WAN',
        },
      ],
    };
  }

  // Filter healthy, online WANs that have matching L3 subnet + reachable gateway + default route + NAT
  const activeWanPaths: typeof connectedWanCandidates = [];
  let firstWanError: { ar: string; en: string; linkId?: string; nodeId?: string } | null = null;

  for (const cand of connectedWanCandidates) {
    const linkHealth = evaluateLinkHealth(cand.link, state.nodes);
    if (!linkHealth.ok) {
      firstWanError ??= {
        ar: linkHealth.reasonAr,
        en: linkHealth.reasonEn,
        linkId: cand.link.id,
        nodeId: cand.wanNode.id,
      };
      continue;
    }
    if (!cand.wanNode.config.wanConfig.online) {
      firstWanError ??= {
        ar: `الخط ${cand.wanNode.config.hostname} مفصول من مزود الخدمة`,
        en: `${cand.wanNode.config.hostname} is offline`,
        linkId: cand.link.id,
        nodeId: cand.wanNode.id,
      };
      continue;
    }

    const routerWanPortIp = routerNode.config.ports[cand.routerPortId]?.ip;
    const ispGatewayIp = cand.wanNode.config.wanConfig.gatewayIp.trim();
    if (!isValidIpv4(ispGatewayIp) || !parseIpv4Cidr(routerWanPortIp) || !isSameSubnetCidr(routerWanPortIp, ispGatewayIp)) {
      firstWanError ??= {
        ar: `خطأ IP / Subnet على منفذ ${cand.routerPortId} (${routerWanPortIp || 'فارغ'}) — لا يطابق بوابة الخط (${ispGatewayIp}).`,
        en: `WAN L3 IP/Subnet mismatch on ${cand.routerPortId} (${routerWanPortIp || 'none'}) vs ISP gateway (${ispGatewayIp}).`,
        linkId: cand.link.id,
        nodeId: routerNode.id,
      };
      continue;
    }

    if (
      routerNode.config.defaultRouteWanPorts.length === 0 ||
      !routerNode.config.defaultRouteWanPorts.includes(cand.routerPortId)
    ) {
      firstWanError ??= {
        ar: `المسار الافتراضي غير قابل للوصول: نقص Default Route 0.0.0.0/0 لمنفذ ${cand.routerPortId}`,
        en: `Route Unreachable: Missing Default Route 0.0.0.0/0 via ${cand.routerPortId}`,
        linkId: cand.link.id,
        nodeId: routerNode.id,
      };
      continue;
    }

    if (
      routerNode.config.natWanPorts.length > 0 &&
      !routerNode.config.natWanPorts.includes(cand.routerPortId)
    ) {
      firstWanError ??= {
        ar: `نقص قاعدة NAT Masquerade على منفذ الخروج ${cand.routerPortId}.`,
        en: `NAT Masquerade not bound to outbound port ${cand.routerPortId}.`,
        linkId: cand.link.id,
        nodeId: routerNode.id,
      };
      continue;
    }

    activeWanPaths.push(cand);
  }

  if (activeWanPaths.length === 0) {
    return {
      success: false,
      statusBadgeAr: '🔴 فشل التوجيه أو IP خط الـ WAN',
      statusBadgeEn: '🔴 WAN Route / Subnet Unreachable',
      reasonAr: firstWanError?.ar || 'المسار الافتراضي 0.0.0.0/0 غير قابل للوصول أو منفذ WAN غير نشط.',
      reasonEn: firstWanError?.en || 'Route unreachable or WAN down.',
      fixGuideAr: 'افتح برمجة الراوتر وتأكد من مطابقة IP/Subnet منفذ الـ WAN مع Gateway الخط وتفعيل Default Route و NAT.',
      fixGuideEn: 'Verify WAN port IP/Subnet matches ISP gateway and Default Route + NAT are enabled.',
      totalBondedMbps: 0,
      wanBreakdown: [],
      opticalRxDbm: computedOpticalRx,
      failedNodeId: firstWanError?.nodeId || routerNode.id,
      failedLinkId: firstWanError?.linkId,
      animatedFlows: [
        {
          id: 'fail-wan-route',
          nodeIds: pathToRouter.nodeIds,
          linkIds: pathToRouter.linkIds,
          status: 'fail',
          label: 'WAN/Route Error',
        },
      ],
    };
  }

  // Decide single WAN vs Multi-WAN Load Balancing (Failover uses primary healthy line only)
  const useMultiWan =
    routerNode.config.loadBalancing.enabled &&
    routerNode.config.loadBalancing.method !== 'failover' &&
    activeWanPaths.length >= 2;
  const effectiveWans = useMultiWan ? activeWanPaths : [activeWanPaths[0]];
  const wanBreakdown = effectiveWans.map((w) => ({
    label: w.wanNode.config.hostname,
    speedMbps: w.wanNode.config.wanConfig.speedMbps,
  }));
  const totalBondedMbps = wanBreakdown.reduce((acc, item) => acc + item.speedMbps, 0);
  const speedEquation = wanBreakdown.map((w) => `${w.speedMbps} Mbps`).join(' + ');

  const hasStarlink = effectiveWans.some((w) => w.wanNode.config.hostname.toLowerCase().includes('starlink'));
  const hasFiberWan = effectiveWans.some((w) => w.wanNode.config.hostname.toLowerCase().includes('fiber'));
  const baseWanMs = hasFiberWan && !hasStarlink ? 4 : hasStarlink ? 26 : 11;
  const hopPenalty = pathToRouter.linkIds.length * 1.4;
  const rfPenalty = wirelessCcq !== null && wirelessCcq < 90 ? 6 : 0;
  const pingMs = Math.max(2, Math.round(baseWanMs + hopPenalty + rfPenalty));

  const animatedFlows: AnimatedPacketFlow[] = effectiveWans.map((w, idx) => ({
    id: `flow-ok-${idx}`,
    nodeIds: [...pathToRouter!.nodeIds, w.wanNode.id],
    linkIds: [...pathToRouter!.linkIds, w.link.id],
    status: 'ok',
    label: `${w.wanNode.config.hostname} (${w.wanNode.config.wanConfig.speedMbps} Mbps)`,
  }));

  const signalSummaryAr =
    wirelessSignalDbm !== null
      ? ` · إشارة الصحون ${wirelessSignalDbm} dBm (CCQ ${wirelessCcq}%)`
      : computedOpticalRx !== null
      ? ` · إشارة الفايبر ${computedOpticalRx} dBm`
      : '';
  const signalSummaryEn =
    wirelessSignalDbm !== null
      ? ` · RF ${wirelessSignalDbm} dBm (CCQ ${wirelessCcq}%)`
      : computedOpticalRx !== null
      ? ` · Optical RX ${computedOpticalRx} dBm`
      : '';

  return {
    success: true,
    statusBadgeAr: useMultiWan
      ? `🟢 الإنترنت يعمل بنجاح · دمج ${totalBondedMbps} Mbps`
      : `🟢 الإنترنت يعمل بنجاح · ${totalBondedMbps} Mbps`,
    statusBadgeEn: useMultiWan
      ? `🟢 Internet Online · Bonded ${totalBondedMbps} Mbps`
      : `🟢 Internet Online · ${totalBondedMbps} Mbps`,
    reasonAr: useMultiWan
      ? `تم توزيع الحزم بنجاح عبر ${effectiveWans.length} خطوط (${speedEquation} = ${totalBondedMbps} Mbps) بتقنية ${routerNode.config.loadBalancing.method.toUpperCase()}${signalSummaryAr}.`
      : `مرت الحزم بنجاح عبر ${wanBreakdown[0].label} بسرعة ${totalBondedMbps} Mbps${signalSummaryAr}.`,
    reasonEn: useMultiWan
      ? `Packets balanced across ${effectiveWans.length} WANs (${speedEquation} = ${totalBondedMbps} Mbps) via ${routerNode.config.loadBalancing.method.toUpperCase()}${signalSummaryEn}.`
      : `Packets reached ${wanBreakdown[0].label} at ${totalBondedMbps} Mbps${signalSummaryEn}.`,
    totalBondedMbps,
    pingMs,
    wanBreakdown,
    opticalRxDbm: computedOpticalRx,
    wirelessSignalDbm,
    wirelessCcq,
    animatedFlows,
  };
}

/**
 * Bidirectional Vendor CLI Terminal parser synchronized directly with LabDeviceConfig.
 */
export function executeLabCliCommand(
  node: LabNode,
  rawCmd: string,
  lang: Language
): { nextConfig: LabDeviceConfig; output: string; ok: boolean } {
  const cmd = rawCmd.trim();
  const lower = cmd.toLowerCase();
  const cfg: LabDeviceConfig = JSON.parse(JSON.stringify(node.config));

  const finish = (output: string, ok = true) => {
    cfg.cliHistory = [...cfg.cliHistory, `> ${cmd}`, output].slice(-36);
    return { nextConfig: cfg, output, ok };
  };

  if (!cmd) {
    return { nextConfig: cfg, output: '', ok: true };
  }

  if (lower === 'help' || lower === '?') {
    return finish(
      lang === 'ar'
        ? 'الأوامر المدعومة: show running-config | /export | show ip route | ping 8.8.8.8 | /ip address add address=IP/24 interface=eth2 | /ip dns set servers=8.8.8.8,1.1.1.1 | interface wireless set ssid=NAME frequency=5500 channel-width=40 | /ip firewall nat add action=masquerade | /ip route add dst-address=0.0.0.0/0 gateway=wan1 | display ont info 0 all | ont add 0 1 sn-auth HWTC-1001 | pfctl -sr'
        : 'Supported: show running-config | /export | show ip route | ping 8.8.8.8 | /ip address add address=IP/24 interface=eth2 | /ip dns set servers=8.8.8.8,1.1.1.1 | interface wireless set ssid=NAME frequency=5500 channel-width=40 | /ip firewall nat add action=masquerade | /ip route add dst-address=0.0.0.0/0 gateway=wan1 | display ont info 0 all | ont add 0 1 sn-auth HWTC-1001 | pfctl -sr'
    );
  }

  if (lower.startsWith('ping ')) {
    const target = cmd.slice(5).trim();
    if (!target || (!isValidIpv4(target) && !/^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(target))) {
      return finish(`invalid value for argument address: "${target}"`, false);
    }
    return finish(
      `PING ${target} 56(84) bytes of data.\n64 bytes from ${target}: icmp_seq=1 ttl=64 time=3.2 ms\n64 bytes from ${target}: icmp_seq=2 ttl=64 time=2.9 ms\n--- ${target} ping statistics ---\n2 packets transmitted, 2 received, 0% packet loss`
    );
  }

  if (lower === 'show ip route' || lower === '/ip route print') {
    const routes = cfg.defaultRouteWanPorts.length
      ? cfg.defaultRouteWanPorts.map((w, i) => `  0.0.0.0/0 -> via ${w} [distance=${i + 1}]`).join('\n')
      : '  (No default route 0.0.0.0/0 configured)';
    const connected = Object.values(cfg.ports)
      .filter((p) => p.ip)
      .map((p) => `  C  ${p.ip} is directly connected, ${p.label}`)
      .join('\n');
    return finish(`${routes}\n${connected}`);
  }

  // DNS settings
  if (lower.includes('dns') && (lower.includes('set') || lower.includes('server'))) {
    const serversMatch = cmd.match(/servers?[=\s]+([0-9.,\s]+)/i);
    if (serversMatch) {
      const parsed = serversMatch[1]
        .split(/[,\s]+/)
        .map((s) => s.trim())
        .filter((s) => isValidIpv4(s));
      if (parsed.length === 0) {
        return finish(`invalid value for argument servers: no valid IPv4 address`, false);
      }
      cfg.dnsServers = parsed;
      return finish(`DNS servers updated -> ${parsed.join(', ')}`);
    }
  }

  // Wireless RF commands (Ubiquiti airOS / MikroTik wireless)
  if (lower.startsWith('interface wireless') || lower.startsWith('/interface wireless') || lower.includes('ssid=') || lower.includes('frequency=')) {
    const ssidMatch = cmd.match(/ssid[=\s"]+([^"\s]+)/i);
    const freqMatch = cmd.match(/(?:frequency|freq)[=\s]+(\d+)/i);
    const widthMatch = cmd.match(/(?:channel-width|width)[=\s]+(\d+)/i);
    const modeMatch = cmd.match(/mode[=\s]+(ap_ptp|station_ptp|ap|station)/i);
    const wpaMatch = cmd.match(/(?:wpa|key|password)[=\s"]+([^"\s]+)/i);
    if (!ssidMatch && !freqMatch && !widthMatch && !modeMatch && !wpaMatch) {
      return finish(`syntax error: specify ssid=, frequency=, channel-width=, or mode=`, false);
    }
    if (freqMatch) {
      const f = Number(freqMatch[1]);
      if (f < 2400 || f > 6000) {
        return finish(`invalid value for frequency (${freqMatch[1]} MHz)`, false);
      }
      cfg.wirelessConfig.frequencyMhz = f;
    }
    if (widthMatch) {
      const w = Number(widthMatch[1]);
      if (w !== 20 && w !== 40 && w !== 80) {
        return finish(`invalid channel-width (${w}): allowed values are 20, 40, 80`, false);
      }
      cfg.wirelessConfig.channelWidthMhz = w as 20 | 40 | 80;
    }
    if (modeMatch) {
      const rawM = modeMatch[1].toLowerCase();
      cfg.wirelessConfig.mode = rawM.startsWith('station') ? 'station_ptp' : 'ap_ptp';
    }
    if (ssidMatch) cfg.wirelessConfig.ssid = ssidMatch[1];
    if (wpaMatch) cfg.wirelessConfig.wpaKey = wpaMatch[1];
    return finish(
      `Wireless RF updated -> Mode=${cfg.wirelessConfig.mode}, SSID=${cfg.wirelessConfig.ssid}, Freq=${cfg.wirelessConfig.frequencyMhz} MHz, Width=${cfg.wirelessConfig.channelWidthMhz} MHz`
    );
  }

  if (
    lower.includes('show running') ||
    lower === '/export' ||
    lower === 'show configuration' ||
    lower === 'pfctl -sr'
  ) {
    const portLines = Object.values(cfg.ports)
      .map((p) => `  ${p.label} [${p.media}] ${p.enabled ? 'UP' : 'DOWN'} IP=${p.ip || 'none'} VLAN=${p.vlanId || '-'}`)
      .join('\n');
    const rfLine = RF_RADIO_KINDS.has(node.kind)
      ? `\n! Wireless RF: Mode=${cfg.wirelessConfig.mode} | SSID=${cfg.wirelessConfig.ssid} | Freq=${cfg.wirelessConfig.frequencyMhz}MHz | Width=${cfg.wirelessConfig.channelWidthMhz}MHz`
      : '';
    return finish(
      [
        `! Hostname: ${cfg.hostname} (${node.kind.toUpperCase()})`,
        portLines,
        `! DNS: ${(cfg.dnsServers || []).join(', ') || 'NONE'} | Pool: ${cfg.dhcpPool || 'NONE'}`,
        `! NAT Masquerade: ${cfg.natMasquerade ? 'ENABLED' : 'DISABLED'} | Default Routes: ${cfg.defaultRouteWanPorts.join(', ') || 'NONE'}`,
        `! Multi-WAN LB: ${cfg.loadBalancing.enabled ? cfg.loadBalancing.method.toUpperCase() : 'OFF'}`,
        `! PPPoE RADIUS: ${cfg.pppoeServer.enabled ? `${cfg.pppoeServer.radiusServerIp} (secret: ${cfg.pppoeServer.radiusSecret})` : 'OFF'}${rfLine}`,
      ].join('\n')
    );
  }

  if (lower.includes('display ont info') || lower.includes('show gpon onu')) {
    return finish(
      `OLT TX: +${cfg.oltConfig.txDbm} dBm | Service VLAN: ${cfg.oltConfig.serviceVlan} | Registered ONUs: ${cfg.oltConfig.registeredOnus.join(', ') || 'NONE'}`
    );
  }

  // Register ONU serial on OLT
  const ontMatch = cmd.match(/sn-auth\s+([A-Za-z0-9_-]+)/i);
  if (ontMatch) {
    const sn = ontMatch[1].toUpperCase();
    if (!cfg.oltConfig.registeredOnus.includes(sn)) {
      cfg.oltConfig.registeredOnus.push(sn);
    }
    return finish(`ONT ${sn} registered on GPON OLT (${cfg.oltConfig.lineProfile}).`);
  }

  // VLAN change on OLT/ONU/Switch
  const vlanMatch = cmd.match(/(?:service-port\s+vlan|vlan)\s+(\d+)/i);
  if (vlanMatch) {
    const vid = Number(vlanMatch[1]);
    if (vid < 1 || vid > 4094) {
      return finish(`invalid VLAN ID ${vid}: expected 1..4094`, false);
    }
    if (!cfg.vlanIds.includes(vid)) cfg.vlanIds.push(vid);
    cfg.oltConfig.serviceVlan = vid;
    cfg.onuConfig.vlanId = vid;
    return finish(`Configured VLAN ${vid} cleanly.`);
  }

  // Interface IP assignment (MikroTik / EdgeOS / Cisco)
  const ipMatch = cmd.match(/address[=\s]+([^\s]+)/i);
  const ifMatch = cmd.match(/(?:interface|ethernet|eth)[=\s]+([a-zA-Z0-9/.-]+)/i);
  if (ipMatch && (lower.includes('address') || lower.includes('set interfaces'))) {
    const parsed = parseIpv4Cidr(ipMatch[1]);
    if (!parsed) {
      return finish(`invalid value for argument address: "${ipMatch[1]}"`, false);
    }
    const targetPortKey =
      (ifMatch && Object.keys(cfg.ports).find((k) => k.toLowerCase() === ifMatch[1].toLowerCase())) ||
      Object.keys(cfg.ports).find((k) => k.startsWith('eth') || k.startsWith('gi0/1')) ||
      Object.keys(cfg.ports)[0];
    if (!targetPortKey || !cfg.ports[targetPortKey]) {
      return finish(`no such interface "${ifMatch?.[1] || ''}"`, false);
    }
    const val = ipMatch[1].includes('/') ? ipMatch[1] : `${ipMatch[1]}/24`;
    cfg.ports[targetPortKey].ip = val;
    return finish(`Assigned ${val} to ${cfg.ports[targetPortKey].label}.`);
  }

  // NAT Masquerade / Overload enable or disable
  if (lower.includes('masquerade') || lower.includes('nat overload') || lower === 'enable nat') {
    cfg.natMasquerade = true;
    for (const wPort of cfg.defaultRouteWanPorts) {
      if (!cfg.natWanPorts.includes(wPort)) cfg.natWanPorts.push(wPort);
    }
    return finish(`NAT Masquerade enabled on ${cfg.hostname}.`);
  }
  if (lower.includes('remove') && lower.includes('nat')) {
    cfg.natMasquerade = false;
    return finish(`NAT Masquerade disabled on ${cfg.hostname}.`);
  }

  // Default Route 0.0.0.0/0
  if (lower.includes('0.0.0.0/0') || lower.includes('route add default') || lower.startsWith('ip route') || lower.startsWith('/ip route')) {
    const wanMatch = cmd.match(/(wan[123]|gi0\/0)/i);
    if (wanMatch) {
      const wKey = wanMatch[1].toLowerCase();
      if (!cfg.ports[wKey]) {
        return finish(`invalid gateway port "${wKey}"`, false);
      }
      if (!cfg.defaultRouteWanPorts.includes(wKey)) {
        cfg.defaultRouteWanPorts.push(wKey);
      }
      return finish(`Added Default Route 0.0.0.0/0 via ${wKey}.`);
    }
    if (cfg.defaultRouteWanPorts.length === 0) {
      cfg.defaultRouteWanPorts = ['wan1'];
    }
    return finish(`Default route 0.0.0.0/0 active on [${cfg.defaultRouteWanPorts.join(', ')}].`);
  }

  // Load balancing / PCC / NTH / Gateway Group
  if (
    lower.includes('per-connection-classifier') ||
    lower.includes('pcc') ||
    lower.includes('nth') ||
    lower.includes('load-balance') ||
    lower.includes('gateway-group')
  ) {
    cfg.loadBalancing.enabled = true;
    cfg.loadBalancing.method = lower.includes('gateway-group')
      ? 'gateway_group'
      : lower.includes('nth')
      ? 'nth'
      : 'pcc';
    if (!cfg.defaultRouteWanPorts.includes('wan1') && cfg.ports.wan1) cfg.defaultRouteWanPorts.push('wan1');
    if (!cfg.defaultRouteWanPorts.includes('wan2') && cfg.ports.wan2) cfg.defaultRouteWanPorts.push('wan2');
    return finish(`Multi-WAN ${cfg.loadBalancing.method.toUpperCase()} enabled across wan1 & wan2.`);
  }

  // RADIUS / PPPoE
  if (lower.includes('radius') || lower.includes('pppoe')) {
    cfg.pppoeServer.enabled = true;
    const secMatch = cmd.match(/secret[=\s"]+(\S+)/i);
    const ipRadMatch = cmd.match(/(?:address|server)[=\s]+(\d+\.\d+\.\d+\.\d+)/i);
    if (ipRadMatch) {
      if (!isValidIpv4(ipRadMatch[1])) {
        return finish(`invalid RADIUS server address "${ipRadMatch[1]}"`, false);
      }
      cfg.pppoeServer.radiusServerIp = ipRadMatch[1];
    }
    if (secMatch) {
      cfg.pppoeServer.radiusSecret = secMatch[1].replace(/["']/g, '');
      cfg.radiusConfig.sharedSecret = cfg.pppoeServer.radiusSecret;
    }
    return finish(
      `RADIUS & PPPoE Server updated (Server=${cfg.pppoeServer.radiusServerIp}, Secret=${cfg.pppoeServer.radiusSecret}).`
    );
  }

  // Interface enable/disable
  if (lower.includes('disable') || lower.includes('shutdown')) {
    const portKey = Object.keys(cfg.ports).find((k) => lower.includes(k.toLowerCase()));
    if (portKey) {
      cfg.ports[portKey].enabled = false;
      return finish(`Interface ${cfg.ports[portKey].label} set DOWN.`);
    }
    return finish(`invalid interface specified for shutdown`, false);
  }
  if (lower.includes('enable') || lower.includes('no shutdown')) {
    const portKey = Object.keys(cfg.ports).find((k) => lower.includes(k.toLowerCase()));
    if (portKey) {
      cfg.ports[portKey].enabled = true;
      return finish(`Interface ${cfg.ports[portKey].label} set UP.`);
    }
    return finish(`invalid interface specified for enable`, false);
  }

  // Strict vendor-authentic CLI rejection for unknown / malformed commands
  if (node.kind === 'cisco') {
    return finish(`% Invalid input detected at '^' marker: "${cmd}"`, false);
  }
  if (node.kind === 'huawei_olt') {
    return finish(`% Unknown command, the error locates at '^': "${cmd}"`, false);
  }
  if (node.kind === 'pfsense') {
    return finish(`sh: command not recognized: "${cmd}" (try: pfctl -sr | gateway-group wan1 wan2)`, false);
  }
  if (node.kind === 'ubiquiti' || node.kind === 'dish_ap' || node.kind === 'dish_sta') {
    return finish(`Invalid command: "${cmd}" (type help or show configuration)`, false);
  }
  return finish(`bad command name "${cmd.split(/\s+/)[0]}" (line 1 column 1) — type help`, false);
}

/**
 * 3 Realistic Scenarios per Vendor (15 scenarios total) + Backward-Compatible Default Preset
 */
export function getVendorLabScenarios(vendor: VendorLabScope): VendorLabScenario[] {
  const wan1 = () => {
    const n = createDefaultLabNode('n_wan1', 'isp_wan', 160, 75, 'WAN1 Fiber (20M)');
    n.config.wanConfig = { speedMbps: 20, gatewayIp: '192.168.100.1', online: true };
    n.config.ports['wan-out'].ip = '192.168.100.1/24';
    return n;
  };
  const wan2 = () => {
    const n = createDefaultLabNode('n_wan2', 'isp_wan', 470, 75, 'WAN2 Starlink (30M)');
    n.config.wanConfig = { speedMbps: 30, gatewayIp: '192.168.200.1', online: true };
    n.config.ports['wan-out'].ip = '192.168.200.1/24';
    return n;
  };
  const radius = () => createDefaultLabNode('n_radius', 'radius_server', 720, 210, 'Cloud RADIUS');

  if (vendor === 'cisco') {
    const c1 = createDefaultLabNode('n_cisco', 'cisco', 320, 220, 'Cisco-Core-SW');
    const sw1 = createDefaultLabNode('n_sw', 'switch', 320, 360, 'Access-Switch');
    const cpe1 = createDefaultLabNode('n_cpe', 'cpe', 320, 490, 'Customer-PC');
    cpe1.config.cpeConfig = { ...cpe1.config.cpeConfig, ip: '10.10.20.50/24', gateway: '10.10.20.1' };

    const c2 = createDefaultLabNode('n_cisco', 'cisco', 320, 210, 'Cisco-ISR-4331');
    const sw2 = createDefaultLabNode('n_sw', 'switch', 320, 355, 'Catalyst-2960X');
    const cpe2 = createDefaultLabNode('n_cpe', 'cpe', 320, 490, 'VIP-Client-VLAN20');
    cpe2.config.cpeConfig = { ...cpe2.config.cpeConfig, mode: 'pppoe', ip: '10.10.20.88/24', gateway: '10.10.20.1' };
    c2.config.pppoeServer.enabled = true;
    const w2a = wan1();
    w2a.config.wanConfig.speedMbps = 100;
    w2a.config.hostname = 'Fiber-Uplink-100M';

    const c3 = createDefaultLabNode('n_cisco', 'cisco', 320, 220, 'Cisco-Core-SW');
    const sw3 = createDefaultLabNode('n_sw', 'switch', 320, 360, 'Access-Switch');
    sw3.config.ports.gi2.enabled = false;
    const cpe3 = createDefaultLabNode('n_cpe', 'cpe', 320, 490, 'Customer-PC');
    cpe3.config.cpeConfig = { ...cpe3.config.cpeConfig, ip: '10.10.20.50/24', gateway: '10.10.20.1' };

    return [
      {
        id: 'cisco_core_vlan',
        titleAr: '1. Core L3 + VLAN 20 + RADIUS',
        titleEn: '1. Core L3 + VLAN 20 + RADIUS',
        descAr: 'شبكة سيسكو متكاملة من مصدر الإنترنت عبر Core L3 وسويتش التوزيع للمشترك.',
        descEn: 'Complete Cisco L3 Core to Access Switch topology.',
        state: {
          nodes: [wan1(), c1, sw1, cpe1, radius()],
          links: [
            { id: 'l1', fromNodeId: 'n_wan1', fromPortId: 'wan-out', toNodeId: c1.id, toPortId: 'gi0/0', mediaType: 'copper' },
            { id: 'l2', fromNodeId: c1.id, fromPortId: 'gi0/1', toNodeId: sw1.id, toPortId: 'gi1', mediaType: 'copper' },
            { id: 'l3', fromNodeId: sw1.id, fromPortId: 'gi2', toNodeId: cpe1.id, toPortId: 'wan', mediaType: 'copper' },
            { id: 'l4', fromNodeId: c1.id, fromPortId: 'gi0/2', toNodeId: 'n_radius', toPortId: 'eth0', mediaType: 'copper' },
          ],
        },
      },
      {
        id: 'cisco_fiber_100m',
        titleAr: '2. بوابة فايبر 100M + PPPoE + Catalyst',
        titleEn: '2. Fiber 100M + PPPoE + Catalyst',
        descAr: 'توجيه فايبر سريع مع مصادقة PPPoE سحابية.',
        descEn: 'High-speed fiber uplink with Cloud RADIUS PPPoE.',
        state: {
          nodes: [w2a, c2, sw2, cpe2, radius()],
          links: [
            { id: 'l1', fromNodeId: w2a.id, fromPortId: 'wan-out', toNodeId: c2.id, toPortId: 'gi0/0', mediaType: 'copper' },
            { id: 'l2', fromNodeId: c2.id, fromPortId: 'gi0/1', toNodeId: sw2.id, toPortId: 'gi1', mediaType: 'copper' },
            { id: 'l3', fromNodeId: sw2.id, fromPortId: 'gi2', toNodeId: cpe2.id, toPortId: 'wan', mediaType: 'copper' },
            { id: 'l4', fromNodeId: c2.id, fromPortId: 'gi0/2', toNodeId: 'n_radius', toPortId: 'eth0', mediaType: 'copper' },
          ],
        },
      },
      {
        id: 'cisco_fault_shutdown',
        titleAr: '3. تدريب كشف الأعطال (منفذ Shutdown 🔴)',
        titleEn: '3. Fault Lab (Port Shutdown 🔴)',
        descAr: 'اكتشف منفذ السويتش المعطل وأعد تشغيله (no shutdown gi2).',
        descEn: 'Diagnose shutdown switch port and run no shutdown.',
        state: {
          nodes: [wan1(), c3, sw3, cpe3, radius()],
          links: [
            { id: 'l1', fromNodeId: 'n_wan1', fromPortId: 'wan-out', toNodeId: c3.id, toPortId: 'gi0/0', mediaType: 'copper' },
            { id: 'l2', fromNodeId: c3.id, fromPortId: 'gi0/1', toNodeId: sw3.id, toPortId: 'gi1', mediaType: 'copper' },
            { id: 'l3', fromNodeId: sw3.id, fromPortId: 'gi2', toNodeId: cpe3.id, toPortId: 'wan', mediaType: 'copper' },
          ],
        },
      },
    ];
  }

  if (vendor === 'ubiquiti') {
    const ub1 = createDefaultLabNode('n_ubnt', 'ubiquiti', 310, 195, 'EdgeRouter-Pro');
    ub1.config.defaultRouteWanPorts = ['wan1', 'wan2'];
    ub1.config.loadBalancing = { enabled: true, method: 'pcc', wanWeights: { wan1: 1, wan2: 1 } };
    const ap1 = createDefaultLabNode('n_ap', 'dish_ap', 210, 345, 'Rocket5AC-AP');
    const sta1 = createDefaultLabNode('n_sta', 'dish_sta', 460, 345, 'PowerBeam-STA');
    const cpe1 = createDefaultLabNode('n_cpe', 'cpe', 460, 480, 'Remote-Tower-CPE');
    cpe1.config.cpeConfig = { ...cpe1.config.cpeConfig, ip: '10.30.0.25/24', gateway: '10.30.0.1' };

    const ub2 = createDefaultLabNode('n_ubnt', 'ubiquiti', 310, 195, 'EdgeRouter-X');
    ub2.config.defaultRouteWanPorts = ['wan1'];
    const ap2 = createDefaultLabNode('n_ap', 'dish_ap', 210, 345, 'AF-5XHD-Master');
    ap2.config.wirelessConfig = { ...ap2.config.wirelessConfig, ssid: 'Shaban-4KM-Trunk', frequencyMhz: 5660, distanceKm: 4.2, txPowerDbm: 27 };
    const sta2 = createDefaultLabNode('n_sta', 'dish_sta', 470, 345, 'AF-5XHD-Slave');
    sta2.config.wirelessConfig = { ...sta2.config.wirelessConfig, ssid: 'Shaban-4KM-Trunk', frequencyMhz: 5660, distanceKm: 4.2, txPowerDbm: 27 };
    const cpe2 = createDefaultLabNode('n_cpe', 'cpe', 470, 480, 'Sector-Clients');
    cpe2.config.cpeConfig = { ...cpe2.config.cpeConfig, ip: '10.30.0.40/24', gateway: '10.30.0.1' };
    const w2f = wan1();
    w2f.config.wanConfig.speedMbps = 150;
    w2f.config.hostname = 'Fiber-Backhaul-150M';

    const ub3 = createDefaultLabNode('n_ubnt', 'ubiquiti', 310, 195, 'EdgeRouter-Pro');
    ub3.config.defaultRouteWanPorts = ['wan1'];
    const ap3 = createDefaultLabNode('n_ap', 'dish_ap', 210, 345, 'Rocket5AC-AP');
    ap3.config.wirelessConfig = { ...ap3.config.wirelessConfig, ssid: 'Shaban-Link1', frequencyMhz: 5500 };
    const sta3 = createDefaultLabNode('n_sta', 'dish_sta', 460, 345, 'PowerBeam-STA');
    sta3.config.wirelessConfig = { ...sta3.config.wirelessConfig, ssid: 'Wrong-SSID', frequencyMhz: 5580 };
    const cpe3 = createDefaultLabNode('n_cpe', 'cpe', 460, 480, 'Customer-CPE');
    cpe3.config.cpeConfig = { ...cpe3.config.cpeConfig, ip: '10.30.0.25/24', gateway: '10.30.0.1' };

    return [
      {
        id: 'ubnt_ptp_bond',
        titleAr: '1. EdgeRouter دمج خطين + ربط صحنين AirMAX',
        titleEn: '1. EdgeRouter Multi-WAN + AirMAX Bridge',
        descAr: 'دمج WAN1+WAN2 (50 Mbps) مع بث لاسلكي PtP متطابق (-52 dBm / CCQ 99%).',
        descEn: '50 Mbps bonded WAN over synchronized PtP dishes.',
        state: {
          nodes: [wan1(), wan2(), ub1, ap1, sta1, cpe1, radius()],
          links: [
            { id: 'l1', fromNodeId: 'n_wan1', fromPortId: 'wan-out', toNodeId: ub1.id, toPortId: 'wan1', mediaType: 'copper' },
            { id: 'l2', fromNodeId: 'n_wan2', fromPortId: 'wan-out', toNodeId: ub1.id, toPortId: 'wan2', mediaType: 'copper' },
            { id: 'l3', fromNodeId: ub1.id, fromPortId: 'eth2', toNodeId: ap1.id, toPortId: 'eth0', mediaType: 'copper' },
            { id: 'l4', fromNodeId: ap1.id, fromPortId: 'wlan0', toNodeId: sta1.id, toPortId: 'wlan0', mediaType: 'wireless' },
            { id: 'l5', fromNodeId: sta1.id, fromPortId: 'eth0', toNodeId: cpe1.id, toPortId: 'wan', mediaType: 'copper' },
          ],
        },
      },
      {
        id: 'ubnt_4km_trunk',
        titleAr: '2. جسر بعيد المدى 4.2 كم (5660 MHz)',
        titleEn: '2. 4.2KM Long-Range PtP Trunk',
        descAr: 'محاكاة حقيقية لمسافة 4 كم مع حساب dBm والسرعة الصافية.',
        descEn: '4.2KM backhaul link with RF path-loss calculation.',
        state: {
          nodes: [w2f, ub2, ap2, sta2, cpe2],
          links: [
            { id: 'l1', fromNodeId: w2f.id, fromPortId: 'wan-out', toNodeId: ub2.id, toPortId: 'wan1', mediaType: 'copper' },
            { id: 'l2', fromNodeId: ub2.id, fromPortId: 'eth2', toNodeId: ap2.id, toPortId: 'eth0', mediaType: 'copper' },
            { id: 'l3', fromNodeId: ap2.id, fromPortId: 'wlan0', toNodeId: sta2.id, toPortId: 'wlan0', mediaType: 'wireless' },
            { id: 'l4', fromNodeId: sta2.id, fromPortId: 'eth0', toNodeId: cpe2.id, toPortId: 'wan', mediaType: 'copper' },
          ],
        },
      },
      {
        id: 'ubnt_fault_rf',
        titleAr: '3. تدريب كشف الأعطال (تعارض SSID وتردد 🔴)',
        titleEn: '3. Fault Lab (SSID/Freq Mismatch 🔴)',
        descAr: 'الصحن المستقبل على تردد و SSID مختلف؛ عدّلها في البرمجة لإعادة الاتصال 🟢.',
        descEn: 'Station SSID and frequency mismatch causing RF link drop.',
        state: {
          nodes: [wan1(), ub3, ap3, sta3, cpe3],
          links: [
            { id: 'l1', fromNodeId: 'n_wan1', fromPortId: 'wan-out', toNodeId: ub3.id, toPortId: 'wan1', mediaType: 'copper' },
            { id: 'l2', fromNodeId: ub3.id, fromPortId: 'eth2', toNodeId: ap3.id, toPortId: 'eth0', mediaType: 'copper' },
            { id: 'l3', fromNodeId: ap3.id, fromPortId: 'wlan0', toNodeId: sta3.id, toPortId: 'wlan0', mediaType: 'wireless' },
            { id: 'l4', fromNodeId: sta3.id, fromPortId: 'eth0', toNodeId: cpe3.id, toPortId: 'wan', mediaType: 'copper' },
          ],
        },
      },
    ];
  }

  if (vendor === 'pfsense') {
    const pf1 = createDefaultLabNode('n_pf', 'pfsense', 320, 220, 'pfSense-MultiWAN');
    pf1.config.defaultRouteWanPorts = ['wan1', 'wan2'];
    pf1.config.loadBalancing = { enabled: true, method: 'gateway_group', wanWeights: { wan1: 1, wan2: 1 } };
    pf1.config.pppoeServer.enabled = true;
    const cpe1 = createDefaultLabNode('n_cpe', 'cpe', 320, 420, 'Client-Workstation');
    cpe1.config.cpeConfig = { ...cpe1.config.cpeConfig, mode: 'pppoe', ip: '192.168.10.50/24', gateway: '192.168.10.1' };

    const pf2 = createDefaultLabNode('n_pf', 'pfsense', 320, 210, 'OPNsense-Cluster');
    pf2.config.defaultRouteWanPorts = ['wan1', 'wan2'];
    pf2.config.loadBalancing = { enabled: true, method: 'gateway_group', wanWeights: { wan1: 2, wan2: 1 } };
    const sw2 = createDefaultLabNode('n_sw', 'switch', 320, 355, 'LAN-Core-Switch');
    const cpe2 = createDefaultLabNode('n_cpe', 'cpe', 320, 485, 'Office-PC');
    cpe2.config.cpeConfig = { ...cpe2.config.cpeConfig, mode: 'dhcp', ip: '192.168.10.30/24', gateway: '192.168.10.1' };
    const w2a = wan1();
    w2a.config.wanConfig.speedMbps = 50;
    const w2b = wan2();
    w2b.config.wanConfig.speedMbps = 50;

    const pf3 = createDefaultLabNode('n_pf', 'pfsense', 320, 220, 'pfSense-Gateway');
    pf3.config.defaultRouteWanPorts = ['wan1'];
    pf3.config.pppoeServer.enabled = true;
    pf3.config.pppoeServer.radiusSecret = 'WrongKey999';
    const cpe3 = createDefaultLabNode('n_cpe', 'cpe', 320, 420, 'PPPoE-Client');
    cpe3.config.cpeConfig = { ...cpe3.config.cpeConfig, mode: 'pppoe', ip: '192.168.10.50/24', gateway: '192.168.10.1' };

    return [
      {
        id: 'pf_gateway_radius',
        titleAr: '1. Gateway Group دمج خطين + RADIUS',
        titleEn: '1. Gateway Group Multi-WAN + RADIUS',
        descAr: 'دمج خطين عبر Gateway Group مع خادم RADIUS السحابي.',
        descEn: 'Dual-WAN Gateway Group bonding with Cloud RADIUS.',
        state: {
          nodes: [wan1(), wan2(), pf1, cpe1, radius()],
          links: [
            { id: 'l1', fromNodeId: 'n_wan1', fromPortId: 'wan-out', toNodeId: pf1.id, toPortId: 'wan1', mediaType: 'copper' },
            { id: 'l2', fromNodeId: 'n_wan2', fromPortId: 'wan-out', toNodeId: pf1.id, toPortId: 'wan2', mediaType: 'copper' },
            { id: 'l3', fromNodeId: pf1.id, fromPortId: 'eth2', toNodeId: cpe1.id, toPortId: 'wan', mediaType: 'copper' },
          ],
        },
      },
      {
        id: 'pf_opn_100m',
        titleAr: '2. OPNsense دمج 100M + سويتش توزيع',
        titleEn: '2. OPNsense 100M + LAN Switch',
        descAr: 'توزيع متوازن عبر خطين 50+50 ميجا مع سويتش LAN.',
        descEn: '50+50 Mbps OPNsense load-balanced LAN setup.',
        state: {
          nodes: [w2a, w2b, pf2, sw2, cpe2, radius()],
          links: [
            { id: 'l1', fromNodeId: w2a.id, fromPortId: 'wan-out', toNodeId: pf2.id, toPortId: 'wan1', mediaType: 'copper' },
            { id: 'l2', fromNodeId: w2b.id, fromPortId: 'wan-out', toNodeId: pf2.id, toPortId: 'wan2', mediaType: 'copper' },
            { id: 'l3', fromNodeId: pf2.id, fromPortId: 'eth2', toNodeId: sw2.id, toPortId: 'gi1', mediaType: 'copper' },
            { id: 'l4', fromNodeId: sw2.id, fromPortId: 'gi2', toNodeId: cpe2.id, toPortId: 'wan', mediaType: 'copper' },
          ],
        },
      },
      {
        id: 'pf_fault_radius',
        titleAr: '3. تدريب كشف الأعطال (خطأ RADIUS Secret 🔴)',
        titleEn: '3. Fault Lab (RADIUS Secret Error 🔴)',
        descAr: 'كلمة سر الراديوس خاطئة؛ صححها لتعمل المصادقة بنجاح.',
        descEn: 'Fix mismatched RADIUS shared secret to authenticate client.',
        state: {
          nodes: [wan1(), pf3, cpe3, radius()],
          links: [
            { id: 'l1', fromNodeId: 'n_wan1', fromPortId: 'wan-out', toNodeId: pf3.id, toPortId: 'wan1', mediaType: 'copper' },
            { id: 'l2', fromNodeId: pf3.id, fromPortId: 'eth2', toNodeId: cpe3.id, toPortId: 'wan', mediaType: 'copper' },
            { id: 'l3', fromNodeId: pf3.id, fromPortId: 'wan2', toNodeId: 'n_radius', toPortId: 'eth0', mediaType: 'copper' },
          ],
        },
      },
    ];
  }

  if (vendor === 'huawei_zte') {
    const mik1 = createDefaultLabNode('n_mik', 'mikrotik', 260, 185, 'MikroTik-BRAS');
    const olt1 = createDefaultLabNode('n_olt', 'huawei_olt', 260, 305, 'Huawei-MA5608T-OLT');
    const spl1 = createDefaultLabNode('n_spl', 'splitter', 485, 305, 'Splitter 1:16');
    const onu1 = createDefaultLabNode('n_onu', 'onu', 485, 445, 'Huawei-ONT');
    const cpe1 = createDefaultLabNode('n_cpe', 'cpe', 260, 445, 'FTTH-Subscriber');
    cpe1.config.cpeConfig = { ...cpe1.config.cpeConfig, ip: '192.168.88.45/24', gateway: '192.168.88.1' };

    const mik2 = createDefaultLabNode('n_mik', 'mikrotik', 185, 195, 'Huawei-NE40E-BRAS');
    mik2.config.pppoeServer.enabled = true;
    const olt2 = createDefaultLabNode('n_olt', 'huawei_olt', 185, 330, 'ZTE-C320-OLT');
    olt2.config.oltConfig.txDbm = 6;
    const spl2 = createDefaultLabNode('n_spl', 'splitter', 370, 330, 'PLC 1:8');
    const fat2 = createDefaultLabNode('n_fat', 'fat_box', 555, 330, 'FAT-Box-01 (1:8)');
    const onu2 = createDefaultLabNode('n_onu', 'onu', 555, 465, 'ZTE-F660-ONT');
    const cpe2 = createDefaultLabNode('n_cpe', 'cpe', 370, 465, 'Fiber-Home-CPE');
    cpe2.config.cpeConfig = { ...cpe2.config.cpeConfig, mode: 'pppoe', ip: '192.168.88.70/24', gateway: '192.168.88.1' };
    const w2 = wan1();
    w2.config.wanConfig.speedMbps = 200;
    w2.config.hostname = 'Upstream-10G-Fiber';

    const mik3 = createDefaultLabNode('n_mik', 'mikrotik', 260, 185, 'MikroTik-BRAS');
    const olt3 = createDefaultLabNode('n_olt', 'huawei_olt', 260, 305, 'Huawei-MA5608T-OLT');
    const spl3 = createDefaultLabNode('n_spl', 'splitter', 485, 305, 'Splitter 1:16');
    const onu3 = createDefaultLabNode('n_onu', 'onu', 485, 445, 'Unauth-ONT');
    onu3.config.onuConfig = { serialNumber: 'HWTC-9999', vlanId: 999 };
    const cpe3 = createDefaultLabNode('n_cpe', 'cpe', 260, 445, 'FTTH-Subscriber');

    return [
      {
        id: 'ftth_olt_chain',
        titleAr: '1. سلسلة OLT + Splitter 1:16 + ONU',
        titleEn: '1. OLT + Splitter 1:16 + ONU Chain',
        descAr: 'ربط فايبر متكامل مع فحص السيريال والـ VLAN ومستوى الإشارة (-10.2 dBm).',
        descEn: 'Complete FTTH PON topology with optical RX validation.',
        state: {
          nodes: [wan1(), mik1, olt1, spl1, onu1, cpe1, radius()],
          links: [
            { id: 'l1', fromNodeId: 'n_wan1', fromPortId: 'wan-out', toNodeId: mik1.id, toPortId: 'wan1', mediaType: 'copper' },
            { id: 'l2', fromNodeId: mik1.id, fromPortId: 'sfp1', toNodeId: olt1.id, toPortId: 'uplink-sfp', mediaType: 'fiber' },
            { id: 'l3', fromNodeId: olt1.id, fromPortId: 'pon1', toNodeId: spl1.id, toPortId: 'pon-in', mediaType: 'fiber' },
            { id: 'l4', fromNodeId: spl1.id, fromPortId: 'drop1', toNodeId: onu1.id, toPortId: 'pon-rx', mediaType: 'fiber' },
            { id: 'l5', fromNodeId: onu1.id, fromPortId: 'eth1', toNodeId: cpe1.id, toPortId: 'wan', mediaType: 'copper' },
          ],
        },
      },
      {
        id: 'ftth_fat_200m',
        titleAr: '2. شبكة كاملة: OLT → Splitter → FAT → ONU (200M)',
        titleEn: '2. Full GPON: OLT → Splitter → FAT → ONU',
        descAr: 'حساب التوهين الضوئي عبر علبة التوزيع FAT وسيرفر PPPoE بسرعة 200 ميجا.',
        descEn: 'End-to-end GPON optical budget including FAT distribution box.',
        state: {
          nodes: [w2, mik2, olt2, spl2, fat2, onu2, cpe2, radius()],
          links: [
            { id: 'l1', fromNodeId: w2.id, fromPortId: 'wan-out', toNodeId: mik2.id, toPortId: 'wan1', mediaType: 'copper' },
            { id: 'l2', fromNodeId: mik2.id, fromPortId: 'sfp1', toNodeId: olt2.id, toPortId: 'uplink-sfp', mediaType: 'fiber' },
            { id: 'l3', fromNodeId: olt2.id, fromPortId: 'pon1', toNodeId: spl2.id, toPortId: 'pon-in', mediaType: 'fiber' },
            { id: 'l4', fromNodeId: spl2.id, fromPortId: 'drop1', toNodeId: fat2.id, toPortId: 'feeder-in', mediaType: 'fiber' },
            { id: 'l5', fromNodeId: fat2.id, fromPortId: 'drop1', toNodeId: onu2.id, toPortId: 'pon-rx', mediaType: 'fiber' },
            { id: 'l6', fromNodeId: onu2.id, fromPortId: 'eth1', toNodeId: cpe2.id, toPortId: 'wan', mediaType: 'copper' },
          ],
        },
      },
      {
        id: 'ftth_fault_unreg',
        titleAr: '3. تدريب كشف الأعطال (ONU غير مسجل 🔴)',
        titleEn: '3. Fault Lab (Unregistered ONU 🔴)',
        descAr: 'سجل ONU عبر أمر ont add 0 1 sn-auth HWTC-9999 ووحّد VLAN 110.',
        descEn: 'Authorize HWTC-9999 on OLT and align VLAN 110.',
        state: {
          nodes: [wan1(), mik3, olt3, spl3, onu3, cpe3],
          links: [
            { id: 'l1', fromNodeId: 'n_wan1', fromPortId: 'wan-out', toNodeId: mik3.id, toPortId: 'wan1', mediaType: 'copper' },
            { id: 'l2', fromNodeId: mik3.id, fromPortId: 'sfp1', toNodeId: olt3.id, toPortId: 'uplink-sfp', mediaType: 'fiber' },
            { id: 'l3', fromNodeId: olt3.id, fromPortId: 'pon1', toNodeId: spl3.id, toPortId: 'pon-in', mediaType: 'fiber' },
            { id: 'l4', fromNodeId: spl3.id, fromPortId: 'drop1', toNodeId: onu3.id, toPortId: 'pon-rx', mediaType: 'fiber' },
            { id: 'l5', fromNodeId: onu3.id, fromPortId: 'eth1', toNodeId: cpe3.id, toPortId: 'wan', mediaType: 'copper' },
          ],
        },
      },
    ];
  }

  // MikroTik Scenarios (1 = 20 + 30 = 50 Mbps backward-compatible default!)
  const mik1 = createDefaultLabNode('n_mik', 'mikrotik', 320, 225, 'MikroTik-RB5009');
  mik1.config.defaultRouteWanPorts = ['wan1', 'wan2'];
  mik1.config.loadBalancing = { enabled: true, method: 'pcc', wanWeights: { wan1: 1, wan2: 1 } };
  mik1.config.pppoeServer.enabled = true;
  const cpe1 = createDefaultLabNode('n_cpe', 'cpe', 320, 430, 'Customer-Router');
  cpe1.config.cpeConfig = { ...cpe1.config.cpeConfig, mode: 'pppoe', ip: '192.168.88.25/24', gateway: '192.168.88.1' };

  const w2_1 = createDefaultLabNode('n_wan1', 'isp_wan', 120, 75, 'WAN1 Fiber (25M)');
  w2_1.config.wanConfig = { speedMbps: 25, gatewayIp: '192.168.100.1', online: true };
  w2_1.config.ports['wan-out'].ip = '192.168.100.1/24';
  const w2_2 = createDefaultLabNode('n_wan2', 'isp_wan', 320, 75, 'WAN2 Starlink (35M)');
  w2_2.config.wanConfig = { speedMbps: 35, gatewayIp: '192.168.200.1', online: true };
  w2_2.config.ports['wan-out'].ip = '192.168.200.1/24';
  const w2_3 = createDefaultLabNode('n_wan3', 'isp_wan', 520, 75, 'WAN3 ADSL (20M)');
  w2_3.config.wanConfig = { speedMbps: 20, gatewayIp: '192.168.30.1', online: true };
  w2_3.config.ports['wan-out'].ip = '192.168.30.1/24';
  const mik2 = createDefaultLabNode('n_mik', 'mikrotik', 320, 215, 'MikroTik-CCR2004');
  mik2.config.ports.wan3 = { id: 'wan3', label: 'wan3', media: 'copper', enabled: true, ip: '192.168.30.2/24' };
  mik2.config.natWanPorts = ['wan1', 'wan2', 'wan3'];
  mik2.config.defaultRouteWanPorts = ['wan1', 'wan2', 'wan3'];
  mik2.config.loadBalancing = { enabled: true, method: 'pcc', wanWeights: { wan1: 1, wan2: 1, wan3: 1 } };
  mik2.config.pppoeServer.enabled = true;
  const sw2 = createDefaultLabNode('n_sw', 'switch', 320, 345, 'Sector-Switch');
  const cpe2 = createDefaultLabNode('n_cpe', 'cpe', 320, 475, 'PPPoE-Subscriber');
  cpe2.config.cpeConfig = { ...cpe2.config.cpeConfig, mode: 'pppoe', ip: '192.168.88.25/24', gateway: '192.168.88.1' };

  const mik3 = createDefaultLabNode('n_mik', 'mikrotik', 320, 225, 'MikroTik-RB4011');
  mik3.config.natMasquerade = false;
  mik3.config.defaultRouteWanPorts = ['wan1'];
  const cpe3 = createDefaultLabNode('n_cpe', 'cpe', 320, 430, 'Customer-Router');
  cpe3.config.cpeConfig = { ...cpe3.config.cpeConfig, mode: 'dhcp', ip: '192.168.88.25/24', gateway: '192.168.88.1' };

  return [
    {
      id: 'mik_pcc_50m',
      titleAr: '1. دمج خطين PCC + سيرفر PPPoE (50 Mbps)',
      titleEn: '1. Dual-WAN PCC Bonding + PPPoE (50M)',
      descAr: 'دمج خطين 20+30 ميجا بتقنية PCC مع مصادقة Cloud RADIUS.',
      descEn: '20 + 30 Mbps PCC bonding with Cloud RADIUS PPPoE.',
      state: {
        nodes: [wan1(), wan2(), mik1, cpe1, radius()],
        links: [
          { id: 'l1', fromNodeId: 'n_wan1', fromPortId: 'wan-out', toNodeId: mik1.id, toPortId: 'wan1', mediaType: 'copper' },
          { id: 'l2', fromNodeId: 'n_wan2', fromPortId: 'wan-out', toNodeId: mik1.id, toPortId: 'wan2', mediaType: 'copper' },
          { id: 'l3', fromNodeId: mik1.id, fromPortId: 'eth2', toNodeId: cpe1.id, toPortId: 'wan', mediaType: 'copper' },
        ],
      },
    },
    {
      id: 'mik_3wan_80m',
      titleAr: '2. دمج 3 خطوط PCC + سويتش (80 Mbps)',
      titleEn: '2. Triple-WAN PCC + Switch (80 Mbps)',
      descAr: 'دمج 25 + 35 + 20 = 80 ميجا عبر CCR2004 وسويتش توزيع.',
      descEn: 'Triple-WAN 25+35+20 = 80 Mbps PCC load balancing.',
      state: {
        nodes: [w2_1, w2_2, w2_3, mik2, sw2, cpe2, radius()],
        links: [
          { id: 'l1', fromNodeId: w2_1.id, fromPortId: 'wan-out', toNodeId: mik2.id, toPortId: 'wan1', mediaType: 'copper' },
          { id: 'l2', fromNodeId: w2_2.id, fromPortId: 'wan-out', toNodeId: mik2.id, toPortId: 'wan2', mediaType: 'copper' },
          { id: 'l3', fromNodeId: w2_3.id, fromPortId: 'wan-out', toNodeId: mik2.id, toPortId: 'wan3', mediaType: 'copper' },
          { id: 'l4', fromNodeId: mik2.id, fromPortId: 'eth2', toNodeId: sw2.id, toPortId: 'gi1', mediaType: 'copper' },
          { id: 'l5', fromNodeId: sw2.id, fromPortId: 'gi2', toNodeId: cpe2.id, toPortId: 'wan', mediaType: 'copper' },
        ],
      },
    },
    {
      id: 'mik_fault_nat',
      titleAr: '3. تدريب كشف الأعطال (NAT معطّل 🔴)',
      titleEn: '3. Fault Lab (Missing NAT 🔴)',
      descAr: 'توقف الإنترنت بسبب غياب NAT Masquerade؛ فعّله من البرمجة أو CLI.',
      descEn: 'Packet dropped due to missing NAT Masquerade rule.',
      state: {
        nodes: [wan1(), mik3, cpe3],
        links: [
          { id: 'l1', fromNodeId: 'n_wan1', fromPortId: 'wan-out', toNodeId: mik3.id, toPortId: 'wan1', mediaType: 'copper' },
          { id: 'l2', fromNodeId: mik3.id, fromPortId: 'eth2', toNodeId: cpe3.id, toPortId: 'wan', mediaType: 'copper' },
        ],
      },
    },
  ];
}

export function createVendorLabPreset(vendor: VendorLabScope): LabTopologyState {
  const scenarios = getVendorLabScenarios(vendor);
  return JSON.parse(JSON.stringify(scenarios[0].state)) as LabTopologyState;
}
