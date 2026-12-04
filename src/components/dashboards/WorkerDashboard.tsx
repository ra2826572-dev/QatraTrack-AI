'use client';

import React from 'react';
import {
  AlertTriangle,
  Baby,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  ClipboardPlus,
  Clock,
  FileBarChart2,
  Home,
  MapPin,
} from 'lucide-react';
import {
  AppNavView,
  Campaign,
  FieldVisit,
  FollowUpTask,
  Household,
  LanguageCode,
  UserAccount,
} from '../../types/qatra';
import { TRANSLATIONS } from '../../i18n/translations';
import { EmptyState, StatusLabel } from '../ui/CommonUI';

interface WorkerDashboardProps {
  currentUser: UserAccount;
  activeCampaign?: Campaign;
  households: Household[];
  visits: FieldVisit[];
  followUps: FollowUpTask[];
  language: LanguageCode;
  onNavigate: (view: AppNavView) => void;
  onQuickRecordVisit: (householdId?: string) => void;
  onOpenAddChild: () => void;
  onOpenScheduleFollowUp: () => void;
  onSelectHousehold: (household: Household) => void;
}

export const WorkerDashboard: React.FC<WorkerDashboardProps> = ({
  currentUser,
  activeCampaign,
  households,
  visits,
  followUps,
  language,
  onNavigate,
  onQuickRecordVisit,
  onOpenAddChild,
  onOpenScheduleFollowUp,
  onSelectHousehold,
}) => {
  const t = TRANSLATIONS[language];

  const myHouseholds = households.filter(
    (h) => h.assignedArea === currentUser.assignedArea || h.assignedWorkerId === currentUser.id
  );
  const completedCount = myHouseholds.filter((h) => h.visitStatus === 'Completed').length;
  const pendingCount = myHouseholds.filter((h) => h.visitStatus === 'Pending').length;
  const revisitCount = myHouseholds.filter(
    (h) =>
      h.visitStatus === 'Revisit Required' ||
      h.visitStatus === 'Locked Home' ||
      h.visitStatus === 'Refusal Logged'
  ).length;
  const todaysTarget = myHouseholds.length;
  const progressPct = todaysTarget > 0 ? Math.round((completedCount / todaysTarget) * 100) : 0;

  const myRecentVisits = visits.filter(
    (v) => v.workerId === currentUser.id || v.assignedArea === currentUser.assignedArea
  );
  const myPendingFollowUps = followUps.filter(
    (f) => f.status !== 'Completed' && f.assignedArea === currentUser.assignedArea
  );

  // SVG progress circle metrics
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (Math.min(progressPct, 100) / 100) * circumference;

  return (
    <div className="space-y-6">
      {/* Compact Worker Banner / Assigned Area Context */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-blue-700 dark:text-blue-400">
              <MapPin className="w-3.5 h-3.5 shrink-0" />
              <span>My Assigned Area</span>
              <span aria-hidden="true">·</span>
              <span>{activeCampaign ? activeCampaign.name : 'No active campaigns'}</span>
            </div>
            <h1 className="mt-1.5 font-display text-xl sm:text-2xl font-bold text-[#0F2744] dark:text-white">
              {currentUser.assignedArea || 'Unassigned Sector'}
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              {myHouseholds.length} assigned households · {completedCount} verified completed today
            </p>
          </div>

          {/* Today's Campaign Progress Ring */}
          <div className="flex items-center gap-4 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/60 px-4 py-3">
            <div className="relative w-20 h-20 shrink-0">
              <svg className="w-20 h-20 -rotate-90" viewBox="0 0 96 96">
                <circle
                  cx="48"
                  cy="48"
                  r={radius}
                  stroke="currentColor"
                  strokeWidth="8"
                  fill="none"
                  className="text-blue-200/70 dark:text-slate-800"
                />
                <circle
                  cx="48"
                  cy="48"
                  r={radius}
                  stroke="currentColor"
                  strokeWidth="8"
                  fill="none"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                  strokeLinecap="round"
                  className="text-blue-700 dark:text-blue-400 transition-all duration-300"
                />
              </svg>
              <div className="absolute inset-0 flex items-center justify-center">
                <span className="font-display text-base font-bold text-[#0F2744] dark:text-white tabular-nums">
                  {progressPct}%
                </span>
              </div>
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#0F2744] dark:text-white">
                Today&apos;s Campaign Progress
              </p>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                {completedCount} of {todaysTarget} households covered
              </p>
              <button
                type="button"
                onClick={() => onNavigate('households')}
                className="mt-1.5 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
              >
                <span>Open area register</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 4 Statistics Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => onNavigate('visits')}
          className="rounded-2xl bg-[#147CEB] hover:bg-[#106ED4] text-white p-4 sm:p-5 text-left transition-colors shadow-xs cursor-pointer"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <Home className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-blue-100 truncate">
                {t.workerStats.todaysVisits}
              </p>
              <p className="font-display text-2xl sm:text-3xl font-bold tabular-nums">
                {myRecentVisits.length + completedCount}
              </p>
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('households')}
          className="rounded-2xl bg-[#0EA874] hover:bg-[#0B9465] text-white p-4 sm:p-5 text-left transition-colors shadow-xs cursor-pointer"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-emerald-100 truncate">
                {t.workerStats.completedVisits}
              </p>
              <p className="font-display text-2xl sm:text-3xl font-bold tabular-nums">
                {completedCount}
              </p>
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('households')}
          className="rounded-2xl bg-[#704FE8] hover:bg-[#6140DA] text-white p-4 sm:p-5 text-left transition-colors shadow-xs cursor-pointer"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-violet-100 truncate">
                {t.workerStats.pendingVisits}
              </p>
              <p className="font-display text-2xl sm:text-3xl font-bold tabular-nums">
                {pendingCount}
              </p>
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('followups')}
          className="rounded-2xl bg-[#F78F1E] hover:bg-[#E27E11] text-white p-4 sm:p-5 text-left transition-colors shadow-xs cursor-pointer"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-amber-100 truncate">
                {t.workerStats.revisitRequired}
              </p>
              <p className="font-display text-2xl sm:text-3xl font-bold tabular-nums">
                {revisitCount}
              </p>
            </div>
          </div>
        </button>
      </section>

      {/* Quick Action Buttons */}
      <section aria-label="Quick Actions">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
            Field Quick Actions
          </h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => onQuickRecordVisit()}
            className="flex items-center gap-3 rounded-xl bg-[#0F2744] hover:bg-blue-900 text-white p-4 text-left transition-colors min-h-[56px] cursor-pointer"
          >
            <div className="w-10 h-10 rounded-lg bg-blue-700/60 flex items-center justify-center shrink-0">
              <ClipboardPlus className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold truncate">{t.actions.recordNewVisit}</p>
              <p className="text-xs text-blue-100/80 truncate">Log household dose status</p>
            </div>
          </button>

          <button
            type="button"
            onClick={onOpenAddChild}
            className="flex items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-blue-300 dark:hover:border-blue-700 p-4 text-left transition-colors min-h-[56px] cursor-pointer"
          >
            <div className="w-10 h-10 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 flex items-center justify-center shrink-0">
              <Baby className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                {t.actions.addChildRecord}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Register eligible child (&lt;5 yrs)
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={onOpenScheduleFollowUp}
            className="flex items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-blue-300 dark:hover:border-blue-700 p-4 text-left transition-colors min-h-[56px] cursor-pointer"
          >
            <div className="w-10 h-10 rounded-lg bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
              <CalendarClock className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                {t.actions.scheduleFollowUp}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Set revisit date &amp; reason
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('reports')}
            className="flex items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-blue-300 dark:hover:border-blue-700 p-4 text-left transition-colors min-h-[56px] cursor-pointer"
          >
            <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0">
              <FileBarChart2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                {t.actions.viewMyReports}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Daily summary &amp; print view
              </p>
            </div>
          </button>
        </div>
      </section>

      {/* Two-Column Main Lists: Pending Follow-ups & Recent Household Visits */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Pending Follow-ups */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Pending Follow-ups
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Priority revisits in {currentUser.assignedArea}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('followups')}
              className="text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap"
            >
              View all ({myPendingFollowUps.length})
            </button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {myPendingFollowUps.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  icon={<CalendarClock className="w-5 h-5" />}
                  title="No records found"
                  description="No pending follow-ups are scheduled right now."
                  actionLabel={t.actions.scheduleFollowUp}
                  onAction={onOpenScheduleFollowUp}
                />
              </div>
            ) : (
              myPendingFollowUps.slice(0, 4).map((fu) => (
                <div
                  key={fu.id}
                  className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                      <span className="font-mono text-xs text-blue-700 dark:text-blue-400">
                        {fu.householdCode}
                      </span>
                      <span className="truncate">{fu.headOfHousehold}</span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                      {fu.reason} · Due {fu.dueDate}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <StatusLabel status={fu.status} />
                    <button
                      type="button"
                      onClick={() => onQuickRecordVisit(fu.householdId)}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-blue-50 dark:hover:bg-slate-800 min-h-[36px] whitespace-nowrap"
                    >
                      Visit
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Recent Household Visits */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Recent Household Visits
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Latest digital register entries
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('households')}
              className="text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap"
            >
              All households
            </button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {myHouseholds.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  icon={<Home className="w-5 h-5" />}
                  title="No records found"
                  description="Add households in your sector to start recording visits."
                  actionLabel="Open Households"
                  onAction={() => onNavigate('households')}
                />
              </div>
            ) : (
              myHouseholds.slice(0, 4).map((hh) => (
                <button
                  key={hh.id}
                  type="button"
                  onClick={() => onSelectHousehold(hh)}
                  className="w-full text-left px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                      <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                        {hh.householdCode}
                      </span>
                      <span className="truncate">{hh.headOfHousehold}</span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                      {hh.address} · <span className="tabular-nums">{hh.eligibleChildrenCount}</span> eligible children
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <StatusLabel status={hh.visitStatus} />
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      </section>
    </div>
  );
};
