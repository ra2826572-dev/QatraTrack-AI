'use client';

import React from 'react';
import {
  Activity,
  Baby,
  CalendarClock,
  ClipboardPlus,
  Flag,
  Home,
  Map,
  Shield,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  AppNavView,
  AreaSector,
  Campaign,
  ChildRecord,
  FieldVisit,
  FollowUpTask,
  Household,
  SystemActivityLog,
  UserAccount,
} from '../../types/qatra';
import { EmptyState, KpiCard, StatusLabel, UserAvatar } from '../ui/CommonUI';

interface AdminDashboardProps {
  users: UserAccount[];
  campaigns: Campaign[];
  areas: AreaSector[];
  households: Household[];
  visits: FieldVisit[];
  childrenRecords: ChildRecord[];
  followUps: FollowUpTask[];
  logs: SystemActivityLog[];
  onNavigate: (view: AppNavView) => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  users,
  campaigns,
  areas,
  households,
  visits,
  childrenRecords,
  followUps,
  logs,
  onNavigate,
}) => {
  const activeWorkers = users.filter((u) => u.role === 'worker' && u.status === 'Active').length;
  const supervisors = users.filter((u) => u.role === 'supervisor').length;
  const activeCampaigns = campaigns.filter((c) => c.status === 'Active').length;
  const pendingFollowUps = followUps.filter((f) => f.status !== 'Completed').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-blue-700 dark:text-blue-400">
            Provincial Program Governance
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold text-[#0F2744] dark:text-white">
            Administration Console
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('admin-users')}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            Manage Users
          </button>
          <button
            type="button"
            onClick={() => onNavigate('campaigns')}
            className="rounded-lg bg-[#0F2744] hover:bg-blue-900 text-white px-3.5 py-2 text-xs font-semibold whitespace-nowrap"
          >
            Manage Campaigns
          </button>
        </div>
      </div>

      {/* 4 Admin KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Total Users"
          value={users.length}
          subtitle={`${activeWorkers} active workers · ${supervisors} supervisors`}
          icon={<Users className="w-5 h-5" />}
          accentTone="navy"
          onClick={() => onNavigate('admin-users')}
        />
        <KpiCard
          label="Field Visits"
          value={visits.length}
          subtitle={`${households.length} registered households`}
          icon={<ClipboardPlus className="w-5 h-5" />}
          accentTone="emerald"
          onClick={() => onNavigate('visits')}
        />
        <KpiCard
          label="Child Records"
          value={childrenRecords.length}
          subtitle="Under-5 verified entries"
          icon={<Baby className="w-5 h-5" />}
          accentTone="blue"
          onClick={() => onNavigate('children')}
        />
        <KpiCard
          label="Follow-ups"
          value={followUps.length}
          subtitle={
            pendingFollowUps > 0
              ? `${pendingFollowUps} pending revisits`
              : `${activeCampaigns} active campaigns`
          }
          icon={<CalendarClock className="w-5 h-5" />}
          accentTone="amber"
          onClick={() => onNavigate('followups')}
        />
      </section>

      {/* Admin Governance & Field Operations Modules Grid */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {[
          {
            title: 'Households Registry',
            desc: 'Inspect all registered households, assigned workers, and vaccination coverage.',
            meta: `${households.length} households`,
            icon: <Home className="w-5 h-5" />,
            view: 'households' as AppNavView,
          },
          {
            title: 'Field Visits',
            desc: 'Review every recorded field visit, observed dose counts, and sync status.',
            meta: `${visits.length} visits`,
            icon: <ClipboardPlus className="w-5 h-5" />,
            view: 'visits' as AppNavView,
          },
          {
            title: 'Child Records',
            desc: 'Inspect all registered children under 59 months and finger-mark verification.',
            meta: `${childrenRecords.length} children`,
            icon: <Baby className="w-5 h-5" />,
            view: 'children' as AppNavView,
          },
          {
            title: 'Follow-ups Queue',
            desc: 'Monitor due today, overdue, and completed household revisit tasks.',
            meta: `${followUps.length} tasks`,
            icon: <CalendarClock className="w-5 h-5" />,
            view: 'followups' as AppNavView,
          },
          {
            title: 'User Management',
            desc: 'Provision worker, supervisor, and admin accounts and update assignments.',
            meta: `${users.length} accounts`,
            icon: <Users className="w-5 h-5" />,
            view: 'admin-users' as AppNavView,
          },
          {
            title: 'Role & Permission Management',
            desc: 'Review and toggle capability scopes across Worker, Supervisor, and Admin roles.',
            meta: '3 role tiers',
            icon: <Shield className="w-5 h-5" />,
            view: 'admin-roles' as AppNavView,
          },
          {
            title: 'Campaign Management',
            desc: 'Launch NID, SNID, or mop-up rounds and monitor target household thresholds.',
            meta: `${campaigns.length} rounds`,
            icon: <Flag className="w-5 h-5" />,
            view: 'campaigns' as AppNavView,
          },
          {
            title: 'Area Management',
            desc: 'Define Union Council sectors, supervisor boundaries, and worker allocations.',
            meta: `${areas.length} active sectors`,
            icon: <Map className="w-5 h-5" />,
            view: 'admin-areas' as AppNavView,
          },
          {
            title: 'System Activity Logs',
            desc: 'Inspect timestamped actions across campaign edits, visits, and access changes.',
            meta: `${logs.length} recent events`,
            icon: <Activity className="w-5 h-5" />,
            view: 'admin-logs' as AppNavView,
          },
        ].map((card) => (
          <button
            key={card.title}
            type="button"
            onClick={() => onNavigate(card.view)}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 text-left hover:border-blue-300 dark:hover:border-blue-700 transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="w-10 h-10 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 flex items-center justify-center">
                {card.icon}
              </div>
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                {card.meta}
              </span>
            </div>
            <h2 className="mt-4 font-display text-base font-bold text-slate-900 dark:text-white">
              {card.title}
            </h2>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              {card.desc}
            </p>
          </button>
        ))}
      </section>

      {/* Recent Users & Recent System Activity Logs */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Directory Snapshot
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('admin-users')}
              className="text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline"
            >
              Open directory
            </button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {users.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  icon={<Users className="w-5 h-5" />}
                  title="No records found"
                  description="Add authorized workers and supervisors in User Management."
                  actionLabel="Add User"
                  onAction={() => onNavigate('admin-users')}
                />
              </div>
            ) : (
              users.slice(0, 5).map((u) => (
                <div key={u.id} className="px-5 py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <UserAvatar src={u.avatarUrl} name={u.name} size="sm" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {u.name}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {u.role.toUpperCase()} · {u.assignedArea}
                      </p>
                    </div>
                  </div>
                  <StatusLabel status={u.status} />
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              System Activity Logs
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('admin-logs')}
              className="text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline"
            >
              Full audit log
            </button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {logs.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  icon={<Activity className="w-5 h-5" />}
                  title="No records found"
                  description="System audit entries will appear as records are created."
                />
              </div>
            ) : (
              logs.slice(0, 5).map((log) => (
                <div key={log.id} className="px-5 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                      {log.action} ({log.target})
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {log.actorName} · <span className="font-mono">{log.timestamp}</span>
                    </p>
                  </div>
                  <StatusLabel status={log.outcome} />
                </div>
              ))
            )}
          </div>
        </div>
      </section>
    </div>
  );
};
