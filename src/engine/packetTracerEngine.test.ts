import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createVendorLabPreset,
  evaluateLinkHealth,
  executeLabCliCommand,
  runPacketSimulation,
} from './packetTracerEngine';
import {
  SHABAN_CENTRAL_SERVER_IP,
  SHABAN_DEFAULT_RADIUS_SECRET,
  SHABAN_TR069_ACS_URL,
  generateHuaweiZteConfig,
  generatePfSenseCliConfig,
  generateUbiquitiAirMaxConfig,
  generateUbiquitiEdgeCli,
} from './multiVendorEngine';

test('PacketTracerEngine computes Multi-WAN speed bonding (20 + 30 = 50 Mbps) cleanly on MikroTik preset', () => {
  const lab = createVendorLabPreset('mikrotik');
  const res = runPacketSimulation(lab);

  assert.equal(res.success, true);
  assert.equal(res.totalBondedMbps, 50);
  assert.equal(res.wanBreakdown.length, 2);
  assert.equal(res.animatedFlows.length, 2);
  assert.ok(res.statusBadgeAr.includes('50 Mbps'));
});

test('PacketTracerEngine catches incompatible Fiber cable plugged into Copper port', () => {
  const lab = createVendorLabPreset('cisco');
  // Corrupt l1 (copper port <-> copper port) to fiber media
  lab.links[0].mediaType = 'fiber';
  const health = evaluateLinkHealth(lab.links[0], lab.nodes);
  assert.equal(health.ok, false);

  const res = runPacketSimulation(lab);
  assert.equal(res.success, false);
  assert.ok(res.statusBadgeAr.includes('🔴'));
});

test('PacketTracerEngine catches missing NAT Masquerade and RADIUS shared secret mismatch', () => {
  const lab = createVendorLabPreset('pfsense');
  const pf = lab.nodes.find((n) => n.kind === 'pfsense')!;
  pf.config.natMasquerade = false;
  const noNat = runPacketSimulation(lab);
  assert.equal(noNat.success, false);
  assert.ok(noNat.reasonEn.toLowerCase().includes('nat'));

  // Restore NAT via bidirectional CLI and break RADIUS secret
  const afterCli = executeLabCliCommand(pf, 'enable nat', 'ar');
  pf.config = afterCli.nextConfig;
  assert.equal(pf.config.natMasquerade, true);

  pf.config.pppoeServer.radiusSecret = 'WrongSecret123';
  const badRadius = runPacketSimulation(lab);
  assert.equal(badRadius.success, false);
  assert.ok(badRadius.reasonEn.includes('RADIUS'));
});

test('PacketTracerEngine validates FTTH Huawei OLT registration, VLAN, and optical RX dBm', () => {
  const lab = createVendorLabPreset('huawei_zte');
  const okRes = runPacketSimulation(lab);
  assert.equal(okRes.success, true);
  assert.ok(okRes.opticalRxDbm !== null && okRes.opticalRxDbm !== undefined && okRes.opticalRxDbm > -28);

  const onu = lab.nodes.find((n) => n.kind === 'onu')!;
  onu.config.onuConfig.vlanId = 999;
  const badVlan = runPacketSimulation(lab);
  assert.equal(badVlan.success, false);
  assert.ok(badVlan.reasonEn.includes('VLAN'));

  // Fix VLAN via CLI on ONU and test unregistered serial
  onu.config.onuConfig.vlanId = 110;
  onu.config.onuConfig.serialNumber = 'UNREGISTERED-99';
  const unreg = runPacketSimulation(lab);
  assert.equal(unreg.success, false);
  assert.ok(unreg.reasonEn.includes('not registered'));

  const olt = lab.nodes.find((n) => n.kind === 'huawei_olt')!;
  olt.config = executeLabCliCommand(olt, 'ont add 0 1 sn-auth UNREGISTERED-99', 'en').nextConfig;
  assert.equal(runPacketSimulation(lab).success, true);
});

test('MultiVendorEngine pre-populates central RADIUS, TR-069 ACS, and vendor CLI cleanly', () => {
  const edge = generateUbiquitiEdgeCli({
    hostname: 'Edge-Main',
    wan1Interface: 'eth0',
    wan1Gateway: '192.168.100.1',
    wan2Interface: 'eth1',
    wan2Gateway: '192.168.200.1',
    enableMultiWan: true,
    lanInterface: 'eth2',
    lanCidr: '192.168.50.1/24',
    dhcpStart: '192.168.50.10',
    dhcpEnd: '192.168.50.250',
    enableRadius: true,
    radiusSecret: SHABAN_DEFAULT_RADIUS_SECRET,
    enableTr069Option43: true,
  });
  assert.ok(edge.includes(`radius-server ${SHABAN_CENTRAL_SERVER_IP}`));
  assert.ok(edge.includes('load-balance group SHABAN_LB'));
  assert.ok(edge.includes('tr069-acs'));

  const air = generateUbiquitiAirMaxConfig({
    deviceName: 'Rocket5AC',
    mode: 'ap_ptp',
    ssid: 'Shaban-Backhaul',
    wpaKey: 'Pass123456',
    freqMhz: 5500,
    channelWidthMhz: 40,
    mgmtIp: '10.20.0.11',
  });
  assert.ok(air.includes(`cwmp.acs.url=${SHABAN_TR069_ACS_URL}`));

  const pf = generatePfSenseCliConfig({
    variant: 'pfsense',
    hostname: 'pf-core',
    wan1If: 'igb0',
    wan1Gateway: '192.168.100.1',
    wan2If: 'igb1',
    wan2Gateway: '192.168.200.1',
    lanIf: 'igb2',
    lanIp: '192.168.10.1/24',
    enableMultiWan: true,
    enableCaptiveRadius: true,
    radiusSecret: SHABAN_DEFAULT_RADIUS_SECRET,
    enableL2tpVpn: true,
  });
  assert.ok(pf.includes('round-robin'));
  assert.ok(pf.includes(SHABAN_CENTRAL_SERVER_IP));

  const olt = generateHuaweiZteConfig({
    vendor: 'huawei_olt',
    slotPort: '0/1/0',
    vlanId: 110,
    dbaMaxMbps: 100,
    ontSn: 'HWTC12345678',
    radiusSecret: SHABAN_DEFAULT_RADIUS_SECRET,
    pppoePoolCidr: '10.60.0.1/16',
  });
  assert.ok(olt.includes(SHABAN_TR069_ACS_URL));
  assert.ok(olt.includes('service-port vlan 110'));
});
