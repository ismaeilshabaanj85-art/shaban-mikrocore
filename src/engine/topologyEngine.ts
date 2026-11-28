import {
  RouterProfile,
  RouterTopologyData,
  TopologyInterface,
  TopologyNeighbor,
  TopologyRouterSummary,
  TopologyVendor,
  TopologyWanUplink,
} from '../types/mikrocore';
import {
  RouterCloudTelemetry,
  getRouterCloudBase,
  parseTelemetryNumber,
} from '../utils/firebaseCloud';
import { sanitizeCliToken } from '../utils/security';

export interface VendorBadgeMeta {
  vendor: TopologyVendor;
  labelAr: string;
  labelEn: string;
  shortTag: string;
}

export function classifyVendorBadge(
  platform: string,
  identity: string,
  board?: string
): VendorBadgeMeta {
  const hay = `${platform || ''} ${identity || ''} ${board || ''}`.toLowerCase();

  if (
    /ubiquiti|airos|ubnt|rocket|litebeam|powerbeam|nanostation|prism|airmax|unifi|nanobeam|lap-120/.test(
      hay
    )
  ) {
    return {
      vendor: 'ubiquiti',
      labelAr: 'Ubiquiti',
      labelEn: 'Ubiquiti',
      shortTag: 'UBNT',
    };
  }

  if (/mimosa|b5c|c5c|c5x|a5c|b11|b24/.test(hay)) {
    return {
      vendor: 'mimosa',
      labelAr: 'Mimosa',
      labelEn: 'Mimosa',
      shortTag: 'MIMOSA',
    };
  }

  if (/cambium|epmp|force\s?\d+|cnmatrix|cnpilot/.test(hay)) {
    return {
      vendor: 'cambium',
      labelAr: 'Cambium',
      labelEn: 'Cambium',
      shortTag: 'CAMBIUM',
    };
  }

  if (/mikrotik|routeros|lhg|sxt|disc|mantbox|netmetal|dynadish|wap|hap|cap/.test(hay)) {
    return {
      vendor: 'mikrotik',
      labelAr: 'MikroTik',
      labelEn: 'MikroTik',
      shortTag: 'MIKROTIK',
    };
  }

  if (/ccr|rb\d+|hex|chr|router|gw|core/.test(hay)) {
    return {
      vendor: 'subrouter',
      labelAr: 'راوتر فرعي',
      labelEn: 'Sub-Router',
      shortTag: 'ROUTER',
    };
  }

  return {
    vendor: 'subrouter',
    labelAr: 'جهاز / راوتر فرعي',
    labelEn: 'Sub-Router / Node',
    shortTag: 'NODE',
  };
}

/**
 * Resolves RouterOS neighbor interface field (which may be "bridge-LAN,ether3-Towers")
 * to the most specific physical port name present on the router.
 */
export function resolvePhysicalPortName(
  rawInterface: string,
  interfaces: TopologyInterface[]
): string {
  const cleanRaw = (rawInterface || '').trim();
  if (!cleanRaw) return 'unknown';

  const parts = cleanRaw
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);

  if (parts.length === 1) return parts[0];

  const ifaceTypeByName = new Map<string, string>();
  for (const iface of interfaces) {
    ifaceTypeByName.set(iface.name.toLowerCase(), (iface.type || '').toLowerCase());
  }

  const nonBridge = parts.find((p) => {
    const t = ifaceTypeByName.get(p.toLowerCase()) || '';
    return t !== 'bridge' && !/^bridge/i.test(p);
  });

  return nonBridge || parts[parts.length - 1] || parts[0];
}

export function formatBytesCompact(bytes: number): string {
  const n = Math.max(0, Number(bytes) || 0);
  if (n < 1024) return `${Math.round(n)} B`;
  const kb = n / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(1)} MB`;
  const gb = mb / 1024;
  if (gb < 1024) return `${gb.toFixed(2)} GB`;
  const tb = gb / 1024;
  return `${tb.toFixed(2)} TB`;
}

/**
 * Generates a universal, lightweight RouterOS v6 & v7 topology scanner script.
 * Dynamically inspects ALL real interfaces (/interface), neighbors (/ip neighbor),
 * ARP entries (/ip arp), and active WAN uplinks (/interface pppoe-client, /ip dhcp-client, /ip route)
 * without hardcoding any port names or board models, and pushes JSON to topology.json.
 */
export function buildScanTopologyCommand(tenantUuid: string, routerId: string): string {
  const safeTenant = sanitizeCliToken(tenantUuid, 'tenant');
  const safeRouterId = sanitizeCliToken(routerId, 'router_sandbox_1');
  const endpoint = `${getRouterCloudBase(safeTenant, safeRouterId)}/topology.json`;

  const lines = [
    `# Shaban MikroCore | Universal Dynamic Topology Scanner (RouterOS v6 & v7)`,
    `:local esc do={`,
    `  :local s [:tostr $1]; :local out ""`,
    `  :for idx from=0 to=([:len $s] - 1) do={`,
    `    :local ch [:pick $s $idx ($idx + 1)]`,
    `    :if ($ch = "\\"" || $ch = "\\\\" || $ch = "\\n" || $ch = "\\r") do={ :set out ($out . " ") } else={ :set out ($out . $ch) }`,
    `  }`,
    `  :return $out`,
    `}`,
    `:local bn [$esc [/system resource get board-name]]`,
    `:local ver [$esc [/system resource get version]]`,
    `:local cpu [/system resource get cpu-load]`,
    `:local fm [/system resource get free-memory]`,
    `:local tm [/system resource get total-memory]`,
    `:local tmp "null"; :local vlt "null"`,
    `:do {`,
    `  :foreach h in=[/system health find] do={`,
    `    :local hn [/system health get $h name]`,
    `    :local hv [/system health get $h value]`,
    `    :if ($hn ~ "temp" && $tmp = "null") do={ :set tmp ("\\"" . [$esc $hv] . "\\"") }`,
    `    :if ($hn = "voltage" && $vlt = "null") do={ :set vlt ("\\"" . [$esc $hv] . "\\"") }`,
    `  }`,
    `} on-error={}`,
    `:local ifJson "["; :local ifCnt 0`,
    `:do {`,
    `  :foreach i in=[/interface find] do={`,
    `    :if ($ifCnt < 48) do={`,
    `      :local nm [$esc [/interface get $i name]]`,
    `      :local tp [$esc [/interface get $i type]]`,
    `      :local rn "false"; :if ([/interface get $i running]) do={ :set rn "true" }`,
    `      :local ds "false"; :if ([/interface get $i disabled]) do={ :set ds "true" }`,
    `      :local rxb 0; :local txb 0`,
    `      :do { :set rxb [/interface get $i rx-byte] } on-error={ :set rxb 0 }`,
    `      :do { :set txb [/interface get $i tx-byte] } on-error={ :set txb 0 }`,
    `      :if ([:typeof $rxb] != "num") do={ :set rxb 0 }`,
    `      :if ([:typeof $txb] != "num") do={ :set txb 0 }`,
    `      :if ($ifCnt > 0) do={ :set ifJson ($ifJson . ",") }`,
    `      :set ifJson ($ifJson . "{\\"name\\":\\"" . $nm . "\\",\\"type\\":\\"" . $tp . "\\",\\"running\\":" . $rn . ",\\"disabled\\":" . $ds . ",\\"rxByte\\":" . $rxb . ",\\"txByte\\":" . $txb . "}")`,
    `      :set ifCnt ($ifCnt + 1)`,
    `    }`,
    `  }`,
    `} on-error={}`,
    `:set ifJson ($ifJson . "]")`,
    `:local nbJson "["; :local nbCnt 0`,
    `:do {`,
    `  :foreach n in=[/ip neighbor find] do={`,
    `    :if ($nbCnt < 40) do={`,
    `      :local idn ""; :do { :set idn [$esc [/ip neighbor get $n identity]] } on-error={}`,
    `      :local adr ""; :do { :set adr [$esc [/ip neighbor get $n address]] } on-error={}`,
    `      :local mac ""; :do { :set mac [$esc [/ip neighbor get $n mac-address]] } on-error={}`,
    `      :local nif ""; :do { :set nif [$esc [/ip neighbor get $n interface]] } on-error={}`,
    `      :local plt ""; :do { :set plt [$esc [/ip neighbor get $n platform]] } on-error={}`,
    `      :local nbrd ""; :do { :set nbrd [$esc [/ip neighbor get $n board]] } on-error={}`,
    `      :if ($nbCnt > 0) do={ :set nbJson ($nbJson . ",") }`,
    `      :set nbJson ($nbJson . "{\\"identity\\":\\"" . $idn . "\\",\\"address\\":\\"" . $adr . "\\",\\"mac\\":\\"" . $mac . "\\",\\"interface\\":\\"" . $nif . "\\",\\"platform\\":\\"" . $plt . "\\",\\"board\\":\\"" . $nbrd . "\\"}")`,
    `      :set nbCnt ($nbCnt + 1)`,
    `    }`,
    `  }`,
    `} on-error={}`,
    `:set nbJson ($nbJson . "]")`,
    `:local arpJson "["; :local arpCnt 0`,
    `:do {`,
    `  :foreach a in=[/ip arp find invalid=no] do={`,
    `    :if ($arpCnt < 40) do={`,
    `      :local aip [$esc [/ip arp get $a address]]`,
    `      :local amc ""; :do { :set amc [$esc [/ip arp get $a mac-address]] } on-error={}`,
    `      :local aif [$esc [/ip arp get $a interface]]`,
    `      :local acp "true"; :do { :if (![/ip arp get $a complete]) do={ :set acp "false" } } on-error={}`,
    `      :if ($arpCnt > 0) do={ :set arpJson ($arpJson . ",") }`,
    `      :set arpJson ($arpJson . "{\\"address\\":\\"" . $aip . "\\",\\"mac\\":\\"" . $amc . "\\",\\"interface\\":\\"" . $aif . "\\",\\"complete\\":" . $acp . "}")`,
    `      :set arpCnt ($arpCnt + 1)`,
    `    }`,
    `  }`,
    `} on-error={}`,
    `:set arpJson ($arpJson . "]")`,
    `:local wanJson "["; :local wanCnt 0`,
    `:do {`,
    `  :foreach p in=[/interface pppoe-client find disabled=no] do={`,
    `    :if ($wanCnt < 12) do={`,
    `      :local pn [$esc [/interface pppoe-client get $p name]]`,
    `      :local pif [$esc [/interface pppoe-client get $p interface]]`,
    `      :local prn "false"; :if ([/interface get [find name=$pn] running]) do={ :set prn "true" }`,
    `      :if ($wanCnt > 0) do={ :set wanJson ($wanJson . ",") }`,
    `      :set wanJson ($wanJson . "{\\"name\\":\\"" . $pn . "\\",\\"interfaceName\\":\\"" . $pif . "\\",\\"kind\\":\\"pppoe\\",\\"running\\":" . $prn . "}")`,
    `      :set wanCnt ($wanCnt + 1)`,
    `    }`,
    `  }`,
    `} on-error={}`,
    `:do {`,
    `  :foreach d in=[/ip dhcp-client find disabled=no] do={`,
    `    :if ($wanCnt < 12) do={`,
    `      :local dif [$esc [/ip dhcp-client get $d interface]]`,
    `      :local dgw ""; :do { :set dgw [$esc [/ip dhcp-client get $d gateway]] } on-error={}`,
    `      :local drn "false"; :do { :if ([/interface get [find name=$dif] running]) do={ :set drn "true" } } on-error={}`,
    `      :if ($wanCnt > 0) do={ :set wanJson ($wanJson . ",") }`,
    `      :set wanJson ($wanJson . "{\\"name\\":\\"" . $dif . "\\",\\"interfaceName\\":\\"" . $dif . "\\",\\"kind\\":\\"dhcp\\",\\"gateway\\":\\"" . $dgw . "\\",\\"running\\":" . $drn . "}")`,
    `      :set wanCnt ($wanCnt + 1)`,
    `    }`,
    `  }`,
    `} on-error={}`,
    `:set wanJson ($wanJson . "]")`,
    `:local payload ("{\\"routerInfo\\":{\\"board\\":\\"" . $bn . "\\",\\"version\\":\\"" . $ver . "\\",\\"cpu\\":" . $cpu . ",\\"freeMem\\":" . $fm . ",\\"totalMem\\":" . $tm . ",\\"temp\\":" . $tmp . ",\\"volt\\":" . $vlt . "},\\"interfaces\\":" . $ifJson . ",\\"neighbors\\":" . $nbJson . ",\\"arp\\":" . $arpJson . ",\\"wanUplinks\\":" . $wanJson . ",\\"timestamp\\":{\\".sv\\":\\"timestamp\\"}}")`,
    `/tool fetch mode=https url="${endpoint}" http-method=put http-header-field="Content-Type: application/json" http-data=$payload output=none`,
    `:log info "MikroCore_TopologyScan pushed successfully"`,
  ];

  return lines.join('\n');
}

interface RawArpEntry {
  address: string;
  mac: string;
  interface: string;
  complete: boolean;
}

export function normalizeTopologyData(raw: unknown): RouterTopologyData | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;

  const rawIfaces = Array.isArray(obj.interfaces) ? obj.interfaces : [];
  const interfaces: TopologyInterface[] = rawIfaces
    .filter((i): i is Record<string, unknown> => Boolean(i && typeof i === 'object'))
    .map((i) => ({
      name: String(i.name || '').trim(),
      type: String(i.type || 'ether').trim(),
      running: Boolean(i.running),
      disabled: Boolean(i.disabled),
      rxByte: Math.max(0, Number(i.rxByte) || 0),
      txByte: Math.max(0, Number(i.txByte) || 0),
    }))
    .filter((i) => Boolean(i.name));

  const ifaceMap = new Map<string, TopologyInterface>();
  for (const iface of interfaces) {
    ifaceMap.set(iface.name.toLowerCase(), iface);
  }

  const rawArp = Array.isArray(obj.arp) ? obj.arp : [];
  const arpEntries: RawArpEntry[] = rawArp
    .filter((a): a is Record<string, unknown> => Boolean(a && typeof a === 'object'))
    .map((a) => ({
      address: String(a.address || '').trim(),
      mac: String(a.mac || '').trim().toUpperCase(),
      interface: resolvePhysicalPortName(String(a.interface || ''), interfaces),
      complete: a.complete !== false,
    }))
    .filter((a) => Boolean(a.address));

  const arpByIp = new Map<string, RawArpEntry>();
  const arpByMac = new Map<string, RawArpEntry>();
  for (const a of arpEntries) {
    if (a.address) arpByIp.set(a.address, a);
    if (a.mac) arpByMac.set(a.mac, a);
  }

  const rawNeighbors = Array.isArray(obj.neighbors) ? obj.neighbors : [];
  const seenKeys = new Set<string>();
  const neighbors: TopologyNeighbor[] = [];

  rawNeighbors.forEach((n, idx) => {
    if (!n || typeof n !== 'object') return;
    const rec = n as Record<string, unknown>;
    const rawIf = String(rec.interface || '').trim();
    const resolvedIf = resolvePhysicalPortName(rawIf, interfaces);
    const address = String(rec.address || '').trim();
    const mac = String(rec.mac || '').trim().toUpperCase();
    const platform = String(rec.platform || '').trim();
    const board = String(rec.board || '').trim();
    const identity = String(rec.identity || '').trim() || address || mac || `Node-${idx + 1}`;
    const dedupeKey = `${mac || address || identity}_${resolvedIf}`.toLowerCase();
    if (seenKeys.has(dedupeKey)) return;
    seenKeys.add(dedupeKey);

    const matchedArp =
      (address ? arpByIp.get(address) : undefined) ||
      (mac ? arpByMac.get(mac) : undefined);
    const portObj = ifaceMap.get(resolvedIf.toLowerCase());
    const portUp = portObj ? portObj.running && !portObj.disabled : true;
    const arpAlive = matchedArp ? matchedArp.complete : true;
    const explicitOnline = typeof rec.online === 'boolean' ? rec.online : undefined;
    const vendorMeta = classifyVendorBadge(platform, identity, board);

    neighbors.push({
      id: `nb_${idx}_${sanitizeCliToken(mac || address || identity, `n${idx}`)}`,
      identity,
      address: address || matchedArp?.address || '0.0.0.0',
      mac: mac || matchedArp?.mac || '00:00:00:00:00:00',
      interface: resolvedIf,
      rawInterface: rawIf !== resolvedIf ? rawIf : undefined,
      platform: platform || vendorMeta.labelEn,
      board: board || undefined,
      vendor: vendorMeta.vendor,
      online: explicitOnline !== undefined ? explicitOnline : portUp && arpAlive,
      source: matchedArp ? 'merged' : 'neighbor',
    });
  });

  // Also infer WAN uplinks from wanUplinks array + dynamic interface inspection
  const rawWans = Array.isArray(obj.wanUplinks) ? obj.wanUplinks : [];
  const wanUplinks: TopologyWanUplink[] = [];
  const wanKeys = new Set<string>();

  rawWans.forEach((w, idx) => {
    if (!w || typeof w !== 'object') return;
    const rec = w as Record<string, unknown>;
    const name = String(rec.name || '').trim();
    const interfaceName = String(rec.interfaceName || name).trim();
    if (!name && !interfaceName) return;
    const key = (name || interfaceName).toLowerCase();
    if (wanKeys.has(key)) return;
    wanKeys.add(key);

    const ifaceObj = ifaceMap.get(key) || ifaceMap.get(interfaceName.toLowerCase());
    const kindRaw = String(rec.kind || '').toLowerCase();
    const kind: TopologyWanUplink['kind'] =
      kindRaw === 'pppoe'
        ? 'pppoe'
        : kindRaw === 'lte'
        ? 'lte'
        : kindRaw === 'static'
        ? 'static'
        : 'dhcp';

    wanUplinks.push({
      id: `wan_${idx}_${sanitizeCliToken(name || interfaceName, `w${idx}`)}`,
      name: name || interfaceName,
      interfaceName: interfaceName || name,
      kind,
      gateway: rec.gateway ? String(rec.gateway).trim() : undefined,
      running: typeof rec.running === 'boolean' ? rec.running : Boolean(ifaceObj?.running),
      rxByte: Math.max(0, Number(rec.rxByte) || ifaceObj?.rxByte || 0),
      txByte: Math.max(0, Number(rec.txByte) || ifaceObj?.txByte || 0),
    });
  });

  // Fallback WAN inference from interfaces if router didn't report explicit dhcp/pppoe entries
  if (wanUplinks.length === 0) {
    interfaces.forEach((iface, idx) => {
      const lower = iface.name.toLowerCase();
      const isPppoe = iface.type.toLowerCase() === 'pppoe-out' || lower.startsWith('pppoe');
      const isLte = iface.type.toLowerCase() === 'lte' || lower.includes('lte');
      const isNamedWan = /^(wan|starlink|fiber|isp|uplink|ether1)/i.test(iface.name);
      const hasDownstreamDishes = neighbors.some(
        (n) => n.interface.toLowerCase() === lower
      );
      if ((isPppoe || isLte || isNamedWan) && !hasDownstreamDishes && !iface.disabled) {
        const key = lower;
        if (!wanKeys.has(key)) {
          wanKeys.add(key);
          wanUplinks.push({
            id: `wan_auto_${idx}`,
            name: iface.name,
            interfaceName: iface.name,
            kind: isPppoe ? 'pppoe' : isLte ? 'lte' : 'dhcp',
            running: iface.running,
            rxByte: iface.rxByte,
            txByte: iface.txByte,
          });
        }
      }
    });
  }

  let routerInfo: TopologyRouterSummary | undefined;
  if (obj.routerInfo && typeof obj.routerInfo === 'object') {
    const ri = obj.routerInfo as Record<string, unknown>;
    routerInfo = {
      board: String(ri.board || 'MikroTik'),
      version: String(ri.version || ''),
      cpu: Number(ri.cpu) || 0,
      freeMem: Number(ri.freeMem) || 0,
      totalMem: Number(ri.totalMem) || 0,
      temp: parseTelemetryNumber(ri.temp),
      volt: parseTelemetryNumber(ri.volt),
    };
  }

  return {
    routerInfo,
    interfaces,
    neighbors,
    wanUplinks,
    timestamp: typeof obj.timestamp === 'number' ? obj.timestamp : Date.now(),
  };
}

export interface TopologyPortBranch {
  port: TopologyInterface;
  devices: TopologyNeighbor[];
  isWanPort: boolean;
}

export interface TopologyNodePosition {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface TopologyEdge {
  id: string;
  path: string;
  status: 'online' | 'offline' | 'wan';
  animated: boolean;
}

export interface TopologyGraphModel {
  canvasWidth: number;
  canvasHeight: number;
  routerBoard: string;
  routerVersion: string;
  cpuPercent: number;
  ramPercent: number | null;
  tempC: number | null;
  voltV: number | null;
  uplinks: Array<TopologyWanUplink & { pos: TopologyNodePosition }>;
  coreRouterPos: TopologyNodePosition;
  portBranches: Array<
    TopologyPortBranch & {
      portPos: TopologyNodePosition;
      devicePositions: Array<{ device: TopologyNeighbor; pos: TopologyNodePosition }>;
    }
  >;
  edges: TopologyEdge[];
  totalPorts: number;
  activePortsCount: number;
  totalDevices: number;
  onlineDevicesCount: number;
}

export function isPhysicalOrEdgePort(iface: TopologyInterface): boolean {
  const t = (iface.type || '').toLowerCase();
  const n = iface.name.toLowerCase();
  if (t === 'loopback' || n === 'lo') return false;
  if (t === 'bridge' || /^bridge/i.test(n)) return false;
  if (t === 'pppoe-in') return false;
  return true;
}

/**
 * Dynamically builds the 3-tier SVG/Canvas topology layout for ANY MikroTik model
 * (5-port hEX, 10-port RB4011, 16+ SFP CCR, CHR, etc.) without hardcoding port counts.
 */
export function buildTopologyGraphModel(
  topology: RouterTopologyData,
  options?: {
    telemetry?: RouterCloudTelemetry | null;
    routerProfile?: RouterProfile | null;
    includeDisabledPorts?: boolean;
    searchQuery?: string;
  }
): TopologyGraphModel {
  const telemetry = options?.telemetry;
  const profile = options?.routerProfile;
  const includeDisabledPorts = options?.includeDisabledPorts ?? true;
  const query = (options?.searchQuery || '').trim().toLowerCase();

  const wanIfNames = new Set(
    topology.wanUplinks.map((w) => w.interfaceName.toLowerCase())
  );

  // Filter ports dynamically
  const candidatePorts = topology.interfaces.filter((iface) => {
    if (!isPhysicalOrEdgePort(iface)) return false;
    if (!includeDisabledPorts && iface.disabled) return false;
    // Exclude virtual pppoe-out interfaces from bottom physical tier if they are already in Tier 1 WANs
    if (iface.type.toLowerCase() === 'pppoe-out' && wanIfNames.has(iface.name.toLowerCase())) {
      return false;
    }
    return true;
  });

  // Group neighbors by resolved interface
  const devicesByPort = new Map<string, TopologyNeighbor[]>();
  for (const nb of topology.neighbors) {
    if (query) {
      const matchText = `${nb.identity} ${nb.address} ${nb.mac} ${nb.interface} ${nb.platform}`.toLowerCase();
      if (!matchText.includes(query)) continue;
    }
    const key = nb.interface.toLowerCase();
    if (!devicesByPort.has(key)) devicesByPort.set(key, []);
    devicesByPort.get(key)!.push(nb);
  }

  // Ensure any port referenced by a matching neighbor still appears even if it was virtual/bridge
  for (const [portKey, list] of devicesByPort.entries()) {
    const exists = candidatePorts.some((p) => p.name.toLowerCase() === portKey);
    if (!exists && list.length > 0) {
      candidatePorts.push({
        name: list[0].interface,
        type: 'ether',
        running: list.some((d) => d.online),
        disabled: false,
        rxByte: 0,
        txByte: 0,
      });
    }
  }

  // If search query is active, keep ports that match the query or have matching devices
  const visiblePorts = query
    ? candidatePorts.filter(
        (p) =>
          p.name.toLowerCase().includes(query) ||
          (devicesByPort.get(p.name.toLowerCase())?.length || 0) > 0
      )
    : candidatePorts;

  const branches: TopologyPortBranch[] = visiblePorts.map((port) => ({
    port,
    devices: devicesByPort.get(port.name.toLowerCase()) || [],
    isWanPort: wanIfNames.has(port.name.toLowerCase()),
  }));

  // Dynamic geometry calculation for 3 tiers
  const colWidth = 224;
  const colGap = 24;
  const sidePadding = 44;
  const countCols = Math.max(1, branches.length);
  const tier3TotalW = countCols * colWidth + Math.max(0, countCols - 1) * colGap;

  const wanCardW = 220;
  const wanCardH = 82;
  const wanGap = 28;
  const wanCount = Math.max(1, topology.wanUplinks.length);
  const tier1TotalW = wanCount * wanCardW + Math.max(0, wanCount - 1) * wanGap;

  const coreW = 360;
  const coreH = 152;

  const canvasWidth = Math.max(960, tier3TotalW + sidePadding * 2, tier1TotalW + sidePadding * 2);
  const centerX = canvasWidth / 2;

  // Tier 1 positions (Top)
  const tier1Y = 32;
  const actualWanStartX = centerX - (topology.wanUplinks.length * wanCardW + Math.max(0, topology.wanUplinks.length - 1) * wanGap) / 2;
  const uplinks = topology.wanUplinks.map((u, idx) => ({
    ...u,
    pos: {
      x: actualWanStartX + idx * (wanCardW + wanGap),
      y: tier1Y,
      width: wanCardW,
      height: wanCardH,
    },
  }));

  // Tier 2 position (Center Core Router)
  const tier2Y = topology.wanUplinks.length > 0 ? 188 : 56;
  const coreRouterPos: TopologyNodePosition = {
    x: centerX - coreW / 2,
    y: tier2Y,
    width: coreW,
    height: coreH,
  };

  // Tier 3 positions (Bottom Physical Ports + Stacked Attached Dishes/Sub-Routers)
  const tier3PortY = tier2Y + coreH + 86;
  const portH = 68;
  const deviceW = colWidth;
  const deviceH = 128;
  const deviceGapY = 18;
  const portToDeviceGapY = 38;

  const tier3StartX = centerX - tier3TotalW / 2;
  let maxBottomY = tier3PortY + portH + 40;

  const edges: TopologyEdge[] = [];

  // Tier 1 -> Tier 2 edges
  for (const up of uplinks) {
    const startX = up.pos.x + up.pos.width / 2;
    const startY = up.pos.y + up.pos.height;
    const endX = coreRouterPos.x + coreRouterPos.width / 2;
    const endY = coreRouterPos.y;
    const midY = (startY + endY) / 2;
    edges.push({
      id: `edge_wan_${up.id}`,
      path: `M ${startX} ${startY} C ${startX} ${midY}, ${endX} ${midY}, ${endX} ${endY}`,
      status: up.running ? 'wan' : 'offline',
      animated: up.running,
    });
  }

  // Tier 2 -> Tier 3 Port -> Devices edges
  const portBranches = branches.map((b, idx) => {
    const px = tier3StartX + idx * (colWidth + colGap);
    const portPos: TopologyNodePosition = {
      x: px,
      y: tier3PortY,
      width: colWidth,
      height: portH,
    };

    const coreOutX = coreRouterPos.x + coreRouterPos.width / 2;
    const coreOutY = coreRouterPos.y + coreRouterPos.height;
    const portInX = portPos.x + portPos.width / 2;
    const portInY = portPos.y;
    const midY = (coreOutY + portInY) / 2;

    const portActive = b.port.running && !b.port.disabled;
    edges.push({
      id: `edge_port_${b.port.name}`,
      path: `M ${coreOutX} ${coreOutY} C ${coreOutX} ${midY}, ${portInX} ${midY}, ${portInX} ${portInY}`,
      status: portActive ? (b.isWanPort ? 'wan' : 'online') : 'offline',
      animated: portActive,
    });

    const devicePositions = b.devices.map((device, dIdx) => {
      const dy =
        tier3PortY +
        portH +
        portToDeviceGapY +
        dIdx * (deviceH + deviceGapY);
      const pos: TopologyNodePosition = {
        x: px,
        y: dy,
        width: deviceW,
        height: deviceH,
      };
      maxBottomY = Math.max(maxBottomY, dy + deviceH + 36);

      const prevY =
        dIdx === 0
          ? portPos.y + portPos.height
          : tier3PortY +
            portH +
            portToDeviceGapY +
            (dIdx - 1) * (deviceH + deviceGapY) +
            deviceH;
      const dx = pos.x + pos.width / 2;
      const dMidY = (prevY + dy) / 2;
      edges.push({
        id: `edge_dev_${device.id}`,
        path: `M ${dx} ${prevY} C ${dx} ${dMidY}, ${dx} ${dMidY}, ${dx} ${dy}`,
        status: device.online ? 'online' : 'offline',
        animated: device.online,
      });

      return { device, pos };
    });

    return {
      ...b,
      portPos,
      devicePositions,
    };
  });

  const info = topology.routerInfo;
  const totalMem = telemetry?.totalMem || info?.totalMem || 0;
  const freeMem = telemetry?.freeMem || info?.freeMem || 0;
  const ramPercent =
    totalMem > 0 ? Math.round(((totalMem - freeMem) / totalMem) * 100) : null;

  const allNeighbors = topology.neighbors;
  const activePortsCount = topology.interfaces.filter(
    (i) => isPhysicalOrEdgePort(i) && i.running && !i.disabled
  ).length;

  return {
    canvasWidth,
    canvasHeight: Math.max(520, maxBottomY),
    routerBoard: telemetry?.board || info?.board || profile?.model || 'MikroTik Router',
    routerVersion:
      telemetry?.version || info?.version || (profile?.osVersion === 'v6' ? '6.49.15 (long-term)' : '7.16.1 (stable)'),
    cpuPercent: telemetry?.cpu ?? info?.cpu ?? 18,
    ramPercent,
    tempC: telemetry?.temp ?? info?.temp ?? null,
    voltV: telemetry?.volt ?? info?.volt ?? null,
    uplinks,
    coreRouterPos,
    portBranches,
    edges,
    totalPorts: topology.interfaces.filter(isPhysicalOrEdgePort).length,
    activePortsCount,
    totalDevices: allNeighbors.length,
    onlineDevicesCount: allNeighbors.filter((d) => d.online).length,
  };
}

export type SandboxRouterModelKey = 'rb4011' | 'hex' | 'ccr2004';

export const SANDBOX_TOPOLOGY_PRESETS: Record<
  SandboxRouterModelKey,
  { labelAr: string; labelEn: string; data: RouterTopologyData }
> = {
  rb4011: {
    labelAr: 'RB4011iGS+ (10 منافذ + SFP+)',
    labelEn: 'RB4011iGS+ (10 Ports + SFP+)',
    data: {
      routerInfo: {
        board: 'RB4011iGS+5HacQ2HnD',
        version: '7.16.1 (stable)',
        cpu: 24,
        freeMem: 740_000_000,
        totalMem: 1_073_741_824,
        temp: 44,
        volt: 24.4,
      },
      wanUplinks: [
        {
          id: 'wan_starlink',
          name: 'ether1-Starlink',
          interfaceName: 'ether1-Starlink',
          kind: 'dhcp',
          gateway: '100.64.0.1',
          running: true,
          rxByte: 482_500_000_000,
          txByte: 94_200_000_000,
        },
        {
          id: 'wan_pppoe',
          name: 'pppoe-out-Fiber',
          interfaceName: 'ether2-Fiber',
          kind: 'pppoe',
          running: true,
          rxByte: 310_100_000_000,
          txByte: 71_800_000_000,
        },
      ],
      interfaces: [
        { name: 'ether1-Starlink', type: 'ether', running: true, disabled: false, rxByte: 482_500_000_000, txByte: 94_200_000_000 },
        { name: 'ether2-Fiber', type: 'ether', running: true, disabled: false, rxByte: 310_100_000_000, txByte: 71_800_000_000 },
        { name: 'ether3-NorthTower', type: 'ether', running: true, disabled: false, rxByte: 185_200_000_000, txByte: 42_100_000_000 },
        { name: 'ether4-SouthPTP', type: 'ether', running: true, disabled: false, rxByte: 129_400_000_000, txByte: 30_800_000_000 },
        { name: 'ether5-HotspotLAN', type: 'ether', running: true, disabled: false, rxByte: 98_600_000_000, txByte: 19_400_000_000 },
        { name: 'ether6-EastSector', type: 'ether', running: false, disabled: false, rxByte: 12_400_000_000, txByte: 3_100_000_000 },
        { name: 'sfp-sfpplus1', type: 'ether', running: true, disabled: false, rxByte: 640_000_000_000, txByte: 180_000_000_000 },
        { name: 'bridge-LAN', type: 'bridge', running: true, disabled: false, rxByte: 750_000_000_000, txByte: 210_000_000_000 },
      ],
      neighbors: [
        {
          id: 'nb_rb_1',
          identity: 'Sector-North-Rocket5AC',
          address: '10.20.1.11',
          mac: '74:83:C2:91:44:10',
          interface: 'ether3-NorthTower',
          platform: 'Ubiquiti airOS 8',
          board: 'Rocket 5AC Prism',
          vendor: 'ubiquiti',
          online: true,
          source: 'merged',
        },
        {
          id: 'nb_rb_2',
          identity: 'Sector-West-LiteAP',
          address: '10.20.1.12',
          mac: '74:83:C2:91:44:22',
          interface: 'ether3-NorthTower',
          platform: 'Ubiquiti airOS 8',
          board: 'LAP-GPS',
          vendor: 'ubiquiti',
          online: true,
          source: 'merged',
        },
        {
          id: 'nb_rb_3',
          identity: 'PTP-Mimosa-Backhaul',
          address: '10.20.2.20',
          mac: '20:B5:C6:04:81:1A',
          interface: 'ether4-SouthPTP',
          platform: 'Mimosa B5c',
          board: 'B5c',
          vendor: 'mimosa',
          online: true,
          source: 'merged',
        },
        {
          id: 'nb_rb_4',
          identity: 'SubRouter-Village-hEX',
          address: '10.20.3.1',
          mac: 'D4:CA:6D:41:09:B2',
          interface: 'ether5-HotspotLAN',
          platform: 'MikroTik',
          board: 'RB750Gr3',
          vendor: 'mikrotik',
          online: true,
          source: 'merged',
        },
        {
          id: 'nb_rb_5',
          identity: 'Sector-East-PowerBeam',
          address: '10.20.4.15',
          mac: '78:8A:20:33:11:90',
          interface: 'ether6-EastSector',
          platform: 'Ubiquiti airOS 8',
          board: 'PBE-5AC-Gen2',
          vendor: 'ubiquiti',
          online: false,
          source: 'neighbor',
        },
        {
          id: 'nb_rb_6',
          identity: 'Core-SFP-CRS326',
          address: '10.20.10.2',
          mac: '48:8F:5A:19:7C:01',
          interface: 'sfp-sfpplus1',
          platform: 'MikroTik',
          board: 'CRS326-24G-2S+',
          vendor: 'mikrotik',
          online: true,
          source: 'merged',
        },
      ],
      timestamp: Date.now(),
    },
  },
  hex: {
    labelAr: 'hEX RB750Gr3 (5 منافذ)',
    labelEn: 'hEX RB750Gr3 (5 Ports)',
    data: {
      routerInfo: {
        board: 'RB750Gr3',
        version: '6.49.15 (long-term)',
        cpu: 32,
        freeMem: 158_000_000,
        totalMem: 268_435_456,
        temp: 39,
        volt: 24.0,
      },
      wanUplinks: [
        {
          id: 'hex_wan1',
          name: 'pppoe-out1',
          interfaceName: 'ether1',
          kind: 'pppoe',
          running: true,
          rxByte: 95_000_000_000,
          txByte: 21_400_000_000,
        },
      ],
      interfaces: [
        { name: 'ether1', type: 'ether', running: true, disabled: false, rxByte: 95_000_000_000, txByte: 21_400_000_000 },
        { name: 'ether2', type: 'ether', running: true, disabled: false, rxByte: 42_000_000_000, txByte: 11_000_000_000 },
        { name: 'ether3', type: 'ether', running: true, disabled: false, rxByte: 31_000_000_000, txByte: 8_200_000_000 },
        { name: 'ether4', type: 'ether', running: false, disabled: false, rxByte: 0, txByte: 0 },
        { name: 'ether5', type: 'ether', running: true, disabled: false, rxByte: 22_000_000_000, txByte: 5_400_000_000 },
      ],
      neighbors: [
        {
          id: 'hex_nb1',
          identity: 'Tower-A-LHG5',
          address: '192.168.88.10',
          mac: 'C4:AD:34:22:18:01',
          interface: 'ether2',
          platform: 'MikroTik',
          board: 'LHG 5 ac',
          vendor: 'mikrotik',
          online: true,
          source: 'merged',
        },
        {
          id: 'hex_nb2',
          identity: 'AP-Main-NanoStation',
          address: '192.168.88.11',
          mac: 'F0:9F:C2:77:41:89',
          interface: 'ether3',
          platform: 'Ubiquiti airOS',
          board: 'NS-5ACL',
          vendor: 'ubiquiti',
          online: true,
          source: 'merged',
        },
      ],
      timestamp: Date.now(),
    },
  },
  ccr2004: {
    labelAr: 'CCR2004-1G-12S+2XS (15 منفذ فايبر)',
    labelEn: 'CCR2004-1G-12S+2XS (15 SFP+ Ports)',
    data: {
      routerInfo: {
        board: 'CCR2004-1G-12S+2XS',
        version: '7.16.1 (stable)',
        cpu: 14,
        freeMem: 3_420_000_000,
        totalMem: 4_294_967_296,
        temp: 48,
        volt: 24.8,
      },
      wanUplinks: [
        {
          id: 'ccr_wan1',
          name: 'sfp28-1-CoreISP',
          interfaceName: 'sfp28-1',
          kind: 'static',
          gateway: '185.20.1.1',
          running: true,
          rxByte: 2_840_000_000_000,
          txByte: 610_000_000_000,
        },
        {
          id: 'ccr_wan2',
          name: 'sfp28-2-Starlink',
          interfaceName: 'sfp28-2',
          kind: 'dhcp',
          gateway: '100.64.0.1',
          running: true,
          rxByte: 920_000_000_000,
          txByte: 140_000_000_000,
        },
      ],
      interfaces: [
        { name: 'ether1', type: 'ether', running: true, disabled: false, rxByte: 4_100_000_000, txByte: 1_200_000_000 },
        { name: 'sfp-sfpplus1', type: 'ether', running: true, disabled: false, rxByte: 890_000_000_000, txByte: 220_000_000_000 },
        { name: 'sfp-sfpplus2', type: 'ether', running: true, disabled: false, rxByte: 620_000_000_000, txByte: 150_000_000_000 },
        { name: 'sfp-sfpplus3', type: 'ether', running: true, disabled: false, rxByte: 410_000_000_000, txByte: 98_000_000_000 },
        { name: 'sfp-sfpplus4', type: 'ether', running: true, disabled: false, rxByte: 315_000_000_000, txByte: 82_000_000_000 },
        { name: 'sfp-sfpplus5', type: 'ether', running: false, disabled: false, rxByte: 45_000_000_000, txByte: 10_000_000_000 },
        { name: 'sfp-sfpplus6', type: 'ether', running: true, disabled: false, rxByte: 520_000_000_000, txByte: 130_000_000_000 },
        { name: 'sfp-sfpplus7', type: 'ether', running: true, disabled: false, rxByte: 280_000_000_000, txByte: 60_000_000_000 },
        { name: 'sfp-sfpplus8', type: 'ether', running: false, disabled: true, rxByte: 0, txByte: 0 },
      ],
      neighbors: [
        {
          id: 'ccr_nb1',
          identity: 'POP-North-CCR1036',
          address: '10.100.1.2',
          mac: 'DC:2C:6E:11:02:01',
          interface: 'sfp-sfpplus1',
          platform: 'MikroTik',
          board: 'CCR1036-8G-2S+',
          vendor: 'mikrotik',
          online: true,
          source: 'merged',
        },
        {
          id: 'ccr_nb2',
          identity: 'Cambium-ePMP3000-Sec1',
          address: '10.100.2.10',
          mac: '00:04:56:88:12:4A',
          interface: 'sfp-sfpplus2',
          platform: 'Cambium ePMP',
          board: 'ePMP 3000',
          vendor: 'cambium',
          online: true,
          source: 'merged',
        },
        {
          id: 'ccr_nb3',
          identity: 'Mimosa-A5c-Tower2',
          address: '10.100.3.14',
          mac: '20:B5:C6:99:10:02',
          interface: 'sfp-sfpplus3',
          platform: 'Mimosa A5c',
          board: 'A5c',
          vendor: 'mimosa',
          online: true,
          source: 'merged',
        },
        {
          id: 'ccr_nb4',
          identity: 'UBNT-PrismStation-East',
          address: '10.100.4.21',
          mac: '74:83:C2:55:90:11',
          interface: 'sfp-sfpplus4',
          platform: 'Ubiquiti airOS',
          board: 'PS-5AC',
          vendor: 'ubiquiti',
          online: true,
          source: 'merged',
        },
        {
          id: 'ccr_nb5',
          identity: 'Backup-PTP-NetMetal',
          address: '10.100.5.30',
          mac: '6C:3B:6B:44:12:88',
          interface: 'sfp-sfpplus5',
          platform: 'MikroTik',
          board: 'RB922UAGS-5HPacD',
          vendor: 'mikrotik',
          online: false,
          source: 'neighbor',
        },
        {
          id: 'ccr_nb6',
          identity: 'POP-South-RB5009',
          address: '10.100.6.2',
          mac: '18:FD:74:AA:20:09',
          interface: 'sfp-sfpplus6',
          platform: 'MikroTik',
          board: 'RB5009UG+S+IN',
          vendor: 'mikrotik',
          online: true,
          source: 'merged',
        },
      ],
      timestamp: Date.now(),
    },
  },
};
