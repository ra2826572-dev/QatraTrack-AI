'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowUpDown,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardPlus,
  Clock,
  Download,
  Edit3,
  Eye,
  FileCheck2,
  History,
  Home,
  Lock,
  MapPin,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import {
  AreaSector,
  Campaign,
  ChildRecord,
  FieldVisit,
  Household,
  RolePermissionMatrix,
  UserAccount,
  VisitStatus,
} from '../../types/qatra';
import {
  canUserArchiveHouseholds,
  canUserManageHouseholds,
  generateNextHouseholdCode,
  getAuthorizedWorkersForAssignment,
  validateOfficialHouseholdInput,
} from '../../services/dataService';
import { EmptyState, KpiCard, ModalShell, StatusLabel } from '../ui/CommonUI';

interface HouseholdsViewProps {
  currentUser: UserAccount;
  roleMatrix: RolePermissionMatrix[];
  allHouseholdsForIdCheck: Household[];
  households: Household[];
  childrenRecords: ChildRecord[];
  visits: FieldVisit[];
  campaigns: Campaign[];
  areas: AreaSector[];
  users: UserAccount[];
  globalSearch?: string;
  selectedHouseholdModal: Household | null;
  onSelectHouseholdModal: (hh: Household | null) => void;
  onAddHousehold: (hh: Omit<Household, 'id'>) => void;
  onEditHousehold: (id: string, patch: Partial<Household>) => void;
  onArchiveHousehold: (id: string) => void;
  onRestoreHousehold: (id: string) => void;
  onRecordVisitForHousehold: (householdId: string) => void;
}

type SortField =
  | 'householdCode'
  | 'assignedArea'
  | 'eligibleChildrenCount'
  | 'lastVisitDate'
  | 'visitStatus';

type ArchiveScope = 'active' | 'archived' | 'all';

const VISIT_STATUS_OPTIONS: VisitStatus[] = [
  'Completed',
  'Pending',
  'Revisit Required',
  'Locked Home',
  'Refusal Logged',
];

export const HouseholdsView: React.FC<HouseholdsViewProps> = ({
  currentUser,
  roleMatrix,
  allHouseholdsForIdCheck,
  households,
  childrenRecords,
  visits,
  campaigns,
  areas,
  users,
  globalSearch = '',
  selectedHouseholdModal,
  onSelectHouseholdModal,
  onAddHousehold,
  onEditHousehold,
  onArchiveHousehold,
  onRestoreHousehold,
  onRecordVisitForHousehold,
}) => {
  const canManage = useMemo(
    () => canUserManageHouseholds(currentUser, roleMatrix),
    [currentUser, roleMatrix]
  );
  const canArchive = useMemo(
    () => canUserArchiveHouseholds(currentUser, roleMatrix),
    [currentUser, roleMatrix]
  );
  const authorizedWorkers = useMemo(
    () => getAuthorizedWorkersForAssignment(currentUser, users, areas),
    [currentUser, users, areas]
  );

  // Filters, sorting, pagination state
  const [search, setSearch] = useState('');
  const [campaignFilter, setCampaignFilter] = useState('all');
  const [areaFilter, setAreaFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [archiveScope, setArchiveScope] = useState<ArchiveScope>('active');
  const [sortField, setSortField] = useState<SortField>('householdCode');
  const [sortAsc, setSortAsc] = useState(true);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Add / Edit modal state
  const [showFormModal, setShowFormModal] = useState(false);
  const [editingHousehold, setEditingHousehold] = useState<Household | null>(null);
  const [formError, setFormError] = useState('');
  const [formCode, setFormCode] = useState('');
  const [formCampaignId, setFormCampaignId] = useState('');
  const [formArea, setFormArea] = useState('');
  const [formWorkerId, setFormWorkerId] = useState('');
  const [formHead, setFormHead] = useState('');
  const [formAddress, setFormAddress] = useState('');
  const [formRegistryRef, setFormRegistryRef] = useState('');
  const [formChildrenCount, setFormChildrenCount] = useState('1');
  const [formGpsTag, setFormGpsTag] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [formAuthorizedConfirmed, setFormAuthorizedConfirmed] = useState(false);

  // Archive / Restore confirmation inside details or row modal
  const [confirmArchiveTarget, setConfirmArchiveTarget] = useState<{
    household: Household;
    mode: 'archive' | 'restore';
  } | null>(null);

  // Keep Worker role locked to non-archived records
  useEffect(() => {
    if (!canArchive && archiveScope !== 'active') {
      setArchiveScope('active');
    }
  }, [canArchive, archiveScope]);

  // Distinct areas across registered AreaSectors + existing authorized households
  const availableAreaNames = useMemo(() => {
    const names = new Set<string>();
    areas.forEach((a) => {
      if (
        currentUser.role !== 'supervisor' ||
        a.supervisorName.toLowerCase() === currentUser.name.toLowerCase() ||
        areas.every((ar) => ar.supervisorName !== currentUser.name)
      ) {
        names.add(a.name);
      }
    });
    households.forEach((h) => {
      if (h.assignedArea && h.assignedArea !== 'Unassigned') {
        names.add(h.assignedArea);
      }
    });
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [areas, households, currentUser]);

  // Statistics computed strictly from authorized households
  const stats = useMemo(() => {
    const active = households.filter((h) => !h.archived);
    const archived = households.filter((h) => h.archived);
    const completed = active.filter((h) => h.visitStatus === 'Completed').length;
    const pendingOrRevisit = active.filter((h) => h.visitStatus !== 'Completed').length;
    const eligibleTotal = active.reduce((sum, h) => sum + h.eligibleChildrenCount, 0);
    const completionPct = active.length > 0 ? Math.round((completed / active.length) * 100) : 0;
    return {
      totalActive: active.length,
      totalArchived: archived.length,
      completed,
      pendingOrRevisit,
      eligibleTotal,
      completionPct,
    };
  }, [households]);

  const effectiveSearch = (search || globalSearch).trim().toLowerCase();

  const filtered = useMemo(() => {
    return households
      .filter((h) => {
        if (archiveScope === 'active' && h.archived) return false;
        if (archiveScope === 'archived' && !h.archived) return false;
        if (campaignFilter === 'unassigned' && h.campaignId) return false;
        if (
          campaignFilter !== 'all' &&
          campaignFilter !== 'unassigned' &&
          h.campaignId !== campaignFilter
        ) {
          return false;
        }
        if (areaFilter !== 'all' && h.assignedArea !== areaFilter) return false;
        if (statusFilter !== 'all' && h.visitStatus !== statusFilter) return false;
        if (effectiveSearch) {
          const hay = [
            h.householdCode,
            h.assignedArea,
            h.headOfHousehold,
            h.address,
            h.assignedWorkerName,
            h.campaignName || '',
            h.officialRegistryRef || '',
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(effectiveSearch)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        let cmp = 0;
        if (sortField === 'householdCode') {
          cmp = a.householdCode.localeCompare(b.householdCode, undefined, { numeric: true });
        } else if (sortField === 'assignedArea') {
          cmp = a.assignedArea.localeCompare(b.assignedArea);
        } else if (sortField === 'eligibleChildrenCount') {
          cmp = a.eligibleChildrenCount - b.eligibleChildrenCount;
        } else if (sortField === 'lastVisitDate') {
          cmp = (a.lastVisitDate || '').localeCompare(b.lastVisitDate || '');
        } else {
          cmp = a.visitStatus.localeCompare(b.visitStatus);
        }
        return sortAsc ? cmp : -cmp;
      });
  }, [
    households,
    archiveScope,
    campaignFilter,
    areaFilter,
    statusFilter,
    effectiveSearch,
    sortField,
    sortAsc,
  ]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginated = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc((p) => !p);
    } else {
      setSortField(field);
      setSortAsc(true);
    }
    setPage(1);
  };

  const hasActiveFilters =
    search.trim() !== '' ||
    campaignFilter !== 'all' ||
    areaFilter !== 'all' ||
    statusFilter !== 'all' ||
    archiveScope !== 'active';

  const resetFilters = () => {
    setSearch('');
    setCampaignFilter('all');
    setAreaFilter('all');
    setStatusFilter('all');
    setArchiveScope('active');
    setPage(1);
  };

  const openAddModal = () => {
    if (!canManage) return;
    const activeCampaign = campaigns.find((c) => c.status === 'Active') || campaigns[0];
    setEditingHousehold(null);
    setFormError('');
    setFormCode(generateNextHouseholdCode(allHouseholdsForIdCheck));
    setFormCampaignId(activeCampaign?.id || '');
    setFormArea(
      availableAreaNames[0] ||
        (currentUser.assignedArea !== 'Unassigned' &&
        currentUser.assignedArea !== 'Central Administration'
          ? currentUser.assignedArea
          : '')
    );
    setFormWorkerId(
      currentUser.role === 'worker'
        ? currentUser.id
        : authorizedWorkers[0]?.id || ''
    );
    setFormHead('');
    setFormAddress('');
    setFormRegistryRef('');
    setFormChildrenCount('1');
    setFormGpsTag('');
    setFormNotes('');
    setFormAuthorizedConfirmed(false);
    setShowFormModal(true);
  };

  const openEditModal = (hh: Household) => {
    if (!canManage) return;
    setEditingHousehold(hh);
    setFormError('');
    setFormCode(hh.householdCode);
    setFormCampaignId(hh.campaignId || '');
    setFormArea(hh.assignedArea === 'Unassigned' ? '' : hh.assignedArea);
    setFormWorkerId(hh.assignedWorkerId || '');
    setFormHead(hh.headOfHousehold);
    setFormAddress(hh.address);
    setFormRegistryRef(hh.officialRegistryRef || '');
    setFormChildrenCount(String(hh.eligibleChildrenCount));
    setFormGpsTag(hh.gpsTag || '');
    setFormNotes(hh.notes || '');
    setFormAuthorizedConfirmed(true);
    setShowFormModal(true);
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage) {
      setFormError('Your role does not have permission to create or edit households.');
      return;
    }

    const matchedCampaign = campaigns.find((c) => c.id === formCampaignId);
    const matchedWorker =
      authorizedWorkers.find((w) => w.id === formWorkerId) ||
      (currentUser.role === 'worker' ? currentUser : undefined);

    const parsedCount = Number(formChildrenCount);
    const normalizedCode = formCode.trim().toUpperCase();

    const validation = validateOfficialHouseholdInput(
      {
        householdCode: normalizedCode,
        headOfHousehold: formHead,
        address: formAddress,
        campaignId: matchedCampaign?.id,
        campaignName: matchedCampaign?.name,
        assignedArea: formArea,
        assignedWorkerId: matchedWorker?.id || '',
        assignedWorkerName: matchedWorker?.name || 'Unassigned',
        supervisorId:
          currentUser.role === 'supervisor'
            ? currentUser.id
            : editingHousehold?.supervisorId,
        officialRegistryRef: formRegistryRef,
        eligibleChildrenCount: parsedCount,
        gpsTag: formGpsTag,
        notes: formNotes,
        authorizedConfirmed: formAuthorizedConfirmed,
      },
      allHouseholdsForIdCheck,
      editingHousehold?.id
    );

    if (!validation.valid) {
      setFormError(validation.error || 'Please verify all official household fields.');
      return;
    }

    if (editingHousehold) {
      onEditHousehold(editingHousehold.id, {
        householdCode: normalizedCode,
        headOfHousehold: formHead.trim(),
        address: formAddress.trim(),
        campaignId: matchedCampaign?.id,
        campaignName: matchedCampaign?.name || 'Unassigned',
        assignedArea: formArea.trim(),
        assignedWorkerId: matchedWorker?.id || '',
        assignedWorkerName: matchedWorker?.name || 'Unassigned',
        officialRegistryRef: formRegistryRef.trim() || undefined,
        eligibleChildrenCount: parsedCount,
        gpsTag: formGpsTag.trim() || undefined,
        notes: formNotes.trim() || undefined,
        updatedAt: new Date().toISOString(),
      });
    } else {
      onAddHousehold({
        householdCode: normalizedCode,
        headOfHousehold: formHead.trim(),
        address: formAddress.trim(),
        campaignId: matchedCampaign?.id,
        campaignName: matchedCampaign?.name || 'Unassigned',
        assignedArea: formArea.trim(),
        assignedWorkerId: matchedWorker?.id || '',
        assignedWorkerName: matchedWorker?.name || 'Unassigned',
        supervisorId: currentUser.role === 'supervisor' ? currentUser.id : undefined,
        officialRegistryRef: formRegistryRef.trim() || undefined,
        eligibleChildrenCount: parsedCount,
        lastVisitDate: 'Not visited',
        visitStatus: 'Pending',
        followUpStatus: 'None',
        gpsTag: formGpsTag.trim() || undefined,
        notes: formNotes.trim() || undefined,
        archived: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    }

    setShowFormModal(false);
    setEditingHousehold(null);
  };

  const handleExportCsv = () => {
    if (filtered.length === 0) return;
    const headers = [
      'Household ID',
      'Head of Household',
      'Official Address',
      'Campaign',
      'Assigned Area',
      'Assigned Worker',
      'Eligible Children (<5)',
      'Visit Status',
      'Last Visit Date',
      'Follow-up Status',
      'Archived',
    ];
    const escapeCsv = (val: string | number | boolean | undefined) => {
      const s = String(val ?? '');
      return `"${s.replace(/"/g, '""')}"`;
    };
    const rows = filtered.map((h) =>
      [
        h.householdCode,
        h.headOfHousehold,
        h.address,
        h.campaignName || 'Unassigned',
        h.assignedArea,
        h.assignedWorkerName,
        h.eligibleChildrenCount,
        h.visitStatus,
        h.lastVisitDate,
        h.followUpStatus,
        h.archived ? 'Yes' : 'No',
      ]
        .map(escapeCsv)
        .join(',')
    );
    const csv = [headers.map(escapeCsv).join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `qatratrack-households-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const detailChildren = useMemo(() => {
    if (!selectedHouseholdModal) return [];
    return childrenRecords.filter((c) => c.householdId === selectedHouseholdModal.id);
  }, [selectedHouseholdModal, childrenRecords]);

  const detailVisitHistory = useMemo(() => {
    if (!selectedHouseholdModal) return [];
    return visits
      .filter((v) => v.householdId === selectedHouseholdModal.id)
      .sort((a, b) => b.visitDate.localeCompare(a.visitDate));
  }, [selectedHouseholdModal, visits]);

  const scopeLabel =
    currentUser.role === 'worker'
      ? 'Assigned Field Worker Register (Scoped to Your Assigned Households)'
      : currentUser.role === 'supervisor'
      ? 'Authorized Team Household Register'
      : 'Full District Household Register & Governance';

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-display text-xl sm:text-2xl font-bold text-[#0F2744] dark:text-white">
              Households Management
            </h1>
            <span className="inline-flex items-center gap-1 rounded-md border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/60 px-2 py-0.5 text-[11px] font-semibold text-[#0F2744] dark:text-blue-300">
              <ShieldCheck className="w-3 h-3" />
              <span className="capitalize">{currentUser.role} Scope</span>
            </span>
          </div>
          <p className="mt-0.5 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            {scopeLabel} · {filtered.length} matching records
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {filtered.length > 0 && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 px-3.5 py-2.5 text-xs font-semibold transition-colors min-h-[44px] whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
          )}
          {canManage ? (
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F2744] hover:bg-blue-900 text-white px-4 py-2.5 text-xs font-semibold transition-colors min-h-[44px] whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
            >
              <Plus className="w-4 h-4" />
              <span>Add Household</span>
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-500">
              <Lock className="w-3.5 h-3.5" />
              <span>Read-only permission</span>
            </span>
          )}
        </div>
      </div>

      {/* Modern Statistics Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <KpiCard
          label="Active Households"
          value={stats.totalActive}
          subtitle={`${stats.eligibleTotal} eligible children (<5 yrs)`}
          icon={<Home className="w-5 h-5" />}
          accentTone="navy"
          onClick={() => {
            setArchiveScope('active');
            setStatusFilter('all');
            setPage(1);
          }}
        />
        <KpiCard
          label="Completed Visits"
          value={stats.completed}
          subtitle={`${stats.completionPct}% verified completion`}
          icon={<CheckCircle2 className="w-5 h-5" />}
          accentTone="emerald"
          onClick={() => {
            setArchiveScope('active');
            setStatusFilter('Completed');
            setPage(1);
          }}
        />
        <KpiCard
          label="Pending & Revisit"
          value={stats.pendingOrRevisit}
          subtitle="Awaiting visit or follow-up"
          icon={<Clock className="w-5 h-5" />}
          accentTone="amber"
          onClick={() => {
            setArchiveScope('active');
            setStatusFilter('Pending');
            setPage(1);
          }}
        />
        <KpiCard
          label="Archived Records"
          value={canArchive ? stats.totalArchived : 'Restricted'}
          subtitle={
            canArchive
              ? stats.totalArchived === 0
                ? 'No archived households'
                : 'Click to inspect archive'
              : 'Supervisor/Admin only'
          }
          icon={<Archive className="w-5 h-5" />}
          accentTone="blue"
          onClick={
            canArchive
              ? () => {
                  setArchiveScope((prev) => (prev === 'archived' ? 'active' : 'archived'));
                  setPage(1);
                }
              : undefined
          }
        />
      </div>

      {/* Search & Multi-Filter Controls */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {/* Search by ID or Area */}
          <div className="relative sm:col-span-2 lg:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search by Household ID, area, head name, or worker..."
              aria-label="Search households"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1D70F1] min-h-[42px]"
            />
          </div>

          {/* Filter by Campaign */}
          <select
            value={campaignFilter}
            onChange={(e) => {
              setCampaignFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by campaign"
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white min-h-[42px]"
          >
            <option value="all">All Campaigns</option>
            {campaigns.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} — {c.name}
              </option>
            ))}
            <option value="unassigned">Unassigned Campaign</option>
          </select>

          {/* Filter by Area */}
          <select
            value={areaFilter}
            onChange={(e) => {
              setAreaFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by assigned area"
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white min-h-[42px]"
          >
            <option value="all">All Areas</option>
            {availableAreaNames.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>

          {/* Filter by Visit Status */}
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by visit status"
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white min-h-[42px]"
          >
            <option value="all">All Visit Statuses</option>
            {VISIT_STATUS_OPTIONS.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>

        {/* Archive Scope Switch & Reset Bar */}
        {(canArchive || hasActiveFilters) && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            {canArchive ? (
              <div className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-1 text-xs">
                {(
                  [
                    { key: 'active', label: `Active (${stats.totalActive})` },
                    { key: 'archived', label: `Archived (${stats.totalArchived})` },
                    { key: 'all', label: `All (${households.length})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => {
                      setArchiveScope(tab.key);
                      setPage(1);
                    }}
                    className={`rounded-lg px-3 py-1.5 font-semibold transition-colors cursor-pointer ${
                      archiveScope === tab.key
                        ? 'bg-[#0F2744] text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            ) : (
              <div />
            )}

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
              >
                Reset all filters
              </button>
            )}
          </div>
        )}
      </div>

      {/* Data Table (Desktop) & Cards (Android Mobile) */}
      {paginated.length === 0 ? (
        <EmptyState
          icon={<Home className="w-5 h-5" />}
          title="No records found"
          description={
            households.length === 0
              ? canManage
                ? 'No authorized household records exist in your scope yet. Register your first household to begin.'
                : 'No households have been assigned to you yet.'
              : 'No households match the active search or filters.'
          }
          actionLabel={
            households.length === 0
              ? canManage
                ? 'Add Household'
                : undefined
              : 'Reset Filters'
          }
          onAction={
            households.length === 0
              ? canManage
                ? openAddModal
                : undefined
              : resetFilters
          }
        />
      ) : (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-800/50 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <th className="py-3.5 px-5">
                    <button
                      type="button"
                      onClick={() => toggleSort('householdCode')}
                      className="inline-flex items-center gap-1 hover:text-[#0F2744] dark:hover:text-white cursor-pointer"
                    >
                      <span>Household ID</span>
                      <ArrowUpDown
                        className={`w-3 h-3 ${
                          sortField === 'householdCode' ? 'text-blue-700 dark:text-blue-400' : ''
                        }`}
                      />
                    </button>
                  </th>
                  <th className="py-3.5 px-4">
                    <button
                      type="button"
                      onClick={() => toggleSort('assignedArea')}
                      className="inline-flex items-center gap-1 hover:text-[#0F2744] dark:hover:text-white cursor-pointer"
                    >
                      <span>Campaign &amp; Area</span>
                      <ArrowUpDown
                        className={`w-3 h-3 ${
                          sortField === 'assignedArea' ? 'text-blue-700 dark:text-blue-400' : ''
                        }`}
                      />
                    </button>
                  </th>
                  <th className="py-3.5 px-4">Assigned Worker</th>
                  <th className="py-3.5 px-4">
                    <button
                      type="button"
                      onClick={() => toggleSort('eligibleChildrenCount')}
                      className="inline-flex items-center gap-1 hover:text-[#0F2744] dark:hover:text-white cursor-pointer"
                    >
                      <span>Children (&lt;5)</span>
                      <ArrowUpDown
                        className={`w-3 h-3 ${
                          sortField === 'eligibleChildrenCount'
                            ? 'text-blue-700 dark:text-blue-400'
                            : ''
                        }`}
                      />
                    </button>
                  </th>
                  <th className="py-3.5 px-4">
                    <button
                      type="button"
                      onClick={() => toggleSort('visitStatus')}
                      className="inline-flex items-center gap-1 hover:text-[#0F2744] dark:hover:text-white cursor-pointer"
                    >
                      <span>Visit Status</span>
                      <ArrowUpDown
                        className={`w-3 h-3 ${
                          sortField === 'visitStatus' ? 'text-blue-700 dark:text-blue-400' : ''
                        }`}
                      />
                    </button>
                  </th>
                  <th className="py-3.5 px-4">
                    <button
                      type="button"
                      onClick={() => toggleSort('lastVisitDate')}
                      className="inline-flex items-center gap-1 hover:text-[#0F2744] dark:hover:text-white cursor-pointer"
                    >
                      <span>Last Visit</span>
                      <ArrowUpDown
                        className={`w-3 h-3 ${
                          sortField === 'lastVisitDate' ? 'text-blue-700 dark:text-blue-400' : ''
                        }`}
                      />
                    </button>
                  </th>
                  <th className="py-3.5 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {paginated.map((hh) => {
                  const visitCount = visits.filter((v) => v.householdId === hh.id).length;
                  return (
                    <tr
                      key={hh.id}
                      className={`hover:bg-blue-50/35 dark:hover:bg-slate-800/30 transition-colors ${
                        hh.archived ? 'opacity-75 bg-slate-50/60 dark:bg-slate-950/40' : ''
                      }`}
                    >
                      <td className="py-3.5 px-5">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-[#0F2744] dark:text-blue-400">
                            {hh.householdCode}
                          </span>
                          {hh.archived && (
                            <span className="rounded bg-slate-200 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                              Archived
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-xs font-medium text-slate-800 dark:text-slate-200 truncate max-w-[180px]">
                          {hh.headOfHousehold}
                        </div>
                        {hh.officialRegistryRef && (
                          <div className="text-[11px] font-mono text-slate-400 truncate max-w-[180px]">
                            Ref: {hh.officialRegistryRef}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                          {hh.assignedArea}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[180px]">
                          {hh.campaignName || 'No campaign linked'}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-700 dark:text-slate-300">
                        <span className="inline-flex items-center gap-1.5">
                          <UserCheck className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400 shrink-0" />
                          <span>{hh.assignedWorkerName}</span>
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                        {hh.eligibleChildrenCount}
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusLabel status={hh.visitStatus} />
                        {hh.followUpStatus !== 'None' && (
                          <div className="mt-1 text-[11px] text-slate-500">
                            Follow-up: {hh.followUpStatus}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                          {hh.lastVisitDate}
                        </div>
                        <div className="text-[11px] text-slate-400 tabular-nums">
                          {visitCount} {visitCount === 1 ? 'visit' : 'visits'}
                        </div>
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => onSelectHouseholdModal(hh)}
                            title="View Details & Visit History"
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-blue-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Details</span>
                          </button>
                          {canManage && !hh.archived && (
                            <button
                              type="button"
                              onClick={() => openEditModal(hh)}
                              title="Edit Household"
                              className="inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 p-1.5 text-slate-600 dark:text-slate-300 hover:bg-blue-50 dark:hover:bg-slate-800 cursor-pointer"
                              aria-label={`Edit ${hh.householdCode}`}
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {canArchive && (
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmArchiveTarget({
                                  household: hh,
                                  mode: hh.archived ? 'restore' : 'archive',
                                })
                              }
                              title={hh.archived ? 'Restore Household' : 'Archive Household'}
                              className="inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 p-1.5 text-slate-600 dark:text-slate-300 hover:bg-amber-50 dark:hover:bg-slate-800 cursor-pointer"
                              aria-label={
                                hh.archived
                                  ? `Restore ${hh.householdCode}`
                                  : `Archive ${hh.householdCode}`
                              }
                            >
                              {hh.archived ? (
                                <ArchiveRestore className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                              ) : (
                                <Archive className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                              )}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Responsive Android Cards */}
          <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
            {paginated.map((hh) => {
              const visitCount = visits.filter((v) => v.householdId === hh.id).length;
              return (
                <div
                  key={hh.id}
                  className={`p-4 space-y-3 ${
                    hh.archived ? 'bg-slate-50/80 dark:bg-slate-950/40 opacity-80' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-[#0F2744] dark:text-blue-400">
                          {hh.householdCode}
                        </span>
                        <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {hh.headOfHousehold}
                        </span>
                        {hh.archived && (
                          <span className="rounded bg-slate-200 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold">
                            Archived
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {hh.assignedArea} · {hh.campaignName || 'Unassigned Campaign'}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        Worker: {hh.assignedWorkerName} · {hh.eligibleChildrenCount} children (&lt;5)
                      </p>
                    </div>
                    <StatusLabel status={hh.visitStatus} />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-mono tabular-nums">
                      {hh.lastVisitDate} ({visitCount} visits)
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectHouseholdModal(hh)}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 min-h-[40px]"
                      >
                        Details
                      </button>
                      {canManage && !hh.archived && (
                        <button
                          type="button"
                          onClick={() => openEditModal(hh)}
                          className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 min-h-[40px]"
                        >
                          Edit
                        </button>
                      )}
                      {canArchive && (
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmArchiveTarget({
                              household: hh,
                              mode: hh.archived ? 'restore' : 'archive',
                            })
                          }
                          className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-amber-700 dark:text-amber-300 min-h-[40px]"
                        >
                          {hh.archived ? 'Restore' : 'Archive'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Pagination & Page Size Bar */}
          <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-400">
            <div className="flex flex-wrap items-center gap-3">
              <span className="tabular-nums">
                Showing {(safePage - 1) * pageSize + 1}–
                {Math.min(safePage * pageSize, filtered.length)} of {filtered.length} households
              </span>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                aria-label="Rows per page"
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 text-xs"
              >
                <option value={6}>6 / page</option>
                <option value={10}>10 / page</option>
                <option value={25}>25 / page</option>
              </select>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 font-medium disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[36px] cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Previous</span>
              </button>
              <span className="px-2 font-mono tabular-nums">
                {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 font-medium disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[36px] cursor-pointer"
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Complete Household Details & Visit History Modal */}
      {selectedHouseholdModal && (
        <ModalShell
          title={`Household ${selectedHouseholdModal.householdCode}`}
          subtitle={`${selectedHouseholdModal.headOfHousehold} · ${selectedHouseholdModal.assignedArea}`}
          onClose={() => onSelectHouseholdModal(null)}
          maxWidth="max-w-2xl"
        >
          <div className="space-y-5">
            {selectedHouseholdModal.archived && (
              <div className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/40 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-200 flex items-center justify-between gap-2">
                <span>
                  This household record is archived
                  {selectedHouseholdModal.archivedAt
                    ? ` (${new Date(selectedHouseholdModal.archivedAt).toLocaleDateString()})`
                    : ''}
                  .
                </span>
                {canArchive && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = selectedHouseholdModal;
                      onSelectHouseholdModal(null);
                      setConfirmArchiveTarget({ household: target, mode: 'restore' });
                    }}
                    className="font-semibold underline cursor-pointer"
                  >
                    Restore
                  </button>
                )}
              </div>
            )}

            {/* Official Summary Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 text-xs">
              <div>
                <p className="text-slate-500">Visit Status</p>
                <div className="mt-1">
                  <StatusLabel status={selectedHouseholdModal.visitStatus} />
                </div>
              </div>
              <div>
                <p className="text-slate-500">Follow-up Status</p>
                <div className="mt-1">
                  {selectedHouseholdModal.followUpStatus === 'None' ? (
                    <span className="text-slate-600 dark:text-slate-300 font-medium">
                      None scheduled
                    </span>
                  ) : (
                    <StatusLabel status={selectedHouseholdModal.followUpStatus} />
                  )}
                </div>
              </div>
              <div>
                <p className="text-slate-500">Eligible Children (&lt;5 yrs)</p>
                <p className="mt-1 font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                  {selectedHouseholdModal.eligibleChildrenCount}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Assigned Campaign</p>
                <p className="mt-1 font-semibold text-slate-900 dark:text-white">
                  {selectedHouseholdModal.campaignName || 'Unassigned'}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Assigned Worker</p>
                <p className="mt-1 font-semibold text-slate-900 dark:text-white">
                  {selectedHouseholdModal.assignedWorkerName}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Official Registry Ref</p>
                <p className="mt-1 font-mono text-slate-800 dark:text-slate-200">
                  {selectedHouseholdModal.officialRegistryRef || '—'}
                </p>
              </div>
            </div>

            {/* Official Address & Notes */}
            <div className="text-xs space-y-1.5 rounded-xl border border-slate-200 dark:border-slate-800 p-3.5">
              <p className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                <span>{selectedHouseholdModal.address}</span>
              </p>
              {selectedHouseholdModal.gpsTag && (
                <p className="font-mono text-slate-500">
                  GPS / Sector Coordinates: {selectedHouseholdModal.gpsTag}
                </p>
              )}
              {selectedHouseholdModal.notes && (
                <p className="text-slate-600 dark:text-slate-300 pt-1 leading-relaxed">
                  Notes: {selectedHouseholdModal.notes}
                </p>
              )}
            </div>

            {/* Registered Children */}
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
              <h4 className="text-xs font-bold text-slate-900 dark:text-white mb-2">
                Authorized Child Records ({detailChildren.length})
              </h4>
              {detailChildren.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No individual child records linked to this household yet.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800">
                  {detailChildren.map((ch) => (
                    <div
                      key={ch.id}
                      className="px-3.5 py-2.5 flex items-center justify-between text-xs"
                    >
                      <div>
                        <p className="font-semibold text-slate-900 dark:text-white">
                          {ch.childName}
                        </p>
                        <p className="text-slate-500 tabular-nums">
                          {ch.ageMonths} months · {ch.dosesReceived} doses
                        </p>
                      </div>
                      <StatusLabel status={ch.vaccinationStatus} />
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Complete Visit History */}
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between mb-2">
                <h4 className="text-xs font-bold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
                  <span>Visit History ({detailVisitHistory.length})</span>
                </h4>
              </div>
              {detailVisitHistory.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-4 text-center">
                  <p className="text-xs text-slate-500">No field visits recorded for this household yet.</p>
                </div>
              ) : (
                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                  {detailVisitHistory.map((v) => (
                    <div
                      key={v.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 p-3 text-xs space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="inline-flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
                          <Calendar className="w-3.5 h-3.5 text-blue-700" />
                          <span className="font-mono tabular-nums">{v.visitDate}</span>
                          <span className="text-slate-400">·</span>
                          <span>{v.campaignName}</span>
                        </div>
                        <StatusLabel status={v.verifiedStatus} />
                      </div>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-600 dark:text-slate-300">
                        <span>Worker: {v.workerName}</span>
                        <span className="tabular-nums">
                          Vaccinated: {v.vaccinatedChildrenCount}/{v.eligibleChildrenCount}
                        </span>
                        {v.missedReason && (
                          <span className="text-amber-700 dark:text-amber-400">
                            Reason: {v.missedReason}
                          </span>
                        )}
                      </div>
                      {v.notes && <p className="text-slate-500 dark:text-slate-400">{v.notes}</p>}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Details Modal Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                {canManage && !selectedHouseholdModal.archived && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = selectedHouseholdModal;
                      onSelectHouseholdModal(null);
                      openEditModal(target);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit</span>
                  </button>
                )}
                {canArchive && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = selectedHouseholdModal;
                      onSelectHouseholdModal(null);
                      setConfirmArchiveTarget({
                        household: target,
                        mode: target.archived ? 'restore' : 'archive',
                      });
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 dark:border-amber-900 px-3.5 py-2 text-xs font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 cursor-pointer"
                  >
                    {selectedHouseholdModal.archived ? (
                      <>
                        <ArchiveRestore className="w-3.5 h-3.5" />
                        <span>Restore</span>
                      </>
                    ) : (
                      <>
                        <Archive className="w-3.5 h-3.5" />
                        <span>Archive</span>
                      </>
                    )}
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onSelectHouseholdModal(null)}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  Close
                </button>
                {!selectedHouseholdModal.archived && (
                  <button
                    type="button"
                    onClick={() => {
                      const id = selectedHouseholdModal.id;
                      onSelectHouseholdModal(null);
                      onRecordVisitForHousehold(id);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F2744] hover:bg-blue-900 text-white px-4 py-2 text-xs font-semibold cursor-pointer"
                  >
                    <ClipboardPlus className="w-3.5 h-3.5" />
                    <span>Record Visit</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </ModalShell>
      )}

      {/* Add / Edit Household Modal */}
      {showFormModal && (
        <ModalShell
          title={
            editingHousehold
              ? `Edit Household ${editingHousehold.householdCode}`
              : 'Register Authorized Household'
          }
          subtitle="Record only officially authorized polio campaign household information"
          onClose={() => setShowFormModal(false)}
          maxWidth="max-w-xl"
        >
          <form onSubmit={handleFormSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Unique Household ID
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={formCode}
                    onChange={(e) => setFormCode(e.target.value.toUpperCase())}
                    readOnly={Boolean(editingHousehold)}
                    className={`w-full rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-mono min-h-[40px] ${
                      editingHousehold
                        ? 'bg-slate-100 dark:bg-slate-900 text-slate-500 cursor-not-allowed'
                        : 'bg-white dark:bg-slate-950'
                    }`}
                    required
                  />
                  {!editingHousehold && (
                    <button
                      type="button"
                      onClick={() => setFormCode(generateNextHouseholdCode(allHouseholdsForIdCheck))}
                      title="Auto-generate unique Household ID"
                      className="shrink-0 rounded-xl border border-slate-300 dark:border-slate-700 p-2.5 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[40px] cursor-pointer"
                      aria-label="Generate unique Household ID"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Eligible Children (&lt;5 yrs)
                </label>
                <input
                  type="number"
                  min={0}
                  max={20}
                  step={1}
                  value={formChildrenCount}
                  onChange={(e) => setFormChildrenCount(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs tabular-nums min-h-[40px]"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Assigned Campaign
                </label>
                <select
                  value={formCampaignId}
                  onChange={(e) => setFormCampaignId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs min-h-[40px]"
                >
                  <option value="">
                    {campaigns.length === 0 ? 'No active campaigns created yet' : 'Select campaign'}
                  </option>
                  {campaigns.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} — {c.name} ({c.status})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Assigned Area / Sector *
                </label>
                {availableAreaNames.length > 0 ? (
                  <select
                    value={formArea}
                    onChange={(e) => setFormArea(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs min-h-[40px]"
                    required
                  >
                    <option value="">Select authorized area</option>
                    {availableAreaNames.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={formArea}
                    onChange={(e) => setFormArea(e.target.value)}
                    placeholder="Enter authorized sector name"
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs min-h-[40px]"
                    required
                  />
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Assign Authorized Field Worker
                </label>
                <select
                  value={formWorkerId}
                  onChange={(e) => setFormWorkerId(e.target.value)}
                  disabled={currentUser.role === 'worker'}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs min-h-[40px] disabled:opacity-75"
                >
                  {currentUser.role !== 'worker' && (
                    <option value="">
                      {authorizedWorkers.length === 0
                        ? 'No active workers registered yet'
                        : 'Select authorized worker'}
                    </option>
                  )}
                  {authorizedWorkers.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({w.assignedArea})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Official Register Ref (Optional)
                </label>
                <input
                  type="text"
                  value={formRegistryRef}
                  onChange={(e) => setFormRegistryRef(e.target.value)}
                  placeholder="Official UC slip or block code"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono min-h-[40px]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                Head of Household (Official Name) *
              </label>
              <input
                type="text"
                value={formHead}
                onChange={(e) => setFormHead(e.target.value)}
                placeholder="Full official name"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs min-h-[40px]"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Official Street Address / Mohalla *
                </label>
                <input
                  type="text"
                  value={formAddress}
                  onChange={(e) => setFormAddress(e.target.value)}
                  placeholder="House number, street, mohalla"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs min-h-[40px]"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  GPS / Sector Tag
                </label>
                <input
                  type="text"
                  value={formGpsTag}
                  onChange={(e) => setFormGpsTag(e.target.value)}
                  placeholder="Optional"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono min-h-[40px]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                Official Field Notes (Optional)
              </label>
              <textarea
                rows={2}
                maxLength={500}
                value={formNotes}
                onChange={(e) => setFormNotes(e.target.value)}
                placeholder="Landmark or official campaign visit note"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
            </div>

            <label className="flex items-start gap-2.5 rounded-xl border border-blue-100 dark:border-slate-800 bg-blue-50/60 dark:bg-slate-950 p-3 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={formAuthorizedConfirmed}
                onChange={(e) => setFormAuthorizedConfirmed(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded border-slate-300 accent-[#0F2744]"
              />
              <span className="inline-flex items-center gap-1.5 leading-snug">
                <FileCheck2 className="w-4 h-4 text-[#0F2744] dark:text-blue-400 shrink-0" />
                <span>
                  I confirm this entry contains only officially authorized campaign household information.
                </span>
              </span>
            </label>

            {formError && (
              <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{formError}</p>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowFormModal(false)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[#0F2744] hover:bg-blue-900 text-white px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                {editingHousehold ? 'Save Changes' : 'Save Household'}
              </button>
            </div>
          </form>
        </ModalShell>
      )}

      {/* Archive / Restore Confirmation Modal */}
      {confirmArchiveTarget && (
        <ModalShell
          title={
            confirmArchiveTarget.mode === 'archive'
              ? `Archive Household ${confirmArchiveTarget.household.householdCode}?`
              : `Restore Household ${confirmArchiveTarget.household.householdCode}?`
          }
          subtitle={`${confirmArchiveTarget.household.headOfHousehold} · ${confirmArchiveTarget.household.assignedArea}`}
          onClose={() => setConfirmArchiveTarget(null)}
          maxWidth="max-w-md"
        >
          <div className="space-y-4">
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {confirmArchiveTarget.mode === 'archive'
                ? 'Archiving hides this household from active field registers and worker assignments while preserving all visit history and audit records.'
                : 'Restoring returns this household to the active campaign register so field visits can resume.'}
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmArchiveTarget(null)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const { household, mode } = confirmArchiveTarget;
                  setConfirmArchiveTarget(null);
                  if (mode === 'archive') {
                    onArchiveHousehold(household.id);
                  } else {
                    onRestoreHousehold(household.id);
                  }
                }}
                className={`rounded-xl px-4 py-2 text-xs font-semibold text-white cursor-pointer ${
                  confirmArchiveTarget.mode === 'archive'
                    ? 'bg-amber-700 hover:bg-amber-800'
                    : 'bg-[#0F2744] hover:bg-blue-900'
                }`}
              >
                {confirmArchiveTarget.mode === 'archive' ? 'Confirm Archive' : 'Restore Record'}
              </button>
            </div>
          </div>
        </ModalShell>
      )}
    </div>
  );
};
