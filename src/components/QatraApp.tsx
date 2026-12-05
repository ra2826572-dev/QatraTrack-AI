'use client';

import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import {
  ASSET_PATHS,
  INITIAL_AREAS,
  INITIAL_CAMPAIGNS,
  INITIAL_CHILDREN,
  INITIAL_FOLLOWUPS,
  INITIAL_HOUSEHOLDS,
  INITIAL_LOGS,
  INITIAL_NOTIFICATIONS,
  INITIAL_USERS,
  INITIAL_VISITS,
  ROLE_PERMISSION_MATRIX,
} from '../data/mockData';
import {
  AppNavView,
  AreaSector,
  Campaign,
  ChildRecord,
  FieldVisit,
  FollowUpHistoryEntry,
  FollowUpStatus,
  FollowUpTask,
  Household,
  LanguageCode,
  NotificationItem,
  RolePermissionMatrix,
  SystemActivityLog,
  ThemePreference,
  UserAccount,
  UserRole,
  VisitStatus,
} from '../types/qatra';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import {
  buildFollowUpFromVisit,
  canUserAccessFollowUp,
  canUserArchiveHouseholds,
  canUserCorrectVisit,
  canUserManageFollowUps,
  canUserManageHouseholds,
  canUserRecordVisitForHousehold,
  createDataRepository,
  findDuplicateVisit,
  getAuthorizedFollowUpsForUser,
  getAuthorizedHouseholdsForUser,
  getAuthorizedVisitsForUser,
  getTodayIsoDate,
  isSupabaseConfigured,
  isValidUuid,
  isVisitEligibleForFollowUp,
  resolveFollowUpStatus,
} from '../services/dataService';
import { loadWorkspaceState, saveWorkspaceState } from '../services/indexedDbStore';
import { LoginPage } from './LoginPage';
import { PostSignInProfilePage } from './PostSignInProfilePage';
import { AppShell } from './AppShell';
import { WorkerDashboard } from './dashboards/WorkerDashboard';
import { SupervisorDashboard } from './dashboards/SupervisorDashboard';
import { AdminDashboard } from './dashboards/AdminDashboard';
import { HouseholdsView } from './modules/HouseholdsView';
import { FieldVisitsView } from './modules/FieldVisitsView';
import { FollowUpSaveUpdatePayload, FollowUpsView } from './modules/FollowUpsView';
import { ChildRecordsView } from './modules/ChildRecordsView';
import { AdminModulesView } from './modules/AdminModulesView';
import { ReportsAnalyticsView } from './modules/ReportsAnalyticsView';
import { NotificationsView } from './modules/NotificationsView';
import { OfflineSyncView } from './modules/OfflineSyncView';
import { SettingsView } from './modules/SettingsView';
import { ModalShell } from './ui/CommonUI';

const dataRepository = createDataRepository();
const SESSION_STORAGE_KEY = 'qatra_active_session_v1';

interface PersistedAuthSession {
  sessionToken?: string;
  profileId?: string;
  email: string;
  role: UserRole;
  username: string;
  phone: string;
  profileCompleted: boolean;
  signedInAt: string;
}

function readPersistedSession(): PersistedAuthSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedAuthSession>;
    if (!parsed || typeof parsed !== 'object' || !parsed.email || !parsed.role) {
      return null;
    }
    return {
      sessionToken: parsed.sessionToken || undefined,
      profileId: parsed.profileId || undefined,
      email: String(parsed.email).trim().toLowerCase(),
      role: parsed.role,
      username: String(parsed.username || ''),
      phone: String(parsed.phone || ''),
      profileCompleted: Boolean(parsed.profileCompleted),
      signedInAt: String(parsed.signedInAt || new Date().toISOString()),
    };
  } catch {
    return null;
  }
}

function writePersistedSession(session: PersistedAuthSession | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!session) {
      window.localStorage.removeItem(SESSION_STORAGE_KEY);
    } else {
      window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    }
  } catch {
    // Ignore storage quota / private mode issues
  }
}

export default function QatraApp() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [profileCompleted, setProfileCompleted] = useState(false);
  const [activeRole, setActiveRole] = useState<UserRole>('supervisor');
  const [activeUserId, setActiveUserId] = useState<string>('');
  const [activeUserName, setActiveUserName] = useState<string>('');
  const [activeUserPhone, setActiveUserPhone] = useState<string>('');
  const [activeSessionToken, setActiveSessionToken] = useState<string>('');
  const [activeView, setActiveView] = useState<AppNavView>('dashboard');
  const [language, setLanguage] = useState<LanguageCode>('en');
  const [theme, setTheme] = useState<ThemePreference>('light');

  const [users, setUsers] = useState<UserAccount[]>(INITIAL_USERS);
  const [households, setHouseholds] = useState<Household[]>(INITIAL_HOUSEHOLDS);
  const [childrenRecords, setChildrenRecords] = useState<ChildRecord[]>(INITIAL_CHILDREN);
  const [visits, setVisits] = useState<FieldVisit[]>(INITIAL_VISITS);
  const [followUps, setFollowUps] = useState<FollowUpTask[]>(INITIAL_FOLLOWUPS);
  const [campaigns, setCampaigns] = useState<Campaign[]>(INITIAL_CAMPAIGNS);
  const [areas, setAreas] = useState<AreaSector[]>(INITIAL_AREAS);
  const [notifications, setNotifications] = useState<NotificationItem[]>(INITIAL_NOTIFICATIONS);
  const [logs, setLogs] = useState<SystemActivityLog[]>(INITIAL_LOGS);
  const [roleMatrix, setRoleMatrix] = useState<RolePermissionMatrix[]>(ROLE_PERMISSION_MATRIX);

  const [globalSearch, setGlobalSearch] = useState('');
  const [campaignDateFilter, setCampaignDateFilter] = useState('all');
  const [preselectedHouseholdId, setPreselectedHouseholdId] = useState<string | undefined>(
    undefined
  );
  const [selectedHouseholdModal, setSelectedHouseholdModal] = useState<Household | null>(null);
  const [openAddChildTrigger, setOpenAddChildTrigger] = useState(false);
  const [showQuickFollowUpModal, setShowQuickFollowUpModal] = useState(false);
  const [fuHouseholdId, setFuHouseholdId] = useState(INITIAL_HOUSEHOLDS[0]?.id || '');
  const [fuDueDate, setFuDueDate] = useState(getTodayIsoDate());
  const [fuReason, setFuReason] = useState('Follow-up visit required');

  const [lastSyncedAt, setLastSyncedAt] = useState('Not synced yet');
  const [toast, setToast] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);

  const { isOnline, simulatedOffline, setSimulatedOffline } = useOnlineStatus();

  // Clean up any legacy Vite PWA Service Worker / CacheStorage entries on mount
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if ('serviceWorker' in navigator) {
      void navigator.serviceWorker
        .getRegistrations()
        .then((regs) => Promise.all(regs.map((r) => r.unregister())))
        .catch(() => {});
    }
    if ('caches' in window) {
      void caches
        .keys()
        .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
        .catch(() => {});
    }
  }, []);

  // Hydrate persisted IndexedDB state & persistent auth session on startup
  useEffect(() => {
    let active = true;
    const hydrate = async () => {
      try {
        const persistedSession = readPersistedSession();
        const saved = await loadWorkspaceState();
        if (!active) return;

        let loadedUsers: UserAccount[] = INITIAL_USERS;
        if (saved && typeof saved === 'object') {
          if (Array.isArray(saved.users) && saved.users.length > 0) {
            loadedUsers = saved.users.filter(Boolean);
            setUsers(loadedUsers);
          }
          if (Array.isArray(saved.campaigns)) setCampaigns(saved.campaigns.filter(Boolean));
          if (Array.isArray(saved.areas)) setAreas(saved.areas.filter(Boolean));
          if (Array.isArray(saved.households)) setHouseholds(saved.households.filter(Boolean));
          if (Array.isArray(saved.childrenRecords)) {
            setChildrenRecords(saved.childrenRecords.filter(Boolean));
          }
          if (Array.isArray(saved.visits)) setVisits(saved.visits.filter(Boolean));
          if (Array.isArray(saved.followUps)) {
            setFollowUps(
              saved.followUps
                .filter((f): f is FollowUpTask => Boolean(f && typeof f === 'object' && f.id))
                .map((f) => ({
                  ...f,
                  status: resolveFollowUpStatus(f),
                }))
            );
          }
          if (Array.isArray(saved.logs)) setLogs(saved.logs.filter(Boolean));
          if (Array.isArray(saved.notifications)) {
            setNotifications(saved.notifications.filter(Boolean));
          }
          if (Array.isArray(saved.roleMatrix) && saved.roleMatrix.length > 0) {
            setRoleMatrix(saved.roleMatrix.filter(Boolean));
          }
        }

        if (persistedSession) {
          setActiveRole(persistedSession.role);
          setActiveUserEmail(persistedSession.email);
          setActiveUserId(persistedSession.profileId || '');
          setActiveUserName(persistedSession.username || '');
          setActiveUserPhone(persistedSession.phone || '');
          setActiveSessionToken(persistedSession.sessionToken || '');
          setProfileCompleted(Boolean(persistedSession.profileCompleted));
          setIsAuthenticated(true);
          setActiveView('dashboard');

          if (persistedSession.profileCompleted && persistedSession.username) {
            const existsInLoaded = loadedUsers.some(
              (u) =>
                (persistedSession.profileId && u.id === persistedSession.profileId) ||
                (u.email.toLowerCase() === persistedSession.email &&
                  u.phone === persistedSession.phone)
            );
            if (!existsInLoaded) {
              const restoredAccount: UserAccount = {
                id: persistedSession.profileId || `usr-${Date.now()}`,
                name: persistedSession.username,
                email: persistedSession.email,
                role: persistedSession.role,
                assignedArea:
                  persistedSession.role === 'admin' ? 'Central Administration' : 'Unassigned',
                phone: persistedSession.phone,
                avatarUrl:
                  persistedSession.role === 'admin'
                    ? ASSET_PATHS.avatarAdmin
                    : persistedSession.role === 'supervisor'
                    ? ASSET_PATHS.avatarSupervisor
                    : ASSET_PATHS.avatarWorker,
                status: 'Active',
                lastActive: 'Active session',
              };
              setUsers((prev) => [restoredAccount, ...prev]);
            }
          }

          if (
            persistedSession.sessionToken &&
            typeof navigator !== 'undefined' &&
            navigator.onLine &&
            isSupabaseConfigured()
          ) {
            void dataRepository
              .verifyUserSession(persistedSession.sessionToken)
              .then((verified) => {
                if (!active || !verified) return;
                if (verified.active === false) {
                  writePersistedSession(null);
                  setIsAuthenticated(false);
                  setProfileCompleted(false);
                  setActiveUserEmail('');
                  setActiveUserId('');
                  setActiveUserName('');
                  setActiveUserPhone('');
                  setActiveSessionToken('');
                }
              })
              .catch(() => {});
          }
        }
      } finally {
        if (active) setHydrated(true);
      }
    };
    void hydrate();
    return () => {
      active = false;
    };
  }, []);

  // Load remote Supabase workspace records only after user authentication
  useEffect(() => {
    if (!hydrated || !isAuthenticated || !isOnline || !isSupabaseConfigured()) return;
    let active = true;
    const loadRemote = async () => {
      try {
        const [workspace, remoteUsers] = await Promise.all([
          dataRepository.fetchWorkspace(),
          dataRepository.fetchUsers(),
        ]);
        if (!active) return;

        if (Array.isArray(workspace.households)) {
          setHouseholds(workspace.households);
        }
        if (Array.isArray(workspace.childrenRecords)) {
          setChildrenRecords(workspace.childrenRecords);
        }
        if (Array.isArray(workspace.visits)) {
          const remoteVisits = workspace.visits;
          setVisits((prev) => {
            const unsyncedLocal = prev.filter((v) => !v.synced);
            if (unsyncedLocal.length === 0) return remoteVisits;
            const remoteIds = new Set(remoteVisits.map((rv) => rv.id));
            return [
              ...unsyncedLocal.filter((u) => !remoteIds.has(u.id)),
              ...remoteVisits,
            ];
          });
        }
        if (Array.isArray(workspace.followUps)) {
          const remoteFollowUps = workspace.followUps;
          setFollowUps((prev) => {
            const unsyncedLocal = prev.filter((f) => f.synced === false);
            if (unsyncedLocal.length === 0) return remoteFollowUps;
            const remoteIds = new Set(remoteFollowUps.map((rf) => rf.id));
            return [
              ...unsyncedLocal.filter((u) => !remoteIds.has(u.id)),
              ...remoteFollowUps,
            ];
          });
        }
        if (Array.isArray(workspace.campaigns)) {
          setCampaigns(workspace.campaigns);
        }
        if (Array.isArray(workspace.areas)) {
          setAreas(workspace.areas);
        }
        if (Array.isArray(workspace.notifications)) {
          setNotifications(workspace.notifications);
        }
        if (Array.isArray(workspace.logs)) {
          setLogs(workspace.logs);
        }
        if (Array.isArray(workspace.roleMatrix) && workspace.roleMatrix.length > 0) {
          setRoleMatrix(workspace.roleMatrix);
        }
        if (Array.isArray(remoteUsers) && remoteUsers.length > 0) {
          setUsers((prev) => {
            const byIdentity = new Map<string, UserAccount>();
            const keyOf = (u: UserAccount) => {
              const digits = (u.phone || '').replace(/\D/g, '');
              return `${u.email.toLowerCase()}::${digits || u.name.toLowerCase()}`;
            };
            for (const u of prev) byIdentity.set(keyOf(u), u);
            for (const ru of remoteUsers) byIdentity.set(keyOf(ru), ru);
            return Array.from(byIdentity.values());
          });
        }
      } catch {
        // Keep local IndexedDB records if remote tables are not yet provisioned or unreachable
      }
    };
    void loadRemote();
    return () => {
      active = false;
    };
  }, [hydrated, isAuthenticated, isOnline]);

  // Persist workspace updates to IndexedDB cleanly
  useEffect(() => {
    if (!hydrated) return;
    void saveWorkspaceState({
      users,
      campaigns,
      areas,
      households,
      childrenRecords,
      visits,
      followUps,
      logs,
      notifications,
      roleMatrix,
    });
  }, [
    hydrated,
    users,
    campaigns,
    areas,
    households,
    childrenRecords,
    visits,
    followUps,
    logs,
    notifications,
    roleMatrix,
  ]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 3200);
  };

  const [activeUserEmail, setActiveUserEmail] = useState<string>('');

  const matchedCurrentUser =
    (activeUserId ? users.find((u) => u.id === activeUserId) : undefined) ||
    (activeUserEmail && activeUserPhone
      ? users.find(
          (u) =>
            u.email.toLowerCase() === activeUserEmail.toLowerCase() &&
            u.phone.replace(/\D/g, '') === activeUserPhone.replace(/\D/g, '')
        )
      : undefined) ||
    (activeUserEmail
      ? users.find((u) => u.email.toLowerCase() === activeUserEmail.toLowerCase())
      : undefined) ||
    users.find((u) => u.role === activeRole);

  const currentUser: UserAccount = activeUserName
    ? {
        id: matchedCurrentUser?.id || activeUserId || `session-${activeRole}`,
        name: activeUserName,
        email: activeUserEmail || matchedCurrentUser?.email || `${activeRole}@gmail.com`,
        role: activeRole,
        assignedArea:
          matchedCurrentUser?.assignedArea ||
          (activeRole === 'admin' ? 'Central Administration' : 'Unassigned'),
        phone: activeUserPhone || matchedCurrentUser?.phone || '',
        avatarUrl:
          activeRole === 'admin'
            ? ASSET_PATHS.avatarAdmin
            : activeRole === 'supervisor'
            ? ASSET_PATHS.avatarSupervisor
            : ASSET_PATHS.avatarWorker,
        status: matchedCurrentUser?.status || 'Active',
        lastActive: 'Active session',
      }
    : matchedCurrentUser || {
        id: `session-${activeRole}`,
        name:
          activeRole === 'worker'
            ? 'Field Worker'
            : activeRole === 'supervisor'
            ? 'Area Supervisor'
            : 'System Administrator',
        email: activeUserEmail || `${activeRole}@gmail.com`,
        role: activeRole,
        assignedArea: 'Unassigned',
        phone: '',
        avatarUrl:
          activeRole === 'admin'
            ? ASSET_PATHS.avatarAdmin
            : activeRole === 'supervisor'
            ? ASSET_PATHS.avatarSupervisor
            : ASSET_PATHS.avatarWorker,
        status: 'Active',
        lastActive: 'Current session',
      };

  const syncedAutoFollowUpSourceIdsRef = useRef<Set<string>>(new Set());
  const syncedNotificationKeysRef = useRef<Set<string>>(new Set());

  // Automatically create missing follow-up tasks from real eligible field visits (never duplicates)
  useEffect(() => {
    if (!hydrated || visits.length === 0) return;

    const existingSourceIds = new Set(followUps.map((f) => f.sourceVisitId).filter(Boolean));
    const openHouseholdIds = new Set(
      followUps.filter((f) => f.status !== 'Completed').map((f) => f.householdId)
    );

    const tasksToCreate: FollowUpTask[] = [];
    for (const v of visits) {
      if (!isVisitEligibleForFollowUp(v)) continue;
      if (existingSourceIds.has(v.id)) continue;
      if (openHouseholdIds.has(v.householdId)) continue;
      if (syncedAutoFollowUpSourceIdsRef.current.has(v.id)) continue;
      const hasNewerVisit = visits.some(
        (other) => other.householdId === v.householdId && other.visitDate > v.visitDate
      );
      if (hasNewerVisit) continue;

      const hh = households.find((h) => h.id === v.householdId);
      const draft = buildFollowUpFromVisit(v, currentUser, hh);
      const localId = `fu-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const created: FollowUpTask = {
        ...draft,
        id: localId,
        synced: !isSupabaseConfigured() ? isOnline : false,
      };
      tasksToCreate.push(created);
      existingSourceIds.add(v.id);
      openHouseholdIds.add(v.householdId);
      syncedAutoFollowUpSourceIdsRef.current.add(v.id);

      if (isOnline && isSupabaseConfigured() && isValidUuid(v.householdId)) {
        void dataRepository
          .createFollowUp({ ...draft, synced: true })
          .then((remote) => {
            setFollowUps((prev) =>
              prev.map((f) => (f.id === localId ? { ...remote, synced: true } : f))
            );
          })
          .catch(() => {});
      }
    }

    if (tasksToCreate.length > 0) {
      setFollowUps((prev) => [...tasksToCreate, ...prev]);
    }
  }, [hydrated, visits, followUps, households, currentUser, isOnline]);

  // Automatically create real notifications ONLY for real Due Today or Overdue follow-up tasks
  useEffect(() => {
    if (!hydrated) return;
    const todayStr = getTodayIsoDate();

    const dueOrOverdue = followUps
      .map((f) => ({ ...f, status: resolveFollowUpStatus(f, todayStr) }))
      .filter((f) => f.status === 'Due Today' || f.status === 'Overdue');

    if (dueOrOverdue.length === 0) return;

    const toPersist: Array<{ localId: string; payload: Omit<NotificationItem, 'id'> }> = [];

    setNotifications((prev) => {
      let changed = false;
      const next = [...prev];

      for (const task of dueOrOverdue) {
        const expectedTitle =
          task.status === 'Overdue'
            ? `Overdue Follow-up · ${task.householdCode}`
            : `Follow-up Due Today · ${task.householdCode}`;
        const dedupKey = `${task.id}::${expectedTitle}`;
        const alreadyExists = next.some(
          (n) =>
            n.category === 'followup' &&
            (n.relatedFollowUpId === task.id || n.title === expectedTitle)
        );
        if (!alreadyExists && !syncedNotificationKeysRef.current.has(dedupKey)) {
          changed = true;
          syncedNotificationKeysRef.current.add(dedupKey);
          const localId = `notif-fu-${task.id}-${task.status === 'Overdue' ? 'overdue' : task.dueDate}`;
          const payload: Omit<NotificationItem, 'id'> = {
            category: 'followup',
            title: expectedTitle,
            message: `${task.headOfHousehold || task.householdCode} (${task.assignedArea}) — ${task.reason}. Scheduled revisit: ${task.dueDate}.`,
            timestamp: `${todayStr} · Active Alert`,
            read: false,
            sender: 'Follow-up Scheduler',
            actionView: 'followups',
            relatedFollowUpId: task.id,
          };
          next.unshift({ id: localId, ...payload });
          toPersist.push({ localId, payload });
        }
      }

      return changed ? next : prev;
    });

    if (toPersist.length > 0 && isOnline && isSupabaseConfigured()) {
      for (const item of toPersist) {
        void dataRepository
          .createNotification(item.payload)
          .then((saved) => {
            if (saved?.id && saved.id !== item.localId) {
              setNotifications((prev) =>
                prev.map((n) => (n.id === item.localId ? { ...n, id: saved.id } : n))
              );
            }
          })
          .catch(() => {});
      }
    }
  }, [hydrated, followUps, isOnline]);

  const isAutoSyncingRef = useRef(false);

  // Automatically synchronize pending IndexedDB offline visits & follow-up updates when internet returns
  useEffect(() => {
    if (!hydrated || !isOnline || isAutoSyncingRef.current) return;
    const pendingVisitsCount = visits.filter((v) => !v.synced).length;
    const pendingFollowUpsCount = followUps.filter((f) => f.synced === false).length;
    if (pendingVisitsCount === 0 && pendingFollowUpsCount === 0) return;

    isAutoSyncingRef.current = true;
    const runAutoSync = async () => {
      try {
        const result = await dataRepository.syncPendingRecords(visits, followUps);
        if (result.syncedVisitsCount > 0) {
          setVisits((prev) =>
            prev.map((v) =>
              !v.synced ? { ...v, id: result.visitIdMap?.[v.id] || v.id, synced: true } : v
            )
          );
        }
        if (result.syncedFollowUpsCount > 0) {
          setFollowUps((prev) =>
            prev.map((f) =>
              f.synced === false
                ? {
                    ...f,
                    id: result.followUpIdMap?.[f.id] || f.id,
                    synced: true,
                    pendingSyncAction: undefined,
                  }
                : f
            )
          );
        }
        setLastSyncedAt(`Today, ${result.syncedAt}`);
        const syncLogEntry: Omit<SystemActivityLog, 'id'> = {
          timestamp: new Date().toLocaleString(),
          actorName: currentUser.name,
          actorRole: currentUser.role,
          action: `Auto-synced ${result.syncedVisitsCount} visit(s) and ${result.syncedFollowUpsCount} follow-up update(s)`,
          target: 'IndexedDB Offline Queue',
          outcome: 'Success',
        };
        setLogs((prev) => [{ ...syncLogEntry, id: `log-${Date.now()}` }, ...prev]);
        if (isSupabaseConfigured()) {
          void dataRepository.appendAuditLog(syncLogEntry, currentUser.id).catch(() => {});
        }
        showToast(
          `Internet restored: ${result.syncedCount} pending offline record(s) synchronized automatically.`
        );
      } catch {
        // Retry cleanly on next sync trigger without spamming failure logs
      } finally {
        isAutoSyncingRef.current = false;
      }
    };
    void runAutoSync();
  }, [hydrated, isOnline, visits, followUps, currentUser.id, currentUser.name, currentUser.role]);

  // Apply Dark / Light theme cleanly
  useEffect(() => {
    const root = document.documentElement;
    const prefersDark =
      window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    const shouldDark = theme === 'dark' || (theme === 'system' && prefersDark);
    root.classList.toggle('dark', shouldDark);
  }, [theme]);

  const handleLogin = (
    role: UserRole,
    email: string,
    options?: { skipProfileStep?: boolean; user?: UserAccount }
  ) => {
    const normalizedEmail = email.trim().toLowerCase();
    const skipProfile = Boolean(options?.skipProfileStep);
    const providedUser = options?.user;
    setActiveRole(role);
    setActiveUserEmail(normalizedEmail);
    setActiveUserId(providedUser?.id || '');
    setActiveUserName(providedUser?.name || '');
    setActiveUserPhone(providedUser?.phone || '');
    setActiveSessionToken('');
    setActiveView('dashboard');
    setProfileCompleted(skipProfile);
    setIsAuthenticated(true);

    writePersistedSession({
      profileId: providedUser?.id || undefined,
      email: normalizedEmail,
      role,
      username: providedUser?.name || '',
      phone: providedUser?.phone || '',
      profileCompleted: skipProfile,
      signedInAt: new Date().toISOString(),
    });

    if (skipProfile) {
      showToast(
        `Signed in as ${
          providedUser?.name ||
          (role === 'worker'
            ? 'Field Worker'
            : role === 'supervisor'
            ? 'Area Supervisor'
            : 'Program Administrator')
        }.`
      );
    }
  };

  const handleLogout = () => {
    const tokenToClose = activeSessionToken;
    writePersistedSession(null);
    if (tokenToClose && isOnline && isSupabaseConfigured()) {
      void dataRepository.signOutUserSession(tokenToClose).catch(() => {});
    }
    setIsAuthenticated(false);
    setProfileCompleted(false);
    setActiveUserEmail('');
    setActiveUserId('');
    setActiveUserName('');
    setActiveUserPhone('');
    setActiveSessionToken('');
  };

  const upsertCurrentUserProfile = (
    username: string,
    phone: string,
    explicitId?: string,
    avatarUrl?: string
  ) => {
    const emailNormalized = (activeUserEmail || currentUser.email).trim().toLowerCase();
    const phoneDigits = phone.replace(/\D/g, '');
    setUsers((prev) => {
      const existingIndex = prev.findIndex(
        (u) =>
          (explicitId && u.id === explicitId) ||
          (u.email.toLowerCase() === emailNormalized &&
            phoneDigits.length >= 7 &&
            u.phone.replace(/\D/g, '') === phoneDigits)
      );
      if (existingIndex >= 0) {
        return prev.map((u, idx) =>
          idx === existingIndex
            ? {
                ...u,
                id: explicitId || u.id,
                name: username,
                phone,
                ...(avatarUrl ? { avatarUrl } : {}),
                lastActive: 'Active now',
              }
            : u
        );
      }
      const newAccount: UserAccount = {
        id: explicitId || `usr-${Date.now()}`,
        name: username,
        email: emailNormalized,
        role: activeRole,
        assignedArea:
          activeRole === 'admin' ? 'Central Administration' : 'Unassigned',
        phone,
        avatarUrl:
          avatarUrl ||
          (activeRole === 'admin'
            ? ASSET_PATHS.avatarAdmin
            : activeRole === 'supervisor'
            ? ASSET_PATHS.avatarSupervisor
            : ASSET_PATHS.avatarWorker),
        status: 'Active',
        lastActive: 'Active now',
      };
      return [newAccount, ...prev];
    });
  };

  const handleCompletePostSignInProfile = async (
    username: string,
    phone: string,
    avatarUrl?: string
  ) => {
    const emailNormalized = (activeUserEmail || currentUser.email).trim().toLowerCase();
    let savedToRemote = false;
    let resolvedId = `usr-${Date.now()}`;
    let resolvedToken = `sess-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

    if (isOnline && isSupabaseConfigured()) {
      try {
        const res = await dataRepository.saveSignInProfile({
          email: emailNormalized,
          role: activeRole,
          username,
          phone,
        });
        savedToRemote = res.savedToRemote;
        if (res.id) resolvedId = res.id;
        if (res.sessionToken) resolvedToken = res.sessionToken;
      } catch {
        // Keep local IndexedDB profile update if remote RPC is not yet executed
      }
    }

    setActiveUserId(resolvedId);
    setActiveUserName(username);
    setActiveUserPhone(phone);
    setActiveSessionToken(resolvedToken);

    writePersistedSession({
      sessionToken: resolvedToken,
      profileId: resolvedId,
      email: emailNormalized,
      role: activeRole,
      username,
      phone,
      profileCompleted: true,
      signedInAt: new Date().toISOString(),
    });

    upsertCurrentUserProfile(username, phone, resolvedId, avatarUrl);
    setLogs((prev) => [
      {
        id: `log-${Date.now()}`,
        timestamp: new Date().toLocaleString(),
        actorName: username,
        actorRole: activeRole,
        action: savedToRemote
          ? 'Saved username, phone number & active session to Supabase'
          : 'Verified username and phone number on sign in',
        target: emailNormalized,
        outcome: 'Success',
      },
      ...prev,
    ]);
    setProfileCompleted(true);
    setActiveView('dashboard');
    showToast(
      savedToRemote
        ? `Welcome, ${username}! Session & profile saved to Supabase.`
        : `Welcome, ${username}! Dashboard opened.`
    );
  };

  const handleAddHousehold = async (payload: Omit<Household, 'id'>) => {
    if (!canUserManageHouseholds(currentUser, roleMatrix)) {
      showToast('Permission denied: your role cannot add households.');
      return;
    }

    let createdHH: Household = { ...payload, id: `hh-${Date.now()}` };
    if (isSupabaseConfigured()) {
      try {
        createdHH = await dataRepository.createHousehold(payload);
      } catch {
        showToast('Unable to save household to remote PostgreSQL.');
        return;
      }
    }

    setHouseholds((prev) => [createdHH, ...prev]);
    appendLog({
      timestamp: new Date().toLocaleString(),
      actorName: currentUser.name,
      actorRole: currentUser.role,
      action: 'Registered new household',
      target: createdHH.householdCode,
      outcome: 'Success',
    });
    showToast(`Household ${createdHH.householdCode} saved.`);
  };

  const handleEditHousehold = async (id: string, patch: Partial<Household>) => {
    if (!canUserManageHouseholds(currentUser, roleMatrix)) {
      showToast('Permission denied: your role cannot edit households.');
      return;
    }

    const existing = authorizedHouseholds.find((h) => h.id === id);
    if (!existing) {
      showToast('Access denied: household is outside your authorized scope.');
      return;
    }

    if (isSupabaseConfigured()) {
      try {
        await dataRepository.updateHousehold(id, patch);
      } catch {
        showToast('Unable to update household in remote PostgreSQL.');
        return;
      }
    }

    setHouseholds((prev) =>
      prev.map((h) =>
        h.id === id ? { ...h, ...patch, updatedAt: new Date().toISOString() } : h
      )
    );
    appendLog({
      timestamp: new Date().toLocaleString(),
      actorName: currentUser.name,
      actorRole: currentUser.role,
      action: 'Updated household record',
      target: existing.householdCode,
      outcome: 'Success',
    });
    showToast(`Household ${existing.householdCode} updated.`);
  };

  const handleArchiveHousehold = async (id: string) => {
    if (!canUserArchiveHouseholds(currentUser, roleMatrix)) {
      showToast('Permission denied: only Supervisors or Admins can archive households.');
      return;
    }

    const existing = households.find((h) => h.id === id);
    if (!existing) return;

    if (isSupabaseConfigured()) {
      try {
        await dataRepository.archiveHousehold(id, currentUser.id);
      } catch {
        showToast('Unable to archive household in remote PostgreSQL.');
        return;
      }
    }

    const nowIso = new Date().toISOString();
    setHouseholds((prev) =>
      prev.map((h) =>
        h.id === id
          ? {
              ...h,
              archived: true,
              archivedAt: nowIso,
              archivedBy: currentUser.name,
              updatedAt: nowIso,
            }
          : h
      )
    );
    appendLog({
      timestamp: new Date().toLocaleString(),
      actorName: currentUser.name,
      actorRole: currentUser.role,
      action: 'Archived household record',
      target: existing.householdCode,
      outcome: 'Success',
    });
    showToast(`Household ${existing.householdCode} archived.`);
  };

  const handleRestoreHousehold = async (id: string) => {
    if (!canUserArchiveHouseholds(currentUser, roleMatrix)) {
      showToast('Permission denied: only Supervisors or Admins can restore households.');
      return;
    }

    const existing = households.find((h) => h.id === id);
    if (!existing) return;

    if (isSupabaseConfigured()) {
      try {
        await dataRepository.restoreHousehold(id);
      } catch {
        showToast('Unable to restore household in remote PostgreSQL.');
        return;
      }
    }

    setHouseholds((prev) =>
      prev.map((h) =>
        h.id === id
          ? {
              ...h,
              archived: false,
              archivedAt: undefined,
              archivedBy: undefined,
              updatedAt: new Date().toISOString(),
            }
          : h
      )
    );
    appendLog({
      timestamp: new Date().toLocaleString(),
      actorName: currentUser.name,
      actorRole: currentUser.role,
      action: 'Restored household record',
      target: existing.householdCode,
      outcome: 'Success',
    });
    showToast(`Household ${existing.householdCode} restored.`);
  };

  const handleSaveVisit = async (payload: Omit<FieldVisit, 'id'>): Promise<boolean> => {
    const targetHousehold = households.find((h) => h.id === payload.householdId);

    if (!canUserRecordVisitForHousehold(currentUser, roleMatrix, targetHousehold)) {
      appendLog({
        timestamp: new Date().toLocaleString(),
        actorName: currentUser.name,
        actorRole: currentUser.role,
        action: 'Blocked unauthorized visit submission',
        target: payload.householdCode || payload.householdId,
        outcome: 'Blocked',
      });
      showToast('Permission denied: you can only record visits for assigned households.');
      return false;
    }

    const dup = findDuplicateVisit(
      visits,
      payload.householdId,
      payload.campaignId,
      payload.visitDate
    );
    if (dup) {
      appendLog({
        timestamp: new Date().toLocaleString(),
        actorName: currentUser.name,
        actorRole: currentUser.role,
        action: 'Blocked duplicate visit submission',
        target: `${payload.householdCode} (${payload.visitDate})`,
        outcome: 'Blocked',
      });
      showToast(`Duplicate visit blocked for ${payload.householdCode} on ${payload.visitDate}.`);
      return false;
    }

    let newVisit: FieldVisit = { ...payload, id: `vis-${Date.now()}`, synced: isOnline };
    if (isOnline && isSupabaseConfigured()) {
      try {
        newVisit = await dataRepository.recordVisit(payload);
      } catch {
        newVisit = { ...payload, id: `vis-${Date.now()}`, synced: false };
      }
    }

    setVisits((prev) => [newVisit, ...prev]);

    const mappedHouseholdStatus: VisitStatus =
      payload.outcomeStatus === 'Household Closed'
        ? 'Locked Home'
        : payload.outcomeStatus === 'Revisit Required'
        ? 'Revisit Required'
        : payload.verifiedStatus === 'Verified Vaccinated'
        ? 'Completed'
        : payload.missedReason?.includes('Locked')
        ? 'Locked Home'
        : payload.missedReason?.includes('Refusal')
        ? 'Refusal Logged'
        : 'Revisit Required';

    const visitCreatesFollowUp = isVisitEligibleForFollowUp(newVisit);
    let createdFollowUp: FollowUpTask | null = null;

    if (visitCreatesFollowUp) {
      const existingOpenForHousehold = followUps.find(
        (f) => f.householdId === payload.householdId && f.status !== 'Completed'
      );
      if (!existingOpenForHousehold) {
        const draftFu = buildFollowUpFromVisit(newVisit, currentUser, targetHousehold);
        let persistedFu: FollowUpTask = {
          ...draftFu,
          id: `fu-${Date.now()}`,
          synced: isOnline,
          pendingSyncAction: isOnline ? undefined : 'create',
        };
        if (isOnline && isSupabaseConfigured()) {
          try {
            persistedFu = await dataRepository.createFollowUp(draftFu);
          } catch {
            persistedFu = {
              ...draftFu,
              id: `fu-${Date.now()}`,
              synced: false,
              pendingSyncAction: 'create',
            };
          }
        }
        createdFollowUp = persistedFu;
        setFollowUps((prev) => [persistedFu, ...prev]);
      }
    }

    const nextFollowUpStatus: Household['followUpStatus'] = createdFollowUp
      ? createdFollowUp.status
      : payload.followUpRequired
      ? 'Pending'
      : targetHousehold?.followUpStatus || 'None';
    const nextFollowUpDate = createdFollowUp
      ? createdFollowUp.dueDate
      : payload.followUpDate || targetHousehold?.followUpDate;

    setHouseholds((prev) =>
      prev.map((h) => {
        if (h.id !== payload.householdId) return h;
        return {
          ...h,
          lastVisitDate: payload.visitDate,
          visitStatus: mappedHouseholdStatus,
          followUpStatus: nextFollowUpStatus,
          followUpDate: nextFollowUpDate,
          updatedAt: new Date().toISOString(),
        };
      })
    );

    if (isOnline && isSupabaseConfigured() && newVisit.synced) {
      void dataRepository
        .updateHousehold(payload.householdId, {
          householdCode: payload.householdCode,
          lastVisitDate: payload.visitDate,
          visitStatus: mappedHouseholdStatus,
          followUpStatus: nextFollowUpStatus,
          followUpDate: nextFollowUpDate,
        })
        .catch(() => {});
    }

    appendLog({
      timestamp: new Date().toLocaleString(),
      actorName: currentUser.name,
      actorRole: currentUser.role,
      action: newVisit.synced
        ? `Recorded household visit in Supabase (${payload.outcomeStatus || payload.verifiedStatus})${
            createdFollowUp ? ' · Auto-created follow-up' : ''
          }`
        : `Saved offline visit to IndexedDB queue (${payload.outcomeStatus || payload.verifiedStatus})`,
      target: payload.householdCode,
      outcome: newVisit.synced ? 'Success' : 'Warning',
    });

    showToast(
      newVisit.synced
        ? `Visit saved to Supabase for ${payload.householdCode}${createdFollowUp ? ' (Follow-up scheduled).' : '.'}`
        : `Offline visit queued in IndexedDB for ${payload.householdCode}.`
    );
    return true;
  };

  const handleCorrectVisit = async (
    id: string,
    patch: Partial<FieldVisit>,
    reason: string
  ): Promise<boolean> => {
    const existing = visits.find((v) => v.id === id);
    if (!existing) return false;

    if (!canUserCorrectVisit(currentUser, roleMatrix, existing, authorizedHouseholds)) {
      appendLog({
        timestamp: new Date().toLocaleString(),
        actorName: currentUser.name,
        actorRole: currentUser.role,
        action: 'Blocked unauthorized visit correction',
        target: existing.householdCode,
        outcome: 'Blocked',
      });
      showToast('Permission denied: you are not authorized to correct this visit.');
      return false;
    }

    if (reason.trim().length < 3) {
      showToast('A correction reason is required.');
      return false;
    }

    const dupOnCorrection = findDuplicateVisit(
      visits,
      existing.householdId,
      patch.campaignId || existing.campaignId,
      patch.visitDate || existing.visitDate,
      id
    );
    if (dupOnCorrection) {
      showToast('Duplicate visit blocked: another visit already exists for that campaign and date.');
      return false;
    }

    const updatedPatch: Partial<FieldVisit> = {
      ...patch,
      correctedBy: currentUser.name,
      correctionReason: reason.trim(),
      updatedAt: new Date().toISOString(),
      synced: isOnline,
    };

    if (isOnline && isSupabaseConfigured() && isValidUuid(id)) {
      try {
        await dataRepository.updateVisit(id, updatedPatch);
      } catch {
        updatedPatch.synced = false;
      }
    }

    const mergedVisit: FieldVisit = { ...existing, ...updatedPatch };
    setVisits((prev) => prev.map((v) => (v.id === id ? mergedVisit : v)));

    const mappedHouseholdStatus: VisitStatus =
      updatedPatch.outcomeStatus === 'Household Closed'
        ? 'Locked Home'
        : updatedPatch.outcomeStatus === 'Revisit Required'
        ? 'Revisit Required'
        : updatedPatch.verifiedStatus === 'Verified Vaccinated'
        ? 'Completed'
        : updatedPatch.missedReason?.includes('Locked')
        ? 'Locked Home'
        : updatedPatch.missedReason?.includes('Refusal')
        ? 'Refusal Logged'
        : 'Revisit Required';

    setHouseholds((prev) =>
      prev.map((h) =>
        h.id === existing.householdId
          ? {
              ...h,
              lastVisitDate: updatedPatch.visitDate || h.lastVisitDate,
              visitStatus: mappedHouseholdStatus,
              followUpStatus: updatedPatch.followUpRequired ? 'Pending' : h.followUpStatus,
              followUpDate: updatedPatch.followUpDate || h.followUpDate,
              updatedAt: new Date().toISOString(),
            }
          : h
      )
    );

    if (isOnline && isSupabaseConfigured() && updatedPatch.synced) {
      void dataRepository
        .updateHousehold(existing.householdId, {
          householdCode: existing.householdCode,
          lastVisitDate: updatedPatch.visitDate || existing.visitDate,
          visitStatus: mappedHouseholdStatus,
          ...(updatedPatch.followUpRequired ? { followUpStatus: 'Pending' } : {}),
          ...(updatedPatch.followUpDate ? { followUpDate: updatedPatch.followUpDate } : {}),
        })
        .catch(() => {});
    }

    appendLog({
      timestamp: new Date().toLocaleString(),
      actorName: currentUser.name,
      actorRole: currentUser.role,
      action: `Authorized correction to visit (${reason.trim()})`,
      target: existing.householdCode,
      outcome: 'Success',
    });

    showToast(`Authorized correction saved for ${existing.householdCode}.`);
    return true;
  };

  const handleSaveFollowUpUpdate = async (
    id: string,
    payload: FollowUpSaveUpdatePayload
  ): Promise<boolean> => {
    const task = followUps.find((f) => f.id === id);
    if (!task) return false;

    if (
      !canUserManageFollowUps(currentUser, roleMatrix) ||
      !canUserAccessFollowUp(task, currentUser, authorizedHouseholds, areas, users)
    ) {
      appendLog({
        timestamp: new Date().toLocaleString(),
        actorName: currentUser.name,
        actorRole: currentUser.role,
        action: 'Blocked unauthorized follow-up update',
        target: task.householdCode,
        outcome: 'Blocked',
      });
      showToast('Permission denied: you cannot update this follow-up.');
      return false;
    }

    const previousResolvedStatus = resolveFollowUpStatus(task);
    const nextStatus = resolveFollowUpStatus({
      dueDate: payload.dueDate,
      status: payload.status,
    });
    const nowIso = new Date().toISOString();

    // Preserve ALL previous FieldVisit history: append a new revisit visit when logging revisit result
    let appendedRevisitId: string | undefined = task.revisitVisitId;
    let nextHouseholdPatch: Partial<Household> = {
      householdCode: task.householdCode,
      followUpStatus: nextStatus,
      followUpDate: payload.dueDate,
    };

    if (
      payload.includeRevisitResult &&
      payload.revisitDate &&
      payload.revisitTime &&
      payload.revisitOutcomeStatus &&
      payload.revisitVerifiedStatus &&
      typeof payload.revisitVaccinatedCount === 'number'
    ) {
      const targetHH = households.find((h) => h.id === task.householdId);
      const campaignId =
        task.campaignId || targetHH?.campaignId || activeCampaign?.id || 'general-polio-round';
      const campaignName =
        task.campaignName || targetHH?.campaignName || activeCampaign?.name || 'General Polio Round';

      const duplicateSameDate = findDuplicateVisit(
        visits,
        task.householdId,
        campaignId,
        payload.revisitDate
      );

      if (!duplicateSameDate) {
        const revisitDraft: Omit<FieldVisit, 'id'> = {
          householdId: task.householdId,
          householdCode: task.householdCode,
          headOfHousehold: task.headOfHousehold,
          assignedArea: task.assignedArea,
          campaignId,
          campaignName,
          visitDate: payload.revisitDate,
          visitTime: payload.revisitTime,
          workerId: currentUser.id,
          workerName: currentUser.name,
          eligibleChildrenCount: Math.max(
            targetHH?.eligibleChildrenCount ?? task.eligibleChildren,
            payload.revisitVaccinatedCount
          ),
          vaccinatedChildrenCount: payload.revisitVaccinatedCount,
          outcomeStatus: payload.revisitOutcomeStatus,
          verifiedStatus: payload.revisitVerifiedStatus,
          missedReason: payload.revisitMissedReason,
          followUpRequired: nextStatus !== 'Completed',
          followUpDate: nextStatus !== 'Completed' ? payload.dueDate : undefined,
          notes: payload.revisitResultNotes || `Follow-up revisit for ${task.reason}`,
          synced: isOnline,
          authorizedConfirmed: true,
        };

        let createdRevisit: FieldVisit = {
          ...revisitDraft,
          id: `vis-fu-${Date.now()}`,
          synced: isOnline,
        };
        if (isOnline && isSupabaseConfigured()) {
          try {
            createdRevisit = await dataRepository.recordVisit(revisitDraft);
          } catch {
            createdRevisit = { ...revisitDraft, id: `vis-fu-${Date.now()}`, synced: false };
          }
        }
        appendedRevisitId = createdRevisit.id;
        setVisits((prev) => [createdRevisit, ...prev]);
      }

      const nextHouseholdStatus: VisitStatus =
        payload.revisitOutcomeStatus === 'Household Closed'
          ? 'Locked Home'
          : payload.revisitOutcomeStatus === 'Revisit Required'
          ? 'Revisit Required'
          : payload.revisitVerifiedStatus === 'Verified Vaccinated'
          ? 'Completed'
          : 'Revisit Required';

      nextHouseholdPatch = {
        householdCode: task.householdCode,
        lastVisitDate: payload.revisitDate,
        visitStatus: nextHouseholdStatus,
        followUpStatus: nextStatus,
        followUpDate: payload.dueDate,
      };

      setHouseholds((prev) =>
        prev.map((h) =>
          h.id === task.householdId
            ? {
                ...h,
                lastVisitDate: payload.revisitDate || h.lastVisitDate,
                visitStatus: nextHouseholdStatus,
                followUpStatus: nextStatus,
                followUpDate: payload.dueDate,
                updatedAt: nowIso,
              }
            : h
        )
      );
    } else {
      setHouseholds((prev) =>
        prev.map((h) =>
          h.id === task.householdId
            ? {
                ...h,
                followUpStatus: nextStatus,
                followUpDate: payload.dueDate,
                updatedAt: nowIso,
              }
            : h
        )
      );
    }

    const historyEntry: FollowUpHistoryEntry = {
      id: `fuh-${Date.now()}`,
      timestamp: new Date().toLocaleString(),
      actorName: currentUser.name,
      actorRole: currentUser.role,
      action: payload.includeRevisitResult
        ? `Recorded revisit result (${payload.revisitOutcomeStatus})`
        : payload.dueDate !== task.dueDate
        ? `Rescheduled follow-up to ${payload.dueDate}`
        : `Updated follow-up status to ${nextStatus}`,
      previousStatus: previousResolvedStatus,
      newStatus: nextStatus,
      previousDueDate: task.dueDate,
      newDueDate: payload.dueDate,
      revisitOutcome: payload.revisitOutcomeStatus,
      note: payload.note || payload.revisitResultNotes,
    };

    const updatedPatch: Partial<FollowUpTask> = {
      status: nextStatus,
      dueDate: payload.dueDate,
      priority: payload.priority,
      revisitDate: payload.includeRevisitResult ? payload.revisitDate : task.revisitDate,
      revisitTime: payload.includeRevisitResult ? payload.revisitTime : task.revisitTime,
      revisitOutcomeStatus: payload.includeRevisitResult
        ? payload.revisitOutcomeStatus
        : task.revisitOutcomeStatus,
      revisitVerifiedStatus: payload.includeRevisitResult
        ? payload.revisitVerifiedStatus
        : task.revisitVerifiedStatus,
      revisitVaccinatedCount: payload.includeRevisitResult
        ? payload.revisitVaccinatedCount
        : task.revisitVaccinatedCount,
      revisitMissedReason: payload.includeRevisitResult
        ? payload.revisitMissedReason
        : task.revisitMissedReason,
      revisitResultNotes: payload.includeRevisitResult
        ? payload.revisitResultNotes
        : task.revisitResultNotes,
      revisitRecordedBy: payload.includeRevisitResult
        ? currentUser.name
        : task.revisitRecordedBy,
      revisitVisitId: appendedRevisitId,
      lastAttemptNotes: payload.revisitResultNotes || payload.note || task.lastAttemptNotes,
      updatedAt: nowIso,
      synced: isOnline,
      pendingSyncAction: isOnline ? undefined : task.pendingSyncAction || 'update',
    };

    let resolvedFollowUpId = id;
    if (isOnline && isSupabaseConfigured()) {
      try {
        if (!isValidUuid(id)) {
          const created = await dataRepository.createFollowUp({
            ...task,
            ...updatedPatch,
            history: [historyEntry, ...(task.history || [])],
            synced: true,
          });
          if (created.id) resolvedFollowUpId = created.id;
        } else {
          await dataRepository.updateFollowUp(id, updatedPatch, historyEntry);
        }
        await dataRepository.updateHousehold(task.householdId, nextHouseholdPatch).catch(() => {});
      } catch {
        updatedPatch.synced = false;
        updatedPatch.pendingSyncAction = task.pendingSyncAction || 'update';
      }
    }

    setFollowUps((prev) =>
      prev.map((f) =>
        f.id === id
          ? {
              ...f,
              ...updatedPatch,
              id: resolvedFollowUpId,
              history: [historyEntry, ...(f.history || [])],
            }
          : f
      )
    );

    if (nextStatus === 'Completed') {
      setNotifications((prev) =>
        prev.map((n) => {
          if (n.relatedFollowUpId === id || n.relatedFollowUpId === resolvedFollowUpId) {
            if (isOnline && isSupabaseConfigured() && isValidUuid(n.id)) {
              void dataRepository.markNotificationRead(n.id).catch(() => {});
            }
            return { ...n, read: true };
          }
          return n;
        })
      );
    }

    appendLog({
      timestamp: new Date().toLocaleString(),
      actorName: currentUser.name,
      actorRole: currentUser.role,
      action: updatedPatch.synced
        ? `${historyEntry.action} (Saved to Supabase)`
        : `Queued offline follow-up update in IndexedDB (${historyEntry.action})`,
      target: task.householdCode,
      outcome: updatedPatch.synced ? 'Success' : 'Warning',
    });

    showToast(
      updatedPatch.synced
        ? `Follow-up ${task.householdCode} saved to Supabase (${nextStatus}).`
        : `Offline follow-up update saved to IndexedDB for ${task.householdCode}.`
    );
    return true;
  };

  const appendLog = (entry: Omit<SystemActivityLog, 'id'>) => {
    const localId = `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setLogs((prev) => [{ ...entry, id: localId }, ...prev]);
    if (isOnline && isSupabaseConfigured()) {
      void dataRepository.appendAuditLog(entry, currentUser.id).catch(() => {});
    }
  };

  const handleAddChild = async (payload: Omit<ChildRecord, 'id'>): Promise<boolean> => {
    let created: ChildRecord = { ...payload, id: `ch-${Date.now()}` };
    let savedRemote = false;
    if (isOnline && isSupabaseConfigured()) {
      try {
        created = await dataRepository.addChildRecord(payload);
        savedRemote = true;
      } catch {
        showToast('Unable to save child record to Supabase.');
        return false;
      }
    }
    setChildrenRecords((prev) => [created, ...prev]);
    appendLog({
      timestamp: new Date().toLocaleString(),
      actorName: currentUser.name,
      actorRole: currentUser.role,
      action: savedRemote ? 'Registered child record in Supabase' : 'Registered child record',
      target: `${created.childName} (${created.householdCode})`,
      outcome: 'Success',
    });
    showToast(
      savedRemote
        ? `Child record saved to Supabase for ${created.childName}.`
        : `Child record added for ${created.childName}.`
    );
    return true;
  };

  const handleScheduleQuickFollowUp = async (e: React.FormEvent) => {
    e.preventDefault();
    const hh =
      activeAuthorizedHouseholds.find((h) => h.id === fuHouseholdId) ||
      activeAuthorizedHouseholds[0];
    if (!hh) return;

    const nowIso = new Date().toISOString();
    const initialStatus = resolveFollowUpStatus({ dueDate: fuDueDate, status: 'Pending' });
    const historyEntry: FollowUpHistoryEntry = {
      id: `fuh-${Date.now()}`,
      timestamp: new Date().toLocaleString(),
      actorName: currentUser.name,
      actorRole: currentUser.role,
      action: 'Scheduled follow-up manually',
      newStatus: initialStatus,
      newDueDate: fuDueDate,
      note: fuReason,
    };

    const draft: Omit<FollowUpTask, 'id'> = {
      householdId: hh.id,
      householdCode: hh.householdCode,
      headOfHousehold: hh.headOfHousehold,
      assignedArea: hh.assignedArea,
      assignedWorkerId: hh.assignedWorkerId || currentUser.id,
      assignedWorkerName:
        hh.assignedWorkerName && hh.assignedWorkerName !== 'Unassigned'
          ? hh.assignedWorkerName
          : currentUser.name,
      campaignId: hh.campaignId,
      campaignName: hh.campaignName,
      dueDate: fuDueDate,
      status: initialStatus,
      reason: fuReason,
      priority: 'High',
      eligibleChildren: hh.eligibleChildrenCount,
      lastAttemptNotes: 'Scheduled directly from follow-up form.',
      synced: isOnline,
      pendingSyncAction: isOnline ? undefined : 'create',
      history: [historyEntry],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    let createdTask: FollowUpTask = { ...draft, id: `fu-${Date.now()}` };
    if (isOnline && isSupabaseConfigured()) {
      try {
        createdTask = await dataRepository.createFollowUp(draft);
        await dataRepository
          .updateHousehold(hh.id, {
            householdCode: hh.householdCode,
            followUpStatus: initialStatus,
            followUpDate: fuDueDate,
          })
          .catch(() => {});
      } catch {
        createdTask = {
          ...draft,
          id: `fu-${Date.now()}`,
          synced: false,
          pendingSyncAction: 'create',
        };
      }
    }

    setFollowUps((prev) => [createdTask, ...prev]);
    setHouseholds((prev) =>
      prev.map((h) =>
        h.id === hh.id
          ? { ...h, followUpStatus: initialStatus, followUpDate: fuDueDate, updatedAt: nowIso }
          : h
      )
    );
    appendLog({
      timestamp: new Date().toLocaleString(),
      actorName: currentUser.name,
      actorRole: currentUser.role,
      action: createdTask.synced
        ? `Scheduled follow-up in Supabase for ${fuDueDate}`
        : `Queued offline follow-up for ${fuDueDate}`,
      target: hh.householdCode,
      outcome: createdTask.synced ? 'Success' : 'Warning',
    });
    setShowQuickFollowUpModal(false);
    showToast(
      createdTask.synced
        ? `Follow-up saved to Supabase for ${hh.householdCode}.`
        : `Follow-up queued offline for ${hh.householdCode}.`
    );
  };

  const handleSyncNow = async () => {
    if (!isOnline) {
      showToast('Cannot sync while offline. Records remain safely stored in IndexedDB.');
      return;
    }
    try {
      const result = await dataRepository.syncPendingRecords(visits, followUps);
      setVisits((prev) =>
        prev.map((v) =>
          !v.synced ? { ...v, id: result.visitIdMap?.[v.id] || v.id, synced: true } : v
        )
      );
      setFollowUps((prev) =>
        prev.map((f) =>
          f.synced === false
            ? {
                ...f,
                id: result.followUpIdMap?.[f.id] || f.id,
                synced: true,
                pendingSyncAction: undefined,
              }
            : f
        )
      );
      setLastSyncedAt(`Today, ${result.syncedAt}`);
      if (result.syncedCount > 0) {
        appendLog({
          timestamp: new Date().toLocaleString(),
          actorName: currentUser.name,
          actorRole: currentUser.role,
          action: `Synchronized ${result.syncedVisitsCount} visit(s) and ${result.syncedFollowUpsCount} follow-up update(s) to Supabase`,
          target: 'Sync Queue',
          outcome: 'Success',
        });
      }
      showToast(
        result.syncedCount > 0
          ? `Synchronized ${result.syncedCount} pending record(s) to Supabase.`
          : 'All visit and follow-up records are already synchronized.'
      );
    } catch {
      showToast('Unable to synchronize pending records right now.');
    }
  };

  if (!hydrated) {
    return (
      <div className="min-h-screen w-full bg-[#F4F8FF] dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="w-10 h-10 rounded-full border-4 border-[#1D70F1]/25 border-t-[#1D70F1] animate-spin" />
          <p className="text-sm font-semibold text-[#082B59] dark:text-slate-200">
            Restoring QatraTrack AI session...
          </p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <LoginPage
        existingUsers={users}
        language={language}
        theme={theme}
        onLanguageChange={setLanguage}
        onThemeChange={setTheme}
        onLogin={handleLogin}
        onRegisterUser={(newUser) => {
          setUsers((prev) => [newUser, ...prev]);
        }}
      />
    );
  }

  if (!profileCompleted) {
    return (
      <PostSignInProfilePage
        email={activeUserEmail || currentUser.email}
        role={activeRole}
        initialName=""
        initialPhone=""
        language={language}
        theme={theme}
        onLanguageChange={setLanguage}
        onThemeChange={setTheme}
        onComplete={handleCompletePostSignInProfile}
        onBackToSignIn={handleLogout}
      />
    );
  }

  const unreadNotifications = notifications.filter((n) => !n.read).length;
  const activeCampaign = campaigns.find((c) => c.status === 'Active') || campaigns[0];
  const authorizedHouseholds = getAuthorizedHouseholdsForUser(
    households,
    currentUser,
    areas,
    users
  );
  const activeAuthorizedHouseholds = authorizedHouseholds.filter((h) => !h.archived);
  const authorizedVisits = getAuthorizedVisitsForUser(
    visits,
    currentUser,
    authorizedHouseholds,
    areas,
    users
  );
  const authorizedFollowUps = getAuthorizedFollowUpsForUser(
    followUps,
    currentUser,
    authorizedHouseholds,
    areas,
    users
  );
  const pendingFollowUpsCount = authorizedFollowUps.filter((f) => f.status !== 'Completed').length;
  const pendingSyncCount =
    authorizedVisits.filter((v) => !v.synced).length +
    authorizedFollowUps.filter((f) => f.synced === false).length;

  return (
    <>
      <AppShell
        currentUser={currentUser}
        activeView={activeView}
        language={language}
        isOnline={isOnline}
        pendingSyncCount={pendingSyncCount}
        pendingFollowUpsCount={pendingFollowUpsCount}
        unreadNotifications={unreadNotifications}
        activeCampaign={activeCampaign}
        globalSearch={globalSearch}
        campaignDateFilter={campaignDateFilter}
        onGlobalSearchChange={setGlobalSearch}
        onCampaignDateFilterChange={setCampaignDateFilter}
        onNavigate={(v) => setActiveView(v)}
        onLogout={handleLogout}
      >
        {activeView === 'dashboard' && activeRole === 'worker' && (
          <WorkerDashboard
            currentUser={currentUser}
            activeCampaign={activeCampaign}
            households={activeAuthorizedHouseholds}
            visits={authorizedVisits}
            followUps={authorizedFollowUps}
            language={language}
            onNavigate={setActiveView}
            onQuickRecordVisit={(hhId) => {
              setPreselectedHouseholdId(hhId);
              setActiveView('visits');
            }}
            onOpenAddChild={() => {
              setOpenAddChildTrigger(true);
              setActiveView('children');
            }}
            onOpenScheduleFollowUp={() => setShowQuickFollowUpModal(true)}
            onSelectHousehold={(hh) => {
              setSelectedHouseholdModal(hh);
              setActiveView('households');
            }}
          />
        )}

        {activeView === 'dashboard' && activeRole === 'supervisor' && (
          <SupervisorDashboard
            currentUser={currentUser}
            users={users}
            households={activeAuthorizedHouseholds}
            childrenRecords={childrenRecords}
            visits={authorizedVisits}
            campaigns={campaigns}
            areas={areas}
            followUps={authorizedFollowUps}
            notifications={notifications}
            logs={logs}
            campaignDateFilter={campaignDateFilter}
            onCampaignDateFilterChange={setCampaignDateFilter}
            onNavigate={setActiveView}
          />
        )}

        {activeView === 'dashboard' && activeRole === 'admin' && (
          <AdminDashboard
            users={users}
            campaigns={campaigns}
            areas={areas}
            households={households}
            visits={visits}
            childrenRecords={childrenRecords}
            followUps={followUps}
            logs={logs}
            onNavigate={setActiveView}
          />
        )}

        {activeView === 'households' && (
          <HouseholdsView
            currentUser={currentUser}
            roleMatrix={roleMatrix}
            allHouseholdsForIdCheck={households}
            households={authorizedHouseholds}
            childrenRecords={childrenRecords}
            visits={authorizedVisits}
            campaigns={campaigns}
            areas={areas}
            users={users}
            globalSearch={globalSearch}
            selectedHouseholdModal={selectedHouseholdModal}
            onSelectHouseholdModal={setSelectedHouseholdModal}
            onAddHousehold={handleAddHousehold}
            onEditHousehold={handleEditHousehold}
            onArchiveHousehold={handleArchiveHousehold}
            onRestoreHousehold={handleRestoreHousehold}
            onRecordVisitForHousehold={(hhId) => {
              setPreselectedHouseholdId(hhId);
              setActiveView('visits');
            }}
          />
        )}

        {activeView === 'visits' && (
          <FieldVisitsView
            currentUser={currentUser}
            roleMatrix={roleMatrix}
            households={activeAuthorizedHouseholds}
            campaigns={campaigns}
            visits={authorizedVisits}
            preselectedHouseholdId={preselectedHouseholdId}
            isOnline={isOnline}
            onSaveVisit={handleSaveVisit}
            onCorrectVisit={handleCorrectVisit}
            onSyncPendingNow={handleSyncNow}
          />
        )}

        {activeView === 'children' && (
          <ChildRecordsView
            childrenRecords={childrenRecords}
            households={activeAuthorizedHouseholds}
            openAddModalTrigger={openAddChildTrigger}
            onCloseExternalTrigger={() => setOpenAddChildTrigger(false)}
            onAddChild={handleAddChild}
          />
        )}

        {activeView === 'followups' && (
          <FollowUpsView
            currentUser={currentUser}
            roleMatrix={roleMatrix}
            followUps={authorizedFollowUps}
            visits={authorizedVisits}
            isOnline={isOnline}
            onSaveFollowUpUpdate={handleSaveFollowUpUpdate}
            onRecordVisitForHousehold={(hhId) => {
              setPreselectedHouseholdId(hhId);
              setActiveView('visits');
            }}
            onSyncPendingNow={handleSyncNow}
            onOpenScheduleFollowUp={() => setShowQuickFollowUpModal(true)}
          />
        )}

        {(activeView === 'team' ||
          activeView === 'campaigns' ||
          activeView === 'admin-users' ||
          activeView === 'admin-roles' ||
          activeView === 'admin-areas' ||
          activeView === 'admin-logs') && (
          <AdminModulesView
            mode={activeView}
            currentUserName={currentUser.name}
            users={users}
            campaigns={campaigns}
            areas={areas}
            logs={logs}
            roleMatrix={roleMatrix}
            onAddUser={async (u) => {
              let createdUser: UserAccount = { ...u, id: `usr-${Date.now()}` };
              let savedRemote = false;
              if (isOnline && isSupabaseConfigured()) {
                try {
                  createdUser = await dataRepository.createUser(u);
                  savedRemote = true;
                } catch {
                  // Keep local IndexedDB user if Supabase RPC is not yet installed
                }
              }
              setUsers((prev) => {
                const digits = (createdUser.phone || '').replace(/\D/g, '');
                const filtered = prev.filter((existing) => {
                  const sameEmail =
                    existing.email.toLowerCase() === createdUser.email.toLowerCase();
                  if (!sameEmail) return true;
                  const existingDigits = (existing.phone || '').replace(/\D/g, '');
                  return digits ? existingDigits !== digits : false;
                });
                return [createdUser, ...filtered];
              });
              appendLog({
                timestamp: new Date().toLocaleString(),
                actorName: currentUser.name,
                actorRole: currentUser.role,
                action: savedRemote
                  ? 'Created user account in Supabase'
                  : 'Created user account',
                target: createdUser.email,
                outcome: 'Success',
              });
              showToast(
                savedRemote
                  ? `User ${createdUser.name} saved to Supabase.`
                  : `User ${createdUser.name} added.`
              );
            }}
            onToggleUserStatus={(userId) => {
              const targetUser = users.find((u) => u.id === userId);
              const nextStatus: UserAccount['status'] =
                targetUser?.status === 'Active' ? 'Inactive' : 'Active';
              if (targetUser && isOnline && isSupabaseConfigured()) {
                void dataRepository.updateUserStatus(targetUser.email, nextStatus).catch(() => {});
              }
              setUsers((prev) =>
                prev.map((u) =>
                  u.id === userId ? { ...u, status: nextStatus } : u
                )
              );
              if (targetUser) {
                appendLog({
                  timestamp: new Date().toLocaleString(),
                  actorName: currentUser.name,
                  actorRole: currentUser.role,
                  action: `Updated user status to ${nextStatus}`,
                  target: targetUser.email,
                  outcome: 'Success',
                });
              }
              showToast('User account status updated.');
            }}
            onAddCampaign={async (c) => {
              let createdCampaign: Campaign = { ...c, id: `cmp-${Date.now()}` };
              let savedRemote = false;
              if (isOnline && isSupabaseConfigured()) {
                try {
                  createdCampaign = await dataRepository.createCampaign(c);
                  savedRemote = true;
                } catch {
                  // Keep local campaign in IndexedDB if offline or table error
                }
              }
              setCampaigns((prev) => [createdCampaign, ...prev]);
              appendLog({
                timestamp: new Date().toLocaleString(),
                actorName: currentUser.name,
                actorRole: currentUser.role,
                action: savedRemote ? 'Created campaign in Supabase' : 'Created campaign',
                target: createdCampaign.code,
                outcome: 'Success',
              });
              showToast(
                savedRemote
                  ? `Campaign ${createdCampaign.code} saved to Supabase.`
                  : `Campaign ${createdCampaign.code} created.`
              );
            }}
            onAddArea={async (a) => {
              let createdArea: AreaSector = { ...a, id: `area-${Date.now()}` };
              let savedRemote = false;
              if (isOnline && isSupabaseConfigured()) {
                try {
                  createdArea = await dataRepository.createArea(a);
                  savedRemote = true;
                } catch {
                  // Keep local area in IndexedDB if offline or table error
                }
              }
              setAreas((prev) => [createdArea, ...prev]);
              appendLog({
                timestamp: new Date().toLocaleString(),
                actorName: currentUser.name,
                actorRole: currentUser.role,
                action: savedRemote ? 'Added area sector in Supabase' : 'Added area sector',
                target: createdArea.name,
                outcome: 'Success',
              });
              showToast(
                savedRemote
                  ? `Sector ${createdArea.name} saved to Supabase.`
                  : `Sector ${createdArea.name} added.`
              );
            }}
            onTogglePermission={(role, key) => {
              const targetMatrix = roleMatrix.find((rm) => rm.role === role);
              const nextVal = targetMatrix ? !targetMatrix.permissions[key] : true;
              setRoleMatrix((prev) =>
                prev.map((rm) =>
                  rm.role === role
                    ? {
                        ...rm,
                        permissions: { ...rm.permissions, [key]: nextVal },
                      }
                    : rm
                )
              );
              if (isOnline && isSupabaseConfigured()) {
                void dataRepository.updateRolePermission(role, key, nextVal).catch(() => {});
              }
              appendLog({
                timestamp: new Date().toLocaleString(),
                actorName: currentUser.name,
                actorRole: currentUser.role,
                action: `Updated ${role} permission (${key}: ${nextVal ? 'Enabled' : 'Disabled'})`,
                target: role,
                outcome: 'Success',
              });
              showToast(`Updated ${role} permission setting.`);
            }}
          />
        )}

        {(activeView === 'analytics' || activeView === 'reports') && (
          <ReportsAnalyticsView
            initialMode={activeView}
            areas={areas}
            campaigns={campaigns}
            users={users}
            visits={authorizedVisits}
            onNotify={showToast}
          />
        )}

        {activeView === 'notifications' && (
          <NotificationsView
            notifications={notifications}
            onMarkRead={(id) => {
              setNotifications((prev) =>
                prev.map((n) => (n.id === id ? { ...n, read: true } : n))
              );
              if (isOnline && isSupabaseConfigured()) {
                void dataRepository.markNotificationRead(id).catch(() => {});
              }
            }}
            onMarkAllRead={() => {
              setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
              if (isOnline && isSupabaseConfigured()) {
                void dataRepository.markAllNotificationsRead().catch(() => {});
              }
              showToast('All notifications marked read.');
            }}
            onNavigate={setActiveView}
          />
        )}

        {activeView === 'sync' && (
          <OfflineSyncView
            isOnline={isOnline}
            simulatedOffline={simulatedOffline}
            onToggleSimulatedOffline={setSimulatedOffline}
            visits={authorizedVisits}
            followUps={authorizedFollowUps}
            lastSyncedAt={lastSyncedAt}
            onSyncNow={handleSyncNow}
          />
        )}

        {activeView === 'settings' && (
          <SettingsView
            currentUser={currentUser}
            language={language}
            theme={theme}
            onLanguageChange={setLanguage}
            onThemeChange={setTheme}
            onUpdateProfile={(name, phone, avatarUrl) => {
              setActiveUserName(name);
              setActiveUserPhone(phone);
              upsertCurrentUserProfile(name, phone, activeUserId || undefined, avatarUrl);
              writePersistedSession({
                sessionToken: activeSessionToken || undefined,
                profileId: activeUserId || undefined,
                email: (activeUserEmail || currentUser.email).trim().toLowerCase(),
                role: activeRole,
                username: name,
                phone,
                profileCompleted: true,
                signedInAt: new Date().toISOString(),
              });
              if (isOnline && isSupabaseConfigured()) {
                void dataRepository
                  .saveSignInProfile({
                    email: activeUserEmail || currentUser.email,
                    role: activeRole,
                    username: name,
                    phone,
                  })
                  .catch(() => {});
              }
            }}
            onLogout={handleLogout}
          />
        )}
      </AppShell>

      {/* Quick Schedule Follow-up Modal */}
      {showQuickFollowUpModal && (
        <ModalShell
          title="Schedule Household Follow-up"
          subtitle="Create a revisit task in Follow-up Management"
          onClose={() => setShowQuickFollowUpModal(false)}
          maxWidth="max-w-md"
        >
          {activeAuthorizedHouseholds.length === 0 ? (
            <div className="space-y-4">
              <p className="text-xs text-slate-600 dark:text-slate-300">
                No households found. Add a household record first before scheduling a follow-up.
              </p>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowQuickFollowUpModal(false)}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowQuickFollowUpModal(false);
                    setActiveView('households');
                  }}
                  className="rounded-xl bg-[#0F2744] text-white px-4 py-2 text-xs font-semibold"
                >
                  Add Household
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleScheduleQuickFollowUp} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold mb-1">Household</label>
                <select
                  value={fuHouseholdId || activeAuthorizedHouseholds[0]?.id || ''}
                  onChange={(e) => setFuHouseholdId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs min-h-[40px]"
                >
                  {activeAuthorizedHouseholds.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.householdCode} — {h.headOfHousehold}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Follow-up Date</label>
                <input
                  type="date"
                  value={fuDueDate}
                  onChange={(e) => setFuDueDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs min-h-[40px]"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Reason</label>
                <input
                  type="text"
                  value={fuReason}
                  onChange={(e) => setFuReason(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs min-h-[40px]"
                  required
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowQuickFollowUpModal(false)}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#0F2744] text-white px-4 py-2 text-xs font-semibold"
                >
                  Save Follow-up
                </button>
              </div>
            </form>
          )}
        </ModalShell>
      )}

      {/* Global Toast */}
      {toast && (
        <div className="fixed bottom-18 md:bottom-6 right-4 z-50 flex items-center gap-2 rounded-xl bg-[#0F2744] text-white px-4 py-2.5 text-xs font-semibold shadow-lg no-print">
          <CheckCircle2 className="w-4 h-4 text-blue-300 shrink-0" />
          <span>{toast}</span>
        </div>
      )}
    </>
  );
}
