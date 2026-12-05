'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpDown,
  Calendar,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  ClipboardPlus,
  Clock,
  CloudOff,
  CloudUpload,
  History,
  MapPin,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCheck,
  Users,
  Wifi,
} from 'lucide-react';
import { MISSED_VISIT_REASONS } from '../../data/mockData';
import {
  FieldVisit,
  FollowUpStatus,
  FollowUpTask,
  RolePermissionMatrix,
  UserAccount,
  VisitOutcomeStatus,
} from '../../types/qatra';
import {
  canUserManageFollowUps,
  getTodayIsoDate,
  resolveFollowUpStatus,
  validateFollowUpUpdatePayload,
} from '../../services/dataService';
import { EmptyState, KpiCard, ModalShell, StatusLabel } from '../ui/CommonUI';

export interface FollowUpSaveUpdatePayload {
  status: FollowUpStatus;
  dueDate: string;
  priority: 'High' | 'Normal';
  note?: string;
  includeRevisitResult: boolean;
  revisitDate?: string;
  revisitTime?: string;
  revisitOutcomeStatus?: VisitOutcomeStatus;
  revisitVerifiedStatus?: 'Verified Vaccinated' | 'Partially Vaccinated' | 'Not Vaccinated';
  revisitVaccinatedCount?: number;
  revisitMissedReason?: string;
  revisitResultNotes?: string;
  authorizedConfirmed?: boolean;
}

interface FollowUpsViewProps {
  currentUser: UserAccount;
  roleMatrix: RolePermissionMatrix[];
  followUps: FollowUpTask[];
  visits: FieldVisit[];
  isOnline: boolean;
  onSaveFollowUpUpdate: (id: string, payload: FollowUpSaveUpdatePayload) => Promise<boolean> | boolean;
  onRecordVisitForHousehold: (householdId: string) => void;
  onSyncPendingNow: () => Promise<void> | void;
  onOpenScheduleFollowUp?: () => void;
}

type SortKey = 'due-asc' | 'due-desc' | 'priority' | 'household-asc' | 'status';

function getCurrentTimeString(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

export const FollowUpsView: React.FC<FollowUpsViewProps> = ({
  currentUser,
  roleMatrix,
  followUps,
  visits,
  isOnline,
  onSaveFollowUpUpdate,
  onRecordVisitForHousehold,
  onSyncPendingNow,
  onOpenScheduleFollowUp,
}) => {
  const todayStr = getTodayIsoDate();
  const canManage = canUserManageFollowUps(currentUser, roleMatrix);

  const [tab, setTab] = useState<'all' | FollowUpStatus>('all');
  const [search, setSearch] = useState('');
  const [areaFilter, setAreaFilter] = useState('all');
  const [workerFilter, setWorkerFilter] = useState('all');
  const [syncFilter, setSyncFilter] = useState<'all' | 'pending-sync' | 'synced'>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('due-asc');
  const [isSyncing, setIsSyncing] = useState(false);

  // Modal state for Updating Status / Recording Actual Revisit Result / Viewing History
  const [selectedTask, setSelectedTask] = useState<FollowUpTask | null>(null);
  const [modalMode, setModalMode] = useState<'update' | 'history'>('update');

  const [editStatus, setEditStatus] = useState<FollowUpStatus>('Completed');
  const [editDueDate, setEditDueDate] = useState(todayStr);
  const [editPriority, setEditPriority] = useState<'High' | 'Normal'>('High');
  const [updateNote, setUpdateNote] = useState('');
  const [includeRevisitResult, setIncludeRevisitResult] = useState(true);
  const [revisitDate, setRevisitDate] = useState(todayStr);
  const [revisitTime, setRevisitTime] = useState(getCurrentTimeString());
  const [revisitOutcomeStatus, setRevisitOutcomeStatus] =
    useState<VisitOutcomeStatus>('Completed');
  const [revisitVerifiedStatus, setRevisitVerifiedStatus] = useState<
    '' | 'Verified Vaccinated' | 'Partially Vaccinated' | 'Not Vaccinated'
  >('');
  const [revisitVaccinatedCount, setRevisitVaccinatedCount] = useState('');
  const [revisitMissedReason, setRevisitMissedReason] = useState(MISSED_VISIT_REASONS[0]);
  const [revisitResultNotes, setRevisitResultNotes] = useState('');
  const [authorizedConfirmed, setAuthorizedConfirmed] = useState(false);
  const [modalError, setModalError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  // Normalize statuses dynamically against today's date
  const normalizedTasks = useMemo(
    () =>
      followUps.map((f) => ({
        ...f,
        status: resolveFollowUpStatus(f, todayStr),
      })),
    [followUps, todayStr]
  );

  const areas = useMemo(
    () => Array.from(new Set(normalizedTasks.map((f) => f.assignedArea).filter(Boolean))).sort(),
    [normalizedTasks]
  );

  const workers = useMemo(
    () =>
      Array.from(
        new Set(normalizedTasks.map((f) => f.assignedWorkerName).filter(Boolean))
      ).sort(),
    [normalizedTasks]
  );

  const counts = useMemo(
    () => ({
      all: normalizedTasks.length,
      Pending: normalizedTasks.filter((f) => f.status === 'Pending').length,
      'Due Today': normalizedTasks.filter((f) => f.status === 'Due Today').length,
      Overdue: normalizedTasks.filter((f) => f.status === 'Overdue').length,
      Completed: normalizedTasks.filter((f) => f.status === 'Completed').length,
      pendingSync: normalizedTasks.filter((f) => f.synced === false).length,
    }),
    [normalizedTasks]
  );

  // Supervisor Monitoring Breakdown by Worker
  const supervisorWorkerSummary = useMemo(() => {
    const map = new Map<
      string,
      { worker: string; area: string; pending: number; dueToday: number; overdue: number; completed: number }
    >();
    for (const task of normalizedTasks) {
      const key = task.assignedWorkerName || 'Unassigned';
      const existing = map.get(key) || {
        worker: key,
        area: task.assignedArea || 'Unassigned',
        pending: 0,
        dueToday: 0,
        overdue: 0,
        completed: 0,
      };
      if (task.status === 'Pending') existing.pending += 1;
      else if (task.status === 'Due Today') existing.dueToday += 1;
      else if (task.status === 'Overdue') existing.overdue += 1;
      else if (task.status === 'Completed') existing.completed += 1;
      map.set(key, existing);
    }
    return Array.from(map.values()).sort(
      (a, b) => b.overdue + b.dueToday + b.pending - (a.overdue + a.dueToday + a.pending)
    );
  }, [normalizedTasks]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const statusOrder: Record<FollowUpStatus, number> = {
      Overdue: 0,
      'Due Today': 1,
      Pending: 2,
      Completed: 3,
    };

    return normalizedTasks
      .filter((f) => {
        if (tab !== 'all' && f.status !== tab) return false;
        if (areaFilter !== 'all' && f.assignedArea !== areaFilter) return false;
        if (workerFilter !== 'all' && f.assignedWorkerName !== workerFilter) return false;
        if (syncFilter === 'pending-sync' && f.synced !== false) return false;
        if (syncFilter === 'synced' && f.synced === false) return false;
        if (dateFrom && f.dueDate < dateFrom) return false;
        if (dateTo && f.dueDate > dateTo) return false;
        if (q) {
          const hay = [
            f.householdCode,
            f.headOfHousehold,
            f.assignedArea,
            f.reason,
            f.assignedWorkerName,
            f.campaignName || '',
            f.revisitOutcomeStatus || '',
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        switch (sortBy) {
          case 'due-asc':
            return a.dueDate.localeCompare(b.dueDate);
          case 'due-desc':
            return b.dueDate.localeCompare(a.dueDate);
          case 'priority':
            if (a.priority !== b.priority) return a.priority === 'High' ? -1 : 1;
            return a.dueDate.localeCompare(b.dueDate);
          case 'household-asc':
            return a.householdCode.localeCompare(b.householdCode);
          case 'status':
            return statusOrder[a.status] - statusOrder[b.status];
        }
      });
  }, [
    normalizedTasks,
    tab,
    areaFilter,
    workerFilter,
    syncFilter,
    dateFrom,
    dateTo,
    search,
    sortBy,
  ]);

  const tabItems: Array<{ key: 'all' | FollowUpStatus; label: string; count: number }> = [
    { key: 'all', label: 'All Follow-ups', count: counts.all },
    { key: 'Due Today', label: 'Due Today', count: counts['Due Today'] },
    { key: 'Pending', label: 'Pending', count: counts.Pending },
    { key: 'Overdue', label: 'Overdue', count: counts.Overdue },
    { key: 'Completed', label: 'Completed', count: counts.Completed },
  ];

  const openTaskModal = (task: FollowUpTask, mode: 'update' | 'history') => {
    setSelectedTask(task);
    setModalMode(mode);
    setModalError('');
    setEditStatus(task.status === 'Completed' ? 'Completed' : 'Completed');
    setEditDueDate(task.dueDate || todayStr);
    setEditPriority(task.priority || 'High');
    setUpdateNote('');
    setIncludeRevisitResult(task.status !== 'Completed');
    setRevisitDate(task.revisitDate || todayStr);
    setRevisitTime(task.revisitTime || getCurrentTimeString());
    setRevisitOutcomeStatus(task.revisitOutcomeStatus || 'Completed');
    // Never auto-invent vaccination result on fresh revisit entry
    setRevisitVerifiedStatus(task.revisitVerifiedStatus || '');
    setRevisitVaccinatedCount(
      typeof task.revisitVaccinatedCount === 'number' ? String(task.revisitVaccinatedCount) : ''
    );
    setRevisitMissedReason(task.revisitMissedReason || MISSED_VISIT_REASONS[0]);
    setRevisitResultNotes(task.revisitResultNotes || '');
    setAuthorizedConfirmed(false);
  };

  const handleOutcomeToggle = (nextOutcome: VisitOutcomeStatus) => {
    setRevisitOutcomeStatus(nextOutcome);
    setModalError('');
    if (nextOutcome === 'Household Closed') {
      setRevisitVerifiedStatus('Not Vaccinated');
      setRevisitVaccinatedCount('0');
      setRevisitMissedReason('Locked Home');
      setEditStatus('Pending');
    } else if (nextOutcome === 'Revisit Required') {
      if (revisitVerifiedStatus === 'Verified Vaccinated') {
        setRevisitVerifiedStatus('');
      }
      setEditStatus('Pending');
    } else {
      setEditStatus('Completed');
    }
  };

  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTask || isSaving) return;
    setModalError('');

    const parsedCount =
      revisitVaccinatedCount.trim() === '' ? -1 : Number(revisitVaccinatedCount);

    const validation = validateFollowUpUpdatePayload(
      {
        status: editStatus,
        dueDate: editDueDate,
        priority: editPriority,
        note: updateNote,
        includeRevisitResult,
        revisitDate,
        revisitTime,
        revisitOutcomeStatus,
        revisitVerifiedStatus,
        revisitVaccinatedCount: parsedCount,
        revisitMissedReason,
        revisitResultNotes,
        authorizedConfirmed,
      },
      selectedTask
    );

    if (!validation.valid) {
      setModalError(validation.error || 'Please verify required fields.');
      return;
    }

    setIsSaving(true);
    try {
      const ok = await onSaveFollowUpUpdate(selectedTask.id, {
        status: editStatus,
        dueDate: editDueDate,
        priority: editPriority,
        note: updateNote.trim() || undefined,
        includeRevisitResult: includeRevisitResult || editStatus === 'Completed',
        revisitDate,
        revisitTime,
        revisitOutcomeStatus,
        revisitVerifiedStatus:
          revisitVerifiedStatus === '' ? undefined : revisitVerifiedStatus,
        revisitVaccinatedCount: parsedCount >= 0 ? parsedCount : undefined,
        revisitMissedReason:
          revisitOutcomeStatus !== 'Completed' || revisitVerifiedStatus !== 'Verified Vaccinated'
            ? revisitMissedReason
            : undefined,
        revisitResultNotes: revisitResultNotes.trim() || undefined,
        authorizedConfirmed,
      });
      if (ok) {
        setSelectedTask(null);
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleTriggerSync = async () => {
    if (!isOnline || isSyncing) return;
    setIsSyncing(true);
    try {
      await onSyncPendingNow();
    } finally {
      setIsSyncing(false);
    }
  };

  const selectedHouseholdPreviousVisits = useMemo(() => {
    if (!selectedTask) return [];
    return visits
      .filter((v) => v.householdId === selectedTask.householdId)
      .sort((a, b) => b.visitDate.localeCompare(a.visitDate));
  }, [selectedTask, visits]);

  return (
    <div className="space-y-5">
      {/* Header & Connectivity Status */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-[#0F2744] dark:text-white">
            Follow-up Management
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            {currentUser.role === 'worker'
              ? 'Your assigned household follow-ups, due revisits, and offline updates'
              : currentUser.role === 'supervisor'
              ? 'Monitor team pending, due today, overdue, and completed household revisits'
              : 'Program-wide follow-up schedule, revisit outcomes, and immutable change logs'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold min-h-[42px] ${
              isOnline
                ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                : 'border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300'
            }`}
          >
            {isOnline ? <Wifi className="w-3.5 h-3.5" /> : <CloudOff className="w-3.5 h-3.5" />}
            <span>{isOnline ? 'Online · Auto-Sync Active' : 'Offline · IndexedDB Queue'}</span>
          </div>

          {canManage && onOpenScheduleFollowUp && (
            <button
              type="button"
              onClick={onOpenScheduleFollowUp}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F2744] hover:bg-blue-900 text-white px-3.5 py-2 text-xs font-semibold min-h-[42px] cursor-pointer"
            >
              <ClipboardPlus className="w-3.5 h-3.5" />
              <span>Schedule Follow-up</span>
            </button>
          )}

          {counts.pendingSync > 0 && (
            <button
              type="button"
              disabled={!isOnline || isSyncing}
              onClick={handleTriggerSync}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F2744] hover:bg-blue-900 disabled:opacity-60 text-white px-3.5 py-2 text-xs font-semibold min-h-[42px] cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              <span>Sync {counts.pendingSync} Pending</span>
            </button>
          )}
        </div>
      </div>

      {/* Statistics Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <KpiCard
          label="Due Today"
          value={counts['Due Today']}
          subtitle="Scheduled for today"
          icon={<CalendarClock className="w-5 h-5" />}
          accentTone="amber"
          onClick={() => setTab('Due Today')}
        />
        <KpiCard
          label="Pending"
          value={counts.Pending}
          subtitle="Upcoming scheduled revisits"
          icon={<Clock className="w-5 h-5" />}
          accentTone="blue"
          onClick={() => setTab('Pending')}
        />
        <KpiCard
          label="Overdue"
          value={counts.Overdue}
          subtitle="Past scheduled revisit date"
          icon={<AlertTriangle className="w-5 h-5" />}
          accentTone="rose"
          onClick={() => setTab('Overdue')}
        />
        <KpiCard
          label="Completed"
          value={counts.Completed}
          subtitle="Revisit outcome recorded"
          icon={<CheckCircle2 className="w-5 h-5" />}
          accentTone="emerald"
          onClick={() => setTab('Completed')}
        />
      </div>

      {/* Supervisor / Admin Team Monitoring Panel */}
      {(currentUser.role === 'supervisor' || currentUser.role === 'admin') &&
        supervisorWorkerSummary.length > 0 && (
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-[#0F2744] dark:text-blue-400" />
                <h2 className="font-display text-sm font-bold text-[#0F2744] dark:text-white">
                  Team Follow-up Monitoring
                </h2>
              </div>
              {workerFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setWorkerFilter('all')}
                  className="text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline"
                >
                  Clear Worker Filter ({workerFilter})
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {supervisorWorkerSummary.map((row) => {
                const active = workerFilter === row.worker;
                return (
                  <button
                    key={row.worker}
                    type="button"
                    onClick={() =>
                      setWorkerFilter((prev) => (prev === row.worker ? 'all' : row.worker))
                    }
                    className={`text-left rounded-xl border p-3 transition-colors ${
                      active
                        ? 'border-[#0F2744] bg-blue-50/70 dark:bg-blue-950/30 dark:border-blue-500'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 hover:border-blue-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {row.worker}
                      </p>
                      <span className="text-[11px] text-slate-500 truncate">{row.area}</span>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] tabular-nums">
                      <span className="font-semibold text-rose-700 dark:text-rose-400">
                        {row.overdue} Overdue
                      </span>
                      <span className="font-semibold text-amber-700 dark:text-amber-400">
                        {row.dueToday} Due Today
                      </span>
                      <span className="font-semibold text-blue-700 dark:text-blue-400">
                        {row.pending} Pending
                      </span>
                      <span className="text-emerald-700 dark:text-emerald-400">
                        {row.completed} Done
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

      {/* Category Segmented Controls */}
      <div className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 w-fit max-w-full overflow-x-auto">
        {tabItems.map((item) => {
          const active = tab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[40px] tabular-nums ${
                active
                  ? 'bg-white dark:bg-slate-800 text-[#0F2744] dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {item.label} ({item.count})
            </button>
          );
        })}
      </div>

      {/* Search, Date Filters, Area/Worker & Sorting Bar */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Household ID, area, reason, worker..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 py-2 text-xs min-h-[42px]"
            />
          </div>

          <select
            value={areaFilter}
            onChange={(e) => setAreaFilter(e.target.value)}
            aria-label="Filter follow-ups by area"
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs min-h-[42px]"
          >
            <option value="all">All Assigned Areas</option>
            {areas.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>

          <select
            value={workerFilter}
            onChange={(e) => setWorkerFilter(e.target.value)}
            aria-label="Filter follow-ups by worker"
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs min-h-[42px]"
          >
            <option value="all">All Field Workers</option>
            {workers.map((w) => (
              <option key={w} value={w}>
                {w}
              </option>
            ))}
          </select>

          <div className="relative">
            <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              aria-label="Sort follow-ups"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-8 pr-3 py-2 text-xs min-h-[42px]"
            >
              <option value="due-asc">Sort: Revisit Date (Earliest)</option>
              <option value="due-desc">Sort: Revisit Date (Latest)</option>
              <option value="status">Sort: Urgency Status</option>
              <option value="priority">Sort: Priority (High First)</option>
              <option value="household-asc">Sort: Household ID (A–Z)</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-center">
          <div className="flex items-center gap-2">
            <label className="text-[11px] font-semibold text-slate-500 whitespace-nowrap">
              From:
            </label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              aria-label="Filter due date from"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs min-h-[40px]"
            />
          </div>

          <div className="flex items-center gap-2">
            <label className="text-[11px] font-semibold text-slate-500 whitespace-nowrap">
              To:
            </label>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              aria-label="Filter due date to"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs min-h-[40px]"
            />
          </div>

          <select
            value={syncFilter}
            onChange={(e) => setSyncFilter(e.target.value as 'all' | 'pending-sync' | 'synced')}
            aria-label="Filter follow-ups by sync state"
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs min-h-[40px]"
          >
            <option value="all">All Sync States</option>
            <option value="pending-sync">Pending Sync Only</option>
            <option value="synced">Synced Only</option>
          </select>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setDateFrom(todayStr);
                setDateTo(todayStr);
              }}
              className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[40px]"
            >
              Today Only
            </button>
            {(dateFrom || dateTo || search || areaFilter !== 'all' || workerFilter !== 'all' || syncFilter !== 'all' || tab !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setTab('all');
                  setSearch('');
                  setAreaFilter('all');
                  setWorkerFilter('all');
                  setSyncFilter('all');
                  setDateFrom('');
                  setDateTo('');
                }}
                className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30 min-h-[40px]"
              >
                Reset All
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Follow-up Cards / Mobile-First List */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={<CalendarClock className="w-5 h-5" />}
          title="No records found"
          description={
            normalizedTasks.length === 0
              ? 'Follow-up tasks are created automatically when eligible field visits (incomplete, closed, or revisit required) are logged.'
              : 'No follow-up tasks match your current filters.'
          }
          actionLabel={normalizedTasks.length === 0 ? undefined : 'Show All Follow-ups'}
          onAction={
            normalizedTasks.length === 0
              ? undefined
              : () => {
                  setTab('all');
                  setSearch('');
                  setAreaFilter('all');
                  setWorkerFilter('all');
                  setSyncFilter('all');
                  setDateFrom('');
                  setDateTo('');
                }
          }
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((task) => {
            const isPendingSync = task.synced === false;
            return (
              <article
                key={task.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:border-blue-300 dark:hover:border-blue-800 transition-colors"
              >
                <div className="space-y-2 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/50 text-[#0F2744] dark:text-blue-300 border border-blue-100 dark:border-blue-900">
                      {task.householdCode}
                    </span>
                    <span className="text-sm font-bold text-slate-900 dark:text-white">
                      {task.headOfHousehold || 'Household'}
                    </span>
                    <StatusLabel status={task.status} />
                    {isPendingSync ? (
                      <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                        <CloudOff className="w-3 h-3" />
                        Pending Sync
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                        <CloudUpload className="w-3 h-3" />
                        Synced
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-slate-400" />
                      <strong>Area:</strong> {task.assignedArea}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      <strong>Scheduled Revisit:</strong>{' '}
                      <span className="font-mono font-semibold text-[#0F2744] dark:text-white">
                        {task.dueDate}
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <UserCheck className="w-3.5 h-3.5 text-slate-400" />
                      <strong>Worker:</strong> {task.assignedWorkerName}
                    </span>
                  </div>

                  <p className="text-xs text-slate-700 dark:text-slate-200">
                    <strong className="text-slate-900 dark:text-white">Reason:</strong>{' '}
                    {task.reason}
                  </p>

                  {task.revisitOutcomeStatus && (
                    <div className="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/60 px-3 py-2 text-xs text-emerald-900 dark:text-emerald-200">
                      <span className="font-semibold">Actual Revisit Result:</span>{' '}
                      {task.revisitOutcomeStatus}
                      {task.revisitVerifiedStatus ? ` · ${task.revisitVerifiedStatus}` : ''}
                      {typeof task.revisitVaccinatedCount === 'number'
                        ? ` (${task.revisitVaccinatedCount}/${task.eligibleChildren} vaccinated)`
                        : ''}
                      {task.revisitDate ? ` on ${task.revisitDate}` : ''}
                    </div>
                  )}
                </div>

                {/* Mobile Touch-Friendly Actions */}
                <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-stretch sm:items-center gap-2 shrink-0">
                  {canManage && (
                    <button
                      type="button"
                      onClick={() => openTaskModal(task, 'update')}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0F2744] hover:bg-blue-900 text-white px-4 py-2.5 text-xs font-semibold min-h-[44px] cursor-pointer"
                    >
                      <ClipboardCheck className="w-4 h-4 shrink-0" />
                      <span>
                        {task.status === 'Completed' ? 'Update Result' : 'Log Revisit / Update'}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => openTaskModal(task, 'history')}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[44px]"
                  >
                    <History className="w-4 h-4 shrink-0" />
                    <span>History ({task.history?.length || 1})</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onRecordVisitForHousehold(task.householdId)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/30 px-3.5 py-2.5 text-xs font-semibold text-[#0F2744] dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/40 min-h-[44px]"
                  >
                    <ClipboardPlus className="w-4 h-4 shrink-0" />
                    <span>Open Visit Form</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Update Status / Record Actual Revisit Result / History Modal */}
      {selectedTask && (
        <ModalShell
          title={`Follow-up · ${selectedTask.householdCode}`}
          subtitle={`${selectedTask.headOfHousehold} · ${selectedTask.assignedArea} · Scheduled: ${selectedTask.dueDate}`}
          onClose={() => setSelectedTask(null)}
          maxWidth="max-w-2xl"
        >
          <div className="space-y-4">
            {/* Modal Mode Switcher */}
            <div className="flex items-center gap-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              {canManage && (
                <button
                  type="button"
                  onClick={() => setModalMode('update')}
                  className={`flex-1 rounded-lg py-2 px-3 text-xs font-semibold min-h-[40px] ${
                    modalMode === 'update'
                      ? 'bg-white dark:bg-slate-800 text-[#0F2744] dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Update Status &amp; Revisit Result
                </button>
              )}
              <button
                type="button"
                onClick={() => setModalMode('history')}
                className={`flex-1 rounded-lg py-2 px-3 text-xs font-semibold min-h-[40px] ${
                  modalMode === 'history'
                    ? 'bg-white dark:bg-slate-800 text-[#0F2744] dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Change History &amp; Prior Visits
              </button>
            </div>

            {modalMode === 'update' && canManage ? (
              <form onSubmit={handleSaveModal} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Follow-up Status</label>
                    <select
                      value={editStatus}
                      onChange={(e) => {
                        const next = e.target.value as FollowUpStatus;
                        setEditStatus(next);
                        if (next === 'Completed') setIncludeRevisitResult(true);
                      }}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs min-h-[44px]"
                    >
                      <option value="Completed">Completed</option>
                      <option value="Pending">Pending / Reschedule</option>
                      <option value="Due Today">Due Today</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1">Scheduled Revisit Date</label>
                    <input
                      type="date"
                      value={editDueDate}
                      onChange={(e) => setEditDueDate(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs min-h-[44px]"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1">Priority</label>
                    <select
                      value={editPriority}
                      onChange={(e) => setEditPriority(e.target.value as 'High' | 'Normal')}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs min-h-[44px]"
                    >
                      <option value="High">High Priority</option>
                      <option value="Normal">Normal Priority</option>
                    </select>
                  </div>
                </div>

                {/* Toggle Actual Revisit Result Section */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-[#0F2744] dark:text-white">
                        Record Actual Revisit Result
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Appends a new visit log entry while preserving all previous visit history
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={editStatus === 'Completed'}
                      onClick={() => setIncludeRevisitResult((prev) => !prev)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold min-h-[36px] ${
                        includeRevisitResult || editStatus === 'Completed'
                          ? 'bg-[#0F2744] text-white'
                          : 'bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {includeRevisitResult || editStatus === 'Completed' ? 'Recording Result' : 'Optional: Add Result'}
                    </button>
                  </div>

                  {(includeRevisitResult || editStatus === 'Completed') && (
                    <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold mb-1">Actual Revisit Date</label>
                          <input
                            type="date"
                            value={revisitDate}
                            onChange={(e) => setRevisitDate(e.target.value)}
                            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs min-h-[44px]"
                            required
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold mb-1">Actual Revisit Time</label>
                          <input
                            type="time"
                            value={revisitTime}
                            onChange={(e) => setRevisitTime(e.target.value)}
                            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs min-h-[44px]"
                            required
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold mb-1.5">
                          Observed Household Revisit Outcome
                        </label>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          {(
                            ['Completed', 'Household Closed', 'Revisit Required'] as VisitOutcomeStatus[]
                          ).map((outcome) => {
                            const active = revisitOutcomeStatus === outcome;
                            return (
                              <button
                                key={outcome}
                                type="button"
                                onClick={() => handleOutcomeToggle(outcome)}
                                className={`rounded-xl border px-3 py-2.5 text-xs font-semibold min-h-[44px] transition-colors ${
                                  active
                                    ? 'border-[#0F2744] bg-[#0F2744] text-white'
                                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200'
                                }`}
                              >
                                {outcome}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold mb-1">
                            Campaign Form Vaccination Result
                          </label>
                          <select
                            value={revisitVerifiedStatus}
                            onChange={(e) =>
                              setRevisitVerifiedStatus(
                                e.target.value as
                                  | ''
                                  | 'Verified Vaccinated'
                                  | 'Partially Vaccinated'
                                  | 'Not Vaccinated'
                              )
                            }
                            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs min-h-[44px]"
                            required
                          >
                            <option value="">Select observed result...</option>
                            <option value="Verified Vaccinated">Verified Vaccinated</option>
                            <option value="Partially Vaccinated">Partially Vaccinated</option>
                            <option value="Not Vaccinated">Not Vaccinated</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold mb-1">
                            Vaccinated Children Observed (Max {selectedTask.eligibleChildren})
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={Math.max(0, selectedTask.eligibleChildren)}
                            value={revisitVaccinatedCount}
                            onChange={(e) => setRevisitVaccinatedCount(e.target.value)}
                            placeholder="Enter exact count"
                            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs min-h-[44px]"
                            required
                          />
                        </div>
                      </div>

                      {(revisitOutcomeStatus !== 'Completed' ||
                        revisitVerifiedStatus !== 'Verified Vaccinated') && (
                        <div>
                          <label className="block text-xs font-semibold mb-1">
                            Missed / Incomplete Reason
                          </label>
                          <select
                            value={revisitMissedReason}
                            onChange={(e) => setRevisitMissedReason(e.target.value)}
                            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs min-h-[44px]"
                          >
                            {MISSED_VISIT_REASONS.map((r) => (
                              <option key={r} value={r}>
                                {r}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      <div>
                        <label className="block text-xs font-semibold mb-1">
                          Actual Revisit Notes
                        </label>
                        <textarea
                          rows={2}
                          value={revisitResultNotes}
                          onChange={(e) => setRevisitResultNotes(e.target.value)}
                          placeholder="Notes from the household revisit..."
                          className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                        />
                      </div>

                      <label className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={authorizedConfirmed}
                          onChange={(e) => setAuthorizedConfirmed(e.target.checked)}
                          className="mt-0.5 rounded border-slate-300 text-[#0F2744] focus:ring-blue-600"
                        />
                        <span>
                          I confirm this revisit result reflects actual observed household campaign data (no invented or assumed medical decisions).
                        </span>
                      </label>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Change Audit Note (Optional)
                  </label>
                  <input
                    type="text"
                    value={updateNote}
                    onChange={(e) => setUpdateNote(e.target.value)}
                    placeholder="Reason for status change or reschedule..."
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs min-h-[42px]"
                  />
                </div>

                {modalError && (
                  <div className="flex items-center gap-2 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 px-3 py-2.5 text-xs text-rose-700 dark:text-rose-300">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{modalError}</span>
                  </div>
                )}

                <div className="flex flex-col sm:flex-row justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setSelectedTask(null)}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-xs font-semibold min-h-[44px]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0F2744] hover:bg-blue-900 disabled:opacity-60 text-white px-5 py-2.5 text-xs font-semibold min-h-[44px]"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>
                      {isSaving
                        ? 'Saving...'
                        : isOnline
                        ? 'Save Update'
                        : 'Save Offline Update (IndexedDB)'}
                    </span>
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-4">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                    Follow-up Change History
                  </h3>
                  {(!selectedTask.history || selectedTask.history.length === 0) ? (
                    <p className="text-xs text-slate-500">
                      Initial task created for {selectedTask.dueDate}.
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                      {selectedTask.history.map((entry) => (
                        <div
                          key={entry.id}
                          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 text-xs space-y-1"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold text-slate-900 dark:text-white">
                              {entry.action}
                            </span>
                            <span className="font-mono text-[11px] text-slate-500">
                              {entry.timestamp}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-600 dark:text-slate-300">
                            By {entry.actorName} ({entry.actorRole}) · Status:{' '}
                            {entry.previousStatus ? `${entry.previousStatus} → ` : ''}
                            <strong>{entry.newStatus}</strong>
                            {entry.newDueDate ? ` · Due: ${entry.newDueDate}` : ''}
                            {entry.revisitOutcome ? ` · Outcome: ${entry.revisitOutcome}` : ''}
                          </p>
                          {entry.note && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              Note: {entry.note}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                    Preserved Household Visit History ({selectedHouseholdPreviousVisits.length})
                  </h3>
                  {selectedHouseholdPreviousVisits.length === 0 ? (
                    <p className="text-xs text-slate-500">No field visits recorded yet.</p>
                  ) : (
                    <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                      {selectedHouseholdPreviousVisits.map((v) => (
                        <div
                          key={v.id}
                          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 text-xs flex flex-wrap items-center justify-between gap-2"
                        >
                          <div>
                            <p className="font-semibold text-slate-900 dark:text-white">
                              {v.visitDate} {v.visitTime ? `· ${v.visitTime}` : ''} ·{' '}
                              {v.outcomeStatus || v.verifiedStatus}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              Worker: {v.workerName} · {v.vaccinatedChildrenCount}/
                              {v.eligibleChildrenCount} vaccinated
                              {v.missedReason ? ` · ${v.missedReason}` : ''}
                            </p>
                          </div>
                          <StatusLabel status={v.verifiedStatus} />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </ModalShell>
      )}
    </div>
  );
};
