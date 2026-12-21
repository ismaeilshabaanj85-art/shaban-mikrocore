import React from 'react';
import { Activity, Cable, Eye, Lock, Router, Server, Ticket } from 'lucide-react';
import { Language, ModuleId, SessionUser } from '../types/mikrocore';
import { getModuleAccessLevel, getModuleGroupAccessLevel } from '../utils/rbac';
import type { SidebarNavigationTarget } from './SidebarNav';

interface BottomQuickNavProps {
  lang: Language;
  activeModule: ModuleId;
  user: SessionUser;
  onSelectTarget: (target: SidebarNavigationTarget) => void;
}

const MIKROTIK_QUICK_MODULES: ReadonlySet<ModuleId> = new Set([
  'mikrotik_workspace',
  'tower_map',
  'mikrotik_lab',
  'wizard',
  'pcc_security',
  'ismaeil_lb',
  'speedtest',
  'troubleshooter',
  'portal',
  'vault',
  'calculator',
  'sandbox',
  'public_ip',
  'starlink_quota',
  'quota_guard',
  'loop_protect',
  'maintenance_mode',
]);

const RADIUS_QUICK_MODULES: ReadonlySet<ModuleId> = new Set([
  'radius_setup',
  'radius_profiles',
  'radius_vouchers',
  'radius_pppoe',
  'radius_resellers',
  'radius_reports',
  'radius_branches',
  'finance',
  'towers',
]);

export const BottomQuickNav: React.FC<BottomQuickNavProps> = ({
  lang,
  activeModule,
  user,
  onSelectTarget,
}) => {
  const isAr = lang === 'ar';
  const mikrotikLevel = getModuleGroupAccessLevel(user, 'mikrotik');
  const radiusLevel = getModuleGroupAccessLevel(user, 'radius');
  const ftthLevel = getModuleGroupAccessLevel(user, 'ftth');
  const connLevel = getModuleAccessLevel(user, 'connection');

  const items: Array<{
    key: string;
    labelAr: string;
    labelEn: string;
    icon: React.ReactNode;
    active: boolean;
    accessLevel: 'full' | 'view_only' | 'locked';
    target: SidebarNavigationTarget;
  }> = [
    {
      key: 'home',
      labelAr: 'الرئيسية',
      labelEn: 'Home',
      icon: <Activity className="h-4 w-4" />,
      active:
        activeModule === 'noc' ||
        activeModule === 'topology' ||
        activeModule === 'daily_report',
      accessLevel: mikrotikLevel,
      target: { moduleId: 'noc', nocTab: 'overview' },
    },
    {
      key: 'mikrotik',
      labelAr: 'MikroTik',
      labelEn: 'MikroTik',
      icon: <Router className="h-4 w-4" />,
      active: MIKROTIK_QUICK_MODULES.has(activeModule),
      accessLevel: mikrotikLevel,
      target: { moduleId: 'mikrotik_workspace', mikrotikTab: 'subscribers' },
    },
    {
      key: 'radius',
      labelAr: 'الراديوس',
      labelEn: 'RADIUS',
      icon: <Ticket className="h-4 w-4" />,
      active: RADIUS_QUICK_MODULES.has(activeModule),
      accessLevel: radiusLevel,
      target: { moduleId: 'radius_setup' },
    },
    {
      key: 'ftth',
      labelAr: 'الألياف الضوئية',
      labelEn: 'FTTH',
      icon: <Cable className="h-4 w-4" />,
      active: activeModule === 'ftth_core',
      accessLevel: ftthLevel,
      target: { moduleId: 'ftth_core', ftthTab: 'olt_connect' },
    },
    {
      key: 'vpn',
      labelAr: 'الربط والـ VPN',
      labelEn: 'VPN & Cloud',
      icon: <Server className="h-4 w-4" />,
      active: activeModule === 'connection' || activeModule === 'vpn_l2tp',
      accessLevel: connLevel,
      target: { moduleId: 'connection', connectivityTab: 'cloud_agent' },
    },
  ];

  return (
    <nav
      data-testid="bottom-quick-nav"
      aria-label={isAr ? 'الوصول السريع' : 'Quick Navigation'}
      className="no-print fixed bottom-0 inset-x-0 z-30 border-t border-slate-200/90 bg-white/95 backdrop-blur-md shadow-[0_-6px_24px_rgba(15,23,42,0.08)] dark:border-slate-800 dark:bg-slate-950/95"
    >
      <div className="mx-auto grid max-w-4xl grid-cols-5 gap-1 px-2 py-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))]">
        {items.map((item) => {
          const isLocked = item.accessLevel === 'locked';
          const isViewOnly = item.accessLevel === 'view_only';
          return (
            <button
              key={item.key}
              type="button"
              data-testid={`bottom-nav-${item.key}`}
              aria-current={item.active ? 'page' : undefined}
              onClick={() => onSelectTarget(item.target)}
              className={`relative flex flex-col items-center justify-center gap-0.5 rounded-xl px-1.5 py-1.5 min-h-[48px] text-[10px] sm:text-[11px] font-bold transition cursor-pointer ${
                item.active
                  ? 'bg-sky-50 text-sky-700 border border-sky-200 shadow-xs dark:bg-cyan-500/15 dark:text-cyan-300 dark:border-cyan-400/40'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-900 dark:hover:text-slate-200 border border-transparent'
              } ${isLocked ? 'opacity-65' : ''}`}
            >
              <span className="relative inline-flex items-center justify-center">
                {item.icon}
                {isLocked && (
                  <Lock className="h-2.5 w-2.5 text-rose-500 absolute -top-1 -end-2" />
                )}
                {isViewOnly && (
                  <Eye className="h-2.5 w-2.5 text-amber-500 absolute -top-1 -end-2" />
                )}
              </span>
              <span className="truncate max-w-full leading-tight">
                {isAr ? item.labelAr : item.labelEn}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
