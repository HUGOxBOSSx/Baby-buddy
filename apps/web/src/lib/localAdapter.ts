'use client';

import {
  DEFAULT_APP_PREFERENCES,
  DEFAULT_THEME_SCHEDULE,
  EMPTY_HEALTH_LOG_STATE,
  LOCAL_STORAGE_KEYS,
  LOCAL_STORAGE_PREFIX,
  LocalAccountLifecycleAdapter,
  SupabaseCloudSyncAdapter,
  SupabaseSyncError,
  createChildProfileSummary,
  createDefaultEntitlement,
  enqueueSyncMutation,
  exportFamilyBackupJson,
  generateDeviceId,
  generateHouseholdCode,
  isStageId,
  isValidHour,
  isValidHouseholdCode,
  loadSupabaseSyncConfig,
  mergeChildProfiles,
  mergeDailyLogEntries,
  mergeFamilyPayloads,
  mergeHealthLogState,
  normalizeHouseholdCode,
  parseActiveFeedTimer,
  parseDailyLogEntries,
  parseFamilyBackupJson,
  parseEntitlement,
  parseFamilySyncSession,
  parseHealthLogState,
  parseSyncQueue,
  resolveEffectiveThemeMode,
  resolveLiveChildProfile,
  type AccountDeletionResult,
  type ActiveFeedTimer,
  type ChildProfileSummary,
  type ChildSex,
  type CreateChildProfileInput,
  type DailyLogEntry,
  type EntitlementState,
  type FamilyBackupPayloadV1,
  type FamilySyncSession,
  type FamilySyncStatus,
  type GrowthLogEntry,
  type HealthLogState,
  type KeyValueStoragePort,
  type MedicationLogEntry,
  type StageId,
  type StoredSnapshotSummary,
  type SyncedLiveTimers,
  type TemperatureLogEntry,
  type ThemeMode,
  type ThemeScheduleConfig,
} from '@baby-buddy/core';

export class BrowserLocalStorageAdapter implements KeyValueStoragePort {
  private readonly fallback = new Map<string, string>();

  getItemSync(key: string): string | null {
    if (typeof window === 'undefined') {
      return this.fallback.get(key) ?? null;
    }
    try {
      const value = window.localStorage.getItem(key);
      if (value !== null) {
        return value;
      }
      return this.fallback.get(key) ?? null;
    } catch {
      return this.fallback.get(key) ?? null;
    }
  }

  setItemSync(key: string, value: string): void {
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(key, value);
        this.fallback.delete(key);
        return;
      } catch {
        // Fallback below when localStorage is unavailable or quota-restricted.
      }
    }
    this.fallback.set(key, value);
  }

  removeItemSync(key: string): void {
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.removeItem(key);
      } catch {
        // Ignore storage errors and clear fallback below.
      }
    }
    this.fallback.delete(key);
  }

  keysSync(): string[] {
    const keySet = new Set<string>(this.fallback.keys());
    if (typeof window !== 'undefined') {
      try {
        for (let index = 0; index < window.localStorage.length; index += 1) {
          const k = window.localStorage.key(index);
          if (k !== null) {
            keySet.add(k);
          }
        }
      } catch {
        // Return fallback keys if localStorage enumeration fails.
      }
    }
    return Array.from(keySet);
  }

  async getItem(key: string): Promise<string | null> {
    return this.getItemSync(key);
  }

  async setItem(key: string, value: string): Promise<void> {
    this.setItemSync(key, value);
  }

  async removeItem(key: string): Promise<void> {
    this.removeItemSync(key);
  }

  async keys(): Promise<string[]> {
    return this.keysSync();
  }
}

export const browserStorage = new BrowserLocalStorageAdapter();
export const accountLifecycleAdapter = new LocalAccountLifecycleAdapter(
  browserStorage,
);

export const supabaseSyncConfig = loadSupabaseSyncConfig({
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  NEXT_PUBLIC_APP_MODE: process.env.NEXT_PUBLIC_APP_MODE,
});

export const supabaseSyncAdapter = new SupabaseCloudSyncAdapter(
  supabaseSyncConfig,
);

const DEFAULT_SERVER_FAMILY_SYNC: FamilySyncSession = {
  householdCode: null,
  pingChannelId: null,
  deviceId: 'web-ssr',
  caregiverNameMx: 'Mamá',
  lastSyncedAtIso: null,
  members: [],
  deletedIds: [],
};

export interface LocalAppSnapshot {
  readonly themeMode: ThemeMode;
  readonly themeSchedule: ThemeScheduleConfig;
  readonly activeStageId: StageId;
  readonly onboardingAccepted: boolean;
  readonly childProfile: ChildProfileSummary | null;
  readonly childProfiles: readonly ChildProfileSummary[];
  readonly dailyLogs: readonly DailyLogEntry[];
  readonly activeFeedTimer: ActiveFeedTimer | null;
  readonly activeSleepStartMs: number | null;
  readonly healthState: HealthLogState;
  readonly pendingSyncCount: number;
  readonly familySync: FamilySyncSession;
  readonly familySyncStatus: FamilySyncStatus;
  readonly familySyncErrorMx: string | null;
  readonly cloudSyncConfigured: boolean;
  readonly entitlement: EntitlementState;
  readonly snapshotSummary: StoredSnapshotSummary;
  readonly statusMessage: string;
  readonly lastDeletionResult: AccountDeletionResult | null;
}

export const SERVER_APP_SNAPSHOT: LocalAppSnapshot = {
  themeMode: DEFAULT_APP_PREFERENCES.themeMode,
  themeSchedule: DEFAULT_THEME_SCHEDULE,
  activeStageId: DEFAULT_APP_PREFERENCES.activeStageId,
  onboardingAccepted: false,
  childProfile: null,
  childProfiles: [],
  dailyLogs: [],
  activeFeedTimer: null,
  activeSleepStartMs: null,
  healthState: EMPTY_HEALTH_LOG_STATE,
  pendingSyncCount: 0,
  familySync: DEFAULT_SERVER_FAMILY_SYNC,
  familySyncStatus: supabaseSyncConfig.enabled ? 'idle' : 'local_only',
  familySyncErrorMx: null,
  cloudSyncConfigured: supabaseSyncConfig.enabled,
  entitlement: createDefaultEntitlement(),
  snapshotSummary: {
    hasActiveProfile: false,
    onboardingAccepted: false,
    itemCount: 0,
    keys: [],
  },
  statusMessage: '',
  lastDeletionResult: null,
};

const listeners = new Set<() => void>();
let transientStatusMessage = '';
let transientDeletionResult: AccountDeletionResult | null = null;
let transientSleepStartMs: number | null = null;
let transientFamilySyncStatus: FamilySyncStatus = supabaseSyncConfig.enabled
  ? 'idle'
  : 'local_only';
let transientFamilySyncErrorMx: string | null = null;
let webAutoPushTimer: ReturnType<typeof setTimeout> | null = null;
let webSyncInFlight = false;
let lastSnapshotSignature: string | null = null;
let cachedSnapshot: LocalAppSnapshot = SERVER_APP_SNAPSHOT;

function parseChildProfile(raw: string | null): ChildProfileSummary | null {
  if (!raw || raw.trim().length === 0) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) {
      return null;
    }
    const candidate = parsed as Record<string, unknown>;
    if (
      typeof candidate.id !== 'string' ||
      typeof candidate.nicknameMx !== 'string' ||
      typeof candidate.ageMonths !== 'number' ||
      typeof candidate.stageId !== 'string' ||
      !isStageId(candidate.stageId) ||
      typeof candidate.createdAtIso !== 'string' ||
      typeof candidate.updatedAtIso !== 'string'
    ) {
      return null;
    }
    const sex: ChildSex =
      candidate.sex === 'niño' ||
      candidate.sex === 'niña' ||
      candidate.sex === 'no_especificado'
        ? candidate.sex
        : 'no_especificado';
    return resolveLiveChildProfile({
      id: candidate.id,
      nicknameMx: candidate.nicknameMx,
      ageMonths: candidate.ageMonths,
      stageId: candidate.stageId,
      sex,
      birthDateIso:
        typeof candidate.birthDateIso === 'string'
          ? candidate.birthDateIso
          : undefined,
      createdAtIso: candidate.createdAtIso,
      updatedAtIso: candidate.updatedAtIso,
    });
  } catch {
    return null;
  }
}

function parseThemeSchedule(raw: string | null): ThemeScheduleConfig {
  if (!raw || raw.trim().length === 0) {
    return DEFAULT_THEME_SCHEDULE;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) {
      return DEFAULT_THEME_SCHEDULE;
    }
    const candidate = parsed as Record<string, unknown>;
    const mode = candidate.mode === 'manual' ? 'manual' : 'auto';
    const nightStartHour =
      typeof candidate.nightStartHour === 'number' &&
      isValidHour(candidate.nightStartHour)
        ? candidate.nightStartHour
        : DEFAULT_THEME_SCHEDULE.nightStartHour;
    const nightEndHour =
      typeof candidate.nightEndHour === 'number' &&
      isValidHour(candidate.nightEndHour)
        ? candidate.nightEndHour
        : DEFAULT_THEME_SCHEDULE.nightEndHour;
    return { mode, nightStartHour, nightEndHour };
  } catch {
    return DEFAULT_THEME_SCHEDULE;
  }
}

export function applyThemeToDocument(
  themeMode: ThemeMode,
  onboardingAccepted: boolean,
): void {
  if (typeof document === 'undefined') {
    return;
  }
  const root = document.documentElement;
  if (themeMode === 'night_3am') {
    root.dataset.theme = 'night-3am';
  } else {
    delete root.dataset.theme;
  }
  if (onboardingAccepted) {
    root.dataset.onboarding = 'accepted';
  } else {
    delete root.dataset.onboarding;
  }
}

export function notifyLocalStoreChange(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function subscribeLocalStore(listener: () => void): () => void {
  listeners.add(listener);
  if (typeof window === 'undefined') {
    return () => {
      listeners.delete(listener);
    };
  }

  const handleStorage = (event: StorageEvent) => {
    if (
      event.key === null ||
      event.key.startsWith(LOCAL_STORAGE_PREFIX)
    ) {
      listener();
    }
  };

  window.addEventListener('storage', handleStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', handleStorage);
  };
}

export function getServerAppSnapshot(): LocalAppSnapshot {
  return SERVER_APP_SNAPSHOT;
}

export function getLocalAppSnapshot(): LocalAppSnapshot {
  if (typeof window === 'undefined') {
    return SERVER_APP_SNAPSHOT;
  }

  const rawTheme = browserStorage.getItemSync(LOCAL_STORAGE_KEYS.themeMode);
  const rawSchedule = browserStorage.getItemSync(
    LOCAL_STORAGE_KEYS.themeSchedule,
  );
  const rawStage = browserStorage.getItemSync(LOCAL_STORAGE_KEYS.activeStageId);
  const rawOnboarding = browserStorage.getItemSync(
    LOCAL_STORAGE_KEYS.onboardingAcceptedAt,
  );
  const rawDailyLogs = browserStorage.getItemSync(LOCAL_STORAGE_KEYS.dailyLogs);
  const rawActiveTimer = browserStorage.getItemSync(
    LOCAL_STORAGE_KEYS.activeFeedTimer,
  );
  const rawHealthState = browserStorage.getItemSync(
    LOCAL_STORAGE_KEYS.healthState,
  );
  const rawProfile = browserStorage.getItemSync(
    LOCAL_STORAGE_KEYS.childProfile,
  );
  const rawProfiles = browserStorage.getItemSync(
    LOCAL_STORAGE_KEYS.childProfiles,
  );
  const rawActiveChildId = browserStorage.getItemSync(
    LOCAL_STORAGE_KEYS.activeChildId,
  );
  const rawSyncQueue = browserStorage.getItemSync(
    LOCAL_STORAGE_KEYS.syncQueue,
  );
  const rawFamilySync = browserStorage.getItemSync(
    LOCAL_STORAGE_KEYS.familySync,
  );
  const rawEntitlement = browserStorage.getItemSync(
    LOCAL_STORAGE_KEYS.entitlement,
  );
  const ownedKeys = browserStorage
    .keysSync()
    .filter((k) => k.startsWith(LOCAL_STORAGE_PREFIX))
    .sort();

  const deletionSig = transientDeletionResult
    ? `${transientDeletionResult.deletedAtIso}:${transientDeletionResult.deletedKeysCount}`
    : '';
  const currentHour = new Date().getHours();

  const signature = [
    rawTheme ?? '',
    rawSchedule ?? '',
    String(currentHour),
    rawStage ?? '',
    rawOnboarding ?? '',
    rawProfile ?? '',
    rawProfiles ?? '',
    rawActiveChildId ?? '',
    rawSyncQueue ?? '',
    rawFamilySync ?? '',
    rawEntitlement ?? '',
    transientFamilySyncStatus,
    transientFamilySyncErrorMx ?? '',
    ownedKeys.join(','),
    transientStatusMessage,
    deletionSig,
    String(transientSleepStartMs ?? ''),
  ].join('\n');

  if (signature === lastSnapshotSignature) {
    return cachedSnapshot;
  }

  const manualThemeMode: ThemeMode =
    rawTheme === 'night_3am' ? 'night_3am' : 'day';
  const themeSchedule = parseThemeSchedule(rawSchedule);
  const themeMode = resolveEffectiveThemeMode(
    themeSchedule,
    manualThemeMode,
    currentHour,
  );
  const singleProfile = parseChildProfile(rawProfile);
  let parsedProfiles: ChildProfileSummary[] = [];
  if (rawProfiles && rawProfiles.trim().length > 0) {
    try {
      const arr: unknown = JSON.parse(rawProfiles);
      if (Array.isArray(arr)) {
        parsedProfiles = arr
          .map((item) => parseChildProfile(JSON.stringify(item)))
          .filter((p): p is ChildProfileSummary => p !== null);
      }
    } catch {
      parsedProfiles = [];
    }
  }
  const childProfiles =
    parsedProfiles.length > 0
      ? parsedProfiles
      : singleProfile
        ? [singleProfile]
        : [];
  const childProfile =
    (rawActiveChildId
      ? childProfiles.find((p) => p.id === rawActiveChildId)
      : undefined) ??
    childProfiles[0] ??
    singleProfile;
  const activeStageId: StageId = childProfile
    ? childProfile.stageId
    : rawStage !== null && isStageId(rawStage)
      ? rawStage
      : DEFAULT_APP_PREFERENCES.activeStageId;
  const onboardingAccepted =
    rawOnboarding !== null && rawOnboarding.trim().length > 0;

  let familySync = parseFamilySyncSession(rawFamilySync);
  if (!familySync) {
    familySync = {
      householdCode: null,
      pingChannelId: null,
      deviceId: generateDeviceId(),
      caregiverNameMx: 'Mamá',
      lastSyncedAtIso: null,
      members: [],
      deletedIds: [],
    };
    browserStorage.setItemSync(
      LOCAL_STORAGE_KEYS.familySync,
      JSON.stringify(familySync),
    );
  }
  const effectiveSyncStatus: FamilySyncStatus = !supabaseSyncConfig.enabled
    ? 'local_only'
    : transientFamilySyncStatus === 'local_only'
      ? familySync.householdCode
        ? 'synced'
        : 'idle'
      : transientFamilySyncStatus;

  cachedSnapshot = {
    themeMode,
    themeSchedule,
    activeStageId,
    onboardingAccepted,
    childProfile,
    childProfiles,
    dailyLogs: parseDailyLogEntries(rawDailyLogs),
    activeFeedTimer: parseActiveFeedTimer(rawActiveTimer),
    activeSleepStartMs: transientSleepStartMs,
    healthState: parseHealthLogState(rawHealthState),
    pendingSyncCount: parseSyncQueue(rawSyncQueue).length,
    familySync,
    familySyncStatus: effectiveSyncStatus,
    familySyncErrorMx: transientFamilySyncErrorMx,
    cloudSyncConfigured: supabaseSyncConfig.enabled,
    entitlement: parseEntitlement(rawEntitlement),
    snapshotSummary: {
      hasActiveProfile: rawProfile !== null && rawProfile.trim().length > 0,
      onboardingAccepted,
      itemCount: ownedKeys.length,
      keys: ownedKeys,
    },
    statusMessage: transientStatusMessage,
    lastDeletionResult: transientDeletionResult,
  };
  lastSnapshotSignature = signature;
  return cachedSnapshot;
}

export function setStoredEntitlement(state: EntitlementState): void {
  browserStorage.setItemSync(
    LOCAL_STORAGE_KEYS.entitlement,
    JSON.stringify(state),
  );
  notifyLocalStoreChange();
}

export function setStoredThemeMode(mode: ThemeMode): void {
  browserStorage.setItemSync(LOCAL_STORAGE_KEYS.themeMode, mode);
  const currentSchedule = getLocalAppSnapshot().themeSchedule;
  const manualSchedule: ThemeScheduleConfig = {
    ...currentSchedule,
    mode: 'manual',
  };
  browserStorage.setItemSync(
    LOCAL_STORAGE_KEYS.themeSchedule,
    JSON.stringify(manualSchedule),
  );
  const snapshot = getLocalAppSnapshot();
  applyThemeToDocument(mode, snapshot.onboardingAccepted);
  transientStatusMessage =
    mode === 'night_3am'
      ? 'Modo nocturno activado manualmente.'
      : 'Modo Día Calma activado manualmente.';
  notifyLocalStoreChange();
}

export function setStoredThemeSchedule(schedule: ThemeScheduleConfig): void {
  browserStorage.setItemSync(
    LOCAL_STORAGE_KEYS.themeSchedule,
    JSON.stringify(schedule),
  );
  const snapshot = getLocalAppSnapshot();
  applyThemeToDocument(snapshot.themeMode, snapshot.onboardingAccepted);
  transientStatusMessage =
    schedule.mode === 'auto'
      ? `Modo noche automático configurado de ${schedule.nightStartHour}:00 a ${schedule.nightEndHour}:00.`
      : 'Modo de tema manual activado.';
  notifyLocalStoreChange();
}

function saveFamilySyncSession(session: FamilySyncSession): void {
  browserStorage.setItemSync(
    LOCAL_STORAGE_KEYS.familySync,
    JSON.stringify(session),
  );
}

function recordDeletedSyncId(deletedId: string): void {
  const snap = getLocalAppSnapshot();
  const nextIds = Array.from(
    new Set([...snap.familySync.deletedIds, deletedId]),
  ).slice(-500);
  saveFamilySyncSession({
    ...snap.familySync,
    deletedIds: nextIds,
  });
}

function scheduleWebAutoPush(delayMs = 1500): void {
  if (typeof window === 'undefined' || !supabaseSyncConfig.enabled) return;
  const snap = getLocalAppSnapshot();
  if (!snap.familySync.householdCode) return;
  if (webAutoPushTimer !== null) {
    clearTimeout(webAutoPushTimer);
  }
  webAutoPushTimer = setTimeout(() => {
    webAutoPushTimer = null;
    void syncStoredFamilyNow();
  }, delayMs);
}

function recordSyncMutation(
  entityType: 'profile' | 'daily_log' | 'health_log' | 'live_timer',
  entityId: string,
  operation: 'upsert' | 'delete',
): void {
  const currentQueue = parseSyncQueue(
    browserStorage.getItemSync(LOCAL_STORAGE_KEYS.syncQueue),
  );
  const nowIso = new Date().toISOString();
  const nextQueue = enqueueSyncMutation(currentQueue, {
    id: `sync-${Date.now()}-${entityId}`,
    entityType,
    entityId,
    operation,
    updatedAtIso: nowIso,
  });
  browserStorage.setItemSync(
    LOCAL_STORAGE_KEYS.syncQueue,
    JSON.stringify(nextQueue),
  );
  if (operation === 'delete') {
    recordDeletedSyncId(entityId);
  }
  scheduleWebAutoPush(entityType === 'live_timer' ? 300 : 1500);
}

export function saveStoredChildProfile(
  input: Omit<CreateChildProfileInput, 'id'>,
): ChildProfileSummary {
  const snap = getLocalAppSnapshot();
  const existing = snap.childProfile;
  const profile = createChildProfileSummary({
    ...input,
    id: existing?.id ?? 'bebe-local-01',
  });
  const nextList = snap.childProfiles.some((p) => p.id === profile.id)
    ? snap.childProfiles.map((p) => (p.id === profile.id ? profile : p))
    : [...snap.childProfiles, profile];
  browserStorage.setItemSync(
    LOCAL_STORAGE_KEYS.childProfiles,
    JSON.stringify(nextList),
  );
  browserStorage.setItemSync(LOCAL_STORAGE_KEYS.activeChildId, profile.id);
  browserStorage.setItemSync(
    LOCAL_STORAGE_KEYS.childProfile,
    JSON.stringify(profile),
  );
  browserStorage.setItemSync(LOCAL_STORAGE_KEYS.activeStageId, profile.stageId);
  recordSyncMutation('profile', profile.id, 'upsert');
  transientStatusMessage = `Datos de ${profile.nicknameMx} guardados (${profile.stageId}).`;
  notifyLocalStoreChange();
  return profile;
}

export function addStoredChildProfile(
  input: Omit<CreateChildProfileInput, 'id'>,
): ChildProfileSummary {
  const snap = getLocalAppSnapshot();
  const profile = createChildProfileSummary({
    ...input,
    id: `bebe-${Date.now()}`,
  });
  const nextList = [...snap.childProfiles, profile];
  browserStorage.setItemSync(
    LOCAL_STORAGE_KEYS.childProfiles,
    JSON.stringify(nextList),
  );
  browserStorage.setItemSync(LOCAL_STORAGE_KEYS.activeChildId, profile.id);
  browserStorage.setItemSync(
    LOCAL_STORAGE_KEYS.childProfile,
    JSON.stringify(profile),
  );
  browserStorage.setItemSync(LOCAL_STORAGE_KEYS.activeStageId, profile.stageId);
  recordSyncMutation('profile', profile.id, 'upsert');
  transientStatusMessage = `Perfil agregado: ${profile.nicknameMx}.`;
  notifyLocalStoreChange();
  return profile;
}

export function selectStoredChildProfile(id: string): void {
  const snap = getLocalAppSnapshot();
  const found = snap.childProfiles.find((p) => p.id === id);
  if (!found) return;
  browserStorage.setItemSync(LOCAL_STORAGE_KEYS.activeChildId, found.id);
  browserStorage.setItemSync(
    LOCAL_STORAGE_KEYS.childProfile,
    JSON.stringify(found),
  );
  browserStorage.setItemSync(LOCAL_STORAGE_KEYS.activeStageId, found.stageId);
  transientStatusMessage = `Bebé activo: ${found.nicknameMx}.`;
  notifyLocalStoreChange();
}

export function toggleStoredThemeMode(): void {
  const current = getLocalAppSnapshot().themeMode;
  setStoredThemeMode(current === 'night_3am' ? 'day' : 'night_3am');
}

export function setStoredActiveStageId(stageId: StageId): void {
  browserStorage.setItemSync(LOCAL_STORAGE_KEYS.activeStageId, stageId);
  transientStatusMessage = `Etapa seleccionada: ${stageId}.`;
  notifyLocalStoreChange();
}

export async function acceptStoredOnboarding(): Promise<void> {
  await accountLifecycleAdapter.acceptOnboardingDisclaimer(
    new Date().toISOString(),
  );
  transientDeletionResult = null;
  transientStatusMessage =
    'Aviso educativo aceptado. Ya puedes consultar Baby Buddy MX.';
  const current = getLocalAppSnapshot();
  applyThemeToDocument(current.themeMode, true);
  notifyLocalStoreChange();
}

export async function seedStoredDemoData(): Promise<void> {
  await accountLifecycleAdapter.seedDemoLocalData(new Date().toISOString());
  transientDeletionResult = null;
  transientStatusMessage =
    'Datos demo locales cargados (perfil de ejemplo y notas en tu dispositivo).';
  applyThemeToDocument('day', true);
  notifyLocalStoreChange();
}

export async function deleteStoredAccountAndData(
  reason?: string,
): Promise<AccountDeletionResult> {
  const snap = getLocalAppSnapshot();
  if (snap.familySync.householdCode && supabaseSyncConfig.enabled) {
    try {
      await supabaseSyncAdapter.deleteHousehold({
        code: snap.familySync.householdCode,
        deviceId: snap.familySync.deviceId,
      });
    } catch {
      // Proceed with local deletion even if offline.
    }
  }
  const trimmedReason = reason?.trim();
  const result = await accountLifecycleAdapter.deleteAccountAndData({
    confirmedAtIso: new Date().toISOString(),
    reason: trimmedReason && trimmedReason.length > 0 ? trimmedReason : undefined,
  });
  transientDeletionResult = result;
  transientFamilySyncStatus = supabaseSyncConfig.enabled
    ? 'idle'
    : 'local_only';
  transientFamilySyncErrorMx = null;
  transientStatusMessage = `Datos locales eliminados (${result.deletedKeysCount} registros borrados).`;
  applyThemeToDocument('day', false);
  notifyLocalStoreChange();
  return result;
}

export function addStoredDailyLogEntry(entry: DailyLogEntry): void {
  const current = getLocalAppSnapshot().dailyLogs;
  const next = [entry, ...current];
  browserStorage.setItemSync(LOCAL_STORAGE_KEYS.dailyLogs, JSON.stringify(next));
  recordSyncMutation('daily_log', entry.id, 'upsert');
  transientStatusMessage =
    entry.kind === 'feed' ? 'Toma registrada.' : 'Pañal registrado.';
  notifyLocalStoreChange();
}

export function deleteStoredDailyLogEntry(id: string): void {
  const current = getLocalAppSnapshot().dailyLogs;
  const next = current.filter((e) => e.id !== id);
  browserStorage.setItemSync(LOCAL_STORAGE_KEYS.dailyLogs, JSON.stringify(next));
  recordSyncMutation('daily_log', id, 'delete');
  transientStatusMessage = 'Registro eliminado.';
  notifyLocalStoreChange();
}

const WEB_LIVE_TIMERS_META_KEY = `${LOCAL_STORAGE_PREFIX}live_timers_meta`;

interface WebLiveTimersMeta {
  readonly updatedAtIso: string;
  readonly updatedByDevice: string;
  readonly updatedByNameMx: string;
}

function readWebLiveTimersMeta(): WebLiveTimersMeta | null {
  const raw = browserStorage.getItemSync(WEB_LIVE_TIMERS_META_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (
      typeof parsed.updatedAtIso === 'string' &&
      typeof parsed.updatedByDevice === 'string' &&
      typeof parsed.updatedByNameMx === 'string'
    ) {
      return {
        updatedAtIso: parsed.updatedAtIso,
        updatedByDevice: parsed.updatedByDevice,
        updatedByNameMx: parsed.updatedByNameMx,
      };
    }
    return null;
  } catch {
    return null;
  }
}

function touchWebLiveTimersMeta(): void {
  const snap = getLocalAppSnapshot();
  const meta: WebLiveTimersMeta = {
    updatedAtIso: new Date().toISOString(),
    updatedByDevice: snap.familySync.deviceId,
    updatedByNameMx: snap.familySync.caregiverNameMx,
  };
  browserStorage.setItemSync(WEB_LIVE_TIMERS_META_KEY, JSON.stringify(meta));
  recordSyncMutation('live_timer', 'active', 'upsert');
}

export function startStoredFeedTimer(
  side: 'breast_left' | 'breast_right',
): void {
  const timer: ActiveFeedTimer = {
    side,
    startedAtMs: Date.now(),
    accumulatedSec: 0,
    paused: false,
  };
  browserStorage.setItemSync(
    LOCAL_STORAGE_KEYS.activeFeedTimer,
    JSON.stringify(timer),
  );
  touchWebLiveTimersMeta();
  notifyLocalStoreChange();
}

export function togglePauseStoredFeedTimer(): void {
  const current = getLocalAppSnapshot().activeFeedTimer;
  if (!current) return;
  const nowMs = Date.now();
  const next: ActiveFeedTimer = current.paused
    ? { ...current, startedAtMs: nowMs, paused: false }
    : {
        ...current,
        accumulatedSec:
          current.accumulatedSec +
          Math.max(0, Math.floor((nowMs - current.startedAtMs) / 1000)),
        paused: true,
      };
  browserStorage.setItemSync(
    LOCAL_STORAGE_KEYS.activeFeedTimer,
    JSON.stringify(next),
  );
  touchWebLiveTimersMeta();
  notifyLocalStoreChange();
}

export function saveStoredActiveFeedTimer(): void {
  const current = getLocalAppSnapshot().activeFeedTimer;
  if (!current) return;
  const nowMs = Date.now();
  const durationSec = current.paused
    ? current.accumulatedSec
    : current.accumulatedSec +
      Math.max(0, Math.floor((nowMs - current.startedAtMs) / 1000));
  const entry: DailyLogEntry = {
    id: `feed-${nowMs}`,
    kind: 'feed',
    timestampIso: new Date(nowMs).toISOString(),
    feedType: current.side,
    durationSec: Math.max(1, durationSec),
  };
  browserStorage.removeItemSync(LOCAL_STORAGE_KEYS.activeFeedTimer);
  touchWebLiveTimersMeta();
  addStoredDailyLogEntry(entry);
}

export function cancelStoredActiveFeedTimer(): void {
  browserStorage.removeItemSync(LOCAL_STORAGE_KEYS.activeFeedTimer);
  touchWebLiveTimersMeta();
  notifyLocalStoreChange();
}

export function startStoredSleepTimer(offsetMin = 0): void {
  transientSleepStartMs = Date.now() - Math.max(0, offsetMin) * 60_000;
  touchWebLiveTimersMeta();
  notifyLocalStoreChange();
}

export function saveStoredActiveSleepTimer(noteMx?: string): void {
  if (transientSleepStartMs === null) return;
  const now = Date.now();
  const safeSec = Math.max(
    60,
    Math.round((now - transientSleepStartMs) / 1000),
  );
  transientSleepStartMs = null;
  touchWebLiveTimersMeta();
  addStoredDailyLogEntry({
    id: `sleep-${now}`,
    kind: 'sleep',
    timestampIso: new Date(now).toISOString(),
    durationSec: safeSec,
    noteMx: noteMx?.trim() || undefined,
  });
}

export function cancelStoredSleepTimer(): void {
  transientSleepStartMs = null;
  touchWebLiveTimersMeta();
  notifyLocalStoreChange();
}

function saveStoredHealthState(next: HealthLogState, msg: string): void {
  browserStorage.setItemSync(
    LOCAL_STORAGE_KEYS.healthState,
    JSON.stringify(next),
  );
  recordSyncMutation('health_log', 'health_state', 'upsert');
  transientStatusMessage = msg;
  notifyLocalStoreChange();
}

export function addStoredTemperatureLog(entry: TemperatureLogEntry): void {
  const cur = getLocalAppSnapshot().healthState;
  saveStoredHealthState(
    { ...cur, temperatures: [entry, ...cur.temperatures] },
    'Temperatura registrada.',
  );
}

export function deleteStoredTemperatureLog(id: string): void {
  const cur = getLocalAppSnapshot().healthState;
  recordSyncMutation('health_log', id, 'delete');
  saveStoredHealthState(
    { ...cur, temperatures: cur.temperatures.filter((t) => t.id !== id) },
    'Temperatura eliminada.',
  );
}

export function addStoredMedicationLog(entry: MedicationLogEntry): void {
  const cur = getLocalAppSnapshot().healthState;
  saveStoredHealthState(
    { ...cur, medications: [entry, ...cur.medications] },
    'Medicamento registrado.',
  );
}

export function deleteStoredMedicationLog(id: string): void {
  const cur = getLocalAppSnapshot().healthState;
  recordSyncMutation('health_log', id, 'delete');
  saveStoredHealthState(
    { ...cur, medications: cur.medications.filter((m) => m.id !== id) },
    'Medicamento eliminado.',
  );
}

export function addStoredGrowthLog(entry: GrowthLogEntry): void {
  const cur = getLocalAppSnapshot().healthState;
  saveStoredHealthState(
    { ...cur, growth: [entry, ...cur.growth] },
    'Crecimiento registrado.',
  );
}

export function deleteStoredGrowthLog(id: string): void {
  const cur = getLocalAppSnapshot().healthState;
  recordSyncMutation('health_log', id, 'delete');
  saveStoredHealthState(
    { ...cur, growth: cur.growth.filter((g) => g.id !== id) },
    'Registro de crecimiento eliminado.',
  );
}

export function toggleStoredVaccineCompleted(vaccineId: string): void {
  const cur = getLocalAppSnapshot().healthState;
  const exists = cur.completedVaccineIds.includes(vaccineId);
  const nextIds = exists
    ? cur.completedVaccineIds.filter((id) => id !== vaccineId)
    : [...cur.completedVaccineIds, vaccineId];
  saveStoredHealthState(
    { ...cur, completedVaccineIds: nextIds },
    exists ? 'Vacuna desmarcada.' : 'Vacuna marcada como aplicada.',
  );
}

export function toggleStoredMilestoneCompleted(milestoneId: string): void {
  const cur = getLocalAppSnapshot().healthState;
  const currentIds = cur.completedMilestoneIds ?? [];
  const exists = currentIds.includes(milestoneId);
  const nextIds = exists
    ? currentIds.filter((id) => id !== milestoneId)
    : [...currentIds, milestoneId];
  saveStoredHealthState(
    { ...cur, completedMilestoneIds: nextIds },
    exists ? 'Hito desmarcado.' : 'Hito marcado como logrado.',
  );
}

export function exportStoredFamilyBackup(): string {
  const snap = getLocalAppSnapshot();
  return exportFamilyBackupJson({
    exportedAtIso: new Date().toISOString(),
    childProfiles: snap.childProfiles,
    activeChildId: snap.childProfile?.id ?? null,
    dailyLogs: snap.dailyLogs,
    healthState: snap.healthState,
  });
}

export function importStoredFamilyBackup(rawJson: string): {
  readonly ok: boolean;
  readonly messageMx: string;
} {
  const parsed = parseFamilyBackupJson(rawJson);
  if (!parsed) {
    return {
      ok: false,
      messageMx: 'Archivo de respaldo no válido (formato JSON incorrecto).',
    };
  }
  const snap = getLocalAppSnapshot();
  const mergedProfiles = mergeChildProfiles(
    snap.childProfiles,
    parsed.childProfiles,
  );
  const mergedLogs = mergeDailyLogEntries(snap.dailyLogs, parsed.dailyLogs);
  const mergedHealth = mergeHealthLogState(snap.healthState, parsed.healthState);
  const activeProfile =
    snap.childProfile ??
    (parsed.activeChildId
      ? mergedProfiles.find((p) => p.id === parsed.activeChildId)
      : undefined) ??
    mergedProfiles[0] ??
    null;

  browserStorage.setItemSync(
    LOCAL_STORAGE_KEYS.childProfiles,
    JSON.stringify(mergedProfiles),
  );
  if (activeProfile) {
    browserStorage.setItemSync(
      LOCAL_STORAGE_KEYS.activeChildId,
      activeProfile.id,
    );
    browserStorage.setItemSync(
      LOCAL_STORAGE_KEYS.childProfile,
      JSON.stringify(activeProfile),
    );
    browserStorage.setItemSync(
      LOCAL_STORAGE_KEYS.activeStageId,
      activeProfile.stageId,
    );
  }
  browserStorage.setItemSync(
    LOCAL_STORAGE_KEYS.dailyLogs,
    JSON.stringify(mergedLogs),
  );
  browserStorage.setItemSync(
    LOCAL_STORAGE_KEYS.healthState,
    JSON.stringify(mergedHealth),
  );
  transientStatusMessage = `Respaldo fusionado (${mergedLogs.length} registros diarios).`;
  notifyLocalStoreChange();
  return {
    ok: true,
    messageMx: `✓ Respaldo fusionado: ${mergedProfiles.length} perfil(es) y ${mergedLogs.length} registros diarios.`,
  };
}

function buildCurrentWebPayload(): FamilyBackupPayloadV1 {
  const snap = getLocalAppSnapshot();
  const meta = readWebLiveTimersMeta();
  const liveTimers: SyncedLiveTimers = {
    updatedAtIso: meta?.updatedAtIso ?? new Date(0).toISOString(),
    updatedByDevice: meta?.updatedByDevice ?? snap.familySync.deviceId,
    updatedByNameMx: meta?.updatedByNameMx ?? snap.familySync.caregiverNameMx,
    activeFeedTimer: snap.activeFeedTimer,
    activeSleepStartMs: snap.activeSleepStartMs,
  };
  return {
    schemaVersion: 1,
    exportedAtIso: new Date().toISOString(),
    childProfiles: snap.childProfiles,
    activeChildId: snap.childProfile?.id ?? null,
    dailyLogs: snap.dailyLogs,
    healthState: snap.healthState,
    deletedIds: snap.familySync.deletedIds,
    liveTimers,
  };
}

function applyMergedWebPayload(merged: FamilyBackupPayloadV1): void {
  const snap = getLocalAppSnapshot();
  const activeProfile =
    (snap.childProfile?.id
      ? merged.childProfiles.find((p) => p.id === snap.childProfile?.id)
      : undefined) ??
    (merged.activeChildId
      ? merged.childProfiles.find((p) => p.id === merged.activeChildId)
      : undefined) ??
    merged.childProfiles[0] ??
    null;
  browserStorage.setItemSync(
    LOCAL_STORAGE_KEYS.childProfiles,
    JSON.stringify(merged.childProfiles),
  );
  if (activeProfile) {
    browserStorage.setItemSync(
      LOCAL_STORAGE_KEYS.activeChildId,
      activeProfile.id,
    );
    browserStorage.setItemSync(
      LOCAL_STORAGE_KEYS.childProfile,
      JSON.stringify(activeProfile),
    );
    browserStorage.setItemSync(
      LOCAL_STORAGE_KEYS.activeStageId,
      activeProfile.stageId,
    );
  }
  browserStorage.setItemSync(
    LOCAL_STORAGE_KEYS.dailyLogs,
    JSON.stringify(merged.dailyLogs),
  );
  browserStorage.setItemSync(
    LOCAL_STORAGE_KEYS.healthState,
    JSON.stringify(merged.healthState),
  );
  const localMeta = readWebLiveTimersMeta();
  if (
    merged.liveTimers &&
    (!localMeta || merged.liveTimers.updatedAtIso > localMeta.updatedAtIso)
  ) {
    browserStorage.setItemSync(
      WEB_LIVE_TIMERS_META_KEY,
      JSON.stringify({
        updatedAtIso: merged.liveTimers.updatedAtIso,
        updatedByDevice: merged.liveTimers.updatedByDevice,
        updatedByNameMx: merged.liveTimers.updatedByNameMx,
      }),
    );
    if (merged.liveTimers.activeFeedTimer) {
      browserStorage.setItemSync(
        LOCAL_STORAGE_KEYS.activeFeedTimer,
        JSON.stringify(merged.liveTimers.activeFeedTimer),
      );
    } else {
      browserStorage.removeItemSync(LOCAL_STORAGE_KEYS.activeFeedTimer);
    }
    transientSleepStartMs = merged.liveTimers.activeSleepStartMs;
  }
}

export function setStoredCaregiverName(nameMx: string): void {
  const snap = getLocalAppSnapshot();
  saveFamilySyncSession({
    ...snap.familySync,
    caregiverNameMx: nameMx.trim() || 'Mamá',
  });
  notifyLocalStoreChange();
}

export async function syncStoredFamilyNow(): Promise<{
  readonly ok: boolean;
  readonly messageMx: string;
}> {
  const snap = getLocalAppSnapshot();
  if (!snap.familySync.householdCode) {
    return {
      ok: false,
      messageMx: 'Primero crea o únete a un hogar familiar.',
    };
  }
  if (!supabaseSyncConfig.enabled) {
    transientFamilySyncStatus = 'local_only';
    notifyLocalStoreChange();
    return {
      ok: false,
      messageMx:
        'Sincronización en la nube no configurada en este entorno. Tus datos siguen seguros en local.',
    };
  }
  if (webSyncInFlight) {
    return { ok: true, messageMx: 'Sincronización en curso…' };
  }
  webSyncInFlight = true;
  transientFamilySyncStatus = 'syncing';
  transientFamilySyncErrorMx = null;
  notifyLocalStoreChange();
  try {
    const localPayload = buildCurrentWebPayload();
    const remote = await supabaseSyncAdapter.joinHousehold({
      code: snap.familySync.householdCode,
      deviceId: snap.familySync.deviceId,
      caregiverNameMx: snap.familySync.caregiverNameMx,
    });
    const merged = remote.payload
      ? mergeFamilyPayloads(localPayload, remote.payload)
      : localPayload;
    const pushed = await supabaseSyncAdapter.pushHousehold({
      code: snap.familySync.householdCode,
      deviceId: snap.familySync.deviceId,
      caregiverNameMx: snap.familySync.caregiverNameMx,
      payload: merged,
    });
    applyMergedWebPayload(merged);
    saveFamilySyncSession({
      ...snap.familySync,
      pingChannelId: pushed.pingChannelId || snap.familySync.pingChannelId,
      members: pushed.members,
      lastSyncedAtIso: pushed.updatedAtIso || new Date().toISOString(),
      deletedIds: merged.deletedIds
        ? [...merged.deletedIds]
        : snap.familySync.deletedIds,
    });
    browserStorage.setItemSync(LOCAL_STORAGE_KEYS.syncQueue, '[]');
    transientFamilySyncStatus = 'synced';
    notifyLocalStoreChange();
    if (
      merged.liveTimers &&
      merged.liveTimers.updatedByDevice === snap.familySync.deviceId
    ) {
      void supabaseSyncAdapter.notifyHouseholdTimers({
        code: snap.familySync.householdCode,
        deviceId: snap.familySync.deviceId,
        caregiverNameMx: snap.familySync.caregiverNameMx,
        liveTimers: merged.liveTimers,
        babyName: snap.childProfile?.nicknameMx ?? null,
      });
    }
    return { ok: true, messageMx: '✓ Familia sincronizada en la nube.' };
  } catch (err) {
    const msg =
      err instanceof SupabaseSyncError
        ? err.message
        : 'No se pudo sincronizar ahora. Se reintentará al recuperar conexión.';
    transientFamilySyncStatus =
      err instanceof SupabaseSyncError && err.code === 'network'
        ? 'offline'
        : 'error';
    transientFamilySyncErrorMx = msg;
    notifyLocalStoreChange();
    return { ok: false, messageMx: msg };
  } finally {
    webSyncInFlight = false;
  }
}

export async function createStoredFamilyHousehold(): Promise<{
  readonly ok: boolean;
  readonly code?: string;
  readonly messageMx: string;
}> {
  const snap = getLocalAppSnapshot();
  const code = generateHouseholdCode();
  if (!supabaseSyncConfig.enabled) {
    saveFamilySyncSession({
      ...snap.familySync,
      householdCode: code,
      pingChannelId: null,
    });
    transientFamilySyncStatus = 'local_only';
    notifyLocalStoreChange();
    return {
      ok: true,
      code,
      messageMx: `Código ${code} creado en modo local. Agrega las llaves de Supabase para sincronizar en la nube.`,
    };
  }
  transientFamilySyncStatus = 'syncing';
  transientFamilySyncErrorMx = null;
  notifyLocalStoreChange();
  try {
    const res = await supabaseSyncAdapter.createHousehold({
      code,
      deviceId: snap.familySync.deviceId,
      caregiverNameMx: snap.familySync.caregiverNameMx,
      payload: buildCurrentWebPayload(),
    });
    saveFamilySyncSession({
      ...snap.familySync,
      householdCode: res.code,
      pingChannelId: res.pingChannelId,
      members: res.members,
      lastSyncedAtIso: res.updatedAtIso,
    });
    browserStorage.setItemSync(LOCAL_STORAGE_KEYS.syncQueue, '[]');
    transientFamilySyncStatus = 'synced';
    notifyLocalStoreChange();
    return {
      ok: true,
      code: res.code,
      messageMx: `✓ Hogar creado (${res.code}). Compártelo con mamá, papá o cuidadores.`,
    };
  } catch (err) {
    const msg =
      err instanceof SupabaseSyncError
        ? err.message
        : 'No se pudo crear el hogar familiar.';
    transientFamilySyncStatus = 'error';
    transientFamilySyncErrorMx = msg;
    notifyLocalStoreChange();
    return { ok: false, messageMx: msg };
  }
}

export async function joinStoredFamilyHousehold(
  rawCode: string,
): Promise<{ readonly ok: boolean; readonly messageMx: string }> {
  const code = normalizeHouseholdCode(rawCode);
  if (!isValidHouseholdCode(code)) {
    return {
      ok: false,
      messageMx: 'Escribe un código válido de 8 caracteres (ej. ABCD-2345).',
    };
  }
  const snap = getLocalAppSnapshot();
  if (!supabaseSyncConfig.enabled) {
    saveFamilySyncSession({
      ...snap.familySync,
      householdCode: code,
      pingChannelId: null,
    });
    transientFamilySyncStatus = 'local_only';
    notifyLocalStoreChange();
    return {
      ok: true,
      messageMx: `Código ${code} guardado en modo local. Se sincronizará cuando la nube esté configurada.`,
    };
  }
  transientFamilySyncStatus = 'syncing';
  transientFamilySyncErrorMx = null;
  notifyLocalStoreChange();
  try {
    const remote = await supabaseSyncAdapter.joinHousehold({
      code,
      deviceId: snap.familySync.deviceId,
      caregiverNameMx: snap.familySync.caregiverNameMx,
    });
    const localPayload = buildCurrentWebPayload();
    const merged = remote.payload
      ? mergeFamilyPayloads(localPayload, remote.payload)
      : localPayload;
    const pushed = await supabaseSyncAdapter.pushHousehold({
      code: remote.code,
      deviceId: snap.familySync.deviceId,
      caregiverNameMx: snap.familySync.caregiverNameMx,
      payload: merged,
    });
    applyMergedWebPayload(merged);
    saveFamilySyncSession({
      ...snap.familySync,
      householdCode: pushed.code,
      pingChannelId: pushed.pingChannelId,
      members: pushed.members,
      lastSyncedAtIso: pushed.updatedAtIso,
      deletedIds: merged.deletedIds
        ? [...merged.deletedIds]
        : snap.familySync.deletedIds,
    });
    browserStorage.setItemSync(LOCAL_STORAGE_KEYS.syncQueue, '[]');
    transientFamilySyncStatus = 'synced';
    notifyLocalStoreChange();
    return {
      ok: true,
      messageMx: `✓ Conectado al hogar ${pushed.code}. Datos fusionados en tiempo real.`,
    };
  } catch (err) {
    const msg =
      err instanceof SupabaseSyncError
        ? err.message
        : 'No se pudo unir al hogar familiar.';
    transientFamilySyncStatus = 'error';
    transientFamilySyncErrorMx = msg;
    notifyLocalStoreChange();
    return { ok: false, messageMx: msg };
  }
}

export function leaveStoredFamilyHousehold(): void {
  const snap = getLocalAppSnapshot();
  saveFamilySyncSession({
    ...snap.familySync,
    householdCode: null,
    pingChannelId: null,
    members: [],
    lastSyncedAtIso: null,
  });
  transientFamilySyncStatus = supabaseSyncConfig.enabled
    ? 'idle'
    : 'local_only';
  transientFamilySyncErrorMx = null;
  notifyLocalStoreChange();
}

export function subscribeWebFamilyRealtime(params: {
  readonly pingChannelId: string;
  readonly ownDeviceId: string;
}): () => void {
  if (!supabaseSyncConfig.enabled) return () => {};
  const unsub = supabaseSyncAdapter.subscribeToHouseholdPings({
    pingChannelId: params.pingChannelId,
    ownDeviceId: params.ownDeviceId,
    onRemoteUpdate: () => {
      void syncStoredFamilyNow();
    },
  });
  const checkPing = async () => {
    if (document.visibilityState !== 'visible') return;
    const snap = getLocalAppSnapshot();
    if (!snap.familySync.householdCode || !snap.familySync.pingChannelId) {
      return;
    }
    try {
      const ping = await supabaseSyncAdapter.getHouseholdPing(
        snap.familySync.pingChannelId,
      );
      if (!ping || ping.updatedByDevice === snap.familySync.deviceId) return;
      const pingMs = Date.parse(ping.updatedAtIso);
      if (!Number.isFinite(pingMs)) return;
      const lastSynced = snap.familySync.lastSyncedAtIso;
      const lastSyncedMs = lastSynced ? Date.parse(lastSynced) : Number.NaN;
      if (!lastSynced || !Number.isFinite(lastSyncedMs) || pingMs > lastSyncedMs) {
        await syncStoredFamilyNow();
      }
    } catch {
      // WebSocket remains primary; transient ping failures retry on next tick.
    }
  };
  const handleVisibility = () => {
    if (document.visibilityState === 'visible') {
      void checkPing();
    }
  };
  document.addEventListener('visibilitychange', handleVisibility);
  void checkPing();
  const pingFallback = window.setInterval(() => {
    void checkPing();
  }, 3000);
  return () => {
    unsub();
    window.clearInterval(pingFallback);
    document.removeEventListener('visibilitychange', handleVisibility);
  };
}
