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
  | 'pfsense'
  | 'huawei_olt'
  | 'splitter'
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
  totalBondedMbps: number;
  wanBreakdown: Array<{ label: string; speedMbps: number }>;
  failedNodeId?: string;
  failedLinkId?: string;
  opticalRxDbm?: number | null;
  animatedFlows: AnimatedPacketFlow[];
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
      ports: [{ id: 'wan-out', label: 'WAN-Out', media: 'copper', enabled: true, ip: '198.51.100.1/24' }],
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
        { id: 'eth2', label: 'eth2 (LAN)', media: 'copper', enabled: true, ip: '192.168.50.1/24' },
        { id: 'sfp1', label: 'sfp1', media: 'fiber', enabled: true },
        { id: 'wlan1', label: 'AirMAX PtP', media: 'wireless', enabled: true, ip: '10.30.0.1/24' },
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
      cliHistory: [],
    },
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

  return {
    ok: true,
    reasonAr: 'الربط الفيزيائي سليم',
    reasonEn: 'Physical link UP',
  };
}

function ipSubnetPrefix(cidrOrIp?: string): string | null {
  if (!cidrOrIp) return null;
  const ip = cidrOrIp.split('/')[0].trim();
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  return `${parts[0]}.${parts[1]}.${parts[2]}`;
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
      statusBadgeAr: '🔴 عطل في الكابل',
      statusBadgeEn: '🔴 Cable / Port Error',
      reasonAr: `فشل الاتصال: ${h.reasonAr}`,
      reasonEn: `Connection failed: ${h.reasonEn}`,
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
        statusBadgeAr: '🔴 عطل في التوصيل',
        statusBadgeEn: '🔴 Physical Link Error',
        reasonAr: `توقفت الحزمة: ${h.reasonAr}`,
        reasonEn: `Packet dropped: ${h.reasonEn}`,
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

  if (oltInPath && onuInPath) {
    const splitterLoss = splitterInPath ? oltInPath.config.oltConfig.splitterRatioLossDb : 3.5;
    computedOpticalRx = Number((oltInPath.config.oltConfig.txDbm - splitterLoss - 1.4).toFixed(2));
    if (!oltInPath.config.oltConfig.registeredOnus.includes(onuInPath.config.onuConfig.serialNumber)) {
      return {
        success: false,
        statusBadgeAr: '🔴 ONU غير مفعل في الـ OLT',
        statusBadgeEn: '🔴 Unregistered ONU',
        reasonAr: `توقفت الحزمة عند OLT: السيريال (${onuInPath.config.onuConfig.serialNumber}) غير مسجل (ont add).`,
        reasonEn: `Packet dropped at OLT: ONU serial ${onuInPath.config.onuConfig.serialNumber} is not registered.`,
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

  // Validate Subnet / Gateway match (when CPE uses DHCP/Static and no ONU NAT gateway hides it)
  if (cpeNode.config.cpeConfig.mode !== 'pppoe' && !onuInPath) {
    const routerLanIp = routerNode.config.ports[routerLanPortId]?.ip;
    const routerSub = ipSubnetPrefix(routerLanIp);
    const cpeSub = ipSubnetPrefix(cpeNode.config.cpeConfig.ip);
    const cpeGw = cpeNode.config.cpeConfig.gateway.trim();
    const routerCleanIp = routerLanIp?.split('/')[0].trim();

    if (routerSub && cpeSub && (routerSub !== cpeSub || (routerCleanIp && cpeGw !== routerCleanIp))) {
      return {
        success: false,
        statusBadgeAr: '🔴 خطأ IP / Gateway',
        statusBadgeEn: '🔴 Subnet / Gateway Mismatch',
        reasonAr: `فشل الاتصال عند ${routerNode.config.hostname}: بوابة المشترك (${cpeGw}) لا تطابق عنوان LAN (${routerCleanIp || routerSub + '.1'}).`,
        reasonEn: `Subnet mismatch at ${routerNode.config.hostname}: CPE gateway ${cpeGw} != LAN ${routerCleanIp}.`,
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
            label: 'Gateway Mismatch',
          },
        ],
      };
    }
  }

  // Validate PPPoE / RADIUS Authentication if enabled or CPE is in PPPoE mode
  if (cpeNode.config.cpeConfig.mode === 'pppoe' || routerNode.config.pppoeServer.enabled) {
    const radiusLink = healthyLinks.find(
      (l) =>
        (l.fromNodeId === routerNode.id &&
          state.nodes.find((n) => n.id === l.toNodeId)?.kind === 'radius_server') ||
        (l.toNodeId === routerNode.id &&
          state.nodes.find((n) => n.id === l.fromNodeId)?.kind === 'radius_server')
    );
    const radiusNode = radiusLink
      ? state.nodes.find(
          (n) =>
            n.kind === 'radius_server' &&
            (n.id === radiusLink.fromNodeId || n.id === radiusLink.toNodeId)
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

    if (
      radiusNode &&
      routerNode.config.pppoeServer.radiusSecret.trim() !==
        radiusNode.config.radiusConfig.sharedSecret.trim()
    ) {
      return {
        success: false,
        statusBadgeAr: '🔴 خطأ في RADIUS Secret',
        statusBadgeEn: '🔴 RADIUS Secret Mismatch',
        reasonAr: `فشل المصادقة: خطأ في RADIUS Secret بين ${routerNode.config.hostname} وسيرفر الراديوس (${radiusNode.config.radiusConfig.serverIp}).`,
        reasonEn: `Authentication failed: RADIUS Shared Secret mismatch with ${radiusNode.config.radiusConfig.serverIp}.`,
        totalBondedMbps: 0,
        wanBreakdown: [],
        opticalRxDbm: computedOpticalRx,
        failedNodeId: radiusNode.id,
        failedLinkId: radiusLink?.id,
        animatedFlows: [
          {
            id: 'fail-radius',
            nodeIds: radiusLink
              ? [...pathToRouter.nodeIds, radiusNode.id]
              : pathToRouter.nodeIds,
            linkIds: radiusLink
              ? [...pathToRouter.linkIds, radiusLink.id]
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

  // Filter healthy, online WANs that have a default route configured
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
    if (
      routerNode.config.defaultRouteWanPorts.length === 0 ||
      !routerNode.config.defaultRouteWanPorts.includes(cand.routerPortId)
    ) {
      firstWanError ??= {
        ar: `نقص التوجيه الافتراضي (Default Route 0.0.0.0/0) لمنفذ ${cand.routerPortId}`,
        en: `Missing Default Route 0.0.0.0/0 via ${cand.routerPortId}`,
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
      statusBadgeAr: '🔴 فشل الخروج للإنترنت',
      statusBadgeEn: '🔴 WAN Uplink Failed',
      reasonAr: firstWanError?.ar || 'نقص Default Route أو منفذ WAN غير نشط.',
      reasonEn: firstWanError?.en || 'Missing Default Route or WAN down.',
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

  // Decide single WAN vs Multi-WAN Load Balancing
  const useMultiWan =
    routerNode.config.loadBalancing.enabled && activeWanPaths.length >= 2;
  const effectiveWans = useMultiWan ? activeWanPaths : [activeWanPaths[0]];
  const wanBreakdown = effectiveWans.map((w) => ({
    label: w.wanNode.config.hostname,
    speedMbps: w.wanNode.config.wanConfig.speedMbps,
  }));
  const totalBondedMbps = wanBreakdown.reduce((acc, item) => acc + item.speedMbps, 0);
  const speedEquation = wanBreakdown.map((w) => `${w.speedMbps} Mbps`).join(' + ');

  const animatedFlows: AnimatedPacketFlow[] = effectiveWans.map((w, idx) => ({
    id: `flow-ok-${idx}`,
    nodeIds: [...pathToRouter!.nodeIds, w.wanNode.id],
    linkIds: [...pathToRouter!.linkIds, w.link.id],
    status: 'ok',
    label: `${w.wanNode.config.hostname} (${w.wanNode.config.wanConfig.speedMbps} Mbps)`,
  }));

  return {
    success: true,
    statusBadgeAr: useMultiWan
      ? `🟢 الإنترنت يعمل بنجاح · دمج ${totalBondedMbps} Mbps`
      : `🟢 الإنترنت يعمل بنجاح · ${totalBondedMbps} Mbps`,
    statusBadgeEn: useMultiWan
      ? `🟢 Internet Online · Bonded ${totalBondedMbps} Mbps`
      : `🟢 Internet Online · ${totalBondedMbps} Mbps`,
    reasonAr: useMultiWan
      ? `تم توزيع الحزم بنجاح عبر ${effectiveWans.length} خطوط (${speedEquation} = ${totalBondedMbps} Mbps) بتقنية ${routerNode.config.loadBalancing.method.toUpperCase()}.`
      : `مرت الحزم بنجاح عبر ${wanBreakdown[0].label} بسرعة ${totalBondedMbps} Mbps${
          computedOpticalRx !== null ? ` · إشارة الفايبر ${computedOpticalRx} dBm` : ''
        }.`,
    reasonEn: useMultiWan
      ? `Packets balanced across ${effectiveWans.length} WANs (${speedEquation} = ${totalBondedMbps} Mbps) via ${routerNode.config.loadBalancing.method.toUpperCase()}.`
      : `Packets reached ${wanBreakdown[0].label} at ${totalBondedMbps} Mbps${
          computedOpticalRx !== null ? ` · Optical RX ${computedOpticalRx} dBm` : ''
        }.`,
    totalBondedMbps,
    wanBreakdown,
    opticalRxDbm: computedOpticalRx,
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
): { nextConfig: LabDeviceConfig; output: string } {
  const cmd = rawCmd.trim();
  const lower = cmd.toLowerCase();
  const cfg: LabDeviceConfig = JSON.parse(JSON.stringify(node.config));

  const finish = (output: string) => {
    cfg.cliHistory = [...cfg.cliHistory, `> ${cmd}`, output].slice(-36);
    return { nextConfig: cfg, output };
  };

  if (!cmd) {
    return { nextConfig: cfg, output: '' };
  }

  if (lower === 'help' || lower === '?') {
    return finish(
      lang === 'ar'
        ? 'الأوامر المدعومة: show running-config | /export | /ip address add address=IP/24 interface=eth2 | /ip firewall nat add chain=srcnat out-interface=wan1 action=masquerade | /ip route add dst-address=0.0.0.0/0 gateway=wan1 | /ip firewall mangle add per-connection-classifier=both-addresses:2/0 | display ont info 0 all | ont add 0 1 sn-auth HWTC-1001 | pfctl -sr'
        : 'Supported: show running-config | /export | /ip address add address=IP/24 interface=eth2 | /ip firewall nat add chain=srcnat out-interface=wan1 action=masquerade | /ip route add dst-address=0.0.0.0/0 gateway=wan1 | /ip firewall mangle add per-connection-classifier=... | display ont info 0 all | ont add 0 1 sn-auth HWTC-1001 | pfctl -sr'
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
    return finish(
      [
        `! Hostname: ${cfg.hostname} (${node.kind.toUpperCase()})`,
        portLines,
        `! NAT Masquerade: ${cfg.natMasquerade ? 'ENABLED' : 'DISABLED'} | Default Routes: ${cfg.defaultRouteWanPorts.join(', ') || 'NONE'}`,
        `! Multi-WAN LB: ${cfg.loadBalancing.enabled ? cfg.loadBalancing.method.toUpperCase() : 'OFF'}`,
        `! PPPoE RADIUS: ${cfg.pppoeServer.enabled ? `${cfg.pppoeServer.radiusServerIp} (secret: ${cfg.pppoeServer.radiusSecret})` : 'OFF'}`,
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
    if (vid >= 1 && vid <= 4094) {
      if (!cfg.vlanIds.includes(vid)) cfg.vlanIds.push(vid);
      cfg.oltConfig.serviceVlan = vid;
      cfg.onuConfig.vlanId = vid;
      return finish(`Configured VLAN ${vid} cleanly.`);
    }
  }

  // Interface IP assignment (MikroTik / EdgeOS / Cisco)
  const ipMatch = cmd.match(/address[=\s]+(\d+\.\d+\.\d+\.\d+(?:\/\d+)?)/i);
  const ifMatch = cmd.match(/(?:interface|ethernet|eth)[=\s]+([a-zA-Z0-9/.-]+)/i);
  if (ipMatch && (lower.includes('address') || lower.includes('set interfaces'))) {
    const targetPortKey =
      (ifMatch && Object.keys(cfg.ports).find((k) => k.toLowerCase() === ifMatch[1].toLowerCase())) ||
      Object.keys(cfg.ports).find((k) => k.startsWith('eth') || k.startsWith('gi0/1')) ||
      Object.keys(cfg.ports)[0];
    if (targetPortKey && cfg.ports[targetPortKey]) {
      const val = ipMatch[1].includes('/') ? ipMatch[1] : `${ipMatch[1]}/24`;
      cfg.ports[targetPortKey].ip = val;
      return finish(`Assigned ${val} to ${cfg.ports[targetPortKey].label}.`);
    }
  }

  // NAT Masquerade / Overload enable or disable
  if (lower.includes('masquerade') || lower.includes('nat overload') || lower.includes('enable nat')) {
    cfg.natMasquerade = true;
    return finish(`NAT Masquerade enabled on ${cfg.hostname}.`);
  }
  if (lower.includes('remove') && lower.includes('nat')) {
    cfg.natMasquerade = false;
    return finish(`NAT Masquerade disabled on ${cfg.hostname}.`);
  }

  // Default Route 0.0.0.0/0
  if (lower.includes('0.0.0.0/0') || lower.includes('route add default') || lower.includes('ip route')) {
    const wanMatch = cmd.match(/(wan[123]|gi0\/0)/i);
    if (wanMatch) {
      const wKey = wanMatch[1].toLowerCase();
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

  // Load balancing / PCC / Gateway Group
  if (
    lower.includes('per-connection-classifier') ||
    lower.includes('pcc') ||
    lower.includes('load-balance') ||
    lower.includes('gateway-group')
  ) {
    cfg.loadBalancing.enabled = true;
    cfg.loadBalancing.method = lower.includes('gateway-group') ? 'gateway_group' : 'pcc';
    if (!cfg.defaultRouteWanPorts.includes('wan1')) cfg.defaultRouteWanPorts.push('wan1');
    if (!cfg.defaultRouteWanPorts.includes('wan2')) cfg.defaultRouteWanPorts.push('wan2');
    return finish(`Multi-WAN ${cfg.loadBalancing.method.toUpperCase()} enabled across wan1 & wan2.`);
  }

  // RADIUS / PPPoE
  if (lower.includes('radius') || lower.includes('pppoe')) {
    cfg.pppoeServer.enabled = true;
    const secMatch = cmd.match(/secret[=\s"]+(\S+)/i);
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
  }
  if (lower.includes('enable') || lower.includes('no shutdown')) {
    const portKey = Object.keys(cfg.ports).find((k) => lower.includes(k.toLowerCase()));
    if (portKey) {
      cfg.ports[portKey].enabled = true;
      return finish(`Interface ${cfg.ports[portKey].label} set UP.`);
    }
  }

  return finish(`Executed "${cmd}" on ${cfg.hostname} (${node.kind}).`);
}

/**
 * 1-Click Ready-to-Load Lab Presets for each of the 5 Vendor Workspaces.
 */
export function createVendorLabPreset(vendor: VendorLabScope): LabTopologyState {
  const wan1 = createDefaultLabNode('n_wan1', 'isp_wan', 160, 75, 'WAN1 Fiber (20M)');
  wan1.config.wanConfig.speedMbps = 20;

  const wan2 = createDefaultLabNode('n_wan2', 'isp_wan', 470, 75, 'WAN2 Starlink (30M)');
  wan2.config.wanConfig.speedMbps = 30;

  const radius = createDefaultLabNode('n_radius', 'radius_server', 760, 210, 'Cloud RADIUS');

  if (vendor === 'cisco') {
    const cisco = createDefaultLabNode('n_cisco', 'cisco', 320, 220, 'Cisco-Core-SW');
    const sw = createDefaultLabNode('n_sw', 'switch', 320, 360, 'Access-Switch');
    const cpe = createDefaultLabNode('n_cpe', 'cpe', 320, 490, 'Customer-PC');
    cpe.config.cpeConfig = {
      ...cpe.config.cpeConfig,
      ip: '10.10.20.50/24',
      gateway: '10.10.20.1',
    };
    return {
      nodes: [wan1, cisco, sw, cpe, radius],
      links: [
        { id: 'l1', fromNodeId: wan1.id, fromPortId: 'wan-out', toNodeId: cisco.id, toPortId: 'gi0/0', mediaType: 'copper' },
        { id: 'l2', fromNodeId: cisco.id, fromPortId: 'gi0/1', toNodeId: sw.id, toPortId: 'gi1', mediaType: 'copper' },
        { id: 'l3', fromNodeId: sw.id, fromPortId: 'gi2', toNodeId: cpe.id, toPortId: 'wan', mediaType: 'copper' },
        { id: 'l4', fromNodeId: cisco.id, fromPortId: 'gi0/2', toNodeId: radius.id, toPortId: 'eth0', mediaType: 'copper' },
      ],
    };
  }

  if (vendor === 'ubiquiti') {
    const ubnt = createDefaultLabNode('n_ubnt', 'ubiquiti', 320, 220, 'EdgeRouter-Pro');
    ubnt.config.defaultRouteWanPorts = ['wan1', 'wan2'];
    ubnt.config.loadBalancing = { enabled: true, method: 'pcc', wanWeights: { wan1: 1, wan2: 1 } };
    const dish = createDefaultLabNode('n_cpe', 'cpe', 320, 420, 'AirMAX-Station-CPE');
    dish.config.cpeConfig = {
      ...dish.config.cpeConfig,
      ip: '10.30.0.25/24',
      gateway: '10.30.0.1',
    };
    return {
      nodes: [wan1, wan2, ubnt, dish, radius],
      links: [
        { id: 'l1', fromNodeId: wan1.id, fromPortId: 'wan-out', toNodeId: ubnt.id, toPortId: 'wan1', mediaType: 'copper' },
        { id: 'l2', fromNodeId: wan2.id, fromPortId: 'wan-out', toNodeId: ubnt.id, toPortId: 'wan2', mediaType: 'copper' },
        { id: 'l3', fromNodeId: ubnt.id, fromPortId: 'wlan1', toNodeId: dish.id, toPortId: 'wlan-sta', mediaType: 'wireless' },
      ],
    };
  }

  if (vendor === 'pfsense') {
    const pf = createDefaultLabNode('n_pf', 'pfsense', 320, 220, 'pfSense-MultiWAN');
    pf.config.defaultRouteWanPorts = ['wan1', 'wan2'];
    pf.config.loadBalancing = { enabled: true, method: 'gateway_group', wanWeights: { wan1: 1, wan2: 1 } };
    pf.config.pppoeServer.enabled = true;
    const cpe = createDefaultLabNode('n_cpe', 'cpe', 320, 420, 'Client-Workstation');
    cpe.config.cpeConfig = {
      ...cpe.config.cpeConfig,
      mode: 'pppoe',
      ip: '192.168.10.50/24',
      gateway: '192.168.10.1',
    };
    return {
      nodes: [wan1, wan2, pf, cpe, radius],
      links: [
        { id: 'l1', fromNodeId: wan1.id, fromPortId: 'wan-out', toNodeId: pf.id, toPortId: 'wan1', mediaType: 'copper' },
        { id: 'l2', fromNodeId: wan2.id, fromPortId: 'wan-out', toNodeId: pf.id, toPortId: 'wan2', mediaType: 'copper' },
        { id: 'l3', fromNodeId: pf.id, fromPortId: 'eth2', toNodeId: cpe.id, toPortId: 'wan', mediaType: 'copper' },
      ],
    };
  }

  if (vendor === 'huawei_zte') {
    const mik = createDefaultLabNode('n_mik', 'mikrotik', 280, 190, 'MikroTik-BRAS');
    const olt = createDefaultLabNode('n_olt', 'huawei_olt', 280, 310, 'Huawei-MA5608T-OLT');
    const splitter = createDefaultLabNode('n_spl', 'splitter', 500, 310, 'Splitter 1:16');
    const onu = createDefaultLabNode('n_onu', 'onu', 500, 440, 'Huawei-ONT');
    const cpe = createDefaultLabNode('n_cpe', 'cpe', 280, 440, 'FTTH-Subscriber');
    cpe.config.cpeConfig = {
      ...cpe.config.cpeConfig,
      ip: '192.168.88.45/24',
      gateway: '192.168.88.1',
    };
    return {
      nodes: [wan1, mik, olt, splitter, onu, cpe, radius],
      links: [
        { id: 'l1', fromNodeId: wan1.id, fromPortId: 'wan-out', toNodeId: mik.id, toPortId: 'wan1', mediaType: 'copper' },
        { id: 'l2', fromNodeId: mik.id, fromPortId: 'sfp1', toNodeId: olt.id, toPortId: 'uplink-sfp', mediaType: 'fiber' },
        { id: 'l3', fromNodeId: olt.id, fromPortId: 'pon1', toNodeId: splitter.id, toPortId: 'pon-in', mediaType: 'fiber' },
        { id: 'l4', fromNodeId: splitter.id, fromPortId: 'drop1', toNodeId: onu.id, toPortId: 'pon-rx', mediaType: 'fiber' },
        { id: 'l5', fromNodeId: onu.id, fromPortId: 'eth1', toNodeId: cpe.id, toPortId: 'wan', mediaType: 'copper' },
      ],
    };
  }

  // Default: MikroTik Multi-WAN PCC Bonding Lab (20 + 30 = 50 Mbps)
  const mik = createDefaultLabNode('n_mik', 'mikrotik', 320, 225, 'MikroTik-RB5009');
  mik.config.defaultRouteWanPorts = ['wan1', 'wan2'];
  mik.config.loadBalancing = { enabled: true, method: 'pcc', wanWeights: { wan1: 1, wan2: 1 } };
  mik.config.pppoeServer.enabled = true;
  const cpe = createDefaultLabNode('n_cpe', 'cpe', 320, 430, 'Customer-Router');
  cpe.config.cpeConfig = {
    ...cpe.config.cpeConfig,
    mode: 'pppoe',
    ip: '192.168.88.25/24',
    gateway: '192.168.88.1',
  };
  return {
    nodes: [wan1, wan2, mik, cpe, radius],
    links: [
      { id: 'l1', fromNodeId: wan1.id, fromPortId: 'wan-out', toNodeId: mik.id, toPortId: 'wan1', mediaType: 'copper' },
      { id: 'l2', fromNodeId: wan2.id, fromPortId: 'wan-out', toNodeId: mik.id, toPortId: 'wan2', mediaType: 'copper' },
      { id: 'l3', fromNodeId: mik.id, fromPortId: 'eth2', toNodeId: cpe.id, toPortId: 'wan', mediaType: 'copper' },
    ],
  };
}
