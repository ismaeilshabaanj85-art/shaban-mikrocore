import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Archive,
  BarChart3,
  BookOpen,
  Bot,
  Box,
  Cable,
  Calculator,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Coins,
  Construction,
  Cpu,
  FlaskConical,
  Gauge,
  GitBranch,
  GitMerge,
  Globe,
  HardDrive,
  KeyRound,
  Layers,
  LayoutTemplate,
  Link2,
  Lock,
  Network,
  PlugZap,
  Radio,
  RadioTower,
  ReceiptText,
  Route,
  Router,
  SatelliteDish,
  ScrollText,
  Server,
  Share2,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Store,
  TerminalSquare,
  Ticket,
  Users,
  Wand2,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { Language, ModuleId, RbacModuleGroup, SessionUser } from '../types/mikrocore';
import { useT } from '../i18n/translations';
import { APP_VERSION } from '../engine/enterpriseToolsEngine';
import { isModuleGroupAuthorized } from '../utils/rbac';
import type { FtthTab } from './modules/FtthCoreModule';
import type { NocTab } from './modules/LiveNocDashboard';
import type { CiscoTabId } from './modules/CiscoProModule';
import type { MultiVendorTabIntent } from './modules/MultiVendorWorkspaceModule';

export interface SidebarNavigationTarget {
  moduleId: ModuleId;
  ftthTab?: FtthTab;
  nocTab?: NocTab;
  ciscoTab?: CiscoTabId;
  multiVendorTab?: MultiVendorTabIntent;
  openAiAssistant?: boolean;
}

interface SidebarNavProps {
  lang: Language;
  activeModule: ModuleId;
  activeFtthTab?: FtthTab;
  activeNocTab?: NocTab;
  activeCiscoTab?: CiscoTabId;
  activeMultiVendorTab?: MultiVendorTabIntent;
  onSelectModule: (id: ModuleId) => void;
  onSelectTarget?: (target: SidebarNavigationTarget) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  user: SessionUser;
}

type SidebarGroupAccess = RbacModuleGroup | 'public' | 'admin';

interface NavItem {
  key: string;
  id: ModuleId;
  label: string;
  icon: React.ReactNode;
  ftthTab?: FtthTab;
  nocTab?: NocTab;
  ciscoTab?: CiscoTabId;
  multiVendorTab?: MultiVendorTabIntent;
  openAiAssistant?: boolean;
  rbacGroup?: SidebarGroupAccess;
}

interface AccordionSection {
  key: string;
  rbacGroup: SidebarGroupAccess;
  header: string;
  icon: React.ReactNode;
  accent: 'cyan' | 'violet' | 'emerald' | 'sky' | 'amber' | 'teal' | 'blue';
  items: NavItem[];
}

function checkSidebarAccess(user: SessionUser, group: SidebarGroupAccess): boolean {
  if (group === 'public') return true;
  if (group === 'admin') return user.role === 'superadmin';
  return isModuleGroupAuthorized(user, group);
}

export const SidebarNav: React.FC<SidebarNavProps> = ({
  lang,
  activeModule,
  activeFtthTab = 'olt_connect',
  activeNocTab = 'sessions',
  activeCiscoTab = 'vlans',
  activeMultiVendorTab = 'primary',
  onSelectModule,
  onSelectTarget,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  user,
}) => {
  const t = useT(lang);

  const accordionSections: AccordionSection[] = useMemo(
    () => [
      {
        key: 'ops',
        rbacGroup: 'mikrotik',
        header: t.navAccOps,
        icon: <Activity className="h-4 w-4 shrink-0" />,
        accent: 'cyan',
        items: [
          {
            key: 'noc_overview',
            id: 'noc',
            nocTab: 'sessions',
            label: t.navAccOpsOverview,
            icon: <Activity className="h-3.5 w-3.5 shrink-0" />,
          },
          {
            key: 'topology_map',
            id: 'topology',
            label: t.navAccOpsMap,
            icon: <Share2 className="h-3.5 w-3.5 shrink-0" />,
          },
          {
            key: 'noc_logs',
            id: 'noc',
            nocTab: 'logs',
            label: t.navAccOpsLogs,
            icon: <ScrollText className="h-3.5 w-3.5 shrink-0" />,
          },
        ],
      },
      {
        key: 'mikrotik',
        rbacGroup: 'mikrotik',
        header: t.navAccMikroTik,
        icon: <Router className="h-4 w-4 shrink-0" />,
        accent: 'sky',
        items: [
          {
            key: 'mik_accounts',
            id: 'noc',
            nocTab: 'accounts',
            label: t.navAccMikroTikSubs,
            icon: <Users className="h-3.5 w-3.5 shrink-0" />,
          },
          {
            key: 'mik_lb',
            id: 'ismaeil_lb',
            label: t.navAccMikroTikLb,
            icon: <GitMerge className="h-3.5 w-3.5 shrink-0" />,
          },
          {
            key: 'mik_fw',
            id: 'pcc_security',
            label: t.navAccMikroTikFw,
            icon: <ShieldCheck className="h-3.5 w-3.5 shrink-0" />,
          },
          {
            key: 'mikrotik_lab',
            id: 'mikrotik_lab',
            label: t.navAccMikroTikLab,
            icon: <Sparkles className="h-3.5 w-3.5 shrink-0" />,
          },
        ],
      },
      {
        key: 'cisco',
        rbacGroup: 'cisco',
        header: t.navAccCisco,
        icon: <Cpu className="h-4 w-4 shrink-0" />,
        accent: 'emerald',
        items: [
          {
            key: 'cisco_gen',
            id: 'cisco',
            ciscoTab: 'vlans',
            label: t.navAccCiscoGen,
            icon: <TerminalSquare className="h-3.5 w-3.5 shrink-0" />,
          },
          {
            key: 'cisco_routing',
            id: 'cisco',
            ciscoTab: 'routing',
            label: t.navAccCiscoVlan,
            icon: <Route className="h-3.5 w-3.5 shrink-0" />,
          },
          {
            key: 'cisco_lab',
            id: 'cisco',
            ciscoTab: 'visual_lab',
            label: t.navAccCiscoLab,
            icon: <Sparkles className="h-3.5 w-3.5 shrink-0" />,
          },
        ],
      },
      {
        key: 'ubiquiti',
        rbacGroup: 'ubiquiti',
        header: t.navAccUbiquiti,
        icon: <Radio className="h-4 w-4 shrink-0" />,
        accent: 'blue',
        items: [
          {
            key: 'ubnt_zero',
            id: 'ubiquiti_pro',
            multiVendorTab: 'primary',
            label: t.navAccUbntZero,
            icon: <Wand2 className="h-3.5 w-3.5 shrink-0" />,
          },
          {
            key: 'ubnt_dishes',
            id: 'ubiquiti_pro',
            multiVendorTab: 'secondary',
            label: t.navAccUbntDishes,
            icon: <SatelliteDish className="h-3.5 w-3.5 shrink-0" />,
          },
          {
            key: 'ubnt_lab',
            id: 'ubiquiti_pro',
            multiVendorTab: 'visual_lab',
            label: t.navAccUbntLab,
            icon: <Sparkles className="h-3.5 w-3.5 shrink-0" />,
          },
        ],
      },
      {
        key: 'pfsense',
        rbacGroup: 'pfsense',
        header: t.navAccPfSense,
        icon: <Shield className="h-4 w-4 shrink-0" />,
        accent: 'teal',
        items: [
          {
            key: 'pf_wan',
            id: 'pfsense_pro',
            multiVendorTab: 'primary',
            label: t.navAccPfWan,
            icon: <Server className="h-3.5 w-3.5 shrink-0" />,
          },
          {
            key: 'pf_fw',
            id: 'pfsense_pro',
            multiVendorTab: 'secondary',
            label: t.navAccPfFw,
            icon: <ShieldAlert className="h-3.5 w-3.5 shrink-0" />,
          },
          {
            key: 'pf_lab',
            id: 'pfsense_pro',
            multiVendorTab: 'visual_lab',
            label: t.navAccPfLab,
            icon: <Sparkles className="h-3.5 w-3.5 shrink-0" />,
          },
        ],
      },
      {
        key: 'ftth',
        rbacGroup: 'ftth',
        header: t.navAccFtth,
        icon: <HardDrive className="h-4 w-4 shrink-0" />,
        accent: 'amber',
        items: [
          {
            key: 'ftth_olt',
            id: 'ftth_core',
            ftthTab: 'olt_connect',
            label: t.navFtthOlt,
            icon: <Cable className="h-3.5 w-3.5 shrink-0" />,
            rbacGroup: 'ftth',
          },
          {
            key: 'ftth_fat',
            id: 'ftth_core',
            ftthTab: 'fat_boxes',
            label: t.navFtthFat,
            icon: <Box className="h-3.5 w-3.5 shrink-0" />,
            rbacGroup: 'ftth',
          },
          {
            key: 'ftth_budget',
            id: 'ftth_core',
            ftthTab: 'optical_budget',
            label: t.navFtthBudget,
            icon: <Calculator className="h-3.5 w-3.5 shrink-0" />,
            rbacGroup: 'ftth',
          },
          {
            key: 'ftth_lab',
            id: 'huawei_zte_pro',
            multiVendorTab: 'visual_lab',
            label: t.navAccFtthLab,
            icon: <Sparkles className="h-3.5 w-3.5 shrink-0" />,
            rbacGroup: 'huawei_zte',
          },
          {
            key: 'ftth_cli',
            id: 'huawei_zte_pro',
            multiVendorTab: 'primary',
            label: t.navAccFtthCli,
            icon: <TerminalSquare className="h-3.5 w-3.5 shrink-0" />,
            rbacGroup: 'huawei_zte',
          },
        ],
      },
      {
        key: 'radius',
        rbacGroup: 'radius',
        header: t.navAccRadius,
        icon: <Ticket className="h-4 w-4 shrink-0" />,
        accent: 'violet',
        items: [
          {
            key: 'radius_pppoe',
            id: 'radius_pppoe',
            label: t.navRadiusPppoe,
            icon: <Users className="h-3.5 w-3.5 shrink-0" />,
            rbacGroup: 'radius',
          },
          {
            key: 'radius_vouchers',
            id: 'radius_vouchers',
            label: t.navAccRadiusCards,
            icon: <Ticket className="h-3.5 w-3.5 shrink-0" />,
            rbacGroup: 'radius',
          },
          {
            key: 'radius_profiles',
            id: 'radius_profiles',
            label: t.navRadiusProfiles,
            icon: <Layers className="h-3.5 w-3.5 shrink-0" />,
            rbacGroup: 'radius',
          },
          {
            key: 'radius_setup',
            id: 'radius_setup',
            label: t.navRadiusSetup,
            icon: <PlugZap className="h-3.5 w-3.5 shrink-0" />,
            rbacGroup: 'radius',
          },
          {
            key: 'radius_billing',
            id: 'finance',
            label: t.navAccRadiusBilling,
            icon: <Coins className="h-3.5 w-3.5 shrink-0" />,
            rbacGroup: 'towers_finance',
          },
        ],
      },
      {
        key: 'connectivity',
        rbacGroup: 'mikrotik',
        header: t.navAccConn,
        icon: <Server className="h-4 w-4 shrink-0" />,
        accent: 'sky',
        items: [
          {
            key: 'connection',
            id: 'connection',
            label: t.navAccConnCloud,
            icon: <Server className="h-3.5 w-3.5 shrink-0" />,
          },
          {
            key: 'vpn_l2tp',
            id: 'vpn_l2tp',
            label: t.navAccConnVpn,
            icon: <KeyRound className="h-3.5 w-3.5 shrink-0" />,
          },
          {
            key: 'customer_routers',
            id: 'noc',
            nocTab: 'dishes',
            label: t.navAccConnCpe,
            icon: <Globe className="h-3.5 w-3.5 shrink-0" />,
          },
        ],
      },
      {
        key: 'admin_guide',
        rbacGroup: 'public',
        header: t.navAccAdmin,
        icon: <BookOpen className="h-4 w-4 shrink-0" />,
        accent: 'cyan',
        items: [
          {
            key: 'rbac_lock',
            id:
              user.role === 'superadmin'
                ? 'admin'
                : user.accountType === 'reseller' && !user.branchId
                ? 'radius_branches'
                : 'admin',
            label: t.navAccAdminRbac,
            icon: <Lock className="h-3.5 w-3.5 shrink-0 text-amber-400" />,
            rbacGroup:
              user.role === 'superadmin' || (user.accountType === 'reseller' && !user.branchId)
                ? 'public'
                : 'admin',
          },
          {
            key: 'guide',
            id: 'guide',
            label: t.navGuide,
            icon: <BookOpen className="h-3.5 w-3.5 shrink-0" />,
            rbacGroup: 'public',
          },
          {
            key: 'ai_assistant',
            id: activeModule,
            openAiAssistant: true,
            label: t.navAccAdminAi,
            icon: <Bot className="h-3.5 w-3.5 shrink-0 text-sky-300" />,
            rbacGroup: 'public',
          },
        ],
      },
    ],
    [t, user.role, user.accountType, user.branchId, activeModule]
  );

  const secondaryItems: NavItem[] = useMemo(
    () => [
      { key: 'wizard', id: 'wizard', label: t.navWizard, icon: <Wand2 className="h-4 w-4 shrink-0" />, rbacGroup: 'mikrotik' },
      { key: 'troubleshooter', id: 'troubleshooter', label: t.navTroubleshooter, icon: <TerminalSquare className="h-4 w-4 shrink-0" />, rbacGroup: 'mikrotik' },
      { key: 'speedtest', id: 'speedtest', label: t.navSpeedTest, icon: <Zap className="h-4 w-4 shrink-0" />, rbacGroup: 'mikrotik' },
      { key: 'portal', id: 'portal', label: t.navPortal, icon: <LayoutTemplate className="h-4 w-4 shrink-0" />, rbacGroup: 'mikrotik' },
      { key: 'public_ip', id: 'public_ip', label: t.navPublicIp, icon: <Globe className="h-4 w-4 shrink-0" />, rbacGroup: 'mikrotik' },
      { key: 'starlink_quota', id: 'starlink_quota', label: t.navStarlinkQuota, icon: <SatelliteDish className="h-4 w-4 shrink-0" />, rbacGroup: 'mikrotik' },
      { key: 'quota_guard', id: 'quota_guard', label: t.navQuotaGuard, icon: <Gauge className="h-4 w-4 shrink-0" />, rbacGroup: 'mikrotik' },
      { key: 'loop_protect', id: 'loop_protect', label: t.navLoopProtect, icon: <ShieldAlert className="h-4 w-4 shrink-0" />, rbacGroup: 'mikrotik' },
      { key: 'maintenance_mode', id: 'maintenance_mode', label: t.navMaintenanceMode, icon: <Construction className="h-4 w-4 shrink-0" />, rbacGroup: 'mikrotik' },
      { key: 'daily_report', id: 'daily_report', label: t.navDailyReport, icon: <BarChart3 className="h-4 w-4 shrink-0" />, rbacGroup: 'mikrotik' },
      ...(user.accountType === 'reseller' && !user.branchId
        ? [
            {
              key: 'radius_branches',
              id: 'radius_branches' as ModuleId,
              label: t.navRadiusBranches,
              icon: <GitBranch className="h-4 w-4 shrink-0" />,
              rbacGroup: 'radius' as RbacModuleGroup,
            },
          ]
        : []),
      { key: 'radius_resellers', id: 'radius_resellers', label: t.navRadiusResellers, icon: <Store className="h-4 w-4 shrink-0" />, rbacGroup: 'radius' },
      { key: 'radius_reports', id: 'radius_reports', label: t.navRadiusReports, icon: <ReceiptText className="h-4 w-4 shrink-0" />, rbacGroup: 'radius' },
      { key: 'cisco_l2', id: 'cisco_l2', label: t.navCiscoL2, icon: <ShieldCheck className="h-4 w-4 shrink-0" />, rbacGroup: 'cisco' },
      { key: 'cisco_lacp', id: 'cisco_lacp', label: t.navCiscoLacp, icon: <Link2 className="h-4 w-4 shrink-0" />, rbacGroup: 'cisco' },
      { key: 'cisco_qos', id: 'cisco_qos', label: t.navCiscoQos, icon: <Activity className="h-4 w-4 shrink-0" />, rbacGroup: 'cisco' },
      { key: 'towers', id: 'towers', label: t.navTowers, icon: <RadioTower className="h-4 w-4 shrink-0" />, rbacGroup: 'towers_finance' },
      { key: 'sandbox', id: 'sandbox', label: t.navSandbox, icon: <FlaskConical className="h-4 w-4 shrink-0" /> },
      { key: 'calculator', id: 'calculator', label: t.navCalculator, icon: <Calculator className="h-4 w-4 shrink-0" /> },
      { key: 'vault', id: 'vault', label: t.navVault, icon: <Archive className="h-4 w-4 shrink-0" /> },
    ],
    [t, user.accountType, user.branchId]
  );

  const isNavItemActive = (item: NavItem) => {
    if (item.openAiAssistant) return false;
    if (item.id === 'ftth_core' && item.ftthTab) {
      if (activeModule !== 'ftth_core') return false;
      if (item.ftthTab === 'olt_connect') {
        return activeFtthTab === 'olt_connect' || activeFtthTab === 'subscribers' || activeFtthTab === 'field_tickets';
      }
      return activeFtthTab === item.ftthTab;
    }
    if (item.id === 'noc' && item.nocTab) {
      if (activeModule !== 'noc') return false;
      if (item.nocTab === 'sessions') {
        return activeNocTab === 'sessions' || activeNocTab === 'ips' || activeNocTab === 'visual_lab';
      }
      return activeNocTab === item.nocTab;
    }
    if ((item.id === 'cisco' || item.id === 'cisco_vlans' || item.id === 'cisco_routing') && item.ciscoTab) {
      if (activeModule !== 'cisco' && activeModule !== 'cisco_vlans' && activeModule !== 'cisco_routing') {
        return false;
      }
      return activeCiscoTab === item.ciscoTab;
    }
    if (
      (item.id === 'ubiquiti_pro' || item.id === 'pfsense_pro' || item.id === 'huawei_zte_pro') &&
      item.multiVendorTab
    ) {
      return activeModule === item.id && activeMultiVendorTab === item.multiVendorTab;
    }
    return activeModule === item.id;
  };

  const activeSectionKey = useMemo(() => {
    for (const sec of accordionSections) {
      if (sec.items.some((it) => isNavItemActive(it))) return sec.key;
    }
    return 'ops';
  }, [accordionSections, activeModule, activeFtthTab, activeNocTab, activeCiscoTab, activeMultiVendorTab]);

  const [openSections, setOpenSections] = useState<Record<string, boolean>>(() => ({
    [activeSectionKey]: true,
  }));

  useEffect(() => {
    setOpenSections((prev) => ({ ...prev, [activeSectionKey]: true }));
  }, [activeSectionKey]);

  const secondaryModuleActive = secondaryItems.some((item) => item.id === activeModule);
  const [moreOpen, setMoreOpen] = useState<boolean>(secondaryModuleActive);

  useEffect(() => {
    if (secondaryModuleActive) {
      setMoreOpen(true);
    }
  }, [secondaryModuleActive]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseMobile();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen, onCloseMobile]);

  const handleSelect = (item: NavItem) => {
    if (onSelectTarget) {
      onSelectTarget({
        moduleId: item.id,
        ftthTab: item.ftthTab,
        nocTab: item.nocTab,
        ciscoTab: item.ciscoTab,
        multiVendorTab: item.multiVendorTab,
        openAiAssistant: item.openAiAssistant,
      });
    } else {
      onSelectModule(item.id);
    }
    onCloseMobile();
  };

  const toggleAccordionSection = (key: string) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const closedTranslateClass = lang === 'ar' ? 'translate-x-full' : '-translate-x-full';
  const showExpandedLabels = !collapsed || mobileOpen;

  const getAccentClasses = (accent: AccordionSection['accent'], active: boolean) => {
    if (!active) {
      return 'border border-transparent text-slate-300 hover:border-slate-700/80 hover:bg-slate-900/60 hover:text-white';
    }
    if (accent === 'emerald') return 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-200';
    if (accent === 'violet') return 'border border-indigo-400/40 bg-indigo-500/15 text-indigo-200';
    if (accent === 'amber') return 'border border-amber-400/40 bg-amber-500/15 text-amber-200';
    if (accent === 'teal') return 'border border-teal-400/40 bg-teal-500/15 text-teal-200';
    if (accent === 'blue') return 'border border-blue-400/40 bg-blue-500/15 text-blue-200';
    return 'border border-sky-400/40 bg-sky-500/15 text-sky-200';
  };

  const getHeaderTone = (accent: AccordionSection['accent']) => {
    if (accent === 'emerald') return 'text-emerald-300';
    if (accent === 'violet') return 'text-indigo-300';
    if (accent === 'amber') return 'text-amber-300';
    if (accent === 'teal') return 'text-teal-300';
    if (accent === 'blue') return 'text-blue-300';
    if (accent === 'cyan') return 'text-cyan-300';
    return 'text-sky-300';
  };

  return (
    <>
      {mobileOpen && (
        <div
          onClick={onCloseMobile}
          aria-hidden="true"
          className="no-print fixed inset-0 z-40 bg-slate-950/70 backdrop-blur-sm transition-opacity duration-300 lg:hidden"
        />
      )}

      <aside
        aria-label="Sidebar Navigation"
        className={`no-print fixed inset-y-0 start-0 z-50 flex flex-col border-e border-slate-800/80 bg-[#060B19]/98 backdrop-blur-xl shadow-2xl transition-all duration-300 ease-out w-72 max-w-[85vw] shrink-0 lg:static lg:z-auto lg:bg-[#060B19] lg:shadow-none ${
          mobileOpen
            ? 'translate-x-0 pointer-events-auto'
            : `${closedTranslateClass} pointer-events-none lg:translate-x-0 lg:pointer-events-auto`
        } ${collapsed ? 'lg:w-20' : 'lg:w-64'}`}
      >
        <div className="flex items-center justify-between border-b border-slate-800/80 px-4 py-3.5">
          {showExpandedLabels && (
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-white">{user.displayName}</p>
              <p className="truncate font-mono text-[10px] text-sky-400/80" dir="ltr">
                {user.tenantUuid.slice(0, 14)}...
              </p>
            </div>
          )}

          <button
            type="button"
            onClick={onCloseMobile}
            className="lg:hidden rounded-lg border border-slate-700/80 bg-[#0D1528] p-1.5 text-slate-300 hover:border-sky-400/50 hover:text-sky-300 cursor-pointer"
            aria-label={lang === 'ar' ? 'إغلاق القائمة' : 'Close menu'}
          >
            <X className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onToggleCollapse}
            className="hidden lg:inline-flex rounded-lg border border-slate-700/80 bg-[#0D1528] p-1.5 text-slate-300 hover:border-sky-400/50 hover:text-sky-300 cursor-pointer mx-auto"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {lang === 'ar' ? (
              collapsed ? <ChevronLeft className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />
            ) : collapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <ChevronLeft className="h-4 w-4" />
            )}
          </button>
        </div>

        <nav className="flex-1 space-y-2 p-3 overflow-y-auto" aria-label="Primary Navigation">
          {accordionSections.map((section) => {
            const sectionAuthorized =
              section.key === 'ftth' || section.key === 'radius' || section.key === 'admin_guide'
                ? section.items.some((it) =>
                    checkSidebarAccess(user, it.rbacGroup || section.rbacGroup)
                  )
                : checkSidebarAccess(user, section.rbacGroup);

            const isExpanded = Boolean(openSections[section.key]);
            const hasActiveItem = section.items.some((it) => isNavItemActive(it));

            return (
              <div
                key={section.key}
                data-testid={`sidebar-group-${section.key}`}
                className={`rounded-xl border transition overflow-hidden ${
                  hasActiveItem
                    ? 'border-cyan-500/35 bg-[#0D1528]/90'
                    : 'border-slate-800/80 bg-[#0D1528]/60'
                }`}
              >
                {showExpandedLabels ? (
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    data-testid={`sidebar-accordion-toggle-${section.key}`}
                    onClick={() => toggleAccordionSection(section.key)}
                    className={`flex w-full items-center justify-between gap-2 px-3 py-2.5 text-xs font-extrabold tracking-wide cursor-pointer hover:bg-slate-900/60 transition ${getHeaderTone(
                      section.accent
                    )}`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span className="shrink-0">{section.icon}</span>
                      <span className="truncate">{section.header}</span>
                    </span>
                    <span className="flex items-center gap-1.5 shrink-0">
                      {!sectionAuthorized && (
                        <span
                          title={lang === 'ar' ? 'يتطلب تفعيل الصلاحية' : 'Restricted Module'}
                          className="inline-flex items-center text-amber-400"
                          data-testid={`sidebar-lock-${section.rbacGroup}`}
                        >
                          <Lock className="h-3.5 w-3.5" />
                        </span>
                      )}
                      <ChevronDown
                        className={`h-3.5 w-3.5 text-slate-400 transition-transform duration-200 ${
                          isExpanded ? 'rotate-180 text-cyan-300' : ''
                        }`}
                      />
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleSelect(section.items[0])}
                    title={section.header}
                    className={`flex w-full items-center justify-center py-2.5 cursor-pointer ${getHeaderTone(
                      section.accent
                    )}`}
                  >
                    {section.icon}
                  </button>
                )}

                {showExpandedLabels && isExpanded && (
                  <div className="space-y-0.5 border-t border-slate-800/75 bg-[#060C1C]/70 p-1.5">
                    {section.items.map((item) => {
                      const active = isNavItemActive(item);
                      const itemAuthorized = checkSidebarAccess(
                        user,
                        item.rbacGroup || section.rbacGroup
                      );
                      return (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => handleSelect(item)}
                          title={item.label}
                          className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-bold transition cursor-pointer ${getAccentClasses(
                            section.accent,
                            active
                          )} ${!itemAuthorized ? 'opacity-75' : ''}`}
                        >
                          <span className={active ? 'text-cyan-300' : 'text-slate-400'}>
                            {item.icon}
                          </span>
                          <span className="flex-1 text-start truncate whitespace-nowrap">
                            {item.label}
                          </span>
                          {!itemAuthorized && (
                            <Lock
                              data-testid={`sidebar-lock-item-${item.key}`}
                              className="h-3 w-3 shrink-0 text-amber-400/90"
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

          {/* Secondary Engineering, Reseller, Cisco, Towers & Admin Tools */}
          <div className="pt-2 border-t border-slate-800/80">
            {showExpandedLabels && (
              <button
                type="button"
                onClick={() => setMoreOpen((prev) => !prev)}
                aria-expanded={moreOpen}
                className="flex w-full items-center justify-between gap-2 rounded-xl border border-slate-800/80 bg-[#0D1528]/50 px-3 py-2 text-[11px] font-bold text-slate-300 hover:border-slate-700 hover:text-white cursor-pointer"
              >
                <span className="flex items-center gap-2 truncate">
                  <Wrench className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                  <span className="truncate">{t.navGroupMore}</span>
                </span>
                <ChevronDown
                  className={`h-3.5 w-3.5 shrink-0 transition-transform duration-200 ${
                    moreOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>
            )}

            {(moreOpen || (collapsed && !mobileOpen)) && (
              <div className="mt-1.5 space-y-0.5 rounded-xl border border-slate-800/70 bg-[#0B1325]/60 p-1.5">
                {secondaryItems.map((item) => {
                  const active = isNavItemActive(item);
                  const itemAuth = item.rbacGroup
                    ? checkSidebarAccess(user, item.rbacGroup)
                    : true;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => handleSelect(item)}
                      title={item.label}
                      className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-semibold transition cursor-pointer ${
                        active
                          ? 'border border-sky-400/40 bg-sky-500/15 text-sky-200'
                          : 'border border-transparent text-slate-300 hover:border-slate-700/80 hover:bg-slate-900/60 hover:text-white'
                      } ${!itemAuth ? 'opacity-75' : ''} ${
                        collapsed && !mobileOpen ? 'lg:justify-center lg:px-2' : ''
                      }`}
                    >
                      <span className={active ? 'text-sky-300' : 'text-slate-400'}>{item.icon}</span>
                      <span
                        className={`flex-1 text-start truncate whitespace-nowrap ${
                          collapsed && !mobileOpen ? 'lg:hidden' : ''
                        }`}
                      >
                        {item.label}
                      </span>
                      {!itemAuth && showExpandedLabels && (
                        <Lock className="h-3 w-3 shrink-0 text-amber-400/90" />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </nav>

        <div
          className={`border-t border-slate-800/80 p-3.5 text-[11px] text-slate-400 ${
            collapsed ? 'lg:hidden' : ''
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <p className="font-semibold text-slate-300">
              {lang === 'ar' ? 'الحد المسموح للراوترات' : 'Router Quota'}
            </p>
            <span
              dir="ltr"
              className="rounded-md border border-slate-700 bg-[#0D1528] px-1.5 py-0.5 font-mono text-[10px] font-bold text-sky-300 tabular-nums whitespace-nowrap shrink-0"
            >
              {APP_VERSION}
            </span>
          </div>
          <p className="mt-0.5 font-mono text-sky-300 tabular-nums">
            {user.maxRouters} {lang === 'ar' ? 'أجهزة' : 'Devices'}
          </p>
        </div>
      </aside>
    </>
  );
};
