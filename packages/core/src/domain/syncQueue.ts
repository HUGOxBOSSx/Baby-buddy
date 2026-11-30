import {
  parseActiveFeedTimer,
  parseDailyLogEntries,
  type ActiveFeedTimer,
  type DailyLogEntry,
} from './dailyLog';
import {
  EMPTY_HEALTH_LOG_STATE,
  parseHealthLogState,
  type HealthLogState,
} from './healthLog';
import type { ChildProfileSummary } from './profile';

export type SyncEntityType = 'profile' | 'daily_log' | 'health_log' | 'live_timer';
export type SyncOperation = 'upsert' | 'delete';

export interface SyncedLiveTimers {
  readonly updatedAtIso: string;
  readonly updatedByDevice: string;
  readonly updatedByNameMx: string;
  readonly activeFeedTimer: ActiveFeedTimer | null;
  readonly activeSleepStartMs: number | null;
}

export interface SyncQueueItem {
  readonly id: string;
  readonly entityType: SyncEntityType;
  readonly entityId: string;
  readonly operation: SyncOperation;
  readonly updatedAtIso: string;
}

export interface ChecklistToggleRecord {
  readonly checked: boolean;
  readonly updatedAtIso: string;
}

export interface FamilyBackupPayloadV1 {
  readonly schemaVersion: 1;
  readonly exportedAtIso: string;
  readonly childProfiles: readonly ChildProfileSummary[];
  readonly activeChildId: string | null;
  readonly dailyLogs: readonly DailyLogEntry[];
  readonly healthState: HealthLogState;
  readonly deletedIds?: readonly string[];
  readonly checklistUpdates?: Readonly<Record<string, ChecklistToggleRecord>>;
  readonly liveTimers?: SyncedLiveTimers;
}

export function enqueueSyncMutation(
  queue: readonly SyncQueueItem[],
  item: SyncQueueItem,
): readonly SyncQueueItem[] {
  const filtered = queue.filter(
    (q) => !(q.entityType === item.entityType && q.entityId === item.entityId),
  );
  return [item, ...filtered];
}

export function parseSyncQueue(raw: string | null): readonly SyncQueueItem[] {
  if (!raw || raw.trim().length === 0) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is SyncQueueItem => {
      if (typeof item !== 'object' || item === null) return false;
      const obj = item as Record<string, unknown>;
      return (
        typeof obj.id === 'string' &&
        (obj.entityType === 'profile' ||
          obj.entityType === 'daily_log' ||
          obj.entityType === 'health_log' ||
          obj.entityType === 'live_timer') &&
        typeof obj.entityId === 'string' &&
        (obj.operation === 'upsert' || obj.operation === 'delete') &&
        typeof obj.updatedAtIso === 'string'
      );
    });
  } catch {
    return [];
  }
}

export function mergeDailyLogEntries(
  local: readonly DailyLogEntry[],
  incoming: readonly DailyLogEntry[],
): readonly DailyLogEntry[] {
  const byId = new Map<string, DailyLogEntry>();
  for (const item of local) {
    byId.set(item.id, item);
  }
  for (const item of incoming) {
    if (!byId.has(item.id)) {
      byId.set(item.id, item);
    }
  }
  return Array.from(byId.values()).sort(
    (a, b) =>
      new Date(b.timestampIso).getTime() - new Date(a.timestampIso).getTime(),
  );
}

function mergeByIdDesc<T extends { readonly id: string; readonly timestampIso: string }>(
  local: readonly T[],
  incoming: readonly T[],
): readonly T[] {
  const byId = new Map<string, T>();
  for (const item of local) {
    byId.set(item.id, item);
  }
  for (const item of incoming) {
    if (!byId.has(item.id)) {
      byId.set(item.id, item);
    }
  }
  return Array.from(byId.values()).sort(
    (a, b) =>
      new Date(b.timestampIso).getTime() - new Date(a.timestampIso).getTime(),
  );
}

export function mergeHealthLogState(
  local: HealthLogState,
  incoming: HealthLogState,
): HealthLogState {
  const vaccines = Array.from(
    new Set([...local.completedVaccineIds, ...incoming.completedVaccineIds]),
  );
  const milestones = Array.from(
    new Set([
      ...(local.completedMilestoneIds ?? []),
      ...(incoming.completedMilestoneIds ?? []),
    ]),
  );
  return {
    temperatures: mergeByIdDesc(local.temperatures, incoming.temperatures),
    medications: mergeByIdDesc(local.medications, incoming.medications),
    growth: mergeByIdDesc(local.growth, incoming.growth),
    completedVaccineIds: vaccines,
    completedMilestoneIds: milestones,
  };
}

export function mergeChildProfiles(
  local: readonly ChildProfileSummary[],
  incoming: readonly ChildProfileSummary[],
): readonly ChildProfileSummary[] {
  const byId = new Map<string, ChildProfileSummary>();
  for (const p of local) {
    byId.set(p.id, p);
  }
  for (const p of incoming) {
    const existing = byId.get(p.id);
    if (!existing || p.updatedAtIso > existing.updatedAtIso) {
      byId.set(p.id, p);
    }
  }
  return Array.from(byId.values());
}

export function exportFamilyBackupJson(
  input: Omit<FamilyBackupPayloadV1, 'schemaVersion'>,
): string {
  const payload: FamilyBackupPayloadV1 = {
    schemaVersion: 1,
    ...input,
  };
  return JSON.stringify(payload, null, 2);
}

function parseChecklistUpdates(
  raw: unknown,
): Record<string, ChecklistToggleRecord> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: Record<string, ChecklistToggleRecord> = {};
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!val || typeof val !== 'object') continue;
    const rec = val as Record<string, unknown>;
    if (
      typeof rec.checked === 'boolean' &&
      typeof rec.updatedAtIso === 'string' &&
      rec.updatedAtIso.trim().length > 0
    ) {
      out[key] = { checked: rec.checked, updatedAtIso: rec.updatedAtIso };
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function mergeChecklistUpdates(
  local?: Readonly<Record<string, ChecklistToggleRecord>>,
  incoming?: Readonly<Record<string, ChecklistToggleRecord>>,
): Record<string, ChecklistToggleRecord> | undefined {
  const out: Record<string, ChecklistToggleRecord> = {};
  for (const source of [local, incoming]) {
    if (!source) continue;
    for (const [key, rec] of Object.entries(source)) {
      const existing = out[key];
      if (!existing || rec.updatedAtIso > existing.updatedAtIso) {
        out[key] = rec;
      }
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

export function parseFamilyBackupJson(
  raw: string,
): FamilyBackupPayloadV1 | null {
  if (!raw || raw.trim().length === 0) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const obj = parsed as Record<string, unknown>;
    if (obj.schemaVersion !== 1 || typeof obj.exportedAtIso !== 'string') {
      return null;
    }
    const childProfiles = Array.isArray(obj.childProfiles)
      ? obj.childProfiles.filter(
          (p): p is ChildProfileSummary =>
            typeof p === 'object' &&
            p !== null &&
            typeof (p as Record<string, unknown>).id === 'string' &&
            typeof (p as Record<string, unknown>).nicknameMx === 'string' &&
            typeof (p as Record<string, unknown>).ageMonths === 'number' &&
            typeof (p as Record<string, unknown>).stageId === 'string',
        )
      : [];
    const activeChildId =
      typeof obj.activeChildId === 'string' ? obj.activeChildId : null;
    const dailyLogs = parseDailyLogEntries(
      Array.isArray(obj.dailyLogs) ? JSON.stringify(obj.dailyLogs) : null,
    );
    const healthState =
      typeof obj.healthState === 'object' && obj.healthState !== null
        ? parseHealthLogState(JSON.stringify(obj.healthState))
        : EMPTY_HEALTH_LOG_STATE;
    const deletedIds = Array.isArray(obj.deletedIds)
      ? obj.deletedIds.filter((id): id is string => typeof id === 'string')
      : undefined;
    const checklistUpdates = parseChecklistUpdates(obj.checklistUpdates);

    let liveTimers: SyncedLiveTimers | undefined;
    if (typeof obj.liveTimers === 'object' && obj.liveTimers !== null) {
      const lt = obj.liveTimers as Record<string, unknown>;
      if (
        typeof lt.updatedAtIso === 'string' &&
        typeof lt.updatedByDevice === 'string' &&
        typeof lt.updatedByNameMx === 'string'
      ) {
        const parsedFeed =
          lt.activeFeedTimer && typeof lt.activeFeedTimer === 'object'
            ? parseActiveFeedTimer(JSON.stringify(lt.activeFeedTimer))
            : null;
        const parsedSleep =
          typeof lt.activeSleepStartMs === 'number' &&
          Number.isFinite(lt.activeSleepStartMs)
            ? lt.activeSleepStartMs
            : null;
        liveTimers = {
          updatedAtIso: lt.updatedAtIso,
          updatedByDevice: lt.updatedByDevice,
          updatedByNameMx: lt.updatedByNameMx,
          activeFeedTimer: parsedFeed,
          activeSleepStartMs: parsedSleep,
        };
      }
    }

    return {
      schemaVersion: 1,
      exportedAtIso: obj.exportedAtIso,
      childProfiles,
      activeChildId,
      dailyLogs,
      healthState,
      ...(deletedIds && deletedIds.length > 0 ? { deletedIds } : {}),
      ...(checklistUpdates ? { checklistUpdates } : {}),
      ...(liveTimers ? { liveTimers } : {}),
    };
  } catch {
    return null;
  }
}

export function mergeFamilyPayloads(
  local: FamilyBackupPayloadV1,
  incoming: FamilyBackupPayloadV1,
): FamilyBackupPayloadV1 {
  const deletedSet = new Set<string>([
    ...(local.deletedIds ?? []),
    ...(incoming.deletedIds ?? []),
  ]);

  const mergedProfiles = mergeChildProfiles(
    local.childProfiles,
    incoming.childProfiles,
  );
  const mergedLogs = mergeDailyLogEntries(
    local.dailyLogs,
    incoming.dailyLogs,
  ).filter((entry) => !deletedSet.has(entry.id));

  const mergedHealthRaw = mergeHealthLogState(
    local.healthState,
    incoming.healthState,
  );
  const mergedChecklistUpdates = mergeChecklistUpdates(
    local.checklistUpdates,
    incoming.checklistUpdates,
  );

  const vaccineSet = new Set(mergedHealthRaw.completedVaccineIds);
  const milestoneSet = new Set(mergedHealthRaw.completedMilestoneIds ?? []);
  if (mergedChecklistUpdates) {
    for (const [key, rec] of Object.entries(mergedChecklistUpdates)) {
      if (key.startsWith('vac:')) {
        const id = key.slice(4);
        if (rec.checked) vaccineSet.add(id);
        else vaccineSet.delete(id);
      } else if (key.startsWith('ms:')) {
        const id = key.slice(3);
        if (rec.checked) milestoneSet.add(id);
        else milestoneSet.delete(id);
      }
    }
  }

  const mergedHealth: HealthLogState = {
    temperatures: mergedHealthRaw.temperatures.filter(
      (t) => !deletedSet.has(t.id),
    ),
    medications: mergedHealthRaw.medications.filter(
      (m) => !deletedSet.has(m.id),
    ),
    growth: mergedHealthRaw.growth.filter((g) => !deletedSet.has(g.id)),
    completedVaccineIds: Array.from(vaccineSet),
    completedMilestoneIds: Array.from(milestoneSet),
  };

  const candidateActiveId = local.activeChildId ?? incoming.activeChildId;
  const activeChildId =
    candidateActiveId && mergedProfiles.some((p) => p.id === candidateActiveId)
      ? candidateActiveId
      : (mergedProfiles[0]?.id ?? null);

  const mergedDeletedIds = Array.from(deletedSet).slice(-500);

  let mergedLiveTimers: SyncedLiveTimers | undefined;
  if (local.liveTimers && incoming.liveTimers) {
    mergedLiveTimers =
      incoming.liveTimers.updatedAtIso > local.liveTimers.updatedAtIso
        ? incoming.liveTimers
        : local.liveTimers;
  } else {
    mergedLiveTimers = incoming.liveTimers ?? local.liveTimers;
  }

  // If a feed/sleep entry with the deterministic timer start ID is already saved
  // (or deleted), never resurrect the active timer regardless of device clock skew.
  if (mergedLiveTimers) {
    const feedSavedId = mergedLiveTimers.activeFeedTimer
      ? `feed-${mergedLiveTimers.activeFeedTimer.startedAtMs}`
      : null;
    const sleepSavedId =
      mergedLiveTimers.activeSleepStartMs !== null
        ? `sleep-${mergedLiveTimers.activeSleepStartMs}`
        : null;
    const clearFeed =
      feedSavedId !== null &&
      (deletedSet.has(feedSavedId) ||
        mergedLogs.some((e) => e.id === feedSavedId));
    const clearSleep =
      sleepSavedId !== null &&
      (deletedSet.has(sleepSavedId) ||
        mergedLogs.some((e) => e.id === sleepSavedId));
    if (clearFeed || clearSleep) {
      const latestIso = [
        mergedLiveTimers.updatedAtIso,
        local.exportedAtIso,
        incoming.exportedAtIso,
      ].sort()[2]!;
      mergedLiveTimers = {
        ...mergedLiveTimers,
        updatedAtIso: latestIso,
        activeFeedTimer: clearFeed ? null : mergedLiveTimers.activeFeedTimer,
        activeSleepStartMs: clearSleep
          ? null
          : mergedLiveTimers.activeSleepStartMs,
      };
    }
  }

  return {
    schemaVersion: 1,
    exportedAtIso:
      local.exportedAtIso > incoming.exportedAtIso
        ? local.exportedAtIso
        : incoming.exportedAtIso,
    childProfiles: mergedProfiles,
    activeChildId,
    dailyLogs: mergedLogs,
    healthState: mergedHealth,
    deletedIds: mergedDeletedIds,
    ...(mergedChecklistUpdates
      ? { checklistUpdates: mergedChecklistUpdates }
      : {}),
    ...(mergedLiveTimers ? { liveTimers: mergedLiveTimers } : {}),
  };
}

export interface FamilyMemberSummary {
  readonly deviceId: string;
  readonly caregiverNameMx: string;
  readonly lastSeenAtIso: string;
}

export type FamilySyncStatus =
  | 'local_only'
  | 'idle'
  | 'syncing'
  | 'synced'
  | 'offline'
  | 'error';

export interface FamilySyncSession {
  readonly householdCode: string | null;
  readonly pingChannelId: string | null;
  readonly deviceId: string;
  readonly caregiverNameMx: string;
  readonly lastSyncedAtIso: string | null;
  readonly members: readonly FamilyMemberSummary[];
  readonly deletedIds: readonly string[];
  readonly checklistUpdates?: Readonly<Record<string, ChecklistToggleRecord>>;
}

const HOUSEHOLD_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateHouseholdCode(): string {
  let raw = '';
  for (let i = 0; i < 8; i += 1) {
    const idx = Math.floor(Math.random() * HOUSEHOLD_ALPHABET.length);
    raw += HOUSEHOLD_ALPHABET[idx] ?? 'A';
  }
  return `${raw.slice(0, 4)}-${raw.slice(4, 8)}`;
}

export function normalizeHouseholdCode(raw: string): string {
  const cleaned = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (cleaned.length === 8) {
    return `${cleaned.slice(0, 4)}-${cleaned.slice(4, 8)}`;
  }
  return raw.trim().toUpperCase();
}

export function isValidHouseholdCode(raw: string): boolean {
  return /^[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(normalizeHouseholdCode(raw));
}

export function generateDeviceId(): string {
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 8);
  return `dev-${ts}-${rand}`;
}

export function parseFamilySyncSession(
  raw: string | null,
): FamilySyncSession | null {
  if (!raw || raw.trim().length === 0) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const obj = parsed as Record<string, unknown>;
    if (typeof obj.deviceId !== 'string' || obj.deviceId.trim().length === 0) {
      return null;
    }
    const members: FamilyMemberSummary[] = Array.isArray(obj.members)
      ? obj.members.filter(
          (m): m is FamilyMemberSummary =>
            typeof m === 'object' &&
            m !== null &&
            typeof (m as Record<string, unknown>).deviceId === 'string' &&
            typeof (m as Record<string, unknown>).caregiverNameMx === 'string' &&
            typeof (m as Record<string, unknown>).lastSeenAtIso === 'string',
        )
      : [];
    const deletedIds = Array.isArray(obj.deletedIds)
      ? obj.deletedIds.filter((id): id is string => typeof id === 'string')
      : [];
    return {
      householdCode:
        typeof obj.householdCode === 'string' && obj.householdCode.trim().length > 0
          ? normalizeHouseholdCode(obj.householdCode)
          : null,
      pingChannelId:
        typeof obj.pingChannelId === 'string' && obj.pingChannelId.trim().length > 0
          ? obj.pingChannelId
          : null,
      deviceId: obj.deviceId,
      caregiverNameMx:
        typeof obj.caregiverNameMx === 'string' &&
        obj.caregiverNameMx.trim().length > 0
          ? obj.caregiverNameMx.trim()
          : 'Mamá',
      lastSyncedAtIso:
        typeof obj.lastSyncedAtIso === 'string' ? obj.lastSyncedAtIso : null,
      members,
      deletedIds,
      checklistUpdates: parseChecklistUpdates(obj.checklistUpdates),
    };
  } catch {
    return null;
  }
}
