import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SANDBOX_TOPOLOGY_PRESETS,
  buildScanTopologyCommand,
  buildTopologyGraphModel,
  classifyVendorBadge,
  formatBytesCompact,
  normalizeTopologyData,
  resolvePhysicalPortName,
} from './topologyEngine';

test('buildScanTopologyCommand generates universal v6/v7 RouterOS script targeting topology.json without hardcoded ports', () => {
  const script = buildScanTopologyCommand('tenant-xyz', 'router_main_1');
  assert.match(
    script,
    /https:\/\/shaban-mikrocore-default-rtdb\.firebaseio\.com\/routers\/tenant-xyz\/router_main_1\/topology\.json/
  );
  assert.match(script, /\/interface find/);
  assert.match(script, /\/ip neighbor find/);
  assert.match(script, /\/ip arp find/);
  assert.match(script, /\/interface pppoe-client find/);
  assert.match(script, /\/ip dhcp-client find/);
  assert.match(script, /http-method=put/);
  // Must split into lines well below RouterOS 4000-char terminal line limit
  for (const line of script.split('\n')) {
    assert.ok(line.length < 1000, `Line exceeded 1000 chars: ${line.length}`);
  }
});

test('classifyVendorBadge accurately identifies Ubiquiti, Mimosa, Cambium, MikroTik, and Sub-Router', () => {
  assert.equal(classifyVendorBadge('Ubiquiti airOS 8', 'Sector-1').vendor, 'ubiquiti');
  assert.equal(classifyVendorBadge('Mimosa B5c', 'PTP-Link').vendor, 'mimosa');
  assert.equal(classifyVendorBadge('Cambium ePMP', 'AP-North').vendor, 'cambium');
  assert.equal(classifyVendorBadge('MikroTik', 'LHG-5ac').vendor, 'mikrotik');
  assert.equal(classifyVendorBadge('Linux Gateway', 'Core-GW').vendor, 'subrouter');
});

test('resolvePhysicalPortName resolves comma-separated bridge/physical interface strings to the physical port', () => {
  const ifaces = [
    { name: 'bridge-LAN', type: 'bridge', running: true, disabled: false, rxByte: 0, txByte: 0 },
    { name: 'ether4-Towers', type: 'ether', running: true, disabled: false, rxByte: 100, txByte: 200 },
    { name: 'sfp-sfpplus1', type: 'ether', running: true, disabled: false, rxByte: 300, txByte: 400 },
  ];
  assert.equal(resolvePhysicalPortName('bridge-LAN,ether4-Towers', ifaces), 'ether4-Towers');
  assert.equal(resolvePhysicalPortName('sfp-sfpplus1', ifaces), 'sfp-sfpplus1');
});

test('normalizeTopologyData merges ARP reachability, resolves bridge ports, and infers WAN uplinks dynamically', () => {
  const normalized = normalizeTopologyData({
    routerInfo: {
      board: 'CCR1036-8G-2S+',
      version: '6.49.15',
      cpu: 19,
      freeMem: 2000000000,
      totalMem: 4000000000,
      temp: '41C',
      volt: '24.2V',
    },
    interfaces: [
      { name: 'ether1-WAN', type: 'ether', running: true, disabled: false, rxByte: 1024000, txByte: 512000 },
      { name: 'ether2-Sector', type: 'ether', running: true, disabled: false, rxByte: 2048000, txByte: 600000 },
      { name: 'ether3-Offline', type: 'ether', running: false, disabled: false, rxByte: 0, txByte: 0 },
      { name: 'bridge-LAN', type: 'bridge', running: true, disabled: false, rxByte: 5000000, txByte: 1000000 },
    ],
    neighbors: [
      {
        identity: 'Rocket-North',
        address: '10.10.1.5',
        mac: '74:83:C2:00:00:01',
        interface: 'bridge-LAN,ether2-Sector',
        platform: 'Ubiquiti airOS',
        board: 'Rocket 5AC',
      },
      {
        identity: 'LHG-Down',
        address: '10.10.1.6',
        mac: 'D4:CA:6D:00:00:02',
        interface: 'ether3-Offline',
        platform: 'MikroTik',
        board: 'LHG 5',
      },
    ],
    arp: [
      { address: '10.10.1.5', mac: '74:83:C2:00:00:01', interface: 'ether2-Sector', complete: true },
      { address: '10.10.1.6', mac: 'D4:CA:6D:00:00:02', interface: 'ether3-Offline', complete: false },
    ],
    timestamp: 1700000000000,
  });

  assert.ok(normalized);
  assert.equal(normalized.routerInfo?.board, 'CCR1036-8G-2S+');
  assert.equal(normalized.routerInfo?.temp, 41);
  assert.equal(normalized.routerInfo?.volt, 24.2);
  assert.equal(normalized.wanUplinks.length, 1);
  assert.equal(normalized.wanUplinks[0].interfaceName, 'ether1-WAN');

  const rocket = normalized.neighbors.find((n) => n.identity === 'Rocket-North');
  const lhg = normalized.neighbors.find((n) => n.identity === 'LHG-Down');
  assert.equal(rocket?.interface, 'ether2-Sector');
  assert.equal(rocket?.online, true);
  assert.equal(lhg?.online, false);
});

test('buildTopologyGraphModel adapts cleanly across 5-port hEX, 10-port RB4011, and multi-SFP CCR2004 models', () => {
  const hexGraph = buildTopologyGraphModel(SANDBOX_TOPOLOGY_PRESETS.hex.data);
  const rbGraph = buildTopologyGraphModel(SANDBOX_TOPOLOGY_PRESETS.rb4011.data);
  const ccrGraph = buildTopologyGraphModel(SANDBOX_TOPOLOGY_PRESETS.ccr2004.data);

  assert.equal(hexGraph.routerBoard, 'RB750Gr3');
  assert.equal(hexGraph.portBranches.length, 5);
  assert.equal(hexGraph.uplinks.length, 1);

  assert.equal(rbGraph.routerBoard, 'RB4011iGS+5HacQ2HnD');
  assert.equal(rbGraph.portBranches.length, 7);
  assert.equal(rbGraph.uplinks.length, 2);
  assert.equal(rbGraph.totalDevices, 6);
  assert.equal(rbGraph.onlineDevicesCount, 5);

  assert.equal(ccrGraph.routerBoard, 'CCR2004-1G-12S+2XS');
  assert.equal(ccrGraph.portBranches.length, 9);
  assert.ok(ccrGraph.canvasWidth > hexGraph.canvasWidth);
  assert.ok(ccrGraph.edges.every((e) => e.path.startsWith('M ') && e.path.includes(' C ')));
  assert.equal(formatBytesCompact(1536), '1.5 KB');
});
