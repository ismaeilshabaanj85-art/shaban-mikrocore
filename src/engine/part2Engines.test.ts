import test from 'node:test';
import assert from 'node:assert/strict';
import {
  generateScenarioScript,
  getMissingScenarioQuestions,
} from './troubleshooterEngine';
import {
  extractCliScriptFromAiReply,
  queryHybridIsmaeilAi,
  queryIsmaeilAi,
} from './assistantEngine';
import {
  createInitialSandboxState,
  executeSandboxCommand,
} from './sandboxEngine';
import {
  buildFtthProvisioningScript,
  calculateFtthOpticalLoss,
  calculateIpv4Subnet,
  calculateIspContentionCapacity,
  calculateWirelessLinkAndFresnel,
  classifyOpticalStatus,
  diagnoseOnuSignalHealth,
  summarizeFtthOutageRadar,
} from './ispEngineeringEngine';

test('Troubleshooter enforces interactive Q&A for missing parameters before generating script', () => {
  const missingInitial = getMissingScenarioQuestions('port_forward', {});
  assert.equal(missingInitial.length, 4);

  const missingPartial = getMissingScenarioQuestions('port_forward', {
    wanInterface: 'ether1',
    extPort: '8080',
  });
  assert.equal(missingPartial.length, 2);

  const complete = getMissingScenarioQuestions('port_forward', {
    wanInterface: 'ether1',
    extPort: '8080',
    targetIp: '192.168.88.50',
    intPort: '80',
  });
  assert.equal(complete.length, 0);

  const script = generateScenarioScript(
    'port_forward',
    {
      wanInterface: 'ether1',
      extPort: '8080',
      targetIp: '192.168.88.50',
      intPort: '80',
    },
    'v7'
  );
  assert.equal(script.includes('action=dst-nat to-addresses=192.168.88.50 to-ports=80'), true);
});

test('ismaeil AI returns relevant bilingual guidance and module links across all topics', () => {
  const arStarlink = queryIsmaeilAi('حل بطء الألعاب والبينغ على ستارلينك', 'ar');
  assert.equal(arStarlink.suggestedModule, 'pcc_security');
  assert.equal(arStarlink.text.includes('1440'), true);

  const arSafe = queryIsmaeilAi('كيف أحظر المواقع الإباحية على الشبكة؟', 'ar');
  assert.equal(arSafe.suggestedModule, 'pcc_security');
  assert.equal(arSafe.text.includes('185.228.168.168'), true);

  const arZeroTouch = queryIsmaeilAi('برمجة الراوتر من الصفر', 'ar');
  assert.equal(arZeroTouch.suggestedModule, 'wizard');

  const enCisco = queryIsmaeilAi('How to configure Cisco VLAN and OSPF?', 'en');
  assert.equal(enCisco.suggestedModule, 'cisco');

  const enFinance = queryIsmaeilAi('How do reseller debt limits and SYP/TRY work?', 'en');
  assert.equal(enFinance.suggestedModule, 'finance');

  const enFtth = queryIsmaeilAi('How do I diagnose OLT Dying Gasp vs LOS?', 'en');
  assert.equal(enFtth.suggestedModule, 'ftth_core');

  const liveAware = queryIsmaeilAi('حل بطء الألعاب على ستارلينك', 'ar', {
    routerName: 'Main-RB5009',
    routerId: 'r1',
    osVersion: 'v7',
    board: 'RB5009UG+S+IN',
    cpu: 42,
    pingMs: 31,
    activeHotspot: 24,
    activePppoe: 8,
    interfaces: [
      { name: 'ether1-Starlink', running: true },
      { name: 'bridge-Clients', running: true },
    ],
  });
  assert.equal(liveAware.text.includes('Main-RB5009'), true);
  assert.equal(liveAware.text.includes('42%'), true);
  assert.ok(liveAware.executableScript);
  assert.equal(liveAware.executableScript.includes('out-interface="ether1-Starlink"'), true);
  assert.equal(liveAware.executableScript.includes('parent="bridge-Clients"'), true);
});

test('Sandbox Simulator validates RouterOS v6/v7 and Cisco IOS syntax and mutates virtual state', () => {
  const state = createInitialSandboxState('v7');

  const ipRes = executeSandboxCommand(
    state,
    'mikrotik',
    '/ip address add address=172.16.0.1/24 interface=ether5-Tower'
  );
  assert.equal(ipRes.ok, true);
  assert.equal(
    ipRes.nextState.mikrotikInterfaces.some((i) => i.ip === '172.16.0.1/24'),
    true
  );

  // Invalid MikroTik command highlights syntax error
  const badRes = executeSandboxCommand(state, 'mikrotik', 'invalid command xyz');
  assert.equal(badRes.ok, false);
  assert.equal(badRes.errorHighlight, 'invalid command xyz');

  // RouterOS v6 rejects v7 /routing table syntax
  const v6State = createInitialSandboxState('v6');
  const v6Err = executeSandboxCommand(v6State, 'mikrotik', '/routing table add name=to-WAN1 fib');
  assert.equal(v6Err.ok, false);

  // Cisco VLAN command mutates virtual switch
  const ciscoRes = executeSandboxCommand(state, 'cisco', 'vlan 50');
  assert.equal(ciscoRes.ok, true);
  assert.equal(ciscoRes.nextState.ciscoVlans.some((v) => v.id === 50), true);
});

test('ISP Engineering Engine calculates FTTH optical loss, wireless Fresnel, contention capacity, IPv4 CIDR, and outage radar', () => {
  const loss = calculateFtthOpticalLoss({
    oltTxDbm: 5,
    distanceKm: 4,
    splitterRatio: '1:16',
    secondarySplitterRatio: 'none',
    spliceCount: 4,
    connectorCount: 2,
  });
  // 4*0.35 (1.4) + 13.8 + 4*0.1 (0.4) + 2*0.35 (0.7) = 16.3 dB loss -> Rx = -11.3 dBm
  assert.equal(loss.totalLossDb, 16.3);
  assert.equal(loss.expectedRxDbm, -11.3);
  assert.equal(loss.health, 'optimal');

  const rf5 = calculateWirelessLinkAndFresnel(10, 5);
  assert.equal(rf5.oxygenAttenuationDb, 0);
  assert.ok(rf5.fullFresnelRadiusMeters > 10);
  assert.equal(rf5.minClearanceMeters, Number((rf5.fullFresnelRadiusMeters * 0.6).toFixed(2)));

  const rf60 = calculateWirelessLinkAndFresnel(2, 60);
  assert.equal(rf60.oxygenAttenuationDb, 30);

  const cap = calculateIspContentionCapacity(1000, 10, 8);
  // 1000 * 0.85 * 8 / 10 = 680 subscribers
  assert.equal(cap.optimalSubscribers, 680);
  assert.equal(cap.guaranteedMbpsPerSub, 1.25);

  const subnet = calculateIpv4Subnet('10.20.0.14', 24);
  assert.equal(subnet.network, '10.20.0.0');
  assert.equal(subnet.broadcast, '10.20.0.255');
  assert.equal(subnet.netmask, '255.255.255.0');
  assert.equal(subnet.usableHosts, 254);
  assert.ok(subnet.mikrotikPoolCli.includes('/ip pool add'));

  assert.equal(classifyOpticalStatus(-19.5), 'online');
  assert.equal(classifyOpticalStatus(-26.1), 'warning');
  assert.equal(classifyOpticalStatus(-32, 'dying_gasp'), 'dying_gasp');
  assert.equal(classifyOpticalStatus(null), 'los');

  const radar = summarizeFtthOutageRadar([
    {
      id: '1',
      fullName: 'A',
      phone: '',
      pppoeUsername: 'a',
      pppoePassword: 'p',
      planName: '100M',
      staticIp: '10.20.0.10',
      ontSerialNumber: 'SN1',
      fatBoxId: 'FAT1',
      portNumber: 1,
      gpsCoords: '',
      rxPowerDbm: -19,
      opticalStatus: 'online',
      createdAt: '',
    },
    {
      id: '2',
      fullName: 'B',
      phone: '',
      pppoeUsername: 'b',
      pppoePassword: 'p',
      planName: '100M',
      staticIp: '10.20.0.11',
      ontSerialNumber: 'SN2',
      fatBoxId: 'FAT1',
      portNumber: 2,
      gpsCoords: '',
      rxPowerDbm: -38,
      opticalStatus: 'dying_gasp',
      createdAt: '',
    },
    {
      id: '3',
      fullName: 'C',
      phone: '',
      pppoeUsername: 'c',
      pppoePassword: 'p',
      planName: '100M',
      staticIp: '10.20.0.12',
      ontSerialNumber: 'SN3',
      fatBoxId: 'FAT1',
      portNumber: 3,
      gpsCoords: '',
      rxPowerDbm: -40,
      opticalStatus: 'los',
      createdAt: '',
    },
  ]);
  assert.deepEqual(radar, {
    total: 3,
    healthyCount: 1,
    weakSignalCount: 0,
    dyingGaspCount: 1,
    fiberCutLosCount: 1,
  });

  const huaweiCli = buildFtthProvisioningScript({
    vendor: 'Huawei',
    ponPort: '0/1/0',
    ontSerial: '48575443A1B2C3D4',
    vlanId: 110,
    profile: 'FTTH_100M',
    pppoeUser: 'ftth_ahmad',
    pppoePass: 'pass123',
    staticIp: '10.20.0.50',
  });
  assert.ok(huaweiCli.includes('ont add 0 sn-auth 48575443A1B2C3D4'));
  assert.ok(huaweiCli.includes('remote-address=10.20.0.50'));
});

test('Hybrid Cloud AI extracts CLI blocks, calls Gemini/Groq when configured, and falls back offline cleanly', async () => {
  const parsed = extractCliScriptFromAiReply(
    'Apply this fix:\n```cli\n/ip dns set servers=1.1.1.1\n```\nDone.'
  );
  assert.equal(parsed.executableScript, '/ip dns set servers=1.1.1.1');
  assert.equal(parsed.cleanText.includes('```'), false);

  // Without API key -> falls back cleanly to offline engine
  const offline = await queryHybridIsmaeilAi({
    question: 'Safe Family anti-porn shield',
    lang: 'en',
    aiConfig: { provider: 'gemini', apiKey: '', model: 'gemini-2.5-flash', enabled: true },
  });
  assert.equal(offline.source, 'offline');
  assert.equal(offline.suggestedModule, 'pcc_security');

  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('generativelanguage.googleapis.com')) {
        return new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: 'Increase MSS clamping on WAN.\n```cli\n/ip firewall mangle print\n```',
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('api.groq.com')) {
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: 'Flush DNS cache:\n```cli\n/ip dns cache flush\n```',
                },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response('err', { status: 500 });
    }) as typeof fetch;

    const geminiReply = await queryHybridIsmaeilAi({
      question: 'Fix Starlink ping',
      lang: 'en',
      aiConfig: {
        provider: 'gemini',
        apiKey: 'AIza-test-key',
        model: 'gemini-2.5-flash',
        enabled: true,
      },
    });
    assert.equal(geminiReply.source, 'cloud_gemini');
    assert.equal(geminiReply.executableScript, '/ip firewall mangle print');

    const groqReply = await queryHybridIsmaeilAi({
      question: 'Flush DNS',
      lang: 'en',
      aiConfig: {
        provider: 'groq',
        apiKey: 'gsk-test-key',
        model: 'llama-3.3-70b-versatile',
        enabled: true,
      },
    });
    assert.equal(groqReply.source, 'cloud_groq');
    assert.equal(groqReply.executableScript, '/ip dns cache flush');

    // HTTP 500 fallback check
    globalThis.fetch = (async () => new Response('fail', { status: 500 })) as typeof fetch;
    const errFallback = await queryHybridIsmaeilAi({
      question: 'Cisco VLAN',
      lang: 'en',
      aiConfig: {
        provider: 'gemini',
        apiKey: 'AIza-test-key',
        model: 'gemini-2.5-flash',
        enabled: true,
      },
    });
    assert.equal(errFallback.source, 'offline');
    assert.equal(errFallback.suggestedModule, 'cisco');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('FTTH 1:64 optical power budget and Smart ONU Signal Health Monitor flag weak ONUs (< -26 dBm)', () => {
  const split64 = calculateFtthOpticalLoss({
    oltTxDbm: 5,
    distanceKm: 5,
    splitterRatio: '1:64',
    secondarySplitterRatio: 'none',
    spliceCount: 2,
    connectorCount: 2,
  });
  // 5*0.35 (1.75) + 20.5 + 2*0.1 (0.2) + 2*0.35 (0.7) = 23.15 dB loss -> Rx = -18.15 dBm
  assert.equal(split64.totalLossDb, 23.15);
  assert.equal(split64.expectedRxDbm, -18.15);
  assert.equal(split64.health, 'optimal');

  const dualStage = calculateFtthOpticalLoss({
    oltTxDbm: 4,
    distanceKm: 10,
    splitterRatio: '1:8',
    secondarySplitterRatio: '1:16',
    spliceCount: 4,
    connectorCount: 4,
  });
  assert.equal(dualStage.expectedRxDbm < -24, true);

  const healthy = diagnoseOnuSignalHealth(-19.5, 'online');
  assert.equal(healthy.isWeakBelow26, false);
  assert.equal(healthy.badgeAr, '🟢 متصل');

  const weak = diagnoseOnuSignalHealth(-26.8);
  assert.equal(weak.effectiveStatus, 'warning');
  assert.equal(weak.isWeakBelow26, true);
  assert.equal(weak.severity, 'weak_alert');
  assert.equal(weak.badgeAr.includes('🟡'), true);
  assert.equal(weak.hintAr.includes('الكونكتر'), true);

  const los = diagnoseOnuSignalHealth(-38, 'los');
  assert.equal(los.effectiveStatus, 'los');
  assert.equal(los.badgeAr.includes('🔴'), true);

  const dying = diagnoseOnuSignalHealth(-35, 'dying_gasp');
  assert.equal(dying.effectiveStatus, 'dying_gasp');
  assert.equal(dying.badgeAr.includes('🔴'), true);
});


