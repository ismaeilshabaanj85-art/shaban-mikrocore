import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BookOpen,
  Cable,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Eye,
  Film,
  HardDrive,
  Lock,
  Radio,
  Router,
  Server,
  Shield,
  Ticket,
  X,
} from 'lucide-react';
import { Language, ModuleAccessLevel, ModuleId, SessionUser } from '../types/mikrocore';
import { APP_VERSION } from '../engine/enterpriseToolsEngine';
import {
  canAccessPermissionsPanel,
  getModuleAccessLevel,
  getModuleGroupAccessLevel,
} from '../utils/rbac';
import type { FtthTab } from './modules/FtthCoreModule';
import type { NocTab } from './modules/LiveNocDashboard';
import type { CiscoTabId } from './modules/CiscoProModule';
import type { MultiVendorTabIntent } from './modules/MultiVendorWorkspaceModule';
import type { MikroTikSubTab } from './modules/MikroTikWorkspaceModule';
import type { UnifiedConnectivitySubTab } from './modules/UnifiedConnectivityModule';

export interface SidebarNavigationTarget {
  moduleId: ModuleId;
  ftthTab?: FtthTab;
  nocTab?: NocTab;
  ciscoTab?: CiscoTabId;
  multiVendorTab?: MultiVendorTabIntent;
  mikrotikTab?: MikroTikSubTab;
  connectivityTab?: UnifiedConnectivitySubTab;
  openAiAssistant?: boolean;
}

export interface SidebarNavProps {
  lang: Language;
  activeModule: ModuleId;
  activeFtthTab?: FtthTab;
  activeNocTab?: NocTab;
  activeCiscoTab?: CiscoTabId;
  activeMultiVendorTab?: MultiVendorTabIntent;
  activeMikrotikTab?: MikroTikSubTab;
  activeConnectivityTab?: UnifiedConnectivitySubTab;
  onSelectModule: (id: ModuleId) => void;
  onSelectTarget?: (target: SidebarNavigationTarget) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  user: SessionUser;
}

type AccentTone = 'cyan' | 'sky' | 'emerald' | 'blue' | 'teal' | 'amber' | 'violet' | 'rose';

interface DropdownNavItem {
  key: string;
  id: ModuleId;
  labelAr: string;
  labelEn: string;
  accessLevel: ModuleAccessLevel;
  showLockBadge?: boolean;
  ftthTab?: FtthTab;
  nocTab?: NocTab;
  ciscoTab?: CiscoTabId;
  multiVendorTab?: MultiVendorTabIntent;
  mikrotikTab?: MikroTikSubTab;
  connectivityTab?: UnifiedConnectivitySubTab;
  matchModules?: ModuleId[];
}

interface DropdownNavSection {
  sectionKey: string;
  titleAr: string;
  titleEn: string;
  icon: React.ReactNode;
  accent: AccentTone;
  sectionAccessLevel: ModuleAccessLevel;
  items: DropdownNavItem[];
}

export const SidebarNav: React.FC<SidebarNavProps> = ({
  lang,
  activeModule,
  activeFtthTab = 'olt_connect',
  activeNocTab = 'overview',
  activeCiscoTab = 'vlans',
  activeMultiVendorTab = 'primary',
  activeMikrotikTab = 'subscribers',
  activeConnectivityTab = 'cloud_agent',
  onSelectModule,
  onSelectTarget,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  user,
}) => {
  const isAr = lang === 'ar';

  const accordionSections: DropdownNavSection[] = useMemo(() => {
    const mikrotikLevel = getModuleGroupAccessLevel(user, 'mikrotik');
    const ciscoLevel = getModuleGroupAccessLevel(user, 'cisco');
    const ubiquitiLevel = getModuleGroupAccessLevel(user, 'ubiquiti');
    const pfsenseLevel = getModuleGroupAccessLevel(user, 'pfsense');
    const huaweiZteLevel = getModuleGroupAccessLevel(user, 'huawei_zte');
    const ftthLevel = getModuleGroupAccessLevel(user, 'ftth');
    const radiusLevel = getModuleGroupAccessLevel(user, 'radius');
    const towersFinanceLevel = getModuleGroupAccessLevel(user, 'towers_finance');
    const showPermissionsSection = canAccessPermissionsPanel(user);
    const isSuperAdmin = user.role === 'superadmin';
    const isMasterDistributor =
      user.role !== 'superadmin' && user.accountType === 'reseller' && !user.branchId;

    const effectiveRadiusFinanceLevel: ModuleAccessLevel =
      towersFinanceLevel !== 'locked' ? towersFinanceLevel : radiusLevel;

    const sections: DropdownNavSection[] = [
      {
        sectionKey: 'ops',
        titleAr: 'لوحة التحكم والمراقبة',
        titleEn: 'Control & NOC Monitor',
        icon: <Activity className="h-4 w-4 shrink-0" />,
        accent: 'cyan',
        sectionAccessLevel: mikrotikLevel,
        items: [
          {
            key: 'noc_overview',
            id: 'noc',
            nocTab: 'overview',
            labelAr: 'نظرة عامة حية',
            labelEn: 'Live Overview',
            accessLevel: mikrotikLevel,
          },
          {
            key: 'noc_topology',
            id: 'topology',
            nocTab: 'topology',
            labelAr: 'خريطة الشبكة',
            labelEn: 'Network Topology',
            accessLevel: mikrotikLevel,
          },
          {
            key: 'noc_daily_report',
            id: 'daily_report',
            labelAr: 'تقرير استهلاك السيرفر اليومي',
            labelEn: 'Daily Server Traffic Report',
            accessLevel: mikrotikLevel,
          },
          {
            key: 'noc_logs',
            id: 'noc',
            nocTab: 'logs',
            labelAr: 'السجلات',
            labelEn: 'Logs & Alerts',
            accessLevel: mikrotikLevel,
          },
          {
            key: 'noc_sessions',
            id: 'noc',
            nocTab: 'sessions',
            labelAr: 'المتصلون الآن',
            labelEn: 'Active Sessions',
            accessLevel: mikrotikLevel,
          },
          {
            key: 'noc_dishes',
            id: 'noc',
            nocTab: 'dishes',
            labelAr: 'الصحون والأبراج',
            labelEn: 'Dishes & Towers',
            accessLevel: mikrotikLevel,
          },
          {
            key: 'noc_ips',
            id: 'noc',
            nocTab: 'ips',
            labelAr: 'الآيبيات وكاشف المتطفلين',
            labelEn: 'IPs & Intruders',
            accessLevel: mikrotikLevel,
          },
        ],
      },
      {
        sectionKey: 'mikrotik',
        titleAr: 'MikroTik (ميكروتك)',
        titleEn: 'MikroTik Suite',
        icon: <Router className="h-4 w-4 shrink-0" />,
        accent: 'sky',
        sectionAccessLevel: mikrotikLevel,
        items: [
          {
            key: 'mt_tower_map',
            id: 'tower_map',
            mikrotikTab: 'tower_map',
            labelAr: 'خريطة الأبراج والروابط 🛰️',
            labelEn: 'Tower Map & Links 🛰️',
            accessLevel: mikrotikLevel,
          },
          {
            key: 'mt_ismaeil_lb',
            id: 'ismaeil_lb',
            mikrotikTab: 'load_balancing',
            labelAr: 'طريقة إسماعيل بالدمج',
            labelEn: "Ismaeil's Method LB",
            accessLevel: mikrotikLevel,
          },
          {
            key: 'mt_pcc_security',
            id: 'pcc_security',
            mikrotikTab: 'pcc_security',
            labelAr: 'دمج الخطوط والحماية',
            labelEn: 'Multi-WAN PCC & Shield',
            accessLevel: mikrotikLevel,
          },
          {
            key: 'mt_troubleshooter',
            id: 'troubleshooter',
            mikrotikTab: 'troubleshooter',
            labelAr: 'تعديلات ومساعدات + التيرمينال',
            labelEn: 'Troubleshooter & Terminal',
            accessLevel: mikrotikLevel,
          },
          {
            key: 'mt_public_ip',
            id: 'public_ip',
            labelAr: 'جلب الآيبي العالمي',
            labelEn: 'Public IP & DDNS',
            accessLevel: mikrotikLevel,
          },
          {
            key: 'mt_starlink_quota',
            id: 'starlink_quota',
            labelAr: 'حماية حصة الستارلينك',
            labelEn: 'Starlink Quota Saver',
            accessLevel: mikrotikLevel,
          },
          {
            key: 'mt_quota_guard',
            id: 'quota_guard',
            labelAr: 'حارس الحصص والتصغير التلقائي',
            labelEn: 'Smart Quota Guard',
            accessLevel: mikrotikLevel,
          },
          {
            key: 'mt_loop_protect',
            id: 'loop_protect',
            labelAr: 'الحماية من الحلقات وعواصف البث',
            labelEn: 'Loop & Storm Protect',
            accessLevel: mikrotikLevel,
          },
          {
            key: 'mt_maintenance_mode',
            id: 'maintenance_mode',
            labelAr: 'وضع الصيانة الطارئة',
            labelEn: 'Emergency Maintenance',
            accessLevel: mikrotikLevel,
          },
          {
            key: 'mt_portal',
            id: 'portal',
            mikrotikTab: 'portal',
            labelAr: 'مصمم صفحة الهوتسبوت',
            labelEn: 'Hotspot Portal Designer',
            accessLevel: mikrotikLevel,
          },
          {
            key: 'mt_sim',
            id: 'mikrotik_lab',
            mikrotikTab: 'visual_lab',
            labelAr: 'محاكي ميكروتك البصري',
            labelEn: 'MikroTik Visual Lab',
            accessLevel: mikrotikLevel,
          },
          {
            key: 'mt_subscribers',
            id: 'mikrotik_workspace',
            mikrotikTab: 'subscribers',
            labelAr: 'إدارة المشتركين والحسابات',
            labelEn: 'Subscribers & Accounts',
            accessLevel: mikrotikLevel,
          },
          {
            key: 'mt_wizard',
            id: 'wizard',
            mikrotikTab: 'wizard',
            labelAr: 'المعالج التلقائي (Zero-Touch)',
            labelEn: 'Zero-Touch Wizard',
            accessLevel: mikrotikLevel,
          },
          {
            key: 'mt_speedtest',
            id: 'speedtest',
            mikrotikTab: 'speedtest',
            labelAr: 'قياس السرعة وفحص الخطوط',
            labelEn: 'SpeedTest Pro',
            accessLevel: mikrotikLevel,
          },
          {
            key: 'mt_calculator',
            id: 'calculator',
            mikrotikTab: 'calculator',
            labelAr: 'حاسبة هندسة الـ ISP',
            labelEn: 'ISP Calculator',
            accessLevel: getModuleAccessLevel(user, 'calculator'),
          },
          {
            key: 'mt_vault',
            id: 'vault',
            mikrotikTab: 'vault',
            labelAr: 'خزنة النسخ الاحتياطي',
            labelEn: 'Backup Vault',
            accessLevel: getModuleAccessLevel(user, 'vault'),
          },
          {
            key: 'mt_sandbox',
            id: 'sandbox',
            mikrotikTab: 'sandbox',
            labelAr: 'محاكي الأوامر CLI Sandbox',
            labelEn: 'CLI Sandbox Simulator',
            accessLevel: getModuleAccessLevel(user, 'sandbox'),
          },
        ],
      },
      {
        sectionKey: 'cisco',
        titleAr: 'Cisco (سيسكو)',
        titleEn: 'Cisco IOS Pro',
        icon: <Cpu className="h-4 w-4 shrink-0" />,
        accent: 'emerald',
        sectionAccessLevel: ciscoLevel,
        items: [
          {
            key: 'cisco_cli',
            id: 'cisco_vlans',
            ciscoTab: 'vlans',
            labelAr: 'مولّد الأوامر و VLANs',
            labelEn: 'IOS CLI & VLANs',
            accessLevel: ciscoLevel,
          },
          {
            key: 'cisco_routing',
            id: 'cisco_routing',
            ciscoTab: 'routing',
            labelAr: 'التوجيه والـ VLAN (OSPF/BGP)',
            labelEn: 'Routing & VLANs',
            accessLevel: ciscoLevel,
          },
          {
            key: 'cisco_l2',
            id: 'cisco_l2',
            ciscoTab: 'l2',
            labelAr: 'أمان L2 والحماية',
            labelEn: 'L2 Security Shield',
            accessLevel: ciscoLevel,
          },
          {
            key: 'cisco_lacp',
            id: 'cisco_lacp',
            ciscoTab: 'lacp',
            labelAr: 'تجميع الروابط LACP',
            labelEn: 'LACP EtherChannel',
            accessLevel: ciscoLevel,
          },
          {
            key: 'cisco_qos',
            id: 'cisco_qos',
            ciscoTab: 'qos',
            labelAr: 'جودة الخدمة Auto-QoS',
            labelEn: 'Enterprise Auto-QoS',
            accessLevel: ciscoLevel,
          },
          {
            key: 'cisco_sim',
            id: 'cisco',
            ciscoTab: 'visual_lab',
            labelAr: 'محاكي سيسكو البصري',
            labelEn: 'Cisco Visual Lab',
            accessLevel: ciscoLevel,
          },
        ],
      },
      {
        sectionKey: 'ubiquiti',
        titleAr: 'Ubiquiti (EdgeOS / UniFi)',
        titleEn: 'Ubiquiti (EdgeOS / UniFi)',
        icon: <Radio className="h-4 w-4 shrink-0" />,
        accent: 'blue',
        sectionAccessLevel: ubiquitiLevel,
        items: [
          {
            key: 'ubnt_edge',
            id: 'ubiquiti_pro',
            multiVendorTab: 'primary',
            labelAr: 'البرمجة من الصفر',
            labelEn: 'Zero-to-Hero EdgeOS',
            accessLevel: ubiquitiLevel,
          },
          {
            key: 'ubnt_dishes',
            id: 'ubiquiti_pro',
            multiVendorTab: 'secondary',
            labelAr: 'الصحون والروابط',
            labelEn: 'Dishes & PtP Links',
            accessLevel: ubiquitiLevel,
          },
          {
            key: 'ubnt_sim',
            id: 'ubiquiti_pro',
            multiVendorTab: 'visual_lab',
            labelAr: 'محاكي يوبيكويتي والصحون',
            labelEn: 'Ubiquiti & RF Visual Lab',
            accessLevel: ubiquitiLevel,
          },
        ],
      },
      {
        sectionKey: 'pfsense',
        titleAr: 'pfSense / OPNsense',
        titleEn: 'pfSense / OPNsense',
        icon: <Shield className="h-4 w-4 shrink-0" />,
        accent: 'teal',
        sectionAccessLevel: pfsenseLevel,
        items: [
          {
            key: 'pf_gateway',
            id: 'pfsense_pro',
            multiVendorTab: 'primary',
            labelAr: 'سيرفر التوزيع والـ Multi-WAN',
            labelEn: 'Gateway & Multi-WAN',
            accessLevel: pfsenseLevel,
          },
          {
            key: 'pf_firewall',
            id: 'pfsense_pro',
            multiVendorTab: 'secondary',
            labelAr: 'الجدار الناري',
            labelEn: 'Firewall & Captive Portal',
            accessLevel: pfsenseLevel,
          },
          {
            key: 'pf_sim',
            id: 'pfsense_pro',
            multiVendorTab: 'visual_lab',
            labelAr: 'محاكي pfSense',
            labelEn: 'pfSense Visual Lab',
            accessLevel: pfsenseLevel,
          },
        ],
      },
      {
        sectionKey: 'huawei_zte',
        titleAr: 'Huawei / ZTE (OLT & BRAS)',
        titleEn: 'Huawei / ZTE (OLT & BRAS)',
        icon: <HardDrive className="h-4 w-4 shrink-0" />,
        accent: 'amber',
        sectionAccessLevel: huaweiZteLevel,
        items: [
          {
            key: 'hw_olt',
            id: 'huawei_zte_pro',
            multiVendorTab: 'primary',
            labelAr: 'برمجة OLT',
            labelEn: 'OLT & BRAS CLI Config',
            accessLevel: huaweiZteLevel,
          },
          {
            key: 'hw_profiles',
            id: 'huawei_zte_pro',
            multiVendorTab: 'secondary',
            labelAr: 'بروفايلات DBA / Line / Service',
            labelEn: 'DBA / Line / Service Profiles',
            accessLevel: huaweiZteLevel,
          },
          {
            key: 'hw_sim',
            id: 'huawei_zte_pro',
            multiVendorTab: 'visual_lab',
            labelAr: 'محاكي OLT',
            labelEn: 'OLT Visual Lab',
            accessLevel: huaweiZteLevel,
          },
        ],
      },
      {
        sectionKey: 'ftth',
        titleAr: 'الألياف الضوئية (FTTH & OLT Pro)',
        titleEn: 'FTTH & OLT Pro',
        icon: <Cable className="h-4 w-4 shrink-0" />,
        accent: 'amber',
        sectionAccessLevel: ftthLevel,
        items: [
          {
            key: 'ftth_olt',
            id: 'ftth_core',
            ftthTab: 'olt_connect',
            labelAr: 'إدارة OLT / ONU',
            labelEn: 'OLT / ONU Management',
            accessLevel: ftthLevel,
          },
          {
            key: 'ftth_subs',
            id: 'ftth_core',
            ftthTab: 'subscribers',
            labelAr: 'المشتركون والإشارات الضوئية',
            labelEn: 'ONU Signal & Subscribers',
            accessLevel: ftthLevel,
          },
          {
            key: 'ftth_fat',
            id: 'ftth_core',
            ftthTab: 'fat_boxes',
            labelAr: 'علب التوزيع FAT Boxes',
            labelEn: 'FAT Distribution Boxes',
            accessLevel: ftthLevel,
          },
          {
            key: 'ftth_budget',
            id: 'ftth_core',
            ftthTab: 'optical_budget',
            labelAr: 'حاسبة الإشارة الضوئية',
            labelEn: 'Optical Power Budget',
            accessLevel: ftthLevel,
          },
          {
            key: 'ftth_tickets',
            id: 'ftth_core',
            ftthTab: 'field_tickets',
            labelAr: 'تذاكر الصيانة الميدانية',
            labelEn: 'Field Maintenance Tickets',
            accessLevel: ftthLevel,
          },
          {
            key: 'ftth_sim',
            id: 'ftth_core',
            ftthTab: 'visual_lab',
            labelAr: 'محاكي FTTH الضوئي',
            labelEn: 'FTTH Optical Visual Lab',
            accessLevel: ftthLevel,
          },
        ],
      },
      {
        sectionKey: 'radius',
        titleAr: 'الراديوس السحابي (Cloud RADIUS)',
        titleEn: 'Cloud RADIUS & Vouchers',
        icon: <Ticket className="h-4 w-4 shrink-0" />,
        accent: 'violet',
        sectionAccessLevel: radiusLevel !== 'locked' ? radiusLevel : towersFinanceLevel,
        items: [
          {
            key: 'rad_setup',
            id: 'radius_setup',
            labelAr: 'نظرة عامة وربط الراديوس',
            labelEn: 'Overview & NAS Setup',
            accessLevel: radiusLevel,
          },
          {
            key: 'rad_profiles',
            id: 'radius_profiles',
            labelAr: 'البروفايلات والباقات',
            labelEn: 'Profiles & Packages',
            accessLevel: radiusLevel,
          },
          {
            key: 'rad_vouchers',
            id: 'radius_vouchers',
            labelAr: 'بطاقات الهوتسبوت ومصمم الطباعة QR/PIN/User+Pass',
            labelEn: 'Hotspot Vouchers & Print Studio',
            accessLevel: radiusLevel,
          },
          {
            key: 'rad_pppoe',
            id: 'radius_pppoe',
            labelAr: 'مشتركو المنازل والـ PPPoE',
            labelEn: 'Home PPPoE Subscribers',
            accessLevel: radiusLevel,
          },
          {
            key: 'rad_resellers',
            id: 'radius_resellers',
            labelAr: 'الموزعون ونقاط البيع',
            labelEn: 'Resellers & POS',
            accessLevel: radiusLevel,
          },
          {
            key: 'rad_reports',
            id: 'radius_reports',
            labelAr: 'سجل الجلسات والتقارير المالية',
            labelEn: 'Sessions & Financial Reports',
            accessLevel: radiusLevel,
          },
          {
            key: 'rad_finance',
            id: 'finance',
            labelAr: 'الفوترة والمالية',
            labelEn: 'Billing & Finance POS',
            accessLevel: effectiveRadiusFinanceLevel,
          },
          {
            key: 'rad_towers',
            id: 'towers',
            labelAr: 'الأبراج والبطارية',
            labelEn: 'Towers & Battery Guard',
            accessLevel: effectiveRadiusFinanceLevel,
          },
          ...(isMasterDistributor
            ? [
                {
                  key: 'rad_branches',
                  id: 'radius_branches' as ModuleId,
                  labelAr: 'إدارة فروع الموزع',
                  labelEn: 'Distributor Branches',
                  accessLevel: radiusLevel,
                },
              ]
            : []),
        ],
      },
      {
        sectionKey: 'connectivity',
        titleAr: 'الربط السحابي والـ VPN',
        titleEn: 'Cloud Agent & VPN',
        icon: <Server className="h-4 w-4 shrink-0" />,
        accent: 'sky',
        sectionAccessLevel: 'full',
        items: [
          {
            key: 'conn_agent',
            id: 'connection',
            connectivityTab: 'cloud_agent',
            labelAr: 'ربط السيرفر السحابي',
            labelEn: 'Cloud Server Agent',
            accessLevel: 'full',
          },
          {
            key: 'conn_vpn',
            id: 'connection',
            connectivityTab: 'vpn_tunnel',
            matchModules: ['vpn_l2tp'],
            labelAr: 'ربط VPN لميكروتك',
            labelEn: 'MikroTik VPN Tunnel',
            accessLevel: 'full',
          },
          {
            key: 'conn_cpe',
            id: 'connection',
            connectivityTab: 'cpe_portal',
            labelAr: 'بوابة إدارة راوترات الزبائن',
            labelEn: 'Customer CPE Portal (/cpe-ui)',
            accessLevel: 'full',
          },
        ],
      },
      {
        sectionKey: 'academy_ai',
        titleAr: 'الدليل التعليمي والمساعد الذكي AI',
        titleEn: 'User Guide & AI Architect',
        icon: <BookOpen className="h-4 w-4 shrink-0" />,
        accent: 'cyan',
        sectionAccessLevel: 'full',
        items: [
          {
            key: 'acad_guide',
            id: 'guide',
            labelAr: 'الدليل التعليمي الشامل',
            labelEn: 'Illustrated User Guide',
            accessLevel: 'full',
          },
          {
            key: 'acad_ai',
            id: 'ai_assistant',
            labelAr: 'المساعد الذكي AI',
            labelEn: 'Senior AI Architect',
            accessLevel: 'full',
          },
        ],
      },
      {
        sectionKey: 'video_library',
        titleAr: 'مكتبة الشروحات والفيديو 🎬',
        titleEn: 'Video Tutorials Library',
        icon: <Film className="h-4 w-4 shrink-0" />,
        accent: 'emerald',
        sectionAccessLevel: 'full',
        items: [
          {
            key: 'video_lib_home',
            id: 'video_library',
            labelAr: 'جميع الشروحات الصامتة HD',
            labelEn: 'All Silent HD Tutorials',
            accessLevel: 'full',
          },
        ],
      },
    ];

    if (showPermissionsSection) {
      sections.push({
        sectionKey: 'permissions',
        titleAr: 'الصلاحيات',
        titleEn: 'Permissions & RBAC',
        icon: <Lock className="h-4 w-4 shrink-0" />,
        accent: 'rose',
        sectionAccessLevel: 'full',
        items: isSuperAdmin
          ? [
              {
                key: 'perm_admin',
                id: 'admin',
                labelAr: 'إدارة الموزعين الرئيسيين',
                labelEn: 'Master Distributors Admin',
                accessLevel: 'full',
                showLockBadge: true,
              },
              {
                key: 'perm_rbac',
                id: 'rbac_center',
                labelAr: 'مصفوفة الصلاحيات والقفل',
                labelEn: 'Permissions Matrix',
                accessLevel: 'full',
                showLockBadge: true,
              },
            ]
          : [
              {
                key: 'perm_branch_rbac',
                id: 'rbac_center',
                labelAr: 'تفويض صلاحيات الحسابات الفرعية',
                labelEn: 'Sub-Account Permissions',
                accessLevel: 'full',
                showLockBadge: true,
              },
            ],
      });
    }

    return sections;
  }, [user]);

  const isNavItemActive = (item: DropdownNavItem): boolean => {
    if (item.nocTab) {
      if (activeModule === 'topology') return item.id === 'topology';
      return activeModule === 'noc' && activeNocTab === item.nocTab;
    }
    if (item.ftthTab) {
      return activeModule === 'ftth_core' && activeFtthTab === item.ftthTab;
    }
    if (item.connectivityTab) {
      if (activeModule === 'vpn_l2tp') return item.connectivityTab === 'vpn_tunnel';
      return activeModule === 'connection' && activeConnectivityTab === item.connectivityTab;
    }
    if (item.multiVendorTab) {
      return item.id === activeModule && activeMultiVendorTab === item.multiVendorTab;
    }
    if (item.ciscoTab) {
      if (activeModule === 'cisco') return activeCiscoTab === item.ciscoTab;
      return item.id === activeModule;
    }
    if (item.mikrotikTab) {
      if (activeModule === 'mikrotik_workspace') {
        return activeMikrotikTab === item.mikrotikTab;
      }
      return item.id === activeModule;
    }
    return (
      item.id === activeModule ||
      Boolean(item.matchModules && item.matchModules.includes(activeModule))
    );
  };

  const activeSectionKey = useMemo(() => {
    const matched = accordionSections.find((sec) =>
      sec.items.some((item) => isNavItemActive(item))
    );
    return matched?.sectionKey || 'ops';
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    accordionSections,
    activeModule,
    activeFtthTab,
    activeNocTab,
    activeCiscoTab,
    activeMultiVendorTab,
    activeMikrotikTab,
    activeConnectivityTab,
  ]);

  const [openSections, setOpenSections] = useState<Record<string, boolean>>(() => ({
    [activeSectionKey]: true,
  }));

  useEffect(() => {
    setOpenSections((prev) =>
      prev[activeSectionKey] ? prev : { ...prev, [activeSectionKey]: true }
    );
  }, [activeSectionKey]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseMobile();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen, onCloseMobile]);

  const toggleSection = (sectionKey: string) => {
    setOpenSections((prev) => ({
      ...prev,
      [sectionKey]: !prev[sectionKey],
    }));
  };

  const handleSelectItem = (item: DropdownNavItem) => {
    if (onSelectTarget) {
      onSelectTarget({
        moduleId: item.id,
        ftthTab: item.ftthTab,
        nocTab: item.nocTab,
        ciscoTab: item.ciscoTab,
        multiVendorTab: item.multiVendorTab,
        mikrotikTab: item.mikrotikTab,
        connectivityTab: item.connectivityTab,
      });
    } else {
      onSelectModule(item.id);
    }
    onCloseMobile();
  };

  const closedTranslateClass = isAr ? 'translate-x-full' : '-translate-x-full';
  const showExpandedLabels = !collapsed || mobileOpen;

  const getSectionHeaderClasses = (accent: AccentTone, sectionActive: boolean) => {
    if (!sectionActive) {
      return 'border border-slate-200 bg-slate-50 text-slate-800 hover:border-slate-300 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-slate-700 dark:hover:bg-slate-800';
    }
    if (accent === 'emerald') {
      return 'border border-emerald-700 bg-emerald-600 text-white shadow-sm dark:border-emerald-400/70 dark:bg-emerald-500/20 dark:text-emerald-100';
    }
    if (accent === 'violet') {
      return 'border border-indigo-700 bg-indigo-600 text-white shadow-sm dark:border-indigo-400/70 dark:bg-indigo-500/20 dark:text-indigo-100';
    }
    if (accent === 'amber' || accent === 'rose') {
      return 'border border-amber-700 bg-amber-600 text-white shadow-sm dark:border-amber-400/70 dark:bg-amber-500/20 dark:text-amber-100';
    }
    if (accent === 'teal') {
      return 'border border-teal-700 bg-teal-600 text-white shadow-sm dark:border-teal-400/70 dark:bg-teal-500/20 dark:text-teal-100';
    }
    if (accent === 'blue') {
      return 'border border-blue-700 bg-blue-600 text-white shadow-sm dark:border-blue-400/70 dark:bg-blue-500/20 dark:text-blue-100';
    }
    if (accent === 'cyan') {
      return 'border border-cyan-700 bg-cyan-600 text-white shadow-sm dark:border-cyan-400/70 dark:bg-cyan-500/20 dark:text-cyan-100';
    }
    return 'border border-sky-700 bg-sky-600 text-white shadow-sm dark:border-sky-400/70 dark:bg-sky-500/20 dark:text-sky-100';
  };

  const getIconTone = (accent: AccentTone, active: boolean) => {
    if (!active) return 'text-slate-600 dark:text-slate-400';
    if (accent === 'emerald') return 'text-white dark:text-emerald-300';
    if (accent === 'violet') return 'text-white dark:text-indigo-300';
    if (accent === 'amber' || accent === 'rose') return 'text-white dark:text-amber-300';
    if (accent === 'teal') return 'text-white dark:text-teal-300';
    if (accent === 'blue') return 'text-white dark:text-blue-300';
    if (accent === 'cyan') return 'text-white dark:text-cyan-300';
    return 'text-white dark:text-sky-300';
  };

  return (
    <>
      {mobileOpen && (
        <div
          onClick={onCloseMobile}
          aria-hidden="true"
          className="no-print fixed inset-0 z-40 bg-slate-950/75 backdrop-blur-sm transition-opacity duration-300 lg:hidden"
        />
      )}

      <aside
        aria-label="Sidebar Navigation"
        className={`no-print fixed inset-y-0 start-0 z-50 flex flex-col border-e border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-2xl transition-all duration-300 ease-out w-72 max-w-[85vw] shrink-0 lg:sticky lg:top-[57px] lg:h-[calc(100vh-57px)] lg:self-start lg:z-auto lg:shadow-none ${
          mobileOpen
            ? 'translate-x-0 pointer-events-auto'
            : `${closedTranslateClass} pointer-events-none lg:translate-x-0 lg:pointer-events-auto`
        } ${collapsed ? 'lg:w-20' : 'lg:w-72'}`}
      >
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-4 py-3.5 shrink-0">
          {showExpandedLabels && (
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-slate-900 dark:text-white">{user.displayName}</p>
              <p className="truncate font-mono text-[10px] text-sky-700 dark:text-sky-400" dir="ltr">
                {user.tenantUuid.slice(0, 14)}...
              </p>
            </div>
          )}

          <button
            type="button"
            onClick={onCloseMobile}
            className="lg:hidden rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 p-1.5 text-slate-700 dark:text-slate-200 hover:border-sky-400/50 hover:text-sky-600 dark:hover:text-sky-300 cursor-pointer"
            aria-label={isAr ? 'إغلاق القائمة' : 'Close menu'}
          >
            <X className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onToggleCollapse}
            className="hidden lg:inline-flex rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 p-1.5 text-slate-700 dark:text-slate-200 hover:border-sky-400/50 hover:text-sky-600 dark:hover:text-sky-300 cursor-pointer mx-auto"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {isAr ? (
              collapsed ? (
                <ChevronLeft className="h-4 w-4" />
              ) : (
                <ChevronRight className="h-4 w-4" />
              )
            ) : collapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <ChevronLeft className="h-4 w-4" />
            )}
          </button>
        </div>

        <nav className="flex-1 space-y-2 p-3 pb-24 overflow-y-auto" aria-label="Primary Navigation">
          {accordionSections.map((section) => {
            const sectionActive = activeSectionKey === section.sectionKey;
            const isOpen = Boolean(openSections[section.sectionKey]);
            const title = isAr ? section.titleAr : section.titleEn;
            const sectionLocked = section.sectionAccessLevel === 'locked';
            const sectionViewOnly = section.sectionAccessLevel === 'view_only';

            if (!showExpandedLabels) {
              const firstItem = section.items[0];
              return (
                <button
                  key={section.sectionKey}
                  type="button"
                  data-testid={`sidebar-section-btn-${section.sectionKey}`}
                  data-preserve-surface={sectionActive ? 'true' : undefined}
                  title={title}
                  onClick={() => handleSelectItem(firstItem)}
                  className={`flex w-full items-center justify-center rounded-xl p-2.5 min-h-[42px] transition cursor-pointer ${getSectionHeaderClasses(
                    section.accent,
                    sectionActive
                  )} ${sectionLocked ? 'opacity-75' : ''}`}
                >
                  <span className={getIconTone(section.accent, sectionActive)}>{section.icon}</span>
                </button>
              );
            }

            return (
              <div key={section.sectionKey} className="space-y-1">
                <button
                  type="button"
                  data-testid={`sidebar-section-${section.sectionKey}`}
                  data-preserve-surface={sectionActive ? 'true' : undefined}
                  aria-expanded={isOpen}
                  onClick={() => toggleSection(section.sectionKey)}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 min-h-[42px] transition cursor-pointer ${getSectionHeaderClasses(
                    section.accent,
                    sectionActive
                  )} ${sectionLocked ? 'opacity-80' : ''}`}
                >
                  <span className={getIconTone(section.accent, sectionActive)}>{section.icon}</span>
                  <span className="min-w-0 flex-1 text-start truncate text-xs font-extrabold">
                    {title}
                  </span>
                  {sectionLocked && (
                    <span
                      data-testid={`sidebar-lock-${section.sectionKey}`}
                      title={isAr ? 'مقفل حسب الصلاحيات' : 'Locked by RBAC'}
                      className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-rose-500/40 bg-rose-500/15 text-rose-500 dark:text-rose-400"
                    >
                      <Lock className="h-3 w-3" />
                    </span>
                  )}
                  {sectionViewOnly && (
                    <span
                      data-testid={`sidebar-viewonly-section-${section.sectionKey}`}
                      title={isAr ? 'مشاهدة فقط' : 'View-Only'}
                      className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-amber-500/40 bg-amber-500/15 text-amber-600 dark:text-amber-300"
                    >
                      <Eye className="h-3 w-3" />
                    </span>
                  )}
                  <ChevronDown
                    className={`h-3.5 w-3.5 shrink-0 transition-transform duration-200 ${
                      sectionActive
                        ? 'text-white dark:text-cyan-300'
                        : 'text-slate-500 dark:text-slate-400'
                    } ${isOpen ? 'rotate-180' : ''}`}
                  />
                </button>

                {isOpen && (
                  <div className="ms-3 ps-2.5 border-s border-slate-200 dark:border-slate-800 space-y-1 py-0.5">
                    {section.items.map((item) => {
                      const active = isNavItemActive(item);
                      const label = isAr ? item.labelAr : item.labelEn;
                      const isLocked = item.accessLevel === 'locked';
                      const isViewOnly = item.accessLevel === 'view_only';
                      return (
                        <button
                          key={item.key}
                          type="button"
                          data-testid={`sidebar-tab-${item.key}`}
                          onClick={() => handleSelectItem(item)}
                          aria-current={active ? 'page' : undefined}
                          className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-start text-[11px] font-bold transition cursor-pointer ${
                            active
                              ? 'bg-sky-100 text-sky-900 border border-sky-300 dark:bg-cyan-500/20 dark:text-cyan-200 dark:border-cyan-400/60 shadow-sm'
                              : 'text-slate-700 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-slate-800/80 dark:hover:text-white border border-transparent'
                          } ${isLocked ? 'opacity-75' : ''}`}
                        >
                          <span className="truncate">{label}</span>
                          {isLocked ? (
                            <Lock
                              className="h-3 w-3 shrink-0 text-rose-500 dark:text-rose-400"
                              aria-label={isAr ? 'مقفل' : 'Locked'}
                            />
                          ) : isViewOnly ? (
                            <Eye
                              data-testid={`sidebar-viewonly-${item.key}`}
                              className="h-3 w-3 shrink-0 text-amber-500 dark:text-amber-400"
                              aria-label={isAr ? 'مشاهدة فقط' : 'View-Only'}
                            />
                          ) : item.showLockBadge ? (
                            <Lock className="h-3 w-3 shrink-0 text-amber-500 dark:text-amber-400" />
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        <div
          className={`border-t border-slate-200 dark:border-slate-800 p-3.5 text-[11px] text-slate-600 dark:text-slate-400 shrink-0 ${
            collapsed ? 'lg:hidden' : ''
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <p className="font-semibold text-slate-700 dark:text-slate-300">
              {isAr ? 'الحد المسموح للراوترات' : 'Router Quota'}
            </p>
            <span
              dir="ltr"
              className="rounded-md border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] font-bold text-sky-700 dark:text-sky-300 tabular-nums whitespace-nowrap shrink-0"
            >
              {APP_VERSION}
            </span>
          </div>
          <p className="mt-0.5 font-mono text-sky-700 dark:text-sky-300 tabular-nums font-bold">
            {user.maxRouters} {isAr ? 'أجهزة' : 'Devices'}
          </p>
        </div>
      </aside>
    </>
  );
};
