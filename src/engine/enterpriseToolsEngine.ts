import { CiscoConfig, IsmaeilLbConfig, RouterOSVersion, RouterPublicInfo } from '../types/mikrocore';
import { RouterInjectedAccount } from '../utils/firebaseCloud';
import { sanitizeCliToken } from '../utils/security';
import { getRouterCloudBase } from '../utils/firebaseCloud';

export type PublicIpClassification = 'direct_public' | 'cgnat_starlink' | 'private_lan' | 'unknown';

export interface PublicIpAnalysis {
  classification: PublicIpClassification;
  isDirectPublic: boolean;
  labelAr: string;
  labelEn: string;
  detailAr: string;
  detailEn: string;
}

export interface RouterPublicInfoAnalysis extends PublicIpAnalysis {
  primaryIp: string;
  directIp: string;
  directInterface: string;
  cloudExitIp: string;
  cloudDns: string;
  hasDirectInterfaceIp: boolean;
  hasMultiWanHybrid: boolean;
}

/**
 * Returns true strictly for globally routable public IPv4 addresses
 * (excludes 0.x, 10.x, 100.64–127.x CGNAT, 127.x, 169.254.x, 172.16–31.x, 192.168.x, >=224.x).
 */
export function isPublicRoutableIpv4(ip: string): boolean {
  const clean = (ip || '').trim();
  const match = clean.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!match) return false;
  const octets = [Number(match[1]), Number(match[2]), Number(match[3]), Number(match[4])];
  if (octets.some((n) => n < 0 || n > 255)) return false;
  const [o1, o2] = octets;
  if (o1 === 0 || o1 === 10 || o1 === 127 || o1 >= 224) return false;
  if (o1 === 100 && o2 >= 64 && o2 <= 127) return false;
  if (o1 === 169 && o2 === 254) return false;
  if (o1 === 172 && o2 >= 16 && o2 <= 31) return false;
  if (o1 === 192 && o2 === 168) return false;
  return true;
}

/**
 * Classifies an IPv4 address to detect Direct Public IP vs CGNAT (100.64.0.0/10 / Starlink) vs RFC1918 Private LAN.
 */
export function classifyPublicIpStatus(ip: string): PublicIpAnalysis {
  const clean = (ip || '').trim();
  const match = clean.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!match) {
    return {
      classification: 'unknown',
      isDirectPublic: false,
      labelAr: 'غير معروف / بانتظار الفحص',
      labelEn: 'Unknown / Pending Check',
      detailAr: 'لم يتم استلام عنوان IPv4 صالح من الراوتر بعد.',
      detailEn: 'No valid IPv4 address received from router yet.',
    };
  }

  const [o1, o2, o3, o4] = [Number(match[1]), Number(match[2]), Number(match[3]), Number(match[4])];
  if ([o1, o2, o3, o4].some((n) => n < 0 || n > 255)) {
    return {
      classification: 'unknown',
      isDirectPublic: false,
      labelAr: 'عنوان IP غير صالح',
      labelEn: 'Invalid IPv4',
      detailAr: 'تحقق من القيمة المسترجعة من الراوتر.',
      detailEn: 'Verify value returned by router.',
    };
  }

  if (o1 === 0) {
    return {
      classification: 'unknown',
      isDirectPublic: false,
      labelAr: 'بانتظار قراءة IP صالح',
      labelEn: 'Pending Valid Public IP',
      detailAr: 'الراوتر أعاد العنوان 0.0.0.0 — تأكد من اتصال الإنترنت وإعادة المحاولة.',
      detailEn: 'Router reported 0.0.0.0 — verify internet connectivity and retry.',
    };
  }

  // RFC 6598 Shared CGNAT (100.64.0.0/10 => 100.64.x.x - 100.127.x.x) used by Starlink & ISPs
  if (o1 === 100 && o2 >= 64 && o2 <= 127) {
    return {
      classification: 'cgnat_starlink',
      isDirectPublic: false,
      labelAr: 'خلف CGNAT / ستارلينك (غير مباشر)',
      labelEn: 'Behind CGNAT / Starlink',
      detailAr:
        'الراوتر متصل خلف NAT مزود الخدمة (100.64.0.0/10). يعمل الوكيل السحابي بسلاسة، بينما يتطلب الوصول المباشر IP عام حقيقي أو نفق سحابي.',
      detailEn:
        'Router sits behind ISP CGNAT (100.64.0.0/10). Cloud Agent works natively; direct inbound L2TP/WinBox requires a true Public IP.',
    };
  }

  // RFC 1918 Private / Loopback / Link-Local / Reserved
  if (
    o1 === 10 ||
    o1 === 127 ||
    (o1 === 169 && o2 === 254) ||
    (o1 === 172 && o2 >= 16 && o2 <= 31) ||
    (o1 === 192 && o2 === 168) ||
    o1 >= 224
  ) {
    return {
      classification: 'private_lan',
      isDirectPublic: false,
      labelAr: 'عنوان خاص / خلف راوتر أو CGNAT',
      labelEn: 'Private / Behind Upstream NAT',
      detailAr:
        'الراوتر يحصل على IP داخلي خاص خلف مودم أو موزع رئيسي. استمر عبر الربط السحابي أو فعّل DMZ/Bridge على المودم الأمامي.',
      detailEn:
        'Router receives a private RFC1918 IP behind an upstream router/CGNAT.',
    };
  }

  return {
    classification: 'direct_public',
    isDirectPublic: true,
    labelAr: 'آيبي عالمي مباشر (Real Public IP ✅)',
    labelEn: 'Direct Public IP ✅',
    detailAr:
      'الراوتر يمتلك عنوان IP عام مباشر! يمكنك استخدامه فوراً للوصول إلى WinBox وربط L2TP/IPSec VPN من أي مكان.',
    detailEn:
      'Router holds a direct routable Public IP! Use it directly for remote WinBox and L2TP/IPSec VPN from anywhere.',
  };
}

/**
 * Analyzes RouterPublicInfo preferring Direct Interface Public IP as primary for WinBox/VPN
 * while preserving Cloud Exit IP / DDNS visibility (ideal for Multi-WAN + Starlink setups).
 */
export function analyzeRouterPublicInfo(info: RouterPublicInfo | null): RouterPublicInfoAnalysis {
  const directIp = (info?.directIp || '').trim();
  const directInterface = (info?.directInterface || '').trim();
  const rawCloudExit = (info?.cloudExitIp || '').trim();
  const rawPublic = (info?.publicIp || '').trim();
  const cloudDns = (info?.cloudDns || '').trim();

  const hasDirectInterfaceIp = isPublicRoutableIpv4(directIp);
  const cloudExitIp = rawCloudExit || (!hasDirectInterfaceIp ? rawPublic : '');
  const primaryIp = hasDirectInterfaceIp ? directIp : rawPublic || cloudExitIp;
  const base = classifyPublicIpStatus(primaryIp);

  const hasMultiWanHybrid =
    hasDirectInterfaceIp && Boolean(cloudExitIp) && cloudExitIp !== directIp;

  if (hasDirectInterfaceIp && hasMultiWanHybrid) {
    const cloudClass = classifyPublicIpStatus(cloudExitIp);
    const exitHintAr =
      cloudClass.classification === 'cgnat_starlink'
        ? `بينما خروج السحابة (Cloud Exit) يمر عبر ستارلينك/CGNAT (${cloudExitIp})`
        : `بينما خروج السحابة (Cloud Exit) هو (${cloudExitIp})`;
    const exitHintEn =
      cloudClass.classification === 'cgnat_starlink'
        ? `while Cloud Exit routes through Starlink/CGNAT (${cloudExitIp})`
        : `while Cloud Exit routes through (${cloudExitIp})`;

    return {
      ...base,
      primaryIp,
      directIp,
      directInterface,
      cloudExitIp,
      cloudDns,
      hasDirectInterfaceIp: true,
      hasMultiWanHybrid: true,
      labelAr: 'آيبي عالمي مباشر على المنفذ (Multi-WAN + Starlink) ✅',
      labelEn: 'Direct Interface Public IP (Multi-WAN Active) ✅',
      detailAr: `الراوتر يمتلك عنوان IP عالمي مباشر على المنفذ${directInterface ? ` (${directInterface})` : ''} للوصول الفوري عبر WinBox و L2TP VPN، ${exitHintAr}.`,
      detailEn: `Router holds a direct inbound Public IP on${directInterface ? ` (${directInterface})` : ''} for reliable WinBox & L2TP VPN access, ${exitHintEn}.`,
    };
  }

  return {
    ...base,
    primaryIp,
    directIp,
    directInterface,
    cloudExitIp,
    cloudDns,
    hasDirectInterfaceIp,
    hasMultiWanHybrid: false,
  };
}

/**
 * Resolves the best endpoint for remote WinBox and L2TP/IPSec VPN access:
 * always prioritizes Direct Interface Public IP over Cloud DDNS (which may point to Starlink CGNAT in Multi-WAN).
 */
export function resolvePrimaryWinboxVpnHost(
  info: RouterPublicInfo | null,
  fallbackHost?: string
): string {
  if (info?.directIp && isPublicRoutableIpv4(info.directIp)) {
    return info.directIp.trim();
  }
  if (info?.publicIp && isPublicRoutableIpv4(info.publicIp)) {
    return info.publicIp.trim();
  }
  return (
    (info?.cloudDns || '').trim() ||
    (info?.publicIp || '').trim() ||
    (fallbackHost || '').trim() ||
    'your-router.sn.mynetname.net'
  );
}

/**
 * Normalizes public_info records from RTDB or cache so directIp is always elevated as primary publicIp.
 */
export function normalizeRouterPublicInfo(
  raw: Partial<RouterPublicInfo> | null | undefined
): RouterPublicInfo | null {
  if (!raw || typeof raw !== 'object') return null;
  const rawDirect = String(raw.directIp || '').trim();
  const directIp = isPublicRoutableIpv4(rawDirect) ? rawDirect : '';
  const directInterface = String(raw.directInterface || '').trim();
  const cloudExitIp = String(raw.cloudExitIp || '').trim();
  const rawPublicIp = String(raw.publicIp || '').trim();
  const cloudDns = String(raw.cloudDns || '').trim();

  const publicIp = directIp || rawPublicIp || cloudExitIp;
  if (!publicIp && !cloudDns) return null;

  return {
    publicIp,
    ...(directIp ? { directIp } : {}),
    ...(directInterface ? { directInterface } : {}),
    ...(cloudExitIp ? { cloudExitIp } : {}),
    cloudDns,
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : Date.now(),
  };
}

/**
 * Generates universal RouterOS v6 & v7 command to fetch BOTH:
 * 1) Direct Interface Public IP from /ip address (excluding private/CGNAT/loopback ranges)
 * 2) Cloud Exit IP & DDNS from /ip cloud
 * and push them to Firebase RTDB public_info.json with Direct Interface IP prioritized as primary publicIp.
 */
export function buildFetchPublicIpCommand(tenantUuid: string, routerId: string): string {
  const endpoint = `${getRouterCloudBase(tenantUuid, routerId)}/public_info.json`;
  return [
    `:do { /ip cloud set ddns-enabled=yes } on-error={}`,
    `:do { /ip cloud force-update; :delay 2s } on-error={}`,
    `:local cloudIp ""; :local dns ""`,
    `:do { :set cloudIp [:tostr [/ip cloud get public-address]] } on-error={}`,
    `:do { :set dns [:tostr [/ip cloud get dns-name]] } on-error={}`,
    `:local directIp ""; :local directIf ""`,
    `:do {`,
    `  :foreach a in=[/ip address find disabled=no] do={`,
    `    :if ($directIp = "") do={`,
    `      :local cidr [:tostr [/ip address get $a address]]`,
    `      :local sl [:find $cidr "/"]`,
    `      :local addr $cidr`,
    `      :if ([:typeof $sl] = "num") do={ :set addr [:pick $cidr 0 $sl] }`,
    `      :local d1 [:find $addr "."]`,
    `      :if ([:typeof $d1] = "num") do={`,
    `        :local rest [:pick $addr ($d1 + 1) [:len $addr]]`,
    `        :local d2 [:find $rest "."]`,
    `        :if ([:typeof $d2] = "num") do={`,
    `          :local o1 [:tonum [:pick $addr 0 $d1]]`,
    `          :local o2 [:tonum [:pick $rest 0 $d2]]`,
    `          :if ([:typeof $o1] = "num" && [:typeof $o2] = "num") do={`,
    `            :if ($o1 != 0 && $o1 != 10 && $o1 != 127 && !($o1 = 100 && $o2 >= 64 && $o2 <= 127) && !($o1 = 169 && $o2 = 254) && !($o1 = 172 && $o2 >= 16 && $o2 <= 31) && !($o1 = 192 && $o2 = 168) && $o1 < 224) do={`,
    `              :set directIp $addr`,
    `              :set directIf [:tostr [/ip address get $a interface]]`,
    `            }`,
    `          }`,
    `        }`,
    `      }`,
    `    }`,
    `  }`,
    `} on-error={}`,
    `:local primaryIp $directIp`,
    `:if ($primaryIp = "") do={ :set primaryIp $cloudIp }`,
    `:local payload ("{\\"publicIp\\":\\"" . $primaryIp . "\\",\\"directIp\\":\\"" . $directIp . "\\",\\"directInterface\\":\\"" . $directIf . "\\",\\"cloudExitIp\\":\\"" . $cloudIp . "\\",\\"cloudDns\\":\\"" . $dns . "\\",\\"updatedAt\\":{\\".sv\\":\\"timestamp\\"}}")`,
    `/tool fetch mode=https url="${endpoint}" http-method=put http-header-field="Content-Type: application/json" http-data=$payload output=none`,
  ].join('\n');
}

// === 2. MikroTik L2TP/IPSec VPN (Universal v6 & v7 + Safe Undo) ===

export interface L2tpVpnConfig {
  osVersion: RouterOSVersion;
  username: string;
  password: string;
  ipsecSecret: string;
  dishesSubnet: string;
}

export function buildL2tpVpnEnableCommand(cfg: L2tpVpnConfig): string {
  const user = sanitizeCliToken(cfg.username, 'admin-vpn');
  const pass = cfg.password.replace(/["\r\n\\]/g, '') || 'Shaban@2026';
  const secret = cfg.ipsecSecret.replace(/["\r\n\\]/g, '') || '12345678';
  const subnet = sanitizeCliToken(cfg.dishesSubnet, '192.168.1.0/24');

  return [
    `# Shaban MikroCore | L2TP/IPSec VPN Server Enable (${cfg.osVersion.toUpperCase()})`,
    `:do { /ip pool add name="MikroCore_VPN_Pool" ranges=10.99.99.10-10.99.99.50 } on-error={}`,
    `:do { /ppp profile add name="MikroCore_VPN_Prof" local-address=10.99.99.1 remote-address="MikroCore_VPN_Pool" dns-server=1.1.1.1 use-encryption=yes comment="MikroCore_VPN" } on-error={ /ppp profile set [find name="MikroCore_VPN_Prof"] local-address=10.99.99.1 remote-address="MikroCore_VPN_Pool" use-encryption=yes }`,
    `:do { /ppp secret add name="${user}" password="${pass}" service=l2tp profile="MikroCore_VPN_Prof" comment="MikroCore_VPN" } on-error={ /ppp secret set [find name="${user}"] password="${pass}" service=l2tp profile="MikroCore_VPN_Prof" disabled=no comment="MikroCore_VPN" }`,
    `/interface l2tp-server server set enabled=yes use-ipsec=yes ipsec-secret="${secret}" default-profile="MikroCore_VPN_Prof" allow-fast-path=no`,
    `/ip firewall filter remove [find comment="MikroCore_VPN"]`,
    `/ip firewall filter add chain=input protocol=udp dst-port=500,1701,4500 action=accept place-before=0 comment="MikroCore_VPN"`,
    `/ip firewall filter add chain=input protocol=ipsec-esp action=accept place-before=0 comment="MikroCore_VPN"`,
    `/ip firewall nat remove [find comment="MikroCore_VPN"]`,
    `:do { /ip firewall nat add chain=srcnat src-address=10.99.99.0/24 dst-address=${subnet} action=masquerade comment="MikroCore_VPN" } on-error={}`,
    `:log info "MikroCore_VPN L2TP/IPSec enabled for ${user}"`,
  ].join('\n');
}

export function buildL2tpVpnDisableCommand(): string {
  return [
    `# Shaban MikroCore | Disable & Remove L2TP/IPSec VPN (MikroCore_VPN Only)`,
    `/interface l2tp-server server set enabled=no`,
    `:do { /ppp active remove [find service=l2tp] } on-error={}`,
    `/ip firewall filter remove [find comment="MikroCore_VPN"]`,
    `/ip firewall nat remove [find comment="MikroCore_VPN"]`,
    `/ppp secret remove [find comment="MikroCore_VPN"]`,
    `:do { /ppp profile remove [find name="MikroCore_VPN_Prof"] } on-error={}`,
    `:do { /ip pool remove [find name="MikroCore_VPN_Pool"] } on-error={}`,
    `:log info "MikroCore_VPN stopped and cleaned safely"`,
  ].join('\n');
}

// === 3. Starlink Quota Peak Saver (Universal v6 & v7 + Safe Undo) ===

export interface StarlinkQuotaConfig {
  osVersion: RouterOSVersion;
  lanInterface: string;
  lanSubnet: string;
  peakStartTime: string; // e.g. 19:00:00
  peakEndTime: string;   // e.g. 00:00:00
  bulkCapLimit: string;  // e.g. 2M/2M
}

export function buildStarlinkPeakSaverEnableCommand(cfg: StarlinkQuotaConfig): string {
  const lanSub = sanitizeCliToken(cfg.lanSubnet, '192.168.88.0/24');
  const bulkLimit = sanitizeCliToken(cfg.bulkCapLimit, '2M/2M');
  const startTime = sanitizeCliToken(cfg.peakStartTime, '19:00:00');
  const endTime = sanitizeCliToken(cfg.peakEndTime, '00:00:00');

  return [
    `# Shaban MikroCore | Starlink Peak Quota Saver (${cfg.osVersion.toUpperCase()})`,
    `/ip firewall mangle remove [find comment="MikroCore_StarlinkSaver"]`,
    `/queue simple remove [find comment="MikroCore_StarlinkSaver"]`,
    `/system scheduler remove [find comment="MikroCore_StarlinkSaver"]`,
    `/ip firewall mangle add chain=forward protocol=udp dst-port=3000-35000 action=mark-packet new-packet-mark=MikroCore_Starlink_Fast passthrough=no comment="MikroCore_StarlinkSaver"`,
    `/ip firewall mangle add chain=forward protocol=tcp dst-port=443,5222,5228 connection-bytes=0-2000000 action=mark-packet new-packet-mark=MikroCore_Starlink_Fast passthrough=no comment="MikroCore_StarlinkSaver"`,
    `/ip firewall mangle add chain=forward connection-bytes=15000000-0 action=mark-packet new-packet-mark=MikroCore_Starlink_Bulk passthrough=no comment="MikroCore_StarlinkSaver"`,
    `/queue simple add name="MikroCore_Starlink_Priority" target=${lanSub} packet-marks=MikroCore_Starlink_Fast max-limit=200M/200M priority=1/1 comment="MikroCore_StarlinkSaver"`,
    `/queue simple add name="MikroCore_Starlink_BulkCap" target=${lanSub} packet-marks=MikroCore_Starlink_Bulk max-limit=${bulkLimit} priority=8/8 comment="MikroCore_StarlinkSaver"`,
    `/system scheduler add name="MikroCore_StarlinkSaver_On" start-time=${startTime} interval=1d on-event="/queue simple enable [find name=\\"MikroCore_Starlink_BulkCap\\"]" comment="MikroCore_StarlinkSaver"`,
    `/system scheduler add name="MikroCore_StarlinkSaver_Off" start-time=${endTime} interval=1d on-event="/queue simple disable [find name=\\"MikroCore_Starlink_BulkCap\\"]" comment="MikroCore_StarlinkSaver"`,
    `:log info "MikroCore_StarlinkSaver active (${startTime} -> ${endTime}, bulk cap ${bulkLimit})"`,
  ].join('\n');
}

export function buildStarlinkPeakSaverDisableCommand(): string {
  return [
    `# Shaban MikroCore | Disable Starlink Peak Quota Saver`,
    `/system scheduler remove [find comment="MikroCore_StarlinkSaver"]`,
    `/queue simple remove [find comment="MikroCore_StarlinkSaver"]`,
    `/ip firewall mangle remove [find comment="MikroCore_StarlinkSaver"]`,
    `:log info "MikroCore_StarlinkSaver rules removed cleanly"`,
  ].join('\n');
}

// === 4. Smart Quota Guard & Auto Reset (Universal v6 & v7 + Safe Undo) ===

export interface QuotaGuardConfig {
  osVersion: RouterOSVersion;
  serviceType: 'hotspot' | 'pppoe';
  targetProfile: string;
  quotaGb: number;
  throttleRate: string; // e.g. 512k/512k
  resetCycle: 'daily' | 'monthly';
}

export function buildQuotaGuardEnableCommand(cfg: QuotaGuardConfig): string {
  const profile = sanitizeCliToken(cfg.targetProfile, 'default');
  const rate = sanitizeCliToken(cfg.throttleRate, '512k/512k');
  const quotaGb = Math.max(1, Math.min(5000, Math.round(cfg.quotaGb || 5)));
  const quotaBytes = quotaGb * 1073741824;

  const checkBody =
    cfg.serviceType === 'hotspot'
      ? `:foreach u in=[/ip hotspot user find profile="${profile}"] do={ :local b ([/ip hotspot user get $u bytes-in] + [/ip hotspot user get $u bytes-out]); :if ($b >= ${quotaBytes}) do={ :local un [/ip hotspot user get $u name]; :do { /ip hotspot user set $u profile="MikroCore_Quota_Throttle" comment="MikroCore_QuotaGuard_Limited" } on-error={}; :do { /ip hotspot active remove [find user=$un] } on-error={} } }`
      : `:foreach u in=[/ppp secret find profile="${profile}"] do={ :local un [/ppp secret get $u name]; :local qn ("<pppoe-" . $un . ">"); :do { :local qb [/queue simple get [find name=$qn] bytes]; :if ([:len $qb] > 0) do={ :do { /ppp secret set $u profile="MikroCore_Quota_Throttle" comment="MikroCore_QuotaGuard_Limited" } on-error={} } } on-error={} }`;

  const resetBody =
    cfg.serviceType === 'hotspot'
      ? `:do { /ip hotspot user reset-counters [find] } on-error={}; :foreach u in=[/ip hotspot user find comment="MikroCore_QuotaGuard_Limited"] do={ /ip hotspot user set $u profile="${profile}" comment="" }`
      : `:foreach u in=[/ppp secret find comment="MikroCore_QuotaGuard_Limited"] do={ /ppp secret set $u profile="${profile}" comment="" }`;

  const escapedCheck = checkBody.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\$/g, '\\$');
  const escapedReset = resetBody.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\$/g, '\\$');
  const resetInterval = cfg.resetCycle === 'monthly' ? '30d' : '1d';

  const profileLine =
    cfg.serviceType === 'hotspot'
      ? `:do { /ip hotspot user profile add name="MikroCore_Quota_Throttle" rate-limit="${rate}" } on-error={ /ip hotspot user profile set [find name="MikroCore_Quota_Throttle"] rate-limit="${rate}" }`
      : `:do { /ppp profile add name="MikroCore_Quota_Throttle" rate-limit="${rate}" comment="MikroCore_QuotaGuard" } on-error={ /ppp profile set [find name="MikroCore_Quota_Throttle"] rate-limit="${rate}" }`;

  return [
    `# Shaban MikroCore | Smart Quota Guard & Auto Reset (${cfg.osVersion.toUpperCase()})`,
    `/system scheduler remove [find comment="MikroCore_QuotaGuard"]`,
    `/system script remove [find comment="MikroCore_QuotaGuard"]`,
    profileLine,
    `/system script add name="MikroCore_QuotaGuard_Check" policy=read,write,test source="${escapedCheck}" comment="MikroCore_QuotaGuard"`,
    `/system script add name="MikroCore_QuotaGuard_Reset" policy=read,write,test source="${escapedReset}" comment="MikroCore_QuotaGuard"`,
    `/system scheduler add name="MikroCore_QuotaGuard_Watch" interval=5m start-time=startup on-event="/system script run MikroCore_QuotaGuard_Check" comment="MikroCore_QuotaGuard"`,
    `/system scheduler add name="MikroCore_QuotaGuard_Reset" interval=${resetInterval} start-time=00:00:00 on-event="/system script run MikroCore_QuotaGuard_Reset" comment="MikroCore_QuotaGuard"`,
    `:log info "MikroCore_QuotaGuard armed (${quotaGb}GB limit -> ${rate}, reset ${cfg.resetCycle})"`,
  ].join('\n');
}

export function buildQuotaGuardDisableCommand(): string {
  return [
    `# Shaban MikroCore | Disable Smart Quota Guard & Auto Reset`,
    `/system scheduler remove [find comment="MikroCore_QuotaGuard"]`,
    `/system script remove [find comment="MikroCore_QuotaGuard"]`,
    `:do { /ip hotspot user profile remove [find name="MikroCore_Quota_Throttle"] } on-error={}`,
    `:do { /ppp profile remove [find name="MikroCore_Quota_Throttle"] } on-error={}`,
    `:log info "MikroCore_QuotaGuard disabled safely"`,
  ].join('\n');
}

// === 5. Loop & Broadcast Storm Protection (Universal v6 & v7 + Safe Undo) ===

export function buildLoopProtectEnableCommand(bridgeName: string = 'bridge-LAN'): string {
  const bridge = sanitizeCliToken(bridgeName, 'bridge-LAN');
  return [
    `# Shaban MikroCore | Loop Protect & Broadcast Storm Guard`,
    `/interface ethernet set [find] loop-protect=on loop-protect-disable-time=5m loop-protect-send-interval=5s`,
    `/interface bridge filter remove [find comment="MikroCore_LoopProtect"]`,
    `:do { /interface bridge filter add chain=forward in-bridge="${bridge}" mac-protocol=arp limit=35/1s,5:packet action=accept comment="MikroCore_LoopProtect" } on-error={}`,
    `:do { /interface bridge filter add chain=forward in-bridge="${bridge}" packet-type=broadcast limit=60/1s,10:packet action=accept comment="MikroCore_LoopProtect" } on-error={}`,
    `:do { /interface bridge filter add chain=forward in-bridge="${bridge}" packet-type=broadcast action=drop comment="MikroCore_LoopProtect" } on-error={}`,
    `:log info "MikroCore_LoopProtect active across Ethernet ports & ${bridge}"`,
  ].join('\n');
}

export function buildLoopProtectDisableCommand(): string {
  return [
    `# Shaban MikroCore | Disable Loop Protect & Storm Filter`,
    `/interface ethernet set [find] loop-protect=default`,
    `/interface bridge filter remove [find comment="MikroCore_LoopProtect"]`,
    `:log info "MikroCore_LoopProtect disabled cleanly"`,
  ].join('\n');
}

// === 6. Emergency Maintenance Mode (Universal v6 & v7 + Safe Undo) ===

export interface MaintenanceConfig {
  osVersion: RouterOSVersion;
  exemptAdminIp?: string;
  proxyPort?: number;
}

export function buildMaintenanceEnableCommand(cfg: MaintenanceConfig): string {
  const port = Math.max(1024, Math.min(65535, Math.floor(cfg.proxyPort || 8080)));
  const exempt = cfg.exemptAdminIp ? sanitizeCliToken(cfg.exemptAdminIp, '') : '';
  const srcCond = exempt ? `src-address=!${exempt} ` : '';

  return [
    `# Shaban MikroCore | Emergency Maintenance Mode (${cfg.osVersion.toUpperCase()})`,
    `/ip firewall nat remove [find comment="MikroCore_Maintenance"]`,
    `/ip proxy set enabled=yes port=${port} cache-administrator="MikroCore_Maintenance"`,
    `/ip firewall nat add chain=dstnat ${srcCond}protocol=tcp dst-port=80 action=redirect to-ports=${port} place-before=0 comment="MikroCore_Maintenance"`,
    `:log warning "MikroCore_Maintenance mode ACTIVATED"`,
  ].join('\n');
}

export function buildMaintenanceDisableCommand(): string {
  return [
    `# Shaban MikroCore | End Maintenance Mode & Restore Service`,
    `/ip firewall nat remove [find comment="MikroCore_Maintenance"]`,
    `:do { /ip proxy set enabled=no } on-error={}`,
    `:log info "MikroCore_Maintenance mode ENDED - service restored"`,
  ].join('\n');
}

// === 7. Live NOC Additions: Dish Reboot & Bulk Account Migrator ===

export function buildRebootDishCommand(interfaceName: string, identity: string): string {
  const safeIf = sanitizeCliToken(interfaceName, 'ether1');
  const safeId = sanitizeCliToken(identity, 'Dish');
  return [
    `# Shaban MikroCore | Remote Dish Reboot / PoE Cycle (${safeId})`,
    `:do { /interface ethernet poe power-cycle [find name="${safeIf}"] duration=5s } on-error={ :do { /interface set [find name="${safeIf}"] disabled=yes; :delay 3s; /interface set [find name="${safeIf}"] disabled=no } on-error={} }`,
    `:log warning "MikroCore_DishReboot triggered on ${safeIf} (${safeId})"`,
  ].join('\n');
}

export function buildMigrateInjectedAccountsCommand(
  accounts: RouterInjectedAccount[],
  osVersion: RouterOSVersion
): string {
  const cleanAccounts = accounts.filter((a) => Boolean(a.name?.trim())).slice(0, 120);
  if (cleanAccounts.length === 0) {
    return `# No accounts available to migrate`;
  }
  const lines: string[] = [
    `# Shaban MikroCore | Bulk Account Migrator (${osVersion.toUpperCase()}) - ${cleanAccounts.length} accounts`,
  ];
  for (const acc of cleanAccounts) {
    const safeName = sanitizeCliToken(acc.name, 'user');
    const safeProf = sanitizeCliToken(acc.profile || 'default', 'default');
    const disabledStr = acc.disabled ? 'yes' : 'no';
    if (acc.type === 'pppoe') {
      lines.push(
        `:do { /ppp secret add name="${safeName}" password="${safeName}" profile="${safeProf}" service=pppoe disabled=${disabledStr} comment="MikroCore_Migrated" } on-error={}`
      );
    } else {
      lines.push(
        `:do { /ip hotspot user add name="${safeName}" password="${safeName}" profile="${safeProf}" disabled=${disabledStr} comment="MikroCore_Migrated" } on-error={}`
      );
    }
  }
  lines.push(`:log info "MikroCore_Migrated ${cleanAccounts.length} accounts to active router"`);
  return lines.join('\n');
}

// === 8. Cisco Enterprise Section B Extended CLI Generators ===

export interface CiscoRoutingExtendedConfig extends CiscoConfig {
  ospfEnableMd5Auth?: boolean;
  ospfMd5KeyId?: number;
  ospfMd5Secret?: string;
  ospfInterfaceName?: string;
  bgpPrefixListName?: string;
  bgpAllowedPrefix?: string;
}

export function generateCiscoRoutingEnterpriseCli(cfg: CiscoRoutingExtendedConfig): string {
  const lines: string[] = [
    `! =========================================================================`,
    `! Shaban MikroCore | Cisco IOS Dynamic Routing (OSPF Multi-Area & BGP)`,
    `! =========================================================================`,
    `configure terminal`,
    `ip routing`,
  ];

  if (cfg.routingMode === 'ospf' || cfg.routingMode === 'none') {
    const pid = Math.max(1, Math.min(65535, Number(cfg.ospfProcessId) || 1));
    const rid = sanitizeCliToken(cfg.ospfRouterId || '10.10.10.1', '10.10.10.1');
    const ospfIf = sanitizeCliToken(cfg.ospfInterfaceName || 'GigabitEthernet0/1', 'GigabitEthernet0/1');
    const md5KeyId = Math.max(1, Math.min(255, Number(cfg.ospfMd5KeyId) || 1));
    const md5Pass = (cfg.ospfMd5Secret || 'ShabanOSPF2026').replace(/[\r\n]/g, '');

    if (cfg.ospfEnableMd5Auth) {
      lines.push(
        `! --- OSPF Interface MD5 Authentication ---`,
        `interface ${ospfIf}`,
        ` ip ospf authentication message-digest`,
        ` ip ospf message-digest-key ${md5KeyId} md5 ${md5Pass}`,
        ` exit`
      );
    }

    lines.push(
      `! --- OSPF Multi-Area Process ${pid} ---`,
      `router ospf ${pid}`,
      ` router-id ${rid}`,
      ` auto-cost reference-bandwidth 10000`,
      ...(cfg.ospfEnableMd5Auth ? [` area 0 authentication message-digest`] : []),
      ...(cfg.ospfNetworks || '10.10.10.0 0.0.0.255 area 0')
        .split('\n')
        .map((n) => n.trim())
        .filter(Boolean)
        .map((n) => ` network ${n}`),
      ` passive-interface default`,
      ` no passive-interface ${ospfIf}`,
      ` exit`,
      `!`
    );
  }

  if (cfg.routingMode === 'bgp') {
    const asn = Math.max(1, Math.min(4294967295, Number(cfg.bgpAsn) || 65010));
    const remoteAsn = Math.max(1, Math.min(4294967295, Number(cfg.bgpRemoteAsn) || 65001));
    const rid = sanitizeCliToken(cfg.bgpRouterId || '10.10.10.1', '10.10.10.1');
    const peerIp = sanitizeCliToken(cfg.bgpNeighborIp || '172.16.0.1', '172.16.0.1');
    const plName = sanitizeCliToken(cfg.bgpPrefixListName || 'PL_MIKROCORE_OUT', 'PL_MIKROCORE_OUT');
    const allowedPrefix = sanitizeCliToken(cfg.bgpAllowedPrefix || '10.10.0.0/16 le 24', '10.10.0.0/16');
    const nets = (cfg.bgpNetworks || '10.10.10.0 mask 255.255.255.0')
      .split('\n')
      .map((n) => n.trim())
      .filter(Boolean);

    lines.push(
      `! --- BGP Prefix-List Filtering ---`,
      `ip prefix-list ${plName} seq 10 permit ${allowedPrefix}`,
      `ip prefix-list ${plName} seq 99 deny 0.0.0.0/0 le 32`,
      `! --- BGP Border Peering ---`,
      `router bgp ${asn}`,
      ` bgp router-id ${rid}`,
      ` bgp log-neighbor-changes`,
      ` neighbor ${peerIp} remote-as ${remoteAsn}`,
      ` neighbor ${peerIp} description Upstream_BGP_Peer`,
      ` address-family ipv4 unicast`,
      ...nets.map((net) => `  network ${net}`),
      `  neighbor ${peerIp} activate`,
      `  neighbor ${peerIp} prefix-list ${plName} out`,
      `  maximum-paths 4`,
      ` exit-address-family`,
      ` exit`,
      `!`
    );
  }

  if (cfg.routingMode === 'static' && cfg.defaultNextHop.trim()) {
    lines.push(
      `! --- Static Default Route ---`,
      `ip route 0.0.0.0 0.0.0.0 ${sanitizeCliToken(cfg.defaultNextHop, '192.168.1.1')}`,
      `!`
    );
  }

  lines.push(`end`, `write memory`);
  return lines.join('\n');
}

export interface CiscoAutoQosConfig {
  hostname: string;
  uplinkInterface: string;
  accessInterfaces: string;
  voipPriorityPercent: number;
  gamingBandwidthPercent: number;
  bulkPolicingMbps: number;
  enableAutoQosVoip: boolean;
}

export function generateCiscoAutoQosCli(cfg: CiscoAutoQosConfig): string {
  const host = sanitizeCliToken(cfg.hostname, 'Shaban-Core-SW1');
  const uplink = sanitizeCliToken(cfg.uplinkInterface, 'GigabitEthernet0/24');
  const accessIf = sanitizeCliToken(cfg.accessInterfaces, 'GigabitEthernet0/1-12');
  const voipPct = Math.max(5, Math.min(40, Math.round(cfg.voipPriorityPercent || 20)));
  const gamePct = Math.max(10, Math.min(60, Math.round(cfg.gamingBandwidthPercent || 35)));
  const bulkRateBps = Math.max(1, Math.min(1000, Math.round(cfg.bulkPolicingMbps || 20))) * 1_000_000;

  return [
    `! =========================================================================`,
    `! Shaban MikroCore | Cisco IOS Auto-QoS & UDP Gaming/VoIP Priority (${host})`,
    `! =========================================================================`,
    `configure terminal`,
    `mls qos`,
    `! --- Traffic Classification ACLs ---`,
    `ip access-list extended ACL_SHABAN_GAMING_UDP`,
    ` permit udp any any range 3000 35000`,
    ` permit udp any any eq 17500`,
    ` exit`,
    `ip access-list extended ACL_SHABAN_VOIP_RTP`,
    ` permit udp any any range 16384 32767`,
    ` permit tcp any any eq 5060`,
    ` exit`,
    `! --- Class Maps ---`,
    `class-map match-any CM_VOIP_REALTIME`,
    ` match dscp ef`,
    ` match access-group name ACL_SHABAN_VOIP_RTP`,
    ` exit`,
    `class-map match-any CM_GAMING_LOW_LATENCY`,
    ` match dscp cs4 af41`,
    ` match access-group name ACL_SHABAN_GAMING_UDP`,
    ` exit`,
    `! --- Policy Map (Low Latency Queue + Gaming Priority) ---`,
    `policy-map PM_SHABAN_ENTERPRISE_QOS`,
    ` class CM_VOIP_REALTIME`,
    `  priority percent ${voipPct}`,
    `  set dscp ef`,
    ` class CM_GAMING_LOW_LATENCY`,
    `  bandwidth percent ${gamePct}`,
    `  set dscp cs4`,
    ` class class-default`,
    `  fair-queue`,
    `  police ${bulkRateBps} 256000 exceed-action drop`,
    ` exit`,
    `! --- Apply Service Policy on Interfaces ---`,
    `interface ${uplink}`,
    ` description Uplink_QoS_Policy`,
    ...(cfg.enableAutoQosVoip ? [` auto qos voip trust`] : [` mls qos trust dscp`]),
    ` service-policy output PM_SHABAN_ENTERPRISE_QOS`,
    ` exit`,
    `interface range ${accessIf}`,
    ...(cfg.enableAutoQosVoip ? [` auto qos voip cisco-phone`] : [` mls qos trust cos`]),
    ` exit`,
    `end`,
    `write memory`,
  ].join('\n');
}

// === 9. Tenant-Isolated L2TP Client VPN (Router -> VPS 204.152.220.44) ===

export const VPN_VPS_SERVER_IP = '204.152.220.44';

export interface TenantVpnIdentity {
  cleanId: string;
  routerUser: string;
  clientUser: string;
}

export function deriveTenantVpnIdentity(tenantUuid: string): TenantVpnIdentity {
  const alnum = (tenantUuid || '').replace(/[^a-zA-Z0-9]/g, '');
  const cleanId = (alnum.slice(0, 12) || 'mikrocore001').toLowerCase();
  return {
    cleanId,
    routerUser: `rtr_${cleanId}`,
    clientUser: `usr_${cleanId}`,
  };
}

export function generateVpnPassword(length: number = 14): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const targetLen = Math.max(10, Math.min(24, Math.floor(length)));
  let out = '';
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(targetLen);
    globalThis.crypto.getRandomValues(bytes);
    for (let i = 0; i < targetLen; i++) {
      out += alphabet[bytes[i] % alphabet.length];
    }
    return out;
  }
  for (let i = 0; i < targetLen; i++) {
    out += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return out;
}

export interface TenantL2tpClientConfig {
  osVersion: RouterOSVersion;
  routerUser: string;
  vpnPass: string;
  serverIp?: string;
}

/**
 * Generates v6 & v7 compatible MikroTik L2TP client tunnel ("MikroCore-VPN")
 * connecting outward to VPS 204.152.220.44 without touching existing WAN gateways,
 * existing VPN tunnels, or RADIUS settings.
 */
export function buildTenantL2tpClientEnableCommand(cfg: TenantL2tpClientConfig): string {
  const user = sanitizeCliToken(cfg.routerUser, 'rtr_mikrocore001');
  const pass = (cfg.vpnPass || '').replace(/["\r\n\\$]/g, '') || 'MikroCoreVpn2026';
  const server = sanitizeCliToken(cfg.serverIp || VPN_VPS_SERVER_IP, VPN_VPS_SERVER_IP);
  const isV7 = cfg.osVersion === 'v7';

  return [
    `# Shaban MikroCore | Tenant-Isolated L2TP VPN Client (${cfg.osVersion.toUpperCase()})`,
    `:do { /interface l2tp-client remove [find comment="MikroCore_VPN"] } on-error={}`,
    `:do { /interface l2tp-client remove [find name="MikroCore-VPN"] } on-error={}`,
    `:do { /interface list member remove [find comment="MikroCore_VPN"] } on-error={}`,
    `:do { /ip firewall mangle remove [find comment="MikroCore_VPN"] } on-error={}`,
    `:do { /ip firewall nat remove [find comment="MikroCore_VPN"] } on-error={}`,
    `:do { /ip firewall filter remove [find comment="MikroCore_VPN"] } on-error={}`,
    `:do { /ip route remove [find comment="MikroCore_VPN"] } on-error={}`,
    ...(isV7
      ? [`:do { /routing table remove [find comment="MikroCore_VPN"] } on-error={}`]
      : []),
    `/interface l2tp-client add name="MikroCore-VPN" connect-to=${server} user="${user}" password="${pass}" add-default-route=no allow=mschap2 disabled=no comment="MikroCore_VPN"`,
    `:do { /interface list member add list=LAN interface=MikroCore-VPN comment="MikroCore_VPN" } on-error={}`,
    ...(isV7
      ? [
          `:do { /routing table add name="MikroCore_VPN_RT" fib comment="MikroCore_VPN" } on-error={}`,
          `:do { /ip route add dst-address=0.0.0.0/0 gateway="MikroCore-VPN" routing-table="MikroCore_VPN_RT" distance=1 comment="MikroCore_VPN" } on-error={}`,
        ]
      : [
          `:do { /ip route add dst-address=0.0.0.0/0 gateway="MikroCore-VPN" routing-mark="MikroCore_VPN_RT" distance=1 comment="MikroCore_VPN" } on-error={}`,
        ]),
    `:do { /ip firewall mangle add chain=forward protocol=tcp tcp-flags=syn tcp-mss=1361-65535 out-interface="MikroCore-VPN" action=change-mss new-mss=1360 passthrough=yes place-before=0 comment="MikroCore_VPN" } on-error={ /ip firewall mangle add chain=forward protocol=tcp tcp-flags=syn tcp-mss=1361-65535 out-interface="MikroCore-VPN" action=change-mss new-mss=1360 passthrough=yes comment="MikroCore_VPN" }`,
    `:do { /ip firewall mangle add chain=forward protocol=tcp tcp-flags=syn tcp-mss=1361-65535 in-interface="MikroCore-VPN" action=change-mss new-mss=1360 passthrough=yes place-before=0 comment="MikroCore_VPN" } on-error={ /ip firewall mangle add chain=forward protocol=tcp tcp-flags=syn tcp-mss=1361-65535 in-interface="MikroCore-VPN" action=change-mss new-mss=1360 passthrough=yes comment="MikroCore_VPN" }`,
    `:do { /ip firewall mangle add chain=output connection-mark="MikroCore_VPN_Conn" action=mark-routing new-routing-mark="MikroCore_VPN_RT" passthrough=no place-before=0 comment="MikroCore_VPN" } on-error={ /ip firewall mangle add chain=output connection-mark="MikroCore_VPN_Conn" action=mark-routing new-routing-mark="MikroCore_VPN_RT" passthrough=no comment="MikroCore_VPN" }`,
    `:do { /ip firewall mangle add chain=prerouting in-interface!="MikroCore-VPN" connection-mark="MikroCore_VPN_Conn" action=mark-routing new-routing-mark="MikroCore_VPN_RT" passthrough=no place-before=0 comment="MikroCore_VPN" } on-error={ /ip firewall mangle add chain=prerouting in-interface!="MikroCore-VPN" connection-mark="MikroCore_VPN_Conn" action=mark-routing new-routing-mark="MikroCore_VPN_RT" passthrough=no comment="MikroCore_VPN" }`,
    `:do { /ip firewall mangle add chain=prerouting in-interface="MikroCore-VPN" action=mark-connection new-connection-mark="MikroCore_VPN_Conn" passthrough=yes place-before=0 comment="MikroCore_VPN" } on-error={ /ip firewall mangle add chain=prerouting in-interface="MikroCore-VPN" action=mark-connection new-connection-mark="MikroCore_VPN_Conn" passthrough=yes comment="MikroCore_VPN" }`,
    `/ip firewall nat add chain=srcnat connection-mark="MikroCore_VPN_Conn" action=masquerade comment="MikroCore_VPN"`,
    `:do { /ip firewall filter add chain=forward connection-mark="MikroCore_VPN_Conn" action=accept place-before=0 comment="MikroCore_VPN" } on-error={ /ip firewall filter add chain=forward connection-mark="MikroCore_VPN_Conn" action=accept comment="MikroCore_VPN" }`,
    `:do { /ip firewall filter add chain=forward out-interface="MikroCore-VPN" action=accept place-before=0 comment="MikroCore_VPN" } on-error={ /ip firewall filter add chain=forward out-interface="MikroCore-VPN" action=accept comment="MikroCore_VPN" }`,
    `:do { /ip firewall filter add chain=forward in-interface="MikroCore-VPN" action=accept place-before=0 comment="MikroCore_VPN" } on-error={ /ip firewall filter add chain=forward in-interface="MikroCore-VPN" action=accept comment="MikroCore_VPN" }`,
    `:do { /ip firewall filter add chain=input in-interface="MikroCore-VPN" action=accept place-before=0 comment="MikroCore_VPN" } on-error={ /ip firewall filter add chain=input in-interface="MikroCore-VPN" action=accept comment="MikroCore_VPN" }`,
    `:do { :if ([/ip dhcp-server option find name="shaban-acs"] = "") do={/ip dhcp-server option add name="shaban-acs" code=43 value="0x011d687474703a2f2f3230342e3135322e3232302e34343a37353437"; /ip dhcp-server network set [find] dhcp-option=shaban-acs} } on-error={}`,
    `:log info "MikroCore_VPN client tunnel MikroCore-VPN enabled for ${user}"`,
  ].join('\n');
}

/**
 * Safely removes ONLY MikroCore_VPN resources without touching pre-existing tunnels or routes.
 */
export function buildTenantL2tpClientDisableCommand(): string {
  return [
    `# Shaban MikroCore | Safe Rollback L2TP VPN (MikroCore_VPN Only)`,
    `:do { /interface l2tp-client remove [find comment="MikroCore_VPN"] } on-error={}`,
    `:do { /interface l2tp-client remove [find name="MikroCore-VPN"] } on-error={}`,
    `:do { /interface list member remove [find comment="MikroCore_VPN"] } on-error={}`,
    `:do { /ip firewall nat remove [find comment="MikroCore_VPN"] } on-error={}`,
    `:do { /ip firewall mangle remove [find comment="MikroCore_VPN"] } on-error={}`,
    `:do { /ip firewall filter remove [find comment="MikroCore_VPN"] } on-error={}`,
    `:do { /ip route remove [find comment="MikroCore_VPN"] } on-error={}`,
    `:do { /routing table remove [find comment="MikroCore_VPN"] } on-error={}`,
    `:log info "MikroCore_VPN client tunnel and rules removed safely"`,
  ].join('\n');
}

// === 10. Ismaeil's Method Load Balancing (PCC + Auto-Failover, Tag: Ismaeil_LB) ===

export function buildIsmaeilLbEnableCommand(cfg: IsmaeilLbConfig): string {
  const isV7 = cfg.osVersion === 'v7';
  const lanBridge = sanitizeCliToken(cfg.lanBridge, 'bridge-LAN');
  const lanSubnet = sanitizeCliToken(cfg.lanSubnet || '192.168.88.0/24', '192.168.88.0/24');
  const activeWans = (cfg.wans || []).slice(0, cfg.wanCount === 3 ? 3 : 2);
  const wans =
    activeWans.length >= 2
      ? activeWans
      : [
          { id: 'wan1', label: 'WAN 1', interfaceName: 'ether1', gateway: '192.168.1.1', weight: 1 },
          { id: 'wan2', label: 'WAN 2', interfaceName: 'ether2', gateway: '192.168.2.1', weight: 1 },
        ];

  const streams: Array<{ wanIdx: number; ifName: string; gw: string }> = [];
  wans.forEach((wan, idx) => {
    const w = Math.max(1, Math.min(4, Math.floor(wan.weight || 1)));
    const ifName = sanitizeCliToken(wan.interfaceName, `ether${idx + 1}`);
    const gw = sanitizeCliToken(wan.gateway, `192.168.${idx + 1}.1`);
    for (let k = 0; k < w; k++) {
      streams.push({ wanIdx: idx, ifName, gw });
    }
  });

  const lines: string[] = [
    `# =========================================================================`,
    `# Shaban MikroCore | Ismaeil's Method PCC Load Balancing (${cfg.osVersion.toUpperCase()})`,
    `# Tag: Ismaeil_LB (Safe Apply & Clean Rollback)`,
    `# =========================================================================`,
    `:do { /ip firewall mangle remove [find comment="Ismaeil_LB"] } on-error={}`,
    `:do { /ip firewall nat remove [find comment="Ismaeil_LB"] } on-error={}`,
    `:do { /ip route remove [find comment="Ismaeil_LB"] } on-error={}`,
    `:do { /routing table remove [find comment="Ismaeil_LB"] } on-error={}`,
  ];

  if (isV7) {
    lines.push(`# 1. RouterOS v7 FIB Routing Tables`);
    wans.forEach((_, idx) => {
      lines.push(
        `:do { /routing table add name="Ismaeil_WAN${idx + 1}" fib comment="Ismaeil_LB" } on-error={}`
      );
    });
  } else {
    lines.push(`# 1. RouterOS v6 implicit routing-mark mode`);
  }

  lines.push(
    ``,
    `# 2. Local LAN Bypass & Gaming/VoIP Low-Ping Priority`,
    `/ip firewall mangle add chain=prerouting in-interface="${lanBridge}" src-address=${lanSubnet} dst-address=${lanSubnet} action=accept comment="Ismaeil_LB"`,
    `/ip firewall mangle add chain=prerouting in-interface="${lanBridge}" dst-address-type=local action=accept comment="Ismaeil_LB"`
  );

  if (cfg.prioritizeGamingVoip !== false) {
    lines.push(
      `/ip firewall mangle add chain=prerouting in-interface="${lanBridge}" protocol=udp dst-port=3000-35000,5060,3478-3481 action=mark-packet new-packet-mark="Ismaeil_Gaming_Prio" passthrough=yes comment="Ismaeil_LB"`
    );
  }

  lines.push(``, `# 3. Incoming WAN Connection Tracking`);
  wans.forEach((wan, idx) => {
    const ifName = sanitizeCliToken(wan.interfaceName, `ether${idx + 1}`);
    lines.push(
      `/ip firewall mangle add chain=prerouting in-interface="${ifName}" connection-mark=no-mark action=mark-connection new-connection-mark="Ismaeil_WAN${idx + 1}_conn" passthrough=yes comment="Ismaeil_LB"`
    );
  });

  lines.push(
    ``,
    `# 4. Sticky PCC Classifier (both-addresses-and-ports) across ${streams.length} streams`
  );
  streams.forEach((st, streamIdx) => {
    lines.push(
      `/ip firewall mangle add chain=prerouting in-interface="${lanBridge}" connection-mark=no-mark dst-address-type=!local per-connection-classifier=both-addresses-and-ports:${streams.length}/${streamIdx} action=mark-connection new-connection-mark="Ismaeil_WAN${st.wanIdx + 1}_conn" passthrough=yes comment="Ismaeil_LB"`
    );
  });

  lines.push(``, `# 5. Mark Routing & NAT Masquerade`);
  wans.forEach((wan, idx) => {
    const ifName = sanitizeCliToken(wan.interfaceName, `ether${idx + 1}`);
    lines.push(
      `/ip firewall mangle add chain=prerouting in-interface="${lanBridge}" connection-mark="Ismaeil_WAN${idx + 1}_conn" action=mark-routing new-routing-mark="Ismaeil_WAN${idx + 1}" passthrough=yes comment="Ismaeil_LB"`,
      `/ip firewall mangle add chain=output connection-mark="Ismaeil_WAN${idx + 1}_conn" action=mark-routing new-routing-mark="Ismaeil_WAN${idx + 1}" passthrough=yes comment="Ismaeil_LB"`,
      `/ip firewall nat add chain=srcnat out-interface="${ifName}" action=masquerade comment="Ismaeil_LB"`
    );
  });

  lines.push(``, `# 6. Auto-Failover Check-Gateway Routes (${cfg.osVersion.toUpperCase()})`);
  wans.forEach((wan, idx) => {
    const gw = sanitizeCliToken(wan.gateway, `192.168.${idx + 1}.1`);
    if (isV7) {
      lines.push(
        `/ip route add dst-address=0.0.0.0/0 gateway=${gw} routing-table="Ismaeil_WAN${idx + 1}" check-gateway=ping distance=1 comment="Ismaeil_LB"`,
        `/ip route add dst-address=0.0.0.0/0 gateway=${gw} check-gateway=ping distance=${idx + 1} comment="Ismaeil_LB"`
      );
    } else {
      lines.push(
        `/ip route add dst-address=0.0.0.0/0 gateway=${gw} routing-mark="Ismaeil_WAN${idx + 1}" check-gateway=ping distance=1 comment="Ismaeil_LB"`,
        `/ip route add dst-address=0.0.0.0/0 gateway=${gw} check-gateway=ping distance=${idx + 1} comment="Ismaeil_LB"`
      );
    }
  });

  lines.push(`:log info "Ismaeil_LB PCC Load Balancing applied across ${wans.length} WAN lines"`);
  return lines.join('\n');
}

export function buildIsmaeilLbDisableCommand(): string {
  return [
    `# Shaban MikroCore | Safe Rollback Ismaeil's Method Load Balancing (Ismaeil_LB Only)`,
    `:do { /ip firewall mangle remove [find comment="Ismaeil_LB"] } on-error={}`,
    `:do { /ip firewall nat remove [find comment="Ismaeil_LB"] } on-error={}`,
    `:do { /ip route remove [find comment="Ismaeil_LB"] } on-error={}`,
    `:do { /routing table remove [find comment="Ismaeil_LB"] } on-error={}`,
    `:log info "Ismaeil_LB rules and routes removed safely"`,
  ].join('\n');
}

// === 11. SpeedTest Pro Pure Math & Router Probe ===

export const SPEEDTEST_VPS_BASE_URL = 'http://204.152.220.44:8080';

export function computePingAndJitter(samplesMs: number[]): { pingMs: number; jitterMs: number } {
  const valid = samplesMs.filter((n) => Number.isFinite(n) && n >= 0);
  if (valid.length === 0) return { pingMs: 0, jitterMs: 0 };
  const sum = valid.reduce((acc, v) => acc + v, 0);
  const pingMs = Math.round((sum / valid.length) * 10) / 10;
  if (valid.length < 2) return { pingMs, jitterMs: 0 };
  let diffSum = 0;
  for (let i = 1; i < valid.length; i++) {
    diffSum += Math.abs(valid[i] - valid[i - 1]);
  }
  const jitterMs = Math.round((diffSum / (valid.length - 1)) * 10) / 10;
  return { pingMs, jitterMs };
}

export function calculateThroughputMbps(bytes: number, elapsedMs: number): number {
  if (!Number.isFinite(bytes) || bytes <= 0 || !Number.isFinite(elapsedMs) || elapsedMs <= 0) {
    return 0;
  }
  const bits = bytes * 8;
  const seconds = elapsedMs / 1000;
  const mbps = bits / seconds / 1_000_000;
  return Math.round(mbps * 100) / 100;
}

export function buildRouterSpeedProbeCommand(wanInterface: string): string {
  const safeIf = sanitizeCliToken(wanInterface, 'ether1');
  return [
    `# Shaban MikroCore | Router WAN SpeedTest Probe (${safeIf})`,
    `:do { /tool ping address=204.152.220.44 count=4 interface="${safeIf}" } on-error={ :do { /tool ping address=204.152.220.44 count=4 } on-error={} }`,
    `:do { /tool fetch url="${SPEEDTEST_VPS_BASE_URL}/download" mode=http output=none } on-error={}`,
  ].join('\n');
}

// === 12. App Version & Circular VPN Bridge Helpers ===

export const APP_VERSION = 'v2.0.3';

export function formatDurationHms(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return [hrs, mins, secs].map((n) => String(n).padStart(2, '0')).join(':');
}

export const WG_ENDPOINT = '204.152.220.44:51820';
export const WG_SERVER_PUBLIC_KEY = 'PCc4kmHhuN3geEvc3n9dQOPnF1+dvp+BP06kvYwOinI=';
export const WG_ALLOWED_IPS = '192.168.0.0/16, 10.0.0.0/8, 172.16.0.0/12';

function bytesToBase64(bytes: Uint8Array): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const triple = (b0 << 16) | (b1 << 8) | b2;
    out += chars[(triple >> 18) & 63];
    out += chars[(triple >> 12) & 63];
    out += i + 1 < bytes.length ? chars[(triple >> 6) & 63] : '=';
    out += i + 2 < bytes.length ? chars[triple & 63] : '=';
  }
  return out;
}

function base64ToBytes(b64: string): Uint8Array | null {
  const clean = (b64 || '').trim();
  if (!/^[A-Za-z0-9+/]{43}=$/.test(clean) && !/^[A-Za-z0-9+/]{42}==$/.test(clean) && !/^[A-Za-z0-9+/]{44}$/.test(clean)) {
    return null;
  }
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const out: number[] = [];
  for (let i = 0; i < clean.length; i += 4) {
    const c0 = chars.indexOf(clean[i]);
    const c1 = chars.indexOf(clean[i + 1]);
    const c2 = clean[i + 2] === '=' ? 0 : chars.indexOf(clean[i + 2]);
    const c3 = clean[i + 3] === '=' ? 0 : chars.indexOf(clean[i + 3]);
    if (c0 < 0 || c1 < 0 || c2 < 0 || c3 < 0) return null;
    const triple = (c0 << 18) | (c1 << 12) | (c2 << 6) | c3;
    out.push((triple >> 16) & 0xff);
    if (clean[i + 2] !== '=') out.push((triple >> 8) & 0xff);
    if (clean[i + 3] !== '=') out.push(triple & 0xff);
  }
  return out.length === 32 ? new Uint8Array(out) : null;
}

const X25519_P = (1n << 255n) - 19n;
const X25519_A24 = 121665n;

function modP(a: bigint): bigint {
  const r = a % X25519_P;
  return r >= 0n ? r : r + X25519_P;
}

function invP(a: bigint): bigint {
  // a^(p-2) mod p via binary exponentiation
  let base = modP(a);
  let exp = X25519_P - 2n;
  let res = 1n;
  while (exp > 0n) {
    if (exp & 1n) res = modP(res * base);
    base = modP(base * base);
    exp >>= 1n;
  }
  return res;
}

/**
 * Derives the Curve25519 WireGuard PublicKey (44-char Base64) from a 32-byte PrivateKey
 * per RFC 7748 X25519 basepoint=9 scalar multiplication.
 */
export function deriveWireGuardPublicKeyBase64(privateKeyBase64: string): string {
  const priv = base64ToBytes(privateKeyBase64);
  if (!priv) return '';

  const k = new Uint8Array(priv);
  k[0] &= 248;
  k[31] &= 127;
  k[31] |= 64;

  let scalar = 0n;
  for (let i = 31; i >= 0; i--) {
    scalar = (scalar << 8n) | BigInt(k[i]);
  }

  const u = 9n;
  let x1 = u;
  let x2 = 1n;
  let z2 = 0n;
  let x3 = u;
  let z3 = 1n;
  let swap = 0n;

  for (let t = 254n; t >= 0n; t--) {
    const kt = (scalar >> t) & 1n;
    swap ^= kt;
    if (swap === 1n) {
      [x2, x3] = [x3, x2];
      [z2, z3] = [z3, z2];
    }
    swap = kt;

    const A = modP(x2 + z2);
    const AA = modP(A * A);
    const B = modP(x2 - z2);
    const BB = modP(B * B);
    const E = modP(AA - BB);
    const C = modP(x3 + z3);
    const D = modP(x3 - z3);
    const DA = modP(D * A);
    const CB = modP(C * B);
    const sumDaCb = modP(DA + CB);
    const diffDaCb = modP(DA - CB);
    x3 = modP(sumDaCb * sumDaCb);
    z3 = modP(x1 * modP(diffDaCb * diffDaCb));
    x2 = modP(AA * BB);
    z2 = modP(E * modP(AA + modP(X25519_A24 * E)));
  }

  if (swap === 1n) {
    [x2, x3] = [x3, x2];
    [z2, z3] = [z3, z2];
  }

  const outNum = modP(x2 * invP(z2));
  const outBytes = new Uint8Array(32);
  let tmp = outNum;
  for (let i = 0; i < 32; i++) {
    outBytes[i] = Number(tmp & 0xffn);
    tmp >>= 8n;
  }
  return bytesToBase64(outBytes);
}

/**
 * Deterministically maps a tenant UUID into an isolated subnet octet (2..241)
 * matching `10.201.{subnet}.2/32` when no explicit `vpnSubnet` is assigned yet.
 */
export function deriveTenantWireGuardSubnet(tenantUuid: string): number {
  const { cleanId } = deriveTenantVpnIdentity(tenantUuid);
  let hash = 2166136261;
  for (let i = 0; i < cleanId.length; i++) {
    hash ^= cleanId.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return 2 + (hash % 240);
}

/**
 * Computes the tenant's 2..241 subnet from a sorted list of Firebase /users UIDs
 * to match the VPS WireGuard peer allocator, falling back to deterministic hash.
 */
export function deriveTenantSubnetFromSortedUids(
  tenantUuid: string,
  allUids: string[]
): number {
  const safeUid = sanitizeCliToken(tenantUuid, 'tenant');
  const sorted = Array.from(
    new Set(
      (allUids || [])
        .map((u) => (u || '').trim())
        .filter(Boolean)
    )
  ).sort((a, b) => a.localeCompare(b));

  const idx = sorted.findIndex((u) => u === safeUid || u === tenantUuid.trim());
  if (idx >= 0) {
    return 2 + (idx % 240);
  }
  return deriveTenantWireGuardSubnet(tenantUuid);
}

export function buildTenantWireGuardAddress(
  tenantUuid: string,
  customSubnetOctet?: number
): string {
  const octet =
    typeof customSubnetOctet === 'number' &&
    Number.isFinite(customSubnetOctet) &&
    customSubnetOctet >= 2 &&
    customSubnetOctet <= 241
      ? Math.floor(customSubnetOctet)
      : deriveTenantWireGuardSubnet(tenantUuid);
  return `10.201.${octet}.2/32`;
}

/**
 * Generates a Curve25519-clamped 32-byte WireGuard PrivateKey encoded as 44-char Base64.
 */
export function generateWireGuardPrivateKeyBase64(): string {
  const bytes = new Uint8Array(32);
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 32; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  bytes[0] &= 248;
  bytes[31] &= 127;
  bytes[31] |= 64;
  return bytesToBase64(bytes);
}

export interface WireGuardQuickConfigInput {
  privateKey: string;
  address: string;
  serverPublicKey?: string;
  endpoint?: string;
  allowedIps?: string;
  dns?: string;
}

export function buildWireGuardQuickConfig(cfg: WireGuardQuickConfigInput): string {
  const priv = (cfg.privateKey || '').trim() || '<TENANT_PRIVATE_KEY>';
  const addr = (cfg.address || '').trim() || '10.201.1.2/32';
  const srvPub = (cfg.serverPublicKey || '').trim() || WG_SERVER_PUBLIC_KEY;
  const endpoint = (cfg.endpoint || '').trim() || WG_ENDPOINT;
  const allowed = (cfg.allowedIps || '').trim() || WG_ALLOWED_IPS;
  const dns = (cfg.dns || '').trim() || '1.1.1.1';

  return [
    '[Interface]',
    `PrivateKey = ${priv}`,
    `Address = ${addr}`,
    `DNS = ${dns}`,
    '',
    '[Peer]',
    `PublicKey = ${srvPub}`,
    `Endpoint = ${endpoint}`,
    `AllowedIPs = ${allowed}`,
    'PersistentKeepalive = 25',
  ].join('\n');
}

export interface NativeVpnBridgeLike {
  AndroidVpnBridge?: {
    connectL2tp?: (server: string, user: string, pass: string) => void;
    disconnectL2tp?: () => void;
  };
  Capacitor?: {
    isNativePlatform?: () => boolean;
    getPlatform?: () => string;
    Plugins?: {
      WireGuardVpn?: {
        connect?: (opts: {
          privateKey?: string;
          address: string;
          serverPublicKey: string;
          endpoint: string;
          allowedIps: string;
          dns?: string;
        }) => Promise<unknown>;
        disconnect?: () => Promise<unknown>;
      };
      VpnBridge?: {
        connect?: (opts: { server: string; username: string; password: string }) => Promise<void>;
        disconnect?: () => Promise<void>;
      };
    };
  };
}

export function detectNativeVpnBridge(
  win: NativeVpnBridgeLike | undefined
): 'capacitor_wireguard' | 'android_bridge' | 'capacitor_plugin' | 'web' {
  if (!win) return 'web';
  if (win.Capacitor?.isNativePlatform?.() === true && win.Capacitor?.getPlatform?.() === 'android') {
    return 'capacitor_wireguard';
  }
  if (typeof win.AndroidVpnBridge?.connectL2tp === 'function') return 'android_bridge';
  if (
    win.Capacitor?.isNativePlatform?.() !== false &&
    typeof win.Capacitor?.Plugins?.VpnBridge?.connect === 'function'
  ) {
    return 'capacitor_plugin';
  }
  return 'web';
}


