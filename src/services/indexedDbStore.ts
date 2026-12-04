import {
  AreaSector,
  Campaign,
  ChildRecord,
  FieldVisit,
  FollowUpTask,
  Household,
  NotificationItem,
  RolePermissionMatrix,
  SystemActivityLog,
  UserAccount,
} from '../types/qatra';

export interface QatraPersistedState {
  users: UserAccount[];
  campaigns: Campaign[];
  areas: AreaSector[];
  households: Household[];
  childrenRecords: ChildRecord[];
  visits: FieldVisit[];
  followUps: FollowUpTask[];
  logs: SystemActivityLog[];
  notifications: NotificationItem[];
  roleMatrix: RolePermissionMatrix[];
}

const DB_NAME = 'qatra_track_ai_db';
const DB_VERSION = 1;
const STORE_NAME = 'workspace_state';
const STATE_KEY = 'primary';

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const request = window.indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Failed to open IndexedDB'));
  });
}

export async function loadWorkspaceState(): Promise<Partial<QatraPersistedState> | null> {
  try {
    const db = await openDatabase();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(STATE_KEY);
      req.onsuccess = () => resolve((req.result as Partial<QatraPersistedState>) || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function saveWorkspaceState(state: QatraPersistedState): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(state, STATE_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // Graceful no-op when browser storage is restricted
  }
}
