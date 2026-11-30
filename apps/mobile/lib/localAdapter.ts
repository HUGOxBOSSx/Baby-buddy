import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  DEFAULT_APP_PREFERENCES,
  DEFAULT_THEME_SCHEDULE,
  ETHICAL_GUARDRAILS,
  LOCAL_STORAGE_KEYS,
  LOCAL_STORAGE_PREFIX,
  LocalAccountLifecycleAdapter,
  OfflineDeploymentInfoStub,
  OfflineGeminiAssistantStub,
  OfflineSupabasePortStub,
  SupabaseCloudSyncAdapter,
  assertEthicalComplianceConfig,
  computeTimerElapsedSec,
  createChildProfileSummary,
  enqueueSyncMutation,
  generateDeviceId,
  isStageId,
  isValidHour,
  loadOfflineEnvConfig,
  loadSupabaseSyncConfig,
  mergeFamilyPayloads,
  parseActiveFeedTimer,
  parseDailyLogEntries,
  parseEntitlement,
  parseFamilySyncSession,
  parseHealthLogState,
  parseSyncQueue,
  resolveLiveChildProfile,
  type ActiveFeedTimer,
  type ChildProfileSummary,
  type CreateChildProfileInput,
  type DailyLogEntry,
  type EntitlementState,
  type FamilyBackupPayloadV1,
  type FamilySyncSession,
  type HealthLogState,
  type KeyValueStoragePort,
  type SelectedLayersInput,
  type StageId,
  type SyncQueueItem,
  type SyncedLiveTimers,
  type ThemeMode,
  type ThemeScheduleConfig,
} from '@baby-buddy/core';

/**
 * Expo Go incluye AsyncStorage en Android, iOS y web. A diferencia del
 * adaptador web anterior, este almacenamiento persiste al cerrar y reabrir la
 * aplicación nativa.
 */
export class PersistedAppStorageAdapter implements KeyValueStoragePort {
  async getItem(key: string): Promise<string | null> {
    return AsyncStorage.getItem(key);
  }

  async setItem(key: string, value: string): Promise<void> {
    await AsyncStorage.setItem(key, value);
  }

  async removeItem(key: string): Promise<void> {
    await AsyncStorage.removeItem(key);
  }

  async keys(): Promise<string[]> {
    const allKeys = await AsyncStorage.getAllKeys();
    return [...allKeys];
  }
}

export function createMobileStorage(): KeyValueStoragePort {
  return new PersistedAppStorageAdapter();
}

export const mobileStorage: KeyValueStoragePort = createMobileStorage();

export const accountLifecycleAdapter = new LocalAccountLifecycleAdapter(
  mobileStorage,
);

export async function loadPersistedThemeMode(): Promise<ThemeMode> {
  const raw = await mobileStorage.getItem(LOCAL_STORAGE_KEYS.themeMode);
  return raw === 'night_3am' ? 'night_3am' : DEFAULT_APP_PREFERENCES.themeMode;
}

export async function savePersistedThemeMode(mode: ThemeMode): Promise<void> {
  await mobileStorage.setItem(LOCAL_STORAGE_KEYS.themeMode, mode);
}

export async function loadPersistedThemeSchedule(): Promise<ThemeScheduleConfig> {
  const raw = await mobileStorage.getItem(LOCAL_STORAGE_KEYS.themeSchedule);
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

export async function savePersistedThemeSchedule(
  schedule: ThemeScheduleConfig,
): Promise<void> {
  await mobileStorage.setItem(
    LOCAL_STORAGE_KEYS.themeSchedule,
    JSON.stringify(schedule),
  );
}

function parseProfileObject(parsed: unknown): ChildProfileSummary | null {
  if (
    typeof parsed === 'object' &&
    parsed !== null &&
    'id' in parsed &&
    'nicknameMx' in parsed &&
    'ageMonths' in parsed &&
    'stageId' in parsed &&
    typeof parsed.id === 'string' &&
    typeof parsed.nicknameMx === 'string' &&
    typeof parsed.ageMonths === 'number' &&
    typeof parsed.stageId === 'string' &&
    isStageId(parsed.stageId)
  ) {
    return resolveLiveChildProfile(parsed as ChildProfileSummary);
  }
  return null;
}

export async function loadPersistedChildProfiles(): Promise<{
  readonly profiles: readonly ChildProfileSummary[];
  readonly activeId: string | null;
}> {
  const [rawList, rawSingle, activeId] = await Promise.all([
    mobileStorage.getItem(LOCAL_STORAGE_KEYS.childProfiles),
    mobileStorage.getItem(LOCAL_STORAGE_KEYS.childProfile),
    mobileStorage.getItem(LOCAL_STORAGE_KEYS.activeChildId),
  ]);
  let profiles: ChildProfileSummary[] = [];
  if (rawList && rawList.trim().length > 0) {
    try {
      const parsed: unknown = JSON.parse(rawList);
      if (Array.isArray(parsed)) {
        profiles = parsed
          .map(parseProfileObject)
          .filter((p): p is ChildProfileSummary => p !== null);
      }
    } catch {
      profiles = [];
    }
  }
  if (profiles.length === 0 && rawSingle && rawSingle.trim().length > 0) {
    try {
      const single = parseProfileObject(JSON.parse(rawSingle));
      if (single) {
        profiles = [single];
      }
    } catch {
      // ignore
    }
  }
  return { profiles, activeId };
}

export async function savePersistedChildProfiles(
  profiles: readonly ChildProfileSummary[],
  activeProfile: ChildProfileSummary | null,
): Promise<void> {
  await mobileStorage.setItem(
    LOCAL_STORAGE_KEYS.childProfiles,
    JSON.stringify(profiles),
  );
  if (activeProfile) {
    await mobileStorage.setItem(
      LOCAL_STORAGE_KEYS.activeChildId,
      activeProfile.id,
    );
    await mobileStorage.setItem(
      LOCAL_STORAGE_KEYS.childProfile,
      JSON.stringify(activeProfile),
    );
    await mobileStorage.setItem(
      LOCAL_STORAGE_KEYS.activeStageId,
      activeProfile.stageId,
    );
  }
}

export async function savePersistedChildProfile(
  input: Omit<CreateChildProfileInput, 'id'>,
  existingId?: string,
): Promise<ChildProfileSummary> {
  const profile = createChildProfileSummary({
    ...input,
    id: existingId ?? 'bebe-local-01',
  });
  await mobileStorage.setItem(
    LOCAL_STORAGE_KEYS.childProfile,
    JSON.stringify(profile),
  );
  await mobileStorage.setItem(LOCAL_STORAGE_KEYS.activeStageId, profile.stageId);
  return profile;
}

export async function loadPersistedStageId(): Promise<StageId> {
  const raw = await mobileStorage.getItem(LOCAL_STORAGE_KEYS.activeStageId);
  if (raw !== null && isStageId(raw)) {
    return raw;
  }
  return DEFAULT_APP_PREFERENCES.activeStageId;
}

export async function savePersistedStageId(stageId: StageId): Promise<void> {
  await mobileStorage.setItem(LOCAL_STORAGE_KEYS.activeStageId, stageId);
}

export async function loadPersistedChildProfile(): Promise<ChildProfileSummary | null> {
  const raw = await mobileStorage.getItem(LOCAL_STORAGE_KEYS.childProfile);
  if (raw === null || raw.trim().length === 0) {
    return null;
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      'id' in parsed &&
      'nicknameMx' in parsed &&
      'ageMonths' in parsed &&
      'stageId' in parsed &&
      typeof parsed.id === 'string' &&
      typeof parsed.nicknameMx === 'string' &&
      typeof parsed.ageMonths === 'number' &&
      typeof parsed.stageId === 'string' &&
      isStageId(parsed.stageId)
    ) {
      return resolveLiveChildProfile(parsed as ChildProfileSummary);
    }
    return null;
  } catch {
    return null;
  }
}

export const offlineEnvConfig = loadOfflineEnvConfig();
export const offlineSupabaseStub = new OfflineSupabasePortStub();
export const offlineGeminiStub = new OfflineGeminiAssistantStub();
export const offlineDeploymentStub = new OfflineDeploymentInfoStub();

export const offlineServiceStubs = {
  supabase: offlineSupabaseStub,
  gemini: offlineGeminiStub,
  vercel: offlineDeploymentStub,
} as const;

export async function loadPersistedDailyLogs(): Promise<
  readonly DailyLogEntry[]
> {
  const raw = await mobileStorage.getItem(LOCAL_STORAGE_KEYS.dailyLogs);
  return parseDailyLogEntries(raw);
}

export async function savePersistedDailyLogs(
  entries: readonly DailyLogEntry[],
): Promise<void> {
  await mobileStorage.setItem(
    LOCAL_STORAGE_KEYS.dailyLogs,
    JSON.stringify(entries),
  );
}

export async function loadPersistedActiveFeedTimer(): Promise<ActiveFeedTimer | null> {
  const raw = await mobileStorage.getItem(LOCAL_STORAGE_KEYS.activeFeedTimer);
  return parseActiveFeedTimer(raw);
}

export async function savePersistedActiveFeedTimer(
  timer: ActiveFeedTimer | null,
): Promise<void> {
  if (timer === null) {
    await mobileStorage.removeItem(LOCAL_STORAGE_KEYS.activeFeedTimer);
    return;
  }
  await mobileStorage.setItem(
    LOCAL_STORAGE_KEYS.activeFeedTimer,
    JSON.stringify(timer),
  );
}

export async function loadPersistedHealthState(): Promise<HealthLogState> {
  const raw = await mobileStorage.getItem(LOCAL_STORAGE_KEYS.healthState);
  return parseHealthLogState(raw);
}

export async function savePersistedHealthState(
  state: HealthLogState,
): Promise<void> {
  await mobileStorage.setItem(
    LOCAL_STORAGE_KEYS.healthState,
    JSON.stringify(state),
  );
}

export async function loadPersistedSyncQueue(): Promise<
  readonly SyncQueueItem[]
> {
  const raw = await mobileStorage.getItem(LOCAL_STORAGE_KEYS.syncQueue);
  return parseSyncQueue(raw);
}

export async function savePersistedSyncQueue(
  queue: readonly SyncQueueItem[],
): Promise<void> {
  await mobileStorage.setItem(
    LOCAL_STORAGE_KEYS.syncQueue,
    JSON.stringify(queue),
  );
}

export async function enqueuePersistedLiveTimerActionSync(): Promise<void> {
  const queue = await loadPersistedSyncQueue();
  const next = enqueueSyncMutation(queue, {
    id: `sync-live-action-${Date.now()}`,
    entityType: 'live_timer',
    entityId: 'active',
    operation: 'upsert',
    updatedAtIso: new Date().toISOString(),
  });
  await savePersistedSyncQueue(next);
}

export function verifyEthicalCompliance(): void {
  assertEthicalComplianceConfig(ETHICAL_GUARDRAILS);
}

const ACTIVE_SLEEP_KEY = `${LOCAL_STORAGE_PREFIX}active_sleep_start_ms`;
const ENTITLEMENT_KEY = LOCAL_STORAGE_KEYS.entitlement;

export async function loadPersistedEntitlement(): Promise<EntitlementState> {
  const raw = await mobileStorage.getItem(ENTITLEMENT_KEY);
  return parseEntitlement(raw);
}

export async function savePersistedEntitlement(
  state: EntitlementState,
): Promise<void> {
  await mobileStorage.setItem(ENTITLEMENT_KEY, JSON.stringify(state));
}

export async function loadPersistedActiveSleepStartMs(): Promise<number | null> {
  const raw = await mobileStorage.getItem(ACTIVE_SLEEP_KEY);
  if (!raw) return null;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export async function savePersistedActiveSleepStartMs(
  startMs: number | null,
): Promise<void> {
  if (startMs === null) {
    await mobileStorage.removeItem(ACTIVE_SLEEP_KEY);
    return;
  }
  await mobileStorage.setItem(ACTIVE_SLEEP_KEY, String(startMs));
}

export async function pauseOrResumePersistedFeedTimer(): Promise<ActiveFeedTimer | null> {
  const timer = await loadPersistedActiveFeedTimer();
  if (!timer) return null;
  const now = Date.now();
  const next: ActiveFeedTimer = timer.paused
    ? {
        ...timer,
        startedAtMs: now,
        paused: false,
      }
    : {
        ...timer,
        accumulatedSec: computeTimerElapsedSec(timer, now),
        paused: true,
      };
  await savePersistedActiveFeedTimer(next);
  return next;
}

export async function savePersistedFeedTimerEntry(): Promise<void> {
  const timer = await loadPersistedActiveFeedTimer();
  if (!timer) return;
  const now = Date.now();
  const durationSec = Math.max(60, computeTimerElapsedSec(timer, now));
  const current = await loadPersistedDailyLogs();
  const entryId = `feed-${timer.startedAtMs}`;
  if (!current.some((e) => e.id === entryId)) {
    const entry: DailyLogEntry = {
      id: entryId,
      kind: 'feed',
      timestampIso: new Date(now).toISOString(),
      feedType: timer.side,
      durationSec,
    };
    await savePersistedDailyLogs([entry, ...current]);
  }
  await savePersistedActiveFeedTimer(null);
}

async function recordPersistedDeletedId(deletedId: string): Promise<void> {
  const session = await loadPersistedFamilySync();
  if (session.deletedIds.includes(deletedId)) return;
  await savePersistedFamilySync({
    ...session,
    deletedIds: [...session.deletedIds, deletedId].slice(-500),
  });
}

export async function cancelPersistedFeedTimer(): Promise<void> {
  const timer = await loadPersistedActiveFeedTimer();
  if (timer) {
    await recordPersistedDeletedId(`feed-${timer.startedAtMs}`);
  }
  await savePersistedActiveFeedTimer(null);
}

export async function savePersistedSleepTimerEntry(): Promise<void> {
  const startMs = await loadPersistedActiveSleepStartMs();
  if (startMs === null) return;
  const now = Date.now();
  const durationSec = Math.max(
    60,
    Math.floor((now - startMs) / 1000),
  );
  const current = await loadPersistedDailyLogs();
  const entryId = `sleep-${startMs}`;
  if (!current.some((e) => e.id === entryId)) {
    const entry: DailyLogEntry = {
      id: entryId,
      kind: 'sleep',
      timestampIso: new Date(now).toISOString(),
      durationSec,
    };
    await savePersistedDailyLogs([entry, ...current]);
  }
  await savePersistedActiveSleepStartMs(null);
}

export async function cancelPersistedSleepTimer(): Promise<void> {
  const startMs = await loadPersistedActiveSleepStartMs();
  if (startMs !== null) {
    await recordPersistedDeletedId(`sleep-${startMs}`);
  }
  await savePersistedActiveSleepStartMs(null);
}

export const supabaseSyncConfig = loadSupabaseSyncConfig({
  EXPO_PUBLIC_SUPABASE_URL: process.env.EXPO_PUBLIC_SUPABASE_URL,
  EXPO_PUBLIC_SUPABASE_ANON_KEY: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
  NEXT_PUBLIC_APP_MODE: process.env.NEXT_PUBLIC_APP_MODE,
});

export const supabaseSyncAdapter = new SupabaseCloudSyncAdapter(
  supabaseSyncConfig,
);

export function createDefaultFamilySyncSession(): FamilySyncSession {
  return {
    householdCode: null,
    pingChannelId: null,
    deviceId: generateDeviceId(),
    caregiverNameMx: 'Mamá',
    lastSyncedAtIso: null,
    members: [],
    deletedIds: [],
  };
}

export async function loadPersistedFamilySync(): Promise<FamilySyncSession> {
  const raw = await mobileStorage.getItem(LOCAL_STORAGE_KEYS.familySync);
  const parsed = parseFamilySyncSession(raw);
  if (parsed) return parsed;
  const fresh = createDefaultFamilySyncSession();
  await savePersistedFamilySync(fresh);
  return fresh;
}

export async function savePersistedFamilySync(
  session: FamilySyncSession,
): Promise<void> {
  await mobileStorage.setItem(
    LOCAL_STORAGE_KEYS.familySync,
    JSON.stringify(session),
  );
}

export interface LiveTimersMeta {
  readonly updatedAtIso: string;
  readonly updatedByDevice: string;
  readonly updatedByNameMx: string;
}

const LIVE_TIMERS_META_KEY = `${LOCAL_STORAGE_PREFIX}live_timers_meta`;

export async function loadPersistedLiveTimersMeta(): Promise<LiveTimersMeta | null> {
  const raw = await mobileStorage.getItem(LIVE_TIMERS_META_KEY);
  if (!raw || raw.trim().length === 0) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const obj = parsed as Record<string, unknown>;
    if (
      typeof obj.updatedAtIso === 'string' &&
      typeof obj.updatedByDevice === 'string' &&
      typeof obj.updatedByNameMx === 'string'
    ) {
      return {
        updatedAtIso: obj.updatedAtIso,
        updatedByDevice: obj.updatedByDevice,
        updatedByNameMx: obj.updatedByNameMx,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export async function savePersistedLiveTimersMeta(
  meta: LiveTimersMeta,
): Promise<void> {
  await mobileStorage.setItem(LIVE_TIMERS_META_KEY, JSON.stringify(meta));
}

const CLOTHING_LAYERS_KEY = `${LOCAL_STORAGE_PREFIX}clothing_layers`;

export async function loadPersistedClothingLayers(): Promise<SelectedLayersInput | null> {
  const raw = await mobileStorage.getItem(CLOTHING_LAYERS_KEY);
  if (!raw || raw.trim().length === 0) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const obj = parsed as Record<string, unknown>;
    if (
      Array.isArray(obj.base) &&
      Array.isArray(obj.mid) &&
      Array.isArray(obj.outer)
    ) {
      return parsed as SelectedLayersInput;
    }
    return null;
  } catch {
    return null;
  }
}

export async function savePersistedClothingLayers(
  layers: SelectedLayersInput | null,
): Promise<void> {
  if (!layers) {
    await mobileStorage.removeItem(CLOTHING_LAYERS_KEY);
    return;
  }
  await mobileStorage.setItem(CLOTHING_LAYERS_KEY, JSON.stringify(layers));
}

export async function pushPersistedHouseholdStateFromBackground(opts?: {
  readonly notifyTimers?: boolean;
}): Promise<boolean> {
  if (!supabaseSyncConfig.enabled) return false;
  try {
    const [
      session,
      multi,
      singleProfile,
      dailyLogs,
      healthState,
      activeFeedTimer,
      activeSleepStartMs,
      liveMeta,
    ] = await Promise.all([
      loadPersistedFamilySync(),
      loadPersistedChildProfiles(),
      loadPersistedChildProfile(),
      loadPersistedDailyLogs(),
      loadPersistedHealthState(),
      loadPersistedActiveFeedTimer(),
      loadPersistedActiveSleepStartMs(),
      loadPersistedLiveTimersMeta(),
    ]);
    if (!session.householdCode) return false;

    const childProfiles =
      multi.profiles.length > 0
        ? multi.profiles
        : singleProfile
          ? [singleProfile]
          : [];
    const activeChildId =
      multi.activeId ?? singleProfile?.id ?? childProfiles[0]?.id ?? null;
    const activeChild =
      childProfiles.find((p) => p.id === activeChildId) ?? childProfiles[0] ?? null;

    const liveTimers: SyncedLiveTimers = {
      updatedAtIso: liveMeta?.updatedAtIso ?? new Date().toISOString(),
      updatedByDevice: liveMeta?.updatedByDevice ?? session.deviceId,
      updatedByNameMx: liveMeta?.updatedByNameMx ?? session.caregiverNameMx,
      activeFeedTimer,
      activeSleepStartMs,
    };

    const localPayload: FamilyBackupPayloadV1 = {
      schemaVersion: 1,
      exportedAtIso: new Date().toISOString(),
      childProfiles,
      activeChildId,
      dailyLogs,
      healthState,
      deletedIds: session.deletedIds,
      ...(session.checklistUpdates
        ? { checklistUpdates: session.checklistUpdates }
        : {}),
      liveTimers,
    };

    const remote = await supabaseSyncAdapter.joinHousehold({
      code: session.householdCode,
      deviceId: session.deviceId,
      caregiverNameMx: session.caregiverNameMx,
    });
    const merged = remote.payload
      ? mergeFamilyPayloads(localPayload, remote.payload)
      : localPayload;
    const pushed = await supabaseSyncAdapter.pushHousehold({
      code: session.householdCode,
      deviceId: session.deviceId,
      caregiverNameMx: session.caregiverNameMx,
      payload: merged,
    });

    const nextActive =
      (activeChildId
        ? merged.childProfiles.find((p) => p.id === activeChildId)
        : undefined) ??
      merged.childProfiles[0] ??
      null;
    await Promise.all([
      savePersistedChildProfiles(merged.childProfiles, nextActive),
      savePersistedDailyLogs(merged.dailyLogs),
      savePersistedHealthState(merged.healthState),
      savePersistedFamilySync({
        ...session,
        pingChannelId: pushed.pingChannelId || session.pingChannelId,
        members: pushed.members,
        lastSyncedAtIso: pushed.updatedAtIso,
        deletedIds: merged.deletedIds ? [...merged.deletedIds] : session.deletedIds,
        checklistUpdates: merged.checklistUpdates ?? session.checklistUpdates,
      }),
    ]);

    if (opts?.notifyTimers && merged.liveTimers) {
      await supabaseSyncAdapter.notifyHouseholdTimers({
        code: session.householdCode,
        deviceId: session.deviceId,
        caregiverNameMx: session.caregiverNameMx,
        liveTimers: merged.liveTimers,
        babyName: activeChild?.nicknameMx ?? null,
      });
    }
    await savePersistedSyncQueue([]);
    return true;
  } catch (err) {
    console.warn('[localAdapter] background household push failed', err);
    return false;
  }
}
