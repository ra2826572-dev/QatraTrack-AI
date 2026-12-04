import {
  AreaSector,
  Campaign,
  ChildRecord,
  DailyProgressPoint,
  FieldVisit,
  FollowUpTask,
  Household,
  NotificationItem,
  RolePermissionMatrix,
  SystemActivityLog,
  UserAccount,
  WeeklyTrendPoint,
} from '../types/qatra';

export const ASSET_PATHS = {
  loginIllustration: '/images/login_healthcare_illustration_1796207951503.jpg',
  avatarWorker: '/images/avatar_field_worker_1796207951547.jpg',
  avatarSupervisor: '/images/avatar_supervisor_1796207952070.jpg',
  avatarAdmin: '/images/avatar_admin_1796207952607.jpg',
};

// Authorized administrator account preserved; all demo/sample records removed.
export const INITIAL_USERS: UserAccount[] = [
  {
    id: 'usr-admin-1',
    name: 'System Administrator',
    email: 'admin@gmail.com',
    role: 'admin',
    assignedArea: 'Central Administration',
    phone: '',
    avatarUrl: ASSET_PATHS.avatarAdmin,
    status: 'Active',
    lastActive: 'Authorized Account',
  },
];

export const INITIAL_CAMPAIGNS: Campaign[] = [];

export const INITIAL_AREAS: AreaSector[] = [];

export const INITIAL_HOUSEHOLDS: Household[] = [];

export const INITIAL_CHILDREN: ChildRecord[] = [];

export const INITIAL_VISITS: FieldVisit[] = [];

export const INITIAL_FOLLOWUPS: FollowUpTask[] = [];

export const INITIAL_NOTIFICATIONS: NotificationItem[] = [];

export const INITIAL_LOGS: SystemActivityLog[] = [];

export const DAILY_PROGRESS_SERIES: DailyProgressPoint[] = [];

export const WEEKLY_TREND_SERIES: WeeklyTrendPoint[] = [];

export const ROLE_PERMISSION_MATRIX: RolePermissionMatrix[] = [
  {
    role: 'worker',
    label: 'Field Worker',
    description: 'Door-to-door household visits, child registration, and local follow-up execution.',
    permissions: {
      recordVisits: true,
      manageHouseholds: true,
      manageFollowUps: true,
      viewAnalytics: false,
      exportReports: true,
      manageTeam: false,
      manageCampaigns: false,
      systemAdmin: false,
    },
  },
  {
    role: 'supervisor',
    label: 'Area Supervisor',
    description: 'Zone monitoring, team coordination, refusal escalations, and campaign analytics.',
    permissions: {
      recordVisits: true,
      manageHouseholds: true,
      manageFollowUps: true,
      viewAnalytics: true,
      exportReports: true,
      manageTeam: true,
      manageCampaigns: true,
      systemAdmin: false,
    },
  },
  {
    role: 'admin',
    label: 'Program Administrator',
    description: 'Full user governance, role permissions, area mapping, and audit supervision.',
    permissions: {
      recordVisits: true,
      manageHouseholds: true,
      manageFollowUps: true,
      viewAnalytics: true,
      exportReports: true,
      manageTeam: true,
      manageCampaigns: true,
      systemAdmin: true,
    },
  },
];

export const MISSED_VISIT_REASONS = [
  'Child Not Home',
  'Locked Home',
  'Child Unwell / Fever',
  'Refusal - Needs Counseling',
  'Newborn Under Observation',
  'Temporary Relocation',
];
