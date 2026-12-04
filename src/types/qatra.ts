export type UserRole = 'worker' | 'supervisor' | 'admin';

export type VisitStatus =
  | 'Completed'
  | 'Pending'
  | 'Revisit Required'
  | 'Refusal Logged'
  | 'Locked Home';

export type VisitOutcomeStatus = 'Completed' | 'Household Closed' | 'Revisit Required';

export type FollowUpStatus = 'Due Today' | 'Pending' | 'Completed' | 'Overdue';

export type NotificationCategory =
  | 'assignment'
  | 'followup'
  | 'campaign'
  | 'sync'
  | 'message';

export type LanguageCode = 'en' | 'ur';
export type ThemePreference = 'light' | 'dark' | 'system';

export interface UserAccount {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  assignedArea: string;
  phone: string;
  avatarUrl: string;
  status: 'Active' | 'Inactive' | 'On Leave';
  lastActive: string;
}

export interface Household {
  id: string;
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
  lastVisitDate: string;
  visitStatus: VisitStatus;
  followUpStatus: FollowUpStatus | 'None';
  followUpDate?: string;
  notes?: string;
  gpsTag?: string;
  archived?: boolean;
  archivedAt?: string;
  archivedBy?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ChildRecord {
  id: string;
  childName: string;
  ageMonths: number;
  gender: 'Male' | 'Female';
  householdId: string;
  householdCode: string;
  guardianName: string;
  assignedArea: string;
  dosesReceived: number;
  lastDoseDate: string;
  fingerMarked: boolean;
  vaccinationStatus: 'Vaccinated' | 'Due' | 'Missed';
}

export interface FieldVisit {
  id: string;
  householdId: string;
  householdCode: string;
  headOfHousehold: string;
  assignedArea: string;
  campaignId: string;
  campaignName: string;
  visitDate: string;
  visitTime?: string;
  workerId: string;
  workerName: string;
  eligibleChildrenCount: number;
  vaccinatedChildrenCount: number;
  outcomeStatus?: VisitOutcomeStatus;
  verifiedStatus: 'Verified Vaccinated' | 'Partially Vaccinated' | 'Not Vaccinated';
  missedReason?: string;
  followUpRequired: boolean;
  followUpDate?: string;
  notes?: string;
  synced: boolean;
  authorizedConfirmed?: boolean;
  correctedBy?: string;
  correctionReason?: string;
  updatedAt?: string;
}

export interface FollowUpHistoryEntry {
  id: string;
  timestamp: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  previousStatus?: FollowUpStatus;
  newStatus: FollowUpStatus;
  previousDueDate?: string;
  newDueDate?: string;
  revisitOutcome?: VisitOutcomeStatus;
  note?: string;
}

export interface FollowUpTask {
  id: string;
  householdId: string;
  householdCode: string;
  headOfHousehold: string;
  assignedArea: string;
  assignedWorkerId?: string;
  assignedWorkerName: string;
  campaignId?: string;
  campaignName?: string;
  sourceVisitId?: string;
  sourceVisitDate?: string;
  dueDate: string;
  status: FollowUpStatus;
  reason: string;
  priority: 'High' | 'Normal';
  eligibleChildren: number;
  lastAttemptNotes: string;
  revisitDate?: string;
  revisitTime?: string;
  revisitOutcomeStatus?: VisitOutcomeStatus;
  revisitVerifiedStatus?: 'Verified Vaccinated' | 'Partially Vaccinated' | 'Not Vaccinated';
  revisitVaccinatedCount?: number;
  revisitMissedReason?: string;
  revisitResultNotes?: string;
  revisitRecordedBy?: string;
  revisitVisitId?: string;
  synced?: boolean;
  pendingSyncAction?: 'create' | 'update';
  history?: FollowUpHistoryEntry[];
  createdAt?: string;
  updatedAt?: string;
}

export interface Campaign {
  id: string;
  name: string;
  code: string;
  type: 'NID (National)' | 'SNID (Sub-National)' | 'Mop-Up Round';
  startDate: string;
  endDate: string;
  targetHouseholds: number;
  coveredHouseholds: number;
  status: 'Active' | 'Scheduled' | 'Completed';
  leadSupervisor: string;
}

export interface AreaSector {
  id: string;
  name: string;
  zone: string;
  supervisorName: string;
  assignedWorkers: number;
  totalHouseholds: number;
  visitedHouseholds: number;
  pendingHouseholds: number;
  revisitCount: number;
  coordinatesLabel: string;
}

export interface NotificationItem {
  id: string;
  category: NotificationCategory;
  title: string;
  message: string;
  timestamp: string;
  read: boolean;
  sender?: string;
  actionView?: string;
  relatedFollowUpId?: string;
}

export interface SystemActivityLog {
  id: string;
  timestamp: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  target: string;
  outcome: 'Success' | 'Warning' | 'Blocked';
}

export interface DailyProgressPoint {
  day: string;
  date: string;
  target: number;
  completed: number;
  revisits: number;
}

export interface WeeklyTrendPoint {
  week: string;
  coveragePct: number;
  householdsVisited: number;
  childrenVaccinated: number;
}

export interface RolePermissionMatrix {
  role: UserRole;
  label: string;
  description: string;
  permissions: {
    recordVisits: boolean;
    manageHouseholds: boolean;
    manageFollowUps: boolean;
    viewAnalytics: boolean;
    exportReports: boolean;
    manageTeam: boolean;
    manageCampaigns: boolean;
    systemAdmin: boolean;
  };
}

export type AppNavView =
  | 'dashboard'
  | 'households'
  | 'visits'
  | 'children'
  | 'followups'
  | 'team'
  | 'campaigns'
  | 'analytics'
  | 'reports'
  | 'notifications'
  | 'sync'
  | 'settings'
  | 'admin-users'
  | 'admin-roles'
  | 'admin-areas'
  | 'admin-logs';
