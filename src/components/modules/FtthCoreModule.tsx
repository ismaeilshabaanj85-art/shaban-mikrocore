import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Box,
  Cable,
  Calculator,
  CheckCircle2,
  ClipboardList,
  Cpu,
  Edit3,
  ExternalLink,
  Eye,
  Globe,
  MapPin,
  MessageCircle,
  Plus,
  Power,
  RefreshCw,
  RotateCcw,
  Search,
  Server,
  Trash2,
  Users,
  Wifi,
  WifiOff,
  X,
  Zap,
} from 'lucide-react';
import {
  AppMode,
  FtthDiscoveredOnt,
  FtthFatBox,
  FtthFieldTicket,
  FtthOltDevice,
  FtthOltVendor,
  FtthOpticalStatus,
  FtthPonPort,
  FtthSplitterRatio,
  FtthSubscriber,
  FtthTenantData,
  Language,
  RouterProfile,
} from '../../types/mikrocore';
import {
  buildFtthProvisioningScript,
  buildGoogleMapsLink,
  calculateFtthOpticalLoss,
  CalculatorSplitterRatio,
  classifyOpticalStatus,
  diagnoseOnuSignalHealth,
  summarizeFtthOutageRadar,
} from '../../engine/ispEngineeringEngine';
import {
  cloudDeleteFtthItem,
  cloudFetchFtthData,
  cloudPutFtthItem,
  cloudSendAndAwaitRouterCommand,
  cloudSendFtthOltCommand,
  cloudSendRouterCommand,
  ensureCpeProxyNatRuleOnce,
  openCustomerRouterPortal,
} from '../../utils/firebaseCloud';
import { generateUUID, sanitizeInput, sanitizeRouterOsInput } from '../../utils/security';
import { CodeTerminalBox } from '../CodeTerminalBox';
import { VisualNetworkLab } from '../VisualNetworkLab';

interface FtthCoreModuleProps {
  lang: Language;
  mode: AppMode;
  activeRouter: RouterProfile;
  tenantUuid: string;
  initialTab?: FtthTab;
  forcedTab?: FtthTab;
  hideHeader?: boolean;
  readOnly?: boolean;
  onTabChange?: (tab: FtthTab) => void;
  onSaveToVault?: (name: string, content: string, type: 'rsc' | 'backup') => void;
}

export type FtthTab =
  | 'olt_connect'
  | 'subscribers'
  | 'fat_boxes'
  | 'field_tickets'
  | 'optical_budget'
  | 'visual_lab';

type OltProtocol = 'telnet' | 'ssh' | 'snmp';

const OLT_VENDORS: FtthOltVendor[] = ['Huawei', 'ZTE', 'V-SOL', 'C-Data', 'FiberHome'];

const PROTOCOL_DEFAULT_PORT: Record<OltProtocol, number> = {
  telnet: 23,
  ssh: 22,
  snmp: 161,
};

function getOpticalBadgeClasses(status: FtthOpticalStatus): string {
  if (status === 'online') {
    return 'border-emerald-500/35 bg-emerald-500/12 text-emerald-300';
  }
  if (status === 'warning') {
    return 'border-amber-500/35 bg-amber-500/12 text-amber-300';
  }
  if (status === 'dying_gasp') {
    return 'border-orange-500/40 bg-orange-500/15 text-orange-300';
  }
  return 'border-rose-500/40 bg-rose-500/15 text-rose-300';
}

function getOpticalStatusLabel(status: FtthOpticalStatus, isAr: boolean): string {
  if (status === 'online') return isAr ? '🟢 متصل (-15..-24)' : '🟢 Connected';
  if (status === 'warning') return isAr ? '🟡 تحذير (-25..-27)' : '🟡 Weak Signal';
  if (status === 'dying_gasp') return isAr ? '🔴 مقطوع (كهرباء ⚡)' : '🔴 Dying Gasp ⚡';
  return isAr ? '🔴 مقطوع (LOS)' : '🔴 Fiber Cut LOS';
}

function getSplitterPortCount(ratio: FtthSplitterRatio): number {
  if (ratio === '1:4') return 4;
  if (ratio === '1:8') return 8;
  if (ratio === '1:16') return 16;
  if (ratio === '1:64') return 64;
  return 32;
}

function buildFtthWhatsAppUrl(
  sub: FtthSubscriber,
  effectiveStatus: FtthOpticalStatus,
  isAr: boolean
): string {
  const digits = sub.phone.replace(/[^\d]/g, '');
  let msg: string;
  if (effectiveStatus === 'dying_gasp') {
    msg = isAr
      ? `مرحباً ${sub.fullName}، نود إعلامك برصد انقطاع كهربائي (Dying Gasp) على جهاز الألياف الضوئية الخاص بك (${sub.pppoeUsername})، يرجى التأكد من تغذية الراوتر بالكهرباء.`
      : `Hello ${sub.fullName}, we detected a power outage (Dying Gasp) on your FTTH ONT (${sub.pppoeUsername}). Please verify ONT power supply.`;
  } else if (effectiveStatus === 'los') {
    msg = isAr
      ? `مرحباً ${sub.fullName}، تم رصد انقطاع في إشارة الألياف الضوئية (LOS) لاشتراكك (${sub.pppoeUsername}). فريق الصيانة الميداني سيتابع العلبة ${sub.fatBoxId} فوراً.`
      : `Hello ${sub.fullName}, we detected an optical fiber signal loss (LOS) on your line (${sub.pppoeUsername}). Our field team is inspecting box ${sub.fatBoxId}.`;
  } else {
    msg = isAr
      ? `مرحباً ${sub.fullName}، تذكير ودي باشتراك الألياف الضوئية (${sub.planName}) — اسم الدخول: ${sub.pppoeUsername}. نتمنى لكم خدمة سريعة ومستقرة.`
      : `Hello ${sub.fullName}, friendly billing/service reminder for your FTTH Fiber plan (${sub.planName}) — PPPoE: ${sub.pppoeUsername}.`;
  }
  return `https://wa.me/${digits}?text=${encodeURIComponent(msg)}`;
}

function buildDefaultEightPonPorts(olt: FtthOltDevice): FtthPonPort[] {
  const presets = [
    { online: 14, total: 16, tx: 5.2 },
    { online: 11, total: 16, tx: 4.9 },
    { online: 15, total: 16, tx: 5.1 },
    { online: 8, total: 16, tx: 4.8 },
    { online: 12, total: 16, tx: 5.0 },
    { online: 6, total: 16, tx: 4.7 },
    { online: 9, total: 16, tx: 5.3 },
    { online: 3, total: 16, tx: 4.6 },
  ];
  return presets.map((preset, idx) => ({
    id: `${olt.id}_pon${idx}`,
    oltId: olt.id,
    slotPort: `0/1/${idx}`,
    txPowerDbm: preset.tx,
    onlineOnts: preset.online,
    totalOnts: preset.total,
    status: 'up',
  }));
}

export const FtthCoreModule: React.FC<FtthCoreModuleProps> = ({
  lang,
  mode,
  activeRouter,
  tenantUuid,
  initialTab,
  forcedTab,
  hideHeader = false,
  readOnly = false,
  onTabChange,
  onSaveToVault,
}) => {
  const isAr = lang === 'ar';
  const [activeTab, setActiveTabState] = useState<FtthTab>(
    forcedTab || initialTab || 'olt_connect'
  );
  const setActiveTab = useCallback(
    (next: FtthTab) => {
      setActiveTabState(next);
      onTabChange?.(next);
    },
    [onTabChange]
  );

  useEffect(() => {
    if (forcedTab) {
      setActiveTabState(forcedTab);
    } else if (initialTab) {
      setActiveTabState(initialTab);
    }
  }, [initialTab, forcedTab]);
  const resolvedTab = forcedTab ?? activeTab;
  const [ftthData, setFtthData] = useState<FtthTenantData>({
    olts: {},
    pon_ports: {},
    discovered_onts: {},
    subscribers: {},
    fat_boxes: {},
    field_tickets: {},
  });
  const [loadingCloud, setLoadingCloud] = useState(true);
  const [syncingOltId, setSyncingOltId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  // Tab 1: Add/Edit OLT form
  const [showOltForm, setShowOltForm] = useState(true);
  const [oltEditingId, setOltEditingId] = useState<string | null>(null);
  const [oltName, setOltName] = useState('');
  const [oltVendor, setOltVendor] = useState<FtthOltVendor>('Huawei');
  const [oltProtocol, setOltProtocol] = useState<OltProtocol>('telnet');
  const [oltIp, setOltIp] = useState('10.200.1.2');
  const [oltPort, setOltPort] = useState(23);
  const [oltUser, setOltUser] = useState('admin');
  const [oltPass, setOltPass] = useState('');

  // Tab 1 Modal: 1-Click Authorize & Provision Discovered ONT
  const [authOntTarget, setAuthOntTarget] = useState<FtthDiscoveredOnt | null>(null);
  const [authFullName, setAuthFullName] = useState('');
  const [authPhone, setAuthPhone] = useState('+9639');
  const [authPppUser, setAuthPppUser] = useState('');
  const [authPppPass, setAuthPppPass] = useState('123456');
  const [authPlan, setAuthPlan] = useState('FTTH-100M');
  const [authStaticIp, setAuthStaticIp] = useState('10.20.0.50');
  const [authFatBoxId, setAuthFatBoxId] = useState('FAT-01');
  const [authPortNum, setAuthPortNum] = useState(1);
  const [authVlanId, setAuthVlanId] = useState(110);
  const [authGps, setAuthGps] = useState('36.2021, 37.1343');
  const [authSubmitting, setAuthSubmitting] = useState(false);

  // Tab 2: FTTH Subscribers CRUD + Radar filters + Wi-Fi Modal
  const [subEditingId, setSubEditingId] = useState<string | null>(null);
  const [showSubForm, setShowSubForm] = useState(true);
  const [subName, setSubName] = useState('');
  const [subPhone, setSubPhone] = useState('+9639');
  const [subPppUser, setSubPppUser] = useState('');
  const [subPppPass, setSubPppPass] = useState('123456');
  const [subPlan, setSubPlan] = useState('FTTH-100M');
  const [subStaticIp, setSubStaticIp] = useState('');
  const [subOntSerial, setSubOntSerial] = useState('');
  const [subPonPort, setSubPonPort] = useState('0/1/0');
  const [subFatBoxId, setSubFatBoxId] = useState('');
  const [subPortNum, setSubPortNum] = useState(1);
  const [subVlanId, setSubVlanId] = useState(110);
  const [subGps, setSubGps] = useState('36.2021, 37.1343');
  const [subRxDbm, setSubRxDbm] = useState<string>('-19.5');
  const [subTxDbm, setSubTxDbm] = useState<string>('2.1');
  const [subStatus, setSubStatus] = useState<FtthOpticalStatus>('online');
  const [subSearch, setSubSearch] = useState('');
  const [subFilter, setSubFilter] = useState<'all' | 'online' | 'warning' | 'dying_gasp' | 'los'>(
    'all'
  );
  const [provisionPreview, setProvisionPreview] = useState<{ title: string; script: string } | null>(
    null
  );
  const [busySubId, setBusySubId] = useState<string | null>(null);

  // Remote Wi-Fi Change Modal
  const [wifiModalSub, setWifiModalSub] = useState<FtthSubscriber | null>(null);
  const [wifiSsid, setWifiSsid] = useState('');
  const [wifiPassword, setWifiPassword] = useState('');
  const [wifiSaving, setWifiSaving] = useState(false);

  // Tab 3: FAT Distribution Boxes
  const [fatEditingId, setFatEditingId] = useState<string | null>(null);
  const [fatCode, setFatCode] = useState('');
  const [fatName, setFatName] = useState('');
  const [fatAddress, setFatAddress] = useState('');
  const [fatRatio, setFatRatio] = useState<FtthSplitterRatio>('1:16');
  const [fatPonPort, setFatPonPort] = useState('0/1/0');
  const [fatGps, setFatGps] = useState('36.2025, 37.1350');
  const [fatPortClickMode, setFatPortClickMode] = useState<'inspect' | 'toggle_fault'>('inspect');
  const [fatSearch, setFatSearch] = useState('');
  const [onlyWeakBelow26, setOnlyWeakBelow26] = useState(false);

  // Tab 4: Field Maintenance Tickets
  const [ticketIssueType, setTicketIssueType] =
    useState<FtthFieldTicket['issueType']>('fiber_cut');
  const [ticketPriority, setTicketPriority] = useState<FtthFieldTicket['priority']>('high');
  const [ticketSubId, setTicketSubId] = useState('');
  const [ticketFatId, setTicketFatId] = useState('');
  const [ticketTech, setTicketTech] = useState('');
  const [ticketGps, setTicketGps] = useState('36.2025, 37.1350');
  const [ticketPreDbm, setTicketPreDbm] = useState('-34.0');
  const [ticketPostDbm, setTicketPostDbm] = useState('');
  const [ticketDesc, setTicketDesc] = useState('');

  // Tab 5: FTTH Optical Loss & Splitter Budget Calculator
  const [calcOltTx, setCalcOltTx] = useState(5);
  const [calcDistanceKm, setCalcDistanceKm] = useState(4.5);
  const [calcPrimaryRatio, setCalcPrimaryRatio] = useState<CalculatorSplitterRatio>('1:8');
  const [calcSecondaryRatio, setCalcSecondaryRatio] = useState<'none' | CalculatorSplitterRatio>(
    '1:8'
  );
  const [calcSplices, setCalcSplices] = useState(4);
  const [calcConnectors, setCalcConnectors] = useState(4);

  const loadFromFirebase = useCallback(async () => {
    setLoadingCloud(true);
    const res = await cloudFetchFtthData(tenantUuid);
    setLoadingCloud(false);
    if (res.ok) {
      setFtthData(res.data);
    }
  }, [tenantUuid]);

  useEffect(() => {
    void loadFromFirebase();
  }, [loadFromFirebase]);

  const olts = useMemo(
    () =>
      Object.values(ftthData.olts).sort((a, b) =>
        (b.createdAt || '').localeCompare(a.createdAt || '')
      ),
    [ftthData.olts]
  );

  const ponPorts = useMemo(() => {
    const raw = Object.values(ftthData.pon_ports);
    if (raw.length > 0) {
      return [...raw].sort((a, b) => a.slotPort.localeCompare(b.slotPort));
    }
    return [];
  }, [ftthData.pon_ports]);

  const discoveredOnts = useMemo(
    () => Object.values(ftthData.discovered_onts),
    [ftthData.discovered_onts]
  );

  const subscribers = useMemo(
    () =>
      Object.values(ftthData.subscribers).sort((a, b) =>
        (b.createdAt || '').localeCompare(a.createdAt || '')
      ),
    [ftthData.subscribers]
  );

  const fatBoxes = useMemo(
    () =>
      Object.values(ftthData.fat_boxes).sort((a, b) =>
        (a.code || '').localeCompare(b.code || '')
      ),
    [ftthData.fat_boxes]
  );

  const fieldTickets = useMemo(
    () =>
      Object.values(ftthData.field_tickets).sort((a, b) =>
        (b.createdAt || '').localeCompare(a.createdAt || '')
      ),
    [ftthData.field_tickets]
  );

  const radar = useMemo(() => summarizeFtthOutageRadar(subscribers), [subscribers]);

  const flaggedWeakOnus = useMemo(
    () =>
      subscribers
        .map((sub) => ({
          sub,
          diag: diagnoseOnuSignalHealth(sub.rxPowerDbm, sub.opticalStatus),
        }))
        .filter((item) => item.diag.isWeakBelow26 || item.diag.severity !== 'healthy'),
    [subscribers]
  );

  const filteredFatBoxes = useMemo(() => {
    const q = fatSearch.trim().toLowerCase();
    if (!q) return fatBoxes;
    return fatBoxes.filter(
      (b) =>
        b.code.toLowerCase().includes(q) ||
        b.name.toLowerCase().includes(q) ||
        (b.address || '').toLowerCase().includes(q) ||
        b.ponPort.toLowerCase().includes(q)
    );
  }, [fatBoxes, fatSearch]);

  const opticalBudgetResult = useMemo(
    () =>
      calculateFtthOpticalLoss({
        oltTxDbm: calcOltTx,
        distanceKm: calcDistanceKm,
        splitterRatio: calcPrimaryRatio,
        secondarySplitterRatio: calcSecondaryRatio,
        spliceCount: calcSplices,
        connectorCount: calcConnectors,
      }),
    [calcOltTx, calcDistanceKm, calcPrimaryRatio, calcSecondaryRatio, calcSplices, calcConnectors]
  );

  const filteredSubscribers = useMemo(() => {
    const q = subSearch.trim().toLowerCase();
    return subscribers.filter((sub) => {
      const effectiveStatus = classifyOpticalStatus(sub.rxPowerDbm, sub.opticalStatus);
      if (onlyWeakBelow26) {
        const diag = diagnoseOnuSignalHealth(sub.rxPowerDbm, sub.opticalStatus);
        if (!diag.isWeakBelow26) return false;
      }
      if (subFilter !== 'all' && effectiveStatus !== subFilter) return false;
      if (!q) return true;
      return (
        sub.fullName.toLowerCase().includes(q) ||
        sub.pppoeUsername.toLowerCase().includes(q) ||
        sub.ontSerialNumber.toLowerCase().includes(q) ||
        sub.staticIp.toLowerCase().includes(q) ||
        sub.fatBoxId.toLowerCase().includes(q) ||
        (sub.ponPort || '').toLowerCase().includes(q)
      );
    });
  }, [subscribers, subSearch, subFilter, onlyWeakBelow26]);

  const openTicketCount = useMemo(
    () => fieldTickets.filter((t) => t.status !== 'resolved').length,
    [fieldTickets]
  );

  // === Tab 1 Handlers ===

  const resetOltForm = () => {
    setOltEditingId(null);
    setOltName('');
    setOltVendor('Huawei');
    setOltProtocol('telnet');
    setOltIp('10.200.1.2');
    setOltPort(23);
    setOltUser('admin');
    setOltPass('');
  };

  const handleProtocolChange = (proto: OltProtocol) => {
    setOltProtocol(proto);
    setOltPort(PROTOCOL_DEFAULT_PORT[proto]);
  };

  const handleEditOlt = (olt: FtthOltDevice) => {
    if (readOnly) return;
    setOltEditingId(olt.id);
    setOltName(olt.name);
    setOltVendor(olt.vendor);
    setOltProtocol(olt.protocol || (olt.port === 22 ? 'ssh' : olt.port === 161 ? 'snmp' : 'telnet'));
    setOltIp(olt.localIp);
    setOltPort(olt.port);
    setOltUser(olt.username);
    setOltPass(olt.password);
    setShowOltForm(true);
  };

  const handleSaveOlt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) return;
    const cleanName = sanitizeInput(oltName);
    const cleanIp = sanitizeInput(oltIp);
    const cleanUser = sanitizeInput(oltUser);
    if (!cleanName || !cleanIp || !cleanUser) {
      setNotice({
        ok: false,
        text: isAr
          ? 'يرجى إدخال اسم الـ OLT وعنوان IP واسم المستخدم.'
          : 'Please enter OLT name, local IP, and username.',
      });
      return;
    }
    const existing = oltEditingId ? ftthData.olts[oltEditingId] : undefined;
    const newOlt: FtthOltDevice = {
      id: oltEditingId || `olt_${generateUUID().slice(0, 8)}`,
      name: cleanName,
      vendor: oltVendor,
      localIp: cleanIp,
      protocol: oltProtocol,
      port: Math.max(1, Math.min(65535, Number(oltPort) || PROTOCOL_DEFAULT_PORT[oltProtocol])),
      username: cleanUser,
      password: oltPass.trim() || existing?.password || '',
      status: existing?.status || 'online',
      ponPortsCount: existing?.ponPortsCount || 8,
      lastSyncedAt: existing?.lastSyncedAt,
      createdAt: existing?.createdAt || new Date().toISOString(),
    };
    setFtthData((prev) => ({
      ...prev,
      olts: { ...prev.olts, [newOlt.id]: newOlt },
    }));
    const res = await cloudPutFtthItem(tenantUuid, 'olts', newOlt.id, newOlt);
    resetOltForm();
    setNotice({
      ok: res.ok,
      text: res.ok
        ? isAr
          ? `تم حفظ جهاز OLT (${newOlt.name}) في /ftth_data/${tenantUuid}/olts ✅`
          : `Saved OLT (${newOlt.name}) to /ftth_data/${tenantUuid}/olts ✅`
        : res.error || 'Failed to save OLT to Firebase RTDB',
    });
  };

  const handleDeleteOlt = async (olt: FtthOltDevice) => {
    if (readOnly) return;
    setFtthData((prev) => {
      const nextOlts = { ...prev.olts };
      delete nextOlts[olt.id];
      return { ...prev, olts: nextOlts };
    });
    await cloudDeleteFtthItem(tenantUuid, 'olts', olt.id);
    if (oltEditingId === olt.id) resetOltForm();
    setNotice({
      ok: true,
      text: isAr ? `تم حذف الـ OLT (${olt.name}).` : `Removed OLT (${olt.name}).`,
    });
  };

  const handleAutoSyncOlt = async (olt: FtthOltDevice) => {
    if (readOnly) return;
    setSyncingOltId(olt.id);
    const cmdRes = await cloudSendFtthOltCommand(tenantUuid, {
      id: `cmd_${Date.now()}`,
      oltId: olt.id,
      oltName: olt.name,
      vendor: olt.vendor,
      action: 'SYNC_OPTICAL_SIGNALS',
      payload: { localIp: olt.localIp, protocol: olt.protocol || 'telnet', port: olt.port },
      status: 'pending',
      requestedAt: Date.now(),
    });

    const refreshed = await cloudFetchFtthData(tenantUuid);
    if (refreshed.ok) {
      const existingPortsForOlt = Object.values(refreshed.data.pon_ports).filter(
        (p) => p.oltId === olt.id
      );
      const existingOntsForOlt = Object.values(refreshed.data.discovered_onts).filter(
        (o) => o.oltId === olt.id
      );

      const updatedOlt: FtthOltDevice = {
        ...olt,
        status: 'online',
        lastSyncedAt: Date.now(),
      };
      const nextOlts = { ...refreshed.data.olts, [olt.id]: updatedOlt };
      void cloudPutFtthItem(tenantUuid, 'olts', olt.id, updatedOlt);

      if (mode === 'sandbox') {
        const defaultPorts = buildDefaultEightPonPorts(olt);
        const nextPorts = { ...refreshed.data.pon_ports };
        for (const p of defaultPorts) {
          if (!existingPortsForOlt.some((ex) => ex.slotPort === p.slotPort)) {
            nextPorts[p.id] = p;
          }
        }
        const nextOnts = { ...refreshed.data.discovered_onts };
        if (existingOntsForOlt.length === 0) {
          const sampleOnts: FtthDiscoveredOnt[] = [
            {
              id: `${olt.id}_ont1`,
              oltId: olt.id,
              ponPort: '0/1/0',
              serialNumber: '485754439B21F401',
              vendor: olt.vendor,
              rxPowerDbm: -19.4,
              txPowerDbm: 2.1,
              distanceMeters: 1420,
              state: 'unconfigured',
              discoveredAt: new Date().toISOString(),
            },
            {
              id: `${olt.id}_ont2`,
              oltId: olt.id,
              ponPort: '0/1/2',
              serialNumber: '5A544547C88109A2',
              vendor: olt.vendor,
              rxPowerDbm: -25.8,
              txPowerDbm: 1.9,
              distanceMeters: 2850,
              state: 'unconfigured',
              discoveredAt: new Date().toISOString(),
            },
            {
              id: `${olt.id}_ont3`,
              oltId: olt.id,
              ponPort: '0/1/4',
              serialNumber: '48575443D9910F11',
              vendor: olt.vendor,
              rxPowerDbm: -21.2,
              txPowerDbm: 2.3,
              distanceMeters: 980,
              state: 'unconfigured',
              discoveredAt: new Date().toISOString(),
            },
          ];
          for (const o of sampleOnts) nextOnts[o.id] = o;
        }
        setFtthData({
          ...refreshed.data,
          olts: nextOlts,
          pon_ports: nextPorts,
          discovered_onts: nextOnts,
        });
      } else {
        setFtthData({ ...refreshed.data, olts: nextOlts });
      }
    }

    setSyncingOltId(null);
    setNotice({
      ok: cmdRes.ok,
      text: cmdRes.ok
        ? isAr
          ? `تم مزامنة منافذ PON 1..8 واكتشاف أجهزة ONT للـ OLT (${olt.name}) ⚡`
          : `Synced PON 1..8 utilization & ONT discovery for ${olt.name} ⚡`
        : cmdRes.error || 'Sync failed',
    });
  };

  const openAuthorizeOntModal = (ont: FtthDiscoveredOnt) => {
    if (readOnly) return;
    setAuthOntTarget(ont);
    setAuthFullName('');
    setAuthPhone('+9639');
    const cleanSuffix = ont.serialNumber.slice(-4).toLowerCase();
    setAuthPppUser(`ftth_${cleanSuffix}`);
    setAuthPppPass('123456');
    setAuthPlan('FTTH-100M');
    setAuthStaticIp(`10.20.0.${Math.min(250, 20 + subscribers.length)}`);
    setAuthFatBoxId(fatBoxes[0]?.code || 'FAT-01');
    setAuthPortNum(1);
    setAuthVlanId(110);
    setAuthGps(fatBoxes[0]?.gpsCoords || '36.2021, 37.1343');
  };

  const handleConfirmAuthorizeOnt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly || !authOntTarget) return;
    const cleanName = sanitizeInput(authFullName);
    const cleanUser = sanitizeInput(authPppUser).replace(/\s+/g, '_');
    if (!cleanName || !cleanUser) {
      setNotice({
        ok: false,
        text: isAr
          ? 'يرجى إدخال اسم المشترك واسم دخول PPPoE لتفعيل الـ ONT.'
          : 'Please enter subscriber full name and PPPoE username.',
      });
      return;
    }

    setAuthSubmitting(true);
    const targetOlt = olts.find((o) => o.id === authOntTarget.oltId) || olts[0];
    const vendor: FtthOltVendor = targetOlt?.vendor || authOntTarget.vendor || 'Huawei';
    const newSub: FtthSubscriber = {
      id: `ftth_sub_${generateUUID().slice(0, 8)}`,
      fullName: cleanName,
      phone: sanitizeInput(authPhone),
      pppoeUsername: cleanUser,
      pppoePassword: authPppPass.trim() || '123456',
      planName: sanitizeInput(authPlan) || 'FTTH-100M',
      staticIp: sanitizeInput(authStaticIp),
      ontSerialNumber: authOntTarget.serialNumber.toUpperCase(),
      fatBoxId: sanitizeInput(authFatBoxId) || 'FAT-01',
      portNumber: Math.max(1, Math.min(32, Number(authPortNum) || 1)),
      gpsCoords: sanitizeInput(authGps),
      rxPowerDbm: authOntTarget.rxPowerDbm,
      txPowerDbm: authOntTarget.txPowerDbm ?? null,
      opticalStatus: classifyOpticalStatus(authOntTarget.rxPowerDbm),
      oltId: targetOlt?.id,
      ponPort: authOntTarget.ponPort,
      vlanId: Math.max(1, Math.min(4094, Number(authVlanId) || 110)),
      createdAt: new Date().toISOString(),
      updatedAt: Date.now(),
    };

    const script = buildFtthProvisioningScript({
      vendor,
      ponPort: newSub.ponPort || '0/1/0',
      ontSerial: newSub.ontSerialNumber,
      vlanId: newSub.vlanId || 110,
      profile: newSub.planName,
      pppoeUser: newSub.pppoeUsername,
      pppoePass: newSub.pppoePassword,
      staticIp: newSub.staticIp,
    });

    setFtthData((prev) => {
      const nextDiscovered = { ...prev.discovered_onts };
      delete nextDiscovered[authOntTarget.id];
      return {
        ...prev,
        discovered_onts: nextDiscovered,
        subscribers: { ...prev.subscribers, [newSub.id]: newSub },
      };
    });

    await Promise.all([
      cloudPutFtthItem(tenantUuid, 'subscribers', newSub.id, newSub),
      cloudDeleteFtthItem(tenantUuid, 'discovered_onts', authOntTarget.id),
      cloudSendFtthOltCommand(tenantUuid, {
        id: `auth_${Date.now()}`,
        oltId: targetOlt?.id || 'default_olt',
        oltName: targetOlt?.name || 'Primary OLT',
        vendor,
        action: 'PROVISION_ONT',
        payload: {
          ontSerial: newSub.ontSerialNumber,
          ponPort: newSub.ponPort || '0/1/0',
          vlanId: newSub.vlanId || 110,
          pppoeUsername: newSub.pppoeUsername,
          staticIp: newSub.staticIp,
        },
        status: 'pending',
        requestedAt: Date.now(),
      }),
    ]);

    if (mode === 'live') {
      const safeUser = sanitizeRouterOsInput(newSub.pppoeUsername);
      const safePass = sanitizeRouterOsInput(newSub.pppoePassword);
      const safeStaticIp = sanitizeRouterOsInput(newSub.staticIp);
      const safeSerial = sanitizeRouterOsInput(newSub.ontSerialNumber);
      const bngLine = safeStaticIp
        ? `/ppp secret add name="${safeUser}" password="${safePass}" service=pppoe remote-address=${safeStaticIp} comment="FTTH:${safeSerial}"`
        : `/ppp secret add name="${safeUser}" password="${safePass}" service=pppoe comment="FTTH:${safeSerial}"`;
      await cloudSendAndAwaitRouterCommand(tenantUuid, activeRouter.id, bngLine);
    }

    setAuthSubmitting(false);
    setAuthOntTarget(null);
    setProvisionPreview({
      title: `${vendor} ONT Authorized & Provisioned — ${newSub.fullName} (${newSub.ontSerialNumber})`,
      script,
    });
    setNotice({
      ok: true,
      text: isAr
        ? `تم تفعيل الـ ONT (${newSub.ontSerialNumber}) وحفظ المشترك ${newSub.fullName} ⚡`
        : `Authorized ONT (${newSub.ontSerialNumber}) and provisioned ${newSub.fullName} ⚡`,
    });
  };

  // === Tab 2 Handlers ===

  const resetSubscriberForm = () => {
    setSubEditingId(null);
    setSubName('');
    setSubPhone('+9639');
    setSubPppUser('');
    setSubPppPass('123456');
    setSubPlan('FTTH-100M');
    setSubStaticIp('');
    setSubOntSerial('');
    setSubPonPort('0/1/0');
    setSubFatBoxId('');
    setSubPortNum(1);
    setSubVlanId(110);
    setSubGps('36.2021, 37.1343');
    setSubRxDbm('-19.5');
    setSubTxDbm('2.1');
    setSubStatus('online');
  };

  const handleSaveSubscriber = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) return;
    const cleanName = sanitizeInput(subName);
    const cleanPppUser = sanitizeInput(subPppUser).replace(/\s+/g, '_');
    const cleanOnt = sanitizeInput(subOntSerial).toUpperCase();
    if (!cleanName || !cleanPppUser || !cleanOnt) {
      setNotice({
        ok: false,
        text: isAr
          ? 'يرجى تعبئة الاسم الكامل، اسم PPPoE، ورقم سيريال الـ ONT.'
          : 'Please fill Full Name, PPPoE Username, and ONT Serial Number.',
      });
      return;
    }

    const parsedRx =
      subStatus === 'los' || subStatus === 'dying_gasp'
        ? null
        : subRxDbm.trim() === ''
        ? null
        : Number(subRxDbm);
    const parsedTx =
      subStatus === 'los' || subStatus === 'dying_gasp'
        ? null
        : subTxDbm.trim() === ''
        ? null
        : Number(subTxDbm);
    const computedStatus = classifyOpticalStatus(
      Number.isFinite(parsedRx) ? parsedRx : null,
      subStatus
    );

    const existing = subEditingId ? ftthData.subscribers[subEditingId] : undefined;
    const matchedBox = fatBoxes.find((b) => b.code === subFatBoxId || b.id === subFatBoxId);
    const entry: FtthSubscriber = {
      id: subEditingId || `ftth_sub_${generateUUID().slice(0, 8)}`,
      fullName: cleanName,
      phone: sanitizeInput(subPhone),
      pppoeUsername: cleanPppUser,
      pppoePassword: subPppPass.trim() || '123456',
      planName: sanitizeInput(subPlan) || 'FTTH-100M',
      staticIp: sanitizeInput(subStaticIp),
      ontSerialNumber: cleanOnt,
      fatBoxId: sanitizeInput(subFatBoxId) || fatBoxes[0]?.code || 'FAT-01',
      portNumber: Math.max(1, Math.min(32, Number(subPortNum) || 1)),
      gpsCoords: sanitizeInput(subGps),
      rxPowerDbm: Number.isFinite(parsedRx) ? parsedRx : null,
      txPowerDbm: Number.isFinite(parsedTx) ? parsedTx : null,
      opticalStatus: computedStatus,
      oltId: existing?.oltId || olts[0]?.id,
      ponPort: sanitizeInput(subPonPort) || matchedBox?.ponPort || '0/1/0',
      vlanId: Math.max(1, Math.min(4094, Number(subVlanId) || existing?.vlanId || 110)),
      createdAt: existing?.createdAt || new Date().toISOString(),
      updatedAt: Date.now(),
    };

    setFtthData((prev) => ({
      ...prev,
      subscribers: { ...prev.subscribers, [entry.id]: entry },
    }));
    const res = await cloudPutFtthItem(tenantUuid, 'subscribers', entry.id, entry);
    setNotice({
      ok: res.ok,
      text: res.ok
        ? isAr
          ? `تم حفظ مشترك الفايبر (${entry.fullName}) في Firebase RTDB ✅`
          : `Saved FTTH subscriber (${entry.fullName}) to Firebase RTDB ✅`
        : res.error || 'Failed to save subscriber',
    });
    resetSubscriberForm();
  };

  const handleEditSubscriber = (sub: FtthSubscriber) => {
    if (readOnly) return;
    setSubEditingId(sub.id);
    setShowSubForm(true);
    setSubName(sub.fullName);
    setSubPhone(sub.phone);
    setSubPppUser(sub.pppoeUsername);
    setSubPppPass(sub.pppoePassword);
    setSubPlan(sub.planName);
    setSubStaticIp(sub.staticIp);
    setSubOntSerial(sub.ontSerialNumber);
    setSubPonPort(sub.ponPort || '0/1/0');
    setSubFatBoxId(sub.fatBoxId);
    setSubPortNum(sub.portNumber);
    setSubVlanId(sub.vlanId || 110);
    setSubGps(sub.gpsCoords);
    setSubRxDbm(sub.rxPowerDbm !== null ? String(sub.rxPowerDbm) : '');
    setSubTxDbm(sub.txPowerDbm !== null && sub.txPowerDbm !== undefined ? String(sub.txPowerDbm) : '');
    setSubStatus(sub.opticalStatus);
    setActiveTab('subscribers');
  };

  const handleDeleteSubscriber = async (sub: FtthSubscriber) => {
    if (readOnly) return;
    setFtthData((prev) => {
      const next = { ...prev.subscribers };
      delete next[sub.id];
      return { ...prev, subscribers: next };
    });
    await cloudDeleteFtthItem(tenantUuid, 'subscribers', sub.id);
    setNotice({
      ok: true,
      text: isAr ? `تم حذف المشترك ${sub.fullName}.` : `Deleted subscriber ${sub.fullName}.`,
    });
  };

  const handleOneClickProvision = async (sub: FtthSubscriber) => {
    if (readOnly) return;
    setBusySubId(sub.id);
    const targetOlt = olts.find((o) => o.id === sub.oltId) || olts[0];
    const vendor: FtthOltVendor = targetOlt?.vendor || 'Huawei';
    const script = buildFtthProvisioningScript({
      vendor,
      ponPort: sub.ponPort || '0/1/0',
      ontSerial: sub.ontSerialNumber,
      vlanId: sub.vlanId || 110,
      profile: sub.planName,
      pppoeUser: sub.pppoeUsername,
      pppoePass: sub.pppoePassword,
      staticIp: sub.staticIp,
    });

    await cloudSendFtthOltCommand(tenantUuid, {
      id: `prov_${Date.now()}`,
      oltId: targetOlt?.id || 'default_olt',
      oltName: targetOlt?.name || 'Primary OLT',
      vendor,
      action: 'PROVISION_ONT',
      payload: {
        ontSerial: sub.ontSerialNumber,
        pppoeUsername: sub.pppoeUsername,
        staticIp: sub.staticIp,
        vlanId: sub.vlanId || 110,
      },
      status: 'pending',
      requestedAt: Date.now(),
    });

    if (mode === 'live') {
      const safeUser = sanitizeRouterOsInput(sub.pppoeUsername);
      const safePass = sanitizeRouterOsInput(sub.pppoePassword);
      const safeStaticIp = sanitizeRouterOsInput(sub.staticIp);
      const safeSerial = sanitizeRouterOsInput(sub.ontSerialNumber);
      const bngLine = safeStaticIp
        ? `/ppp secret add name="${safeUser}" password="${safePass}" service=pppoe remote-address=${safeStaticIp} comment="FTTH:${safeSerial}"`
        : `/ppp secret add name="${safeUser}" password="${safePass}" service=pppoe comment="FTTH:${safeSerial}"`;
      await cloudSendAndAwaitRouterCommand(tenantUuid, activeRouter.id, bngLine);
    }

    setProvisionPreview({
      title: `${vendor} One-Click Provisioning — ${sub.fullName} (${sub.ontSerialNumber})`,
      script,
    });
    setBusySubId(null);
    setNotice({
      ok: true,
      text: isAr
        ? `تم إرسال أمر التجهيز التلقائي للـ ONT (${sub.ontSerialNumber}) وحساب PPPoE ⚡`
        : `Dispatched 1-Click Provisioning for ONT (${sub.ontSerialNumber}) & PPPoE ⚡`,
    });
  };

  const handleRemoteRebootOnt = async (sub: FtthSubscriber) => {
    if (readOnly) return;
    setBusySubId(sub.id);
    const targetOlt = olts.find((o) => o.id === sub.oltId) || olts[0];
    const res = await cloudSendFtthOltCommand(tenantUuid, {
      id: `reboot_${Date.now()}`,
      oltId: targetOlt?.id || 'default_olt',
      oltName: targetOlt?.name || 'Primary OLT',
      vendor: targetOlt?.vendor || 'Huawei',
      action: 'REBOOT_ONT',
      payload: { ontSerial: sub.ontSerialNumber, ponPort: sub.ponPort || '0/1/0' },
      status: 'pending',
      requestedAt: Date.now(),
    });
    setBusySubId(null);
    setNotice({
      ok: res.ok,
      text: res.ok
        ? isAr
          ? `تم إرسال أمر إعادة تشغيل الـ ONT (${sub.ontSerialNumber}) عن بُعد 🔄`
          : `Sent remote ONT reboot command for ${sub.ontSerialNumber} 🔄`
        : res.error || 'Failed to send reboot command',
    });
  };

  const openWifiChangeModal = (sub: FtthSubscriber) => {
    if (readOnly) return;
    setWifiModalSub(sub);
    setWifiSsid(`${sub.pppoeUsername}_5G`);
    setWifiPassword('');
  };

  const handleConfirmWifiChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly || !wifiModalSub) return;
    const cleanSsid = sanitizeInput(wifiSsid);
    const cleanPass = wifiPassword.trim();
    if (!cleanSsid || cleanPass.length < 8) {
      setNotice({
        ok: false,
        text: isAr
          ? 'يرجى إدخال اسم الشبكة وكلمة مرور لا تقل عن 8 أحرف.'
          : 'Please enter an SSID and a Wi-Fi password of at least 8 characters.',
      });
      return;
    }

    setWifiSaving(true);
    const targetOlt = olts.find((o) => o.id === wifiModalSub.oltId) || olts[0];
    const res = await cloudSendFtthOltCommand(tenantUuid, {
      id: `wifi_${Date.now()}`,
      oltId: targetOlt?.id || 'default_olt',
      oltName: targetOlt?.name || 'Primary OLT',
      vendor: targetOlt?.vendor || 'Huawei',
      action: 'UPDATE_WIFI',
      payload: {
        ontSerial: wifiModalSub.ontSerialNumber,
        ponPort: wifiModalSub.ponPort || '0/1/0',
        ssid: cleanSsid,
        wifiPassword: cleanPass,
      },
      status: 'pending',
      requestedAt: Date.now(),
    });
    setWifiSaving(false);
    setWifiModalSub(null);
    setNotice({
      ok: res.ok,
      text: res.ok
        ? isAr
          ? `تم إرسال تعديل الواي فاي (${cleanSsid}) للـ ONT (${wifiModalSub.ontSerialNumber}) 📶`
          : `Sent remote Wi-Fi SSID/Password update (${cleanSsid}) to ONT (${wifiModalSub.ontSerialNumber}) 📶`
        : res.error || 'Failed to update ONT Wi-Fi',
    });
  };

  // === Tab 3 Handlers: FAT Distribution Boxes ===

  const resetFatForm = () => {
    setFatEditingId(null);
    setFatCode('');
    setFatName('');
    setFatAddress('');
    setFatRatio('1:16');
    setFatPonPort('0/1/0');
    setFatGps('36.2025, 37.1350');
  };

  const handleEditFatBox = (box: FtthFatBox) => {
    if (readOnly) return;
    setFatEditingId(box.id);
    setFatCode(box.code);
    setFatName(box.name);
    setFatAddress(box.address || '');
    setFatRatio(box.splitterRatio);
    setFatPonPort(box.ponPort);
    setFatGps(box.gpsCoords);
  };

  const handleSaveFatBox = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) return;
    const cleanCode = sanitizeInput(fatCode).toUpperCase();
    const cleanName = sanitizeInput(fatName);
    if (!cleanCode || !cleanName) {
      setNotice({
        ok: false,
        text: isAr
          ? 'يرجى إدخال رمز العلبة (مثل FAT-01) والموقع.'
          : 'Please enter FAT box code and location name.',
      });
      return;
    }
    const existing = fatEditingId ? ftthData.fat_boxes[fatEditingId] : undefined;
    const box: FtthFatBox = {
      id: fatEditingId || `fat_${generateUUID().slice(0, 8)}`,
      code: cleanCode,
      name: cleanName,
      address: sanitizeInput(fatAddress),
      splitterRatio: fatRatio,
      ponPort: sanitizeInput(fatPonPort) || '0/1/0',
      gpsCoords: sanitizeInput(fatGps),
      faultyPorts: existing?.faultyPorts || [],
      createdAt: existing?.createdAt || new Date().toISOString(),
    };
    setFtthData((prev) => ({
      ...prev,
      fat_boxes: { ...prev.fat_boxes, [box.id]: box },
    }));
    await cloudPutFtthItem(tenantUuid, 'fat_boxes', box.id, box);
    resetFatForm();
    setNotice({
      ok: true,
      text: isAr
        ? `تم حفظ علبة التوزيع ${box.code} (${box.splitterRatio}) ✅`
        : `Saved FAT box ${box.code} (${box.splitterRatio}) ✅`,
    });
  };

  const handleToggleFatPortFaulty = async (box: FtthFatBox, portNum: number) => {
    if (readOnly) return;
    const current = Array.isArray(box.faultyPorts) ? box.faultyPorts : [];
    const isFaulty = current.includes(portNum);
    const nextFaulty = isFaulty
      ? current.filter((p) => p !== portNum)
      : [...current, portNum].sort((a, b) => a - b);
    const updated: FtthFatBox = { ...box, faultyPorts: nextFaulty };
    setFtthData((prev) => ({
      ...prev,
      fat_boxes: { ...prev.fat_boxes, [box.id]: updated },
    }));
    await cloudPutFtthItem(tenantUuid, 'fat_boxes', box.id, updated);
    setNotice({
      ok: true,
      text: isAr
        ? isFaulty
          ? `تمت إزالة علامة العطل عن المنفذ #${portNum} في ${box.code}.`
          : `تم تحديد المنفذ #${portNum} كمنفذ معطوب (أحمر) في ${box.code}.`
        : isFaulty
        ? `Cleared faulty flag on ${box.code} Port #${portNum}.`
        : `Marked ${box.code} Port #${portNum} as Faulty.`,
    });
  };

  const handleDeleteFatBox = async (box: FtthFatBox) => {
    if (readOnly) return;
    setFtthData((prev) => {
      const next = { ...prev.fat_boxes };
      delete next[box.id];
      return { ...prev, fat_boxes: next };
    });
    await cloudDeleteFtthItem(tenantUuid, 'fat_boxes', box.id);
    if (fatEditingId === box.id) resetFatForm();
  };

  // === Tab 4 Handlers: Field Maintenance Tickets ===

  const handleSelectTicketSubscriber = (subId: string) => {
    setTicketSubId(subId);
    const subObj = subscribers.find((s) => s.id === subId);
    if (subObj) {
      if (subObj.fatBoxId) setTicketFatId(subObj.fatBoxId);
      if (subObj.gpsCoords) setTicketGps(subObj.gpsCoords);
      if (subObj.rxPowerDbm !== null) setTicketPreDbm(String(subObj.rxPowerDbm));
    }
  };

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) return;
    const cleanDesc = sanitizeInput(ticketDesc);
    if (!cleanDesc) {
      setNotice({
        ok: false,
        text: isAr ? 'يرجى كتابة وصف العطل الميداني.' : 'Please enter ticket description.',
      });
      return;
    }
    const subObj = subscribers.find((s) => s.id === ticketSubId);
    const parsedPre = ticketPreDbm.trim() !== '' ? Number(ticketPreDbm) : null;
    const parsedPost = ticketPostDbm.trim() !== '' ? Number(ticketPostDbm) : null;

    const ticket: FtthFieldTicket = {
      id: `tkt_${generateUUID().slice(0, 8)}`,
      subscriberId: subObj?.id,
      subscriberName: subObj?.fullName,
      fatBoxId: ticketFatId || subObj?.fatBoxId,
      gpsCoords: sanitizeInput(ticketGps) || subObj?.gpsCoords || '',
      preRepairDbm: Number.isFinite(parsedPre) ? parsedPre : null,
      postRepairDbm: Number.isFinite(parsedPost) ? parsedPost : null,
      issueType: ticketIssueType,
      priority: ticketPriority,
      status: 'open',
      description: cleanDesc,
      assignedTech: sanitizeInput(ticketTech),
      createdAt: new Date().toISOString(),
    };
    setFtthData((prev) => ({
      ...prev,
      field_tickets: { ...prev.field_tickets, [ticket.id]: ticket },
    }));
    await cloudPutFtthItem(tenantUuid, 'field_tickets', ticket.id, ticket);
    setTicketDesc('');
    setTicketPostDbm('');
    setNotice({
      ok: true,
      text: isAr ? 'تم فتح تذكرة الصيانة الميدانية ✅' : 'Field maintenance ticket created ✅',
    });
  };

  const handleUpdateTicket = async (ticket: FtthFieldTicket, patch: Partial<FtthFieldTicket>) => {
    if (readOnly) return;
    const updated: FtthFieldTicket = { ...ticket, ...patch };
    setFtthData((prev) => ({
      ...prev,
      field_tickets: { ...prev.field_tickets, [ticket.id]: updated },
    }));
    await cloudPutFtthItem(tenantUuid, 'field_tickets', ticket.id, updated);
  };

  const handleCycleTicketStatus = async (ticket: FtthFieldTicket) => {
    if (readOnly) return;
    const nextStatus: FtthFieldTicket['status'] =
      ticket.status === 'open'
        ? 'in_progress'
        : ticket.status === 'in_progress' || ticket.status === 'dispatched'
        ? 'resolved'
        : 'open';
    await handleUpdateTicket(ticket, { status: nextStatus });
  };

  const handleDeleteTicket = async (ticket: FtthFieldTicket) => {
    if (readOnly) return;
    setFtthData((prev) => {
      const next = { ...prev.field_tickets };
      delete next[ticket.id];
      return { ...prev, field_tickets: next };
    });
    await cloudDeleteFtthItem(tenantUuid, 'field_tickets', ticket.id);
  };

  return (
    <div className="space-y-6">
      {!hideHeader && readOnly && (
        <div
          data-testid="view-only-banner"
          className="flex items-center gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-bold text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200"
        >
          <Eye className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" />
          <span>
            {isAr
              ? '👁️ وضع المشاهدة فقط — بدون تعديل'
              : '👁️ View-Only Mode — Editing and provisioning actions are disabled'}
          </span>
        </div>
      )}

      {/* Header Banner (Navigation driven by Sidebar) */}
      {!hideHeader && (
        <div className="noc-glass rounded-2xl p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-sky-400/30 bg-sky-500/12 text-sky-300">
                <Cable className="h-6 w-6" />
              </div>
              <div>
                <h2 className="text-xl font-extrabold text-white">
                  {isAr ? 'وحدة الألياف الضوئية (FTTH & OLT Pro)' : 'Enterprise FTTH & OLT Pro'}
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  {isAr
                    ? 'ربط أجهزة OLT (Huawei / ZTE / V-SOL / C-Data / FiberHome)، التفعيل الفوري، ورادار الأعطال الضوئية عبر Firebase RTDB.'
                    : 'Unified OLT management (Huawei / ZTE / V-SOL / C-Data / FiberHome), 1-click ONT provisioning, and smart optical outage radar.'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <span
                dir="ltr"
                className="rounded-lg border border-slate-700/80 bg-[#060B19]/80 px-2.5 py-1.5 font-mono text-[11px] text-sky-300"
              >
                /ftth_data/{tenantUuid.slice(0, 10)}...
              </span>
              <button
                type="button"
                onClick={() => void loadFromFirebase()}
                disabled={loadingCloud}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700/80 bg-[#0D1528] px-3 py-2 text-xs font-bold text-slate-200 hover:border-sky-400/50 hover:text-sky-300 transition cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingCloud ? 'animate-spin' : ''}`} />
                {isAr ? 'تحديث البيانات' : 'Refresh Cloud'}
              </button>
            </div>
          </div>
        </div>
      )}

      {notice && (
        <div
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-semibold ${
            notice.ok
              ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-200'
              : 'border-rose-500/35 bg-rose-500/12 text-rose-200'
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="rounded-lg p-1 opacity-80 hover:opacity-100 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* =========================================================
          TAB 1: OLT MANAGEMENT & AUTO-DISCOVERY
         ========================================================= */}
      {resolvedTab === 'olt_connect' && (
        <div className="space-y-6">
          <div className="noc-glass rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-extrabold text-white flex items-center gap-2">
                  <Server className="h-4 w-4 text-sky-400" />
                  {isAr ? 'ربط وإدارة أجهزة OLT المركزية' : 'OLT Devices & Auto-Connect'}
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  {isAr
                    ? 'يدعم Huawei و ZTE و V-SOL و C-Data و FiberHome عبر بروتوكول Telnet / SSH / SNMP.'
                    : 'Supports Huawei, ZTE, V-SOL, C-Data, and FiberHome via Telnet / SSH / SNMP.'}
                </p>
              </div>
              {!readOnly && (
                <button
                  type="button"
                  onClick={() => {
                    if (oltEditingId) resetOltForm();
                    setShowOltForm((v) => !v);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-sky-400 px-3.5 py-2 text-xs font-extrabold text-slate-950 hover:bg-sky-300 transition cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {oltEditingId
                    ? isAr
                      ? 'إلغاء التعديل'
                      : 'Cancel Edit'
                    : isAr
                    ? '+ ربط OLT جديد'
                    : '+ Link New OLT'}
                </button>
              )}
            </div>

            {showOltForm && !readOnly && (
              <form
                onSubmit={(e) => void handleSaveOlt(e)}
                className="grid gap-3.5 rounded-xl border border-slate-800/80 bg-[#060B19]/75 p-4 sm:grid-cols-2 lg:grid-cols-7"
              >
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                    {isAr ? 'اسم الـ OLT' : 'OLT Name'}
                  </label>
                  <input
                    type="text"
                    value={oltName}
                    onChange={(e) => setOltName(e.target.value)}
                    placeholder="Core-OLT-01"
                    className="w-full rounded-xl border border-slate-700/80 bg-[#0D1528] px-3 py-2 text-xs text-white focus:border-sky-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                    {isAr ? 'الشركة المصنعة' : 'Vendor'}
                  </label>
                  <select
                    value={oltVendor}
                    onChange={(e) => setOltVendor(e.target.value as FtthOltVendor)}
                    className="w-full rounded-xl border border-slate-700/80 bg-[#0D1528] px-3 py-2 text-xs text-white focus:border-sky-400 focus:outline-none"
                  >
                    {OLT_VENDORS.map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                    {isAr ? 'بروتوكول الربط' : 'Protocol'}
                  </label>
                  <select
                    value={oltProtocol}
                    onChange={(e) => handleProtocolChange(e.target.value as OltProtocol)}
                    className="w-full rounded-xl border border-slate-700/80 bg-[#0D1528] px-3 py-2 text-xs text-white uppercase focus:border-sky-400 focus:outline-none"
                  >
                    <option value="telnet">Telnet (23)</option>
                    <option value="ssh">SSH (22)</option>
                    <option value="snmp">SNMP (161)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                    {isAr ? 'عنوان IP المحلي' : 'Local IP'}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={oltIp}
                    onChange={(e) => setOltIp(e.target.value)}
                    className="w-full rounded-xl border border-slate-700/80 bg-[#0D1528] px-3 py-2 font-mono text-xs text-white focus:border-sky-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                    {isAr ? 'المنفذ (Port)' : 'Port'}
                  </label>
                  <input
                    type="number"
                    dir="ltr"
                    value={oltPort}
                    onChange={(e) => setOltPort(Number(e.target.value) || 23)}
                    className="w-full rounded-xl border border-slate-700/80 bg-[#0D1528] px-3 py-2 font-mono text-xs text-white focus:border-sky-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                    {isAr ? 'اسم المستخدم' : 'Username'}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={oltUser}
                    onChange={(e) => setOltUser(e.target.value)}
                    className="w-full rounded-xl border border-slate-700/80 bg-[#0D1528] px-3 py-2 font-mono text-xs text-white focus:border-sky-400 focus:outline-none"
                  />
                </div>
                <div className="flex flex-col justify-end">
                  <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                    {isAr ? 'كلمة المرور' : 'Password'}
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="password"
                      dir="ltr"
                      value={oltPass}
                      onChange={(e) => setOltPass(e.target.value)}
                      placeholder="••••••"
                      className="w-full rounded-xl border border-slate-700/80 bg-[#0D1528] px-3 py-2 font-mono text-xs text-white focus:border-sky-400 focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="shrink-0 rounded-xl bg-emerald-400 px-3.5 py-2 text-xs font-extrabold text-slate-950 hover:bg-emerald-300 transition cursor-pointer"
                    >
                      {oltEditingId
                        ? isAr
                          ? 'تحديث'
                          : 'Update'
                        : isAr
                        ? 'حفظ'
                        : 'Save'}
                    </button>
                  </div>
                </div>
              </form>
            )}

            {/* Saved OLTs */}
            {olts.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-800 p-6 text-center text-xs text-slate-400">
                {isAr
                  ? 'لا توجد أجهزة OLT مربوطة بعد. أضف أول جهاز OLT في النموذج أعلاه ثم اضغط مزامنة.'
                  : 'No OLTs linked yet. Add your first OLT above and run Auto-Sync.'}
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {olts.map((olt) => (
                  <div
                    key={olt.id}
                    className="rounded-xl border border-slate-800/80 bg-[#060B19]/75 p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-extrabold text-white">{olt.name}</span>
                          <span className="rounded-md border border-sky-400/30 bg-sky-500/12 px-2 py-0.5 text-[10px] font-bold text-sky-300">
                            {olt.vendor}
                          </span>
                          <span className="rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5 font-mono text-[10px] uppercase text-slate-300">
                            {olt.protocol || 'telnet'}
                          </span>
                        </div>
                        <p className="mt-1 font-mono text-[11px] text-slate-400" dir="ltr">
                          {olt.localIp}:{olt.port} • user: {olt.username}
                        </p>
                      </div>
                      {!readOnly && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleEditOlt(olt)}
                            title={isAr ? 'تعديل OLT' : 'Edit OLT'}
                            className="rounded-lg border border-slate-700/80 p-1.5 text-slate-400 hover:border-sky-400/50 hover:text-sky-300 transition cursor-pointer"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteOlt(olt)}
                            title={isAr ? 'حذف OLT' : 'Delete OLT'}
                            className="rounded-lg border border-slate-700/80 p-1.5 text-slate-400 hover:border-rose-500/40 hover:text-rose-300 transition cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>

                    {!readOnly && (
                      <button
                        type="button"
                        onClick={() => void handleAutoSyncOlt(olt)}
                        disabled={syncingOltId === olt.id}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-sky-400 px-4 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-sky-300 transition cursor-pointer disabled:opacity-60"
                      >
                        <Zap className="h-3.5 w-3.5" />
                        {syncingOltId === olt.id
                          ? isAr
                            ? 'جاري سحب إشارات PON 1..8 واكتشاف ONTs...'
                            : 'Syncing PON 1..8 & Discovering ONTs...'
                          : isAr
                          ? 'مزامنة تلقائية واكتشاف ONTs غير المفعّلة ⚡'
                          : 'Auto-Sync & Discover Unconfigured ONTs ⚡'}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Interactive PON 1..8 Utilization Cards + Auto-Discovered ONTs Queue */}
          <div className="grid gap-5 lg:grid-cols-2">
            <div className="noc-glass rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-sm font-extrabold text-white flex items-center gap-2">
                  <Activity className="h-4 w-4 text-emerald-400" />
                  {isAr ? 'استهلاك منافذ PON (PON 1..8)' : 'PON Ports Utilization (PON 1..8)'}
                </h4>
                <span className="rounded-md border border-slate-700 px-2 py-0.5 font-mono text-[10px] text-slate-300">
                  {ponPorts.length} {isAr ? 'منفذ' : 'Ports'}
                </span>
              </div>
              {ponPorts.length === 0 ? (
                <p className="text-xs text-slate-400 py-4 text-center">
                  {isAr
                    ? 'اضغط "مزامنة تلقائية واكتشاف ONTs ⚡" لعرض استهلاك منافذ PON 1..8 وقوة Tx.'
                    : 'Click "Auto-Sync & Discover Unconfigured ONTs ⚡" to inspect PON 1..8 utilization and Tx power.'}
                </p>
              ) : (
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {ponPorts.map((port, idx) => {
                    const pct = Math.min(
                      100,
                      Math.round((port.onlineOnts / Math.max(1, port.totalOnts)) * 100)
                    );
                    const barColor =
                      pct >= 90 ? 'bg-rose-400' : pct >= 75 ? 'bg-amber-400' : 'bg-emerald-400';
                    return (
                      <div
                        key={port.id}
                        className="rounded-xl border border-slate-800/80 bg-[#060B19]/75 p-3 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <p className="font-mono text-xs font-bold text-white" dir="ltr">
                              PON {idx + 1} • {port.slotPort}
                            </p>
                            <p className="text-[11px] text-slate-400 tabular-nums" dir="ltr">
                              Tx: {port.txPowerDbm} dBm
                            </p>
                          </div>
                          <span className="rounded-md border border-emerald-500/35 bg-emerald-500/12 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-300 tabular-nums">
                            {port.onlineOnts}/{port.totalOnts} ONTs
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <div className="flex justify-between text-[10px] text-slate-400 tabular-nums">
                          <span>{isAr ? 'الإشغال' : 'Load'}</span>
                          <span className="font-mono font-bold text-slate-200">{pct}%</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="noc-glass rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-sm font-extrabold text-white flex items-center gap-2">
                  <Search className="h-4 w-4 text-sky-400" />
                  {isAr ? 'أجهزة ONT المكتشفة (Unconfigured ONTs)' : 'Auto-Discovered Unconfigured ONTs'}
                </h4>
                <span className="rounded-md border border-sky-400/35 bg-sky-500/12 px-2 py-0.5 font-mono text-[10px] font-bold text-sky-300">
                  {discoveredOnts.length}
                </span>
              </div>
              {discoveredOnts.length === 0 ? (
                <p className="text-xs text-slate-400 py-4 text-center">
                  {isAr
                    ? 'لا توجد أجهزة ONT غير مفعّلة في قائمة الانتظار حالياً.'
                    : 'No unconfigured ONTs waiting in discovery queue.'}
                </p>
              ) : (
                <div className="space-y-2.5">
                  {discoveredOnts.map((ont) => {
                    const status = classifyOpticalStatus(ont.rxPowerDbm);
                    return (
                      <div
                        key={ont.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800/80 bg-[#060B19]/75 px-3.5 py-3"
                      >
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="font-mono text-xs font-bold text-white" dir="ltr">
                              {ont.serialNumber}
                            </p>
                            <span className="rounded-md border border-slate-700 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                              {ont.vendor}
                            </span>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-400" dir="ltr">
                            <span>PON {ont.ponPort}</span>
                            <span>•</span>
                            <span>{ont.distanceMeters}m</span>
                            <span
                              className={`rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-bold ${getOpticalBadgeClasses(
                                status
                              )}`}
                            >
                              Rx: {ont.rxPowerDbm} dBm
                            </span>
                            {ont.txPowerDbm !== undefined && ont.txPowerDbm !== null && (
                              <span className="font-mono text-[10px] text-slate-300">
                                Tx: {ont.txPowerDbm} dBm
                              </span>
                            )}
                          </div>
                        </div>
                        {!readOnly && (
                          <button
                            type="button"
                            onClick={() => openAuthorizeOntModal(ont)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-sky-400 px-3 py-2 text-xs font-extrabold text-slate-950 hover:bg-sky-300 transition cursor-pointer"
                          >
                            <Zap className="h-3.5 w-3.5" />
                            {isAr ? 'اعتماد وتفعيل ONT' : 'Authorize & Provision'}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {provisionPreview && (
            <CodeTerminalBox
              title={provisionPreview.title}
              code={provisionPreview.script}
              filename="ftth-provision.rsc"
              lang={lang}
              mode={mode}
              activeRouter={activeRouter}
              tenantUuid={tenantUuid}
              onSaveToVault={readOnly ? undefined : onSaveToVault}
              readOnly={readOnly}
            />
          )}
        </div>
      )}

      {/* =========================================================
          TAB 2: FTTH SUBSCRIBERS & LIVE OPTICAL SIGNALS
         ========================================================= */}
      {resolvedTab === 'subscribers' && (
        <div className="space-y-6">
          {/* Smart Outage Radar Banner */}
          <div className="noc-glass rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
                <Activity className="h-4 w-4 text-sky-400" />
                {isAr
                  ? 'رادار الأعطال الضوئية الذكي (انقطاع كهرباء vs قطع فايبر)'
                  : 'Smart Outage Radar (Power Outage vs Fiber Cut)'}
              </h3>
              <span className="text-[11px] text-slate-400">
                {isAr
                  ? 'يميز تلقائياً بين انقطاع الكهرباء لدى المشترك (Dying Gasp) وقطع سلك الفايبر (LOS)'
                  : 'Automatically separates customer power loss (Dying Gasp) from fiber cuts (LOS)'}
              </span>
            </div>

            <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5">
                <div className="flex items-center justify-between text-xs font-bold text-emerald-300">
                  <span>{isAr ? 'إشارة ممتازة (-15..-24 dBm)' : 'Healthy (-15..-24 dBm)'}</span>
                  <CheckCircle2 className="h-4 w-4" />
                </div>
                <p className="mt-1.5 text-2xl font-black text-white tabular-nums">
                  {radar.healthyCount}
                </p>
              </div>

              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5">
                <div className="flex items-center justify-between text-xs font-bold text-amber-300">
                  <span>{isAr ? 'ضعف إشارة (-25..-27 dBm)' : 'Weak Signal (-25..-27 dBm)'}</span>
                  <AlertTriangle className="h-4 w-4" />
                </div>
                <p className="mt-1.5 text-2xl font-black text-white tabular-nums">
                  {radar.weakSignalCount}
                </p>
              </div>

              <div className="rounded-xl border border-orange-500/35 bg-orange-500/12 p-3.5">
                <div className="flex items-center justify-between text-xs font-bold text-orange-300">
                  <span>{isAr ? 'انقطاع كهرباء ⚡ (Dying Gasp)' : 'Power Outage ⚡ (Dying Gasp)'}</span>
                  <Power className="h-4 w-4" />
                </div>
                <p className="mt-1.5 text-2xl font-black text-white tabular-nums">
                  {radar.dyingGaspCount}
                </p>
              </div>

              <div className="rounded-xl border border-rose-500/40 bg-rose-500/12 p-3.5">
                <div className="flex items-center justify-between text-xs font-bold text-rose-300">
                  <span>{isAr ? 'قطع فايبر 🔴 (LOS)' : 'Fiber Cut 🔴 (LOS)'}</span>
                  <WifiOff className="h-4 w-4" />
                </div>
                <p className="mt-1.5 text-2xl font-black text-white tabular-nums">
                  {radar.fiberCutLosCount}
                </p>
              </div>
            </div>

            {/* Instant Dispatch Recommendation Callout */}
            <div
              className={`rounded-xl border px-4 py-3 text-xs font-semibold flex flex-wrap items-center justify-between gap-3 ${
                radar.fiberCutLosCount > 0
                  ? 'border-rose-500/35 bg-rose-500/10 text-rose-200'
                  : radar.dyingGaspCount > 0
                  ? 'border-orange-500/35 bg-orange-500/10 text-orange-200'
                  : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
              }`}
            >
              <span>
                {radar.fiberCutLosCount > 0
                  ? isAr
                    ? `🚨 توصية الإرسال الفوري: يوجد ${radar.fiberCutLosCount} اشتراك بحالة LOS (قطع كابل) — أرسل فريق اللحام وجهاز OTDR فوراً، وتجاهل إرسال فرق الصيانة لاشتراكات Dying Gasp (${radar.dyingGaspCount}) لأنها انقطاع كهرباء منزلي.`
                    : `🚨 Dispatch Recommendation: ${radar.fiberCutLosCount} line(s) in LOS (fiber cut) — dispatch Fiber Splicing + OTDR crew immediately. Hold field truck roll for ${radar.dyingGaspCount} Dying Gasp line(s) (customer power outage).`
                  : radar.dyingGaspCount > 0
                  ? isAr
                    ? `⚡ لا توجد أعطال فايبر (0 LOS): كافة الخطوط المقطوعة (${radar.dyingGaspCount}) هي Dying Gasp بسبب انقطاع الكهرباء. لا يلزم تحريك فريق صيانة ميداني.`
                    : `⚡ Zero Fiber Cuts (0 LOS): All ${radar.dyingGaspCount} offline line(s) show Dying Gasp (grid power outage). No field splicing dispatch needed.`
                  : isAr
                  ? '✅ جميع الخطوط مستقرة حالياً — لا توجد أي حالات LOS أو Dying Gasp.'
                  : '✅ All FTTH optical links are healthy — zero LOS or Dying Gasp alerts.'}
              </span>
              {radar.fiberCutLosCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setOnlyWeakBelow26(false);
                    setSubFilter('los');
                  }}
                  className="rounded-lg bg-rose-500 px-3 py-1.5 text-[11px] font-extrabold text-white hover:bg-rose-400 transition cursor-pointer"
                >
                  {isAr ? 'تصفية خطوط LOS' : 'Filter LOS Lines'}
                </button>
              )}
            </div>

            {/* Smart ONU Signal Health Monitor (< -26 dBm) */}
            <div className="rounded-xl border border-amber-500/25 bg-[#060B19]/80 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" />
                  <h4 className="text-xs font-extrabold text-amber-200">
                    {isAr
                      ? `مراقب صحة إشارة ONT الذكي (تنبيه الإشارات الأضعف من -26 dBm)`
                      : `Smart ONU Signal Health Monitor (< -26 dBm Alert)`}
                  </h4>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11px] text-amber-300 tabular-nums">
                    {flaggedWeakOnus.length} {isAr ? 'أجهزة مرصودة' : 'Flagged'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setSubFilter('all');
                      setOnlyWeakBelow26((v) => !v);
                    }}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                      onlyWeakBelow26
                        ? 'border-amber-400 bg-amber-400 text-slate-950'
                        : 'border-amber-500/35 bg-amber-500/12 text-amber-200 hover:bg-amber-500/20'
                    }`}
                  >
                    {onlyWeakBelow26
                      ? isAr
                        ? 'إلغاء فلتر < -26 dBm'
                        : 'Clear < -26 dBm Filter'
                      : isAr
                      ? 'عرض الضعيفة (< -26 dBm)'
                      : 'Show Weak (< -26 dBm)'}
                  </button>
                </div>
              </div>

              {flaggedWeakOnus.length === 0 ? (
                <p className="text-[11px] text-emerald-300">
                  {isAr
                    ? '🟢 ممتاز — لا توجد أجهزة ONT بإشارة أضعف من -26 dBm حالياً.'
                    : '🟢 Healthy — no ONUs currently below -26 dBm.'}
                </p>
              ) : (
                <div className="grid gap-2.5 md:grid-cols-2">
                  {flaggedWeakOnus.slice(0, 6).map(({ sub, diag }) => (
                    <div
                      key={sub.id}
                      className={`rounded-xl border px-3.5 py-2.5 text-xs space-y-1 ${
                        diag.severity === 'critical'
                          ? 'border-rose-500/35 bg-rose-500/10'
                          : 'border-amber-500/35 bg-amber-500/10'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-white truncate">
                          {sub.fullName} · <span className="font-mono text-sky-300">{sub.fatBoxId}</span>
                        </span>
                        <span
                          dir="ltr"
                          className={`font-mono text-[11px] font-extrabold tabular-nums shrink-0 ${
                            diag.severity === 'critical' ? 'text-rose-300' : 'text-amber-300'
                          }`}
                        >
                          {sub.rxPowerDbm !== null ? `${sub.rxPowerDbm} dBm` : 'LOS'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-200 leading-relaxed">
                        {isAr ? diag.hintAr : diag.hintEn}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Subscriber CRUD Form */}
          {!readOnly && (
            <div className="noc-glass rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-white">
                {subEditingId
                  ? isAr
                    ? 'تعديل بيانات مشترك فايبر'
                    : 'Edit FTTH Subscriber'
                  : isAr
                  ? '+ إضافة مشترك فايبر جديد'
                  : '+ Add FTTH Subscriber'}
              </h3>
              <div className="flex items-center gap-2">
                {subEditingId && (
                  <button
                    type="button"
                    onClick={resetSubscriberForm}
                    className="rounded-lg border border-slate-700 px-2.5 py-1 text-xs text-slate-300 hover:text-white cursor-pointer"
                  >
                    {isAr ? 'إلغاء التعديل' : 'Cancel Edit'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowSubForm((v) => !v)}
                  className="rounded-lg border border-slate-700 px-2.5 py-1 text-xs font-semibold text-slate-300 hover:border-sky-400/50 cursor-pointer"
                >
                  {showSubForm ? (isAr ? 'طي النموذج' : 'Hide Form') : isAr ? 'إظهار النموذج' : 'Show Form'}
                </button>
              </div>
            </div>

            {showSubForm && (
              <form
                onSubmit={(e) => void handleSaveSubscriber(e)}
                className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4"
              >
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                    {isAr ? 'الاسم الكامل' : 'Full Name'}
                  </label>
                  <input
                    type="text"
                    value={subName}
                    onChange={(e) => setSubName(e.target.value)}
                    placeholder={isAr ? 'أحمد المحمد' : 'Ahmad Al-Mohammad'}
                    className="w-full rounded-xl border border-slate-700/80 bg-[#060B19]/75 px-3 py-2 text-xs text-white focus:border-sky-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                    {isAr ? 'رقم الهاتف (واتساب)' : 'Phone (WhatsApp)'}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={subPhone}
                    onChange={(e) => setSubPhone(e.target.value)}
                    className="w-full rounded-xl border border-slate-700/80 bg-[#060B19]/75 px-3 py-2 font-mono text-xs text-white focus:border-sky-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                    {isAr ? 'اسم مستخدم PPPoE' : 'PPPoE Username'}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={subPppUser}
                    onChange={(e) => setSubPppUser(e.target.value)}
                    placeholder="ftth_ahmad"
                    className="w-full rounded-xl border border-slate-700/80 bg-[#060B19]/75 px-3 py-2 font-mono text-xs text-white focus:border-sky-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                    {isAr ? 'كلمة مرور PPPoE' : 'PPPoE Password'}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={subPppPass}
                    onChange={(e) => setSubPppPass(e.target.value)}
                    className="w-full rounded-xl border border-slate-700/80 bg-[#060B19]/75 px-3 py-2 font-mono text-xs text-white focus:border-sky-400 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                    {isAr ? 'الباقة (Plan)' : 'Plan'}
                  </label>
                  <input
                    type="text"
                    value={subPlan}
                    onChange={(e) => setSubPlan(e.target.value)}
                    placeholder="FTTH-100M"
                    className="w-full rounded-xl border border-slate-700/80 bg-[#060B19]/75 px-3 py-2 text-xs text-white focus:border-sky-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                    {isAr ? 'الآي بي الثابت (Framed-IP)' : 'Static IP (Framed-IP-Address)'}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={subStaticIp}
                    onChange={(e) => setSubStaticIp(e.target.value)}
                    placeholder="10.20.0.50"
                    className="w-full rounded-xl border border-slate-700/80 bg-[#060B19]/75 px-3 py-2 font-mono text-xs text-white focus:border-sky-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                    {isAr ? 'سيريال جهاز ONT' : 'ONT Serial Number'}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={subOntSerial}
                    onChange={(e) => setSubOntSerial(e.target.value)}
                    placeholder="48575443A1B2C3D4"
                    className="w-full rounded-xl border border-slate-700/80 bg-[#060B19]/75 px-3 py-2 font-mono text-xs text-white focus:border-sky-400 focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                      PON
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={subPonPort}
                      onChange={(e) => setSubPonPort(e.target.value)}
                      placeholder="0/1/0"
                      className="w-full rounded-xl border border-slate-700/80 bg-[#060B19]/75 px-2.5 py-2 font-mono text-xs text-white focus:border-sky-400 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                      FAT Box
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={subFatBoxId}
                      onChange={(e) => setSubFatBoxId(e.target.value)}
                      placeholder={fatBoxes[0]?.code || 'FAT-01'}
                      className="w-full rounded-xl border border-slate-700/80 bg-[#060B19]/75 px-2.5 py-2 font-mono text-xs text-white focus:border-sky-400 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                      {isAr ? 'المنفذ' : 'Port#'}
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={32}
                      value={subPortNum}
                      onChange={(e) => setSubPortNum(Number(e.target.value) || 1)}
                      className="w-full rounded-xl border border-slate-700/80 bg-[#060B19]/75 px-2.5 py-2 font-mono text-xs text-white focus:border-sky-400 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                    {isAr ? 'إحداثيات GPS' : 'GPS Coordinates'}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={subGps}
                    onChange={(e) => setSubGps(e.target.value)}
                    placeholder="36.2021, 37.1343"
                    className="w-full rounded-xl border border-slate-700/80 bg-[#060B19]/75 px-3 py-2 font-mono text-xs text-white focus:border-sky-400 focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                      {isAr ? 'استقبال Rx (dBm)' : 'Rx (dBm)'}
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      dir="ltr"
                      value={subRxDbm}
                      onChange={(e) => setSubRxDbm(e.target.value)}
                      className="w-full rounded-xl border border-slate-700/80 bg-[#060B19]/75 px-2.5 py-2 font-mono text-xs text-white focus:border-sky-400 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                      {isAr ? 'إرسال Tx (dBm)' : 'Tx (dBm)'}
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      dir="ltr"
                      value={subTxDbm}
                      onChange={(e) => setSubTxDbm(e.target.value)}
                      className="w-full rounded-xl border border-slate-700/80 bg-[#060B19]/75 px-2.5 py-2 font-mono text-xs text-white focus:border-sky-400 focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                    {isAr ? 'الحالة الضوئية + VLAN' : 'Optical Status & VLAN'}
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    <select
                      value={subStatus}
                      onChange={(e) => setSubStatus(e.target.value as FtthOpticalStatus)}
                      className="col-span-2 rounded-xl border border-slate-700/80 bg-[#060B19]/75 px-2.5 py-2 text-xs text-white focus:border-sky-400 focus:outline-none"
                    >
                      <option value="online">{isAr ? 'ممتاز (-15..-24)' : 'Online'}</option>
                      <option value="warning">{isAr ? 'ضعيف (-25..-27)' : 'Weak'}</option>
                      <option value="dying_gasp">{isAr ? 'Dying Gasp ⚡' : 'Dying Gasp ⚡'}</option>
                      <option value="los">{isAr ? 'قطع فايبر LOS 🔴' : 'LOS Fiber Cut 🔴'}</option>
                    </select>
                    <input
                      type="number"
                      min={1}
                      max={4094}
                      dir="ltr"
                      value={subVlanId}
                      onChange={(e) => setSubVlanId(Number(e.target.value) || 110)}
                      title="VLAN ID"
                      className="rounded-xl border border-slate-700/80 bg-[#060B19]/75 px-2 py-2 font-mono text-xs text-white focus:border-sky-400 focus:outline-none"
                    />
                  </div>
                </div>
                <div className="flex items-end">
                  <button
                    type="submit"
                    className="w-full rounded-xl bg-sky-400 px-4 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-sky-300 transition cursor-pointer"
                  >
                    {subEditingId
                      ? isAr
                        ? 'تحديث بيانات المشترك'
                        : 'Update Subscriber'
                      : isAr
                      ? 'حفظ المشترك في السحابة ✅'
                      : 'Save FTTH Subscriber ✅'}
                  </button>
                </div>
              </form>
            )}
            </div>
          )}

          {/* Search + Status Filter + Subscribers Table / Cards */}
          <div className="noc-glass rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[240px]">
                <Search className="pointer-events-none absolute start-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={subSearch}
                  onChange={(e) => setSubSearch(e.target.value)}
                  placeholder={
                    isAr
                      ? 'بحث بالاسم، PPPoE، سيريال ONT، الآي بي، PON، أو FAT...'
                      : 'Search name, PPPoE, ONT serial, IP, PON, or FAT...'
                  }
                  className="w-full rounded-xl border border-slate-700/80 bg-[#060B19]/75 ps-9 pe-3 py-2 text-xs text-white focus:border-sky-400 focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(['all', 'online', 'warning', 'dying_gasp', 'los'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setSubFilter(st)}
                    className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                      subFilter === st
                        ? 'bg-sky-400 text-slate-950'
                        : 'border border-slate-800 bg-[#060B19]/75 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    {st === 'all'
                      ? isAr
                        ? 'الكل'
                        : 'All'
                      : st === 'online'
                      ? isAr
                        ? 'ممتاز'
                        : 'Healthy'
                      : st === 'warning'
                      ? isAr
                        ? 'تحذير'
                        : 'Warning'
                      : st === 'dying_gasp'
                      ? 'Dying Gasp ⚡'
                      : 'LOS 🔴'}
                  </button>
                ))}
              </div>
            </div>

            {filteredSubscribers.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-400">
                {isAr ? 'لا يوجد مشتركون مطابقون للفلتر الحالي.' : 'No FTTH subscribers match this filter.'}
              </p>
            ) : (
              <>
                {/* Desktop Enterprise Table */}
                <div className="hidden xl:block overflow-x-auto rounded-xl border border-slate-800/80">
                  <table className="w-full text-start text-xs">
                    <thead className="bg-[#060B19]/90 text-[11px] font-bold text-slate-400">
                      <tr>
                        <th className="px-3.5 py-3 text-start">{isAr ? 'المشترك' : 'Subscriber'}</th>
                        <th className="px-3.5 py-3 text-start">{isAr ? 'PPPoE والباقة' : 'PPPoE & Plan'}</th>
                        <th className="px-3.5 py-3 text-start">{isAr ? 'ONT / PON / FAT' : 'ONT / PON / FAT'}</th>
                        <th className="px-3.5 py-3 text-start">{isAr ? 'القدرة الضوئية Rx/Tx' : 'Optical Rx / Tx'}</th>
                        <th className="px-3.5 py-3 text-start">{isAr ? 'الإجراءات الفورية (5)' : 'Instant Actions (5)'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/80 bg-[#0D1528]/50">
                      {filteredSubscribers.map((sub) => {
                        const effStatus = classifyOpticalStatus(sub.rxPowerDbm, sub.opticalStatus);
                        const mapsUrl = buildGoogleMapsLink(sub.gpsCoords);
                        const canOpenCpe = Boolean(sub.staticIp || sub.pppoeUsername);
                        const waUrl = buildFtthWhatsAppUrl(sub, effStatus, isAr);

                        return (
                          <tr key={sub.id} className="hover:bg-slate-900/50 transition">
                            <td className="px-3.5 py-3 align-top">
                              <p className="font-extrabold text-white">{sub.fullName}</p>
                              <p className="font-mono text-[11px] text-slate-400 mt-0.5" dir="ltr">
                                {sub.phone || '—'}
                              </p>
                              {mapsUrl && (
                                <a
                                  href={mapsUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-sky-300 hover:underline"
                                >
                                  <MapPin className="h-3 w-3" />
                                  {isAr ? 'خرائط GPS' : 'GPS Maps'}
                                  <ExternalLink className="h-2.5 w-2.5" />
                                </a>
                              )}
                            </td>

                            <td className="px-3.5 py-3 align-top font-mono text-[11px]" dir="ltr">
                              <p className="font-bold text-sky-300">
                                {sub.pppoeUsername} <span className="text-slate-400">/ {sub.pppoePassword}</span>
                              </p>
                              <p className="text-slate-300 mt-0.5">{sub.planName}</p>
                              <p className="text-slate-400 mt-0.5">
                                IP: {sub.staticIp || 'Dynamic'} • VLAN {sub.vlanId || 110}
                              </p>
                            </td>

                            <td className="px-3.5 py-3 align-top font-mono text-[11px]" dir="ltr">
                              <p className="font-bold text-white">{sub.ontSerialNumber}</p>
                              <p className="text-slate-300 mt-0.5">
                                PON {sub.ponPort || '0/1/0'}
                              </p>
                              <p className="text-slate-400 mt-0.5">
                                {sub.fatBoxId} • Port #{sub.portNumber}
                              </p>
                            </td>

                            <td className="px-3.5 py-3 align-top max-w-[230px]">
                              {(() => {
                                const diag = diagnoseOnuSignalHealth(sub.rxPowerDbm, sub.opticalStatus);
                                return (
                                  <>
                                    <span
                                      className={`inline-flex items-center rounded-lg border px-2.5 py-1 font-mono text-[11px] font-extrabold tabular-nums ${getOpticalBadgeClasses(
                                        effStatus
                                      )}`}
                                      dir="ltr"
                                    >
                                      {effStatus === 'dying_gasp'
                                        ? '🔴 Dying Gasp ⚡'
                                        : effStatus === 'los'
                                        ? '🔴 LOS'
                                        : `${sub.rxPowerDbm} dBm`}
                                    </span>
                                    <p className="mt-1 font-mono text-[10px] text-slate-400 tabular-nums" dir="ltr">
                                      Tx:{' '}
                                      {sub.txPowerDbm !== null && sub.txPowerDbm !== undefined
                                        ? `${sub.txPowerDbm} dBm`
                                        : '—'}
                                    </p>
                                    <p className="text-[10px] font-bold text-slate-300 mt-0.5">
                                      {isAr ? diag.badgeAr : diag.badgeEn}
                                    </p>
                                    {diag.severity !== 'healthy' && (
                                      <p className="text-[10px] text-amber-200/90 mt-1 leading-snug">
                                        {isAr ? diag.hintAr : diag.hintEn}
                                      </p>
                                    )}
                                  </>
                                );
                              })()}
                            </td>

                            <td className="px-3.5 py-3 align-top">
                              <div className="flex flex-wrap items-center gap-1.5">
                                {!readOnly && (
                                  <>
                                    <button
                                      type="button"
                                      disabled={busySubId === sub.id}
                                      onClick={() => void handleOneClickProvision(sub)}
                                      title={isAr ? 'تفعيل OLT + RADIUS' : 'One-Click Provision (OLT + RADIUS)'}
                                      className="inline-flex items-center gap-1 rounded-lg bg-sky-400 px-2.5 py-1.5 text-[11px] font-extrabold text-slate-950 hover:bg-sky-300 transition cursor-pointer"
                                    >
                                      <Zap className="h-3 w-3" />
                                      {isAr ? 'تجهيز' : 'Provision'}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={busySubId === sub.id}
                                      onClick={() => void handleRemoteRebootOnt(sub)}
                                      title={isAr ? 'إعادة تشغيل ONT' : 'Remote Reboot ONT'}
                                      className="inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-[#0D1528] px-2.5 py-1.5 text-[11px] font-bold text-slate-200 hover:border-amber-400/50 hover:text-amber-300 transition cursor-pointer"
                                    >
                                      <RotateCcw className="h-3 w-3" />
                                      {isAr ? 'إعادة' : 'Reboot'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => openWifiChangeModal(sub)}
                                      title={isAr ? 'تغيير Wi-Fi عن بعد' : 'Change Wi-Fi SSID/Password'}
                                      className="inline-flex items-center gap-1 rounded-lg border border-indigo-400/35 bg-indigo-500/12 px-2.5 py-1.5 text-[11px] font-bold text-indigo-300 hover:bg-indigo-500/20 transition cursor-pointer"
                                    >
                                      <Wifi className="h-3 w-3" />
                                      Wi-Fi
                                    </button>
                                  </>
                                )}
                                {canOpenCpe ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      void ensureCpeProxyNatRuleOnce(tenantUuid, activeRouter.id, {
                                        waitMs: 0,
                                        commandSender: cloudSendRouterCommand,
                                      });
                                      openCustomerRouterPortal(
                                        tenantUuid,
                                        sub.staticIp || '',
                                        sub.pppoeUsername
                                      );
                                    }}
                                    title={isAr ? 'فتح راوتر العميل (TR-069 & Web)' : 'Open Customer Router (TR-069 & Web)'}
                                    className="inline-flex items-center gap-1 rounded-lg border border-sky-400/35 bg-sky-500/12 px-2.5 py-1.5 text-[11px] font-bold text-sky-300 hover:bg-sky-500/20 transition cursor-pointer"
                                  >
                                    <Globe className="h-3 w-3" />
                                    {isAr ? 'فتح الراوتر 🌐' : 'Open Router 🌐'}
                                  </button>
                                ) : (
                                  <span
                                    title={isAr ? 'يتطلب Static IP أو PPPoE' : 'Set Static IP or PPPoE username'}
                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-800 px-2 py-1.5 text-[11px] text-slate-500 opacity-60"
                                  >
                                    <Globe className="h-3 w-3" />
                                    {isAr ? 'فتح الراوتر' : 'Open Router'}
                                  </span>
                                )}
                                <a
                                  href={waUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title={isAr ? 'تنبيه واتساب (فاتورة / عطل)' : 'WhatsApp Bill/Outage Alert'}
                                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/12 px-2.5 py-1.5 text-[11px] font-bold text-emerald-300 hover:bg-emerald-500/20 transition"
                                >
                                  <MessageCircle className="h-3 w-3" />
                                  {isAr ? 'واتساب' : 'WhatsApp'}
                                </a>
                                {!readOnly && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => handleEditSubscriber(sub)}
                                      className="rounded-lg border border-slate-700/80 p-1.5 text-slate-400 hover:border-sky-400/50 hover:text-sky-300 cursor-pointer"
                                    >
                                      <Edit3 className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => void handleDeleteSubscriber(sub)}
                                      className="rounded-lg border border-slate-700/80 p-1.5 text-slate-400 hover:border-rose-500/50 hover:text-rose-300 cursor-pointer"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Responsive Cards for Tablet / Mobile */}
                <div className="space-y-3 xl:hidden">
                  {filteredSubscribers.map((sub) => {
                    const effStatus = classifyOpticalStatus(sub.rxPowerDbm, sub.opticalStatus);
                    const mapsUrl = buildGoogleMapsLink(sub.gpsCoords);
                    const canOpenCpe = Boolean(sub.staticIp || sub.pppoeUsername);
                    const waUrl = buildFtthWhatsAppUrl(sub, effStatus, isAr);

                    return (
                      <div
                        key={sub.id}
                        className="rounded-xl border border-slate-800/80 bg-[#060B19]/75 p-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <h4 className="text-sm font-extrabold text-white">{sub.fullName}</h4>
                              <span
                                className={`rounded-md border px-2 py-0.5 font-mono text-[11px] font-bold ${getOpticalBadgeClasses(
                                  effStatus
                                )}`}
                                dir="ltr"
                              >
                                {effStatus === 'dying_gasp'
                                  ? 'Dying Gasp ⚡'
                                  : effStatus === 'los'
                                  ? 'LOS 🔴'
                                  : `Rx ${sub.rxPowerDbm} dBm`}
                              </span>
                              {sub.txPowerDbm !== null && sub.txPowerDbm !== undefined && (
                                <span className="font-mono text-[11px] text-slate-300" dir="ltr">
                                  Tx {sub.txPowerDbm} dBm
                                </span>
                              )}
                            </div>
                            <div
                              className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px] text-slate-400"
                              dir="ltr"
                            >
                              <span>PPPoE: {sub.pppoeUsername}</span>
                              <span>Plan: {sub.planName}</span>
                              <span>IP: {sub.staticIp || 'Dynamic'}</span>
                              <span>ONT: {sub.ontSerialNumber}</span>
                              <span>PON: {sub.ponPort || '0/1/0'}</span>
                              <span>
                                {sub.fatBoxId} • Port #{sub.portNumber}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5">
                            {mapsUrl && (
                              <a
                                href={mapsUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-[#0D1528] px-2.5 py-1.5 text-[11px] font-semibold text-sky-300"
                              >
                                <MapPin className="h-3 w-3" />
                                GPS
                                <ExternalLink className="h-2.5 w-2.5" />
                              </a>
                            )}
                            {!readOnly && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleEditSubscriber(sub)}
                                  className="rounded-lg border border-slate-700/80 p-1.5 text-slate-400 hover:text-sky-300 cursor-pointer"
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteSubscriber(sub)}
                                  className="rounded-lg border border-slate-700/80 p-1.5 text-slate-400 hover:text-rose-300 cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-2 border-t border-slate-800/80 pt-3">
                          {!readOnly && (
                            <>
                              <button
                                type="button"
                                disabled={busySubId === sub.id}
                                onClick={() => void handleOneClickProvision(sub)}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-400 px-3 py-1.5 text-[11px] font-extrabold text-slate-950 hover:bg-sky-300 transition cursor-pointer"
                              >
                                <Zap className="h-3.5 w-3.5" />
                                {isAr ? 'تجهيز فوري (OLT + RADIUS) ⚡' : '1-Click Provision ⚡'}
                              </button>
                              <button
                                type="button"
                                disabled={busySubId === sub.id}
                                onClick={() => void handleRemoteRebootOnt(sub)}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700/80 bg-[#0D1528] px-3 py-1.5 text-[11px] font-bold text-slate-200 cursor-pointer"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                                {isAr ? 'إعادة تشغيل ONT' : 'Reboot ONT'}
                              </button>
                              <button
                                type="button"
                                onClick={() => openWifiChangeModal(sub)}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-400/35 bg-indigo-500/12 px-3 py-1.5 text-[11px] font-bold text-indigo-300 cursor-pointer"
                              >
                                <Wifi className="h-3.5 w-3.5" />
                                {isAr ? 'تغيير Wi-Fi 📶' : 'Wi-Fi SSID/Pass 📶'}
                              </button>
                            </>
                          )}
                          {canOpenCpe && (
                            <button
                              type="button"
                              onClick={() => {
                                void ensureCpeProxyNatRuleOnce(tenantUuid, activeRouter.id, {
                                  waitMs: 0,
                                  commandSender: cloudSendRouterCommand,
                                });
                                openCustomerRouterPortal(
                                  tenantUuid,
                                  sub.staticIp || '',
                                  sub.pppoeUsername
                                );
                              }}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/35 bg-sky-500/12 px-3 py-1.5 text-[11px] font-bold text-sky-300 cursor-pointer"
                            >
                              <Globe className="h-3.5 w-3.5" />
                              {isAr ? 'فتح راوتر العميل 🌐' : 'Open Router 🌐'}
                            </button>
                          )}
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/12 px-3 py-1.5 text-[11px] font-bold text-emerald-300"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            {isAr ? 'واتساب 💬' : 'WhatsApp 💬'}
                          </a>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>

          {provisionPreview && (
            <CodeTerminalBox
              title={provisionPreview.title}
              code={provisionPreview.script}
              filename="ftth-provision.rsc"
              lang={lang}
              mode={mode}
              activeRouter={activeRouter}
              tenantUuid={tenantUuid}
              onSaveToVault={readOnly ? undefined : onSaveToVault}
              readOnly={readOnly}
            />
          )}
        </div>
      )}

      {/* =========================================================
          TAB 3: FAT DISTRIBUTION BOXES (علب التوزيع)
         ========================================================= */}
      {resolvedTab === 'fat_boxes' && (
        <div className="noc-glass rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-extrabold text-white flex items-center gap-2">
                <Box className="h-4 w-4 text-sky-400" />
                {isAr ? 'علب التوزيع الضوئية (FAT Splitter Boxes)' : 'Street FAT Splitter Boxes'}
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                {isAr
                  ? 'خريطة بصرية لمنافذ كل علبة (أخضر = مشترك مفعّل، رمادي = منفذ فارغ جاهز للتوصيل، أحمر = منفذ معطوب).'
                  : 'Visual splitter port grid (Green = Assigned, Gray = Free for new customer, Red = Faulty port).'}
              </p>
            </div>

            {!readOnly && (
              <div className="inline-flex rounded-xl border border-slate-800 bg-[#060B19]/75 p-1">
                <button
                  type="button"
                  onClick={() => setFatPortClickMode('inspect')}
                  className={`rounded-lg px-3 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                    fatPortClickMode === 'inspect'
                      ? 'bg-sky-400 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {isAr ? 'فحص / تعيين مشترك' : 'Assign / Inspect'}
                </button>
                <button
                  type="button"
                  onClick={() => setFatPortClickMode('toggle_fault')}
                  className={`rounded-lg px-3 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                    fatPortClickMode === 'toggle_fault'
                      ? 'bg-rose-500 text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {isAr ? 'تحديد منفذ معطوب 🔴' : 'Mark Faulty Port 🔴'}
                </button>
              </div>
            )}
          </div>

          {!readOnly && (
            <form
              onSubmit={(e) => void handleSaveFatBox(e)}
              className="grid gap-3 rounded-xl border border-slate-800/80 bg-[#060B19]/75 p-4 sm:grid-cols-2 lg:grid-cols-7"
            >
              <input
                type="text"
                dir="ltr"
                value={fatCode}
                onChange={(e) => setFatCode(e.target.value)}
                placeholder="FAT-01"
                className="rounded-xl border border-slate-700/80 bg-[#0D1528] px-3 py-2 font-mono text-xs text-white"
              />
              <input
                type="text"
                value={fatName}
                onChange={(e) => setFatName(e.target.value)}
                placeholder={isAr ? 'الاسم (حي الميدان)' : 'Location Name'}
                className="rounded-xl border border-slate-700/80 bg-[#0D1528] px-3 py-2 text-xs text-white"
              />
              <input
                type="text"
                value={fatAddress}
                onChange={(e) => setFatAddress(e.target.value)}
                placeholder={isAr ? 'العنوان التفصيلي' : 'Street Address'}
                className="rounded-xl border border-slate-700/80 bg-[#0D1528] px-3 py-2 text-xs text-white"
              />
              <select
                value={fatRatio}
                onChange={(e) => setFatRatio(e.target.value as FtthSplitterRatio)}
                className="rounded-xl border border-slate-700/80 bg-[#0D1528] px-3 py-2 font-mono text-xs text-white"
              >
                <option value="1:4">1:4 Splitter (4 Ports)</option>
                <option value="1:8">1:8 Splitter (8 Ports)</option>
                <option value="1:16">1:16 Splitter (16 Ports)</option>
                <option value="1:32">1:32 Splitter (32 Ports)</option>
                <option value="1:64">1:64 Splitter (64 Ports)</option>
              </select>
              <input
                type="text"
                dir="ltr"
                value={fatPonPort}
                onChange={(e) => setFatPonPort(e.target.value)}
                placeholder="0/1/0"
                className="rounded-xl border border-slate-700/80 bg-[#0D1528] px-3 py-2 font-mono text-xs text-white"
              />
              <input
                type="text"
                dir="ltr"
                value={fatGps}
                onChange={(e) => setFatGps(e.target.value)}
                placeholder="36.2025, 37.1350"
                className="rounded-xl border border-slate-700/80 bg-[#0D1528] px-3 py-2 font-mono text-xs text-white"
              />
              <div className="flex gap-2">
                <button
                  type="submit"
                  className="flex-1 rounded-xl bg-sky-400 px-3 py-2 text-xs font-extrabold text-slate-950 hover:bg-sky-300 transition cursor-pointer"
                >
                  {fatEditingId ? (isAr ? 'تحديث' : 'Update') : isAr ? '+ إضافة FAT' : '+ Add FAT'}
                </button>
                {fatEditingId && (
                  <button
                    type="button"
                    onClick={resetFatForm}
                    className="rounded-xl border border-slate-700 px-2.5 py-2 text-xs text-slate-300 hover:text-white cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </form>
          )}

          {/* Search & Summary Bar for FAT Boxes */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search className="pointer-events-none absolute start-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={fatSearch}
                onChange={(e) => setFatSearch(e.target.value)}
                placeholder={isAr ? 'ابحث برقم العلبة (FAT) أو الحي...' : 'Search FAT ID or neighborhood...'}
                className="w-full rounded-xl border border-slate-700/80 bg-[#060B19]/75 ps-8 pe-3 py-2 text-xs text-white focus:border-sky-400 focus:outline-none"
              />
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300 tabular-nums">
              <span>
                {isAr ? 'إجمالي العلب:' : 'Total Boxes:'}{' '}
                <strong className="font-mono text-sky-300">{fatBoxes.length}</strong>
              </span>
              <span>·</span>
              <span>
                {isAr ? 'المنافذ الكلية:' : 'Total Ports:'}{' '}
                <strong className="font-mono text-white">
                  {fatBoxes.reduce((sum, b) => sum + getSplitterPortCount(b.splitterRatio), 0)}
                </strong>
              </span>
              <span>·</span>
              <span>
                {isAr ? 'المستخدمة:' : 'Used:'}{' '}
                <strong className="font-mono text-emerald-300">
                  {fatBoxes.reduce(
                    (sum, b) =>
                      sum +
                      subscribers.filter((s) => s.fatBoxId === b.code || s.fatBoxId === b.id).length,
                    0
                  )}
                </strong>
              </span>
            </div>
          </div>

          {filteredFatBoxes.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-400">
              {fatBoxes.length === 0
                ? isAr
                  ? 'لم يتم إضافة أي علبة FAT بعد.'
                  : 'No FAT boxes added yet.'
                : isAr
                ? 'لا توجد علب توزيع مطابقة للبحث.'
                : 'No FAT boxes match your search.'}
            </p>
          ) : (
            <div className="grid gap-5 md:grid-cols-2">
              {filteredFatBoxes.map((box) => {
                const portTotal = getSplitterPortCount(box.splitterRatio);
                const faultySet = new Set(box.faultyPorts || []);
                const boxMaps = buildGoogleMapsLink(box.gpsCoords);
                const linkedSubs = subscribers.filter(
                  (s) => s.fatBoxId === box.code || s.fatBoxId === box.id
                );
                const assignedCount = linkedSubs.length;
                const freeCount = Math.max(0, portTotal - assignedCount - faultySet.size);

                return (
                  <div
                    key={box.id}
                    className="rounded-xl border border-slate-800/80 bg-[#060B19]/75 p-5 space-y-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-extrabold text-sky-300">
                            {box.code}
                          </span>
                          <span className="text-xs font-bold text-white">{box.name}</span>
                          <span className="font-mono text-[11px] text-slate-400">
                            {box.splitterRatio}
                          </span>
                          <span className="rounded-md border border-emerald-500/35 bg-emerald-500/12 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-300 tabular-nums">
                            {assignedCount}/{portTotal} {isAr ? 'مستخدم' : 'Used'} · {freeCount}{' '}
                            {isAr ? 'فارغ' : 'Free'}
                          </span>
                        </div>
                        <p className="mt-1 font-mono text-[11px] text-slate-400" dir="ltr">
                          PON: {box.ponPort} {box.address ? `• ${box.address}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {boxMaps && (
                          <a
                            href={boxMaps}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="rounded-lg border border-slate-700 p-1.5 text-sky-300 hover:border-sky-400/50"
                          >
                            <MapPin className="h-3.5 w-3.5" />
                          </a>
                        )}
                        {!readOnly && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleEditFatBox(box)}
                              className="rounded-lg border border-slate-700 p-1.5 text-slate-400 hover:text-sky-300 cursor-pointer"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteFatBox(box)}
                              className="rounded-lg border border-slate-700 p-1.5 text-slate-400 hover:text-rose-300 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5">
                      {Array.from({ length: portTotal }, (_, idx) => {
                        const portNum = idx + 1;
                        const isFaulty = faultySet.has(portNum);
                        const occupant = linkedSubs.find((s) => s.portNumber === portNum);

                        const cellStyle = isFaulty
                          ? 'border-rose-500/50 bg-rose-500/20 text-rose-200 hover:bg-rose-500/30'
                          : occupant
                          ? 'border-emerald-500/45 bg-emerald-500/18 text-emerald-200 hover:bg-emerald-500/28'
                          : 'border-slate-700/80 bg-[#0D1528] text-slate-400 hover:border-sky-400/60 hover:text-sky-300';

                        return (
                          <button
                            key={portNum}
                            type="button"
                            disabled={readOnly}
                            onClick={() => {
                              if (readOnly) return;
                              if (fatPortClickMode === 'toggle_fault') {
                                void handleToggleFatPortFaulty(box, portNum);
                                return;
                              }
                              if (occupant) {
                                handleEditSubscriber(occupant);
                              } else {
                                resetSubscriberForm();
                                setSubFatBoxId(box.code);
                                setSubPonPort(box.ponPort);
                                setSubPortNum(portNum);
                                setSubGps(box.gpsCoords || '36.2021, 37.1343');
                                setShowSubForm(true);
                                setActiveTab('subscribers');
                              }
                            }}
                            title={
                              isFaulty
                                ? `Port #${portNum}: FAULTY`
                                : occupant
                                ? `Port #${portNum}: ${occupant.fullName} (${occupant.rxPowerDbm ?? 'N/A'} dBm)`
                                : `Port #${portNum}: Free — click to assign`
                            }
                            className={`rounded-lg border p-1.5 text-center font-mono text-[10px] font-bold transition cursor-pointer ${cellStyle}`}
                          >
                            <div>P{portNum}</div>
                            <div className="truncate text-[9px] font-normal">
                              {isFaulty
                                ? isAr
                                  ? 'عطل'
                                  : 'BAD'
                                : occupant
                                ? occupant.rxPowerDbm !== null
                                  ? `${occupant.rxPowerDbm}`
                                  : 'LOS'
                                : isAr
                                ? 'فارغ'
                                : 'Free'}
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {/* Linked Subscribers Summary on this FAT Box */}
                    {linkedSubs.length > 0 && (
                      <div className="border-t border-slate-800/80 pt-2.5 space-y-1.5">
                        <p className="text-[11px] font-bold text-slate-400">
                          {isAr ? 'المشتركون المرتبطون بهذه العلبة:' : 'Linked Subscribers:'}
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {linkedSubs.map((ls) => {
                            const diag = diagnoseOnuSignalHealth(ls.rxPowerDbm, ls.opticalStatus);
                            return (
                              <button
                                key={ls.id}
                                type="button"
                                disabled={readOnly}
                                onClick={() => {
                                  if (readOnly) return;
                                  handleEditSubscriber(ls);
                                  setActiveTab('subscribers');
                                }}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-[#0D1528] px-2 py-1 text-[11px] text-slate-200 hover:border-sky-400/50 cursor-pointer"
                              >
                                <span>
                                  {diag.severity === 'healthy'
                                    ? '🟢'
                                    : diag.severity === 'weak_alert'
                                    ? '🟡'
                                    : '🔴'}
                                </span>
                                <span className="font-bold">{ls.fullName}</span>
                                <span className="font-mono text-[10px] text-slate-400" dir="ltr">
                                  P{ls.portNumber} ({ls.rxPowerDbm ?? 'LOS'} dBm)
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* =========================================================
          TAB 4: FIELD MAINTENANCE TICKETS (تذاكر الصيانة الميدانية)
         ========================================================= */}
      {resolvedTab === 'field_tickets' && (
        <div className="noc-glass rounded-2xl p-5 sm:p-6 space-y-5">
          <div>
            <h3 className="text-base font-extrabold text-white flex items-center gap-2">
              <ClipboardList className="h-4 w-4 text-amber-400" />
              {isAr
                ? 'تذاكر الصيانة الميدانية واللحام (Field Maintenance Tickets)'
                : 'Field Splicing & Maintenance Tickets'}
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              {isAr
                ? 'متابعة الفنيين مع إحداثيات GPS للعميل والتحقق من الإشارة الضوئية قبل وبعد الإصلاح (Pre/Post dBm).'
                : 'Track field technicians with subscriber GPS links and pre-repair vs post-repair dBm verification.'}
            </p>
          </div>

          {!readOnly && (
            <form
              onSubmit={(e) => void handleCreateTicket(e)}
              className="grid gap-3 rounded-xl border border-slate-800/80 bg-[#060B19]/75 p-4 sm:grid-cols-2 lg:grid-cols-4"
            >
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                {isAr ? 'نوع العطل' : 'Issue Type'}
              </label>
              <select
                value={ticketIssueType}
                onChange={(e) =>
                  setTicketIssueType(e.target.value as FtthFieldTicket['issueType'])
                }
                className="w-full rounded-xl border border-slate-700/80 bg-[#0D1528] px-3 py-2 text-xs text-white"
              >
                <option value="fiber_cut">{isAr ? 'قطع فايبر (LOS)' : 'Fiber Cut (LOS)'}</option>
                <option value="high_attenuation">
                  {isAr ? 'ضعف إشارة شديد' : 'High Attenuation'}
                </option>
                <option value="dying_gasp">
                  {isAr ? 'انقطاع كهرباء (Dying Gasp)' : 'Dying Gasp Check'}
                </option>
                <option value="splitter_fault">
                  {isAr ? 'عطل منفذ سبلتر FAT' : 'FAT Splitter Fault'}
                </option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                {isAr ? 'الأولوية' : 'Priority'}
              </label>
              <select
                value={ticketPriority}
                onChange={(e) =>
                  setTicketPriority(e.target.value as FtthFieldTicket['priority'])
                }
                className="w-full rounded-xl border border-slate-700/80 bg-[#0D1528] px-3 py-2 text-xs text-white"
              >
                <option value="critical">{isAr ? 'حرج جداً' : 'Critical'}</option>
                <option value="high">{isAr ? 'عالي' : 'High'}</option>
                <option value="medium">{isAr ? 'متوسط' : 'Medium'}</option>
                <option value="low">{isAr ? 'منخفض' : 'Low'}</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                {isAr ? 'المشترك المعني' : 'Subscriber'}
              </label>
              <select
                value={ticketSubId}
                onChange={(e) => handleSelectTicketSubscriber(e.target.value)}
                className="w-full rounded-xl border border-slate-700/80 bg-[#0D1528] px-3 py-2 text-xs text-white"
              >
                <option value="">{isAr ? '-- اختر مشتركاً --' : '-- Select Subscriber --'}</option>
                {subscribers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName} ({s.fatBoxId})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                {isAr ? 'الفني المكلّف' : 'Assigned Technician'}
              </label>
              <input
                type="text"
                value={ticketTech}
                onChange={(e) => setTicketTech(e.target.value)}
                placeholder={isAr ? 'اسم الفني (أبو عمر)' : 'Technician Name'}
                className="w-full rounded-xl border border-slate-700/80 bg-[#0D1528] px-3 py-2 text-xs text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                {isAr ? 'إحداثيات GPS' : 'GPS Location'}
              </label>
              <input
                type="text"
                dir="ltr"
                value={ticketGps}
                onChange={(e) => setTicketGps(e.target.value)}
                placeholder="36.2025, 37.1350"
                className="w-full rounded-xl border border-slate-700/80 bg-[#0D1528] px-3 py-2 font-mono text-xs text-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                  {isAr ? 'قبل الإصلاح dBm' : 'Pre-Repair dBm'}
                </label>
                <input
                  type="number"
                  step="0.1"
                  dir="ltr"
                  value={ticketPreDbm}
                  onChange={(e) => setTicketPreDbm(e.target.value)}
                  className="w-full rounded-xl border border-slate-700/80 bg-[#0D1528] px-2.5 py-2 font-mono text-xs text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                  {isAr ? 'بعد الإصلاح dBm' : 'Post-Repair dBm'}
                </label>
                <input
                  type="number"
                  step="0.1"
                  dir="ltr"
                  value={ticketPostDbm}
                  onChange={(e) => setTicketPostDbm(e.target.value)}
                  placeholder="-19.2"
                  className="w-full rounded-xl border border-slate-700/80 bg-[#0D1528] px-2.5 py-2 font-mono text-xs text-white"
                />
              </div>
            </div>

            <div className="sm:col-span-2 flex items-end gap-2">
              <div className="flex-1">
                <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                  {isAr ? 'وصف العطل أو ملاحظات OTDR' : 'Fault Description / OTDR Notes'}
                </label>
                <input
                  type="text"
                  value={ticketDesc}
                  onChange={(e) => setTicketDesc(e.target.value)}
                  placeholder={
                    isAr ? 'قطع كابل دروب على مسافة 120م من علبة FAT-01' : 'Drop cable cut 120m from FAT-01'
                  }
                  className="w-full rounded-xl border border-slate-700/80 bg-[#0D1528] px-3 py-2 text-xs text-white"
                />
              </div>
              <button
                type="submit"
                className="shrink-0 rounded-xl bg-amber-400 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-300 transition cursor-pointer"
              >
                {isAr ? '+ فتح تذكرة' : '+ Create Ticket'}
              </button>
            </div>
            </form>
          )}

          {fieldTickets.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-400">
              {isAr ? 'لا توجد تذاكر صيانة ميدانية مفتوحة.' : 'No field maintenance tickets yet.'}
            </p>
          ) : (
            <div className="space-y-2.5">
              {fieldTickets.map((tkt) => {
                const tktMaps = tkt.gpsCoords ? buildGoogleMapsLink(tkt.gpsCoords) : '';
                const statusBadge =
                  tkt.status === 'resolved'
                    ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-300'
                    : tkt.status === 'in_progress' || tkt.status === 'dispatched'
                    ? 'border-amber-500/35 bg-amber-500/12 text-amber-300'
                    : 'border-rose-500/40 bg-rose-500/12 text-rose-300';

                const statusLabel =
                  tkt.status === 'resolved'
                    ? isAr
                      ? 'تم الحل ✅'
                      : 'Resolved'
                    : tkt.status === 'in_progress' || tkt.status === 'dispatched'
                    ? isAr
                      ? 'قيد التنفيذ 🚚'
                      : 'In Progress'
                    : isAr
                    ? 'مفتوحة 🔴'
                    : 'Open';

                return (
                  <div
                    key={tkt.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800/80 bg-[#060B19]/75 px-4 py-3"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-extrabold text-white">{tkt.description}</span>
                        {tkt.subscriberName && (
                          <span className="rounded-md border border-slate-700 px-1.5 py-0.5 text-[10px] text-sky-300">
                            {tkt.subscriberName}
                          </span>
                        )}
                        {tkt.fatBoxId && (
                          <span className="rounded-md border border-slate-700 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                            {tkt.fatBoxId}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
                        <span>
                          {isAr ? 'الفني:' : 'Tech:'} {tkt.assignedTech || 'Unassigned'}
                        </span>
                        <span className="font-mono uppercase">{tkt.priority}</span>
                        {tkt.preRepairDbm !== undefined && tkt.preRepairDbm !== null && (
                          <span className="font-mono text-rose-300" dir="ltr">
                            Pre: {tkt.preRepairDbm} dBm
                          </span>
                        )}
                        {tkt.postRepairDbm !== undefined && tkt.postRepairDbm !== null && (
                          <span className="font-mono text-emerald-300" dir="ltr">
                            Post: {tkt.postRepairDbm} dBm
                          </span>
                        )}
                        {tktMaps && (
                          <a
                            href={tktMaps}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-bold text-sky-300 hover:underline"
                          >
                            <MapPin className="h-3 w-3" />
                            GPS
                          </a>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] text-slate-400">
                          {isAr ? 'بعد:' : 'Post dBm:'}
                        </span>
                        <input
                          type="number"
                          step="0.1"
                          dir="ltr"
                          disabled={readOnly}
                          defaultValue={
                            tkt.postRepairDbm !== null && tkt.postRepairDbm !== undefined
                              ? String(tkt.postRepairDbm)
                              : ''
                          }
                          placeholder="-19.5"
                          onBlur={(e) => {
                            if (readOnly) return;
                            const val = e.target.value.trim();
                            const num = val ? Number(val) : null;
                            if (num !== tkt.postRepairDbm && (num === null || Number.isFinite(num))) {
                              void handleUpdateTicket(tkt, { postRepairDbm: num });
                            }
                          }}
                          className="w-20 rounded-lg border border-slate-700/80 bg-[#0D1528] px-2 py-1 font-mono text-[11px] text-white disabled:opacity-60"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={readOnly}
                        onClick={() => void handleCycleTicketStatus(tkt)}
                        className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold ${readOnly ? 'opacity-80 cursor-default' : 'cursor-pointer'} ${statusBadge}`}
                      >
                        {statusLabel}
                      </button>
                      {!readOnly && (
                        <button
                          type="button"
                          onClick={() => void handleDeleteTicket(tkt)}
                          className="rounded-lg border border-slate-700/80 p-1.5 text-slate-400 hover:text-rose-300 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* =========================================================
          TAB 5: FTTH OPTICAL LOSS & SPLITTER BUDGET
         ========================================================= */}
      {resolvedTab === 'optical_budget' && (
        <div className="noc-glass rounded-2xl p-5 sm:p-6 space-y-5">
          <div>
            <h3 className="text-base font-extrabold text-white flex items-center gap-2">
              <Calculator className="h-4 w-4 text-sky-400" />
              {isAr
                ? 'حاسبة ميزانية الفقد الضوئي والسبلترات (Optical Loss Budget)'
                : 'FTTH Optical Loss & Splitter Budget Calculator'}
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              {isAr
                ? 'احسب قوة الإشارة المتوقعة عند المشترك (dBm) قبل سحب الكابل بناءً على المسافة، سبلترات التوزيع، واللحامات.'
                : 'Verify expected ONT Rx power (dBm) before deployment based on fiber distance, cascade splitters, splices, and connectors.'}
            </p>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <div className="grid gap-3.5 rounded-xl border border-slate-800/80 bg-[#060B19]/75 p-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                  {isAr ? 'قدرة OLT Tx (dBm)' : 'OLT SFP+ Tx Power (dBm)'}
                </label>
                <input
                  type="number"
                  step="0.5"
                  dir="ltr"
                  value={calcOltTx}
                  onChange={(e) => setCalcOltTx(Number(e.target.value) || 0)}
                  className="w-full rounded-xl border border-slate-700/80 bg-[#0D1528] px-3 py-2 font-mono text-xs text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                  {isAr ? 'طول مسار الألياف (km)' : 'Fiber Distance (km)'}
                </label>
                <input
                  type="number"
                  step="0.5"
                  min={0}
                  dir="ltr"
                  value={calcDistanceKm}
                  onChange={(e) => setCalcDistanceKm(Number(e.target.value) || 0)}
                  className="w-full rounded-xl border border-slate-700/80 bg-[#0D1528] px-3 py-2 font-mono text-xs text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                  {isAr ? 'السبلتر الأولي (ODF/FDT)' : 'Primary Splitter'}
                </label>
                <select
                  value={calcPrimaryRatio}
                  onChange={(e) => setCalcPrimaryRatio(e.target.value as CalculatorSplitterRatio)}
                  className="w-full rounded-xl border border-slate-700/80 bg-[#0D1528] px-3 py-2 font-mono text-xs text-white"
                >
                  {(['1:2', '1:4', '1:8', '1:16', '1:32', '1:64'] as CalculatorSplitterRatio[]).map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                  {isAr ? 'السبلتر الثانوي (FAT Box)' : 'Secondary Splitter (FAT)'}
                </label>
                <select
                  value={calcSecondaryRatio}
                  onChange={(e) =>
                    setCalcSecondaryRatio(e.target.value as 'none' | CalculatorSplitterRatio)
                  }
                  className="w-full rounded-xl border border-slate-700/80 bg-[#0D1528] px-3 py-2 font-mono text-xs text-white"
                >
                  <option value="none">{isAr ? 'بدون سبلتر ثانوي' : 'None (Single Stage)'}</option>
                  {(['1:2', '1:4', '1:8', '1:16', '1:32', '1:64'] as CalculatorSplitterRatio[]).map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                  {isAr ? 'عدد نقاط اللحام (Splices)' : 'Fusion Splices Count'}
                </label>
                <input
                  type="number"
                  min={0}
                  dir="ltr"
                  value={calcSplices}
                  onChange={(e) => setCalcSplices(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full rounded-xl border border-slate-700/80 bg-[#0D1528] px-3 py-2 font-mono text-xs text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                  {isAr ? 'عدد الوصلات (Connectors)' : 'APC/UPC Connectors'}
                </label>
                <input
                  type="number"
                  min={0}
                  dir="ltr"
                  value={calcConnectors}
                  onChange={(e) => setCalcConnectors(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full rounded-xl border border-slate-700/80 bg-[#0D1528] px-3 py-2 font-mono text-xs text-white"
                />
              </div>
            </div>

            <div className="rounded-xl border border-slate-800/80 bg-[#060B19]/75 p-6 flex flex-col justify-between space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-slate-400">
                    {isAr ? 'القدرة المتوقعة عند ONU المشترك' : 'Expected ONU Rx Power'}
                  </p>
                  <p className="mt-1 font-mono text-3xl font-black text-white tabular-nums" dir="ltr">
                    {opticalBudgetResult.expectedRxDbm} dBm
                  </p>
                </div>
                <span
                  className={`rounded-xl border px-3.5 py-2 text-xs font-extrabold ${
                    opticalBudgetResult.health === 'optimal'
                      ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-300'
                      : opticalBudgetResult.health === 'warning'
                      ? 'border-amber-500/35 bg-amber-500/12 text-amber-300'
                      : 'border-rose-500/40 bg-rose-500/12 text-rose-300'
                  }`}
                >
                  {opticalBudgetResult.health === 'optimal'
                    ? isAr
                      ? 'مثالية 🟢 (-15 إلى -24 dBm)'
                      : 'Optimal 🟢'
                    : opticalBudgetResult.health === 'warning'
                    ? isAr
                      ? 'ضعيفة 🟡 (-24 إلى -27 dBm)'
                      : 'Weak 🟡'
                    : isAr
                    ? 'خطر انقطاع 🔴 (< -27 dBm)'
                    : 'Drop Risk 🔴'}
                </span>
              </div>

              <div className="rounded-lg border border-slate-800 bg-[#0D1528]/80 px-3 py-2 text-[11px] text-slate-300">
                {opticalBudgetResult.health === 'optimal'
                  ? isAr
                    ? '✅ هامش الإشارة ممتاز ومناسب للاستقرار الطويل حتى مع التمديدات الإضافية.'
                    : '✅ Strong optical budget with ample headroom.'
                  : opticalBudgetResult.health === 'warning'
                  ? isAr
                    ? '⚠️ الإشارة ضعيفة نسبياً — يُنصح بتقليل نسبة السبلتر الثانوي أو تقليل الوصلات لتحسين الهامش فوق -24 dBm.'
                    : '⚠️ Tight margin — consider smaller splitter ratio or cleaner APC splices.'
                  : isAr
                  ? '🚨 خطر انقطاع مؤكد — المسار يتجاوز حد حساسية الـ ONU؛ استخدم OLT SFP+ أقوى أو خفّض نسبة السبلتر.'
                  : '🚨 High drop risk — exceeds typical GPON ONU sensitivity; reduce split ratio or use Class C+/C++ SFP.'}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                <div className="rounded-lg border border-slate-800 bg-[#0D1528] p-2.5">
                  <p className="text-[10px] text-slate-400">{isAr ? 'فقد الكابل' : 'Fiber Loss'}</p>
                  <p className="mt-0.5 font-mono font-bold text-white" dir="ltr">
                    -{opticalBudgetResult.fiberLossDb} dB
                  </p>
                </div>
                <div className="rounded-lg border border-slate-800 bg-[#0D1528] p-2.5">
                  <p className="text-[10px] text-slate-400">
                    {isAr ? 'فقد السبلترات' : 'Splitter Loss'}
                  </p>
                  <p className="mt-0.5 font-mono font-bold text-white" dir="ltr">
                    -{opticalBudgetResult.splitterLossDb} dB
                  </p>
                </div>
                <div className="rounded-lg border border-slate-800 bg-[#0D1528] p-2.5">
                  <p className="text-[10px] text-slate-400">
                    {isAr ? 'لحامات + وصلات' : 'Splice & Conn.'}
                  </p>
                  <p className="mt-0.5 font-mono font-bold text-white" dir="ltr">
                    -{(opticalBudgetResult.spliceLossDb + opticalBudgetResult.connectorLossDb).toFixed(2)} dB
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-slate-800 pt-3 text-xs">
                <span className="text-slate-400">
                  {isAr ? 'إجمالي الفقد الضوئي للمسار' : 'Total End-to-End Attenuation'}
                </span>
                <span className="font-mono text-sm font-extrabold text-sky-300" dir="ltr">
                  {opticalBudgetResult.totalLossDb} dB
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {resolvedTab === 'visual_lab' && (
        <VisualNetworkLab
          lang={lang}
          vendor="huawei_zte"
          titleAr="المحاكي البصري لمسار الفايبر (BRAS + OLT + Splitter + ONU)"
          titleEn="FTTH Fiber Visual Packet Tracer Lab"
        />
      )}

      {/* =========================================================
          MODAL 1: 1-CLICK AUTHORIZE & PROVISION DISCOVERED ONT
         ========================================================= */}
      {authOntTarget && !readOnly && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
          <div className="noc-glass w-full max-w-2xl rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-slate-800/80 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-white flex items-center gap-2">
                  <Zap className="h-4 w-4 text-sky-400" />
                  {isAr ? 'اعتماد وتفعيل ONT تلقائياً (OLT + RADIUS)' : 'Authorize & Provision ONT'}
                </h3>
                <p className="mt-1 font-mono text-[11px] text-sky-300" dir="ltr">
                  SN: {authOntTarget.serialNumber} • PON {authOntTarget.ponPort} • Rx:{' '}
                  {authOntTarget.rxPowerDbm} dBm
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAuthOntTarget(null)}
                className="rounded-lg border border-slate-700 p-1.5 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleConfirmAuthorizeOnt(e)} className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                  {isAr ? 'الاسم الكامل للمشترك' : 'Subscriber Full Name'}
                </label>
                <input
                  type="text"
                  required
                  value={authFullName}
                  onChange={(e) => setAuthFullName(e.target.value)}
                  placeholder={isAr ? 'خالد العلي' : 'Khaled Al-Ali'}
                  className="w-full rounded-xl border border-slate-700/80 bg-[#060B19]/75 px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                  {isAr ? 'رقم الهاتف (واتساب)' : 'Phone Number'}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={authPhone}
                  onChange={(e) => setAuthPhone(e.target.value)}
                  className="w-full rounded-xl border border-slate-700/80 bg-[#060B19]/75 px-3 py-2 font-mono text-xs text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                  {isAr ? 'اسم مستخدم PPPoE' : 'PPPoE Username'}
                </label>
                <input
                  type="text"
                  required
                  dir="ltr"
                  value={authPppUser}
                  onChange={(e) => setAuthPppUser(e.target.value)}
                  className="w-full rounded-xl border border-slate-700/80 bg-[#060B19]/75 px-3 py-2 font-mono text-xs text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                  {isAr ? 'كلمة مرور PPPoE' : 'PPPoE Password'}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={authPppPass}
                  onChange={(e) => setAuthPppPass(e.target.value)}
                  className="w-full rounded-xl border border-slate-700/80 bg-[#060B19]/75 px-3 py-2 font-mono text-xs text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                  {isAr ? 'الباقة' : 'Plan'}
                </label>
                <input
                  type="text"
                  value={authPlan}
                  onChange={(e) => setAuthPlan(e.target.value)}
                  className="w-full rounded-xl border border-slate-700/80 bg-[#060B19]/75 px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                  {isAr ? 'الآي بي الثابت (Framed-IP)' : 'Static IP'}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={authStaticIp}
                  onChange={(e) => setAuthStaticIp(e.target.value)}
                  className="w-full rounded-xl border border-slate-700/80 bg-[#060B19]/75 px-3 py-2 font-mono text-xs text-white"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-300">FAT</label>
                  <input
                    type="text"
                    dir="ltr"
                    value={authFatBoxId}
                    onChange={(e) => setAuthFatBoxId(e.target.value)}
                    className="w-full rounded-xl border border-slate-700/80 bg-[#060B19]/75 px-2.5 py-2 font-mono text-xs text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                    {isAr ? 'المنفذ' : 'Port'}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={32}
                    value={authPortNum}
                    onChange={(e) => setAuthPortNum(Number(e.target.value) || 1)}
                    className="w-full rounded-xl border border-slate-700/80 bg-[#060B19]/75 px-2.5 py-2 font-mono text-xs text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-300">VLAN</label>
                  <input
                    type="number"
                    min={1}
                    max={4094}
                    value={authVlanId}
                    onChange={(e) => setAuthVlanId(Number(e.target.value) || 110)}
                    className="w-full rounded-xl border border-slate-700/80 bg-[#060B19]/75 px-2.5 py-2 font-mono text-xs text-white"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-300">GPS</label>
                <input
                  type="text"
                  dir="ltr"
                  value={authGps}
                  onChange={(e) => setAuthGps(e.target.value)}
                  className="w-full rounded-xl border border-slate-700/80 bg-[#060B19]/75 px-3 py-2 font-mono text-xs text-white"
                />
              </div>

              <div className="sm:col-span-2 flex items-center justify-end gap-2 pt-2 border-t border-slate-800/80">
                <button
                  type="button"
                  onClick={() => setAuthOntTarget(null)}
                  className="rounded-xl border border-slate-700 px-4 py-2 text-xs font-bold text-slate-300 cursor-pointer"
                >
                  {isAr ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={authSubmitting}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-sky-400 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-sky-300 transition cursor-pointer disabled:opacity-60"
                >
                  <Zap className="h-3.5 w-3.5" />
                  {authSubmitting
                    ? isAr
                      ? 'جاري الاعتماد...'
                      : 'Provisioning...'
                    : isAr
                    ? 'اعتماد وحفظ وتوليد السكربت ⚡'
                    : 'Authorize & Provision ONT ⚡'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =========================================================
          MODAL 2: REMOTE WI-FI SSID / PASSWORD CHANGE
         ========================================================= */}
      {wifiModalSub && !readOnly && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
          <div className="noc-glass w-full max-w-md rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-slate-800/80 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-white flex items-center gap-2">
                  <Wifi className="h-4 w-4 text-indigo-400" />
                  {isAr ? 'تغيير Wi-Fi جهاز ONT عن بُعد' : 'Remote ONT Wi-Fi Change'}
                </h3>
                <p className="mt-1 text-xs text-slate-400">
                  {wifiModalSub.fullName} •{' '}
                  <span className="font-mono text-sky-300" dir="ltr">
                    {wifiModalSub.ontSerialNumber}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setWifiModalSub(null)}
                className="rounded-lg border border-slate-700 p-1.5 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleConfirmWifiChange(e)} className="space-y-3.5">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                  {isAr ? 'اسم شبكة الواي فاي الجديدة (SSID)' : 'New Wi-Fi SSID'}
                </label>
                <input
                  type="text"
                  required
                  dir="ltr"
                  value={wifiSsid}
                  onChange={(e) => setWifiSsid(e.target.value)}
                  className="w-full rounded-xl border border-slate-700/80 bg-[#060B19]/75 px-3 py-2 font-mono text-xs text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                  {isAr ? 'كلمة مرور WPA2 الجديدة (8+ أحرف)' : 'New WPA2 Password (8+ chars)'}
                </label>
                <input
                  type="text"
                  required
                  minLength={8}
                  dir="ltr"
                  value={wifiPassword}
                  onChange={(e) => setWifiPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-slate-700/80 bg-[#060B19]/75 px-3 py-2 font-mono text-xs text-white"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800/80">
                <button
                  type="button"
                  onClick={() => setWifiModalSub(null)}
                  className="rounded-xl border border-slate-700 px-4 py-2 text-xs font-bold text-slate-300 cursor-pointer"
                >
                  {isAr ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={wifiSaving}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-sky-400 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-sky-300 transition cursor-pointer disabled:opacity-60"
                >
                  <Wifi className="h-3.5 w-3.5" />
                  {wifiSaving
                    ? isAr
                      ? 'جاري الإرسال...'
                      : 'Sending...'
                    : isAr
                    ? 'إرسال التعديل للـ ONT 📶'
                    : 'Push Wi-Fi Update 📶'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};
