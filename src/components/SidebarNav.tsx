import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Archive,
  BarChart3,
  BookOpen,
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

export interface SidebarNavigationTarget {
  moduleId: ModuleId;
  ftthTab?: FtthTab;
  nocTab?: NocTab;
}

interface SidebarNavProps {
  lang: Language;
  activeModule: ModuleId;
  activeFtthTab?: FtthTab;
  activeNocTab?: NocTab;
  onSelectModule: (id: ModuleId) => void;
  onSelectTarget?: (target: SidebarNavigationTarget) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  user: SessionUser;
}

interface NavItem {
  key: string;
  id: ModuleId;
  label: string;
  icon: React.ReactNode;
  ftthTab?: FtthTab;
  nocTab?: NocTab;
  rbacGroup?: RbacModuleGroup;
}

interface PrimarySection {
  key: string;
  rbacGroup: RbacModuleGroup;
  header: string;
  accent: 'cyan' | 'violet' | 'emerald' | 'sky';
  items: NavItem[];
}

export const SidebarNav: React.FC<SidebarNavProps> = ({
  lang,
  activeModule,
  activeFtthTab = 'olt_connect',
  activeNocTab = 'sessions',
  onSelectModule,
  onSelectTarget,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  user,
}) => {
  const t = useT(lang);

  const primarySections: PrimarySection[] = useMemo(
    () => [
      {
        key: 'ops',
        rbacGroup: 'mikrotik',
        header: t.navGroupOps,
        accent: 'cyan',
        items: [
          {
            key: 'noc_sessions',
            id: 'noc',
            nocTab: 'sessions',
            label: t.navNoc,
            icon: <Activity className="h-4 w-4 shrink-0" />,
          },
          {
            key: 'topology',
            id: 'topology',
            label: t.navTopology,
            icon: <Share2 className="h-4 w-4 shrink-0" />,
          },
        ],
      },
      {
        key: 'radius',
        rbacGroup: 'radius',
        header: t.navGroupRadius,
        accent: 'violet',
        items: [
          {
            key: 'radius_pppoe',
            id: 'radius_pppoe',
            label: t.navRadiusPppoe,
            icon: <Users className="h-4 w-4 shrink-0" />,
          },
          {
            key: 'radius_setup',
            id: 'radius_setup',
            label: t.navRadiusSetup,
            icon: <PlugZap className="h-4 w-4 shrink-0" />,
          },
          {
            key: 'radius_vouchers',
            id: 'radius_vouchers',
            label: t.navRadiusVouchers,
            icon: <Ticket className="h-4 w-4 shrink-0" />,
          },
          {
            key: 'radius_profiles',
            id: 'radius_profiles',
            label: t.navRadiusProfiles,
            icon: <Layers className="h-4 w-4 shrink-0" />,
          },
        ],
      },
      {
        key: 'ftth',
        rbacGroup: 'ftth',
        header: t.navGroupFtth,
        accent: 'emerald',
        items: [
          {
            key: 'ftth_olt',
            id: 'ftth_core',
            ftthTab: 'olt_connect',
            label: t.navFtthOlt,
            icon: <Cable className="h-4 w-4 shrink-0" />,
          },
          {
            key: 'ftth_fat',
            id: 'ftth_core',
            ftthTab: 'fat_boxes',
            label: t.navFtthFat,
            icon: <Box className="h-4 w-4 shrink-0" />,
          },
          {
            key: 'ftth_budget',
            id: 'ftth_core',
            ftthTab: 'optical_budget',
            label: t.navFtthBudget,
            icon: <Calculator className="h-4 w-4 shrink-0" />,
          },
        ],
      },
      {
        key: 'connectivity',
        rbacGroup: 'mikrotik',
        header: t.navGroupConn,
        accent: 'sky',
        items: [
          {
            key: 'connection',
            id: 'connection',
            label: t.navConnection,
            icon: <Server className="h-4 w-4 shrink-0" />,
          },
          {
            key: 'troubleshooter',
            id: 'troubleshooter',
            label: t.navTroubleshooter,
            icon: <TerminalSquare className="h-4 w-4 shrink-0" />,
          },
          {
            key: 'noc_logs',
            id: 'noc',
            nocTab: 'logs',
            label: t.navLogs,
            icon: <ScrollText className="h-4 w-4 shrink-0" />,
          },
        ],
      },
      {
        key: 'multivendor',
        rbacGroup: 'mikrotik',
        header: t.navGroupMultiVendor,
        accent: 'cyan',
        items: [
          {
            key: 'mikrotik_lab',
            id: 'mikrotik_lab',
            label: t.navMikrotikLab,
            icon: <Sparkles className="h-4 w-4 shrink-0" />,
            rbacGroup: 'mikrotik',
          },
          {
            key: 'cisco_quick',
            id: 'cisco',
            label: t.navCisco,
            icon: <Cpu className="h-4 w-4 shrink-0" />,
            rbacGroup: 'cisco',
          },
          {
            key: 'ubiquiti_pro',
            id: 'ubiquiti_pro',
            label: t.navUbiquitiPro,
            icon: <Radio className="h-4 w-4 shrink-0" />,
            rbacGroup: 'ubiquiti',
          },
          {
            key: 'pfsense_pro',
            id: 'pfsense_pro',
            label: t.navPfSensePro,
            icon: <Shield className="h-4 w-4 shrink-0" />,
            rbacGroup: 'pfsense',
          },
          {
            key: 'huawei_zte_pro',
            id: 'huawei_zte_pro',
            label: t.navHuaweiZtePro,
            icon: <HardDrive className="h-4 w-4 shrink-0" />,
            rbacGroup: 'huawei_zte',
          },
        ],
      },
    ],
    [t]
  );

  const secondaryItems: NavItem[] = useMemo(
    () => [
      { key: 'wizard', id: 'wizard', label: t.navWizard, icon: <Wand2 className="h-4 w-4 shrink-0" />, rbacGroup: 'mikrotik' },
      { key: 'ismaeil_lb', id: 'ismaeil_lb', label: t.navIsmaeilLb, icon: <GitMerge className="h-4 w-4 shrink-0" />, rbacGroup: 'mikrotik' },
      { key: 'pcc_security', id: 'pcc_security', label: t.navPccSecurity, icon: <Network className="h-4 w-4 shrink-0" />, rbacGroup: 'mikrotik' },
      { key: 'speedtest', id: 'speedtest', label: t.navSpeedTest, icon: <Zap className="h-4 w-4 shrink-0" />, rbacGroup: 'mikrotik' },
      { key: 'portal', id: 'portal', label: t.navPortal, icon: <LayoutTemplate className="h-4 w-4 shrink-0" />, rbacGroup: 'mikrotik' },
      { key: 'public_ip', id: 'public_ip', label: t.navPublicIp, icon: <Globe className="h-4 w-4 shrink-0" />, rbacGroup: 'mikrotik' },
      { key: 'vpn_l2tp', id: 'vpn_l2tp', label: t.navVpnL2tp, icon: <KeyRound className="h-4 w-4 shrink-0" />, rbacGroup: 'mikrotik' },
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
      { key: 'cisco_vlans', id: 'cisco_vlans', label: t.navCiscoVlans, icon: <Cpu className="h-4 w-4 shrink-0" />, rbacGroup: 'cisco' },
      { key: 'cisco_l2', id: 'cisco_l2', label: t.navCiscoL2, icon: <ShieldCheck className="h-4 w-4 shrink-0" />, rbacGroup: 'cisco' },
      { key: 'cisco_lacp', id: 'cisco_lacp', label: t.navCiscoLacp, icon: <Link2 className="h-4 w-4 shrink-0" />, rbacGroup: 'cisco' },
      { key: 'cisco_routing', id: 'cisco_routing', label: t.navCiscoRouting, icon: <Route className="h-4 w-4 shrink-0" />, rbacGroup: 'cisco' },
      { key: 'cisco_qos', id: 'cisco_qos', label: t.navCiscoQos, icon: <Activity className="h-4 w-4 shrink-0" />, rbacGroup: 'cisco' },
      { key: 'towers', id: 'towers', label: t.navTowers, icon: <RadioTower className="h-4 w-4 shrink-0" />, rbacGroup: 'towers_finance' },
      { key: 'finance', id: 'finance', label: t.navFinance, icon: <Coins className="h-4 w-4 shrink-0" />, rbacGroup: 'towers_finance' },
      { key: 'sandbox', id: 'sandbox', label: t.navSandbox, icon: <FlaskConical className="h-4 w-4 shrink-0" /> },
      { key: 'calculator', id: 'calculator', label: t.navCalculator, icon: <Calculator className="h-4 w-4 shrink-0" /> },
      { key: 'vault', id: 'vault', label: t.navVault, icon: <Archive className="h-4 w-4 shrink-0" /> },
      { key: 'guide', id: 'guide', label: t.navGuide, icon: <BookOpen className="h-4 w-4 shrink-0" /> },
      ...(user.role === 'superadmin'
        ? [
            {
              key: 'admin',
              id: 'admin' as ModuleId,
              label: t.navAdmin,
              icon: <Shield className="h-4 w-4 shrink-0 text-amber-400" />,
            },
          ]
        : []),
    ],
    [t, user.accountType, user.branchId, user.role]
  );

  const secondaryModuleActive = secondaryItems.some(
    (item) => item.id === activeModule || (activeModule === 'cisco' && item.id === 'cisco_vlans')
  );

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

  const isNavItemActive = (item: NavItem) => {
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
        return activeNocTab !== 'logs';
      }
      return activeNocTab === item.nocTab;
    }
    if (activeModule === 'cisco' && item.id === 'cisco_vlans') return true;
    return activeModule === item.id;
  };

  const handleSelect = (item: NavItem) => {
    if (onSelectTarget) {
      onSelectTarget({
        moduleId: item.id,
        ftthTab: item.ftthTab,
        nocTab: item.nocTab,
      });
    } else {
      onSelectModule(item.id);
    }
    onCloseMobile();
  };

  const closedTranslateClass = lang === 'ar' ? 'translate-x-full' : '-translate-x-full';
  const showExpandedLabels = !collapsed || mobileOpen;

  const getAccentClasses = (accent: PrimarySection['accent'], active: boolean) => {
    if (!active) {
      return 'border border-transparent text-slate-300 hover:border-slate-700/80 hover:bg-slate-900/60 hover:text-white';
    }
    if (accent === 'emerald') {
      return 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-200';
    }
    if (accent === 'violet') {
      return 'border border-indigo-400/40 bg-indigo-500/15 text-indigo-200';
    }
    return 'border border-sky-400/40 bg-sky-500/15 text-sky-200';
  };

  const getHeaderTone = (accent: PrimarySection['accent']) => {
    if (accent === 'emerald') return 'text-emerald-300';
    if (accent === 'violet') return 'text-indigo-300';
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

        <nav className="flex-1 space-y-3 p-3 overflow-y-auto" aria-label="Primary Navigation">
          {primarySections.map((section) => {
            const sectionAuthorized =
              section.key === 'multivendor'
                ? section.items.some((it) =>
                    isModuleGroupAuthorized(user, it.rbacGroup || section.rbacGroup)
                  )
                : isModuleGroupAuthorized(user, section.rbacGroup);

            return (
              <div
                key={section.key}
                data-testid={`sidebar-group-${section.key}`}
                className="rounded-xl border border-slate-800/80 bg-[#0D1528]/70 overflow-hidden"
              >
                {showExpandedLabels && (
                  <div
                    className={`flex items-center justify-between gap-2 px-3 py-2 text-[11px] font-extrabold tracking-wide border-b border-slate-800/80 ${getHeaderTone(
                      section.accent
                    )}`}
                  >
                    <span className="truncate">{section.header}</span>
                    {!sectionAuthorized && (
                      <span
                        title={lang === 'ar' ? 'يتطلب تفعيل الصلاحية' : 'Restricted Module'}
                        className="inline-flex items-center text-amber-400 shrink-0"
                        data-testid={`sidebar-lock-${section.rbacGroup}`}
                      >
                        <Lock className="h-3 w-3" />
                      </span>
                    )}
                  </div>
                )}

                <div className="space-y-0.5 p-1.5">
                  {section.items.map((item) => {
                    const active = isNavItemActive(item);
                    const itemAuthorized = isModuleGroupAuthorized(
                      user,
                      item.rbacGroup || section.rbacGroup
                    );
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => handleSelect(item)}
                        title={item.label}
                        className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-bold transition cursor-pointer ${getAccentClasses(
                          section.accent,
                          active
                        )} ${!itemAuthorized ? 'opacity-75' : ''} ${
                          collapsed && !mobileOpen ? 'lg:justify-center lg:px-2' : ''
                        }`}
                      >
                        <span className={active ? 'text-cyan-300' : 'text-slate-400'}>
                          {item.icon}
                        </span>
                        <span
                          className={`flex-1 text-start truncate whitespace-nowrap ${
                            collapsed && !mobileOpen ? 'lg:hidden' : ''
                          }`}
                        >
                          {item.label}
                        </span>
                        {!itemAuthorized && showExpandedLabels && (
                          <Lock
                            data-testid={`sidebar-lock-item-${item.key}`}
                            className="h-3 w-3 shrink-0 text-amber-400/90"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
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
                    ? isModuleGroupAuthorized(user, item.rbacGroup)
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
