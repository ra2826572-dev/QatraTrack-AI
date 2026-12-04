'use client';

import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  BarChart3,
  Calendar,
  CheckCircle2,
  Clock,
  Home,
  MapPin,
  Plus,
  ShieldCheck,
  Syringe,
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
  NotificationItem,
  SystemActivityLog,
  UserAccount,
} from '../../types/qatra';
import { EmptyState, UserAvatar } from '../ui/CommonUI';

interface SupervisorDashboardProps {
  currentUser: UserAccount;
  users: UserAccount[];
  households: Household[];
  childrenRecords: ChildRecord[];
  visits: FieldVisit[];
  campaigns: Campaign[];
  areas: AreaSector[];
  followUps: FollowUpTask[];
  notifications: NotificationItem[];
  logs: SystemActivityLog[];
  campaignDateFilter: string;
  onCampaignDateFilterChange: (val: string) => void;
  onNavigate: (view: AppNavView) => void;
}

export const SupervisorDashboard: React.FC<SupervisorDashboardProps> = ({
  currentUser,
  users,
  households,
  childrenRecords,
  visits,
  campaigns,
  areas,
  followUps,
  logs,
  campaignDateFilter,
  onCampaignDateFilterChange,
  onNavigate,
}) => {
  const [selectedSectorId, setSelectedSectorId] = useState<string | null>(null);
  const selectedSector = useMemo(
    () => areas.find((a) => a.id === selectedSectorId) || areas[0] || null,
    [areas, selectedSectorId]
  );

  const workers = users.filter((u) => u.role === 'worker');
  const activeCampaign = campaigns.find((c) => c.status === 'Active') || campaigns[0];

  const totalAssigned =
    areas.length > 0
      ? areas.reduce((acc, a) => acc + a.totalHouseholds, 0)
      : households.length;
  const totalVisited =
    areas.length > 0
      ? areas.reduce((acc, a) => acc + a.visitedHouseholds, 0)
      : households.filter((h) => h.visitStatus === 'Completed').length;
  const totalPending =
    areas.length > 0
      ? areas.reduce((acc, a) => acc + a.pendingHouseholds, 0)
      : households.filter((h) => h.visitStatus === 'Pending').length;

  const campaignProgressPct =
    totalAssigned > 0 ? Math.round((totalVisited / totalAssigned) * 100) : 0;

  const childrenVaccinatedCount =
    visits.reduce((acc, v) => acc + v.vaccinatedChildrenCount, 0) +
    childrenRecords.filter((c) => c.vaccinationStatus === 'Vaccinated').length;

  const totalEligibleChildren =
    visits.reduce((acc, v) => acc + v.eligibleChildrenCount, 0) +
    childrenRecords.length;

  const childrenCoveragePct =
    totalEligibleChildren > 0
      ? Math.min(100, Math.round((childrenVaccinatedCount / totalEligibleChildren) * 100))
      : 0;

  // Real worker performance derived from logged visits and assigned households
  const teamPerformers = useMemo(() => {
    return workers.slice(0, 4).map((w) => {
      const assigned = households.filter((h) => h.assignedWorkerId === w.id).length;
      const completed = households.filter(
        (h) => h.assignedWorkerId === w.id && h.visitStatus === 'Completed'
      ).length;
      const loggedByWorker = visits.filter((v) => v.workerId === w.id).length;
      const denominator = Math.max(assigned, loggedByWorker);
      const numerator = Math.max(completed, loggedByWorker);
      const rate = denominator > 0 ? Math.min(100, Math.round((numerator / denominator) * 100)) : 0;
      return {
        worker: w,
        rate,
      };
    });
  }, [workers, households, visits]);

  // Donut progress ring math
  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  const dashOffset =
    circumference - (Math.min(campaignProgressPct, 100) / 100) * circumference;

  const pinOffsets = [
    { x: '68%', y: '24%', pinColor: '#0F4C5C' },
    { x: '34%', y: '58%', pinColor: '#0EA874' },
    { x: '56%', y: '62%', pinColor: '#F78F1E' },
    { x: '82%', y: '72%', pinColor: '#4F46E5' },
  ];

  const mapPins = areas.slice(0, 4).map((sector, idx) => ({
    sector,
    ...pinOffsets[idx % pinOffsets.length],
  }));

  const recentFeed = useMemo(() => {
    if (logs.length > 0) {
      return logs.slice(0, 4).map((l) => ({
        id: l.id,
        title: `${l.actorName}: ${l.action} (${l.target})`,
        time: l.timestamp,
      }));
    }
    return visits.slice(0, 4).map((v) => ({
      id: v.id,
      title: `${v.workerName} logged ${v.householdCode} (${v.verifiedStatus})`,
      time: v.visitDate,
    }));
  }, [logs, visits]);

  return (
    <div className="space-y-5">
      {/* Greeting & Date Picker Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-[26px] font-bold tracking-tight text-slate-900 dark:text-white">
            Welcome, {currentUser.name}!
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            {activeCampaign
              ? `Active Campaign: ${activeCampaign.name}`
              : 'No active campaigns — create a campaign or add records to get started'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('campaigns')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#082B59] hover:bg-blue-900 text-white px-3.5 py-2 text-xs font-semibold min-h-[38px] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Campaign</span>
          </button>

          <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 shadow-2xs min-h-[38px]">
            <Calendar className="w-4 h-4 text-slate-500 shrink-0" />
            <select
              value={campaignDateFilter}
              onChange={(e) => onCampaignDateFilterChange(e.target.value)}
              aria-label="Select campaign date"
              className="bg-transparent text-xs font-semibold text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer"
            >
              <option value="all">All Dates</option>
              <option value="2026-12-02">Today (02 Dec 2026)</option>
            </select>
          </div>
        </div>
      </div>

      {/* 4 Vibrant Colored KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('team')}
          className="rounded-2xl bg-[#147CEB] hover:bg-[#106ED4] text-white p-5 text-left transition-colors shadow-xs cursor-pointer"
        >
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <Users className="w-7 h-7 text-white" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-blue-100 truncate">Total Workers</p>
              <p className="font-display text-3xl font-bold leading-tight tabular-nums">
                {workers.length}
              </p>
              <p className="mt-0.5 text-[11px] font-medium text-blue-100 tabular-nums">
                {workers.filter((w) => w.status === 'Active').length} active today
              </p>
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('households')}
          className="rounded-2xl bg-[#0EA874] hover:bg-[#0B9465] text-white p-5 text-left transition-colors shadow-xs cursor-pointer"
        >
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <Home className="w-7 h-7 text-white" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-emerald-100 truncate">Households Covered</p>
              <p className="font-display text-3xl font-bold leading-tight tabular-nums">
                {totalVisited.toLocaleString()}
              </p>
              <p className="mt-0.5 text-[11px] font-medium text-emerald-100 tabular-nums">
                {campaignProgressPct}% of target
              </p>
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('children')}
          className="rounded-2xl bg-[#704FE8] hover:bg-[#6140DA] text-white p-5 text-left transition-colors shadow-xs cursor-pointer"
        >
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <Syringe className="w-7 h-7 text-white" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-violet-100 truncate">Children Vaccinated</p>
              <p className="font-display text-3xl font-bold leading-tight tabular-nums">
                {childrenVaccinatedCount.toLocaleString()}
              </p>
              <p className="mt-0.5 text-[11px] font-medium text-violet-100 tabular-nums">
                {childrenCoveragePct}% coverage
              </p>
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('followups')}
          className="rounded-2xl bg-[#F78F1E] hover:bg-[#E27E11] text-white p-5 text-left transition-colors shadow-xs cursor-pointer"
        >
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <Clock className="w-7 h-7 text-white" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-amber-100 truncate">Pending Visits</p>
              <p className="font-display text-3xl font-bold leading-tight tabular-nums">
                {totalPending.toLocaleString()}
              </p>
              <p className="mt-0.5 text-[11px] font-medium text-amber-100 tabular-nums">
                {followUps.filter((f) => f.status !== 'Completed').length} follow-ups queued
              </p>
            </div>
          </div>
        </button>
      </section>

      {/* Middle 3-Column Row: Campaign Progress Ring + Area-wise Progress + Team Performance */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Campaign Progress Donut Card */}
        <div className="lg:col-span-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col items-center justify-between text-center">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white self-start">
            Campaign Progress
          </h2>

          <div className="relative w-36 h-36 my-4">
            <svg className="w-36 h-36 -rotate-90" viewBox="0 0 136 136">
              <circle
                cx="68"
                cy="68"
                r={radius}
                stroke="currentColor"
                strokeWidth="12"
                fill="none"
                className="text-emerald-100 dark:text-slate-800"
              />
              <circle
                cx="68"
                cy="68"
                r={radius}
                stroke="#0EA874"
                strokeWidth="12"
                fill="none"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                strokeLinecap="round"
              />
            </svg>
            <div className="absolute inset-0 flex items-center justify-center">
              <span className="font-display text-3xl font-bold text-slate-900 dark:text-white tabular-nums">
                {campaignProgressPct}%
              </span>
            </div>
          </div>

          <div className="space-y-1 text-xs text-slate-600 dark:text-slate-300 mb-4">
            <p className="tabular-nums">
              {activeCampaign ? `Target: ${activeCampaign.targetHouseholds} HH` : 'No active campaigns'}
            </p>
            <p className="tabular-nums font-medium">Achieved: {campaignProgressPct}%</p>
          </div>

          <button
            type="button"
            onClick={() => onNavigate(activeCampaign ? 'analytics' : 'campaigns')}
            className="w-full rounded-xl bg-[#1474F5] hover:bg-blue-700 text-white py-2.5 px-4 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <span>{activeCampaign ? 'View Details' : 'Create Campaign'}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Area-wise Progress Vertical Bar Chart */}
        <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Area-wise Progress
            </h2>
            {areas.length === 0 && (
              <BarChart3 className="w-4 h-4 text-slate-400" />
            )}
          </div>

          {areas.length === 0 ? (
            <EmptyState
              icon={<MapPin className="w-5 h-5" />}
              title="No records found"
              description="Add sector areas to view target versus achieved coverage."
              actionLabel="Add Household"
              onAction={() => onNavigate('households')}
            />
          ) : (
            <>
              <div className="flex-1 flex gap-3 items-stretch min-h-[210px]">
                {/* Y-Axis Labels */}
                <div className="flex flex-col justify-between text-[11px] font-mono text-slate-400 pb-9 tabular-nums">
                  <span>100%</span>
                  <span>75%</span>
                  <span>50%</span>
                  <span>25%</span>
                  <span>0%</span>
                </div>

                {/* Bars Grid */}
                <div className="flex-1 relative flex items-end justify-around gap-3 border-b border-slate-200 dark:border-slate-800 pb-0">
                  <div className="absolute inset-0 bottom-9 flex flex-col justify-between pointer-events-none">
                    {[0, 1, 2, 3].map((i) => (
                      <div
                        key={i}
                        className="w-full border-t border-dashed border-slate-100 dark:border-slate-800"
                      />
                    ))}
                    <div />
                  </div>

                  {areas.map((sector) => {
                    const pct =
                      sector.totalHouseholds > 0
                        ? Math.round((sector.visitedHouseholds / sector.totalHouseholds) * 100)
                        : 0;
                    const barH = pct > 0 ? Math.max(12, Math.round((pct / 100) * 150)) : 4;
                    return (
                      <button
                        key={sector.id}
                        type="button"
                        onClick={() => setSelectedSectorId(sector.id)}
                        className="relative z-10 flex flex-col items-center flex-1 group cursor-pointer"
                      >
                        <span className="font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-200 mb-1 tabular-nums">
                          {pct}%
                        </span>
                        <div className="relative w-9 sm:w-11 h-[155px] flex items-end justify-center">
                          <div className="absolute bottom-0 left-0 w-7 sm:w-8 h-[142px] rounded-t-md bg-blue-100 dark:bg-slate-800" />
                          <div
                            style={{ height: `${barH}px` }}
                            className="relative z-10 w-7 sm:w-8 ml-2 rounded-t-md bg-[#1474F5] group-hover:bg-[#082B59] dark:group-hover:bg-blue-400 transition-colors"
                          />
                        </div>
                        <div className="pt-2 pb-1 text-center">
                          <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 truncate max-w-[68px]">
                            {sector.name}
                          </p>
                          <p className="font-mono text-[11px] text-slate-500 tabular-nums">{pct}%</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-3 flex items-center justify-center gap-6 text-xs text-slate-600 dark:text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-blue-200 dark:bg-slate-700" />
                  Target
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#1474F5]" />
                  Achieved
                </span>
              </div>
            </>
          )}
        </div>

        {/* Team Performance Card */}
        <div className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white mb-4">
              Team Performance
            </h2>
            {teamPerformers.length === 0 ? (
              <EmptyState
                icon={<Users className="w-5 h-5" />}
                title="No records found"
                description="Add field workers in Team Management to track visit attainment."
                actionLabel="Add Field Worker"
                onAction={() => onNavigate('team')}
              />
            ) : (
              <div className="space-y-4">
                {teamPerformers.map(({ worker, rate }) => (
                  <div key={worker.id} className="flex items-center gap-3">
                    <UserAvatar src={worker.avatarUrl} name={worker.name} size="md" />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
                        <span className="font-semibold text-slate-900 dark:text-white truncate">
                          {worker.name}
                        </span>
                        <span className="font-mono font-bold text-slate-800 dark:text-slate-200 tabular-nums">
                          {rate}%
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          style={{ width: `${rate}%` }}
                          className="h-full rounded-full bg-[#0EA874]"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="pt-4 flex justify-end">
            <button
              type="button"
              onClick={() => onNavigate('team')}
              className="text-xs font-semibold text-[#1474F5] dark:text-blue-400 hover:underline inline-flex items-center gap-1"
            >
              <span>View All</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* Bottom 2-Column Row: Recent Activity + Interactive Regional Sector Map */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Recent Activity */}
        <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Recent Activity
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('visits')}
              className="text-xs font-semibold text-[#1474F5] dark:text-blue-400 hover:underline inline-flex items-center gap-1"
            >
              <span>Record Visit</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {recentFeed.length === 0 ? (
            <EmptyState
              icon={<Activity className="w-5 h-5" />}
              title="No records found"
              description="Recent field visits and campaign actions will appear here."
              actionLabel="Record Field Visit"
              onAction={() => onNavigate('visits')}
            />
          ) : (
            <div className="space-y-3.5">
              {recentFeed.map((act) => (
                <div key={act.id} className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-[#0EA874] shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-100 leading-snug">
                      {act.title}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">{act.time}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Interactive Sector Coverage Map */}
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 relative overflow-hidden min-h-[220px]">
          {areas.length === 0 ? (
            <EmptyState
              icon={<MapPin className="w-5 h-5" />}
              title="No records found"
              description="Regional coverage pins appear once area sectors are created."
              actionLabel="Open Households"
              onAction={() => onNavigate('households')}
            />
          ) : (
            <div className="relative w-full h-[210px] rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <svg
                viewBox="0 0 600 260"
                className="w-full h-full object-cover"
                preserveAspectRatio="xMidYMid slice"
                aria-hidden="true"
              >
                <rect width="600" height="260" fill="#EDF2F7" />
                <path d="M0,180 L110,130 L165,205 L110,260 L0,260 Z" fill="#FDE2C8" stroke="#FFFFFF" strokeWidth="2.5" />
                <path d="M110,130 L260,105 L285,220 L165,205 Z" fill="#BCE8CF" stroke="#FFFFFF" strokeWidth="2.5" />
                <path d="M260,105 L430,85 L445,215 L285,220 Z" fill="#F9D8B4" stroke="#FFFFFF" strokeWidth="2.5" />
                <path d="M360,0 L560,0 L540,125 L430,85 L340,70 Z" fill="#BCE8D7" stroke="#FFFFFF" strokeWidth="2.5" />
                <path d="M430,85 L540,125 L600,190 L570,260 L445,215 Z" fill="#D5D8FA" stroke="#FFFFFF" strokeWidth="2.5" />
                <path d="M0,115 L140,75 L260,105 L110,130 Z" fill="#E5EBF1" stroke="#FFFFFF" strokeWidth="2.5" />
                <path d="M0,190 Q180,145 360,165 T600,130" fill="none" stroke="#FFFFFF" strokeWidth="2" strokeOpacity="0.85" />
                <path d="M190,0 Q230,130 205,260" fill="none" stroke="#FFFFFF" strokeWidth="2" strokeOpacity="0.7" />
              </svg>

              {mapPins.map((pin) => {
                const isSelected = selectedSector?.id === pin.sector.id;
                return (
                  <button
                    key={pin.sector.id}
                    type="button"
                    onClick={() => setSelectedSectorId(pin.sector.id)}
                    style={{ left: pin.x, top: pin.y }}
                    title={pin.sector.name}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 transition-transform cursor-pointer ${
                      isSelected ? 'scale-125 z-20' : 'hover:scale-110 z-10'
                    }`}
                  >
                    <div
                      style={{ backgroundColor: pin.pinColor }}
                      className="w-7 h-7 rounded-full border-2 border-white shadow-md flex items-center justify-center text-white"
                    >
                      <MapPin className="w-3.5 h-3.5" />
                    </div>
                  </button>
                );
              })}

              {selectedSector && (
                <div className="absolute top-3 right-3 z-20 rounded-xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs border border-slate-200 dark:border-slate-700 px-3.5 py-2.5 shadow-sm max-w-[210px]">
                  <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                    {selectedSector.name}
                  </p>
                  <p className="text-xs font-medium text-slate-600 dark:text-slate-300 tabular-nums mt-0.5">
                    {selectedSector.totalHouseholds > 0
                      ? Math.round(
                          (selectedSector.visitedHouseholds / selectedSector.totalHouseholds) * 100
                        )
                      : 0}
                    % Complete · {selectedSector.pendingHouseholds} pending
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate('households')}
                    className="mt-1 text-[11px] font-semibold text-[#1474F5] dark:text-blue-400 hover:underline"
                  >
                    Open Sector Register →
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Clean Brand Footer Strip */}
      <footer className="rounded-xl border border-blue-100 dark:border-slate-800 bg-blue-50/70 dark:bg-slate-900 px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 font-semibold text-[#082B59] dark:text-blue-300">
          <ShieldCheck className="w-4 h-4 text-[#1474F5] shrink-0" />
          <span>Together for a Polio-Free Future</span>
        </div>
        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          <strong className="text-slate-700 dark:text-slate-200">QatraTrack AI</strong> · Smart · Organized · Reliable
        </p>
      </footer>
    </div>
  );
};
