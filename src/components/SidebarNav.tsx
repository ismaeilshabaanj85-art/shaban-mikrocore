import React, { useEffect, useState } from 'react';
import {
  Activity,
  Archive,
  BarChart3,
  BookOpen,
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
  KeyRound,
  Layers,
  LayoutTemplate,
  Link2,
  Lock,
  Network,
  PlugZap,
  RadioTower,
  ReceiptText,
  Route,
  SatelliteDish,
  Server,
  Share2,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Store,
  TerminalSquare,
  Ticket,
  Users,
  Wand2,
  X,
  Zap,
} from 'lucide-react';
import { Language, ModuleId, RbacModuleGroup, SessionUser } from '../types/mikrocore';
import { useT } from '../i18n/translations';
import { APP_VERSION } from '../engine/enterpriseToolsEngine';
import { getModuleRbacGroup, isModuleGroupAuthorized } from '../utils/rbac';

interface SidebarNavProps {
  lang: Language;
  activeModule: ModuleId;
  onSelectModule: (id: ModuleId) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  user: SessionUser;
}

interface NavItem {
  id: ModuleId;
  label: string;
  icon: React.ReactNode;
}

interface AccordionGroup {
  key: RbacModuleGroup;
  header: string;
  accent: 'cyan' | 'violet' | 'emerald' | 'amber' | 'sky';
  items: NavItem[];
}

export const SidebarNav: React.FC<SidebarNavProps> = ({
  lang,
  activeModule,
  onSelectModule,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  user,
}) => {
  const t = useT(lang);

  const activeGroup = getModuleRbacGroup(activeModule);
  const [openGroups, setOpenGroups] = useState<Record<RbacModuleGroup, boolean>>(() => ({
    mikrotik: activeGroup === 'mikrotik',
    radius: activeGroup === 'radius',
    ftth: activeGroup === 'ftth',
    cisco: activeGroup === 'cisco',
    towers_finance: activeGroup === 'towers_finance',
  }));

  useEffect(() => {
    const grp = getModuleRbacGroup(activeModule);
    if (grp !== 'public' && grp !== 'admin') {
      setOpenGroups((prev) => (prev[grp] ? prev : { ...prev, [grp]: true }));
    }
  }, [activeModule]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseMobile();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen, onCloseMobile]);

  const mikrotikItems: NavItem[] = [
    { id: 'noc', label: t.navNoc, icon: <Activity className="h-4 w-4 shrink-0" /> },
    { id: 'topology', label: t.navTopology, icon: <Share2 className="h-4 w-4 shrink-0" /> },
    { id: 'speedtest', label: t.navSpeedTest, icon: <Zap className="h-4 w-4 shrink-0" /> },
    { id: 'connection', label: t.navConnection, icon: <Server className="h-4 w-4 shrink-0" /> },
    { id: 'wizard', label: t.navWizard, icon: <Wand2 className="h-4 w-4 shrink-0" /> },
    { id: 'ismaeil_lb', label: t.navIsmaeilLb, icon: <GitMerge className="h-4 w-4 shrink-0" /> },
    { id: 'pcc_security', label: t.navPccSecurity, icon: <Network className="h-4 w-4 shrink-0" /> },
    { id: 'troubleshooter', label: t.navTroubleshooter, icon: <TerminalSquare className="h-4 w-4 shrink-0" /> },
    { id: 'public_ip', label: t.navPublicIp, icon: <Globe className="h-4 w-4 shrink-0" /> },
    { id: 'vpn_l2tp', label: t.navVpnL2tp, icon: <KeyRound className="h-4 w-4 shrink-0" /> },
    { id: 'starlink_quota', label: t.navStarlinkQuota, icon: <SatelliteDish className="h-4 w-4 shrink-0" /> },
    { id: 'quota_guard', label: t.navQuotaGuard, icon: <Gauge className="h-4 w-4 shrink-0" /> },
    { id: 'loop_protect', label: t.navLoopProtect, icon: <ShieldAlert className="h-4 w-4 shrink-0" /> },
    { id: 'maintenance_mode', label: t.navMaintenanceMode, icon: <Construction className="h-4 w-4 shrink-0" /> },
    { id: 'daily_report', label: t.navDailyReport, icon: <BarChart3 className="h-4 w-4 shrink-0" /> },
    { id: 'portal', label: t.navPortal, icon: <LayoutTemplate className="h-4 w-4 shrink-0" /> },
  ];

  const radiusItems: NavItem[] = [
    { id: 'radius_setup', label: t.navRadiusSetup, icon: <PlugZap className="h-4 w-4 shrink-0" /> },
    { id: 'radius_profiles', label: t.navRadiusProfiles, icon: <Layers className="h-4 w-4 shrink-0" /> },
    { id: 'radius_vouchers', label: t.navRadiusVouchers, icon: <Ticket className="h-4 w-4 shrink-0" /> },
    { id: 'radius_pppoe', label: t.navRadiusPppoe, icon: <Users className="h-4 w-4 shrink-0" /> },
    ...(user.accountType === 'reseller' && !user.branchId
      ? [
          {
            id: 'radius_branches' as ModuleId,
            label: t.navRadiusBranches,
            icon: <GitBranch className="h-4 w-4 shrink-0" />,
          },
        ]
      : []),
    { id: 'radius_resellers', label: t.navRadiusResellers, icon: <Store className="h-4 w-4 shrink-0" /> },
    { id: 'radius_reports', label: t.navRadiusReports, icon: <ReceiptText className="h-4 w-4 shrink-0" /> },
  ];

  const ftthItems: NavItem[] = [
    { id: 'ftth_core', label: t.navFtthCore, icon: <Cable className="h-4 w-4 shrink-0" /> },
  ];

  const ciscoItems: NavItem[] = [
    { id: 'cisco_vlans', label: t.navCiscoVlans, icon: <Cpu className="h-4 w-4 shrink-0" /> },
    { id: 'cisco_l2', label: t.navCiscoL2, icon: <ShieldCheck className="h-4 w-4 shrink-0" /> },
    { id: 'cisco_lacp', label: t.navCiscoLacp, icon: <Link2 className="h-4 w-4 shrink-0" /> },
    { id: 'cisco_routing', label: t.navCiscoRouting, icon: <Route className="h-4 w-4 shrink-0" /> },
    { id: 'cisco_qos', label: t.navCiscoQos, icon: <Activity className="h-4 w-4 shrink-0" /> },
  ];

  const towersFinanceItems: NavItem[] = [
    { id: 'towers', label: t.navTowers, icon: <RadioTower className="h-4 w-4 shrink-0" /> },
    { id: 'finance', label: t.navFinance, icon: <Coins className="h-4 w-4 shrink-0" /> },
  ];

  const pinnedItems: NavItem[] = [
    { id: 'sandbox', label: t.navSandbox, icon: <FlaskConical className="h-4 w-4 shrink-0" /> },
    { id: 'calculator', label: t.navCalculator, icon: <Calculator className="h-4 w-4 shrink-0" /> },
    { id: 'vault', label: t.navVault, icon: <Archive className="h-4 w-4 shrink-0" /> },
    { id: 'guide', label: t.navGuide, icon: <BookOpen className="h-4 w-4 shrink-0" /> },
    ...(user.role === 'superadmin'
      ? [
          {
            id: 'admin' as ModuleId,
            label: t.navAdmin,
            icon: <Shield className="h-4 w-4 shrink-0 text-amber-400" />,
          },
        ]
      : []),
  ];

  const groups: AccordionGroup[] = [
    { key: 'mikrotik', header: t.navSectionMikroTik, accent: 'cyan', items: mikrotikItems },
    { key: 'radius', header: t.navSectionRadius, accent: 'violet', items: radiusItems },
    { key: 'ftth', header: t.navSectionFtth, accent: 'sky', items: ftthItems },
    { key: 'cisco', header: t.navSectionCisco, accent: 'emerald', items: ciscoItems },
    { key: 'towers_finance', header: t.navSectionTowers, accent: 'amber', items: towersFinanceItems },
  ];

  const handleSelect = (id: ModuleId) => {
    onSelectModule(id);
    onCloseMobile();
  };

  const toggleGroup = (key: RbacModuleGroup) => {
    setOpenGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const closedTranslateClass = lang === 'ar' ? 'translate-x-full' : '-translate-x-full';
  const showExpandedLabels = !collapsed || mobileOpen;

  const getAccentClasses = (accent: AccordionGroup['accent'], active: boolean) => {
    if (!active) {
      return 'border border-transparent text-slate-300 hover:border-slate-700/80 hover:bg-slate-900/60 hover:text-white';
    }
    if (accent === 'emerald') {
      return 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-200';
    }
    if (accent === 'violet') {
      return 'border border-indigo-400/40 bg-indigo-500/15 text-indigo-200';
    }
    if (accent === 'amber') {
      return 'border border-amber-400/40 bg-amber-500/15 text-amber-200';
    }
    return 'border border-sky-400/40 bg-sky-500/15 text-sky-200';
  };

  const getHeaderTone = (accent: AccordionGroup['accent']) => {
    if (accent === 'emerald') return 'text-emerald-300 border-slate-800/80';
    if (accent === 'violet') return 'text-indigo-300 border-slate-800/80';
    if (accent === 'amber') return 'text-amber-300 border-slate-800/80';
    return 'text-sky-300 border-slate-800/80';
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

        <nav className="flex-1 space-y-2.5 p-3 overflow-y-auto" aria-label="Primary Navigation">
          {groups.map((group) => {
            const isOpen = collapsed && !mobileOpen ? true : openGroups[group.key];
            const authorized = isModuleGroupAuthorized(user, group.key);

            return (
              <div
                key={group.key}
                data-testid={`sidebar-group-${group.key}`}
                className="rounded-xl border border-slate-800/80 bg-[#0D1528]/70 overflow-hidden"
              >
                {showExpandedLabels && (
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.key)}
                    aria-expanded={isOpen}
                    className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-[11px] font-extrabold tracking-wide border-b transition cursor-pointer hover:bg-slate-900/60 ${getHeaderTone(
                      group.accent
                    )}`}
                  >
                    <span className="truncate flex items-center gap-1.5">
                      <span>{group.header}</span>
                      {!authorized && (
                        <span
                          title={lang === 'ar' ? 'يتطلب تفعيل الصلاحية' : 'Restricted Module'}
                          className="inline-flex items-center gap-0.5 text-amber-400"
                          data-testid={`sidebar-lock-${group.key}`}
                        >
                          <Lock className="h-3 w-3" />
                        </span>
                      )}
                    </span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 shrink-0 transition-transform duration-200 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                )}

                {isOpen && (
                  <div className="space-y-0.5 p-1.5">
                    {group.items.map((item) => {
                      const active =
                        activeModule === item.id ||
                        (activeModule === 'cisco' && item.id === 'cisco_vlans');
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleSelect(item.id)}
                          title={item.label}
                          className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-bold transition cursor-pointer ${getAccentClasses(
                            group.accent,
                            active
                          )} ${!authorized ? 'opacity-75' : ''} ${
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
                          {!authorized && showExpandedLabels && (
                            <Lock className="h-3 w-3 shrink-0 text-amber-400/90" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}

          {/* Always-accessible pinned tools */}
          <div className="pt-2.5 border-t border-slate-800/80 space-y-1">
            {showExpandedLabels && (
              <div className="px-2.5 pb-1 text-[10px] font-extrabold text-slate-400 tracking-wide">
                {t.navSectionSystem}
              </div>
            )}
            {pinnedItems.map((item) => {
              const active = activeModule === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelect(item.id)}
                  title={item.label}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-bold transition cursor-pointer ${
                    active
                      ? 'border border-sky-400/40 bg-sky-500/15 text-sky-200'
                      : 'border border-transparent text-slate-300 hover:border-slate-700/80 hover:bg-slate-900/60 hover:text-white'
                  } ${collapsed && !mobileOpen ? 'lg:justify-center lg:px-2' : ''}`}
                >
                  <span className={active ? 'text-sky-300' : 'text-slate-400'}>{item.icon}</span>
                  <span
                    className={`truncate whitespace-nowrap ${
                      collapsed && !mobileOpen ? 'lg:hidden' : ''
                    }`}
                  >
                    {item.label}
                  </span>
                </button>
              );
            })}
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
