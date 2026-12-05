import {
  FtthOltVendor,
  FtthOpticalStatus,
  FtthSubscriber,
} from '../types/mikrocore';
import { sanitizeCliToken } from '../utils/security';

export type CalculatorSplitterRatio = '1:2' | '1:4' | '1:8' | '1:16' | '1:32' | '1:64';

export const SPLITTER_INSERTION_LOSS_DB: Record<CalculatorSplitterRatio, number> = {
  '1:2': 3.6,
  '1:4': 7.2,
  '1:8': 10.5,
  '1:16': 13.8,
  '1:32': 17.2,
  '1:64': 20.5,
};

export interface FtthOpticalLossInput {
  oltTxDbm: number;
  distanceKm: number;
  splitterRatio: CalculatorSplitterRatio;
  secondarySplitterRatio?: 'none' | CalculatorSplitterRatio;
  spliceCount: number;
  connectorCount?: number;
}

export interface FtthOpticalLossResult {
  fiberLossDb: number;
  splitterLossDb: number;
  spliceLossDb: number;
  connectorLossDb: number;
  totalLossDb: number;
  expectedRxDbm: number;
  health: 'optimal' | 'warning' | 'critical';
}

export function calculateFtthOpticalLoss(input: FtthOpticalLossInput): FtthOpticalLossResult {
  const distanceKm = Math.max(0, Number(input.distanceKm) || 0);
  const spliceCount = Math.max(0, Math.round(Number(input.spliceCount) || 0));
  const connectorCount = Math.max(0, Math.round(Number(input.connectorCount ?? 2) || 0));
  const oltTxDbm = Number.isFinite(input.oltTxDbm) ? input.oltTxDbm : 5;

  const fiberLossDb = Number((distanceKm * 0.35).toFixed(2));
  const primarySplit = SPLITTER_INSERTION_LOSS_DB[input.splitterRatio] ?? 10.5;
  const secondarySplit =
    input.secondarySplitterRatio && input.secondarySplitterRatio !== 'none'
      ? SPLITTER_INSERTION_LOSS_DB[input.secondarySplitterRatio] ?? 0
      : 0;
  const splitterLossDb = Number((primarySplit + secondarySplit).toFixed(2));
  const spliceLossDb = Number((spliceCount * 0.1).toFixed(2));
  const connectorLossDb = Number((connectorCount * 0.35).toFixed(2));
  const totalLossDb = Number(
    (fiberLossDb + splitterLossDb + spliceLossDb + connectorLossDb).toFixed(2)
  );
  const expectedRxDbm = Number((oltTxDbm - totalLossDb).toFixed(2));

  const health: 'optimal' | 'warning' | 'critical' =
    expectedRxDbm >= -24 ? 'optimal' : expectedRxDbm >= -27 ? 'warning' : 'critical';

  return {
    fiberLossDb,
    splitterLossDb,
    spliceLossDb,
    connectorLossDb,
    totalLossDb,
    expectedRxDbm,
    health,
  };
}

export type WirelessBandGhz = 2.4 | 5 | 60;

export interface WirelessLinkResult {
  distanceKm: number;
  frequencyGhz: WirelessBandGhz;
  fsplDb: number;
  fullFresnelRadiusMeters: number;
  minClearanceMeters: number; // 60% first Fresnel zone
  oxygenAttenuationDb: number;
  totalPathLossDb: number;
}

export function calculateWirelessLinkAndFresnel(
  distanceKmRaw: number,
  frequencyGhz: WirelessBandGhz
): WirelessLinkResult {
  const distanceKm = Math.max(0.05, Number(distanceKmRaw) || 0.05);
  const freqMhz = frequencyGhz * 1000;
  const fsplDb = Number(
    (32.45 + 20 * Math.log10(distanceKm) + 20 * Math.log10(freqMhz)).toFixed(2)
  );
  // First Fresnel Zone radius at midpoint: r = 17.32 * sqrt(d_km / (4 * f_GHz))
  const fullFresnelRadiusMeters = Number(
    (17.32 * Math.sqrt(distanceKm / (4 * frequencyGhz))).toFixed(2)
  );
  const minClearanceMeters = Number((fullFresnelRadiusMeters * 0.6).toFixed(2));
  // 60 GHz experiences ~15 dB/km atmospheric oxygen absorption
  const oxygenAttenuationDb =
    frequencyGhz === 60 ? Number((distanceKm * 15).toFixed(2)) : 0;
  const totalPathLossDb = Number((fsplDb + oxygenAttenuationDb).toFixed(2));

  return {
    distanceKm,
    frequencyGhz,
    fsplDb,
    fullFresnelRadiusMeters,
    minClearanceMeters,
    oxygenAttenuationDb,
    totalPathLossDb,
  };
}

export interface IspBandwidthCapacityResult {
  uplinkMbps: number;
  packageMbps: number;
  contentionRatio: number;
  optimalSubscribers: number;
  guaranteedMbpsPerSub: number;
  recommendedHeadroomMbps: number;
}

export function calculateIspContentionCapacity(
  uplinkMbpsRaw: number,
  packageMbpsRaw: number,
  contentionRatioRaw: number
): IspBandwidthCapacityResult {
  const uplinkMbps = Math.max(1, Number(uplinkMbpsRaw) || 1);
  const packageMbps = Math.max(0.5, Number(packageMbpsRaw) || 1);
  const contentionRatio = Math.max(1, Number(contentionRatioRaw) || 1);

  const usableUplink = uplinkMbps * 0.85; // 15% NOC headroom
  const optimalSubscribers = Math.max(
    1,
    Math.floor((usableUplink * contentionRatio) / packageMbps)
  );
  const guaranteedMbpsPerSub = Number((packageMbps / contentionRatio).toFixed(2));
  const recommendedHeadroomMbps = Number((uplinkMbps * 0.15).toFixed(1));

  return {
    uplinkMbps,
    packageMbps,
    contentionRatio,
    optimalSubscribers,
    guaranteedMbpsPerSub,
    recommendedHeadroomMbps,
  };
}

export function ipToInt(ip: string): number | null {
  const parts = ip.trim().split('.');
  if (parts.length !== 4) return null;
  let num = 0;
  for (const part of parts) {
    if (!/^\d+$/.test(part)) return null;
    const octet = Number(part);
    if (octet < 0 || octet > 255) return null;
    num = (num << 8) | octet;
  }
  return num >>> 0;
}

export function intToIp(num: number): string {
  return [
    (num >>> 24) & 255,
    (num >>> 16) & 255,
    (num >>> 8) & 255,
    num & 255,
  ].join('.');
}

export interface Ipv4SubnetResult {
  network: string;
  broadcast: string;
  netmask: string;
  cidr: number;
  firstUsable: string;
  lastUsable: string;
  poolStart: string;
  totalAddresses: number;
  usableHosts: number;
  mikrotikPoolCli: string;
}

export function calculateIpv4Subnet(ipInput: string, cidrRaw: number): Ipv4SubnetResult {
  const cidr = Math.min(30, Math.max(8, Math.round(Number(cidrRaw) || 24)));
  const ipInt = ipToInt(ipInput) ?? ipToInt('10.20.0.1')!;
  const mask = cidr === 0 ? 0 : (0xffffffff << (32 - cidr)) >>> 0;
  const network = (ipInt & mask) >>> 0;
  const broadcast = (network | (~mask >>> 0)) >>> 0;
  const totalAddresses = 2 ** (32 - cidr);
  const usableHosts = cidr >= 31 ? totalAddresses : Math.max(0, totalAddresses - 2);
  const firstUsable = cidr >= 31 ? network : (network + 1) >>> 0;
  const lastUsable = cidr >= 31 ? broadcast : (broadcast - 1) >>> 0;
  const poolStart = cidr >= 30 ? firstUsable : (network + 10) >>> 0;

  const networkStr = intToIp(network);
  const firstStr = intToIp(firstUsable);
  const lastStr = intToIp(lastUsable);
  const poolStartStr = intToIp(Math.min(poolStart, lastUsable));

  const mikrotikPoolCli = [
    `/ip pool add name=pool-subnet-${cidr} ranges=${poolStartStr}-${lastStr}`,
    `/ip address add address=${firstStr}/${cidr} interface=bridge-lan`,
    `/ip dhcp-server network add address=${networkStr}/${cidr} gateway=${firstStr} dns-server=1.1.1.1,8.8.8.8`,
  ].join('\n');

  return {
    network: networkStr,
    broadcast: intToIp(broadcast),
    netmask: intToIp(mask),
    cidr,
    firstUsable: firstStr,
    lastUsable: lastStr,
    poolStart: poolStartStr,
    totalAddresses,
    usableHosts,
    mikrotikPoolCli,
  };
}

export function classifyOpticalStatus(
  rxPowerDbm: number | null,
  explicitStatus?: FtthOpticalStatus
): FtthOpticalStatus {
  if (explicitStatus === 'dying_gasp' || explicitStatus === 'los') return explicitStatus;
  if (rxPowerDbm === null || !Number.isFinite(rxPowerDbm)) return 'los';
  if (rxPowerDbm >= -24) return 'online';
  if (rxPowerDbm >= -27.99) return 'warning';
  return 'los';
}

export interface OnuSignalDiagnostics {
  severity: 'healthy' | 'weak_alert' | 'critical';
  isWeakBelow26: boolean;
  effectiveStatus: FtthOpticalStatus;
  badgeAr: string;
  badgeEn: string;
  hintAr: string;
  hintEn: string;
}

export function diagnoseOnuSignalHealth(
  rxPowerDbm: number | null,
  explicitStatus?: FtthOpticalStatus
): OnuSignalDiagnostics {
  const effectiveStatus = classifyOpticalStatus(rxPowerDbm, explicitStatus);

  if (effectiveStatus === 'dying_gasp') {
    return {
      severity: 'critical',
      isWeakBelow26: false,
      effectiveStatus,
      badgeAr: '🔴 مقطوع (كهرباء)',
      badgeEn: '🔴 Power Outage (Dying Gasp)',
      hintAr:
        'انقطاع كهرباء لدى المشترك (Dying Gasp) — تحقق من تغذية الراوتر/الـ ONT بالكهرباء أو البطارية قبل تحريك فريق صيانة.',
      hintEn:
        'Customer grid power loss (Dying Gasp) — verify ONT power adapter or UPS battery before dispatching fiber crew.',
    };
  }

  if (effectiveStatus === 'los' || rxPowerDbm === null || !Number.isFinite(rxPowerDbm)) {
    return {
      severity: 'critical',
      isWeakBelow26: true,
      effectiveStatus: 'los',
      badgeAr: '🔴 مقطوع (LOS)',
      badgeEn: '🔴 Fiber Cut (LOS)',
      hintAr:
        'فقدان إشارة كامل أو قطع فايبر (LOS) — افحص سلك الدروب بجهاز الليزر/OTDR وتأكد من وصلة علبة التوزيع FAT واللحام.',
      hintEn:
        'Total signal loss (LOS) — inspect drop cable with VFL/OTDR, check FAT box port seating, and inspect splice.',
    };
  }

  if (rxPowerDbm < -26) {
    return {
      severity: 'weak_alert',
      isWeakBelow26: true,
      effectiveStatus,
      badgeAr: '🟡 تحذير (إشارة ضعيفة)',
      badgeEn: '🟡 Warning (Weak Signal)',
      hintAr:
        'إشارة ضعيفة (< -26 dBm) — نظّف رأس الكونكتر (APC/UPC)، وتفقد عدم وجود انحناء حاد بالكابل (Bend Loss)، وراجع فقدان السبلتر أو أعد اللحام.',
      hintEn:
        'Weak signal (< -26 dBm) — clean APC/UPC connector ferrule, check for sharp fiber macro-bends, verify splitter attenuation, or re-splice.',
    };
  }

  if (rxPowerDbm < -24) {
    return {
      severity: 'weak_alert',
      isWeakBelow26: false,
      effectiveStatus,
      badgeAr: '🟡 تحذير (هامش منخفض)',
      badgeEn: '🟡 Tight Optical Margin',
      hintAr:
        'الإشارة تقترب من الحد الأدنى (-24..-26 dBm) — افحص نظافة الوصلة وتجنب إضافة تفرعات سبلتر إضافية على هذا المسار.',
      hintEn:
        'Margin nearing threshold (-24..-26 dBm) — inspect connector cleanliness and avoid cascading extra splitters.',
    };
  }

  return {
    severity: 'healthy',
    isWeakBelow26: false,
    effectiveStatus: 'online',
    badgeAr: '🟢 متصل',
    badgeEn: '🟢 Connected',
    hintAr: 'الإشارة الضوئية مثالية ومستقرة ضمن النطاق القياسي.',
    hintEn: 'Optical signal is optimal and within nominal operating range.',
  };
}

export function summarizeFtthOutageRadar(subscribers: FtthSubscriber[]): {
  total: number;
  healthyCount: number;
  weakSignalCount: number;
  dyingGaspCount: number;
  fiberCutLosCount: number;
} {
  let healthyCount = 0;
  let weakSignalCount = 0;
  let dyingGaspCount = 0;
  let fiberCutLosCount = 0;

  for (const sub of subscribers) {
    const st = classifyOpticalStatus(sub.rxPowerDbm, sub.opticalStatus);
    if (st === 'online') healthyCount += 1;
    else if (st === 'warning') weakSignalCount += 1;
    else if (st === 'dying_gasp') dyingGaspCount += 1;
    else fiberCutLosCount += 1;
  }

  return {
    total: subscribers.length,
    healthyCount,
    weakSignalCount,
    dyingGaspCount,
    fiberCutLosCount,
  };
}

export function buildFtthProvisioningScript(params: {
  vendor: FtthOltVendor;
  ponPort: string;
  ontSerial: string;
  vlanId: number;
  profile: string;
  pppoeUser: string;
  pppoePass: string;
  staticIp?: string;
}): string {
  const pon = sanitizeCliToken(params.ponPort, '0/1/0');
  const sn = sanitizeCliToken(params.ontSerial, '48575443A1B2C3D4');
  const vlan = Math.max(1, Math.min(4094, Number(params.vlanId) || 110));
  const prof = sanitizeCliToken(params.profile, 'FTTH_100M');
  const user = sanitizeCliToken(params.pppoeUser, 'ftth_client');
  const pass = sanitizeCliToken(params.pppoePass, '123456');
  const ip = params.staticIp ? sanitizeCliToken(params.staticIp, '') : '';

  const routerOsSecret = ip
    ? `/ppp secret add name="${user}" password="${pass}" service=pppoe profile="${prof}" remote-address=${ip} comment="FTTH-SN:${sn}"`
    : `/ppp secret add name="${user}" password="${pass}" service=pppoe profile="${prof}" comment="FTTH-SN:${sn}"`;

  if (params.vendor === 'Huawei') {
    return [
      `# Huawei SmartAX GPON One-Click Provisioning`,
      `config`,
      `interface gpon ${pon.split('/').slice(0, 2).join('/') || '0/1'}`,
      `ont add ${pon.split('/')[2] || '0'} sn-auth ${sn} omci ont-lineprofile-name ${prof} ont-srvprofile-name FTTH_SRV`,
      `quit`,
      `service-port vlan ${vlan} gpon ${pon} ont 1 gemport 1 multi-service user-vlan ${vlan} tag-transform translate`,
      `save`,
      `# MikroTik BNG PPPoE Secret`,
      routerOsSecret,
    ].join('\n');
  }
  if (params.vendor === 'ZTE') {
    return [
      `! ZTE C300/C320 One-Click Provisioning`,
      `configure terminal`,
      `interface gpon-olt_${pon}`,
      `onu 1 type ZTE-F660 sn ${sn}`,
      `exit`,
      `interface gpon-onu_${pon}:1`,
      `tcont 1 name HSI profile ${prof}`,
      `gemport 1 tcont 1`,
      `service-port 1 vport 1 user-vlan ${vlan} vlan ${vlan}`,
      `exit`,
      `# MikroTik BNG PPPoE Secret`,
      routerOsSecret,
    ].join('\n');
  }
  return [
    `# ${params.vendor} GPON/EPON OLT + MikroTik BNG One-Click Provisioning`,
    `configure terminal`,
    `interface gpon ${pon}`,
    `onu add serial-number ${sn} profile ${prof} vlan ${vlan}`,
    `exit`,
    `write memory`,
    `# MikroTik BNG PPPoE Secret`,
    routerOsSecret,
  ].join('\n');
}

export function buildGoogleMapsLink(gpsCoords: string): string {
  const clean = gpsCoords.trim();
  if (!clean) return '';
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(clean)}`;
}
