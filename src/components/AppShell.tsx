'use client';

import React, { useState } from 'react';
import {
  Activity,
  Baby,
  BarChart3,
  Bell,
  CalendarClock,
  CheckCircle2,
  ClipboardPlus,
  CloudOff,
  FileBarChart2,
  Flag,
  Home,
  LayoutDashboard,
  LogOut,
  Map,
  Menu,
  Search,
  Settings,
  Shield,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import {
  AppNavView,
  Campaign,
  LanguageCode,
  UserAccount,
  UserRole,
} from '../types/qatra';
import { TRANSLATIONS } from '../i18n/translations';
import { BrandLogo } from './BrandLogo';
import { PWAInstallButton, UserAvatar } from './ui/CommonUI';

interface AppShellProps {
  currentUser: UserAccount;
  activeView: AppNavView;
  language: LanguageCode;
  isOnline: boolean;
  pendingSyncCount: number;
  pendingFollowUpsCount: number;
  unreadNotifications: number;
  activeCampaign?: Campaign;
  globalSearch: string;
  campaignDateFilter: string;
  onGlobalSearchChange: (val: string) => void;
  onCampaignDateFilterChange: (val: string) => void;
  onNavigate: (view: AppNavView) => void;
  onLogout: () => void;
  children: React.ReactNode;
}

interface NavItem {
  key: AppNavView;
  label: string;
  icon: React.ReactNode;
  badgeCount?: number;
}

export const AppShell: React.FC<AppShellProps> = ({
  currentUser,
  activeView,
  language,
  isOnline,
  pendingSyncCount,
  pendingFollowUpsCount,
  unreadNotifications,
  activeCampaign,
  globalSearch,
  campaignDateFilter,
  onGlobalSearchChange,
  onCampaignDateFilterChange,
  onNavigate,
  onLogout,
  children,
}) => {
  const t = TRANSLATIONS[language];
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);

  const getNavItemsForRole = (role: UserRole): NavItem[] => {
    if (role === 'worker') {
      return [
        { key: 'dashboard', label: t.nav.home, icon: <Home className="w-4 h-4" /> },
        { key: 'households', label: t.nav.households, icon: <LayoutDashboard className="w-4 h-4" /> },
        { key: 'visits', label: t.nav.visits, icon: <ClipboardPlus className="w-4 h-4" /> },
        { key: 'children', label: t.nav.children, icon: <Baby className="w-4 h-4" /> },
        {
          key: 'followups',
          label: t.nav.followups,
          icon: <CalendarClock className="w-4 h-4" />,
          badgeCount: pendingFollowUpsCount,
        },
        { key: 'reports', label: t.nav.reports, icon: <FileBarChart2 className="w-4 h-4" /> },
        {
          key: 'notifications',
          label: t.nav.notifications,
          icon: <Bell className="w-4 h-4" />,
          badgeCount: unreadNotifications,
        },
        { key: 'sync', label: t.nav.sync, icon: <Wifi className="w-4 h-4" /> },
        { key: 'settings', label: t.nav.settings, icon: <Settings className="w-4 h-4" /> },
      ];
    }

    if (role === 'admin') {
      return [
        { key: 'dashboard', label: t.nav.dashboard, icon: <LayoutDashboard className="w-4 h-4" /> },
        { key: 'admin-users', label: t.nav.users, icon: <Users className="w-4 h-4" /> },
        { key: 'admin-roles', label: t.nav.roles, icon: <Shield className="w-4 h-4" /> },
        { key: 'campaigns', label: t.nav.campaigns, icon: <Flag className="w-4 h-4" /> },
        { key: 'admin-areas', label: t.nav.areas, icon: <Map className="w-4 h-4" /> },
        { key: 'households', label: t.nav.households, icon: <Home className="w-4 h-4" /> },
        { key: 'visits', label: t.nav.visits, icon: <ClipboardPlus className="w-4 h-4" /> },
        { key: 'children', label: t.nav.children, icon: <Baby className="w-4 h-4" /> },
        {
          key: 'followups',
          label: t.nav.followups,
          icon: <CalendarClock className="w-4 h-4" />,
          badgeCount: pendingFollowUpsCount,
        },
        { key: 'admin-logs', label: t.nav.logs, icon: <Activity className="w-4 h-4" /> },
        { key: 'reports', label: t.nav.reports, icon: <FileBarChart2 className="w-4 h-4" /> },
        {
          key: 'notifications',
          label: t.nav.notifications,
          icon: <Bell className="w-4 h-4" />,
          badgeCount: unreadNotifications,
        },
        { key: 'sync', label: t.nav.sync, icon: <Wifi className="w-4 h-4" /> },
        { key: 'settings', label: t.nav.settings, icon: <Settings className="w-4 h-4" /> },
      ];
    }

    // Supervisor Navigation matching screenshot & full record visibility
    return [
      { key: 'dashboard', label: t.nav.dashboard, icon: <Home className="w-4 h-4" /> },
      { key: 'households', label: t.nav.households, icon: <LayoutDashboard className="w-4 h-4" /> },
      { key: 'visits', label: t.nav.visits, icon: <ClipboardPlus className="w-4 h-4" /> },
      { key: 'children', label: t.nav.children, icon: <Baby className="w-4 h-4" /> },
      {
        key: 'followups',
        label: t.nav.followups,
        icon: <CalendarClock className="w-4 h-4" />,
        badgeCount: pendingFollowUpsCount,
      },
      { key: 'team', label: t.nav.team, icon: <Users className="w-4 h-4" /> },
      { key: 'campaigns', label: t.nav.campaigns, icon: <Flag className="w-4 h-4" /> },
      { key: 'analytics', label: t.nav.analytics, icon: <BarChart3 className="w-4 h-4" /> },
      { key: 'reports', label: t.nav.reports, icon: <FileBarChart2 className="w-4 h-4" /> },
      {
        key: 'notifications',
        label: t.nav.notifications,
        icon: <Bell className="w-4 h-4" />,
        badgeCount: unreadNotifications,
      },
      { key: 'sync', label: t.nav.sync, icon: <Wifi className="w-4 h-4" /> },
      { key: 'settings', label: t.nav.settings, icon: <Settings className="w-4 h-4" /> },
    ];
  };

  const navItems = getNavItemsForRole(currentUser.role);

  const handleNav = (view: AppNavView) => {
    onNavigate(view);
    setMobileMoreOpen(false);
  };

  return (
    <div
      dir={language === 'ur' ? 'rtl' : 'ltr'}
      className="min-h-screen bg-[#F4F7FB] dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex"
    >
      {/* Deep Navy Desktop / Tablet Sidebar */}
      <aside
        className={`hidden md:flex flex-col bg-[#082B59] text-white shrink-0 transition-all duration-200 no-print sticky top-0 h-screen ${
          sidebarCollapsed ? 'w-[76px]' : 'w-[248px]'
        }`}
      >
        <div className="px-4 py-4 border-b border-white/10 flex items-center justify-between gap-2">
          {!sidebarCollapsed ? (
            <BrandLogo
              size="md"
              inverted
              showTagline
              tagline="Polio Campaign Management"
            />
          ) : (
            <div className="mx-auto">
              <BrandLogo size="sm" inverted />
            </div>
          )}
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-1">
          {navItems.map((item) => {
            const active = activeView === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => handleNav(item.key)}
                title={sidebarCollapsed ? item.label : undefined}
                className={`w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-[13px] font-medium transition-colors min-h-[40px] cursor-pointer ${
                  active
                    ? 'bg-[#1474F5] text-white font-semibold shadow-sm'
                    : 'text-blue-100/85 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className="shrink-0">{item.icon}</span>
                {!sidebarCollapsed && (
                  <span className="truncate flex-1 text-left">{item.label}</span>
                )}
                {!sidebarCollapsed && !!item.badgeCount && item.badgeCount > 0 && (
                  <span className="w-5 h-5 rounded-full bg-[#EF4444] text-white font-mono text-[11px] font-bold flex items-center justify-center tabular-nums shrink-0">
                    {item.badgeCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Bottom Current Campaign Card + Logout */}
        <div className="p-3 space-y-2 border-t border-white/10">
          {!sidebarCollapsed && (
            <button
              type="button"
              onClick={() => handleNav('campaigns')}
              className="w-full text-left rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 p-3.5 transition-colors cursor-pointer"
            >
              <p className="text-[11px] font-medium text-blue-200/80">
                Current Campaign
              </p>
              {activeCampaign ? (
                <>
                  <p className="mt-0.5 text-xs font-semibold text-white leading-snug line-clamp-2">
                    {activeCampaign.name}
                  </p>
                  <div className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-300">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>{activeCampaign.status}</span>
                  </div>
                </>
              ) : (
                <p className="mt-1 text-xs font-semibold text-blue-100/90">
                  No active campaigns
                </p>
              )}
            </button>
          )}

          {!sidebarCollapsed && !isOnline && (
            <button
              type="button"
              onClick={() => handleNav('sync')}
              className="w-full flex items-center justify-between gap-2 rounded-xl bg-amber-500/20 border border-amber-400/30 px-3 py-2 text-xs text-amber-100"
            >
              <span className="inline-flex items-center gap-1.5 font-medium">
                <CloudOff className="w-3.5 h-3.5" />
                <span>{t.status.offline}</span>
              </span>
              <span className="font-mono text-[11px] tabular-nums">
                {pendingSyncCount} queued
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-[13px] font-medium text-blue-100/90 hover:bg-white/10 hover:text-white transition-colors min-h-[40px] cursor-pointer"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {!sidebarCollapsed && <span>{t.nav.logout}</span>}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top White Navigation Bar */}
        <header className="sticky top-0 z-30 h-14 md:h-16 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs px-4 sm:px-6 flex items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="md:hidden">
              <BrandLogo size="sm" />
            </div>

            <button
              type="button"
              onClick={() => setSidebarCollapsed((p) => !p)}
              className="hidden md:flex p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="hidden md:flex items-center gap-3 flex-1 max-w-sm">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={globalSearch}
                  onChange={(e) => {
                    onGlobalSearchChange(e.target.value);
                    if (e.target.value.trim() && activeView === 'dashboard') {
                      onNavigate('households');
                    }
                  }}
                  placeholder="Search..."
                  className="w-full rounded-full border border-slate-200 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-950 pl-10 pr-4 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>
          </div>

          {/* Right Header Controls */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {/* Online/Offline Status */}
            <button
              type="button"
              onClick={() => handleNav('sync')}
              className={`hidden sm:inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold min-h-[36px] whitespace-nowrap ${
                isOnline
                  ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400'
                  : 'border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-400'
              }`}
              title="Open Offline Sync Queue"
            >
              {isOnline ? <Wifi className="w-3.5 h-3.5" /> : <CloudOff className="w-3.5 h-3.5" />}
              <span>{isOnline ? t.status.online : t.status.offline}</span>
            </button>

            <div className="hidden xl:block">
              <PWAInstallButton compact />
            </div>

            {/* Notifications Bell */}
            <button
              type="button"
              onClick={() => handleNav('notifications')}
              className="relative p-2 rounded-full text-slate-600 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[40px] min-w-[40px] flex items-center justify-center"
              aria-label="Notifications"
            >
              <Bell className="w-5 h-5" />
              {unreadNotifications > 0 && (
                <span className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-[#EF4444] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {unreadNotifications}
                </span>
              )}
            </button>

            {/* User Profile */}
            <button
              type="button"
              onClick={() => handleNav('settings')}
              className="flex items-center gap-2.5 rounded-xl pl-1.5 pr-2 py-1 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[40px]"
            >
              <UserAvatar src={currentUser.avatarUrl} name={currentUser.name} size="sm" />
              <div className="hidden sm:block text-left leading-tight">
                <p className="text-xs font-bold text-slate-900 dark:text-white whitespace-nowrap">
                  {currentUser.name}
                </p>
                <p className="text-[11px] text-slate-500 capitalize">
                  {currentUser.role === 'worker'
                    ? 'Field Worker'
                    : currentUser.role === 'supervisor'
                    ? 'Supervisor'
                    : 'Administrator'}
                </p>
              </div>
            </button>
          </div>
        </header>

        {/* Scrollable Workspace Body */}
        <main className="flex-1 p-4 sm:p-6 pb-20 md:pb-6 max-w-[1380px] w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-14 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md grid grid-cols-5 items-center no-print"
      >
        {[
          { key: 'dashboard' as AppNavView, label: t.nav.home, icon: <Home className="w-5 h-5" /> },
          { key: 'visits' as AppNavView, label: t.nav.visits, icon: <ClipboardPlus className="w-5 h-5" /> },
          { key: 'reports' as AppNavView, label: t.nav.reports, icon: <FileBarChart2 className="w-5 h-5" /> },
          {
            key: 'notifications' as AppNavView,
            label: t.nav.notifications,
            icon: <Bell className="w-5 h-5" />,
          },
        ].map((tab) => {
          const active = activeView === tab.key && !mobileMoreOpen;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => handleNav(tab.key)}
              className={`flex flex-col items-center justify-center h-full gap-0.5 text-[10px] font-semibold transition-colors ${
                active
                  ? 'text-[#1474F5] dark:text-blue-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {tab.icon}
              <span className="truncate max-w-[64px]">{tab.label}</span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => setMobileMoreOpen((p) => !p)}
          className={`flex flex-col items-center justify-center h-full gap-0.5 text-[10px] font-semibold transition-colors ${
            mobileMoreOpen
              ? 'text-[#1474F5] dark:text-blue-400'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <Menu className="w-5 h-5" />
          <span>{t.nav.more}</span>
        </button>
      </nav>

      {/* Mobile More Sheet */}
      {mobileMoreOpen && (
        <div className="md:hidden fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-end">
          <div className="w-full rounded-t-3xl bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 p-5 max-h-[80vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Workspace Navigation
              </h3>
              <button
                type="button"
                onClick={() => setMobileMoreOpen(false)}
                className="p-2 rounded-lg text-slate-500"
                aria-label="Close menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {navItems.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => handleNav(item.key)}
                  className={`flex items-center gap-2.5 rounded-xl border p-3 text-xs font-semibold min-h-[44px] ${
                    activeView === item.key
                      ? 'border-blue-700 bg-blue-50 dark:bg-blue-950/50 text-blue-800 dark:text-white'
                      : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {item.icon}
                  <span className="truncate">{item.label}</span>
                </button>
              ))}
              <button
                type="button"
                onClick={() => handleNav('sync')}
                className="flex items-center gap-2.5 rounded-xl border border-slate-200 dark:border-slate-800 p-3 text-xs font-semibold text-slate-700 dark:text-slate-200 min-h-[44px]"
              >
                <Wifi className="w-4 h-4" />
                <span>{t.nav.sync}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onLogout}
              className="w-full rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 py-3 text-xs font-semibold text-rose-700 dark:text-rose-300"
            >
              {t.nav.logout}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
