import assert from 'node:assert/strict';
import test from 'node:test';
import {
  APP_VERSION,
  WG_ALLOWED_IPS,
  WG_ENDPOINT,
  WG_SERVER_PUBLIC_KEY,
  analyzeRouterPublicInfo,
  buildFetchPublicIpCommand,
  buildIsmaeilLbDisableCommand,
  buildIsmaeilLbEnableCommand,
  buildL2tpVpnDisableCommand,
  buildL2tpVpnEnableCommand,
  buildTenantWireGuardAddress,
  buildWireGuardQuickConfig,
  deriveTenantSubnetFromSortedUids,
  deriveTenantWireGuardSubnet,
  deriveWireGuardPublicKeyBase64,
  detectNativeVpnBridge,
  formatDurationHms,
  buildLoopProtectDisableCommand,
  buildLoopProtectEnableCommand,
  buildMaintenanceDisableCommand,
  buildMaintenanceEnableCommand,
  buildMigrateInjectedAccountsCommand,
  buildQuotaGuardDisableCommand,
  buildQuotaGuardEnableCommand,
  buildRebootDishCommand,
  buildRouterSpeedProbeCommand,
  buildStarlinkPeakSaverDisableCommand,
  buildStarlinkPeakSaverEnableCommand,
  buildTenantL2tpClientDisableCommand,
  buildTenantL2tpClientDisableSteps,
  buildTenantL2tpClientEnableCommand,
  buildTenantL2tpClientSteps,
  calculateThroughputMbps,
  classifyPublicIpStatus,
  computePingAndJitter,
  deriveTenantVpnIdentity,
  generateCiscoAutoQosCli,
  generateCiscoRoutingEnterpriseCli,
  generateVpnPassword,
  generateWireGuardPrivateKeyBase64,
  isPublicRoutableIpv4,
  normalizeRouterPublicInfo,
  resolvePrimaryWinboxVpnHost,
} from './enterpriseToolsEngine';

test('isPublicRoutableIpv4 and classifyPublicIpStatus exclude RFC1918, CGNAT, loopback, link-local, and zero IPs', () => {
  assert.equal(isPublicRoutableIpv4('10.0.0.1'), false);
  assert.equal(isPublicRoutableIpv4('172.16.5.1'), false);
  assert.equal(isPublicRoutableIpv4('172.31.255.1'), false);
  assert.equal(isPublicRoutableIpv4('172.32.0.1'), true);
  assert.equal(isPublicRoutableIpv4('192.168.88.1'), false);
  assert.equal(isPublicRoutableIpv4('100.64.0.1'), false);
  assert.equal(isPublicRoutableIpv4('100.127.255.254'), false);
  assert.equal(isPublicRoutableIpv4('100.128.0.1'), true);
  assert.equal(isPublicRoutableIpv4('127.0.0.1'), false);
  assert.equal(isPublicRoutableIpv4('169.254.1.10'), false);
  assert.equal(isPublicRoutableIpv4('0.0.0.0'), false);
  assert.equal(isPublicRoutableIpv4('185.44.120.77'), true);

  const starlink = classifyPublicIpStatus('100.84.192.45');
  assert.equal(starlink.classification, 'cgnat_starlink');
  assert.equal(starlink.isDirectPublic, false);

  const priv = classifyPublicIpStatus('192.168.88.10');
  assert.equal(priv.classification, 'private_lan');
  assert.equal(priv.isDirectPublic, false);

  const pub = classifyPublicIpStatus('185.44.120.77');
  assert.equal(pub.classification, 'direct_public');
  assert.equal(pub.isDirectPublic, true);
});

test('buildFetchPublicIpCommand fetches BOTH Direct Interface Public IP (/ip address) and Cloud Exit IP/DDNS', () => {
  const cmd = buildFetchPublicIpCommand('tenant-123', 'router-1');
  assert.match(cmd, /\/ip cloud set ddns-enabled=yes/);
  assert.match(cmd, /\/ip cloud force-update/);
  assert.match(cmd, /\/ip address find disabled=no/);
  assert.match(cmd, /\$o1 != 10/);
  assert.match(cmd, /\$o1 = 100 && \$o2 >= 64 && \$o2 <= 127/);
  assert.match(cmd, /\$o1 = 172 && \$o2 >= 16 && \$o2 <= 31/);
  assert.match(cmd, /\$o1 = 192 && \$o2 = 168/);
  assert.match(cmd, /"directIp\\":/);
  assert.match(cmd, /"directInterface\\":/);
  assert.match(cmd, /"cloudExitIp\\":/);
  assert.match(cmd, /:local primaryIp \$directIp/);
  assert.match(cmd, /routers\/tenant-123\/router-1\/public_info\.json/);
  assert.match(cmd, /http-method=put/);
});

test('analyzeRouterPublicInfo, normalizeRouterPublicInfo, and resolvePrimaryWinboxVpnHost prioritize Direct Interface IP over Starlink/CGNAT Cloud Exit', () => {
  const multiWan = analyzeRouterPublicInfo({
    publicIp: '185.44.120.77',
    directIp: '185.44.120.77',
    directInterface: 'ether2-PublicWAN',
    cloudExitIp: '100.84.192.45',
    cloudDns: 'abc123.sn.mynetname.net',
  });
  assert.equal(multiWan.primaryIp, '185.44.120.77');
  assert.equal(multiWan.isDirectPublic, true);
  assert.equal(multiWan.hasDirectInterfaceIp, true);
  assert.equal(multiWan.hasMultiWanHybrid, true);
  assert.equal(multiWan.cloudExitIp, '100.84.192.45');

  // Even if legacy cached publicIp held CGNAT IP, directIp must elevate to primary
  const normalized = normalizeRouterPublicInfo({
    publicIp: '100.84.192.45',
    directIp: '185.44.120.77',
    directInterface: 'ether2-PublicWAN',
    cloudExitIp: '100.84.192.45',
    cloudDns: 'abc123.sn.mynetname.net',
  });
  assert.equal(normalized?.publicIp, '185.44.120.77');
  assert.equal(resolvePrimaryWinboxVpnHost(normalized, '192.168.88.1'), '185.44.120.77');

  // When no directIp exists (pure Starlink CGNAT), fall back to cloudDns then cloudExitIp
  const pureStarlink = normalizeRouterPublicInfo({
    publicIp: '100.84.192.45',
    cloudExitIp: '100.84.192.45',
    cloudDns: 'starlink1.sn.mynetname.net',
  });
  assert.equal(resolvePrimaryWinboxVpnHost(pureStarlink, '192.168.88.1'), 'starlink1.sn.mynetname.net');
});

test('L2TP VPN enable and disable commands use MikroCore_VPN tag and universal v6/v7 syntax', () => {
  for (const osVersion of ['v6', 'v7'] as const) {
    const enable = buildL2tpVpnEnableCommand({
      osVersion,
      username: 'admin-vpn',
      password: 'Shaban@2026',
      ipsecSecret: '12345678',
      dishesSubnet: '192.168.1.0/24',
    });
    assert.match(enable, /\/interface l2tp-server server set enabled=yes use-ipsec=yes ipsec-secret="12345678"/);
    assert.match(enable, /comment="MikroCore_VPN"/);
    assert.match(enable, /dst-address=192\.168\.1\.0\/24 action=masquerade/);
  }
  const disable = buildL2tpVpnDisableCommand();
  assert.match(disable, /\/interface l2tp-server server set enabled=no/);
  assert.match(disable, /remove \[find comment="MikroCore_VPN"\]/);
});

test('Starlink Peak Quota Saver enables scheduled bulk cap + gaming fast-path and undoes cleanly', () => {
  const enable = buildStarlinkPeakSaverEnableCommand({
    osVersion: 'v6',
    lanInterface: 'bridge-LAN',
    lanSubnet: '192.168.88.0/24',
    peakStartTime: '19:00:00',
    peakEndTime: '00:00:00',
    bulkCapLimit: '2M/2M',
  });
  assert.match(enable, /comment="MikroCore_StarlinkSaver"/);
  assert.match(enable, /max-limit=2M\/2M/);
  assert.match(enable, /start-time=19:00:00/);

  const disable = buildStarlinkPeakSaverDisableCommand();
  assert.match(disable, /\/system scheduler remove \[find comment="MikroCore_StarlinkSaver"\]/);
  assert.match(disable, /\/queue simple remove \[find comment="MikroCore_StarlinkSaver"\]/);
  assert.match(disable, /\/ip firewall mangle remove \[find comment="MikroCore_StarlinkSaver"\]/);
});

test('Smart Quota Guard throttles exceeded users cleanly and schedules reset without disconnection', () => {
  const enable = buildQuotaGuardEnableCommand({
    osVersion: 'v7',
    serviceType: 'hotspot',
    targetProfile: 'Home-8M',
    quotaGb: 10,
    throttleRate: '512k/512k',
    resetCycle: 'daily',
  });
  assert.match(enable, /MikroCore_Quota_Throttle/);
  assert.match(enable, /rate-limit="512k\/512k"/);
  assert.match(enable, /comment="MikroCore_QuotaGuard"/);
  assert.match(enable, /start-time=00:00:00/);

  const disable = buildQuotaGuardDisableCommand();
  assert.match(disable, /remove \[find comment="MikroCore_QuotaGuard"\]/);
});

test('Loop Protect, Maintenance Mode, Dish Reboot, and Account Migrator generate valid tagged commands', () => {
  const loopOn = buildLoopProtectEnableCommand('bridge-LAN');
  assert.match(loopOn, /loop-protect=on/);
  assert.match(loopOn, /comment="MikroCore_LoopProtect"/);
  assert.match(buildLoopProtectDisableCommand(), /loop-protect=default/);

  const maintOn = buildMaintenanceEnableCommand({ osVersion: 'v7', exemptAdminIp: '192.168.88.2', proxyPort: 8080 });
  assert.match(maintOn, /src-address=!192\.168\.88\.2/);
  assert.match(maintOn, /comment="MikroCore_Maintenance"/);
  assert.match(buildMaintenanceDisableCommand(), /remove \[find comment="MikroCore_Maintenance"\]/);

  const rebootDish = buildRebootDishCommand('ether3-Towers', 'Sector-North');
  assert.match(rebootDish, /poe power-cycle/);
  assert.match(rebootDish, /ether3-Towers/);

  const migrate = buildMigrateInjectedAccountsCommand(
    [
      { name: 'MC-1001', type: 'hotspot', profile: '8M', disabled: false },
      { name: 'home_ali', type: 'pppoe', profile: '16M', disabled: true },
    ],
    'v6'
  );
  assert.match(migrate, /\/ip hotspot user add name="MC-1001"/);
  assert.match(migrate, /\/ppp secret add name="home_ali".*disabled=yes/);
});

test('Cisco Routing (OSPF MD5 & BGP Prefix-Lists) and Auto-QoS generators output valid IOS CLI', () => {
  const ospfCli = generateCiscoRoutingEnterpriseCli({
    deviceType: 'switch_l3',
    hostname: 'Core-SW',
    domainName: 'local',
    enableSecret: 'sec',
    sshUser: 'netadmin',
    sshPassword: 'pass',
    vlans: [],
    accessPorts: '',
    accessVlanId: 10,
    trunkPorts: '',
    nativeVlanId: 10,
    enablePortSecurity: false,
    portSecMaxMac: 2,
    portSecViolation: 'restrict',
    routingMode: 'ospf',
    defaultNextHop: '',
    ospfProcessId: 10,
    ospfRouterId: '10.10.10.1',
    ospfNetworks: '10.10.10.0 0.0.0.255 area 0',
    ospfEnableMd5Auth: true,
    ospfMd5KeyId: 5,
    ospfMd5Secret: 'MD5Secret!',
    ospfInterfaceName: 'GigabitEthernet0/1',
    enableNatOverload: false,
    natInsideIf: '',
    natOutsideIf: '',
    natAclSubnet: '',
    enableRestconf: false,
  });
  assert.match(ospfCli, /ip ospf authentication message-digest/);
  assert.match(ospfCli, /ip ospf message-digest-key 5 md5 MD5Secret!/);
  assert.match(ospfCli, /area 0 authentication message-digest/);

  const qosCli = generateCiscoAutoQosCli({
    hostname: 'Shaban-Core-SW1',
    uplinkInterface: 'GigabitEthernet0/24',
    accessInterfaces: 'GigabitEthernet0/1-12',
    voipPriorityPercent: 20,
    gamingBandwidthPercent: 35,
    bulkPolicingMbps: 25,
    enableAutoQosVoip: true,
  });
  assert.match(qosCli, /mls qos/);
  assert.match(qosCli, /class-map match-any CM_GAMING_LOW_LATENCY/);
  assert.match(qosCli, /policy-map PM_SHABAN_ENTERPRISE_QOS/);
  assert.match(qosCli, /priority percent 20/);
  assert.match(qosCli, /bandwidth percent 35/);
});

test('deriveTenantVpnIdentity and Tenant L2TP Client VPN commands enforce MikroCore_VPN isolation across v6 & v7', () => {
  const id = deriveTenantVpnIdentity('AbC12-3456-7890-xyz');
  assert.equal(id.cleanId, 'abc123456789');
  assert.equal(id.routerUser, 'rtr_abc123456789');
  assert.equal(id.clientUser, 'usr_abc123456789');

  const pw = generateVpnPassword(14);
  assert.equal(pw.length, 14);
  assert.doesNotMatch(pw, /["\\$\s]/);

  for (const osVersion of ['v6', 'v7'] as const) {
    const cmd = buildTenantL2tpClientEnableCommand({
      osVersion,
      routerUser: id.routerUser,
      vpnPass: 'Pass1234567890',
    });
    assert.equal(cmd.includes('\n'), false);
    const expectedExact =
      ':do { /interface l2tp-client remove [find name="MikroCore-VPN"] } on-error={}; ' +
      ':do { /routing table add name="MikroCore_VPN_RT" fib } on-error={}; ' +
      '/interface l2tp-client add name="MikroCore-VPN" connect-to=204.152.220.44 user="rtr_abc123456789" password="Pass1234567890" add-default-route=no allow=mschap2 disabled=no comment="MikroCore_VPN"; ' +
      ':do { /ip route add dst-address=0.0.0.0/0 gateway=10.200.0.1 routing-table="MikroCore_VPN_RT" comment="MikroCore_VPN" } on-error={}; ' +
      ':do { /ip route add dst-address=0.0.0.0/0 gateway=10.200.0.1 routing-mark="MikroCore_VPN_RT" comment="MikroCore_VPN" } on-error={}; ' +
      ':do { /ip firewall filter add chain=forward connection-mark="MikroCore_VPN_Conn" action=accept place-before=0 comment="MikroCore_VPN" } on-error={}; ' +
      ':do { /ip firewall filter add chain=forward in-interface="MikroCore-VPN" action=accept place-before=0 comment="MikroCore_VPN" } on-error={}; ' +
      ':do { /ip firewall mangle add chain=prerouting in-interface="MikroCore-VPN" action=mark-connection new-connection-mark="MikroCore_VPN_Conn" passthrough=yes comment="MikroCore_VPN" } on-error={}; ' +
      ':do { /ip firewall mangle add chain=prerouting connection-mark="MikroCore_VPN_Conn" in-interface!="MikroCore-VPN" action=mark-routing new-routing-mark="MikroCore_VPN_RT" passthrough=no comment="MikroCore_VPN" } on-error={}; ' +
      ':do { /ip firewall mangle add chain=forward in-interface="MikroCore-VPN" protocol=tcp tcp-flags=syn action=change-mss new-mss=1360 passthrough=yes comment="MikroCore_VPN" } on-error={}; ' +
      ':do { /ip firewall mangle add chain=forward out-interface="MikroCore-VPN" protocol=tcp tcp-flags=syn action=change-mss new-mss=1360 passthrough=yes comment="MikroCore_VPN" } on-error={}; ' +
      ':do { /ip firewall nat add chain=srcnat connection-mark="MikroCore_VPN_Conn" action=masquerade comment="MikroCore_VPN" } on-error={}; ' +
      ':do { :if ([/ip dhcp-server option find name="shaban-acs"] = "") do={/ip dhcp-server option add name="shaban-acs" code=43 value="0x011d687474703a2f2f3230342e3135322e3232302e34343a37353437"; /ip dhcp-server network set [find] dhcp-option=shaban-acs} } on-error={}';
    assert.equal(cmd, expectedExact);
  }

  const rollback = buildTenantL2tpClientDisableCommand();
  assert.equal(rollback.includes('\n'), false);
  assert.match(rollback, /\/interface l2tp-client remove \[find comment="MikroCore_VPN"\]/);
  assert.match(rollback, /\/ip firewall nat remove \[find comment="MikroCore_VPN"\]/);
  assert.match(rollback, /\/ip firewall mangle remove \[find comment="MikroCore_VPN"\]/);
  assert.match(rollback, /\/ip route remove \[find comment="MikroCore_VPN"\]/);
  assert.match(rollback, /\/routing table remove \[find name="MikroCore_VPN_RT"\]/);

  const steps = buildTenantL2tpClientSteps({
    osVersion: 'v7',
    routerUser: id.routerUser,
    vpnPass: 'Pass1234567890',
  });
  assert.equal(steps.length, 12);
  assert.equal(steps[0], '/interface l2tp-client remove [find name="MikroCore-VPN"]');
  assert.equal(steps[1], '/routing table add name="MikroCore_VPN_RT" fib');
  assert.equal(
    steps[2],
    '/interface l2tp-client add name="MikroCore-VPN" connect-to=204.152.220.44 user="rtr_abc123456789" password="Pass1234567890" add-default-route=no allow=mschap2 disabled=no comment="MikroCore_VPN"'
  );
  assert.equal(
    steps[11],
    '/ip dhcp-server option add name="shaban-acs" code=43 value="0x011d687474703a2f2f3230342e3135322e3232302e34343a37353437"; /ip dhcp-server network set [find] dhcp-option=shaban-acs'
  );

  const disableSteps = buildTenantL2tpClientDisableSteps();
  assert.equal(disableSteps.length, 7);
  assert.equal(disableSteps[0], '/interface l2tp-client remove [find name="MikroCore-VPN"]');
});

test("Ismaeil's Method PCC Load Balancing & Rollback support 2/3 WANs on v6 & v7 tagged Ismaeil_LB", () => {
  const v7Cmd = buildIsmaeilLbEnableCommand({
    osVersion: 'v7',
    lanBridge: 'bridge-LAN',
    lanSubnet: '192.168.88.0/24',
    wanCount: 3,
    wans: [
      { id: 'w1', label: 'WAN 1', interfaceName: 'ether1', gateway: '192.168.1.1', weight: 1 },
      { id: 'w2', label: 'WAN 2', interfaceName: 'ether2', gateway: '192.168.2.1', weight: 1 },
      { id: 'w3', label: 'WAN 3', interfaceName: 'ether3', gateway: '192.168.3.1', weight: 1 },
    ],
    prioritizeGamingVoip: true,
  });
  assert.match(v7Cmd, /\/routing table add name="Ismaeil_WAN3" fib comment="Ismaeil_LB"/);
  assert.match(v7Cmd, /per-connection-classifier=both-addresses-and-ports:3\/2/);
  assert.match(v7Cmd, /routing-table="Ismaeil_WAN1" check-gateway=ping distance=1 comment="Ismaeil_LB"/);
  assert.match(v7Cmd, /new-packet-mark="Ismaeil_Gaming_Prio"/);
  assert.match(v7Cmd, /out-interface="ether3" action=masquerade comment="Ismaeil_LB"/);

  const v6Cmd = buildIsmaeilLbEnableCommand({
    osVersion: 'v6',
    lanBridge: 'bridge-LAN',
    wanCount: 2,
    wans: [
      { id: 'w1', label: 'WAN 1', interfaceName: 'ether1', gateway: '192.168.1.1', weight: 1 },
      { id: 'w2', label: 'WAN 2', interfaceName: 'ether2', gateway: '192.168.2.1', weight: 1 },
    ],
  });
  assert.doesNotMatch(v6Cmd, /\/routing table add/);
  assert.match(v6Cmd, /routing-mark="Ismaeil_WAN2" check-gateway=ping/);
  assert.match(v6Cmd, /per-connection-classifier=both-addresses-and-ports:2\/1/);

  const rollback = buildIsmaeilLbDisableCommand();
  assert.match(rollback, /\/ip firewall mangle remove \[find comment="Ismaeil_LB"\]/);
  assert.match(rollback, /\/ip firewall nat remove \[find comment="Ismaeil_LB"\]/);
  assert.match(rollback, /\/ip route remove \[find comment="Ismaeil_LB"\]/);
  assert.match(rollback, /\/routing table remove \[find comment="Ismaeil_LB"\]/);
});

test('SpeedTest Pro math helpers compute Ping, Jitter, Mbps, and Router probe cleanly', () => {
  const stats = computePingAndJitter([20, 24, 22, 26]);
  assert.equal(stats.pingMs, 23);
  assert.equal(stats.jitterMs, 3.3);

  assert.equal(calculateThroughputMbps(12_500_000, 1000), 100);
  assert.equal(calculateThroughputMbps(0, 1000), 0);

  const probe = buildRouterSpeedProbeCommand('ether1-Starlink');
  assert.match(probe, /interface="ether1-Starlink"/);
  assert.match(probe, /204\.152\.220\.44:8080\/download/);
});

test('APP_VERSION is v2.0.3, formatDurationHms formats HH:MM:SS, and detectNativeVpnBridge detects bridge vs web', () => {
  assert.equal(APP_VERSION, 'v2.0.3');
  assert.equal(formatDurationHms(0), '00:00:00');
  assert.equal(formatDurationHms(65), '00:01:05');
  assert.equal(formatDurationHms(3723), '01:02:03');
  assert.equal(formatDurationHms(-10), '00:00:00');

  assert.equal(detectNativeVpnBridge(undefined), 'web');
  assert.equal(detectNativeVpnBridge({}), 'web');
  assert.equal(
    detectNativeVpnBridge({ AndroidVpnBridge: { connectL2tp: () => {} } }),
    'android_bridge'
  );
  assert.equal(
    detectNativeVpnBridge({
      Capacitor: { Plugins: { VpnBridge: { connect: async () => {} } } },
    }),
    'capacitor_plugin'
  );
  assert.equal(
    detectNativeVpnBridge({
      Capacitor: {
        isNativePlatform: () => true,
        getPlatform: () => 'android',
      },
    }),
    'capacitor_wireguard'
  );
  assert.equal(
    detectNativeVpnBridge({
      Capacitor: {
        isNativePlatform: () => false,
        getPlatform: () => 'web',
        Plugins: {
          WireGuardVpn: {
            connect: async () => ({}),
          },
        },
      },
    }),
    'web'
  );
});

test('WireGuard tenant subnet (2..241), sorted UID derivation, 10.201 address, RFC 7748 keypair, and config', () => {
  assert.equal(WG_SERVER_PUBLIC_KEY, 'PCc4kmHhuN3geEvc3n9dQOPnF1+dvp+BP06kvYwOinI=');

  const s1 = deriveTenantWireGuardSubnet('tenant-alpha-01');
  const s2 = deriveTenantWireGuardSubnet('tenant-alpha-01');
  assert.equal(s1, s2);
  assert.ok(s1 >= 2 && s1 <= 241);

  assert.equal(
    deriveTenantSubnetFromSortedUids('uid-b', ['uid-c', 'uid-a', 'uid-b']),
    3
  );
  assert.equal(
    deriveTenantSubnetFromSortedUids('uid-a', ['uid-c', 'uid-a', 'uid-b']),
    2
  );

  assert.equal(buildTenantWireGuardAddress('tenant-alpha-01'), `10.201.${s1}.2/32`);
  assert.equal(buildTenantWireGuardAddress('tenant-alpha-01', 42), '10.201.42.2/32');

  // RFC 7748 Section 6.1 X25519 basepoint test vector:
  // Alice private (hex): 77076d0a7318a57d3c16c17251b26645df4c2f87ebc0992ab177fba51db92c2a -> dwdtCnMYpX08FsFyUbJmRd9ML4frwJkqsXf7pR25LCo=
  // Alice public  (hex): 8520f0098930a754748b7ddcb43ef75a0dbf3a0d26381af4eba4a98eaa9b4e6a -> hSDwCYkwp1R0i33ctD73Wg2/Og0mOBr066SpjqqbTmo=
  const rfcPub = deriveWireGuardPublicKeyBase64('dwdtCnMYpX08FsFyUbJmRd9ML4frwJkqsXf7pR25LCo=');
  assert.equal(rfcPub, 'hSDwCYkwp1R0i33ctD73Wg2/Og0mOBr066SpjqqbTmo=');

  const privKey = generateWireGuardPrivateKeyBase64();
  assert.equal(privKey.length, 44);
  assert.match(privKey, /^[A-Za-z0-9+/]{43}=$/);
  const derivedPub = deriveWireGuardPublicKeyBase64(privKey);
  assert.equal(derivedPub.length, 44);
  assert.match(derivedPub, /^[A-Za-z0-9+/]{43}=$/);

  const conf = buildWireGuardQuickConfig({
    privateKey: privKey,
    address: '10.201.42.2/32',
  });
  assert.match(conf, /\[Interface\]/);
  assert.match(conf, /Address = 10\.201\.42\.2\/32/);
  assert.match(conf, /PublicKey = PCc4kmHhuN3geEvc3n9dQOPnF1\+dvp\+BP06kvYwOinI=/);
  assert.match(conf, new RegExp(`Endpoint = ${WG_ENDPOINT.replace(/\./g, '\\.')}`));
  assert.match(conf, /AllowedIPs = 192\.168\.0\.0\/16, 10\.0\.0\.0\/8, 172\.16\.0\.0\/12/);
  assert.equal(WG_ALLOWED_IPS, '192.168.0.0/16, 10.0.0.0/8, 172.16.0.0/12');
});


