import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BookOpen,
  Cable,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Cpu,
  HardDrive,
  Lock,
  Radio,
  Router,
  Server,
  Shield,
  Ticket,
  X,
} from 'lucide-react';
import { Language, ModuleId, SessionUser } from '../types/mikrocore';
import { APP_VERSION } from '../engine/enterpriseToolsEngine';
import { canAccessPermissionsPanel, isModuleGroupAuthorized } from '../utils/rbac';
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
  authorized: boolean;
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
  sectionAuthorized: boolean;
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
    const mikrotikAuth = isModuleGroupAuthorized(user, 'mikrotik');
    const ciscoAuth = isModuleGroupAuthorized(user, 'cisco');
    const ubiquitiAuth = isModuleGroupAuthorized(user, 'ubiquiti');
    const pfsenseAuth = isModuleGroupAuthorized(user, 'pfsense');
    const huaweiZteAuth = isModuleGroupAuthorized(user, 'huawei_zte');
    const ftthAuth = isModuleGroupAuthorized(user, 'ftth');
    const radiusAuth = isModuleGroupAuthorized(user, 'radius');
    const towersFinanceAuth = isModuleGroupAuthorized(user, 'towers_finance');
    const showPermissionsSection = canAccessPermissionsPanel(user);
    const isSuperAdmin = user.role === 'superadmin';
    const isMasterDistributor =
      user.role !== 'superadmin' && user.accountType === 'reseller' && !user.branchId;

    const sections: DropdownNavSection[] = [
      {
        sectionKey: 'ops',
        titleAr: 'لوحة التحكم والمراقبة',
        titleEn: 'Control & NOC Monitor',
        icon: <Activity className="h-4 w-4 shrink-0" />,
        accent: 'cyan',
        sectionAuthorized: mikrotikAuth,
        items: [
          {
            key: 'noc_overview',
            id: 'noc',
            nocTab: 'overview',
            labelAr: 'نظرة عامة حية',
            labelEn: 'Live Overview',
            authorized: mikrotikAuth,
          },
          {
            key: 'noc_topology',
            id: 'topology',
            nocTab: 'topology',
            labelAr: 'خريطة الشبكة',
            labelEn: 'Network Topology',
            authorized: mikrotikAuth,
          },
          {
            key: 'noc_logs',
            id: 'noc',
            nocTab: 'logs',
            labelAr: 'السجلات والتنبيهات',
            labelEn: 'Logs & Alerts',
            authorized: mikrotikAuth,
          },
        ],
      },
      {
        sectionKey: 'mikrotik',
        titleAr: 'MikroTik (ميكروتك)',
        titleEn: 'MikroTik Suite',
        icon: <Router className="h-4 w-4 shrink-0" />,
        accent: 'sky',
        sectionAuthorized: mikrotikAuth,
        items: [
          {
            key: 'mt_subscribers',
            id: 'mikrotik_workspace',
            mikrotikTab: 'subscribers',
            labelAr: 'إدارة المشتركين',
            labelEn: 'Subscribers Manager',
            authorized: mikrotikAuth,
          },
          {
            key: 'mt_lb',
            id: 'mikrotik_workspace',
            mikrotikTab: 'load_balancing',
            matchModules: ['ismaeil_lb'],
            labelAr: 'دمج الخطوط (PCC / NTH)',
            labelEn: 'Load Balancing (PCC / NTH)',
            authorized: mikrotikAuth,
          },
          {
            key: 'mt_firewall',
            id: 'mikrotik_workspace',
            mikrotikTab: 'pcc_security',
            matchModules: ['pcc_security'],
            labelAr: 'الجدار الناري والـ NAT',
            labelEn: 'Firewall & NAT Security',
            authorized: mikrotikAuth,
          },
          {
            key: 'mt_tools',
            id: 'mikrotik_workspace',
            mikrotikTab: 'wizard',
            matchModules: [
              'wizard',
              'troubleshooter',
              'speedtest',
              'portal',
              'vault',
              'calculator',
              'sandbox',
              'public_ip',
              'starlink_quota',
              'quota_guard',
              'loop_protect',
              'maintenance_mode',
              'daily_report',
            ],
            labelAr: 'أدوات ومعالج مايكروتك',
            labelEn: 'Wizard & Enterprise Tools',
            authorized: mikrotikAuth,
          },
          {
            key: 'mt_sim',
            id: 'mikrotik_workspace',
            mikrotikTab: 'visual_lab',
            matchModules: ['mikrotik_lab'],
            labelAr: 'محاكي ميكروتك',
            labelEn: 'MikroTik Visual Lab',
            authorized: mikrotikAuth,
          },
        ],
      },
      {
        sectionKey: 'cisco',
        titleAr: 'Cisco (سيسكو)',
        titleEn: 'Cisco IOS Pro',
        icon: <Cpu className="h-4 w-4 shrink-0" />,
        accent: 'emerald',
        sectionAuthorized: ciscoAuth,
        items: [
          {
            key: 'cisco_cli',
            id: 'cisco',
            ciscoTab: 'vlans',
            matchModules: ['cisco_vlans'],
            labelAr: 'مولّد الأوامر و VLANs',
            labelEn: 'IOS CLI & VLANs',
            authorized: ciscoAuth,
          },
          {
            key: 'cisco_routing',
            id: 'cisco',
            ciscoTab: 'routing',
            matchModules: ['cisco_routing'],
            labelAr: 'التوجيه والـ VLAN (OSPF/BGP)',
            labelEn: 'Routing & VLANs (OSPF/BGP)',
            authorized: ciscoAuth,
          },
          {
            key: 'cisco_l2',
            id: 'cisco',
            ciscoTab: 'l2',
            matchModules: ['cisco_l2', 'cisco_lacp', 'cisco_qos'],
            labelAr: 'أمان L2 و LACP و QoS',
            labelEn: 'L2 Shield, LACP & QoS',
            authorized: ciscoAuth,
          },
          {
            key: 'cisco_sim',
            id: 'cisco',
            ciscoTab: 'visual_lab',
            labelAr: 'محاكي سيسكو',
            labelEn: 'Cisco Visual Lab',
            authorized: ciscoAuth,
          },
        ],
      },
      {
        sectionKey: 'ubiquiti',
        titleAr: 'Ubiquiti (EdgeOS / UniFi)',
        titleEn: 'Ubiquiti (EdgeOS / UniFi)',
        icon: <Radio className="h-4 w-4 shrink-0" />,
        accent: 'blue',
        sectionAuthorized: ubiquitiAuth,
        items: [
          {
            key: 'ubnt_edge',
            id: 'ubiquiti_pro',
            multiVendorTab: 'primary',
            labelAr: 'البرمجة من الصفر (EdgeOS)',
            labelEn: 'Zero-to-Hero EdgeOS',
            authorized: ubiquitiAuth,
          },
          {
            key: 'ubnt_dishes',
            id: 'ubiquiti_pro',
            multiVendorTab: 'secondary',
            labelAr: 'الصحون والروابط (AirMAX)',
            labelEn: 'Dishes & PtP Links',
            authorized: ubiquitiAuth,
          },
          {
            key: 'ubnt_sim',
            id: 'ubiquiti_pro',
            multiVendorTab: 'visual_lab',
            labelAr: 'محاكي يوبيكويتي والصحون',
            labelEn: 'Ubiquiti & RF Visual Lab',
            authorized: ubiquitiAuth,
          },
        ],
      },
      {
        sectionKey: 'pfsense',
        titleAr: 'pfSense / OPNsense',
        titleEn: 'pfSense / OPNsense',
        icon: <Shield className="h-4 w-4 shrink-0" />,
        accent: 'teal',
        sectionAuthorized: pfsenseAuth,
        items: [
          {
            key: 'pf_gateway',
            id: 'pfsense_pro',
            multiVendorTab: 'primary',
            labelAr: 'سيرفر التوزيع والـ Multi-WAN',
            labelEn: 'Gateway & Multi-WAN',
            authorized: pfsenseAuth,
          },
          {
            key: 'pf_firewall',
            id: 'pfsense_pro',
            multiVendorTab: 'secondary',
            labelAr: 'الجدار الناري وبوابة الأسر',
            labelEn: 'Firewall & Captive Portal',
            authorized: pfsenseAuth,
          },
          {
            key: 'pf_sim',
            id: 'pfsense_pro',
            multiVendorTab: 'visual_lab',
            labelAr: 'محاكي pfSense',
            labelEn: 'pfSense Visual Lab',
            authorized: pfsenseAuth,
          },
        ],
      },
      {
        sectionKey: 'huawei_zte',
        titleAr: 'Huawei / ZTE (OLT & BRAS)',
        titleEn: 'Huawei / ZTE (OLT & BRAS)',
        icon: <HardDrive className="h-4 w-4 shrink-0" />,
        accent: 'amber',
        sectionAuthorized: huaweiZteAuth,
        items: [
          {
            key: 'hw_olt',
            id: 'huawei_zte_pro',
            multiVendorTab: 'primary',
            labelAr: 'برمجة OLT و BRAS',
            labelEn: 'OLT & BRAS CLI Config',
            authorized: huaweiZteAuth,
          },
          {
            key: 'hw_profiles',
            id: 'huawei_zte_pro',
            multiVendorTab: 'secondary',
            labelAr: 'بروفايلات DBA / Line / Service',
            labelEn: 'DBA / Line / Service Profiles',
            authorized: huaweiZteAuth,
          },
          {
            key: 'hw_sim',
            id: 'huawei_zte_pro',
            multiVendorTab: 'visual_lab',
            labelAr: 'محاكي OLT',
            labelEn: 'OLT Visual Lab',
            authorized: huaweiZteAuth,
          },
        ],
      },
      {
        sectionKey: 'ftth',
        titleAr: 'الألياف الضوئية (FTTH)',
        titleEn: 'FTTH Optical Core',
        icon: <Cable className="h-4 w-4 shrink-0" />,
        accent: 'amber',
        sectionAuthorized: ftthAuth,
        items: [
          {
            key: 'ftth_olt',
            id: 'ftth_core',
            ftthTab: 'olt_connect',
            labelAr: 'إدارة OLT / ONU',
            labelEn: 'OLT / ONU Management',
            authorized: ftthAuth,
          },
          {
            key: 'ftth_subs',
            id: 'ftth_core',
            ftthTab: 'subscribers',
            labelAr: 'المشتركون والإشارة الضوئية',
            labelEn: 'ONU Signal & Subscribers',
            authorized: ftthAuth,
          },
          {
            key: 'ftth_fat',
            id: 'ftth_core',
            ftthTab: 'fat_boxes',
            labelAr: 'علب التوزيع FAT Boxes',
            labelEn: 'FAT Distribution Boxes',
            authorized: ftthAuth,
          },
          {
            key: 'ftth_budget',
            id: 'ftth_core',
            ftthTab: 'optical_budget',
            labelAr: 'حاسبة الإشارة الضوئية',
            labelEn: 'Optical Power Budget',
            authorized: ftthAuth,
          },
          {
            key: 'ftth_sim',
            id: 'ftth_core',
            ftthTab: 'visual_lab',
            labelAr: 'محاكي شبكة FTTH الضوئية',
            labelEn: 'FTTH Optical Visual Lab',
            authorized: ftthAuth,
          },
        ],
      },
      {
        sectionKey: 'radius',
        titleAr: 'الراديوس والبطاقات (Cloud RADIUS)',
        titleEn: 'Cloud RADIUS & Vouchers',
        icon: <Ticket className="h-4 w-4 shrink-0" />,
        accent: 'violet',
        sectionAuthorized: radiusAuth || towersFinanceAuth,
        items: [
          {
            key: 'rad_pppoe',
            id: 'radius_pppoe',
            labelAr: 'مشتركي PPPoE',
            labelEn: 'PPPoE Subscribers',
            authorized: radiusAuth,
          },
          {
            key: 'rad_vouchers',
            id: 'radius_vouchers',
            labelAr: 'بطاقات الهوتسبوت QR / PIN',
            labelEn: 'Hotspot Vouchers QR / PIN',
            authorized: radiusAuth,
          },
          {
            key: 'rad_profiles',
            id: 'radius_profiles',
            labelAr: 'الباقات والسرعات',
            labelEn: 'Speed Profiles & Plans',
            authorized: radiusAuth,
          },
          {
            key: 'rad_setup',
            id: 'radius_setup',
            labelAr: 'إعداد الربط بالراديوس',
            labelEn: 'RADIUS NAS Setup',
            authorized: radiusAuth,
          },
          {
            key: 'rad_finance',
            id: 'finance',
            labelAr: 'الفوترة والمالية',
            labelEn: 'Billing & Finance POS',
            authorized: radiusAuth || towersFinanceAuth,
          },
          {
            key: 'rad_resellers',
            id: 'radius_resellers',
            matchModules: ['radius_reports', 'towers'],
            labelAr: 'الموزعون والتقارير والأبراج',
            labelEn: 'Resellers, Reports & Towers',
            authorized: radiusAuth,
          },
          ...(isMasterDistributor
            ? [
                {
                  key: 'rad_branches',
                  id: 'radius_branches' as ModuleId,
                  labelAr: 'إدارة فروع الموزع',
                  labelEn: 'Distributor Branches',
                  authorized: radiusAuth,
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
        sectionAuthorized: true,
        items: [
          {
            key: 'conn_agent',
            id: 'connection',
            connectivityTab: 'cloud_agent',
            labelAr: 'ربط السيرفر (Cloud Agent)',
            labelEn: 'Server & Cloud Agent',
            authorized: true,
          },
          {
            key: 'conn_vpn',
            id: 'connection',
            connectivityTab: 'vpn_tunnel',
            matchModules: ['vpn_l2tp'],
            labelAr: 'نفق الـ VPN (WireGuard/L2TP)',
            labelEn: 'VPN Tunnel (WireGuard/L2TP)',
            authorized: true,
          },
          {
            key: 'conn_cpe',
            id: 'connection',
            connectivityTab: 'cpe_portal',
            labelAr: 'إدارة راوترات الزبائن (/cpe-ui)',
            labelEn: 'Customer Routers (/cpe-ui)',
            authorized: true,
          },
        ],
      },
      {
        sectionKey: 'academy_ai',
        titleAr: 'الدليل التعليمي والمساعد الذكي AI',
        titleEn: 'User Guide & AI Architect',
        icon: <BookOpen className="h-4 w-4 shrink-0" />,
        accent: 'cyan',
        sectionAuthorized: true,
        items: [
          {
            key: 'acad_guide',
            id: 'guide',
            labelAr: 'الدليل التعليمي الشامل',
            labelEn: 'Illustrated User Guide',
            authorized: true,
          },
          {
            key: 'acad_ai',
            id: 'ai_assistant',
            labelAr: 'المساعد الذكي AI',
            labelEn: 'Senior AI Architect',
            authorized: true,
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
        sectionAuthorized: true,
        items: isSuperAdmin
          ? [
              {
                key: 'perm_admin',
                id: 'admin',
                labelAr: 'إدارة الموزعين الرئيسيين',
                labelEn: 'Master Distributors Admin',
                authorized: true,
                showLockBadge: true,
              },
              {
                key: 'perm_rbac',
                id: 'rbac_center',
                labelAr: 'مصفوفة الصلاحيات والقفل',
                labelEn: 'Permissions Matrix',
                authorized: true,
                showLockBadge: true,
              },
            ]
          : [
              {
                key: 'perm_branch_rbac',
                id: 'rbac_center',
                labelAr: 'تفويض صلاحيات الحسابات الفرعية',
                labelEn: 'Sub-Account Permissions',
                authorized: true,
                showLockBadge: true,
              },
            ],
      });
    }

    return sections;
  }, [user]);

  const isNavItemActive = (item: DropdownNavItem): boolean => {
    const matchesPrimary =
      item.id === activeModule ||
      Boolean(item.matchModules && item.matchModules.includes(activeModule));
    if (!matchesPrimary) return false;

    if (item.nocTab) {
      if (activeModule === 'topology') return item.id === 'topology';
      return item.id === 'noc' && activeNocTab === item.nocTab;
    }
    if (item.mikrotikTab && activeModule === 'mikrotik_workspace') {
      return activeMikrotikTab === item.mikrotikTab;
    }
    if (item.ciscoTab && activeModule === 'cisco') {
      return activeCiscoTab === item.ciscoTab;
    }
    if (
      item.multiVendorTab &&
      (activeModule === 'ubiquiti_pro' ||
        activeModule === 'pfsense_pro' ||
        activeModule === 'huawei_zte_pro')
    ) {
      return activeMultiVendorTab === item.multiVendorTab;
    }
    if (item.ftthTab && activeModule === 'ftth_core') {
      return activeFtthTab === item.ftthTab;
    }
    if (item.connectivityTab && activeModule === 'connection') {
      return activeConnectivityTab === item.connectivityTab;
    }
    return true;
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

        <nav className="flex-1 space-y-2 p-3 overflow-y-auto" aria-label="Primary Navigation">
          {accordionSections.map((section) => {
            const sectionActive = activeSectionKey === section.sectionKey;
            const isOpen = Boolean(openSections[section.sectionKey]);
            const title = isAr ? section.titleAr : section.titleEn;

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
                  )} ${!section.sectionAuthorized ? 'opacity-75' : ''}`}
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
                  )} ${!section.sectionAuthorized ? 'opacity-80' : ''}`}
                >
                  <span className={getIconTone(section.accent, sectionActive)}>{section.icon}</span>
                  <span className="min-w-0 flex-1 text-start truncate text-xs font-extrabold">
                    {title}
                  </span>
                  {!section.sectionAuthorized && (
                    <span
                      data-testid={`sidebar-lock-${section.sectionKey}`}
                      title={isAr ? 'مقفل حسب الصلاحيات' : 'Locked by RBAC'}
                      className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-rose-500/40 bg-rose-500/15 text-rose-500 dark:text-rose-400"
                    >
                      <Lock className="h-3 w-3" />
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
                          } ${!item.authorized ? 'opacity-75' : ''}`}
                        >
                          <span className="truncate">{label}</span>
                          {(!item.authorized || item.showLockBadge) && (
                            <Lock
                              className={`h-3 w-3 shrink-0 ${
                                item.authorized ? 'text-amber-500 dark:text-amber-400' : 'text-rose-500 dark:text-rose-400'
                              }`}
                            />
                          )}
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
