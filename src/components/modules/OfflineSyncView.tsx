'use client';

import React, { useState } from 'react';
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  CloudOff,
  Loader2,
  RefreshCw,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { FieldVisit, FollowUpTask } from '../../types/qatra';
import { StatusLabel } from '../ui/CommonUI';

interface OfflineSyncViewProps {
  isOnline: boolean;
  simulatedOffline: boolean;
  onToggleSimulatedOffline: (val: boolean) => void;
  visits: FieldVisit[];
  followUps: FollowUpTask[];
  lastSyncedAt: string;
  onSyncNow: () => Promise<void> | void;
}

export const OfflineSyncView: React.FC<OfflineSyncViewProps> = ({
  isOnline,
  simulatedOffline,
  onToggleSimulatedOffline,
  visits,
  followUps,
  lastSyncedAt,
  onSyncNow,
}) => {
  const [isSyncing, setIsSyncing] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const pendingVisits = visits.filter((v) => !v.synced);
  const pendingFollowUps = followUps.filter((f) => f.synced === false);
  const totalPending = pendingVisits.length + pendingFollowUps.length;

  const handleSync = async () => {
    setFeedback(null);
    if (!isOnline) {
      setFeedback({
        type: 'error',
        text: 'Cannot synchronize while offline. Restore internet connectivity or disable Offline Mode first.',
      });
      return;
    }
    setIsSyncing(true);
    try {
      await onSyncNow();
      setFeedback({
        type: 'success',
        text:
          totalPending > 0
            ? `${totalPending} queued IndexedDB record(s) synchronized.`
            : 'All local campaign records are already up to date.',
      });
    } finally {
      setIsSyncing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-[#0F2744] dark:text-white">
            Offline Status &amp; Sync Queue
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Monitor internet connectivity, queued local visits and follow-ups, and synchronization status
          </p>
        </div>

        <button
          type="button"
          onClick={() => onToggleSimulatedOffline(!simulatedOffline)}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[40px] whitespace-nowrap shrink-0"
        >
          {simulatedOffline ? (
            <Wifi className="w-4 h-4 text-emerald-600" />
          ) : (
            <WifiOff className="w-4 h-4 text-amber-600" />
          )}
          <span>{simulatedOffline ? 'Switch to Online Mode' : 'Preview Offline Mode'}</span>
        </button>
      </div>

      {/* 3 Status Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Internet Connection Status
          </p>
          <div className="mt-3 flex items-center gap-2.5">
            {isOnline ? (
              <>
                <Wifi className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                <span className="font-display text-lg font-bold text-emerald-700 dark:text-emerald-400">
                  Online &amp; Connected
                </span>
              </>
            ) : (
              <>
                <CloudOff className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                <span className="font-display text-lg font-bold text-amber-700 dark:text-amber-400">
                  Offline Mode
                </span>
              </>
            )}
          </div>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            {isOnline
              ? 'Browser reports active network connectivity.'
              : 'New visits and follow-up updates are saved to IndexedDB until reconnected.'}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Pending Synchronization Count
          </p>
          <p className="mt-2 font-display text-3xl font-bold text-[#0F2744] dark:text-white tabular-nums">
            {totalPending}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            {pendingVisits.length} visit(s) · {pendingFollowUps.length} follow-up update(s)
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Last Successful Sync
            </p>
            <p className="mt-2 font-mono text-base font-bold text-slate-900 dark:text-white">
              {lastSyncedAt}
            </p>
          </div>
          <button
            type="button"
            disabled={isSyncing}
            onClick={handleSync}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F2744] hover:bg-blue-900 disabled:opacity-70 text-white py-2.5 px-4 text-xs font-semibold min-h-[42px] cursor-pointer"
          >
            {isSyncing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Syncing Queue...</span>
              </>
            ) : (
              <>
                <RefreshCw className="w-4 h-4" />
                <span>Sync Now</span>
              </>
            )}
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-xs ${
            feedback.type === 'success'
              ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200'
              : 'border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Queued Records List */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Pending Local IndexedDB Queue
            </h2>
            <p className="text-xs text-slate-500">
              Automatically synchronizes with Supabase PostgreSQL when internet connectivity returns
            </p>
          </div>
        </div>
        {totalPending === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
            Zero pending records. All session visits and follow-up updates are synchronized.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {pendingVisits.map((v) => (
              <div key={v.id} className="px-5 py-3.5 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    <span className="font-mono text-xs text-blue-700 dark:text-blue-400 mr-2">
                      {v.householdCode}
                    </span>
                    {v.headOfHousehold}
                  </p>
                  <p className="text-xs text-slate-500">
                    Field Visit · {v.assignedArea} · {v.visitDate} · {v.vaccinatedChildrenCount}/
                    {v.eligibleChildrenCount} vaccinated
                  </p>
                </div>
                <StatusLabel status={v.verifiedStatus} />
              </div>
            ))}
            {pendingFollowUps.map((fu) => (
              <div key={fu.id} className="px-5 py-3.5 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                    <CalendarClock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <span className="font-mono text-xs text-blue-700 dark:text-blue-400">
                      {fu.householdCode}
                    </span>
                    <span>{fu.headOfHousehold}</span>
                  </p>
                  <p className="text-xs text-slate-500">
                    Follow-up Update · {fu.assignedArea} · Scheduled: {fu.dueDate} · {fu.reason}
                  </p>
                </div>
                <StatusLabel status={fu.status} />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
