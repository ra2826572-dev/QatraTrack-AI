'use client';

import React, { useState } from 'react';
import {
  Activity,
  Flag,
  Map,
  Plus,
  Search,
  Shield,
  Users,
} from 'lucide-react';
import {
  AreaSector,
  Campaign,
  RolePermissionMatrix,
  SystemActivityLog,
  UserAccount,
  UserRole,
} from '../../types/qatra';
import { ASSET_PATHS } from '../../data/mockData';
import { EmptyState, ModalShell, StatusLabel, UserAvatar } from '../ui/CommonUI';

interface AdminModulesViewProps {
  mode: 'team' | 'campaigns' | 'admin-users' | 'admin-roles' | 'admin-areas' | 'admin-logs';
  currentUserName: string;
  users: UserAccount[];
  campaigns: Campaign[];
  areas: AreaSector[];
  logs: SystemActivityLog[];
  roleMatrix: RolePermissionMatrix[];
  onAddUser: (user: Omit<UserAccount, 'id'>) => void;
  onToggleUserStatus: (userId: string) => void;
  onAddCampaign: (campaign: Omit<Campaign, 'id'>) => void;
  onAddArea: (area: Omit<AreaSector, 'id'>) => void;
  onTogglePermission: (role: UserRole, key: keyof RolePermissionMatrix['permissions']) => void;
}

export const AdminModulesView: React.FC<AdminModulesViewProps> = ({
  mode,
  currentUserName,
  users,
  campaigns,
  areas,
  logs,
  roleMatrix,
  onAddUser,
  onToggleUserStatus,
  onAddCampaign,
  onAddArea,
  onTogglePermission,
}) => {
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');

  const [showAddUser, setShowAddUser] = useState(false);
  const [uName, setUName] = useState('');
  const [uEmail, setUEmail] = useState('');
  const [uRole, setURole] = useState<UserRole>('worker');
  const [uArea, setUArea] = useState(areas[0]?.name || 'Unassigned');
  const [uPhone, setUPhone] = useState('');

  const [showAddCampaign, setShowAddCampaign] = useState(false);
  const [cName, setCName] = useState('');
  const [cCode, setCCode] = useState('');
  const [cType, setCType] = useState<Campaign['type']>('NID (National)');
  const [cStart, setCStart] = useState('2026-12-02');
  const [cEnd, setCEnd] = useState('2026-12-06');
  const [cTarget, setCTarget] = useState('1000');

  const [showAddArea, setShowAddArea] = useState(false);
  const [aName, setAName] = useState('');
  const [aZone, setAZone] = useState('');
  const [aTarget, setATarget] = useState('300');

  if (mode === 'team' || mode === 'admin-users') {
    const baseUsers = mode === 'team' ? users.filter((u) => u.role === 'worker') : users;
    const filteredUsers = baseUsers.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (search.trim()) {
        const hay = `${u.name} ${u.email} ${u.assignedArea}`.toLowerCase();
        if (!hay.includes(search.toLowerCase())) return false;
      }
      return true;
    });

    return (
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-[#0F2744] dark:text-white">
              {mode === 'team' ? 'Team Management' : 'User Management'}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              {mode === 'team'
                ? 'Monitor field workers, assigned Union Council sectors, and active duty status'
                : 'Manage all platform accounts across workers, supervisors, and administrators'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddUser(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0F2744] hover:bg-blue-900 text-white px-4 py-2.5 text-xs font-semibold min-h-[44px] whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>{mode === 'team' ? 'Add Field Worker' : 'Add User'}</span>
          </button>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email, or sector..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 py-2 text-xs min-h-[40px]"
            />
          </div>
          {mode === 'admin-users' && (
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as 'all' | UserRole)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs min-h-[40px]"
            >
              <option value="all">All Roles</option>
              <option value="worker">Field Worker</option>
              <option value="supervisor">Supervisor</option>
              <option value="admin">Administrator</option>
            </select>
          )}
        </div>

        {filteredUsers.length === 0 ? (
          <EmptyState
            icon={<Users className="w-5 h-5" />}
            title="No records found"
            description={
              mode === 'team'
                ? 'No field workers have been added yet.'
                : 'No matching user accounts found.'
            }
            actionLabel={mode === 'team' ? 'Add Field Worker' : 'Add User'}
            onAction={() => setShowAddUser(true)}
          />
        ) : (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden divide-y divide-slate-100 dark:divide-slate-800">
            {filteredUsers.map((u) => (
              <div
                key={u.id}
                className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <UserAvatar src={u.avatarUrl} name={u.name} size="md" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {u.name}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {u.email} · {u.assignedArea}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Role: {u.role.toUpperCase()} · Last active: {u.lastActive}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <StatusLabel status={u.status} />
                  <button
                    type="button"
                    onClick={() => onToggleUserStatus(u.id)}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[36px]"
                  >
                    {u.status === 'Active' ? 'Set Inactive' : 'Activate'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {showAddUser && (
          <ModalShell
            title="Create User Account"
            subtitle="Assign role and sector coverage"
            onClose={() => setShowAddUser(false)}
          >
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!uName.trim() || !uEmail.trim()) return;
                onAddUser({
                  name: uName.trim(),
                  email: uEmail.trim(),
                  role: mode === 'team' ? 'worker' : uRole,
                  assignedArea: uArea,
                  phone: uPhone,
                  avatarUrl:
                    uRole === 'admin'
                      ? ASSET_PATHS.avatarAdmin
                      : uRole === 'supervisor'
                      ? ASSET_PATHS.avatarSupervisor
                      : ASSET_PATHS.avatarWorker,
                  status: 'Active',
                  lastActive: 'Just added',
                });
                setUName('');
                setUEmail('');
                setShowAddUser(false);
              }}
              className="space-y-4"
            >
              <div>
                <label className="block text-xs font-semibold mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={uName}
                  onChange={(e) => setUName(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs min-h-[40px]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Work Email</label>
                <input
                  type="email"
                  required
                  value={uEmail}
                  onChange={(e) => setUEmail(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs min-h-[40px]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Role</label>
                  <select
                    value={mode === 'team' ? 'worker' : uRole}
                    onChange={(e) => setURole(e.target.value as UserRole)}
                    disabled={mode === 'team'}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs min-h-[40px]"
                  >
                    <option value="worker">Field Worker</option>
                    <option value="supervisor">Supervisor</option>
                    <option value="admin">Administrator</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Assigned Sector</label>
                  {areas.length > 0 ? (
                    <select
                      value={uArea}
                      onChange={(e) => setUArea(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs min-h-[40px]"
                    >
                      <option value="Unassigned">Unassigned</option>
                      {areas.map((a) => (
                        <option key={a.id} value={a.name}>
                          {a.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={uArea}
                      onChange={(e) => setUArea(e.target.value)}
                      placeholder="e.g. Sector A-1"
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs min-h-[40px]"
                    />
                  )}
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Contact Phone</label>
                <input
                  type="text"
                  value={uPhone}
                  onChange={(e) => setUPhone(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs min-h-[40px]"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddUser(false)}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#0F2744] text-white px-4 py-2 text-xs font-semibold"
                >
                  Create Account
                </button>
              </div>
            </form>
          </ModalShell>
        )}
      </div>
    );
  }

  if (mode === 'campaigns') {
    return (
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-[#0F2744] dark:text-white">
              Campaign Management
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              Schedule National, Sub-National, and Mop-Up vaccination rounds
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddCampaign(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0F2744] hover:bg-blue-900 text-white px-4 py-2.5 text-xs font-semibold min-h-[44px] whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>New Campaign</span>
          </button>
        </div>

        {campaigns.length === 0 ? (
          <EmptyState
            icon={<Flag className="w-5 h-5" />}
            title="No active campaigns"
            description="No vaccination campaigns exist yet. Create your first campaign round to begin."
            actionLabel="Create Campaign"
            onAction={() => setShowAddCampaign(true)}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {campaigns.map((cmp) => {
              const pct = cmp.targetHouseholds
                ? Math.round((cmp.coveredHouseholds / cmp.targetHouseholds) * 100)
                : 0;
              return (
                <div
                  key={cmp.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-blue-700 dark:text-blue-400">
                        {cmp.code}
                      </span>
                      <StatusLabel status={cmp.status} />
                    </div>
                    <h2 className="mt-2 font-display text-base font-bold text-slate-900 dark:text-white">
                      {cmp.name}
                    </h2>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {cmp.type} · Lead: {cmp.leadSupervisor}
                    </p>
                    <p className="mt-1 font-mono text-[11px] text-slate-500">
                      {cmp.startDate} to {cmp.endDate}
                    </p>
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="text-slate-500">Coverage</span>
                      <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                        {cmp.coveredHouseholds}/{cmp.targetHouseholds} ({pct}%)
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        style={{ width: `${pct}%` }}
                        className="h-full bg-blue-700 dark:bg-blue-500 rounded-full"
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {showAddCampaign && (
          <ModalShell
            title="Create Vaccination Campaign"
            subtitle="Define round dates and household targets"
            onClose={() => setShowAddCampaign(false)}
          >
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!cName.trim()) return;
                onAddCampaign({
                  name: cName.trim(),
                  code: (cCode.trim() || `CMP-${Date.now().toString().slice(-4)}`).toUpperCase(),
                  type: cType,
                  startDate: cStart,
                  endDate: cEnd,
                  targetHouseholds: Number(cTarget) || 1000,
                  coveredHouseholds: 0,
                  status: 'Active',
                  leadSupervisor: currentUserName,
                });
                setCName('');
                setCCode('');
                setShowAddCampaign(false);
              }}
              className="space-y-4"
            >
              <div>
                <label className="block text-xs font-semibold mb-1">Campaign Title</label>
                <input
                  type="text"
                  required
                  value={cName}
                  onChange={(e) => setCName(e.target.value)}
                  placeholder="e.g. February NID Polio Drive 2027"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs min-h-[40px]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Round Code</label>
                  <input
                    type="text"
                    value={cCode}
                    onChange={(e) => setCCode(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono min-h-[40px]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Round Type</label>
                  <select
                    value={cType}
                    onChange={(e) => setCType(e.target.value as Campaign['type'])}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs min-h-[40px]"
                  >
                    <option value="NID (National)">NID (National)</option>
                    <option value="SNID (Sub-National)">SNID (Sub-National)</option>
                    <option value="Mop-Up Round">Mop-Up Round</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Start Date</label>
                  <input
                    type="date"
                    value={cStart}
                    onChange={(e) => setCStart(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs min-h-[40px]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">End Date</label>
                  <input
                    type="date"
                    value={cEnd}
                    onChange={(e) => setCEnd(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs min-h-[40px]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Target HH</label>
                  <input
                    type="number"
                    value={cTarget}
                    onChange={(e) => setCTarget(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs tabular-nums min-h-[40px]"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddCampaign(false)}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#0F2744] text-white px-4 py-2 text-xs font-semibold"
                >
                  Create Campaign
                </button>
              </div>
            </form>
          </ModalShell>
        )}
      </div>
    );
  }

  if (mode === 'admin-roles') {
    const permissionLabels: Array<{
      key: keyof RolePermissionMatrix['permissions'];
      label: string;
    }> = [
      { key: 'recordVisits', label: 'Record Field Visits' },
      { key: 'manageHouseholds', label: 'Manage Households' },
      { key: 'manageFollowUps', label: 'Manage Follow-ups' },
      { key: 'viewAnalytics', label: 'View Supervisor Analytics' },
      { key: 'exportReports', label: 'Export / Print Reports' },
      { key: 'manageTeam', label: 'Manage Field Team' },
      { key: 'manageCampaigns', label: 'Manage Campaigns' },
      { key: 'systemAdmin', label: 'System Governance & Audit Logs' },
    ];

    return (
      <div className="space-y-5">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-[#0F2744] dark:text-white">
            Role &amp; Permission Management
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Configure access permissions across Field Worker, Area Supervisor, and Program Administrator roles
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-xs font-semibold text-slate-700 dark:text-slate-200">
                <th className="py-3.5 px-5">Capability</th>
                {roleMatrix.map((rm) => (
                  <th key={rm.role} className="py-3.5 px-4 text-center">
                    <div className="inline-flex items-center gap-1.5">
                      <Shield className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
                      <span>{rm.label}</span>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {permissionLabels.map((perm) => (
                <tr key={perm.key} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/20">
                  <td className="py-3.5 px-5 font-medium text-slate-800 dark:text-slate-200">
                    {perm.label}
                  </td>
                  {roleMatrix.map((rm) => {
                    const enabled = rm.permissions[perm.key];
                    return (
                      <td key={rm.role} className="py-3.5 px-4 text-center">
                        <button
                          type="button"
                          onClick={() => onTogglePermission(rm.role, perm.key)}
                          className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors min-w-[76px] ${
                            enabled
                              ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 border border-blue-200 dark:border-blue-800'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-500 border border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {enabled ? 'Allowed' : 'Restricted'}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (mode === 'admin-areas') {
    return (
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-[#0F2744] dark:text-white">
              Area Management
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              Union Council sectors, supervisor coverage, and target household counts
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddArea(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0F2744] hover:bg-blue-900 text-white px-4 py-2.5 text-xs font-semibold min-h-[44px] whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Add Area Sector</span>
          </button>
        </div>

        {areas.length === 0 ? (
          <EmptyState
            icon={<Map className="w-5 h-5" />}
            title="No records found"
            description="No area sectors configured yet. Add an area sector to begin."
            actionLabel="Add Area Sector"
            onAction={() => setShowAddArea(true)}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {areas.map((sector) => {
              const pct =
                sector.totalHouseholds > 0
                  ? Math.round((sector.visitedHouseholds / sector.totalHouseholds) * 100)
                  : 0;
              return (
                <div
                  key={sector.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                        {sector.name}
                      </h2>
                      <p className="text-xs text-slate-500">
                        {sector.zone} · Supervisor: {sector.supervisorName}
                      </p>
                    </div>
                    <Map className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0" />
                  </div>
                  <div className="grid grid-cols-3 gap-2 pt-1 text-xs">
                    <div>
                      <p className="text-slate-500">Workers</p>
                      <p className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                        {sector.assignedWorkers}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500">Visited / Total</p>
                      <p className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                        {sector.visitedHouseholds}/{sector.totalHouseholds}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500">Coverage</p>
                      <p className="font-mono font-bold text-blue-700 dark:text-blue-400 tabular-nums">
                        {pct}%
                      </p>
                    </div>
                  </div>
                  <p className="font-mono text-[11px] text-slate-400">{sector.coordinatesLabel}</p>
                </div>
              );
            })}
          </div>
        )}

        {showAddArea && (
          <ModalShell
            title="Add Union Council Sector"
            subtitle="Define geographic sector for campaign dispatch"
            onClose={() => setShowAddArea(false)}
          >
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!aName.trim()) return;
                const total = Number(aTarget) || 300;
                onAddArea({
                  name: aName.trim(),
                  zone: aZone.trim() || 'Primary Zone',
                  supervisorName: currentUserName,
                  assignedWorkers: 0,
                  totalHouseholds: total,
                  visitedHouseholds: 0,
                  pendingHouseholds: total,
                  revisitCount: 0,
                  coordinatesLabel: 'Coordinates pending',
                });
                setAName('');
                setAZone('');
                setShowAddArea(false);
              }}
              className="space-y-4"
            >
              <div>
                <label className="block text-xs font-semibold mb-1">Sector Name</label>
                <input
                  type="text"
                  required
                  value={aName}
                  onChange={(e) => setAName(e.target.value)}
                  placeholder="e.g. UC-16 Sector D-2"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs min-h-[40px]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Zone</label>
                  <input
                    type="text"
                    value={aZone}
                    onChange={(e) => setAZone(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs min-h-[40px]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Target Households</label>
                  <input
                    type="number"
                    value={aTarget}
                    onChange={(e) => setATarget(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs tabular-nums min-h-[40px]"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddArea(false)}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#0F2744] text-white px-4 py-2 text-xs font-semibold"
                >
                  Save Sector
                </button>
              </div>
            </form>
          </ModalShell>
        )}
      </div>
    );
  }

  // System Activity Logs
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-[#0F2744] dark:text-white">
            System Activity Logs
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Audit trail of campaign changes, household entries, and administrative updates
          </p>
        </div>
        <Activity className="w-5 h-5 text-blue-700 dark:text-blue-400 shrink-0" />
      </div>

      {logs.length === 0 ? (
        <EmptyState
          icon={<Activity className="w-5 h-5" />}
          title="No records found"
          description="No system activity logs have been recorded yet."
        />
      ) : (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
          {logs.map((log) => (
            <div
              key={log.id}
              className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
            >
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  {log.action}{' '}
                  <span className="font-mono text-xs text-blue-700 dark:text-blue-400">
                    ({log.target})
                  </span>
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Actor: {log.actorName} ({log.actorRole}) ·{' '}
                  <span className="font-mono">{log.timestamp}</span>
                </p>
              </div>
              <StatusLabel status={log.outcome} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
