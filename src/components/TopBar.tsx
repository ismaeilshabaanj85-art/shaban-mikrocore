import React, { useState } from 'react';
import {
  Archive,
  Globe,
  LogOut,
  Menu,
  Moon,
  Radio,
  Router,
  Shield,
  Sun,
  X,
} from 'lucide-react';
import {
  AppMode,
  AppTheme,
  Language,
  RouterProfile,
  SessionUser,
} from '../types/mikrocore';
import { useT } from '../i18n/translations';
import { APP_VERSION } from '../engine/enterpriseToolsEngine';
import { PWAInstallButton } from './PWAStatus';
import { BrandLogo } from './BrandLogo';

interface TopBarProps {
  lang: Language;
  onToggleLang: () => void;
  theme: AppTheme;
  onToggleTheme: () => void;
  mode: AppMode;
  onChangeMode: (mode: AppMode) => void;
  activeRouter: RouterProfile;
  user: SessionUser;
  mobileMenuOpen: boolean;
  onToggleMobileMenu: () => void;
  onOpenVault: () => void;
  onOpenAdmin: () => void;
  onLogout: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  lang,
  onToggleLang,
  theme,
  onToggleTheme,
  mode,
  onChangeMode,
  activeRouter,
  user,
  mobileMenuOpen,
  onToggleMobileMenu,
  onOpenVault,
  onOpenAdmin,
  onLogout,
}) => {
  const t = useT(lang);
  const [logoTaps, setLogoTaps] = useState(0);

  const handleLogoTap = () => {
    const next = logoTaps + 1;
    if (next >= 5) {
      setLogoTaps(0);
      if (user.role === 'superadmin') {
        onOpenAdmin();
      }
    } else {
      setLogoTaps(next);
    }
  };

  const isConnectedLive = mode === 'live' && activeRouter.status === 'connected';
  const statusLabel =
    mode === 'sandbox'
      ? t.statusSandbox
      : isConnectedLive
      ? t.statusConnected
      : t.statusDisconnected;

  return (
    <header className="no-print sticky top-0 z-40 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-950/95 backdrop-blur-xl shadow-sm">
      <div className="flex items-center justify-between gap-2 sm:gap-3 px-4 sm:px-6 py-2.5">
        {/* Zone 1: Mobile Hamburger Drawer Toggle + Brand + Developer Badge */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={onToggleMobileMenu}
            aria-label={lang === 'ar' ? 'فتح القائمة الجانبية' : 'Toggle navigation menu'}
            aria-expanded={mobileMenuOpen}
            className="lg:hidden flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 text-sky-700 dark:text-sky-300 transition hover:border-sky-400/50 hover:bg-sky-500/10 cursor-pointer"
          >
            {mobileMenuOpen ? <X className="h-4 w-4 sm:h-5 sm:w-5" /> : <Menu className="h-4 w-4 sm:h-5 sm:w-5" />}
          </button>

          <button
            type="button"
            onClick={handleLogoTap}
            className="flex items-center gap-2.5 text-start cursor-pointer group min-w-0"
            title="Shaban MikroCore"
          >
            <span className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 shadow-sm transition group-hover:border-sky-400/60">
              <BrandLogo className="h-5 w-5 sm:h-6 sm:w-6" />
            </span>
            <span
              dir="ltr"
              className="truncate text-xs sm:text-base font-extrabold tracking-tight text-slate-900 dark:text-white"
            >
              Shaban MikroCore
            </span>
          </button>

          <span
            dir="ltr"
            className="inline-flex items-center rounded-md border border-emerald-500/35 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-700 dark:text-emerald-300 tabular-nums whitespace-nowrap shrink-0"
          >
            {APP_VERSION}
          </span>

          <span className="hidden md:inline-flex items-center rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-sky-700 dark:text-sky-300 whitespace-nowrap shrink-0">
            {t.developedBy}
          </span>
        </div>

        {/* Zone 2: Live Router Status & Mode Switcher */}
        <div className="hidden lg:flex items-center gap-3">
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 px-3 py-1.5 text-xs whitespace-nowrap shrink-0">
            <Router
              className={`h-3.5 w-3.5 ${
                mode === 'sandbox'
                  ? 'text-sky-600 dark:text-sky-400'
                  : isConnectedLive
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-amber-600 dark:text-amber-400'
              }`}
            />
            <span className="relative flex h-2 w-2 shrink-0">
              {isConnectedLive && (
                <span className="vpn-radar-ring absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              )}
              <span
                className={`relative inline-flex h-2 w-2 rounded-full ${
                  mode === 'sandbox'
                    ? 'bg-sky-500'
                    : isConnectedLive
                    ? 'bg-emerald-500'
                    : 'bg-amber-500'
                }`}
              />
            </span>
            <span
              className={`font-bold ${
                mode === 'sandbox'
                  ? 'text-sky-700 dark:text-sky-300'
                  : isConnectedLive
                  ? 'text-emerald-700 dark:text-emerald-300'
                  : 'text-amber-700 dark:text-amber-300'
              }`}
            >
              {statusLabel}
            </span>
            <span className="text-slate-400 dark:text-slate-600">·</span>
            <span className="font-mono text-slate-800 dark:text-slate-200 tabular-nums" dir="ltr">
              {activeRouter.host}
            </span>
            <span className="text-slate-400 dark:text-slate-600">·</span>
            <span className="text-slate-600 dark:text-slate-400 truncate max-w-[140px]">
              {activeRouter.model}
            </span>
          </div>

          <div
            role="group"
            aria-label="Operating Mode"
            className="flex items-center rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 p-1"
          >
            <button
              type="button"
              onClick={() => onChangeMode('sandbox')}
              className={`rounded-lg px-3 py-1 text-xs font-bold transition whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'sandbox'
                  ? 'bg-sky-600 text-white dark:bg-sky-400 dark:text-slate-950 shadow-sm'
                  : 'text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              {t.modeSandbox}
            </button>
            <button
              type="button"
              onClick={() => onChangeMode('live')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-bold transition whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'live'
                  ? 'bg-emerald-600 text-white dark:bg-emerald-400 dark:text-slate-950 shadow-sm'
                  : 'text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              <Radio className="h-3 w-3" />
              <span>{t.modeLive}</span>
            </button>
          </div>
        </div>

        {/* Zone 3: Quick Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onChangeMode(mode === 'sandbox' ? 'live' : 'sandbox')}
            className="lg:hidden rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 px-2 py-1.5 text-[10px] font-bold text-sky-700 dark:text-sky-300 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {mode === 'sandbox' ? 'Sandbox' : 'Live'}
          </button>

          <button
            type="button"
            onClick={onOpenVault}
            aria-label={t.backupVault}
            className="flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-2.5 sm:px-3 py-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300 transition hover:bg-emerald-500/20 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Archive className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-300" />
            <span className="hidden md:inline">{t.backupVault}</span>
          </button>

          <button
            type="button"
            onClick={onToggleLang}
            className="flex items-center gap-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 px-2.5 py-1.5 text-xs font-bold text-sky-700 dark:text-sky-200 transition hover:border-sky-400/50 cursor-pointer whitespace-nowrap shrink-0"
            aria-label="Toggle Language"
          >
            <Globe className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
            <span>{lang === 'ar' ? 'EN' : 'AR'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            data-testid="theme-toggle-btn"
            title={theme === 'dark' ? t.themeLight : t.themeDark}
            aria-label={theme === 'dark' ? t.themeLight : t.themeDark}
            className={`flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
              theme === 'light'
                ? 'border-amber-400/70 bg-amber-100 text-amber-900 hover:bg-amber-200'
                : 'border-slate-700 bg-slate-900 text-amber-200 hover:border-amber-400/50'
            }`}
          >
            {theme === 'dark' ? (
              <Sun className="h-3.5 w-3.5 text-amber-300" />
            ) : (
              <Moon className="h-3.5 w-3.5 text-slate-800" />
            )}
            <span className="hidden xl:inline">{theme === 'dark' ? '☀️' : '🌙'}</span>
          </button>

          <PWAInstallButton lang={lang} />

          {user.role === 'superadmin' && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="hidden sm:flex items-center gap-1 rounded-xl border border-amber-500/45 bg-amber-500/12 px-2.5 py-1.5 text-xs font-bold text-amber-700 dark:text-amber-200 hover:bg-amber-500/22 cursor-pointer whitespace-nowrap shrink-0"
              title={t.navAdmin}
              aria-label={t.navAdmin}
            >
              <Shield className="h-3.5 w-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={onLogout}
            className="flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 transition hover:border-rose-500/50 hover:text-rose-600 dark:hover:text-rose-200 cursor-pointer whitespace-nowrap shrink-0"
            title={t.logout}
            aria-label={t.logout}
          >
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </header>
  );
};
