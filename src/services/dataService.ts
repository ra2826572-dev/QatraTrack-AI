import {
  AreaSector,
  Campaign,
  ChildRecord,
  FieldVisit,
  FollowUpHistoryEntry,
  FollowUpStatus,
  FollowUpTask,
  Household,
  NotificationItem,
  RolePermissionMatrix,
  SystemActivityLog,
  UserAccount,
  VisitOutcomeStatus,
  VisitStatus,
} from '../types/qatra';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function isValidUuid(val: unknown): val is string {
  return typeof val === 'string' && UUID_RE.test(val.trim());
}
function toUuid(val: unknown): string | null {
  if (!isValidUuid(val)) return null;
  return val.trim();
}

export interface HouseholdInputPayload {
  householdCode: string;
  headOfHousehold: string;
  address: string;
  campaignId?: string;
  campaignName?: string;
  assignedArea: string;
  assignedWorkerId: string;
  assignedWorkerName: string;
  supervisorId?: string;
  officialRegistryRef?: string;
  eligibleChildrenCount: number;
  gpsTag?: string;
  notes?: string;
  authorizedConfirmed: boolean;
}

export interface HouseholdValidationResult {
  valid: boolean;
  error?: string;
}

const HOUSEHOLD_CODE_RE = /^HH-[A-Z0-9-]{3,20}$/;

function getSupabaseKey(): string {
  return (
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    ''
  );
}

export function isSupabaseConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = getSupabaseKey();
  return Boolean(typeof url === 'string' && url.trim() && key.trim());
}

export function generateNextHouseholdCode(existingHouseholds: Household[]): string {
  let maxNumber = 1000;
  const usedCodes = new Set(existingHouseholds.map((h) => h.householdCode.trim().toUpperCase()));

  for (const h of existingHouseholds) {
    const match = /^HH-(\d+)$/.exec(h.householdCode.trim().toUpperCase());
    if (match) {
      const num = Number(match[1]);
      if (Number.isFinite(num) && num > maxNumber) {
        maxNumber = num;
      }
    }
  }

  let next = maxNumber + 1;
  while (usedCodes.has(`HH-${next}`)) {
    next += 1;
  }
  return `HH-${next}`;
}

export function validateOfficialHouseholdInput(
  payload: HouseholdInputPayload,
  existingHouseholds: Household[],
  editingId?: string
): HouseholdValidationResult {
  const code = payload.householdCode.trim().toUpperCase();
  if (!HOUSEHOLD_CODE_RE.test(code)) {
    return {
      valid: false,
      error: 'Household ID must start with "HH-" followed by 3 to 20 letters/numbers (e.g. HH-1001).',
    };
  }

  const duplicate = existingHouseholds.find(
    (h) => h.id !== editingId && h.householdCode.trim().toUpperCase() === code
  );
  if (duplicate) {
    return {
      valid: false,
      error: `Household ID ${code} already exists. Generate a unique ID before saving.`,
    };
  }

  if (payload.headOfHousehold.trim().length < 2) {
    return {
      valid: false,
      error: 'Head of Household name must be at least 2 characters.',
    };
  }

  if (payload.address.trim().length < 3) {
    return {
      valid: false,
      error: 'Official street/sector address must be at least 3 characters.',
    };
  }

  if (!payload.assignedArea.trim() || payload.assignedArea.trim() === 'Unassigned') {
    return {
      valid: false,
      error: 'Please select or enter an officially assigned area/sector.',
    };
  }

  if (
    !Number.isInteger(payload.eligibleChildrenCount) ||
    payload.eligibleChildrenCount < 0 ||
    payload.eligibleChildrenCount > 20
  ) {
    return {
      valid: false,
      error: 'Eligible children (<5 years) must be a whole number between 0 and 20.',
    };
  }

  if (payload.notes && payload.notes.trim().length > 500) {
    return {
      valid: false,
      error: 'Official field notes cannot exceed 500 characters.',
    };
  }

  if (!payload.authorizedConfirmed) {
    return {
      valid: false,
      error: 'Confirm that only officially authorized campaign household data is being recorded.',
    };
  }

  return { valid: true };
}

export function canUserManageHouseholds(
  currentUser: UserAccount,
  roleMatrix: RolePermissionMatrix[]
): boolean {
  const entry = roleMatrix.find((r) => r.role === currentUser.role);
  return Boolean(entry?.permissions.manageHouseholds);
}

export function canUserArchiveHouseholds(
  currentUser: UserAccount,
  roleMatrix: RolePermissionMatrix[]
): boolean {
  const canManage = canUserManageHouseholds(currentUser, roleMatrix);
  return canManage && (currentUser.role === 'admin' || currentUser.role === 'supervisor');
}

export function getAuthorizedWorkersForAssignment(
  currentUser: UserAccount,
  users: UserAccount[],
  areas: AreaSector[]
): UserAccount[] {
  const activeWorkers = users.filter((u) => u.role === 'worker' && u.status === 'Active');

  if (currentUser.role === 'worker') {
    const matched = activeWorkers.filter(
      (w) =>
        w.id === currentUser.id ||
        w.email.toLowerCase() === currentUser.email.toLowerCase()
    );
    return matched.length > 0 ? matched : [currentUser];
  }

  if (currentUser.role === 'supervisor') {
    const supervisedAreaNames = new Set(
      areas
        .filter((a) => a.supervisorName.toLowerCase() === currentUser.name.toLowerCase())
        .map((a) => a.name.toLowerCase())
    );
    if (supervisedAreaNames.size > 0) {
      return activeWorkers.filter(
        (w) =>
          supervisedAreaNames.has(w.assignedArea.toLowerCase()) ||
          w.assignedArea === 'Unassigned'
      );
    }
  }

  return activeWorkers;
}

export function getAuthorizedHouseholdsForUser(
  households: Household[],
  currentUser: UserAccount,
  areas: AreaSector[],
  users: UserAccount[]
): Household[] {
  if (currentUser.role === 'admin') {
    return households;
  }

  if (currentUser.role === 'worker') {
    return households.filter((h) => {
      if (h.archived) return false;
      const matchesWorkerId = h.assignedWorkerId && h.assignedWorkerId === currentUser.id;
      const matchesWorkerEmail =
        h.assignedWorkerId &&
        h.assignedWorkerId.toLowerCase() === currentUser.email.toLowerCase();
      const matchesExplicitName =
        h.assignedWorkerName &&
        currentUser.name &&
        h.assignedWorkerName.toLowerCase() === currentUser.name.toLowerCase();
      return Boolean(matchesWorkerId || matchesWorkerEmail || matchesExplicitName);
    });
  }

  // Supervisor: authorized team's households (supervised areas, team workers, or records owned by this supervisor)
  const supervisedAreaNames = new Set(
    areas
      .filter((a) => a.supervisorName.toLowerCase() === currentUser.name.toLowerCase())
      .map((a) => a.name.toLowerCase())
  );
  if (currentUser.assignedArea && currentUser.assignedArea !== 'Unassigned') {
    supervisedAreaNames.add(currentUser.assignedArea.toLowerCase());
  }

  const teamWorkerIds = new Set(
    users
      .filter(
        (u) =>
          u.role === 'worker' &&
          (supervisedAreaNames.size === 0 ||
            supervisedAreaNames.has(u.assignedArea.toLowerCase()))
      )
      .map((u) => u.id)
  );

  return households.filter((h) => {
    if (h.supervisorId && h.supervisorId === currentUser.id) return true;
    if (supervisedAreaNames.has(h.assignedArea.toLowerCase())) return true;
    if (h.assignedWorkerId && teamWorkerIds.has(h.assignedWorkerId)) return true;
    if (supervisedAreaNames.size === 0 && !h.supervisorId) return true;
    return false;
  });
}

export interface FieldVisitInputPayload {
  householdId: string;
  campaignId: string;
  visitDate: string;
  visitTime: string;
  eligibleChildrenCount: number;
  vaccinatedChildrenCount: number;
  outcomeStatus: VisitOutcomeStatus;
  verifiedStatus: '' | 'Verified Vaccinated' | 'Partially Vaccinated' | 'Not Vaccinated';
  missedReason?: string;
  followUpRequired: boolean;
  followUpDate?: string;
  notes?: string;
  authorizedConfirmed: boolean;
  correctionReason?: string;
}

export function findDuplicateVisit(
  existingVisits: FieldVisit[],
  householdId: string,
  campaignId: string,
  visitDate: string,
  editingVisitId?: string
): FieldVisit | undefined {
  return existingVisits.find(
    (v) =>
      v.id !== editingVisitId &&
      v.householdId === householdId &&
      v.campaignId === campaignId &&
      v.visitDate === visitDate
  );
}

export function validateFieldVisitInput(
  payload: FieldVisitInputPayload,
  existingVisits: FieldVisit[],
  editingVisitId?: string
): HouseholdValidationResult {
  if (!payload.householdId) {
    return { valid: false, error: 'Please select an assigned household.' };
  }
  if (!payload.visitDate) {
    return { valid: false, error: 'Visit date is required.' };
  }
  if (!payload.visitTime) {
    return { valid: false, error: 'Visit time is required.' };
  }

  const duplicate = findDuplicateVisit(
    existingVisits,
    payload.householdId,
    payload.campaignId || 'general-polio-round',
    payload.visitDate,
    editingVisitId
  );
  if (duplicate) {
    return {
      valid: false,
      error: `Duplicate visit blocked: a visit for ${duplicate.householdCode} in this campaign on ${payload.visitDate} already exists.`,
    };
  }

  if (
    !Number.isInteger(payload.eligibleChildrenCount) ||
    payload.eligibleChildrenCount < 0 ||
    payload.eligibleChildrenCount > 20
  ) {
    return {
      valid: false,
      error: 'Eligible children count must be a whole number between 0 and 20.',
    };
  }

  if (!payload.verifiedStatus) {
    return {
      valid: false,
      error: 'Select the vaccination outcome explicitly from the campaign form (do not leave unselected).',
    };
  }

  if (
    !Number.isInteger(payload.vaccinatedChildrenCount) ||
    payload.vaccinatedChildrenCount < 0 ||
    payload.vaccinatedChildrenCount > payload.eligibleChildrenCount
  ) {
    return {
      valid: false,
      error: 'Vaccinated children count must be between 0 and the eligible children count.',
    };
  }

  if (
    (payload.outcomeStatus !== 'Completed' || payload.verifiedStatus !== 'Verified Vaccinated') &&
    (!payload.missedReason || !payload.missedReason.trim())
  ) {
    return {
      valid: false,
      error: 'Please select a missed or incomplete visit reason.',
    };
  }

  if (payload.followUpRequired && !payload.followUpDate) {
    return {
      valid: false,
      error: 'Please choose a follow-up date when follow-up is required.',
    };
  }

  if (editingVisitId && (!payload.correctionReason || payload.correctionReason.trim().length < 3)) {
    return {
      valid: false,
      error: 'Enter an authorized correction reason (at least 3 characters).',
    };
  }

  if (!payload.authorizedConfirmed) {
    return {
      valid: false,
      error: 'Confirm that this entry reflects actual observed campaign form information.',
    };
  }

  return { valid: true };
}

export function canUserRecordVisitForHousehold(
  currentUser: UserAccount,
  roleMatrix: RolePermissionMatrix[],
  household: Household | undefined
): boolean {
  if (!household || household.archived) return false;
  const entry = roleMatrix.find((r) => r.role === currentUser.role);
  if (!entry?.permissions.recordVisits) return false;

  if (currentUser.role === 'admin' || currentUser.role === 'supervisor') {
    return true;
  }

  // Workers can record visits ONLY for households assigned to them
  return Boolean(
    household.assignedWorkerId === currentUser.id ||
      household.assignedWorkerId.toLowerCase() === currentUser.email.toLowerCase() ||
      (household.assignedWorkerName &&
        household.assignedWorkerName.toLowerCase() === currentUser.name.toLowerCase())
  );
}

export function canUserCorrectVisit(
  currentUser: UserAccount,
  roleMatrix: RolePermissionMatrix[],
  visit: FieldVisit,
  authorizedHouseholds: Household[]
): boolean {
  const entry = roleMatrix.find((r) => r.role === currentUser.role);
  if (!entry?.permissions.recordVisits) return false;

  if (currentUser.role === 'admin') return true;

  const hhVisible = authorizedHouseholds.some((h) => h.id === visit.householdId);
  if (!hhVisible) return false;

  if (currentUser.role === 'supervisor') return true;

  return Boolean(
    visit.workerId === currentUser.id ||
      visit.workerName.toLowerCase() === currentUser.name.toLowerCase()
  );
}

export function getAuthorizedVisitsForUser(
  visits: FieldVisit[],
  currentUser: UserAccount,
  authorizedHouseholds: Household[],
  areas: AreaSector[],
  users: UserAccount[]
): FieldVisit[] {
  if (currentUser.role === 'admin') {
    return visits;
  }

  const authorizedHouseholdIds = new Set(authorizedHouseholds.map((h) => h.id));

  if (currentUser.role === 'worker') {
    return visits.filter(
      (v) =>
        authorizedHouseholdIds.has(v.householdId) ||
        v.workerId === currentUser.id
    );
  }

  // Supervisor: authorized team's visits
  const supervisedAreaNames = new Set(
    areas
      .filter((a) => a.supervisorName.toLowerCase() === currentUser.name.toLowerCase())
      .map((a) => a.name.toLowerCase())
  );
  if (currentUser.assignedArea && currentUser.assignedArea !== 'Unassigned') {
    supervisedAreaNames.add(currentUser.assignedArea.toLowerCase());
  }
  const teamWorkerIds = new Set(
    users
      .filter(
        (u) =>
          u.role === 'worker' &&
          (supervisedAreaNames.size === 0 ||
            supervisedAreaNames.has(u.assignedArea.toLowerCase()))
      )
      .map((u) => u.id)
  );

  return visits.filter(
    (v) =>
      authorizedHouseholdIds.has(v.householdId) ||
      supervisedAreaNames.has(v.assignedArea.toLowerCase()) ||
      teamWorkerIds.has(v.workerId) ||
      v.workerId === currentUser.id
  );
}

export function getTodayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function resolveFollowUpStatus(
  task: Pick<FollowUpTask, 'dueDate' | 'status'>,
  referenceDate: string = getTodayIsoDate()
): FollowUpStatus {
  if (task.status === 'Completed') return 'Completed';
  if (!task.dueDate) return 'Pending';
  if (task.dueDate < referenceDate) return 'Overdue';
  if (task.dueDate === referenceDate) return 'Due Today';
  return 'Pending';
}

export function isVisitEligibleForFollowUp(
  visit: Pick<FieldVisit, 'followUpRequired' | 'outcomeStatus' | 'verifiedStatus'>
): boolean {
  return Boolean(
    visit.followUpRequired ||
      visit.outcomeStatus === 'Household Closed' ||
      visit.outcomeStatus === 'Revisit Required' ||
      visit.verifiedStatus !== 'Verified Vaccinated'
  );
}

export function deriveDefaultFollowUpDate(visitDate: string, explicitFollowUpDate?: string): string {
  if (explicitFollowUpDate && explicitFollowUpDate.trim()) {
    return explicitFollowUpDate.trim();
  }
  const base = visitDate ? new Date(`${visitDate}T00:00:00Z`) : new Date();
  if (Number.isNaN(base.getTime())) return getTodayIsoDate();
  base.setUTCDate(base.getUTCDate() + 1);
  return base.toISOString().slice(0, 10);
}

export function buildFollowUpFromVisit(
  visit: FieldVisit,
  actor: Pick<UserAccount, 'name' | 'role'>,
  household?: Household
): Omit<FollowUpTask, 'id'> {
  const dueDate = deriveDefaultFollowUpDate(visit.visitDate, visit.followUpDate);
  const status = resolveFollowUpStatus({ dueDate, status: 'Pending' });
  const reason =
    visit.missedReason?.trim() ||
    (visit.outcomeStatus === 'Household Closed'
      ? 'Household Closed — revisit required'
      : visit.outcomeStatus === 'Revisit Required'
      ? 'Revisit Required from field visit'
      : visit.verifiedStatus !== 'Verified Vaccinated'
      ? `${visit.verifiedStatus} — follow-up required`
      : 'Scheduled follow-up visit');
  const nowIso = new Date().toISOString();
  const initialEntry: FollowUpHistoryEntry = {
    id: `fuh-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toLocaleString(),
    actorName: actor.name,
    actorRole: actor.role,
    action: 'Auto-created from eligible field visit',
    newStatus: status,
    newDueDate: dueDate,
    revisitOutcome: visit.outcomeStatus,
    note: visit.notes?.trim() || `Source visit on ${visit.visitDate}`,
  };

  return {
    householdId: visit.householdId,
    householdCode: visit.householdCode || household?.householdCode || '',
    headOfHousehold: visit.headOfHousehold || household?.headOfHousehold || '',
    assignedArea: visit.assignedArea || household?.assignedArea || 'Unassigned',
    assignedWorkerId: visit.workerId || household?.assignedWorkerId || '',
    assignedWorkerName: visit.workerName || household?.assignedWorkerName || 'Unassigned',
    campaignId: visit.campaignId || household?.campaignId || '',
    campaignName: visit.campaignName || household?.campaignName || '',
    sourceVisitId: visit.id,
    sourceVisitDate: visit.visitDate,
    dueDate,
    status,
    reason,
    priority: 'High',
    eligibleChildren: Math.max(0, visit.eligibleChildrenCount - visit.vaccinatedChildrenCount),
    lastAttemptNotes: visit.notes?.trim() || `Logged from field visit on ${visit.visitDate}.`,
    synced: false,
    pendingSyncAction: 'create',
    history: [initialEntry],
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function canUserManageFollowUps(
  currentUser: UserAccount,
  roleMatrix: RolePermissionMatrix[]
): boolean {
  const entry = roleMatrix.find((r) => r.role === currentUser.role);
  return Boolean(entry?.permissions.manageFollowUps);
}

export function canUserAccessFollowUp(
  task: FollowUpTask,
  currentUser: UserAccount,
  authorizedHouseholds: Household[],
  areas: AreaSector[],
  users: UserAccount[]
): boolean {
  if (currentUser.role === 'admin') return true;
  if (authorizedHouseholds.some((h) => h.id === task.householdId)) return true;

  if (currentUser.role === 'worker') {
    return Boolean(
      (task.assignedWorkerId &&
        (task.assignedWorkerId === currentUser.id ||
          task.assignedWorkerId.toLowerCase() === currentUser.email.toLowerCase())) ||
        (task.assignedWorkerName &&
          currentUser.name &&
          task.assignedWorkerName.toLowerCase() === currentUser.name.toLowerCase())
    );
  }

  const supervisedAreaNames = new Set(
    areas
      .filter((a) => a.supervisorName.toLowerCase() === currentUser.name.toLowerCase())
      .map((a) => a.name.toLowerCase())
  );
  if (currentUser.assignedArea && currentUser.assignedArea !== 'Unassigned') {
    supervisedAreaNames.add(currentUser.assignedArea.toLowerCase());
  }

  const teamWorkerIds = new Set(
    users
      .filter(
        (u) =>
          u.role === 'worker' &&
          (supervisedAreaNames.size === 0 ||
            supervisedAreaNames.has(u.assignedArea.toLowerCase()))
      )
      .map((u) => u.id)
  );

  return Boolean(
    supervisedAreaNames.has(task.assignedArea.toLowerCase()) ||
      (task.assignedWorkerId && teamWorkerIds.has(task.assignedWorkerId)) ||
      (supervisedAreaNames.size === 0 && currentUser.role === 'supervisor')
  );
}

export function getAuthorizedFollowUpsForUser(
  followUps: FollowUpTask[],
  currentUser: UserAccount,
  authorizedHouseholds: Household[],
  areas: AreaSector[],
  users: UserAccount[]
): FollowUpTask[] {
  const today = getTodayIsoDate();
  return followUps
    .filter((task) => canUserAccessFollowUp(task, currentUser, authorizedHouseholds, areas, users))
    .map((task) => ({
      ...task,
      status: resolveFollowUpStatus(task, today),
    }));
}

export interface FollowUpRevisitUpdateInput {
  status: FollowUpStatus;
  dueDate: string;
  priority: 'High' | 'Normal';
  note?: string;
  includeRevisitResult: boolean;
  revisitDate?: string;
  revisitTime?: string;
  revisitOutcomeStatus?: VisitOutcomeStatus;
  revisitVerifiedStatus?: '' | 'Verified Vaccinated' | 'Partially Vaccinated' | 'Not Vaccinated';
  revisitVaccinatedCount?: number;
  revisitMissedReason?: string;
  revisitResultNotes?: string;
  authorizedConfirmed?: boolean;
}

export function validateFollowUpUpdatePayload(
  input: FollowUpRevisitUpdateInput,
  task: FollowUpTask
): HouseholdValidationResult {
  if (!input.dueDate) {
    return { valid: false, error: 'Scheduled revisit date is required.' };
  }

  if (input.includeRevisitResult || input.status === 'Completed') {
    if (!input.revisitDate) {
      return { valid: false, error: 'Actual revisit date is required when logging revisit outcome.' };
    }
    if (!input.revisitTime) {
      return { valid: false, error: 'Actual revisit time is required.' };
    }
    if (!input.revisitOutcomeStatus) {
      return { valid: false, error: 'Select the actual revisit outcome status.' };
    }
    if (!input.revisitVerifiedStatus) {
      return {
        valid: false,
        error: 'Explicitly select the observed revisit vaccination result (never auto-invented).',
      };
    }
    const maxEligible = Math.max(0, task.eligibleChildren);
    const count = input.revisitVaccinatedCount ?? -1;
    if (!Number.isInteger(count) || count < 0 || (maxEligible > 0 && count > maxEligible)) {
      return {
        valid: false,
        error: `Vaccinated children count must be a whole number between 0 and ${maxEligible}.`,
      };
    }
    if (
      (input.revisitOutcomeStatus !== 'Completed' ||
        input.revisitVerifiedStatus !== 'Verified Vaccinated') &&
      (!input.revisitMissedReason || !input.revisitMissedReason.trim())
    ) {
      return {
        valid: false,
        error: 'Select a reason if the revisit did not result in full verification.',
      };
    }
    if (!input.authorizedConfirmed) {
      return {
        valid: false,
        error: 'Confirm that this revisit outcome reflects actual observed field information.',
      };
    }
  }

  return { valid: true };
}

export interface WorkspaceSnapshot {
  households: Household[] | null;
  childrenRecords: ChildRecord[] | null;
  visits: FieldVisit[] | null;
  followUps: FollowUpTask[] | null;
  campaigns: Campaign[] | null;
  areas: AreaSector[] | null;
  notifications: NotificationItem[] | null;
  logs: SystemActivityLog[] | null;
  roleMatrix: RolePermissionMatrix[] | null;
}

export interface QatraDataRepository {
  fetchWorkspace(): Promise<WorkspaceSnapshot>;
  fetchHouseholds(): Promise<Household[]>;
  createHousehold(payload: Omit<Household, 'id'>): Promise<Household>;
  updateHousehold(id: string, patch: Partial<Household>): Promise<Household>;
  archiveHousehold(id: string, actorId: string): Promise<void>;
  restoreHousehold(id: string): Promise<void>;
  fetchVisits(): Promise<FieldVisit[]>;
  recordVisit(payload: Omit<FieldVisit, 'id'>): Promise<FieldVisit>;
  updateVisit(id: string, patch: Partial<FieldVisit>): Promise<FieldVisit>;
  fetchFollowUps(): Promise<FollowUpTask[]>;
  createFollowUp(payload: Omit<FollowUpTask, 'id'>): Promise<FollowUpTask>;
  updateFollowUp(
    id: string,
    patch: Partial<FollowUpTask>,
    historyEntry?: FollowUpHistoryEntry
  ): Promise<FollowUpTask>;
  addChildRecord(payload: Omit<ChildRecord, 'id'>): Promise<ChildRecord>;
  updateFollowUpStatus(id: string, status: FollowUpStatus): Promise<void>;
  createCampaign(payload: Omit<Campaign, 'id'>): Promise<Campaign>;
  fetchUsers(): Promise<UserAccount[]>;
  createUser(payload: Omit<UserAccount, 'id'>): Promise<UserAccount>;
  updateUserStatus(email: string, status: UserAccount['status']): Promise<void>;
  createArea(payload: Omit<AreaSector, 'id'>): Promise<AreaSector>;
  createNotification(payload: Omit<NotificationItem, 'id'>): Promise<NotificationItem>;
  markNotificationRead(id: string): Promise<void>;
  markAllNotificationsRead(): Promise<void>;
  updateRolePermission(
    role: UserAccount['role'],
    key: keyof RolePermissionMatrix['permissions'],
    value: boolean
  ): Promise<void>;
  syncPendingRecords(
    visits: FieldVisit[],
    followUps?: FollowUpTask[]
  ): Promise<{
    syncedCount: number;
    syncedVisitsCount: number;
    syncedFollowUpsCount: number;
    syncedAt: string;
    visitIdMap?: Record<string, string>;
    followUpIdMap?: Record<string, string>;
  }>;
  appendAuditLog(
    entry: Omit<SystemActivityLog, 'id'>,
    actorId?: string
  ): Promise<SystemActivityLog>;
  verifyAuthorizedSignIn(
    email: string,
    password: string
  ): Promise<{
    allowed: boolean;
    email: string;
    role: UserAccount['role'] | '';
    name: string;
    phone: string;
    assignedArea: string;
    profileCompleted: boolean;
  } | null>;
  saveSignInProfile(payload: {
    email: string;
    role: UserAccount['role'];
    username: string;
    phone: string;
  }): Promise<{
    id: string;
    name: string;
    phone: string;
    savedToRemote: boolean;
    sessionToken?: string;
  }>;
  verifyUserSession(sessionToken: string): Promise<{
    active: boolean;
    profileId?: string;
    email?: string;
    role?: UserAccount['role'];
    username?: string;
    phone?: string;
  } | null>;
  signOutUserSession(sessionToken: string): Promise<void>;
}

interface SupabaseHouseholdRow {
  id: string;
  household_code: string;
  head_of_household: string;
  address: string;
  campaign_id?: string | null;
  campaign_name?: string | null;
  assigned_area: string;
  assigned_worker_id?: string | null;
  assigned_worker_name: string;
  supervisor_id?: string | null;
  official_registry_ref?: string | null;
  eligible_children_count: number;
  last_visit_date?: string | null;
  visit_status: VisitStatus;
  follow_up_status: FollowUpStatus | 'None';
  follow_up_date?: string | null;
  notes?: string | null;
  gps_tag?: string | null;
  archived: boolean;
  archived_at?: string | null;
  archived_by?: string | null;
  created_at?: string;
  updated_at?: string;
}

function mapRowToHousehold(row: SupabaseHouseholdRow): Household {
  return {
    id: row.id,
    householdCode: row.household_code,
    headOfHousehold: row.head_of_household,
    address: row.address,
    campaignId: row.campaign_id ?? undefined,
    campaignName: row.campaign_name ?? undefined,
    assignedArea: row.assigned_area,
    assignedWorkerId: row.assigned_worker_id ?? '',
    assignedWorkerName: row.assigned_worker_name,
    supervisorId: row.supervisor_id ?? undefined,
    officialRegistryRef: row.official_registry_ref ?? undefined,
    eligibleChildrenCount: row.eligible_children_count,
    lastVisitDate: row.last_visit_date ?? 'Not visited',
    visitStatus: row.visit_status,
    followUpStatus: row.follow_up_status,
    followUpDate: row.follow_up_date ?? undefined,
    notes: row.notes ?? undefined,
    gpsTag: row.gps_tag ?? undefined,
    archived: row.archived,
    archivedAt: row.archived_at ?? undefined,
    archivedBy: row.archived_by ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export const createSupabaseRestRepository = (
  supabaseUrl: string,
  anonKey: string,
  bearerToken?: string
): QatraDataRepository => {
  const baseUrl = supabaseUrl.replace(/\/+$/, '');
  const buildHeaders = () => {
    const token = bearerToken || (anonKey.split('.').length === 3 ? anonKey : '');
    return {
      apikey: anonKey,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    };
  };

  const postWorkspaceBackend = async <T,>(
    entity: string,
    action: string,
    body: Record<string, unknown> = {}
  ): Promise<{ ok: boolean; data?: T; id?: string } | null> => {
    try {
      const res = await fetch('/api/workspace', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entity, action, ...body }),
      });
      if (res.ok) {
        return (await res.json()) as { ok: boolean; data?: T; id?: string };
      }
    } catch {
      // Fallback to direct Supabase REST
    }
    return null;
  };

  return {
    async fetchWorkspace() {
      try {
        const res = await fetch('/api/workspace', { method: 'GET', cache: 'no-store' });
        if (res.ok) {
          const json = (await res.json()) as { ok?: boolean } & Partial<WorkspaceSnapshot>;
          if (json.ok) {
            return {
              households: json.households ?? null,
              childrenRecords: json.childrenRecords ?? null,
              visits: json.visits ?? null,
              followUps: json.followUps ?? null,
              campaigns: json.campaigns ?? null,
              areas: json.areas ?? null,
              notifications: json.notifications ?? null,
              logs: json.logs ?? null,
              roleMatrix: json.roleMatrix ?? null,
            };
          }
        }
      } catch {
        // Fallback to direct Supabase REST queries below
      }

      const [households, visits, followUps] = await Promise.all([
        this.fetchHouseholds().catch(() => null),
        this.fetchVisits().catch(() => null),
        this.fetchFollowUps().catch(() => null),
      ]);

      return {
        households,
        childrenRecords: null,
        visits,
        followUps,
        campaigns: null,
        areas: null,
        notifications: null,
        logs: null,
        roleMatrix: null,
      };
    },
    async fetchHouseholds() {
      try {
        const res = await fetch('/api/workspace', { method: 'GET', cache: 'no-store' });
        if (res.ok) {
          const json = (await res.json()) as { households?: Household[] | null };
          if (Array.isArray(json.households)) return json.households;
        }
      } catch {
        // Fallback to direct Supabase
      }
      const res = await fetch(`${baseUrl}/rest/v1/households?order=created_at.desc`, {
        headers: buildHeaders(),
      });
      if (!res.ok) throw new Error('Failed to load households from Supabase.');
      const rows = (await res.json()) as SupabaseHouseholdRow[];
      return rows.map(mapRowToHousehold);
    },
    async createHousehold(payload) {
      const backend = await postWorkspaceBackend<Household>('household', 'create', { payload });
      if (backend?.ok && backend.data) return backend.data;

      const res = await fetch(`${baseUrl}/rest/v1/households`, {
        method: 'POST',
        headers: buildHeaders(),
        body: JSON.stringify({
          household_code: payload.householdCode,
          head_of_household: payload.headOfHousehold,
          address: payload.address,
          campaign_id: toUuid(payload.campaignId),
          campaign_name: payload.campaignName || null,
          assigned_area: payload.assignedArea,
          assigned_worker_id: toUuid(payload.assignedWorkerId),
          assigned_worker_name: payload.assignedWorkerName,
          supervisor_id: toUuid(payload.supervisorId),
          official_registry_ref: payload.officialRegistryRef || null,
          eligible_children_count: payload.eligibleChildrenCount,
          last_visit_date:
            payload.lastVisitDate && payload.lastVisitDate !== 'Not visited'
              ? payload.lastVisitDate
              : null,
          visit_status: payload.visitStatus,
          follow_up_status: payload.followUpStatus,
          follow_up_date: payload.followUpDate || null,
          notes: payload.notes || null,
          gps_tag: payload.gpsTag || null,
          archived: Boolean(payload.archived),
        }),
      });
      if (!res.ok) throw new Error('Failed to save household record to Supabase.');
      const rows = (await res.json()) as SupabaseHouseholdRow[];
      return mapRowToHousehold(rows[0]);
    },
    async updateHousehold(id, patch) {
      const backend = await postWorkspaceBackend<Household>('household', 'update', {
        id,
        payload: patch,
      });
      if (backend?.ok && backend.data) return backend.data;

      const res = await fetch(`${baseUrl}/rest/v1/households?id=eq.${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: buildHeaders(),
        body: JSON.stringify({
          ...(patch.headOfHousehold !== undefined ? { head_of_household: patch.headOfHousehold } : {}),
          ...(patch.address !== undefined ? { address: patch.address } : {}),
          ...(patch.campaignId !== undefined ? { campaign_id: toUuid(patch.campaignId) } : {}),
          ...(patch.campaignName !== undefined ? { campaign_name: patch.campaignName || null } : {}),
          ...(patch.assignedArea !== undefined ? { assigned_area: patch.assignedArea } : {}),
          ...(patch.assignedWorkerId !== undefined
            ? { assigned_worker_id: toUuid(patch.assignedWorkerId) }
            : {}),
          ...(patch.assignedWorkerName !== undefined
            ? { assigned_worker_name: patch.assignedWorkerName }
            : {}),
          ...(patch.officialRegistryRef !== undefined
            ? { official_registry_ref: patch.officialRegistryRef || null }
            : {}),
          ...(patch.eligibleChildrenCount !== undefined
            ? { eligible_children_count: patch.eligibleChildrenCount }
            : {}),
          ...(patch.lastVisitDate !== undefined
            ? {
                last_visit_date:
                  patch.lastVisitDate && patch.lastVisitDate !== 'Not visited'
                    ? patch.lastVisitDate
                    : null,
              }
            : {}),
          ...(patch.visitStatus !== undefined ? { visit_status: patch.visitStatus } : {}),
          ...(patch.followUpStatus !== undefined ? { follow_up_status: patch.followUpStatus } : {}),
          ...(patch.followUpDate !== undefined ? { follow_up_date: patch.followUpDate || null } : {}),
          ...(patch.notes !== undefined ? { notes: patch.notes || null } : {}),
          ...(patch.gpsTag !== undefined ? { gps_tag: patch.gpsTag || null } : {}),
          ...(patch.archived !== undefined ? { archived: patch.archived } : {}),
        }),
      });
      if (!res.ok) throw new Error('Failed to update household in Supabase.');
      const rows = (await res.json()) as SupabaseHouseholdRow[];
      return mapRowToHousehold(rows[0]);
    },
    async archiveHousehold(id, actorId) {
      const backend = await postWorkspaceBackend('household', 'archive', {
        id,
        payload: { actorId },
      });
      if (backend?.ok) return;

      const res = await fetch(`${baseUrl}/rest/v1/households?id=eq.${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: buildHeaders(),
        body: JSON.stringify({
          archived: true,
          archived_at: new Date().toISOString(),
          archived_by: toUuid(actorId),
        }),
      });
      if (!res.ok) throw new Error('Failed to archive household in Supabase.');
    },
    async restoreHousehold(id) {
      const backend = await postWorkspaceBackend('household', 'restore', { id });
      if (backend?.ok) return;

      const res = await fetch(`${baseUrl}/rest/v1/households?id=eq.${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: buildHeaders(),
        body: JSON.stringify({
          archived: false,
          archived_at: null,
          archived_by: null,
        }),
      });
      if (!res.ok) throw new Error('Failed to restore household in Supabase.');
    },
    async fetchVisits() {
      const res = await fetch(`${baseUrl}/rest/v1/field_visits?order=visit_date.desc,created_at.desc`, {
        headers: buildHeaders(),
      });
      if (!res.ok) throw new Error('Failed to load field visits from Supabase.');
      const rows = (await res.json()) as Array<Record<string, unknown>>;
      return rows.map((row) => ({
        id: String(row.id),
        householdId: String(row.household_id),
        householdCode: String(row.household_code || ''),
        headOfHousehold: '',
        assignedArea: '',
        campaignId: row.campaign_id ? String(row.campaign_id) : '',
        campaignName: String(row.campaign_name || ''),
        visitDate: String(row.visit_date || ''),
        visitTime: row.visit_time ? String(row.visit_time).slice(0, 5) : undefined,
        workerId: row.worker_id ? String(row.worker_id) : '',
        workerName: String(row.worker_name || ''),
        eligibleChildrenCount: Number(row.eligible_children_count || 0),
        vaccinatedChildrenCount: Number(row.vaccinated_children_count || 0),
        outcomeStatus: (row.outcome_status as VisitOutcomeStatus) || 'Completed',
        verifiedStatus:
          (row.verified_status as FieldVisit['verifiedStatus']) || 'Not Vaccinated',
        missedReason: row.missed_reason ? String(row.missed_reason) : undefined,
        followUpRequired: Boolean(row.follow_up_required),
        followUpDate: row.follow_up_date ? String(row.follow_up_date) : undefined,
        notes: row.notes ? String(row.notes) : undefined,
        synced: true,
        authorizedConfirmed: Boolean(row.authorized_confirmed ?? true),
        correctedBy: row.corrected_by ? String(row.corrected_by) : undefined,
        correctionReason: row.correction_reason ? String(row.correction_reason) : undefined,
        updatedAt: row.updated_at ? String(row.updated_at) : undefined,
      }));
    },
    async recordVisit(payload) {
      const backend = await postWorkspaceBackend<FieldVisit>('visit', 'create', { payload });
      if (backend?.ok && backend.id) {
        return { ...payload, id: backend.id, synced: true };
      }

      const res = await fetch(`${baseUrl}/rest/v1/field_visits`, {
        method: 'POST',
        headers: buildHeaders(),
        body: JSON.stringify({
          household_id: toUuid(payload.householdId),
          household_code: payload.householdCode,
          campaign_id: toUuid(payload.campaignId),
          campaign_name: payload.campaignName,
          visit_date: payload.visitDate,
          visit_time: payload.visitTime || '09:00',
          worker_id: toUuid(payload.workerId),
          worker_name: payload.workerName,
          eligible_children_count: payload.eligibleChildrenCount,
          vaccinated_children_count: payload.vaccinatedChildrenCount,
          outcome_status: payload.outcomeStatus || 'Completed',
          verified_status: payload.verifiedStatus,
          missed_reason: payload.missedReason || null,
          follow_up_required: payload.followUpRequired,
          follow_up_date: payload.followUpDate || null,
          notes: payload.notes || null,
          authorized_confirmed: Boolean(payload.authorizedConfirmed ?? true),
        }),
      });
      if (!res.ok) throw new Error('Failed to save field visit to Supabase.');
      const rows = (await res.json()) as Array<Record<string, unknown>>;
      return { ...payload, id: String(rows[0]?.id || `vis-${Date.now()}`), synced: true };
    },
    async updateVisit(id, patch) {
      const backend = await postWorkspaceBackend('visit', 'update', { id, payload: patch });
      if (!backend?.ok) {
        const res = await fetch(`${baseUrl}/rest/v1/field_visits?id=eq.${encodeURIComponent(id)}`, {
          method: 'PATCH',
          headers: buildHeaders(),
          body: JSON.stringify({
            ...(patch.visitDate !== undefined ? { visit_date: patch.visitDate } : {}),
            ...(patch.visitTime !== undefined ? { visit_time: patch.visitTime } : {}),
            ...(patch.campaignId !== undefined ? { campaign_id: toUuid(patch.campaignId) } : {}),
            ...(patch.campaignName !== undefined ? { campaign_name: patch.campaignName } : {}),
            ...(patch.eligibleChildrenCount !== undefined
              ? { eligible_children_count: patch.eligibleChildrenCount }
              : {}),
            ...(patch.vaccinatedChildrenCount !== undefined
              ? { vaccinated_children_count: patch.vaccinatedChildrenCount }
              : {}),
            ...(patch.outcomeStatus !== undefined ? { outcome_status: patch.outcomeStatus } : {}),
            ...(patch.verifiedStatus !== undefined ? { verified_status: patch.verifiedStatus } : {}),
            ...(patch.missedReason !== undefined ? { missed_reason: patch.missedReason || null } : {}),
            ...(patch.followUpRequired !== undefined
              ? { follow_up_required: patch.followUpRequired }
              : {}),
            ...(patch.followUpDate !== undefined ? { follow_up_date: patch.followUpDate || null } : {}),
            ...(patch.notes !== undefined ? { notes: patch.notes || null } : {}),
            ...(patch.correctedBy !== undefined ? { corrected_by: patch.correctedBy || null } : {}),
            ...(patch.correctionReason !== undefined
              ? { correction_reason: patch.correctionReason || null }
              : {}),
          }),
        });
        if (!res.ok) throw new Error('Failed to update visit in Supabase.');
      }
      return {
        id,
        householdId: patch.householdId || '',
        householdCode: patch.householdCode || '',
        headOfHousehold: patch.headOfHousehold || '',
        assignedArea: patch.assignedArea || '',
        campaignId: patch.campaignId || '',
        campaignName: patch.campaignName || '',
        visitDate: patch.visitDate || '',
        workerId: patch.workerId || '',
        workerName: patch.workerName || '',
        eligibleChildrenCount: patch.eligibleChildrenCount ?? 0,
        vaccinatedChildrenCount: patch.vaccinatedChildrenCount ?? 0,
        verifiedStatus: patch.verifiedStatus || 'Not Vaccinated',
        followUpRequired: Boolean(patch.followUpRequired),
        synced: true,
        ...patch,
      };
    },
    async fetchFollowUps() {
      const res = await fetch(
        `${baseUrl}/rest/v1/follow_ups?select=*,follow_up_history(*)&order=due_date.asc`,
        {
          headers: buildHeaders(),
        }
      );
      if (!res.ok) throw new Error('Failed to load follow-ups from Supabase.');
      const rows = (await res.json()) as Array<Record<string, unknown>>;
      return rows.map((row) => {
        const rawHistory = Array.isArray(row.follow_up_history)
          ? (row.follow_up_history as Array<Record<string, unknown>>)
          : [];
        const history: FollowUpHistoryEntry[] = rawHistory.map((h) => ({
          id: String(h.id),
          timestamp: String(h.created_at || ''),
          actorName: String(h.actor_name || ''),
          actorRole: (h.actor_role as FollowUpHistoryEntry['actorRole']) || 'worker',
          action: String(h.action || ''),
          previousStatus: h.previous_status ? (String(h.previous_status) as FollowUpStatus) : undefined,
          newStatus: String(h.new_status || 'Pending') as FollowUpStatus,
          previousDueDate: h.previous_due_date ? String(h.previous_due_date) : undefined,
          newDueDate: h.new_due_date ? String(h.new_due_date) : undefined,
          revisitOutcome: h.revisit_outcome
            ? (String(h.revisit_outcome) as VisitOutcomeStatus)
            : undefined,
          note: h.note ? String(h.note) : undefined,
        }));
        const dueDate = String(row.due_date || '');
        const rawStatus = (row.status as FollowUpStatus) || 'Pending';
        return {
          id: String(row.id),
          householdId: String(row.household_id),
          householdCode: String(row.household_code || ''),
          headOfHousehold: String(row.head_of_household || ''),
          assignedArea: String(row.assigned_area || ''),
          assignedWorkerId: row.assigned_worker_id ? String(row.assigned_worker_id) : undefined,
          assignedWorkerName: String(row.assigned_worker_name || 'Unassigned'),
          campaignId: row.campaign_id ? String(row.campaign_id) : undefined,
          campaignName: row.campaign_name ? String(row.campaign_name) : undefined,
          sourceVisitId: row.source_visit_id ? String(row.source_visit_id) : undefined,
          sourceVisitDate: row.source_visit_date ? String(row.source_visit_date) : undefined,
          dueDate,
          status: resolveFollowUpStatus({ dueDate, status: rawStatus }),
          reason: String(row.reason || ''),
          priority: (row.priority as 'High' | 'Normal') || 'High',
          eligibleChildren: Number(row.eligible_children || 0),
          lastAttemptNotes: String(row.last_attempt_notes || ''),
          revisitDate: row.revisit_date ? String(row.revisit_date) : undefined,
          revisitTime: row.revisit_time ? String(row.revisit_time).slice(0, 5) : undefined,
          revisitOutcomeStatus: row.revisit_outcome_status
            ? (String(row.revisit_outcome_status) as VisitOutcomeStatus)
            : undefined,
          revisitVerifiedStatus: row.revisit_verified_status
            ? (String(row.revisit_verified_status) as FollowUpTask['revisitVerifiedStatus'])
            : undefined,
          revisitVaccinatedCount:
            typeof row.revisit_vaccinated_count === 'number'
              ? row.revisit_vaccinated_count
              : undefined,
          revisitMissedReason: row.revisit_missed_reason
            ? String(row.revisit_missed_reason)
            : undefined,
          revisitResultNotes: row.revisit_result_notes
            ? String(row.revisit_result_notes)
            : undefined,
          revisitRecordedBy: row.revisit_recorded_by ? String(row.revisit_recorded_by) : undefined,
          revisitVisitId: row.revisit_visit_id ? String(row.revisit_visit_id) : undefined,
          synced: true,
          history,
          createdAt: row.created_at ? String(row.created_at) : undefined,
          updatedAt: row.updated_at ? String(row.updated_at) : undefined,
        };
      });
    },
    async createFollowUp(payload) {
      const backend = await postWorkspaceBackend('followup', 'create', { payload });
      if (backend?.ok && backend.id) {
        return { ...payload, id: backend.id, synced: true, pendingSyncAction: undefined };
      }

      const res = await fetch(`${baseUrl}/rest/v1/follow_ups`, {
        method: 'POST',
        headers: buildHeaders(),
        body: JSON.stringify({
          household_id: toUuid(payload.householdId),
          household_code: payload.householdCode,
          head_of_household: payload.headOfHousehold,
          assigned_area: payload.assignedArea,
          assigned_worker_id: toUuid(payload.assignedWorkerId),
          assigned_worker_name: payload.assignedWorkerName,
          campaign_id: toUuid(payload.campaignId),
          campaign_name: payload.campaignName || null,
          source_visit_id: toUuid(payload.sourceVisitId),
          source_visit_date: payload.sourceVisitDate || null,
          due_date: payload.dueDate,
          status: payload.status,
          reason: payload.reason,
          priority: payload.priority,
          eligible_children: payload.eligibleChildren,
          last_attempt_notes: payload.lastAttemptNotes,
        }),
      });
      if (!res.ok) throw new Error('Failed to create follow-up in Supabase.');
      const rows = (await res.json()) as Array<Record<string, unknown>>;
      const createdId = String(rows[0]?.id || `fu-${Date.now()}`);
      const firstHistory = payload.history?.[0];
      if (firstHistory) {
        await fetch(`${baseUrl}/rest/v1/follow_up_history`, {
          method: 'POST',
          headers: buildHeaders(),
          body: JSON.stringify({
            follow_up_id: createdId,
            actor_name: firstHistory.actorName,
            actor_role: firstHistory.actorRole,
            action: firstHistory.action,
            new_status: firstHistory.newStatus,
            new_due_date: firstHistory.newDueDate || null,
            revisit_outcome: firstHistory.revisitOutcome || null,
            note: firstHistory.note || '',
          }),
        });
      }
      return { ...payload, id: createdId, synced: true, pendingSyncAction: undefined };
    },
    async updateFollowUp(id, patch, historyEntry) {
      const backend = await postWorkspaceBackend('followup', 'update', {
        id,
        payload: patch,
        historyEntry,
      });
      if (!backend?.ok) {
        const res = await fetch(`${baseUrl}/rest/v1/follow_ups?id=eq.${encodeURIComponent(id)}`, {
          method: 'PATCH',
          headers: buildHeaders(),
          body: JSON.stringify({
            ...(patch.dueDate !== undefined ? { due_date: patch.dueDate } : {}),
            ...(patch.status !== undefined ? { status: patch.status } : {}),
            ...(patch.reason !== undefined ? { reason: patch.reason } : {}),
            ...(patch.priority !== undefined ? { priority: patch.priority } : {}),
            ...(patch.lastAttemptNotes !== undefined
              ? { last_attempt_notes: patch.lastAttemptNotes }
              : {}),
            ...(patch.revisitDate !== undefined ? { revisit_date: patch.revisitDate || null } : {}),
            ...(patch.revisitTime !== undefined ? { revisit_time: patch.revisitTime || null } : {}),
            ...(patch.revisitOutcomeStatus !== undefined
              ? { revisit_outcome_status: patch.revisitOutcomeStatus || null }
              : {}),
            ...(patch.revisitVerifiedStatus !== undefined
              ? { revisit_verified_status: patch.revisitVerifiedStatus || null }
              : {}),
            ...(patch.revisitVaccinatedCount !== undefined
              ? { revisit_vaccinated_count: patch.revisitVaccinatedCount ?? null }
              : {}),
            ...(patch.revisitMissedReason !== undefined
              ? { revisit_missed_reason: patch.revisitMissedReason || null }
              : {}),
            ...(patch.revisitResultNotes !== undefined
              ? { revisit_result_notes: patch.revisitResultNotes || null }
              : {}),
            ...(patch.revisitRecordedBy !== undefined
              ? { revisit_recorded_by: patch.revisitRecordedBy || null }
              : {}),
            ...(patch.revisitVisitId !== undefined
              ? { revisit_visit_id: toUuid(patch.revisitVisitId) }
              : {}),
          }),
        });
        if (!res.ok) throw new Error('Failed to update follow-up in Supabase.');
        if (historyEntry) {
          await fetch(`${baseUrl}/rest/v1/follow_up_history`, {
            method: 'POST',
            headers: buildHeaders(),
            body: JSON.stringify({
              follow_up_id: id,
              actor_name: historyEntry.actorName,
              actor_role: historyEntry.actorRole,
              action: historyEntry.action,
              previous_status: historyEntry.previousStatus || null,
              new_status: historyEntry.newStatus,
              previous_due_date: historyEntry.previousDueDate || null,
              new_due_date: historyEntry.newDueDate || null,
              revisit_outcome: historyEntry.revisitOutcome || null,
              note: historyEntry.note || '',
            }),
          });
        }
      }
      return {
        id,
        householdId: patch.householdId || '',
        householdCode: patch.householdCode || '',
        headOfHousehold: patch.headOfHousehold || '',
        assignedArea: patch.assignedArea || '',
        assignedWorkerName: patch.assignedWorkerName || '',
        dueDate: patch.dueDate || '',
        status: patch.status || 'Pending',
        reason: patch.reason || '',
        priority: patch.priority || 'High',
        eligibleChildren: patch.eligibleChildren ?? 0,
        lastAttemptNotes: patch.lastAttemptNotes || '',
        ...patch,
        synced: true,
        pendingSyncAction: undefined,
      };
    },
    async addChildRecord(payload) {
      const backend = await postWorkspaceBackend<ChildRecord>('child', 'create', { payload });
      if (backend?.ok && backend.data) return backend.data;

      const res = await fetch(`${baseUrl}/rest/v1/children_records`, {
        method: 'POST',
        headers: buildHeaders(),
        body: JSON.stringify({
          household_id: toUuid(payload.householdId),
          household_code: payload.householdCode,
          child_name: payload.childName,
          age_months: payload.ageMonths,
          gender: payload.gender,
          guardian_name: payload.guardianName,
          assigned_area: payload.assignedArea,
          doses_received: payload.dosesReceived,
          last_dose_date: payload.lastDoseDate || null,
          finger_marked: Boolean(payload.fingerMarked),
          vaccination_status: payload.vaccinationStatus,
        }),
      });
      if (!res.ok) throw new Error('Failed to save child record to Supabase.');
      const rows = (await res.json()) as Array<Record<string, unknown>>;
      return { ...payload, id: String(rows[0]?.id || `ch-${Date.now()}`) };
    },
    async updateFollowUpStatus(id, status) {
      await this.updateFollowUp(id, { status });
    },
    async createCampaign(payload) {
      const backend = await postWorkspaceBackend<Campaign>('campaign', 'create', { payload });
      if (backend?.ok && backend.data) return backend.data;

      const res = await fetch(`${baseUrl}/rest/v1/campaigns`, {
        method: 'POST',
        headers: buildHeaders(),
        body: JSON.stringify({
          name: payload.name,
          code: payload.code,
          type: payload.type,
          start_date: payload.startDate,
          end_date: payload.endDate,
          target_households: payload.targetHouseholds,
          covered_households: payload.coveredHouseholds,
          status: payload.status,
          lead_supervisor: payload.leadSupervisor,
        }),
      });
      if (!res.ok) throw new Error('Failed to save campaign to Supabase.');
      const rows = (await res.json()) as Array<Record<string, unknown>>;
      return { ...payload, id: String(rows[0]?.id || `cmp-${Date.now()}`) };
    },
    async fetchUsers() {
      try {
        const res = await fetch('/api/users', { method: 'GET', cache: 'no-store' });
        if (res.ok) {
          const data = (await res.json()) as { ok?: boolean; users?: UserAccount[] };
          if (Array.isArray(data.users)) return data.users;
        }
      } catch {
        // Fallback to direct Supabase RPC
      }
      const rpcRes = await fetch(`${baseUrl}/rest/v1/rpc/list_all_profiles`, {
        method: 'POST',
        headers: buildHeaders(),
        body: JSON.stringify({}),
      });
      if (!rpcRes.ok) return [];
      const rows = (await rpcRes.json()) as Array<Record<string, unknown>>;
      return Array.isArray(rows)
        ? rows.map((row) => {
            const r = (String(row.role || 'worker') as UserAccount['role']) || 'worker';
            return {
              id: String(row.id),
              name: String(row.name || ''),
              email: String(row.email || '').toLowerCase(),
              role: r,
              assignedArea: String(row.assigned_area || 'Unassigned'),
              phone: String(row.phone || ''),
              avatarUrl:
                r === 'admin'
                  ? '/images/avatar_admin_1796207952607.jpg'
                  : r === 'supervisor'
                  ? '/images/avatar_supervisor_1796207952070.jpg'
                  : '/images/avatar_field_worker_1796207951547.jpg',
              status: (String(row.status || 'Active') as UserAccount['status']) || 'Active',
              lastActive: row.last_active
                ? new Date(String(row.last_active)).toLocaleString()
                : 'Synced from Supabase',
            };
          })
        : [];
    },
    async createUser(payload) {
      try {
        const res = await fetch('/api/users', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: payload.email,
            name: payload.name,
            role: payload.role,
            phone: payload.phone,
            assignedArea: payload.assignedArea,
            status: payload.status,
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as { user?: UserAccount };
          if (data.user) return data.user;
        }
      } catch {
        // Fallback to direct Supabase RPC
      }
      const rpcRes = await fetch(`${baseUrl}/rest/v1/rpc/upsert_app_user`, {
        method: 'POST',
        headers: buildHeaders(),
        body: JSON.stringify({
          p_email: payload.email.trim().toLowerCase(),
          p_name: payload.name.trim(),
          p_role: payload.role,
          p_phone: payload.phone.trim(),
          p_assigned_area: payload.assignedArea || 'Unassigned',
          p_status: payload.status || 'Active',
        }),
      });
      if (!rpcRes.ok) {
        throw new Error('Failed to save user to Supabase.');
      }
      const row = (await rpcRes.json()) as Record<string, unknown>;
      return {
        ...payload,
        id: String(row?.id || `usr-${Date.now()}`),
      };
    },
    async updateUserStatus(email, status) {
      try {
        const res = await fetch('/api/users', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, status }),
        });
        if (res.ok) return;
      } catch {
        // Fallback to direct Supabase RPC
      }
      await fetch(`${baseUrl}/rest/v1/rpc/update_app_user_status`, {
        method: 'POST',
        headers: buildHeaders(),
        body: JSON.stringify({ p_email: email.trim().toLowerCase(), p_status: status }),
      });
    },
    async createArea(payload) {
      const backend = await postWorkspaceBackend<AreaSector>('area', 'create', { payload });
      if (backend?.ok && backend.data) return backend.data;

      const res = await fetch(`${baseUrl}/rest/v1/areas`, {
        method: 'POST',
        headers: buildHeaders(),
        body: JSON.stringify({
          name: payload.name,
          zone: payload.zone,
          supervisor_name: payload.supervisorName,
          coordinates_label: payload.coordinatesLabel,
          assigned_workers: payload.assignedWorkers,
          total_households: payload.totalHouseholds,
          visited_households: payload.visitedHouseholds,
          pending_households: payload.pendingHouseholds,
          revisit_count: payload.revisitCount,
        }),
      });
      if (!res.ok) throw new Error('Failed to save area sector to Supabase.');
      const rows = (await res.json()) as Array<Record<string, unknown>>;
      return { ...payload, id: String(rows[0]?.id || `area-${Date.now()}`) };
    },
    async createNotification(payload) {
      const backend = await postWorkspaceBackend<NotificationItem>('notification', 'create', {
        payload,
      });
      if (backend?.ok && backend.data) return backend.data;

      const res = await fetch(`${baseUrl}/rest/v1/notifications`, {
        method: 'POST',
        headers: buildHeaders(),
        body: JSON.stringify({
          category: payload.category,
          title: payload.title,
          message: payload.message,
          read: Boolean(payload.read),
          sender: payload.sender || 'System',
          action_view: payload.actionView || 'dashboard',
          related_follow_up_id: toUuid(payload.relatedFollowUpId),
        }),
      });
      if (!res.ok) return { ...payload, id: `notif-${Date.now()}` };
      const rows = (await res.json()) as Array<Record<string, unknown>>;
      return { ...payload, id: String(rows[0]?.id || `notif-${Date.now()}`) };
    },
    async markNotificationRead(id) {
      const backend = await postWorkspaceBackend('notification', 'mark_read', { id });
      if (backend?.ok) return;
      const uuid = toUuid(id);
      if (!uuid) return;
      await fetch(`${baseUrl}/rest/v1/notifications?id=eq.${encodeURIComponent(uuid)}`, {
        method: 'PATCH',
        headers: buildHeaders(),
        body: JSON.stringify({ read: true }),
      }).catch(() => {});
    },
    async markAllNotificationsRead() {
      const backend = await postWorkspaceBackend('notification', 'mark_all_read', {});
      if (backend?.ok) return;
      await fetch(`${baseUrl}/rest/v1/notifications?read=eq.false`, {
        method: 'PATCH',
        headers: buildHeaders(),
        body: JSON.stringify({ read: true }),
      }).catch(() => {});
    },
    async updateRolePermission(role, key, value) {
      const backend = await postWorkspaceBackend('permission', 'toggle', {
        payload: { role, key, value },
      });
      if (backend?.ok) return;
      const colMap: Record<string, string> = {
        recordVisits: 'record_visits',
        manageHouseholds: 'manage_households',
        manageFollowUps: 'manage_follow_ups',
        viewAnalytics: 'view_analytics',
        exportReports: 'export_reports',
        manageTeam: 'manage_team',
        manageCampaigns: 'manage_campaigns',
        systemAdmin: 'system_admin',
      };
      const dbCol = colMap[key];
      if (!dbCol) return;
      await fetch(`${baseUrl}/rest/v1/role_permissions?role=eq.${encodeURIComponent(role)}`, {
        method: 'PATCH',
        headers: buildHeaders(),
        body: JSON.stringify({ [dbCol]: value, updated_at: new Date().toISOString() }),
      }).catch(() => {});
    },
    async syncPendingRecords(visits, followUps = []) {
      const pendingVisits = visits.filter((v) => !v.synced);
      const visitIdMap: Record<string, string> = {};
      for (const v of pendingVisits) {
        const saved = await this.recordVisit({ ...v, synced: true });
        if (saved.id && saved.id !== v.id) {
          visitIdMap[v.id] = saved.id;
        }
      }
      const pendingFollowUps = followUps.filter((f) => f.synced === false);
      const followUpIdMap: Record<string, string> = {};
      for (const fu of pendingFollowUps) {
        if (fu.pendingSyncAction === 'create' || !isValidUuid(fu.id)) {
          const savedFu = await this.createFollowUp({ ...fu, synced: true });
          if (savedFu.id && savedFu.id !== fu.id) {
            followUpIdMap[fu.id] = savedFu.id;
          }
        } else {
          const latestHistory = fu.history?.[0];
          await this.updateFollowUp(fu.id, fu, latestHistory);
        }
      }
      return {
        syncedCount: pendingVisits.length + pendingFollowUps.length,
        syncedVisitsCount: pendingVisits.length,
        syncedFollowUpsCount: pendingFollowUps.length,
        syncedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        visitIdMap,
        followUpIdMap,
      };
    },
    async appendAuditLog(entry, actorId) {
      const backend = await postWorkspaceBackend<SystemActivityLog>('log', 'create', {
        payload: { ...entry, actorId },
      });
      if (backend?.ok && backend.data) return backend.data;

      try {
        const res = await fetch(`${baseUrl}/rest/v1/system_activity_logs`, {
          method: 'POST',
          headers: buildHeaders(),
          body: JSON.stringify({
            actor_id: toUuid(actorId),
            actor_name: entry.actorName,
            actor_role: entry.actorRole,
            action: entry.action,
            target: entry.target,
            outcome: entry.outcome,
          }),
        });
        if (res.ok) {
          const rows = (await res.json()) as Array<Record<string, unknown>>;
          return { ...entry, id: String(rows[0]?.id || `log-${Date.now()}`) };
        }
      } catch {
        // Fallback locally
      }
      return { ...entry, id: `log-${Date.now()}` };
    },
    async verifyAuthorizedSignIn(email, password) {
      try {
        const res = await fetch(`${baseUrl}/rest/v1/rpc/verify_authorized_login`, {
          method: 'POST',
          headers: buildHeaders(),
          body: JSON.stringify({
            p_email: email.trim().toLowerCase(),
            p_password: password,
          }),
        });
        if (!res.ok) return null;
        const rows = (await res.json()) as Array<Record<string, unknown>>;
        const first = Array.isArray(rows) ? rows[0] : rows;
        if (!first) return null;
        return {
          allowed: Boolean(first.allowed),
          email: String(first.email || email),
          role: (String(first.role || '') as UserAccount['role']) || '',
          name: String(first.name || ''),
          phone: String(first.phone || ''),
          assignedArea: String(first.assigned_area || 'Unassigned'),
          profileCompleted: Boolean(first.profile_completed),
        };
      } catch {
        return null;
      }
    },
    async saveSignInProfile(payload) {
      const email = payload.email.trim().toLowerCase();
      const username = payload.username.trim();
      const phone = payload.phone.trim();

      try {
        const res = await fetch('/api/users', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'start_session',
            email,
            role: payload.role,
            name: username,
            username,
            phone,
            status: 'Active',
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as {
            savedToSupabase?: boolean;
            sessionToken?: string;
            user?: { id?: string; name?: string; phone?: string };
          };
          return {
            id: String(data.user?.id || `usr-${Date.now()}`),
            name: String(data.user?.name || username),
            phone: String(data.user?.phone || phone),
            savedToRemote: Boolean(data.savedToSupabase),
            sessionToken: data.sessionToken || undefined,
          };
        }
      } catch {
        // Fallback directly to Supabase RPC if server route has no runtime env in shared deploy
      }

      // Direct Supabase RPC: prefer start_user_session, fallback to upsert_app_user
      const sessionRpc = await fetch(`${baseUrl}/rest/v1/rpc/start_user_session`, {
        method: 'POST',
        headers: buildHeaders(),
        body: JSON.stringify({
          p_email: email,
          p_role: payload.role,
          p_username: username,
          p_phone: phone,
        }),
      });
      if (sessionRpc.ok) {
        const rows = (await sessionRpc.json()) as Array<Record<string, unknown>>;
        const sRow = Array.isArray(rows) ? rows[0] : rows;
        return {
          id: String(sRow?.profile_id || `usr-${Date.now()}`),
          name: String(sRow?.username || username),
          phone: String(sRow?.phone || phone),
          savedToRemote: true,
          sessionToken: sRow?.session_token ? String(sRow.session_token) : undefined,
        };
      }

      const rpcRes = await fetch(`${baseUrl}/rest/v1/rpc/upsert_app_user`, {
        method: 'POST',
        headers: buildHeaders(),
        body: JSON.stringify({
          p_email: email,
          p_name: username,
          p_role: payload.role,
          p_phone: phone,
          p_assigned_area: 'Unassigned',
          p_status: 'Active',
        }),
      });
      if (!rpcRes.ok) {
        throw new Error('Failed to save profile to Supabase.');
      }
      const row = (await rpcRes.json()) as Record<string, unknown>;
      return {
        id: String(row?.id || `usr-${Date.now()}`),
        name: String(row?.name || username),
        phone: String(row?.phone || phone),
        savedToRemote: true,
      };
    },
    async verifyUserSession(sessionToken) {
      if (!sessionToken) return null;
      try {
        const res = await fetch(
          `/api/users?sessionToken=${encodeURIComponent(sessionToken)}`,
          { method: 'GET', cache: 'no-store' }
        );
        if (res.ok) {
          const data = (await res.json()) as {
            ok?: boolean;
            active?: boolean | null;
            session?: {
              profileId?: string;
              email?: string;
              role?: UserAccount['role'];
              username?: string;
              phone?: string;
            } | null;
          };
          if (typeof data.active === 'boolean') {
            return {
              active: data.active,
              profileId: data.session?.profileId,
              email: data.session?.email,
              role: data.session?.role,
              username: data.session?.username,
              phone: data.session?.phone,
            };
          }
        }
      } catch {
        // Fallback to direct Supabase RPC
      }

      try {
        const rpcRes = await fetch(`${baseUrl}/rest/v1/rpc/get_active_user_session`, {
          method: 'POST',
          headers: buildHeaders(),
          body: JSON.stringify({ p_session_token: sessionToken }),
        });
        if (!rpcRes.ok) return null;
        const rows = (await rpcRes.json()) as Array<Record<string, unknown>>;
        const row = Array.isArray(rows) ? rows[0] : rows;
        if (!row) return null;
        return {
          active: Boolean(row.active),
          profileId: row.profile_id ? String(row.profile_id) : undefined,
          email: row.email ? String(row.email).toLowerCase() : undefined,
          role: row.role ? (String(row.role) as UserAccount['role']) : undefined,
          username: row.username ? String(row.username) : undefined,
          phone: row.phone ? String(row.phone) : undefined,
        };
      } catch {
        return null;
      }
    },
    async signOutUserSession(sessionToken) {
      if (!sessionToken) return;
      try {
        const res = await fetch('/api/users', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'sign_out', sessionToken }),
        });
        if (res.ok) return;
      } catch {
        // Fallback directly to Supabase RPC
      }
      try {
        await fetch(`${baseUrl}/rest/v1/rpc/end_user_session`, {
          method: 'POST',
          headers: buildHeaders(),
          body: JSON.stringify({ p_session_token: sessionToken }),
        });
      } catch {
        // Ignore network errors during logout
      }
    },
  };
};

export const createPreviewRepository = (): QatraDataRepository => ({
  async fetchWorkspace() {
    return {
      households: null,
      childrenRecords: null,
      visits: null,
      followUps: null,
      campaigns: null,
      areas: null,
      notifications: null,
      logs: null,
      roleMatrix: null,
    };
  },
  async fetchHouseholds() {
    return [];
  },
  async createHousehold(payload) {
    return { ...payload, id: `hh-${Date.now()}` };
  },
  async updateHousehold(id, patch) {
    return {
      id,
      householdCode: patch.householdCode || '',
      headOfHousehold: patch.headOfHousehold || '',
      address: patch.address || '',
      assignedArea: patch.assignedArea || 'Unassigned',
      assignedWorkerId: patch.assignedWorkerId || '',
      assignedWorkerName: patch.assignedWorkerName || 'Unassigned',
      eligibleChildrenCount: patch.eligibleChildrenCount ?? 0,
      lastVisitDate: patch.lastVisitDate || 'Not visited',
      visitStatus: patch.visitStatus || 'Pending',
      followUpStatus: patch.followUpStatus || 'None',
      ...patch,
    };
  },
  async archiveHousehold() {
    return;
  },
  async restoreHousehold() {
    return;
  },
  async fetchVisits() {
    return [];
  },
  async recordVisit(payload) {
    return { ...payload, id: `vis-${Date.now()}` };
  },
  async updateVisit(id, patch) {
    return {
      id,
      householdId: patch.householdId || '',
      householdCode: patch.householdCode || '',
      headOfHousehold: patch.headOfHousehold || '',
      assignedArea: patch.assignedArea || '',
      campaignId: patch.campaignId || '',
      campaignName: patch.campaignName || '',
      visitDate: patch.visitDate || '',
      workerId: patch.workerId || '',
      workerName: patch.workerName || '',
      eligibleChildrenCount: patch.eligibleChildrenCount ?? 0,
      vaccinatedChildrenCount: patch.vaccinatedChildrenCount ?? 0,
      verifiedStatus: patch.verifiedStatus || 'Not Vaccinated',
      followUpRequired: Boolean(patch.followUpRequired),
      synced: Boolean(patch.synced),
      ...patch,
    };
  },
  async fetchFollowUps() {
    return [];
  },
  async createFollowUp(payload) {
    return { ...payload, id: `fu-${Date.now()}` };
  },
  async updateFollowUp(id, patch) {
    return {
      id,
      householdId: patch.householdId || '',
      householdCode: patch.householdCode || '',
      headOfHousehold: patch.headOfHousehold || '',
      assignedArea: patch.assignedArea || '',
      assignedWorkerName: patch.assignedWorkerName || '',
      dueDate: patch.dueDate || '',
      status: patch.status || 'Pending',
      reason: patch.reason || '',
      priority: patch.priority || 'High',
      eligibleChildren: patch.eligibleChildren ?? 0,
      lastAttemptNotes: patch.lastAttemptNotes || '',
      ...patch,
    };
  },
  async addChildRecord(payload) {
    return { ...payload, id: `ch-${Date.now()}` };
  },
  async updateFollowUpStatus() {
    return;
  },
  async createCampaign(payload) {
    return { ...payload, id: `cmp-${Date.now()}` };
  },
  async fetchUsers() {
    return [];
  },
  async createUser(payload) {
    return { ...payload, id: `usr-${Date.now()}` };
  },
  async updateUserStatus() {
    return;
  },
  async createArea(payload) {
    return { ...payload, id: `area-${Date.now()}` };
  },
  async createNotification(payload) {
    return { ...payload, id: `notif-${Date.now()}` };
  },
  async markNotificationRead() {
    return;
  },
  async markAllNotificationsRead() {
    return;
  },
  async updateRolePermission() {
    return;
  },
  async syncPendingRecords(visits, followUps = []) {
    const unsyncedVisits = visits.filter((v) => !v.synced).length;
    const unsyncedFollowUps = followUps.filter((f) => f.synced === false).length;
    return {
      syncedCount: unsyncedVisits + unsyncedFollowUps,
      syncedVisitsCount: unsyncedVisits,
      syncedFollowUpsCount: unsyncedFollowUps,
      syncedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
  },
  async appendAuditLog(entry) {
    return { ...entry, id: `log-${Date.now()}` };
  },
  async verifyAuthorizedSignIn() {
    return null;
  },
  async saveSignInProfile(payload) {
    return {
      id: `usr-${Date.now()}`,
      name: payload.username.trim(),
      phone: payload.phone.trim(),
      savedToRemote: false,
    };
  },
  async verifyUserSession() {
    return null;
  },
  async signOutUserSession() {
    return;
  },
});

export function createDataRepository(): QatraDataRepository {
  if (isSupabaseConfigured()) {
    return createSupabaseRestRepository(
      process.env.NEXT_PUBLIC_SUPABASE_URL as string,
      getSupabaseKey()
    );
  }
  return createPreviewRepository();
}
