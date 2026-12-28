export type Language = 'ar' | 'en';
export type AppMode = 'sandbox' | 'live';
export type AppTheme = 'dark' | 'light';
export type RouterOSVersion = 'v7' | 'v6';

export type RbacModuleGroup =
  | 'mikrotik'
  | 'radius'
  | 'ftth'
  | 'cisco'
  | 'towers_finance'
  | 'ubiquiti'
  | 'pfsense'
  | 'huawei_zte';

export const ALL_RBAC_MODULE_GROUPS: RbacModuleGroup[] = [
  'mikrotik',
  'radius',
  'ftth',
  'cisco',
  'towers_finance',
  'ubiquiti',
  'pfsense',
  'huawei_zte',
];

export type ModuleAccessLevel = 'full' | 'view_only' | 'locked';
export type RbacPermissionsMap = Partial<Record<RbacModuleGroup, ModuleAccessLevel>>;
export type SubModulePermissionsMap = Partial<Record<string, ModuleAccessLevel>>;

export type ModuleId =
  | 'noc'
  | 'mikrotik_lab'
  | 'connection'
  | 'wizard'
  | 'pcc_security'
  | 'ismaeil_lb'
  | 'speedtest'
  | 'public_ip'
  | 'vpn_l2tp'
  | 'starlink_quota'
  | 'quota_guard'
  | 'loop_protect'
  | 'maintenance_mode'
  | 'daily_report'
  | 'topology'
  | 'radius_setup'
  | 'radius_profiles'
  | 'radius_vouchers'
  | 'radius_pppoe'
  | 'radius_resellers'
  | 'radius_reports'
  | 'radius_branches'
  | 'ftth_core'
  | 'cisco'
  | 'cisco_vlans'
  | 'cisco_l2'
  | 'cisco_lacp'
  | 'cisco_routing'
  | 'cisco_qos'
  | 'ubiquiti_pro'
  | 'pfsense_pro'
  | 'huawei_zte_pro'
  | 'troubleshooter'
  | 'portal'
  | 'finance'
  | 'vault'
  | 'towers'
  | 'calculator'
  | 'guide'
  | 'sandbox'
  | 'admin'
  | 'mikrotik_workspace'
  | 'tower_map'
  | 'rbac_center'
  | 'ai_assistant'
  | 'video_library';

export interface SubscriptionSettings {
  monthlyPriceUsd: number;
  whatsappNumber: string;
}

export type AccountType = 'standard' | 'reseller';
export type SessionAccountType = 'standard' | 'reseller' | 'sub_reseller';

export interface CustomerAccount {
  id: string;
  tenantUuid: string;
  username: string;
  passwordHash: string;
  customerName: string;
  accountType?: AccountType;
  allowedModules?: string[];
  modulePermissions?: RbacPermissionsMap;
  subModulePermissions?: SubModulePermissionsMap;
  maxRouters: number;
  expiryDate: string; // YYYY-MM-DD
  status: 'active' | 'suspended';
  createdAt: string;
  lastLoginAt?: string;
  boundRouterSerial?: string;
}

export interface SessionUser {
  role: 'superadmin' | 'customer';
  accountType?: SessionAccountType;
  username: string;
  displayName: string;
  tenantUuid: string;
  parentTenantUuid?: string;
  branchId?: string;
  branchName?: string;
  allowedModules?: string[];
  modulePermissions?: RbacPermissionsMap;
  subModulePermissions?: SubModulePermissionsMap;
  maxRouters: number;
  expiryDate?: string;
  lastActivityAt?: number;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actor: string;
  tenantUuid: string;
  action: string;
  severity: 'info' | 'warning' | 'critical';
  details: string;
}

export type ConnectionMethod = 'local_ip' | 'static_ip' | 'cloud_ddns';

export interface RouterProfile {
  id: string;
  name: string;
  model: string;
  osVersion: RouterOSVersion;
  connectionMethod: ConnectionMethod;
  host: string;
  port: number;
  apiUser: string;
  apiPassword: string;
  useHttps: boolean;
  lastConnectedAt?: string;
  status: 'connected' | 'disconnected' | 'sandbox';
}

export interface NocTelemetry {
  cpuLoad: number;
  ramUsedPercent: number;
  ramTotalMb: number;
  ramUsedMb: number;
  temperatureC: number | null;
  voltageV: number | null;
  uptime: string;
  activeHotspot: number;
  activePppoe: number;
  rxMbps: number;
  txMbps: number;
  pingMs?: number | null;
  interfaces?: Array<{ name: string; running: boolean }>;
  history: Array<{ time: string; rx: number; tx: number }>;
}

export interface SystemBroadcast {
  id: string;
  title: string;
  message: string;
  timestamp: number;
}

export interface NocAlertItem {
  id: string;
  severity: 'warning' | 'critical';
  titleAr: string;
  titleEn: string;
  detailAr: string;
  detailEn: string;
  timestamp: number;
}

export interface ZeroTouchConfig {
  osVersion: RouterOSVersion;
  routerIdentity: string;
  wanType: 'starlink_dhcp' | 'pppoe_client' | 'static_ip';
  wanInterface: string;
  wanPppoeUser: string;
  wanPppoePass: string;
  wanStaticIp: string;
  wanGateway: string;
  hasSecondaryWan: boolean;
  secondaryWanInterface: string;
  secondaryWanType: 'dhcp' | 'pppoe' | 'static';
  secondaryWanStaticIp: string;
  secondaryWanGateway: string;
  lanBridgeName: string;
  lanPorts: string[];
  lanSubnet: string;
  dhcpRange: string;
  serviceMode: 'hotspot' | 'pppoe' | 'dual' | 'nat_only';
  hotspotDnsName: string;
  dnsProvider: 'cloudflare_doh' | 'google_doh' | 'quad9';
  adminPassword: string;
  apiUsername: string;
  apiPassword: string;
  tenantUuid: string;
}

export interface SpeedProfile {
  id: string;
  name: string;
  downloadMbps: number;
  uploadMbps: number;
  dataQuotaGb: number;
  durationSeconds: number;
  durationLabelAr: string;
  durationLabelEn: string;
  sharedUsers: number;
  price: number;
  currency: string;
  serviceType: 'hotspot' | 'pppoe' | 'both';
}

export interface GeneratedVoucher {
  id: string;
  code: string;
  password: string;
  profileId: string;
  profileName: string;
  serviceType: 'hotspot' | 'pppoe';
  speedLabel: string;
  durationLabel: string;
  durationSeconds: number;
  dataQuotaGb: number;
  price: number;
  currency: string;
  createdAt: string;
  status: 'unused' | 'active' | 'expired';
}

export type VoucherTemplateType = 'classic' | 'royal_gold' | 'cyber_modern' | 'thermal_58mm';

export interface PccWanLink {
  id: string;
  name: string;
  interfaceName: string;
  gateway: string;
  weight: number;
}

export interface PccConfig {
  osVersion: RouterOSVersion;
  lanInterface: string;
  lanSubnet: string;
  wans: PccWanLink[];
  enableFailover: boolean;
  pingTarget: string;
}

export interface StarlinkGamingConfig {
  osVersion: RouterOSVersion;
  wanInterface: string;
  lanInterface: string;
  enableDoh: boolean;
  dohProvider: 'cloudflare' | 'google';
  enableMssClamp: boolean;
  mssValue: number;
  enableGamingQos: boolean;
  totalDownMbps: number;
  totalUpMbps: number;
  prioritizeGames: ('pubg' | 'freefire' | 'cod' | 'voip')[];
}

export interface SecurityShieldConfig {
  osVersion: RouterOSVersion;
  lanBridge: string;
  dhcpServerName: string;
  wanInterfaceList: string;
  blockNetcutArp: boolean;
  closeInsecurePorts: boolean;
  antiHotspotSharingTtl: boolean;
  protectWinboxLanOnly: boolean;
  lanTrustedSubnet: string;
}

export interface CiscoConfig {
  deviceType: 'switch_l2' | 'switch_l3' | 'router';
  hostname: string;
  domainName: string;
  enableSecret: string;
  sshUser: string;
  sshPassword: string;
  vlans: Array<{ id: number; name: string; subnet?: string }>;
  accessPorts: string;
  accessVlanId: number;
  trunkPorts: string;
  nativeVlanId: number;
  enablePortSecurity: boolean;
  portSecMaxMac: number;
  portSecViolation: 'restrict' | 'shutdown' | 'protect';
  routingMode: 'none' | 'static' | 'ospf' | 'bgp';
  defaultNextHop: string;
  ospfProcessId: number;
  ospfRouterId: string;
  ospfNetworks: string;
  bgpAsn?: number;
  bgpRouterId?: string;
  bgpNeighborIp?: string;
  bgpRemoteAsn?: number;
  bgpNetworks?: string;
  enableDhcpSnooping?: boolean;
  enableDai?: boolean;
  enableBpduGuard?: boolean;
  enableNatOverload: boolean;
  natInsideIf: string;
  natOutsideIf: string;
  natAclSubnet: string;
  enableRestconf: boolean;
}

export interface BackupVaultItem {
  id: string;
  name: string;
  type: 'rsc' | 'backup' | 'json';
  createdAt: string;
  routerHost: string;
  sizeLabel: string;
  content: string;
}

// === Part 2 Types (Modules 7 - 14) ===

export interface PortalPlan {
  id: string;
  name: string;
  speed: string;
  price: string;
  duration: string;
}

export interface CaptivePortalConfig {
  networkTitle: string;
  subtitle: string;
  primaryColor: string;
  bgColor: string;
  promoBanner: string;
  supportPhone1: string;
  supportPhone2: string;
  showSpeedTestBtn: boolean;
  loginMode?: 'user_pass' | 'pin_only';
  plans: PortalPlan[];
}

export type CurrencyCode = 'USD' | 'SYP' | 'TRY';

export interface ExchangeRates {
  SYP: number; // per 1 USD
  TRY: number; // per 1 USD
}

export interface ResellerAccount {
  id: string;
  name: string;
  phone: string;
  commissionPercent: number;
  maxDebtUsd: number;
  currentDebtUsd: number;
  cardsSoldCount: number;
  totalRevenueUsd: number;
  createdAt: string;
  isDemoData?: boolean;
}

export interface FinanceTransaction {
  id: string;
  date: string;
  type: 'income' | 'expense' | 'payment';
  category: string;
  description: string;
  amount: number;
  currency: CurrencyCode;
  amountUsd: number;
  resellerId?: string;
  isDemoData?: boolean;
}

export interface TowerNode {
  id: string;
  name: string;
  ip: string;
  type: 'sector' | 'ptp_bridge' | 'core_ap';
  signalDbm: number;
  ccqPercent: number;
  pingMs: number;
  status: 'online' | 'degraded' | 'offline';
  isDemoData?: boolean;
}

export interface CpeDevice {
  id: string;
  model: string;
  macAddress: string;
  serial: string;
  status: 'in_stock' | 'loaned' | 'sold';
  assignedTo: string;
  notes: string;
  isDemoData?: boolean;
}

export interface PppoeSubscriber {
  id: string;
  clientName: string;
  pppoeUsername: string;
  phone: string;
  monthlyFeeUsd: number;
  expiryDate: string; // YYYY-MM-DD
  speedLabel: string;
  notes?: string;
  createdAt: string;
  isDemoData?: boolean;
}

export interface TelegramBotConfig {
  enabled: boolean;
  botToken: string;
  adminChatId: string;
  notifyTowerDown: boolean;
  notifyDailyBackup: boolean;
  enableResellerVending: boolean;
  enableBatteryGuard?: boolean;
  lowVoltageThreshold?: number;
  secondaryPortsToShutdown?: string;
}

export interface SandboxInterface {
  name: string;
  type: 'ether' | 'wlan' | 'bridge' | 'cisco_ge';
  status: 'up' | 'down';
  mac: string;
  ip?: string;
  rxMbps: number;
  txMbps: number;
}

export interface SandboxState {
  mikrotikVersion: RouterOSVersion;
  mikrotikIdentity: string;
  mikrotikInterfaces: SandboxInterface[];
  mikrotikRoutes: Array<{ dst: string; gateway: string; table: string }>;
  mikrotikFirewallRules: string[];
  mikrotikActiveUsers: Array<{ user: string; ip: string; service: 'hotspot' | 'pppoe'; uptime: string }>;
  ciscoHostname: string;
  ciscoVlans: Array<{ id: number; name: string; ports: string }>;
  ciscoInterfaces: SandboxInterface[];
}

export interface RouterPublicInfo {
  publicIp: string;
  directIp?: string;
  directInterface?: string;
  cloudExitIp?: string;
  cloudDns: string;
  updatedAt?: number;
}

export interface DailyTrafficSample {
  dateYmd: string; // YYYY-MM-DD
  downloadBytes: number;
  uploadBytes: number;
  peakRxMbps: number;
  peakTxMbps: number;
  samplesCount: number;
  hourlyBytes: Record<string, { down: number; up: number }>;
  lastSampleMs: number;
}

export type TopologyVendor = 'ubiquiti' | 'mikrotik' | 'mimosa' | 'cambium' | 'subrouter';

export interface TopologyInterface {
  name: string;
  type: string;
  running: boolean;
  disabled: boolean;
  rxByte: number;
  txByte: number;
}

export interface TopologyNeighbor {
  id: string;
  identity: string;
  address: string;
  mac: string;
  interface: string;
  rawInterface?: string;
  platform: string;
  board?: string;
  vendor: TopologyVendor;
  online: boolean;
  source: 'neighbor' | 'arp' | 'merged';
}

export interface TopologyWanUplink {
  id: string;
  name: string;
  interfaceName: string;
  kind: 'pppoe' | 'dhcp' | 'static' | 'lte';
  gateway?: string;
  running: boolean;
  rxByte: number;
  txByte: number;
}

export interface TopologyRouterSummary {
  board: string;
  version: string;
  cpu: number;
  freeMem: number;
  totalMem: number;
  temp: number | null;
  volt: number | null;
}

export interface RouterTopologyData {
  routerInfo?: TopologyRouterSummary;
  interfaces: TopologyInterface[];
  neighbors: TopologyNeighbor[];
  wanUplinks: TopologyWanUplink[];
  timestamp: number;
}

// === Shaban Cloud RADIUS Types ===

export type RadiusModuleTabId =
  | 'radius_setup'
  | 'radius_profiles'
  | 'radius_vouchers'
  | 'radius_pppoe'
  | 'radius_resellers'
  | 'radius_reports'
  | 'radius_branches';

export interface SystemRadiusSettings {
  serverIp: string;
  sharedSecret: string;
  coaPort: number;
  updatedAt?: number;
}

export type RadiusServiceMode = 'hotspot' | 'pppoe' | 'both';
export type RadiusValidityMode = 'calendar' | 'uptime';
export type RadiusDurationUnit = 'hours' | 'days' | 'months';

export interface RadiusPlan {
  id: string;
  name: string;
  serviceMode: RadiusServiceMode;
  downloadMbps: number;
  uploadMbps: number;
  burstDownMbps?: number;
  burstUpMbps?: number;
  validityMode: RadiusValidityMode;
  durationValue: number;
  durationUnit: RadiusDurationUnit;
  durationSeconds: number;
  dataQuotaGb: number; // 0 = Unlimited
  sharedUsers: number;
  price: number;
  currency: CurrencyCode;
  // Collapsible optional advanced features (all MUST default to false)
  nightBoostEnabled: boolean;
  nightBoostDownMbps?: number;
  nightBoostUpMbps?: number;
  macLockEnabled: boolean;
  fupEnabled: boolean;
  fupDownMbps?: number;
  fupUpMbps?: number;
  rolloverEnabled: boolean;
  freezeOnOutage?: boolean;
  antiSharingTtl?: boolean;
  createdAt: string;
}

export type RadiusSpeedPlan = RadiusPlan;

export type RadiusVoucherStatus = 'new' | 'active' | 'expired' | 'blocked';
export type RadiusVoucherMode = 'qr_only' | 'pin_only' | 'user_pass';

export interface RadiusVoucher {
  id: string;
  code: string;
  password: string;
  usernameOnly: boolean;
  voucherMode?: RadiusVoucherMode;
  planId: string;
  planName: string;
  serviceMode: RadiusServiceMode;
  speedLabel: string;
  validityMode: RadiusValidityMode;
  durationLabelAr: string;
  durationLabelEn: string;
  durationSeconds: number;
  dataQuotaGb: number;
  price: number;
  currency: CurrencyCode;
  paymentType: 'cash' | 'debt';
  resellerId?: string;
  resellerName?: string;
  status: RadiusVoucherStatus;
  usedBytes: number;
  uptimeSeconds: number;
  firstLoginAt?: string;
  expiresAt?: string;
  createdAt: string;
  branchId?: string;
}

export interface RadiusPppoeSubscriber {
  id: string;
  clientName: string;
  username: string;
  password: string;
  phone: string;
  planId: string;
  planName: string;
  speedLabel: string;
  price: number;
  currency: CurrencyCode;
  paymentType: 'cash' | 'debt';
  resellerId?: string;
  expiryDate: string; // YYYY-MM-DD
  graceUntil?: string; // ISO timestamp for 24h emergency grace extension
  macAddress?: string;
  macLocked: boolean;
  isOnline: boolean;
  disabled: boolean;
  usedBytes: number;
  staticIp?: string;
  notes?: string;
  createdAt: string;
}

export interface RadiusReseller {
  id: string;
  name: string;
  shopName: string;
  phone: string;
  creditBalanceUsd: number;
  debtUsd: number;
  maxDebtUsd: number;
  commissionPercent: number;
  vouchersAllocated: number;
  vouchersSold: number;
  currency: CurrencyCode;
  createdAt: string;
}

export interface RadiusSessionLog {
  id: string;
  username: string;
  service: 'hotspot' | 'pppoe';
  ipAddress: string;
  macAddress: string;
  nasIdentifier: string;
  startTime: string;
  endTime?: string;
  durationSeconds: number;
  rxBytes: number;
  txBytes: number;
  status: 'online' | 'closed';
  terminateCause?: string;
}

export interface RadiusSetupState {
  linked: boolean;
  linkedRouterId?: string;
  linkedAt?: string;
  bruteForceShield: boolean; // MUST default to false
  boundRouterSerial?: string;
}

export interface RadiusOverlayPosition {
  x: number; // percentage 0..90
  y: number; // percentage 0..90
}

export type RadiusPrintTemplate =
  | 'cyber_modern'
  | 'royal_gold'
  | 'classic'
  | 'thermal_58mm'
  | 'custom_image';

export type RadiusPrintPaperMode = 'a4_24' | 'a4_32' | 'thermal_58' | 'thermal_80';

export interface RadiusCardDesignConfig {
  template: RadiusPrintTemplate;
  paperMode: RadiusPrintPaperMode;
  networkName: string;
  supportPhone: string;
  hotspotDns: string;
  customBgDataUrl?: string;
  textColor: string;
  accentColor: string;
  positions: {
    creds: RadiusOverlayPosition;
    speed: RadiusOverlayPosition;
    validity: RadiusOverlayPosition;
    price: RadiusOverlayPosition;
    qr: RadiusOverlayPosition;
  };
}

export interface RadiusBackupCardRow {
  username: string;
  password: string;
  package: string;
  service: 'hotspot' | 'pppoe' | 'both';
  status: RadiusVoucherStatus;
  remaining_time_seconds: number;
  remaining_data_bytes: number;
  expiration_date: string;
  created_at: string;
  branchId?: string;
}

export interface RadiusCloudCardRecord extends RadiusBackupCardRow {
  planId?: string;
  speedLabel?: string;
  price?: number;
  currency?: CurrencyCode;
  paymentType?: 'cash' | 'debt';
  branchId?: string;
  updatedAt: number;
}

export interface SubResellerAuthRecord {
  username: string;
  passwordHash: string;
  branchName: string;
  parentTenantUuid: string;
  branchId: string;
  status: 'active' | 'paused';
  allowedModules?: string[];
  modulePermissions?: RbacPermissionsMap;
  subModulePermissions?: SubModulePermissionsMap;
  expiryDate?: string;
  createdAt: string;
}

export interface RadiusSubBranch {
  branchId: string;
  branchName: string;
  username: string;
  parentTenantUuid: string;
  status: 'active' | 'paused';
  allowedModules?: string[];
  modulePermissions?: RbacPermissionsMap;
  subModulePermissions?: SubModulePermissionsMap;
  bound_router_serial?: string;
  routerId?: string;
  setup?: RadiusSetupState;
  plans?: RadiusPlan[];
  vouchers?: RadiusVoucher[];
  subscribers?: RadiusPppoeSubscriber[];
  resellers?: RadiusReseller[];
  sessions?: RadiusSessionLog[];
  cardDesign?: RadiusCardDesignConfig;
  cards?: Record<string, RadiusCloudCardRecord>;
  createdAt: string;
  updatedAt?: number;
}

export interface RadiusTenantData {
  setup: RadiusSetupState;
  plans: RadiusPlan[];
  vouchers: RadiusVoucher[];
  subscribers: RadiusPppoeSubscriber[];
  resellers: RadiusReseller[];
  sessions: RadiusSessionLog[];
  cardDesign: RadiusCardDesignConfig;
  cards?: Record<string, RadiusCloudCardRecord>;
  branches?: Record<string, RadiusSubBranch>;
  bound_router_serial?: string;
  subscriptionStatus?: 'active' | 'expired' | 'suspended';
}

// === Tenant-Isolated VPN & Ismaeil's Method Load Balancing ===

export interface TenantVpnCredentials {
  cleanId: string;
  serverIp: string;
  routerUser: string;
  vpnPass: string;
  clientUser: string;
  vpnClientPass: string;
  updatedAt?: number;
}

export interface IsmaeilLbWan {
  id: string;
  label: string;
  interfaceName: string;
  gateway: string;
  weight?: number;
}

export interface IsmaeilLbConfig {
  osVersion: RouterOSVersion;
  lanBridge: string;
  lanSubnet?: string;
  wanCount: 2 | 3;
  wans: IsmaeilLbWan[];
  prioritizeGamingVoip?: boolean;
}

// === Enterprise FTTH & OLT Pro (/ftth_data/{tenantUuid}) ===

export type FtthOltVendor = 'Huawei' | 'ZTE' | 'V-SOL' | 'C-Data' | 'FiberHome';
export type FtthOpticalStatus = 'online' | 'warning' | 'dying_gasp' | 'los' | 'offline';
export type FtthSplitterRatio = '1:4' | '1:8' | '1:16' | '1:32' | '1:64';

export interface FtthOltDevice {
  id: string;
  name: string;
  vendor: FtthOltVendor;
  localIp: string;
  port: number;
  protocol?: 'telnet' | 'ssh' | 'snmp';
  username: string;
  password: string;
  status?: 'online' | 'offline' | 'syncing';
  ponPortsCount?: number;
  lastSyncedAt?: number;
  createdAt: string;
}

export interface FtthPonPort {
  id: string;
  oltId: string;
  slotPort: string;
  txPowerDbm: number;
  onlineOnts: number;
  totalOnts: number;
  status: 'up' | 'down';
}

export interface FtthDiscoveredOnt {
  id: string;
  oltId: string;
  ponPort: string;
  serialNumber: string;
  vendor: string;
  rxPowerDbm: number | null;
  txPowerDbm: number | null;
  distanceMeters?: number;
  state: 'unconfigured' | 'online' | 'offline';
  discoveredAt: string;
}

export interface FtthOltCommand {
  id: string;
  oltId: string;
  oltName: string;
  vendor: FtthOltVendor;
  action: 'SYNC_OPTICAL_SIGNALS' | 'PROVISION_ONT' | 'REBOOT_ONT' | 'UPDATE_WIFI';
  payload?: Record<string, string | number>;
  status: 'pending' | 'executed';
  requestedAt: number;
}

export interface FtthSubscriber {
  id: string;
  fullName: string;
  phone: string;
  pppoeUsername: string;
  pppoePassword: string;
  planName: string;
  staticIp: string;
  ontSerialNumber: string;
  fatBoxId: string;
  portNumber: number;
  gpsCoords: string;
  rxPowerDbm: number | null;
  txPowerDbm?: number | null;
  opticalStatus: FtthOpticalStatus;
  oltId?: string;
  ponPort?: string;
  vlanId?: number;
  createdAt: string;
  updatedAt?: number;
}

export interface FtthFatBox {
  id: string;
  code: string;
  name: string;
  address?: string;
  splitterRatio: FtthSplitterRatio;
  gpsCoords: string;
  ponPort: string;
  faultyPorts?: number[];
  notes?: string;
  createdAt: string;
}

export interface FtthFieldTicket {
  id: string;
  subscriberId?: string;
  subscriberName?: string;
  fatBoxId?: string;
  gpsCoords?: string;
  preRepairDbm?: number | null;
  postRepairDbm?: number | null;
  issueType: 'fiber_cut' | 'high_attenuation' | 'power_outage' | 'new_drop';
  priority: 'low' | 'medium' | 'high';
  status: 'open' | 'in_progress' | 'dispatched' | 'resolved';
  description: string;
  assignedTech?: string;
  createdAt: string;
}

export interface FtthTenantData {
  olts: Record<string, FtthOltDevice>;
  pon_ports: Record<string, FtthPonPort>;
  discovered_onts: Record<string, FtthDiscoveredOnt>;
  subscribers: Record<string, FtthSubscriber>;
  fat_boxes: Record<string, FtthFatBox>;
  field_tickets: Record<string, FtthFieldTicket>;
}

// === Global System AI Key Config (/system_settings/ai_config) ===

export type AiProvider = 'gemini' | 'groq';

export interface SystemAiConfig {
  provider: AiProvider;
  apiKey: string;
  model?: string;
  enabled: boolean;
  updatedAt?: number;
}




