import { sanitizeCliToken } from '../utils/security';

export const SHABAN_CENTRAL_SERVER_IP = '204.152.220.44';
export const SHABAN_DEFAULT_RADIUS_SECRET = 'ShabanRadius2026';
export const SHABAN_TR069_ACS_URL = 'http://204.152.220.44:7547';

export interface UbiquitiEdgeConfig {
  hostname: string;
  wan1Interface: string;
  wan1Gateway: string;
  wan2Interface: string;
  wan2Gateway: string;
  enableMultiWan: boolean;
  lanInterface: string;
  lanCidr: string;
  dhcpStart: string;
  dhcpEnd: string;
  enableRadius: boolean;
  radiusSecret: string;
  enableTr069Option43: boolean;
}

export function generateUbiquitiEdgeCli(cfg: UbiquitiEdgeConfig): string {
  const host = sanitizeCliToken(cfg.hostname, 'Shaban-EdgeRouter');
  const w1 = sanitizeCliToken(cfg.wan1Interface, 'eth0');
  const w2 = sanitizeCliToken(cfg.wan2Interface, 'eth1');
  const lan = sanitizeCliToken(cfg.lanInterface, 'eth2');
  const gw1 = sanitizeCliToken(cfg.wan1Gateway, '192.168.100.1');
  const gw2 = sanitizeCliToken(cfg.wan2Gateway, '192.168.200.1');
  const secret = sanitizeCliToken(cfg.radiusSecret, SHABAN_DEFAULT_RADIUS_SECRET);
  const [lanBase] = (cfg.lanCidr || '192.168.50.1/24').split('/');
  const netPrefix = lanBase.split('.').slice(0, 3).join('.');

  const lines: string[] = [
    `# Shaban MikroCore — Ubiquiti EdgeOS Zero-to-Hero Config`,
    `configure`,
    `set system host-name ${host}`,
    `set interfaces ethernet ${w1} address dhcp`,
    `set interfaces ethernet ${w1} description "WAN1-Primary"`,
    ...(cfg.enableMultiWan
      ? [
          `set interfaces ethernet ${w2} address dhcp`,
          `set interfaces ethernet ${w2} description "WAN2-Bonding"`,
        ]
      : []),
    `set interfaces ethernet ${lan} address ${sanitizeCliToken(cfg.lanCidr, '192.168.50.1/24')}`,
    `set interfaces ethernet ${lan} description "LAN-Clients"`,
    `set service nat rule 5010 description "NAT-WAN1"`,
    `set service nat rule 5010 outbound-interface ${w1}`,
    `set service nat rule 5010 type masquerade`,
    ...(cfg.enableMultiWan
      ? [
          `set service nat rule 5011 description "NAT-WAN2"`,
          `set service nat rule 5011 outbound-interface ${w2}`,
          `set service nat rule 5011 type masquerade`,
          `set load-balance group SHABAN_LB interface ${w1} route-test initial-delay 10`,
          `set load-balance group SHABAN_LB interface ${w1} weight 50`,
          `set load-balance group SHABAN_LB interface ${w2} route-test initial-delay 10`,
          `set load-balance group SHABAN_LB interface ${w2} weight 50`,
          `set firewall modify balance rule 10 action modify`,
          `set firewall modify balance rule 10 modify lb-group SHABAN_LB`,
          `set interfaces ethernet ${lan} firewall in modify balance`,
          `set protocols static route 0.0.0.0/0 next-hop ${gw1}`,
          `set protocols static route 0.0.0.0/0 next-hop ${gw2}`,
        ]
      : [`set system gateway-address ${gw1}`]),
    `set service dhcp-server shared-network-name LAN subnet ${netPrefix}.0/24 default-router ${lanBase}`,
    `set service dhcp-server shared-network-name LAN subnet ${netPrefix}.0/24 dns-server 1.1.1.1`,
    `set service dhcp-server shared-network-name LAN subnet ${netPrefix}.0/24 start ${sanitizeCliToken(
      cfg.dhcpStart,
      `${netPrefix}.10`
    )} stop ${sanitizeCliToken(cfg.dhcpEnd, `${netPrefix}.250`)}`,
    ...(cfg.enableTr069Option43
      ? [
          `set service dhcp-server global-parameters "option tr069-acs code 43 = string;"`,
          `set service dhcp-server shared-network-name LAN subnet ${netPrefix}.0/24 subnet-parameters "option tr069-acs 01:1d:68:74:74:70:3a:2f:2f:32:30:34:2e:31:35:32:2e:32:32:30:2e:34:34:3a:37:35:34:37;"`,
        ]
      : []),
    ...(cfg.enableRadius
      ? [
          `set service pppoe-server authentication mode radius`,
          `set service pppoe-server authentication radius-server ${SHABAN_CENTRAL_SERVER_IP} key "${secret}"`,
          `set service pppoe-server authentication radius-server ${SHABAN_CENTRAL_SERVER_IP} port 1812`,
          `set service pppoe-server mtu 1492`,
        ]
      : []),
    `commit`,
    `save`,
  ];

  return lines.join('\n');
}

export function generateUbiquitiAirMaxConfig(params: {
  deviceName: string;
  mode: 'ap_ptp' | 'station_ptp';
  ssid: string;
  wpaKey: string;
  freqMhz: number;
  channelWidthMhz: number;
  mgmtIp: string;
}): string {
  const ssid = sanitizeCliToken(params.ssid, 'Shaban-PtP-Backhaul');
  const ip = sanitizeCliToken(params.mgmtIp, '10.20.0.11');
  return [
    `# Ubiquiti airOS 8 / AirMAX AC Bridge Profile (${params.mode.toUpperCase()})`,
    `# Device: ${sanitizeCliToken(params.deviceName, 'Rocket5AC-Link')}`,
    `wireless.1.status=enabled`,
    `wireless.1.ssid=${ssid}`,
    `wireless.1.mode=${params.mode === 'ap_ptp' ? 'ap-ptp' : 'sta-ptp'}`,
    `wireless.1.wds.status=enabled`,
    `wireless.1.chanbw=${params.channelWidthMhz}`,
    `radio.1.freq=${params.freqMhz}`,
    `wpasupplicant.profile.1.network.1.psk=${sanitizeCliToken(params.wpaKey, 'ShabanAirMax2026')}`,
    `netconf.1.ip=${ip}`,
    `netconf.1.netmask=255.255.255.0`,
    `bridge.1.status=enabled`,
    `# TR-069 Cloud ACS Enrollment (http://204.152.220.44:7547)`,
    `cwmp.status=enabled`,
    `cwmp.acs.url=${SHABAN_TR069_ACS_URL}`,
  ].join('\n');
}

export interface PfSenseConfig {
  variant: 'pfsense' | 'opnsense';
  hostname: string;
  wan1If: string;
  wan1Gateway: string;
  wan2If: string;
  wan2Gateway: string;
  lanIf: string;
  lanIp: string;
  enableMultiWan: boolean;
  enableCaptiveRadius: boolean;
  radiusSecret: string;
  enableL2tpVpn: boolean;
}

export function generatePfSenseCliConfig(cfg: PfSenseConfig): string {
  const host = sanitizeCliToken(cfg.hostname, 'shaban-fw');
  const w1 = sanitizeCliToken(cfg.wan1If, 'igb0');
  const w2 = sanitizeCliToken(cfg.wan2If, 'igb1');
  const lan = sanitizeCliToken(cfg.lanIf, 'igb2');
  const gw1 = sanitizeCliToken(cfg.wan1Gateway, '192.168.100.1');
  const gw2 = sanitizeCliToken(cfg.wan2Gateway, '192.168.200.1');
  const lanIp = sanitizeCliToken(cfg.lanIp, '192.168.10.1/24');
  const secret = sanitizeCliToken(cfg.radiusSecret, SHABAN_DEFAULT_RADIUS_SECRET);

  return [
    `# Shaban MikroCore — ${cfg.variant.toUpperCase()} Production Config & CLI`,
    `# Hostname: ${host} | Central RADIUS & VPN: ${SHABAN_CENTRAL_SERVER_IP}`,
    ``,
    `# 1) Interface & Gateway Assignment`,
    `ifconfig ${w1} inet up`,
    ...(cfg.enableMultiWan ? [`ifconfig ${w2} inet up`] : []),
    `ifconfig ${lan} inet ${lanIp}`,
    `route add default ${gw1}`,
    ``,
    `# 2) PF Outbound NAT & Multi-WAN Gateway Group (pf.conf)`,
    `nat on ${w1} from ${lanIp} to any -> (${w1})`,
    ...(cfg.enableMultiWan
      ? [
          `nat on ${w2} from ${lanIp} to any -> (${w2})`,
          `pass in quick on ${lan} route-to { (${w1} ${gw1}), (${w2} ${gw2}) } round-robin inet from ${lanIp} to any keep state`,
        ]
      : [`pass in quick on ${lan} inet from ${lanIp} to any keep state`]),
    ``,
    ...(cfg.enableCaptiveRadius
      ? [
          `# 3) Cloud RADIUS Integration (Shaban MikroCore VPS)`,
          `# GUI: Services -> Captive Portal / FreeRADIUS NAS`,
          `RADIUS_SERVER="${SHABAN_CENTRAL_SERVER_IP}"`,
          `RADIUS_AUTH_PORT=1812`,
          `RADIUS_ACCT_PORT=1813`,
          `RADIUS_COA_PORT=3799`,
          `RADIUS_SECRET="${secret}"`,
          ``,
        ]
      : []),
    ...(cfg.enableL2tpVpn
      ? [
          `# 4) Cloud NOC & TR-069 Management Route`,
          `# ACS URL: ${SHABAN_TR069_ACS_URL} (DHCP Option 43 Ready)`,
          `pass out quick on ${w1} proto { tcp udp } from any to ${SHABAN_CENTRAL_SERVER_IP} port { 1701, 1812, 1813, 3799, 7547 }`,
        ]
      : []),
    `pfctl -f /tmp/rules.debug && pfctl -sr`,
  ].join('\n');
}

export interface HuaweiZteConfig {
  vendor: 'huawei_olt' | 'zte_olt' | 'huawei_bras';
  slotPort: string;
  vlanId: number;
  dbaMaxMbps: number;
  ontSn: string;
  radiusSecret: string;
  pppoePoolCidr: string;
}

export function generateHuaweiZteConfig(cfg: HuaweiZteConfig): string {
  const port = sanitizeCliToken(cfg.slotPort, '0/1/0');
  const ontSn = sanitizeCliToken(cfg.ontSn, '485754431234ABCD');
  const secret = sanitizeCliToken(cfg.radiusSecret, SHABAN_DEFAULT_RADIUS_SECRET);
  const parts = port.split('/');
  const frameSlot = parts.length >= 2 ? `${parts[0]}/${parts[1]}` : '0/1';
  const ponIdx = parts[2] || '0';

  if (cfg.vendor === 'zte_olt') {
    return [
      `! Shaban MikroCore — ZTE C320/C600 GPON OLT Zero-to-Hero`,
      `configure terminal`,
      `vlan ${cfg.vlanId}`,
      `  name SHABAN_FTTH_${cfg.vlanId}`,
      `exit`,
      `gpon`,
      `  profile tcont SHABAN_DBA_${cfg.dbaMaxMbps}M type 4 maximum ${cfg.dbaMaxMbps * 1024}`,
      `  profile traffic SHABAN_TRAFFIC_${cfg.dbaMaxMbps}M sir ${cfg.dbaMaxMbps * 1024} pir ${cfg.dbaMaxMbps * 1024}`,
      `exit`,
      `interface gpon-olt_${port}`,
      `  onu 1 type ZTE-F660 sn ${ontSn}`,
      `exit`,
      `interface gpon-onu_${port}:1`,
      `  tcont 1 name TCONT1 profile SHABAN_DBA_${cfg.dbaMaxMbps}M`,
      `  gemport 1 name GEM1 tcont 1`,
      `  service-port 1 vport 1 user-vlan ${cfg.vlanId} vlan ${cfg.vlanId}`,
      `exit`,
      `pon-onu-mng gpon-onu_${port}:1`,
      `  service HSI gemport 1 vlan ${cfg.vlanId}`,
      `  tr069-mgmt 1 state unlock acs ${SHABAN_TR069_ACS_URL}`,
      `exit`,
      `show gpon onu state gpon-olt_${port}`,
    ].join('\n');
  }

  if (cfg.vendor === 'huawei_bras') {
    return [
      `# Shaban MikroCore — Huawei NE40E/ME60 BRAS + Cloud RADIUS`,
      `sysname Shaban-BRAS-Core`,
      `radius-server template shaban_radius`,
      ` radius-server authentication ${SHABAN_CENTRAL_SERVER_IP} 1812`,
      ` radius-server accounting ${SHABAN_CENTRAL_SERVER_IP} 1813`,
      ` radius-server shared-key cipher ${secret}`,
      ` radius-attribute nas-ip ${SHABAN_CENTRAL_SERVER_IP}`,
      `quit`,
      `radius-server authorization ${SHABAN_CENTRAL_SERVER_IP} shared-key cipher ${secret}`,
      `ip pool shaban_pppoe_pool bas local`,
      ` gateway ${sanitizeCliToken(cfg.pppoePoolCidr, '10.60.0.1/16')}`,
      `quit`,
      `aaa`,
      ` authentication-scheme shaban_auth`,
      `  authentication-mode radius`,
      ` accounting-scheme shaban_acct`,
      `  accounting-mode radius`,
      `  accounting realtime 5`,
      ` domain shaban.isp`,
      `  authentication-scheme shaban_auth`,
      `  accounting-scheme shaban_acct`,
      `  radius-server shaban_radius`,
      `  ip-pool shaban_pppoe_pool`,
      `quit`,
      `interface GigabitEthernet0/1/0.${cfg.vlanId}`,
      ` user-vlan ${cfg.vlanId}`,
      ` bas`,
      `  access-type layer2-subscriber default-domain authentication shaban.isp`,
      `  authentication-method ppp`,
      `quit`,
    ].join('\n');
  }

  return [
    `# Shaban MikroCore — Huawei MA5608T / MA5800 GPON OLT Config`,
    `enable`,
    `config`,
    `vlan ${cfg.vlanId} smart`,
    `port vlan ${cfg.vlanId} 0/2 0`,
    `dba-profile add profile-id 20 profile-name "SHABAN_DBA_${cfg.dbaMaxMbps}M" type4 max ${cfg.dbaMaxMbps * 1024}`,
    `ont-lineprofile gpon profile-id 20 profile-name "SHABAN_LINE"`,
    `  tcont 1 dba-profile-id 20`,
    `  gem add 1 eth tcont 1`,
    `  gem mapping 1 0 vlan ${cfg.vlanId}`,
    `  commit`,
    `  quit`,
    `ont-srvprofile gpon profile-id 20 profile-name "SHABAN_SRV"`,
    `  ont-port pots adaptive eth adaptive`,
    `  port vlan eth 1 translation ${cfg.vlanId} user-vlan ${cfg.vlanId}`,
    `  commit`,
    `  quit`,
    `interface gpon ${frameSlot}`,
    `  ont add ${ponIdx} sn-auth ${ontSn} omci ont-lineprofile-id 20 ont-srvprofile-id 20 desc "Shaban-Client"`,
    `  ont tr069-server-profile ${ponIdx} 0 profile-id 1`,
    `  quit`,
    `tr069-server-profile add profile-id 1 profile-name "SHABAN_ACS" url "${SHABAN_TR069_ACS_URL}"`,
    `service-port vlan ${cfg.vlanId} gpon ${port} ont 0 gemport 1 multi-service user-vlan ${cfg.vlanId} tag-transform translate`,
    `display ont info ${ponIdx} all`,
  ].join('\n');
}
