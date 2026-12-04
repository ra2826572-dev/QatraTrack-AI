'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  CloudOff,
  CloudUpload,
  Edit3,
  FileCheck2,
  History,
  Loader2,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  UserCheck,
  Wifi,
  X,
} from 'lucide-react';
import { MISSED_VISIT_REASONS } from '../../data/mockData';
import {
  Campaign,
  FieldVisit,
  Household,
  RolePermissionMatrix,
  UserAccount,
  VisitOutcomeStatus,
} from '../../types/qatra';
import {
  canUserCorrectVisit,
  canUserRecordVisitForHousehold,
  findDuplicateVisit,
  validateFieldVisitInput,
} from '../../services/dataService';
import { EmptyState, KpiCard, StatusLabel } from '../ui/CommonUI';

interface FieldVisitsViewProps {
  currentUser: UserAccount;
  roleMatrix: RolePermissionMatrix[];
  households: Household[];
  campaigns: Campaign[];
  visits: FieldVisit[];
  preselectedHouseholdId?: string;
  isOnline: boolean;
  onSaveVisit: (visit: Omit<FieldVisit, 'id'>) => Promise<boolean> | boolean;
  onCorrectVisit: (id: string, patch: Partial<FieldVisit>, reason: string) => Promise<boolean> | boolean;
  onSyncPendingNow: () => Promise<void> | void;
}

function getTodayDateString(): string {
  return new Date().toISOString().slice(0, 10);
}

function getCurrentTimeString(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

export const FieldVisitsView: React.FC<FieldVisitsViewProps> = ({
  currentUser,
  roleMatrix,
  households,
  campaigns,
  visits,
  preselectedHouseholdId,
  isOnline,
  onSaveVisit,
  onCorrectVisit,
  onSyncPendingNow,
}) => {
  const todayStr = getTodayDateString();

  // Form state
  const [editingVisit, setEditingVisit] = useState<FieldVisit | null>(null);
  const [householdId, setHouseholdId] = useState(
    preselectedHouseholdId || households[0]?.id || ''
  );
  const [campaignId, setCampaignId] = useState(
    campaigns.find((c) => c.status === 'Active')?.id ||
      campaigns[0]?.id ||
      'general-polio-round'
  );
  const [visitDate, setVisitDate] = useState(todayStr);
  const [visitTime, setVisitTime] = useState(getCurrentTimeString());
  const [eligibleCount, setEligibleCount] = useState('');
  const [outcomeStatus, setOutcomeStatus] = useState<VisitOutcomeStatus>('Completed');
  const [vaccinatedStatus, setVaccinatedStatus] = useState<
    '' | 'Verified Vaccinated' | 'Partially Vaccinated' | 'Not Vaccinated'
  >('');
  const [vaccinatedChildrenCount, setVaccinatedChildrenCount] = useState('');
  const [missedReason, setMissedReason] = useState(MISSED_VISIT_REASONS[0]);
  const [followUpRequired, setFollowUpRequired] = useState(false);
  const [followUpDate, setFollowUpDate] = useState('');
  const [notes, setNotes] = useState('');
  const [correctionReason, setCorrectionReason] = useState('');
  const [authorizedConfirmed, setAuthorizedConfirmed] = useState(false);

  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);

  // Visit History filters
  const [historySearch, setHistorySearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [historyFilter, setHistoryFilter] = useState<
    'all' | 'Completed' | 'Household Closed' | 'Revisit Required' | 'pending-sync' | 'synced'
  >('all');

  // Keep selected household synced with external navigation preselection
  useEffect(() => {
    if (preselectedHouseholdId && !editingVisit) {
      setHouseholdId(preselectedHouseholdId);
      const hh = households.find((h) => h.id === preselectedHouseholdId);
      if (hh) {
        setEligibleCount(String(hh.eligibleChildrenCount));
        if (hh.campaignId) setCampaignId(hh.campaignId);
      }
    }
  }, [preselectedHouseholdId, households, editingVisit]);

  // Default household/campaign if list updates from empty
  useEffect(() => {
    if (!householdId && households.length > 0) {
      const first = households[0];
      setHouseholdId(first.id);
      setEligibleCount(String(first.eligibleChildrenCount));
      if (first.campaignId && !campaignId) setCampaignId(first.campaignId);
    }
  }, [households, householdId, campaignId]);

  useEffect(() => {
    if (campaigns.length > 0 && (!campaignId || campaignId === 'general-polio-round')) {
      const active = campaigns.find((c) => c.status === 'Active') || campaigns[0];
      setCampaignId(active.id);
    } else if (campaigns.length === 0 && !campaignId) {
      setCampaignId('general-polio-round');
    }
  }, [campaigns, campaignId]);

  const selectedHousehold = useMemo(
    () => households.find((h) => h.id === householdId),
    [households, householdId]
  );
  const selectedCampaign = useMemo(() => {
    const found = campaigns.find((c) => c.id === campaignId);
    if (found) return found;
    if (campaigns.length === 0 || campaignId === 'general-polio-round') {
      return {
        id: 'general-polio-round',
        name: 'General Polio Round',
        code: 'POLIO-ACTIVE',
        status: 'Active' as const,
      };
    }
    return undefined;
  }, [campaigns, campaignId]);

  // Automatically identify the assigned worker for the selected household
  const assignedWorkerDisplay = useMemo(() => {
    if (!selectedHousehold) {
      return currentUser.role === 'worker' ? currentUser.name : 'Select a household';
    }
    if (
      selectedHousehold.assignedWorkerName &&
      selectedHousehold.assignedWorkerName !== 'Unassigned'
    ) {
      return selectedHousehold.assignedWorkerName;
    }
    return currentUser.role === 'worker' ? currentUser.name : 'Unassigned';
  }, [selectedHousehold, currentUser]);

  const canRecordForSelected = useMemo(
    () => canUserRecordVisitForHousehold(currentUser, roleMatrix, selectedHousehold),
    [currentUser, roleMatrix, selectedHousehold]
  );

  const duplicateVisit = useMemo(() => {
    if (!householdId || !campaignId || !visitDate) return undefined;
    return findDuplicateVisit(visits, householdId, campaignId, visitDate, editingVisit?.id);
  }, [visits, householdId, campaignId, visitDate, editingVisit]);

  // Daily Visit Statistics
  const dailyStats = useMemo(() => {
    const todays = visits.filter((v) => v.visitDate === todayStr);
    const completedToday = todays.filter(
      (v) => (v.outcomeStatus || (v.verifiedStatus === 'Verified Vaccinated' ? 'Completed' : 'Revisit Required')) === 'Completed'
    ).length;
    const closedOrRevisitToday = todays.length - completedToday;
    const pendingSyncCount = visits.filter((v) => !v.synced).length;
    const syncedCount = visits.filter((v) => v.synced).length;
    return {
      todaysTotal: todays.length,
      completedToday,
      closedOrRevisitToday,
      pendingSyncCount,
      syncedCount,
    };
  }, [visits, todayStr]);

  // Filtered Visit History
  const filteredVisits = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return visits
      .filter((v) => {
        const outcome: VisitOutcomeStatus =
          v.outcomeStatus ||
          (v.verifiedStatus === 'Verified Vaccinated' ? 'Completed' : 'Revisit Required');
        if (historyFilter === 'pending-sync' && v.synced) return false;
        if (historyFilter === 'synced' && !v.synced) return false;
        if (
          (historyFilter === 'Completed' ||
            historyFilter === 'Household Closed' ||
            historyFilter === 'Revisit Required') &&
          outcome !== historyFilter
        ) {
          return false;
        }
        if (dateFrom && v.visitDate < dateFrom) return false;
        if (dateTo && v.visitDate > dateTo) return false;
        if (q) {
          const hay = [
            v.householdCode,
            v.headOfHousehold,
            v.assignedArea,
            v.workerName,
            v.campaignName,
            v.missedReason || '',
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const dateCmp = b.visitDate.localeCompare(a.visitDate);
        if (dateCmp !== 0) return dateCmp;
        return (b.visitTime || '').localeCompare(a.visitTime || '');
      });
  }, [visits, historySearch, dateFrom, dateTo, historyFilter]);

  const handleHouseholdChange = (id: string) => {
    setHouseholdId(id);
    setError('');
    setSuccessMsg('');
    const hh = households.find((h) => h.id === id);
    if (hh) {
      setEligibleCount(String(hh.eligibleChildrenCount));
      if (hh.campaignId) setCampaignId(hh.campaignId);
    }
  };

  const handleOutcomeSelect = (nextOutcome: VisitOutcomeStatus) => {
    setOutcomeStatus(nextOutcome);
    setError('');
    if (nextOutcome === 'Household Closed') {
      setVaccinatedStatus('Not Vaccinated');
      setVaccinatedChildrenCount('0');
      setMissedReason('Locked Home');
      setFollowUpRequired(true);
    } else if (nextOutcome === 'Revisit Required') {
      if (vaccinatedStatus === 'Verified Vaccinated') {
        setVaccinatedStatus('');
      }
      setFollowUpRequired(true);
    }
  };

  const startCorrection = (visit: FieldVisit) => {
    setEditingVisit(visit);
    setHouseholdId(visit.householdId);
    setCampaignId(visit.campaignId || (campaigns.length === 0 ? 'general-polio-round' : ''));
    setVisitDate(visit.visitDate);
    setVisitTime(visit.visitTime || getCurrentTimeString());
    setEligibleCount(String(visit.eligibleChildrenCount));
    setOutcomeStatus(
      visit.outcomeStatus ||
        (visit.verifiedStatus === 'Verified Vaccinated' ? 'Completed' : 'Revisit Required')
    );
    setVaccinatedStatus(visit.verifiedStatus);
    setVaccinatedChildrenCount(String(visit.vaccinatedChildrenCount));
    setMissedReason(visit.missedReason || MISSED_VISIT_REASONS[0]);
    setFollowUpRequired(visit.followUpRequired);
    setFollowUpDate(visit.followUpDate || '');
    setNotes(visit.notes || '');
    setCorrectionReason('');
    setAuthorizedConfirmed(true);
    setError('');
    setSuccessMsg('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const resetFormToNew = () => {
    setEditingVisit(null);
    setVisitDate(todayStr);
    setVisitTime(getCurrentTimeString());
    setOutcomeStatus('Completed');
    setVaccinatedStatus('');
    setVaccinatedChildrenCount('');
    setMissedReason(MISSED_VISIT_REASONS[0]);
    setFollowUpRequired(false);
    setFollowUpDate('');
    setNotes('');
    setCorrectionReason('');
    setAuthorizedConfirmed(false);
    setError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    setError('');
    setSuccessMsg('');

    if (!selectedHousehold) {
      setError('Please select an assigned household.');
      return;
    }

    if (!editingVisit && !canRecordForSelected) {
      setError(
        'Access denied: you are only authorized to record visits for households assigned to you.'
      );
      return;
    }

    if (editingVisit && !canUserCorrectVisit(currentUser, roleMatrix, editingVisit, households)) {
      setError('Access denied: you are not authorized to correct this visit record.');
      return;
    }

    const elig = eligibleCount.trim() === '' ? -1 : Number(eligibleCount);
    let vacc = -1;
    if (outcomeStatus === 'Household Closed' || vaccinatedStatus === 'Not Vaccinated') {
      vacc = 0;
    } else if (vaccinatedChildrenCount.trim() !== '') {
      vacc = Number(vaccinatedChildrenCount);
    }

    const resolvedCampaign = selectedCampaign || {
      id: 'general-polio-round',
      name: 'General Polio Round',
    };

    const validation = validateFieldVisitInput(
      {
        householdId: selectedHousehold.id,
        campaignId: resolvedCampaign.id,
        visitDate,
        visitTime,
        eligibleChildrenCount: elig,
        vaccinatedChildrenCount: vacc,
        outcomeStatus,
        verifiedStatus: vaccinatedStatus,
        missedReason:
          outcomeStatus !== 'Completed' || vaccinatedStatus !== 'Verified Vaccinated'
            ? missedReason
            : undefined,
        followUpRequired,
        followUpDate: followUpRequired ? followUpDate : undefined,
        notes: notes.trim() || undefined,
        authorizedConfirmed,
        correctionReason: editingVisit ? correctionReason : undefined,
      },
      visits,
      editingVisit?.id
    );

    if (!validation.valid) {
      setError(validation.error || 'Please check all required visit fields.');
      return;
    }

    setIsSaving(true);
    try {
      if (editingVisit) {
        const ok = await onCorrectVisit(
          editingVisit.id,
          {
            campaignId: resolvedCampaign.id,
            campaignName: resolvedCampaign.name,
            visitDate,
            visitTime,
            eligibleChildrenCount: elig,
            vaccinatedChildrenCount: vacc,
            outcomeStatus,
            verifiedStatus: vaccinatedStatus as FieldVisit['verifiedStatus'],
            missedReason:
              outcomeStatus !== 'Completed' || vaccinatedStatus !== 'Verified Vaccinated'
                ? missedReason
                : undefined,
            followUpRequired,
            followUpDate: followUpRequired ? followUpDate : undefined,
            notes: notes.trim() || undefined,
            synced: isOnline,
          },
          correctionReason.trim()
        );
        if (ok) {
          const code = selectedHousehold.householdCode;
          resetFormToNew();
          setSuccessMsg(`Authorized correction saved for ${code}.`);
        }
      } else {
        const workerId = selectedHousehold.assignedWorkerId || currentUser.id;
        const workerName =
          selectedHousehold.assignedWorkerName &&
          selectedHousehold.assignedWorkerName !== 'Unassigned'
            ? selectedHousehold.assignedWorkerName
            : currentUser.name;

        const ok = await onSaveVisit({
          householdId: selectedHousehold.id,
          householdCode: selectedHousehold.householdCode,
          headOfHousehold: selectedHousehold.headOfHousehold,
          assignedArea: selectedHousehold.assignedArea,
          campaignId: resolvedCampaign.id,
          campaignName: resolvedCampaign.name,
          visitDate,
          visitTime,
          workerId,
          workerName,
          eligibleChildrenCount: elig,
          vaccinatedChildrenCount: vacc,
          outcomeStatus,
          verifiedStatus: vaccinatedStatus as FieldVisit['verifiedStatus'],
          missedReason:
            outcomeStatus !== 'Completed' || vaccinatedStatus !== 'Verified Vaccinated'
              ? missedReason
              : undefined,
          followUpRequired,
          followUpDate: followUpRequired ? followUpDate : undefined,
          notes: notes.trim() || undefined,
          synced: isOnline,
          authorizedConfirmed: true,
        });

        if (ok) {
          const code = selectedHousehold.householdCode;
          resetFormToNew();
          setSuccessMsg(
            isOnline
              ? `Visit saved for ${code} and marked synced.`
              : `Offline mode: Visit for ${code} saved to IndexedDB queue and will auto-sync when internet returns.`
          );
        }
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleManualSync = async () => {
    if (!isOnline || isSyncing || dailyStats.pendingSyncCount === 0) return;
    setIsSyncing(true);
    try {
      await onSyncPendingNow();
    } finally {
      setIsSyncing(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Connection Pill */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-[#0F2744] dark:text-white">
            Field Visits &amp; Offline Register
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Record observed campaign household visits with automatic offline saving and audit tracking
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold ${
              isOnline
                ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                : 'border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
            }`}
          >
            {isOnline ? <Wifi className="w-4 h-4" /> : <CloudOff className="w-4 h-4" />}
            <span>
              {isOnline ? 'Online · Auto-Sync Active' : 'Offline · Saving to IndexedDB'}
            </span>
          </div>

          {dailyStats.pendingSyncCount > 0 && isOnline && (
            <button
              type="button"
              onClick={handleManualSync}
              disabled={isSyncing}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F2744] hover:bg-blue-900 text-white px-3.5 py-2 text-xs font-semibold min-h-[40px] cursor-pointer"
            >
              {isSyncing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CloudUpload className="w-3.5 h-3.5" />
              )}
              <span>Sync Pending ({dailyStats.pendingSyncCount})</span>
            </button>
          )}
        </div>
      </div>

      {/* Daily Visit Statistics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <KpiCard
          label="Today's Visits"
          value={dailyStats.todaysTotal}
          subtitle={`Date: ${todayStr}`}
          icon={<ClipboardCheck className="w-5 h-5" />}
          accentTone="navy"
        />
        <KpiCard
          label="Completed Today"
          value={dailyStats.completedToday}
          subtitle="Observed completed entries"
          icon={<CheckCircle2 className="w-5 h-5" />}
          accentTone="emerald"
        />
        <KpiCard
          label="Closed / Revisit Today"
          value={dailyStats.closedOrRevisitToday}
          subtitle="Follow-up or closed homes"
          icon={<Clock className="w-5 h-5" />}
          accentTone="amber"
        />
        <KpiCard
          label="Sync Status"
          value={dailyStats.pendingSyncCount > 0 ? `${dailyStats.pendingSyncCount} Pending` : 'Synced'}
          subtitle={`${dailyStats.syncedCount} synced total`}
          icon={
            dailyStats.pendingSyncCount > 0 ? (
              <RefreshCw className="w-5 h-5" />
            ) : (
              <CloudUpload className="w-5 h-5" />
            )
          }
          accentTone={dailyStats.pendingSyncCount > 0 ? 'amber' : 'blue'}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Visit Recording / Correction Form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h2 className="font-display text-base font-bold text-[#0F2744] dark:text-white">
                {editingVisit
                  ? `Authorized Correction · ${editingVisit.householdCode}`
                  : 'Record Field Visit'}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Enter observed figures directly from the approved campaign form
              </p>
            </div>
            {editingVisit && (
              <button
                type="button"
                onClick={resetFormToNew}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Cancel Correction</span>
              </button>
            )}
          </div>

          {/* Household Selection & Auto-Identified Assigned Worker */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                Assigned Household *
              </label>
              <select
                value={householdId}
                disabled={Boolean(editingVisit)}
                onChange={(e) => handleHouseholdChange(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-xs sm:text-sm text-slate-900 dark:text-white min-h-[48px] disabled:opacity-70"
              >
                {households.length === 0 ? (
                  <option value="">No assigned households found</option>
                ) : (
                  households.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.householdCode} — {h.headOfHousehold} ({h.assignedArea})
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                Campaign *
              </label>
              <select
                value={campaignId}
                onChange={(e) => setCampaignId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-xs sm:text-sm text-slate-900 dark:text-white min-h-[48px]"
              >
                {campaigns.length === 0 ? (
                  <option value="general-polio-round">
                    General Polio Round (Active)
                  </option>
                ) : (
                  campaigns.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} — {c.name} ({c.status})
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          {/* Automatically Identified Worker & Area Strip */}
          <div className="rounded-xl border border-blue-100 dark:border-slate-800 bg-blue-50/60 dark:bg-slate-950 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-[#0F2744] dark:text-blue-300 font-semibold">
              <UserCheck className="w-4 h-4 shrink-0" />
              <span>Assigned Worker: {assignedWorkerDisplay}</span>
            </div>
            {selectedHousehold && (
              <span className="text-slate-600 dark:text-slate-400">
                Sector: {selectedHousehold.assignedArea} · Registered Eligible:{' '}
                <strong className="tabular-nums">{selectedHousehold.eligibleChildrenCount}</strong>
              </span>
            )}
          </div>

          {/* Duplicate Visit Warning */}
          {duplicateVisit && !editingVisit && (
            <div className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/40 p-3.5 text-xs text-amber-900 dark:text-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  A visit for <strong>{duplicateVisit.householdCode}</strong> in this campaign on{' '}
                  <strong className="font-mono">{visitDate}</strong> has already been recorded. Duplicate submissions are blocked.
                </span>
              </div>
              {canUserCorrectVisit(currentUser, roleMatrix, duplicateVisit, households) && (
                <button
                  type="button"
                  onClick={() => startCorrection(duplicateVisit)}
                  className="shrink-0 rounded-lg bg-amber-700 hover:bg-amber-800 text-white px-3 py-1.5 text-xs font-semibold cursor-pointer"
                >
                  Correct Existing Visit
                </button>
              )}
            </div>
          )}

          {/* Visit Date & Visit Time */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                Visit Date *
              </label>
              <input
                type="date"
                value={visitDate}
                onChange={(e) => setVisitDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-xs sm:text-sm text-slate-900 dark:text-white min-h-[48px]"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                Visit Time *
              </label>
              <input
                type="time"
                value={visitTime}
                onChange={(e) => setVisitTime(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-xs sm:text-sm text-slate-900 dark:text-white min-h-[48px]"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                Eligible Children (Form) *
              </label>
              <input
                type="number"
                min={0}
                max={20}
                step={1}
                value={eligibleCount}
                onChange={(e) => setEligibleCount(e.target.value)}
                placeholder="0–20"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-xs sm:text-sm tabular-nums text-slate-900 dark:text-white min-h-[48px]"
                required
              />
            </div>
          </div>

          {/* Visit Outcome Status (Large Touch-Friendly Buttons) */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
              Visit Status *
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {(['Completed', 'Household Closed', 'Revisit Required'] as VisitOutcomeStatus[]).map(
                (st) => {
                  const active = outcomeStatus === st;
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => handleOutcomeSelect(st)}
                      className={`rounded-xl border px-3 py-3 text-xs sm:text-sm font-semibold transition-colors min-h-[48px] cursor-pointer ${
                        active
                          ? 'border-[#0F2744] bg-[#0F2744] text-white shadow-xs'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      {st}
                    </button>
                  );
                }
              )}
            </div>
          </div>

          {/* Explicit Campaign Form Outcome (Never auto-invented) */}
          {outcomeStatus !== 'Household Closed' && (
            <div className="space-y-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950 p-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                  Observed Campaign Form Result * (Select explicitly)
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {(
                    ['Verified Vaccinated', 'Partially Vaccinated', 'Not Vaccinated'] as const
                  ).map((res) => {
                    const active = vaccinatedStatus === res;
                    return (
                      <button
                        key={res}
                        type="button"
                        onClick={() => {
                          setVaccinatedStatus(res);
                          if (res === 'Not Vaccinated') {
                            setVaccinatedChildrenCount('0');
                            setFollowUpRequired(true);
                          } else if (res === 'Partially Vaccinated') {
                            setFollowUpRequired(true);
                          }
                        }}
                        className={`rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors min-h-[46px] cursor-pointer ${
                          active
                            ? 'border-blue-700 bg-blue-50 dark:bg-blue-950/70 text-[#0F2744] dark:text-white'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        {res}
                      </button>
                    );
                  })}
                </div>
              </div>

              {vaccinatedStatus && vaccinatedStatus !== 'Not Vaccinated' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    Observed Vaccinated Children Count *
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={Number(eligibleCount) || 20}
                    step={1}
                    value={vaccinatedChildrenCount}
                    onChange={(e) => setVaccinatedChildrenCount(e.target.value)}
                    placeholder="Enter observed count from campaign form"
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-xs sm:text-sm tabular-nums min-h-[46px]"
                    required
                  />
                </div>
              )}
            </div>
          )}

          {/* Missed Visit Reason */}
          {(outcomeStatus !== 'Completed' ||
            (vaccinatedStatus !== '' && vaccinatedStatus !== 'Verified Vaccinated')) && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                Missed / Incomplete Visit Reason *
              </label>
              <select
                value={missedReason}
                onChange={(e) => setMissedReason(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-xs sm:text-sm min-h-[48px]"
              >
                {MISSED_VISIT_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Follow-up Toggle + Date */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950 p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
                  Follow-up Required
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Schedules a follow-up revisit task automatically when saved
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={followUpRequired}
                onClick={() => setFollowUpRequired((prev) => !prev)}
                className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                  followUpRequired ? 'bg-[#0F2744]' : 'bg-slate-300 dark:bg-slate-700'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-6 w-6 rounded-full bg-white shadow-xs transition-transform ${
                    followUpRequired ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {followUpRequired && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Follow-up Date *
                </label>
                <input
                  type="date"
                  value={followUpDate}
                  onChange={(e) => setFollowUpDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-xs sm:text-sm min-h-[46px]"
                  required
                />
              </div>
            )}
          </div>

          {editingVisit && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                Reason for Authorized Correction * (Logged to Audit Trail)
              </label>
              <input
                type="text"
                value={correctionReason}
                onChange={(e) => setCorrectionReason(e.target.value)}
                placeholder="Explain why this visit record is being corrected"
                className="w-full rounded-xl border border-amber-300 dark:border-amber-800 bg-white dark:bg-slate-950 px-3 py-2.5 text-xs sm:text-sm min-h-[46px]"
                required
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
              Official Verification Notes (Optional)
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Campaign slip notes or factual observation remarks..."
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-xs sm:text-sm"
            />
          </div>

          <label className="flex items-start gap-2.5 rounded-xl border border-blue-100 dark:border-slate-800 bg-blue-50/50 dark:bg-slate-950 p-3 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={authorizedConfirmed}
              onChange={(e) => setAuthorizedConfirmed(e.target.checked)}
              className="mt-0.5 w-4 h-4 rounded border-slate-300 accent-[#0F2744]"
            />
            <span className="inline-flex items-center gap-1.5 leading-snug">
              <FileCheck2 className="w-4 h-4 text-[#0F2744] dark:text-blue-400 shrink-0" />
              <span>
                I confirm these entries match observed campaign form records with no estimated or invented medical data.
              </span>
            </span>
          </label>

          {error && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {successMsg && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={isSaving || (Boolean(duplicateVisit) && !editingVisit)}
            className="w-full rounded-xl bg-[#0F2744] hover:bg-blue-900 disabled:opacity-60 text-white py-3.5 px-4 text-sm font-semibold flex items-center justify-center gap-2 transition-colors min-h-[52px] cursor-pointer shadow-xs"
          >
            {isSaving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Saving Visit Record...</span>
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                <span>
                  {editingVisit
                    ? 'Save Authorized Correction'
                    : isOnline
                    ? 'Save Visit Record'
                    : 'Save Offline to IndexedDB'}
                </span>
              </>
            )}
          </button>
        </form>

        {/* Visit History, Search & Date Filters */}
        <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <History className="w-4 h-4 text-[#0F2744] dark:text-blue-400" />
                <div>
                  <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                    Visit History ({filteredVisits.length})
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Role-scoped visits with sync &amp; audit trail
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1 rounded-md border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/60 px-2 py-0.5 text-[10px] font-semibold text-[#0F2744] dark:text-blue-300">
                <ShieldCheck className="w-3 h-3" />
                <span className="capitalize">{currentUser.role}</span>
              </span>
            </div>

            {/* Search Input */}
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder="Search household ID, area, worker, campaign..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 py-2 text-xs min-h-[40px]"
              />
            </div>

            {/* Date & Outcome Filters */}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                  From Date
                </label>
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs min-h-[38px]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                  To Date
                </label>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs min-h-[38px]"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <select
                value={historyFilter}
                onChange={(e) => setHistoryFilter(e.target.value as typeof historyFilter)}
                aria-label="Filter visits by status or sync"
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs min-h-[38px]"
              >
                <option value="all">All Statuses &amp; Sync</option>
                <option value="Completed">Completed</option>
                <option value="Household Closed">Household Closed</option>
                <option value="Revisit Required">Revisit Required</option>
                <option value="pending-sync">Pending Sync Only</option>
                <option value="synced">Synced Only</option>
              </select>

              <div className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setDateFrom(todayStr);
                    setDateTo(todayStr);
                  }}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Today
                </button>
                {(historySearch || dateFrom || dateTo || historyFilter !== 'all') && (
                  <button
                    type="button"
                    onClick={() => {
                      setHistorySearch('');
                      setDateFrom('');
                      setDateTo('');
                      setHistoryFilter('all');
                    }}
                    className="font-semibold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[680px] overflow-y-auto">
            {filteredVisits.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  icon={<ClipboardCheck className="w-5 h-5" />}
                  title="No records found"
                  description={
                    visits.length === 0
                      ? 'No field visits have been recorded yet.'
                      : 'No visits match your current search or date filters.'
                  }
                />
              </div>
            ) : (
              filteredVisits.map((v) => {
                const canCorrect = canUserCorrectVisit(currentUser, roleMatrix, v, households);
                return (
                  <div key={v.id} className="p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-[#0F2744] dark:text-blue-400">
                            {v.householdCode}
                          </span>
                          <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {v.headOfHousehold}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {v.assignedArea} · Worker: {v.workerName}
                        </p>
                      </div>
                      <StatusLabel status={v.outcomeStatus || v.verifiedStatus} />
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                        <Calendar className="w-3 h-3 text-slate-400" />
                        <span>
                          {v.visitDate}
                          {v.visitTime ? ` ${v.visitTime}` : ''}
                        </span>
                      </span>
                      <span>· {v.campaignName}</span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-0.5">
                      <div className="space-x-2">
                        <span className="font-mono text-slate-700 dark:text-slate-200 tabular-nums">
                          Observed: {v.vaccinatedChildrenCount}/{v.eligibleChildrenCount}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className="text-slate-600 dark:text-slate-300">
                          {v.verifiedStatus}
                        </span>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                          v.synced
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {v.synced ? (
                          <>
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Synced</span>
                          </>
                        ) : (
                          <>
                            <CloudOff className="w-3 h-3" />
                            <span>Pending Sync</span>
                          </>
                        )}
                      </span>
                    </div>

                    {v.missedReason && (
                      <p className="text-[11px] text-amber-700 dark:text-amber-400">
                        Reason: {v.missedReason}
                        {v.followUpDate ? ` · Follow-up: ${v.followUpDate}` : ''}
                      </p>
                    )}

                    {v.correctedBy && (
                      <p className="text-[11px] text-blue-700 dark:text-blue-400">
                        Corrected by {v.correctedBy}: {v.correctionReason}
                      </p>
                    )}

                    {canCorrect && (
                      <div className="pt-1 flex justify-end">
                        <button
                          type="button"
                          onClick={() => startCorrection(v)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-blue-50 dark:hover:bg-slate-800 min-h-[36px] cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Correct Entry</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
