'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Baby, Plus, Search } from 'lucide-react';
import { ChildRecord, Household } from '../../types/qatra';
import { EmptyState, ModalShell, StatusLabel } from '../ui/CommonUI';

interface ChildRecordsViewProps {
  childrenRecords: ChildRecord[];
  households: Household[];
  openAddModalTrigger?: boolean;
  onCloseExternalTrigger?: () => void;
  onAddChild: (child: Omit<ChildRecord, 'id'>) => Promise<boolean> | boolean | void;
}

export const ChildRecordsView: React.FC<ChildRecordsViewProps> = ({
  childrenRecords,
  households,
  openAddModalTrigger = false,
  onCloseExternalTrigger,
  onAddChild,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [showAdd, setShowAdd] = useState(false);

  const [childName, setChildName] = useState('');
  const [ageMonths, setAgeMonths] = useState('14');
  const [gender, setGender] = useState<'Male' | 'Female'>('Male');
  const [householdId, setHouseholdId] = useState(households[0]?.id || '');
  const [dosesReceived, setDosesReceived] = useState('1');
  const [fingerMarked, setFingerMarked] = useState(true);
  const [formError, setFormError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!householdId && households.length > 0) {
      setHouseholdId(households[0].id);
    }
  }, [households, householdId]);

  const isModalOpen = showAdd || openAddModalTrigger;

  const closeModal = () => {
    setShowAdd(false);
    setFormError('');
    onCloseExternalTrigger?.();
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return childrenRecords.filter((c) => {
      if (statusFilter !== 'all' && c.vaccinationStatus !== statusFilter) return false;
      if (q) {
        const hay = `${c.childName} ${c.guardianName} ${c.householdCode} ${c.assignedArea}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [childrenRecords, search, statusFilter]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    setFormError('');
    const age = Number(ageMonths);
    const doses = Number(dosesReceived);
    if (childName.trim().length < 2) {
      setFormError('Child name must be at least 2 characters.');
      return;
    }
    if (Number.isNaN(age) || age < 0 || age > 59) {
      setFormError('Polio campaign eligibility requires age between 0 and 59 months.');
      return;
    }
    const hh = households.find((h) => h.id === householdId) || households[0];
    if (!hh) {
      setFormError('Please add a household record first before adding a child record.');
      return;
    }

    setIsSaving(true);
    try {
      const result = await onAddChild({
        childName: childName.trim(),
        ageMonths: age,
        gender,
        householdId: hh.id,
        householdCode: hh.householdCode,
        guardianName: hh.headOfHousehold,
        assignedArea: hh.assignedArea,
        dosesReceived: Number.isNaN(doses) ? 1 : doses,
        lastDoseDate: fingerMarked ? new Date().toISOString().slice(0, 10) : '',
        fingerMarked,
        vaccinationStatus: fingerMarked ? 'Vaccinated' : 'Due',
      });
      if (result === false) {
        setFormError('Unable to save child record to database. Please try again.');
        return;
      }
      setChildName('');
      closeModal();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-[#0F2744] dark:text-white">
            Authorized Child Records
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Eligible children under 5 years linked to verified household registers
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-[#0F2744] hover:bg-blue-900 text-white px-4 py-2.5 text-xs font-semibold min-h-[44px] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Add Authorized Child Record</span>
        </button>
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search child name, guardian, or household ID..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 py-2 text-xs min-h-[40px]"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter child vaccination status"
          className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs min-h-[40px]"
        >
          <option value="all">All Vaccination Statuses</option>
          <option value="Vaccinated">Vaccinated</option>
          <option value="Due">Due</option>
          <option value="Missed">Missed</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Baby className="w-5 h-5" />}
          title="No records found"
          description={
            childrenRecords.length === 0
              ? 'No child records have been added yet.'
              : 'Register an authorized child record or adjust the search filters.'
          }
          actionLabel="Add Authorized Child Record"
          onAction={() => setShowAdd(true)}
        />
      ) : (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <th className="py-3.5 px-5">Child Name</th>
                  <th className="py-3.5 px-4">Age / Gender</th>
                  <th className="py-3.5 px-4">Household</th>
                  <th className="py-3.5 px-4">Area</th>
                  <th className="py-3.5 px-4 text-right">Doses</th>
                  <th className="py-3.5 px-4">Finger Mark</th>
                  <th className="py-3.5 px-5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {filtered.map((ch) => (
                  <tr key={ch.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                    <td className="py-3.5 px-5">
                      <p className="font-semibold text-slate-900 dark:text-white">{ch.childName}</p>
                      <p className="text-xs text-slate-500">Guardian: {ch.guardianName}</p>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                      {ch.ageMonths} mo · {ch.gender}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-blue-700 dark:text-blue-400">
                      {ch.householdCode}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-300">
                      {ch.assignedArea}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums">
                      {ch.dosesReceived}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-300">
                      {ch.fingerMarked ? 'Verified' : 'Not marked'}
                    </td>
                    <td className="py-3.5 px-5 text-right">
                      <StatusLabel status={ch.vaccinationStatus} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.map((ch) => (
              <div key={ch.id} className="p-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                    {ch.childName} ({ch.ageMonths} mo)
                  </p>
                  <p className="text-xs text-slate-500 truncate">
                    {ch.householdCode} · {ch.guardianName} · {ch.dosesReceived} doses
                  </p>
                </div>
                <StatusLabel status={ch.vaccinationStatus} />
              </div>
            ))}
          </div>
        </div>
      )}

      {isModalOpen && (
        <ModalShell
          title="Add Authorized Child Record"
          subtitle="Register eligible child under 59 months for polio tracking"
          onClose={closeModal}
        >
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                Child Full Name
              </label>
              <input
                type="text"
                value={childName}
                onChange={(e) => setChildName(e.target.value)}
                placeholder="Child full name"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs min-h-[40px]"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Age (Months, 0–59)
                </label>
                <input
                  type="number"
                  min={0}
                  max={59}
                  value={ageMonths}
                  onChange={(e) => setAgeMonths(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs tabular-nums min-h-[40px]"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Gender
                </label>
                <select
                  value={gender}
                  onChange={(e) => setGender(e.target.value as 'Male' | 'Female')}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs min-h-[40px]"
                >
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                Linked Household
              </label>
              <select
                value={householdId}
                onChange={(e) => setHouseholdId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs min-h-[40px]"
              >
                {households.length === 0 ? (
                  <option value="">No households found — add a household first</option>
                ) : (
                  households.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.householdCode} — {h.headOfHousehold}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3 items-center">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Total OPV Doses
                </label>
                <input
                  type="number"
                  min={0}
                  max={25}
                  value={dosesReceived}
                  onChange={(e) => setDosesReceived(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs tabular-nums min-h-[40px]"
                />
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 pt-4 cursor-pointer">
                <input
                  type="checkbox"
                  checked={fingerMarked}
                  onChange={(e) => setFingerMarked(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-blue-700"
                />
                <span>Finger mark verified</span>
              </label>
            </div>

            {formError && <p className="text-xs text-rose-600">{formError}</p>}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={closeModal}
                className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="rounded-xl bg-[#0F2744] hover:bg-blue-900 disabled:opacity-60 text-white px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                {isSaving ? 'Saving...' : 'Save Child Record'}
              </button>
            </div>
          </form>
        </ModalShell>
      )}
    </div>
  );
};
