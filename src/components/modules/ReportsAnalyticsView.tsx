'use client';

import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  Download,
  FileText,
  MapPin,
  Printer,
  Users,
} from 'lucide-react';
import {
  AreaSector,
  Campaign,
  FieldVisit,
  UserAccount,
} from '../../types/qatra';
import { EmptyState } from '../ui/CommonUI';

interface ReportsAnalyticsViewProps {
  initialMode: 'analytics' | 'reports';
  areas: AreaSector[];
  campaigns: Campaign[];
  users: UserAccount[];
  visits: FieldVisit[];
  onNotify: (msg: string) => void;
}

type ReportTab = 'daily' | 'weekly' | 'worker' | 'area' | 'completion';

export const ReportsAnalyticsView: React.FC<ReportsAnalyticsViewProps> = ({
  initialMode,
  areas,
  campaigns,
  users,
  visits,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<ReportTab>(
    initialMode === 'analytics' ? 'weekly' : 'daily'
  );
  const [startDate, setStartDate] = useState('2026-12-01');
  const [endDate, setEndDate] = useState('2026-12-31');
  const [exportMessage, setExportMessage] = useState('');

  const workers = users.filter((u) => u.role === 'worker');

  const filteredVisits = useMemo(
    () =>
      visits.filter((v) => {
        if (startDate && v.visitDate < startDate) return false;
        if (endDate && v.visitDate > endDate) return false;
        return true;
      }),
    [visits, startDate, endDate]
  );

  // Aggregate real daily campaign rows from recorded field visits
  const dailyRows = useMemo(() => {
    const grouped: Record<
      string,
      { date: string; totalVisits: number; vaccinated: number; eligible: number; revisits: number }
    > = {};
    for (const v of filteredVisits) {
      if (!grouped[v.visitDate]) {
        grouped[v.visitDate] = {
          date: v.visitDate,
          totalVisits: 0,
          vaccinated: 0,
          eligible: 0,
          revisits: 0,
        };
      }
      grouped[v.visitDate].totalVisits += 1;
      grouped[v.visitDate].vaccinated += v.vaccinatedChildrenCount;
      grouped[v.visitDate].eligible += v.eligibleChildrenCount;
      if (v.followUpRequired) grouped[v.visitDate].revisits += 1;
    }
    return Object.values(grouped).sort((a, b) => a.date.localeCompare(b.date));
  }, [filteredVisits]);

  // Aggregate real weekly buckets from recorded field visits
  const weeklyRows = useMemo(() => {
    if (dailyRows.length === 0) return [];
    const buckets: Array<{
      label: string;
      visitsCount: number;
      childrenVaccinated: number;
      coveragePct: number;
    }> = [];
    for (let i = 0; i < dailyRows.length; i += 7) {
      const slice = dailyRows.slice(i, i + 7);
      const visitsCount = slice.reduce((acc, d) => acc + d.totalVisits, 0);
      const childrenVaccinated = slice.reduce((acc, d) => acc + d.vaccinated, 0);
      const eligible = slice.reduce((acc, d) => acc + d.eligible, 0);
      const coveragePct = eligible > 0 ? Math.round((childrenVaccinated / eligible) * 100) : 0;
      buckets.push({
        label: `Wk ${buckets.length + 1}`,
        visitsCount,
        childrenVaccinated,
        coveragePct,
      });
    }
    return buckets;
  }, [dailyRows]);

  const maxWeeklyChildren = Math.max(
    1,
    ...weeklyRows.map((w) => w.childrenVaccinated)
  );

  const handleExportPdf = () => {
    setExportMessage('Preparing formatted PDF report for print/save...');
    onNotify('Opening print-to-PDF preview for the selected campaign report.');
    window.setTimeout(() => {
      window.print();
      setExportMessage('');
    }, 200);
  };

  const handlePrint = () => {
    window.print();
  };

  const tabs: Array<{ key: ReportTab; label: string }> = [
    { key: 'daily', label: 'Daily Campaign' },
    { key: 'weekly', label: 'Weekly Campaign' },
    { key: 'worker', label: 'Worker Performance' },
    { key: 'area', label: 'Area-wise Progress' },
    { key: 'completion', label: 'Campaign Completion' },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-[#0F2744] dark:text-white">
            {initialMode === 'analytics' ? 'Campaign Analytics' : 'Reports & Analytics'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Daily, weekly, worker, area, and campaign completion summaries generated from recorded data
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            aria-label="Start date"
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs min-h-[40px]"
          />
          <span className="text-xs text-slate-400">to</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            aria-label="End date"
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs min-h-[40px]"
          />
          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F2744] hover:bg-blue-900 text-white px-3.5 py-2 text-xs font-semibold min-h-[40px] whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export PDF</span>
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 px-3.5 py-2 text-xs font-semibold min-h-[40px] whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print</span>
          </button>
        </div>
      </div>

      {exportMessage && (
        <div className="flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs text-blue-800 no-print">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{exportMessage}</span>
        </div>
      )}

      {/* Report Type Selector */}
      <div className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 w-fit max-w-full overflow-x-auto no-print">
        {tabs.map((tab) => {
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`px-3 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[38px] ${
                active
                  ? 'bg-white dark:bg-slate-800 text-[#0F2744] dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Daily Campaign Report */}
      {activeTab === 'daily' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  Daily Campaign Report ({startDate} – {endDate})
                </h2>
                <p className="text-xs text-slate-500">
                  Daily verified field visits and child immunization totals
                </p>
              </div>
              <BarChart3 className="w-4 h-4 text-blue-700 dark:text-blue-400" />
            </div>

            {dailyRows.length === 0 ? (
              <EmptyState
                icon={<BarChart3 className="w-5 h-5" />}
                title="No records found"
                description="Daily campaign progress will populate as field visits are recorded."
              />
            ) : (
              <div className="space-y-3">
                {dailyRows.map((d) => {
                  const pct = d.eligible > 0 ? Math.round((d.vaccinated / d.eligible) * 100) : 0;
                  return (
                    <div key={d.date} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {d.date} ({d.totalVisits} visits)
                        </span>
                        <span className="font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                          {d.vaccinated}/{d.eligible} ({pct}%) · {d.revisits} revisits
                        </span>
                      </div>
                      <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          style={{ width: `${pct}%` }}
                          className="h-full bg-blue-700 dark:bg-blue-500 rounded-full"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Session Tally Summary
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3.5">
                <p className="text-xs text-slate-500">Recorded Visits</p>
                <p className="mt-1 font-display text-2xl font-bold text-[#0F2744] dark:text-white tabular-nums">
                  {filteredVisits.length}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3.5">
                <p className="text-xs text-slate-500">Children Immunized</p>
                <p className="mt-1 font-display text-2xl font-bold text-blue-700 dark:text-blue-400 tabular-nums">
                  {filteredVisits.reduce((acc, v) => acc + v.vaccinatedChildrenCount, 0)}
                </p>
              </div>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Daily totals aggregate verified field entries logged within the selected date window.
            </p>
          </div>
        </div>
      )}

      {/* Weekly Campaign Report */}
      {activeTab === 'weekly' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
          <div>
            <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Weekly Campaign Report
            </h2>
            <p className="text-xs text-slate-500">
              Weekly immunization volume and coverage progression from logged visits
            </p>
          </div>

          {weeklyRows.length === 0 ? (
            <EmptyState
              icon={<BarChart3 className="w-5 h-5" />}
              title="No records found"
              description="Weekly trend charts appear once field visit records exist in the selected range."
            />
          ) : (
            <div className="h-56 flex items-end justify-around gap-4 pt-4 border-b border-slate-100 dark:border-slate-800">
              {weeklyRows.map((wk) => {
                const h = Math.max(8, Math.round((wk.childrenVaccinated / maxWeeklyChildren) * 160));
                return (
                  <div key={wk.label} className="flex flex-col items-center gap-2 flex-1 max-w-[110px]">
                    <span className="font-mono text-xs font-semibold text-blue-700 dark:text-blue-400 tabular-nums">
                      {wk.coveragePct}%
                    </span>
                    <div
                      style={{ height: `${h}px` }}
                      className="w-10 sm:w-14 rounded-t-lg bg-[#0F2744] dark:bg-blue-600 transition-all"
                      title={`${wk.childrenVaccinated} children vaccinated`}
                    />
                    <div className="pb-2 text-center">
                      <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                        {wk.label}
                      </p>
                      <p className="text-[11px] font-mono text-slate-500 tabular-nums">
                        {wk.visitsCount} visits
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Worker Performance Report */}
      {activeTab === 'worker' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800">
            <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Worker Performance Report
            </h2>
          </div>
          {workers.length === 0 ? (
            <div className="p-5">
              <EmptyState
                icon={<Users className="w-5 h-5" />}
                title="No records found"
                description="Add field workers to generate worker performance reports."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-xs font-semibold text-slate-600 dark:text-slate-300">
                    <th className="py-3 px-5">Worker Name</th>
                    <th className="py-3 px-4">Assigned Sector</th>
                    <th className="py-3 px-4 text-right">Visits Logged</th>
                    <th className="py-3 px-4 text-right">Children Vaccinated</th>
                    <th className="py-3 px-5 text-right">Verification Rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {workers.map((w) => {
                    const workerVisits = filteredVisits.filter((v) => v.workerId === w.id);
                    const visited = workerVisits.length;
                    const vaccinated = workerVisits.reduce(
                      (acc, v) => acc + v.vaccinatedChildrenCount,
                      0
                    );
                    const eligible = workerVisits.reduce(
                      (acc, v) => acc + v.eligibleChildrenCount,
                      0
                    );
                    const attainment = eligible > 0 ? Math.round((vaccinated / eligible) * 100) : 0;
                    return (
                      <tr key={w.id}>
                        <td className="py-3.5 px-5 font-semibold text-slate-900 dark:text-white">
                          {w.name}
                        </td>
                        <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300">
                          {w.assignedArea}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums">{visited}</td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums">{vaccinated}</td>
                        <td className="py-3.5 px-5 text-right font-mono font-bold text-blue-700 dark:text-blue-400 tabular-nums">
                          {attainment}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Area-wise Progress Report */}
      {activeTab === 'area' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
            Area-wise Progress Report
          </h2>
          {areas.length === 0 ? (
            <EmptyState
              icon={<MapPin className="w-5 h-5" />}
              title="No records found"
              description="Add area sectors to view area-wise vaccination coverage."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {areas.map((a) => {
                const pct =
                  a.totalHouseholds > 0
                    ? Math.round((a.visitedHouseholds / a.totalHouseholds) * 100)
                    : 0;
                return (
                  <div
                    key={a.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span className="text-slate-900 dark:text-white">{a.name}</span>
                      <span className="font-mono text-blue-700 dark:text-blue-400 tabular-nums">
                        {pct}%
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        style={{ width: `${pct}%` }}
                        className="h-full bg-blue-700 dark:bg-blue-500 rounded-full"
                      />
                    </div>
                    <p className="text-[11px] text-slate-500 tabular-nums">
                      Visited: {a.visitedHouseholds} · Pending: {a.pendingHouseholds} · Revisits: {a.revisitCount}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Campaign Completion Report */}
      {activeTab === 'completion' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
          {campaigns.length === 0 ? (
            <div className="p-5">
              <EmptyState
                icon={<FileText className="w-5 h-5" />}
                title="No active campaigns"
                description="Create a campaign round to view campaign completion reports."
              />
            </div>
          ) : (
            campaigns.map((c) => {
              const pct = c.targetHouseholds
                ? Math.round((c.coveredHouseholds / c.targetHouseholds) * 100)
                : 0;
              return (
                <div
                  key={c.id}
                  className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 flex items-center justify-center shrink-0">
                      <FileText className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-slate-900 dark:text-white">{c.name}</p>
                      <p className="text-xs text-slate-500">
                        {c.code} · {c.startDate} to {c.endDate} · Lead: {c.leadSupervisor}
                      </p>
                    </div>
                  </div>
                  <div className="text-left sm:text-right shrink-0">
                    <p className="font-display text-lg font-bold text-[#0F2744] dark:text-white tabular-nums">
                      {pct}% Completed
                    </p>
                    <p className="font-mono text-xs text-slate-500 tabular-nums">
                      {c.coveredHouseholds.toLocaleString()} / {c.targetHouseholds.toLocaleString()} households
                    </p>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
