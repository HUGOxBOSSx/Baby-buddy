import Feather from '@expo/vector-icons/Feather';
import {
  DEFAULT_APP_PREFERENCES,
  DEFAULT_THEME_SCHEDULE,
  EMPTY_HEALTH_LOG_STATE,
  ETHICAL_GUARDRAILS,
  STAGE_SPECS,
  SupabaseSyncError,
  assertEthicalComplianceConfig,
  canAccessSurface,
  computeLocalRemindersMx,
  createChildProfileSummary,
  createDefaultEntitlement,
  enqueueSyncMutation,
  exportFamilyBackupJson,
  generateHouseholdCode,
  getThemePalette,
  isValidHouseholdCode,
  mergeChildProfiles,
  mergeDailyLogEntries,
  mergeFamilyPayloads,
  mergeHealthLogState,
  normalizeHouseholdCode,
  parseFamilyBackupJson,
  resolveDateRangePreset,
  resolveEffectiveThemeMode,
  summarizeDailyLog,
  verifyAdminProCode,
  type AccountDeletionResult,
  type ActiveFeedTimer,
  type AppSurface,
  type BillingCycle,
  type ChildProfileSummary,
  type CreateChildProfileInput,
  type DailyLogEntry,
  type EntitlementState,
  type FamilyBackupPayloadV1,
  type FamilySyncSession,
  type FamilySyncStatus,
  type GrowthLogEntry,
  type HealthLogState,
  type MedicationLogEntry,
  type PlanTier,
  type StageId,
  type StoredSnapshotSummary,
  type SyncEntityType,
  type SyncOperation,
  type SyncQueueItem,
  type SyncedLiveTimers,
  type TemperatureLogEntry,
  type ThemeMode,
  type ThemePalette,
  type ThemeScheduleConfig,
} from '@baby-buddy/core';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AppState } from 'react-native';
import {
  IS_LAUNCH_FREE_ALL,
  SHOW_MONETIZATION_UI,
} from '../lib/distribution';
import {
  registerFcmDeviceTokenIfAvailable,
  subscribeForegroundTimerPush,
} from '../lib/backgroundTimerPush';
import {
  subscribeNotifeeForegroundActions,
  syncLiveTimerNotification,
} from '../lib/liveTimerNotifications';
import { requestMobileLocationPermission } from '../lib/location';
import {
  dismissLocalNotification,
  requestMobileNotificationPermission,
  sendLocalNotification,
} from '../lib/notifications';
import {
  accountLifecycleAdapter,
  createDefaultFamilySyncSession,
  loadPersistedActiveFeedTimer,
  loadPersistedActiveSleepStartMs,
  loadPersistedChildProfile,
  loadPersistedChildProfiles,
  loadPersistedDailyLogs,
  loadPersistedEntitlement,
  loadPersistedFamilySync,
  loadPersistedHealthState,
  loadPersistedLiveTimersMeta,
  loadPersistedStageId,
  loadPersistedSyncQueue,
  loadPersistedThemeMode,
  loadPersistedThemeSchedule,
  savePersistedActiveFeedTimer,
  savePersistedActiveSleepStartMs,
  savePersistedChildProfile,
  savePersistedChildProfiles,
  savePersistedDailyLogs,
  savePersistedEntitlement,
  savePersistedFamilySync,
  savePersistedHealthState,
  savePersistedLiveTimersMeta,
  savePersistedStageId,
  savePersistedSyncQueue,
  savePersistedThemeMode,
  savePersistedThemeSchedule,
  supabaseSyncAdapter,
  supabaseSyncConfig,
  type LiveTimersMeta,
} from '../lib/localAdapter';

assertEthicalComplianceConfig(ETHICAL_GUARDRAILS);

const EMPTY_SNAPSHOT_SUMMARY: StoredSnapshotSummary = {
  hasActiveProfile: false,
  onboardingAccepted: false,
  itemCount: 0,
  keys: [],
};

export interface AdPreviewConfig {
  readonly enabled: boolean;
  readonly plan: PlanTier;
  readonly hourMode: 'day_14' | 'night_23' | 'real';
}

export interface ThemeContextValue {
  readonly mode: ThemeMode;
  readonly palette: ThemePalette;
  readonly themeSchedule: ThemeScheduleConfig;
  readonly setThemeSchedule: (schedule: ThemeScheduleConfig) => void;
  readonly toggleMode: () => void;
  readonly setMode: (nextMode: ThemeMode) => void;
  readonly selectedStage: StageId;
  readonly setSelectedStage: (stageId: StageId) => void;
  readonly saveChildProfile: (
    input: Omit<CreateChildProfileInput, 'id'>,
  ) => Promise<ChildProfileSummary>;
  readonly addChildProfile: (
    input: Omit<CreateChildProfileInput, 'id'>,
  ) => Promise<ChildProfileSummary>;
  readonly selectChildProfile: (id: string) => Promise<void>;
  readonly onboardingAccepted: boolean;
  readonly acceptOnboardingDisclaimer: () => Promise<void>;
  readonly deleteAccountAndData: (
    reason?: string,
  ) => Promise<AccountDeletionResult>;
  readonly seedDemoData: () => Promise<void>;
  readonly snapshotSummary: StoredSnapshotSummary;
  readonly childProfile: ChildProfileSummary | null;
  readonly childProfiles: readonly ChildProfileSummary[];
  readonly lastDeletionResult: AccountDeletionResult | null;
  readonly clearLastDeletionResult: () => void;
  readonly dailyLogs: readonly DailyLogEntry[];
  readonly activeFeedTimer: ActiveFeedTimer | null;
  readonly activeSleepStartMs: number | null;
  readonly addDailyLogEntry: (entry: DailyLogEntry) => void;
  readonly deleteDailyLogEntry: (id: string) => void;
  readonly startFeedTimer: (side: 'breast_left' | 'breast_right') => void;
  readonly togglePauseFeedTimer: () => void;
  readonly saveActiveFeedTimer: () => void;
  readonly cancelActiveFeedTimer: () => void;
  readonly startSleepTimer: (offsetMin?: number) => void;
  readonly saveActiveSleepTimer: (noteMx?: string) => void;
  readonly cancelSleepTimer: () => void;
  readonly healthState: HealthLogState;
  readonly addTemperatureLog: (entry: TemperatureLogEntry) => void;
  readonly deleteTemperatureLog: (id: string) => void;
  readonly addMedicationLog: (entry: MedicationLogEntry) => void;
  readonly deleteMedicationLog: (id: string) => void;
  readonly addGrowthLog: (entry: GrowthLogEntry) => void;
  readonly deleteGrowthLog: (id: string) => void;
  readonly toggleVaccineCompleted: (vaccineId: string) => void;
  readonly toggleMilestoneCompleted: (milestoneId: string) => void;
  readonly pendingSyncCount: number;
  readonly familySync: FamilySyncSession;
  readonly familySyncStatus: FamilySyncStatus;
  readonly familySyncErrorMx: string | null;
  readonly cloudSyncConfigured: boolean;
  readonly fcmPushStatusMx: string | null;
  readonly liveTimersUpdatedByNameMx: string | null;
  readonly setCaregiverName: (nameMx: string) => void;
  readonly createFamilyHousehold: () => Promise<{
    readonly ok: boolean;
    readonly code?: string;
    readonly messageMx: string;
  }>;
  readonly joinFamilyHousehold: (code: string) => Promise<{
    readonly ok: boolean;
    readonly messageMx: string;
  }>;
  readonly syncFamilyNow: () => Promise<{
    readonly ok: boolean;
    readonly messageMx: string;
  }>;
  readonly leaveFamilyHousehold: () => Promise<void>;
  readonly exportFamilyBackup: () => string;
  readonly importFamilyBackup: (rawJson: string) => {
    readonly ok: boolean;
    readonly messageMx: string;
  };
  readonly statusAnnouncement: string;
  readonly hydrated: boolean;
  readonly iconsLoaded: boolean;
  readonly adPreview: AdPreviewConfig;
  readonly setAdPreview: (next: AdPreviewConfig) => void;
  readonly entitlement: EntitlementState;
  readonly isPro: boolean;
  readonly canAccess: (surface: AppSurface) => boolean;
  readonly activateProPreview: (cycle: BillingCycle) => void;
  readonly redeemAdminProCode: (code: string) => {
    readonly ok: boolean;
    readonly messageMx: string;
  };
  readonly revertToFreePlan: () => void;
  readonly paywallVisible: boolean;
  readonly paywallContextMx: string | null;
  readonly openPaywall: (contextMx?: string) => void;
  readonly closePaywall: () => void;
  readonly activeSurface: AppSurface;
  readonly setActiveSurface: (surface: AppSurface) => void;
  readonly notificationsEnabled: boolean;
  readonly enableNotifications: () => Promise<boolean>;
  readonly disableNotifications: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { readonly children: ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>(
    DEFAULT_APP_PREFERENCES.themeMode,
  );
  const [themeSchedule, setThemeScheduleState] =
    useState<ThemeScheduleConfig>(DEFAULT_THEME_SCHEDULE);
  const [selectedStage, setSelectedStageState] = useState<StageId>(
    DEFAULT_APP_PREFERENCES.activeStageId,
  );
  const [onboardingAccepted, setOnboardingAccepted] = useState(false);
  const [snapshotSummary, setSnapshotSummary] = useState<StoredSnapshotSummary>(
    EMPTY_SNAPSHOT_SUMMARY,
  );
  const [childProfile, setChildProfile] = useState<ChildProfileSummary | null>(
    null,
  );
  const [childProfiles, setChildProfiles] = useState<
    readonly ChildProfileSummary[]
  >([]);
  const [lastDeletionResult, setLastDeletionResult] =
    useState<AccountDeletionResult | null>(null);
  const [dailyLogs, setDailyLogs] = useState<readonly DailyLogEntry[]>([]);
  const [activeFeedTimer, setActiveFeedTimer] =
    useState<ActiveFeedTimer | null>(null);
  const [activeSleepStartMs, setActiveSleepStartMs] = useState<number | null>(
    null,
  );
  const [healthState, setHealthState] = useState<HealthLogState>(
    EMPTY_HEALTH_LOG_STATE,
  );
  const [syncQueue, setSyncQueue] = useState<readonly SyncQueueItem[]>([]);
  const [familySync, setFamilySync] = useState<FamilySyncSession>(() =>
    createDefaultFamilySyncSession(),
  );
  const [familySyncStatus, setFamilySyncStatus] = useState<FamilySyncStatus>(
    supabaseSyncConfig.enabled ? 'idle' : 'local_only',
  );
  const [familySyncErrorMx, setFamilySyncErrorMx] = useState<string | null>(
    null,
  );
  const [fcmPushStatusMx, setFcmPushStatusMx] = useState<string | null>(null);
  const [liveTimersMeta, setLiveTimersMeta] = useState<LiveTimersMeta | null>(
    null,
  );
  const [statusAnnouncement, setStatusAnnouncement] = useState('');
  const [hydrated, setHydrated] = useState(false);
  const [iconsLoaded, setIconsLoaded] = useState(false);
  const [adPreview, setAdPreview] = useState<AdPreviewConfig>({
    enabled: false,
    plan: 'free',
    hourMode: 'day_14',
  });
  const [entitlement, setEntitlement] = useState<EntitlementState>(() =>
    createDefaultEntitlement(),
  );
  const [paywallVisible, setPaywallVisible] = useState(false);
  const [paywallContextMx, setPaywallContextMx] = useState<string | null>(null);
  const [activeSurface, setActiveSurface] = useState<AppSurface>('daily_log');
  const [notificationsEnabled, setNotificationsEnabled] = useState(false);
  const notifiedIdsRef = useRef<Set<string>>(new Set());
  const autoPromptedNotifRef = useRef(false);
  const pullPendingRef = useRef(false);
  const fcmRegistrationSeqRef = useRef(0);

  useEffect(() => {
    if (!hydrated || !onboardingAccepted || autoPromptedNotifRef.current) {
      return;
    }
    autoPromptedNotifRef.current = true;
    void requestMobileNotificationPermission()
      .then((granted) => {
        if (granted) {
          setNotificationsEnabled(true);
        }
      })
      .catch(() => {})
      .finally(() => {
        void requestMobileLocationPermission().catch(() => {});
      });
  }, [hydrated, onboardingAccepted]);

  const enableNotifications = useCallback(async () => {
    const granted = await requestMobileNotificationPermission();
    setNotificationsEnabled(granted);
    return granted;
  }, []);

  const disableNotifications = useCallback(() => {
    setNotificationsEnabled(false);
    void dismissLocalNotification('bbmx-active-timer');
    void syncLiveTimerNotification({
      activeFeedTimer: null,
      activeSleepStartMs: null,
    });
  }, []);

  const syncTimersAndLogsFromStorage = useCallback(async () => {
    const [savedLogs, savedFeed, savedSleep, savedMeta, savedQueue] =
      await Promise.all([
        loadPersistedDailyLogs(),
        loadPersistedActiveFeedTimer(),
        loadPersistedActiveSleepStartMs(),
        loadPersistedLiveTimersMeta(),
        loadPersistedSyncQueue(),
      ]);
    setDailyLogs(savedLogs);
    setActiveFeedTimer(savedFeed);
    setActiveSleepStartMs(savedSleep);
    setLiveTimersMeta(savedMeta);
    setSyncQueue(savedQueue);
    if (notificationsEnabled) {
      void syncLiveTimerNotification({
        activeFeedTimer: savedFeed,
        activeSleepStartMs: savedSleep,
        babyName: childProfile?.nicknameMx ?? null,
        startedByNameMx: savedMeta?.updatedByNameMx ?? null,
      });
    }
  }, [childProfile?.nicknameMx, notificationsEnabled]);

  // Keep native live chronometer + action buttons synced with active feed/sleep timers
  useEffect(() => {
    if (!hydrated || !notificationsEnabled) return;
    void syncLiveTimerNotification({
      activeFeedTimer,
      activeSleepStartMs,
      babyName: childProfile?.nicknameMx ?? null,
      startedByNameMx: liveTimersMeta?.updatedByNameMx ?? null,
    });
  }, [
    hydrated,
    notificationsEnabled,
    activeFeedTimer,
    activeSleepStartMs,
    childProfile?.nicknameMx,
    liveTimersMeta?.updatedByNameMx,
  ]);

  // Sync React state when user taps notification action buttons, receives FCM in foreground, or returns to foreground
  useEffect(() => {
    const unsubActions = subscribeNotifeeForegroundActions(() => {
      void syncTimersAndLogsFromStorage();
    });
    const unsubForegroundPush = subscribeForegroundTimerPush(() => {
      void syncTimersAndLogsFromStorage();
    });
    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void syncTimersAndLogsFromStorage();
      }
    });
    return () => {
      unsubActions();
      unsubForegroundPush();
      appStateSub.remove();
    };
  }, [syncTimersAndLogsFromStorage]);

  // Send deduplicated notifications for daily alerts and due reminders
  useEffect(() => {
    if (!notificationsEnabled) return;
    const now = new Date();
    const todaySummary = summarizeDailyLog(
      dailyLogs,
      resolveDateRangePreset('today', now),
      now,
    );
    if (todaySummary.hydrationAlertMx) {
      const key = `hydration:${todaySummary.hydrationAlertMx}`;
      if (!notifiedIdsRef.current.has(key)) {
        notifiedIdsRef.current.add(key);
        void sendLocalNotification({
          id: 'bbmx-hydration-alert',
          title: 'Alerta de hidratación — Baby Buddy MX',
          body: todaySummary.hydrationAlertMx,
          channelId: 'baby-buddy-alerts',
        });
      }
    }
    if (todaySummary.stoolAlertMx) {
      const key = `stool:${todaySummary.stoolAlertMx}`;
      if (!notifiedIdsRef.current.has(key)) {
        notifiedIdsRef.current.add(key);
        void sendLocalNotification({
          id: 'bbmx-stool-alert',
          title: 'Alerta de evacuación — Baby Buddy MX',
          body: todaySummary.stoolAlertMx,
          channelId: 'baby-buddy-alerts',
        });
      }
    }
    const reminders = computeLocalRemindersMx({
      profile: childProfile,
      dailySummary: todaySummary,
      healthState,
      now,
      isSleepActive: activeSleepStartMs !== null,
      isFeedActive: activeFeedTimer !== null,
    });
    for (const rem of reminders) {
      if (rem.urgency !== 'due') continue;
      const key = `rem:${rem.id}:${rem.titleMx}`;
      if (!notifiedIdsRef.current.has(key)) {
        notifiedIdsRef.current.add(key);
        void sendLocalNotification({
          id: `bbmx-${rem.id}`,
          title: rem.titleMx,
          body: rem.detailMx,
          channelId: 'baby-buddy-alerts',
          data: rem.kind === 'vaccine' ? { tab: 'vacunas' } : undefined,
        });
      }
    }
  }, [
    activeFeedTimer,
    activeSleepStartMs,
    childProfile,
    dailyLogs,
    healthState,
    notificationsEnabled,
  ]);

  const refreshSnapshot = useCallback(async () => {
    const [summary, single, multi] = await Promise.all([
      accountLifecycleAdapter.getStoredSnapshotSummary(),
      loadPersistedChildProfile(),
      loadPersistedChildProfiles(),
    ]);
    const list =
      multi.profiles.length > 0 ? multi.profiles : single ? [single] : [];
    const activeProfile =
      (multi.activeId
        ? list.find((p) => p.id === multi.activeId)
        : undefined) ??
      list[0] ??
      single;
    setSnapshotSummary(summary);
    setChildProfiles(list);
    setChildProfile(activeProfile);
    return summary;
  }, []);

  useEffect(() => {
    let active = true;

    assertEthicalComplianceConfig(ETHICAL_GUARDRAILS);

    Feather.loadFont()
      .then(() => {
        if (active) {
          setIconsLoaded(true);
        }
      })
      .catch(() => {
        // Fallback symbol badge remains active in StatusBadge if font preload fails.
      });

    Promise.all([
      loadPersistedThemeMode(),
      loadPersistedThemeSchedule(),
      loadPersistedStageId(),
      accountLifecycleAdapter.hasAcceptedOnboardingDisclaimer(),
      accountLifecycleAdapter.getStoredSnapshotSummary(),
      loadPersistedChildProfile(),
      loadPersistedChildProfiles(),
      loadPersistedDailyLogs(),
      loadPersistedActiveFeedTimer(),
      loadPersistedActiveSleepStartMs(),
      loadPersistedHealthState(),
      loadPersistedSyncQueue(),
      loadPersistedFamilySync(),
      loadPersistedLiveTimersMeta(),
      loadPersistedEntitlement(),
    ])
      .then(
        ([
          savedMode,
          savedSchedule,
          savedStage,
          accepted,
          summary,
          profile,
          multi,
          savedLogs,
          savedTimer,
          savedSleepStartMs,
          savedHealth,
          savedQueue,
          savedFamilySync,
          savedLiveTimersMeta,
          savedEntitlement,
        ]) => {
          if (!active) {
            return;
          }
          const list =
            multi.profiles.length > 0 ? multi.profiles : profile ? [profile] : [];
          const activeProfile =
            (multi.activeId
              ? list.find((p) => p.id === multi.activeId)
              : undefined) ??
            list[0] ??
            profile;
          setThemeScheduleState(savedSchedule);
          setModeState(
            resolveEffectiveThemeMode(
              savedSchedule,
              savedMode,
              new Date().getHours(),
            ),
          );
          setSelectedStageState(activeProfile ? activeProfile.stageId : savedStage);
          setOnboardingAccepted(accepted);
          setSnapshotSummary(summary);
          setChildProfiles(list);
          setChildProfile(activeProfile);
          setDailyLogs(savedLogs);
          setActiveFeedTimer(savedTimer);
          setActiveSleepStartMs(savedSleepStartMs);
          setHealthState(savedHealth);
          setSyncQueue(savedQueue);
          setFamilySync(savedFamilySync);
          setLiveTimersMeta(savedLiveTimersMeta);
          setEntitlement(savedEntitlement);
          if (savedEntitlement.plan === 'pro') {
            setAdPreview((prev) => ({ ...prev, plan: 'pro' }));
          }
          setFamilySyncStatus(
            supabaseSyncConfig.enabled
              ? savedFamilySync.householdCode
                ? 'synced'
                : 'idle'
              : 'local_only',
          );
          setHydrated(true);
        },
      )
      .catch(() => {
        if (active) {
          setHydrated(true);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const setMode = useCallback(
    (nextMode: ThemeMode) => {
      setModeState(nextMode);
      const manualSchedule: ThemeScheduleConfig = {
        ...themeSchedule,
        mode: 'manual',
      };
      setThemeScheduleState(manualSchedule);
      setStatusAnnouncement(
        nextMode === 'night_3am'
          ? 'Modo nocturno activado manualmente.'
          : 'Modo Calma de día activado manualmente.',
      );
      void savePersistedThemeMode(nextMode);
      void savePersistedThemeSchedule(manualSchedule);
    },
    [themeSchedule],
  );

  const setThemeSchedule = useCallback(
    (schedule: ThemeScheduleConfig) => {
      setThemeScheduleState(schedule);
      setModeState(
        resolveEffectiveThemeMode(schedule, mode, new Date().getHours()),
      );
      void savePersistedThemeSchedule(schedule);
    },
    [mode],
  );

  const enqueueSync = useCallback(
    (
      entityType: SyncEntityType,
      entityId: string,
      operation: SyncOperation,
    ) => {
      setSyncQueue((prev) => {
        const next = enqueueSyncMutation(prev, {
          id: `sync-${Date.now()}-${entityId}`,
          entityType,
          entityId,
          operation,
          updatedAtIso: new Date().toISOString(),
        });
        void savePersistedSyncQueue(next);
        return next;
      });
    },
    [],
  );

  const recordDeletedId = useCallback((deletedId: string) => {
    setFamilySync((prev) => {
      const nextIds = Array.from(new Set([...prev.deletedIds, deletedId])).slice(
        -500,
      );
      const next: FamilySyncSession = { ...prev, deletedIds: nextIds };
      void savePersistedFamilySync(next);
      return next;
    });
  }, []);

  const saveChildProfile = useCallback(
    async (input: Omit<CreateChildProfileInput, 'id'>) => {
      const saved = await savePersistedChildProfile(input, childProfile?.id);
      const nextList = childProfiles.some((p) => p.id === saved.id)
        ? childProfiles.map((p) => (p.id === saved.id ? saved : p))
        : [...childProfiles, saved];
      await savePersistedChildProfiles(nextList, saved);
      setChildProfiles(nextList);
      setChildProfile(saved);
      setSelectedStageState(saved.stageId);
      enqueueSync('profile', saved.id, 'upsert');
      await refreshSnapshot();
      return saved;
    },
    [childProfile?.id, childProfiles, enqueueSync, refreshSnapshot],
  );

  const addChildProfile = useCallback(
    async (input: Omit<CreateChildProfileInput, 'id'>) => {
      const created = createChildProfileSummary({
        ...input,
        id: `bebe-${Date.now()}`,
      });
      const nextList = [...childProfiles, created];
      await savePersistedChildProfiles(nextList, created);
      setChildProfiles(nextList);
      setChildProfile(created);
      setSelectedStageState(created.stageId);
      enqueueSync('profile', created.id, 'upsert');
      await refreshSnapshot();
      return created;
    },
    [childProfiles, enqueueSync, refreshSnapshot],
  );

  const selectChildProfile = useCallback(
    async (id: string) => {
      const found = childProfiles.find((p) => p.id === id);
      if (!found) return;
      await savePersistedChildProfiles(childProfiles, found);
      setChildProfile(found);
      setSelectedStageState(found.stageId);
      await refreshSnapshot();
    },
    [childProfiles, refreshSnapshot],
  );

  const toggleMode = useCallback(() => {
    const next: ThemeMode = mode === 'day' ? 'night_3am' : 'day';
    setMode(next);
  }, [mode, setMode]);

  const setSelectedStage = useCallback((stageId: StageId) => {
    setSelectedStageState(stageId);
    setStatusAnnouncement(`Etapa activa: ${STAGE_SPECS[stageId].label}.`);
    void savePersistedStageId(stageId);
  }, []);

  const acceptOnboardingDisclaimer = useCallback(async () => {
    await accountLifecycleAdapter.acceptOnboardingDisclaimer(
      new Date().toISOString(),
    );
    await refreshSnapshot();
    setOnboardingAccepted(true);
    setLastDeletionResult(null);
    setStatusAnnouncement(
      'Aviso orientativo aceptado. Bienvenida o bienvenido a Baby Buddy MX.',
    );
  }, [refreshSnapshot]);

  const seedDemoData = useCallback(async () => {
    await accountLifecycleAdapter.seedDemoLocalData(new Date().toISOString());
    const [savedMode, savedStage] = await Promise.all([
      loadPersistedThemeMode(),
      loadPersistedStageId(),
    ]);
    await refreshSnapshot();
    setModeState(savedMode);
    setSelectedStageState(savedStage);
    setOnboardingAccepted(true);
    setLastDeletionResult(null);
    setStatusAnnouncement(
      'Perfil de demostración guardado localmente en este dispositivo.',
    );
  }, [refreshSnapshot]);

  const deleteAccountAndData = useCallback(
    async (reason?: string): Promise<AccountDeletionResult> => {
      if (familySync.householdCode && supabaseSyncConfig.enabled) {
        try {
          await supabaseSyncAdapter.deleteHousehold({
            code: familySync.householdCode,
            deviceId: familySync.deviceId,
          });
        } catch {
          // Proceed with local deletion even if offline.
        }
      }
      const result = await accountLifecycleAdapter.deleteAccountAndData({
        reason,
        confirmedAtIso: new Date().toISOString(),
      });
      const freshSession = createDefaultFamilySyncSession();
      setModeState(DEFAULT_APP_PREFERENCES.themeMode);
      setSelectedStageState(DEFAULT_APP_PREFERENCES.activeStageId);
      setOnboardingAccepted(false);
      setChildProfile(null);
      setChildProfiles([]);
      setDailyLogs([]);
      setHealthState(EMPTY_HEALTH_LOG_STATE);
      setSyncQueue([]);
      setFamilySync(freshSession);
      setFamilySyncStatus(supabaseSyncConfig.enabled ? 'idle' : 'local_only');
      setFamilySyncErrorMx(null);
      setFcmPushStatusMx(null);
      const resetEnt = createDefaultEntitlement(new Date().toISOString());
      setEntitlement(resetEnt);
      setAdPreview((prev) => ({ ...prev, plan: 'free' }));
      setPaywallVisible(false);
      setPaywallContextMx(null);
      await refreshSnapshot();
      setLastDeletionResult(result);
      setStatusAnnouncement(
        `Datos locales eliminados: ${result.deletedKeysCount} registros borrados.`,
      );
      return result;
    },
    [familySync.deviceId, familySync.householdCode, refreshSnapshot],
  );

  const clearLastDeletionResult = useCallback(() => {
    setLastDeletionResult(null);
  }, []);

  const addDailyLogEntry = useCallback(
    (entry: DailyLogEntry) => {
      setDailyLogs((prev) => {
        if (prev.some((e) => e.id === entry.id)) {
          return prev;
        }
        const next = [entry, ...prev];
        void savePersistedDailyLogs(next);
        return next;
      });
      enqueueSync('daily_log', entry.id, 'upsert');
      setStatusAnnouncement(
        entry.kind === 'feed' ? 'Toma registrada.' : 'Pañal registrado.',
      );
    },
    [enqueueSync],
  );

  const deleteDailyLogEntry = useCallback(
    (id: string) => {
      setDailyLogs((prev) => {
        const next = prev.filter((e) => e.id !== id);
        void savePersistedDailyLogs(next);
        return next;
      });
      recordDeletedId(id);
      enqueueSync('daily_log', id, 'delete');
      setStatusAnnouncement('Registro eliminado.');
    },
    [enqueueSync, recordDeletedId],
  );

  const touchLiveTimersMeta = useCallback(() => {
    const nextMeta: LiveTimersMeta = {
      updatedAtIso: new Date().toISOString(),
      updatedByDevice: familySync.deviceId,
      updatedByNameMx: familySync.caregiverNameMx,
    };
    setLiveTimersMeta(nextMeta);
    void savePersistedLiveTimersMeta(nextMeta);
    enqueueSync('live_timer', 'active', 'upsert');
  }, [enqueueSync, familySync.caregiverNameMx, familySync.deviceId]);

  const startFeedTimer = useCallback(
    (side: 'breast_left' | 'breast_right') => {
      const timer: ActiveFeedTimer = {
        side,
        startedAtMs: Date.now(),
        accumulatedSec: 0,
        paused: false,
      };
      setActiveFeedTimer(timer);
      void savePersistedActiveFeedTimer(timer);
      touchLiveTimersMeta();
    },
    [touchLiveTimersMeta],
  );

  const togglePauseFeedTimer = useCallback(() => {
    setActiveFeedTimer((current) => {
      if (!current) return null;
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
      void savePersistedActiveFeedTimer(next);
      return next;
    });
    touchLiveTimersMeta();
  }, [touchLiveTimersMeta]);

  const saveActiveFeedTimer = useCallback(() => {
    if (!activeFeedTimer) return;
    const nowMs = Date.now();
    const durationSec = activeFeedTimer.paused
      ? activeFeedTimer.accumulatedSec
      : activeFeedTimer.accumulatedSec +
        Math.max(0, Math.floor((nowMs - activeFeedTimer.startedAtMs) / 1000));
    const entry: DailyLogEntry = {
      id: `feed-${activeFeedTimer.startedAtMs}`,
      kind: 'feed',
      timestampIso: new Date(nowMs).toISOString(),
      feedType: activeFeedTimer.side,
      durationSec: Math.max(1, durationSec),
    };
    setActiveFeedTimer(null);
    void savePersistedActiveFeedTimer(null);
    addDailyLogEntry(entry);
    touchLiveTimersMeta();
  }, [activeFeedTimer, addDailyLogEntry, touchLiveTimersMeta]);

  const cancelActiveFeedTimer = useCallback(() => {
    if (activeFeedTimer) {
      recordDeletedId(`feed-${activeFeedTimer.startedAtMs}`);
    }
    setActiveFeedTimer(null);
    void savePersistedActiveFeedTimer(null);
    touchLiveTimersMeta();
  }, [activeFeedTimer, recordDeletedId, touchLiveTimersMeta]);

  const startSleepTimer = useCallback(
    (offsetMin = 0) => {
      const startMs = Date.now() - Math.max(0, offsetMin) * 60_000;
      setActiveSleepStartMs(startMs);
      void savePersistedActiveSleepStartMs(startMs);
      touchLiveTimersMeta();
    },
    [touchLiveTimersMeta],
  );

  const saveActiveSleepTimer = useCallback(
    (noteMx?: string) => {
      if (activeSleepStartMs === null) return;
      const now = Date.now();
      const safeSec = Math.max(
        60,
        Math.round((now - activeSleepStartMs) / 1000),
      );
      setActiveSleepStartMs(null);
      void savePersistedActiveSleepStartMs(null);
      addDailyLogEntry({
        id: `sleep-${activeSleepStartMs}`,
        kind: 'sleep',
        timestampIso: new Date(now).toISOString(),
        durationSec: safeSec,
        noteMx: noteMx?.trim() || undefined,
      });
      touchLiveTimersMeta();
    },
    [activeSleepStartMs, addDailyLogEntry, touchLiveTimersMeta],
  );

  const cancelSleepTimer = useCallback(() => {
    if (activeSleepStartMs !== null) {
      recordDeletedId(`sleep-${activeSleepStartMs}`);
    }
    setActiveSleepStartMs(null);
    void savePersistedActiveSleepStartMs(null);
    touchLiveTimersMeta();
  }, [activeSleepStartMs, recordDeletedId, touchLiveTimersMeta]);

  const addTemperatureLog = useCallback(
    (entry: TemperatureLogEntry) => {
      setHealthState((prev) => {
        const next: HealthLogState = {
          ...prev,
          temperatures: [entry, ...prev.temperatures],
        };
        void savePersistedHealthState(next);
        return next;
      });
      enqueueSync('health_log', entry.id, 'upsert');
    },
    [enqueueSync],
  );

  const deleteTemperatureLog = useCallback(
    (id: string) => {
      setHealthState((prev) => {
        const next: HealthLogState = {
          ...prev,
          temperatures: prev.temperatures.filter((t) => t.id !== id),
        };
        void savePersistedHealthState(next);
        return next;
      });
      recordDeletedId(id);
      enqueueSync('health_log', id, 'delete');
    },
    [enqueueSync, recordDeletedId],
  );

  const addMedicationLog = useCallback(
    (entry: MedicationLogEntry) => {
      setHealthState((prev) => {
        const next: HealthLogState = {
          ...prev,
          medications: [entry, ...prev.medications],
        };
        void savePersistedHealthState(next);
        return next;
      });
      enqueueSync('health_log', entry.id, 'upsert');
    },
    [enqueueSync],
  );

  const deleteMedicationLog = useCallback(
    (id: string) => {
      setHealthState((prev) => {
        const next: HealthLogState = {
          ...prev,
          medications: prev.medications.filter((m) => m.id !== id),
        };
        void savePersistedHealthState(next);
        return next;
      });
      recordDeletedId(id);
      enqueueSync('health_log', id, 'delete');
    },
    [enqueueSync, recordDeletedId],
  );

  const addGrowthLog = useCallback(
    (entry: GrowthLogEntry) => {
      setHealthState((prev) => {
        const next: HealthLogState = {
          ...prev,
          growth: [entry, ...prev.growth],
        };
        void savePersistedHealthState(next);
        return next;
      });
      enqueueSync('health_log', entry.id, 'upsert');
    },
    [enqueueSync],
  );

  const deleteGrowthLog = useCallback(
    (id: string) => {
      setHealthState((prev) => {
        const next: HealthLogState = {
          ...prev,
          growth: prev.growth.filter((g) => g.id !== id),
        };
        void savePersistedHealthState(next);
        return next;
      });
      recordDeletedId(id);
      enqueueSync('health_log', id, 'delete');
    },
    [enqueueSync, recordDeletedId],
  );

  const recordChecklistToggle = useCallback((key: string, checked: boolean) => {
    const nowIso = new Date().toISOString();
    setFamilySync((prev) => {
      const next: FamilySyncSession = {
        ...prev,
        checklistUpdates: {
          ...(prev.checklistUpdates ?? {}),
          [key]: { checked, updatedAtIso: nowIso },
        },
      };
      void savePersistedFamilySync(next);
      return next;
    });
  }, []);

  const toggleVaccineCompleted = useCallback(
    (vaccineId: string) => {
      const nextChecked = !healthState.completedVaccineIds.includes(vaccineId);
      setHealthState((prev) => {
        const exists = prev.completedVaccineIds.includes(vaccineId);
        const next: HealthLogState = {
          ...prev,
          completedVaccineIds: exists
            ? prev.completedVaccineIds.filter((id) => id !== vaccineId)
            : [...prev.completedVaccineIds, vaccineId],
        };
        void savePersistedHealthState(next);
        return next;
      });
      recordChecklistToggle(`vac:${vaccineId}`, nextChecked);
      enqueueSync('health_log', `vac-${vaccineId}`, 'upsert');
    },
    [enqueueSync, healthState.completedVaccineIds, recordChecklistToggle],
  );

  const toggleMilestoneCompleted = useCallback(
    (milestoneId: string) => {
      const nextChecked = !(healthState.completedMilestoneIds ?? []).includes(
        milestoneId,
      );
      setHealthState((prev) => {
        const currentIds = prev.completedMilestoneIds ?? [];
        const exists = currentIds.includes(milestoneId);
        const next: HealthLogState = {
          ...prev,
          completedMilestoneIds: exists
            ? currentIds.filter((id) => id !== milestoneId)
            : [...currentIds, milestoneId],
        };
        void savePersistedHealthState(next);
        return next;
      });
      recordChecklistToggle(`ms:${milestoneId}`, nextChecked);
      enqueueSync('health_log', `ms-${milestoneId}`, 'upsert');
    },
    [enqueueSync, healthState.completedMilestoneIds, recordChecklistToggle],
  );

  const buildCurrentPayload = useCallback((): FamilyBackupPayloadV1 => {
    const liveTimers: SyncedLiveTimers = {
      updatedAtIso: liveTimersMeta?.updatedAtIso ?? new Date(0).toISOString(),
      updatedByDevice: liveTimersMeta?.updatedByDevice ?? familySync.deviceId,
      updatedByNameMx:
        liveTimersMeta?.updatedByNameMx ?? familySync.caregiverNameMx,
      activeFeedTimer,
      activeSleepStartMs,
    };
    return {
      schemaVersion: 1,
      exportedAtIso: new Date().toISOString(),
      childProfiles,
      activeChildId: childProfile?.id ?? null,
      dailyLogs,
      healthState,
      deletedIds: familySync.deletedIds,
      ...(familySync.checklistUpdates
        ? { checklistUpdates: familySync.checklistUpdates }
        : {}),
      liveTimers,
    };
  }, [
    activeFeedTimer,
    activeSleepStartMs,
    childProfile?.id,
    childProfiles,
    dailyLogs,
    familySync.caregiverNameMx,
    familySync.checklistUpdates,
    familySync.deletedIds,
    familySync.deviceId,
    healthState,
    liveTimersMeta,
  ]);

  const applyMergedPayload = useCallback(
    (merged: FamilyBackupPayloadV1) => {
      const activeProfile =
        (childProfile?.id
          ? merged.childProfiles.find((p) => p.id === childProfile.id)
          : undefined) ??
        (merged.activeChildId
          ? merged.childProfiles.find((p) => p.id === merged.activeChildId)
          : undefined) ??
        merged.childProfiles[0] ??
        null;
      setChildProfiles(merged.childProfiles);
      setChildProfile(activeProfile);
      if (activeProfile) {
        setSelectedStageState(activeProfile.stageId);
      }
      setDailyLogs(merged.dailyLogs);
      setHealthState(merged.healthState);
      void savePersistedChildProfiles(merged.childProfiles, activeProfile);
      void savePersistedDailyLogs(merged.dailyLogs);
      void savePersistedHealthState(merged.healthState);

      const timerClearedByMerge =
        Boolean(merged.liveTimers) &&
        ((activeFeedTimer !== null &&
          merged.liveTimers!.activeFeedTimer === null) ||
          (activeSleepStartMs !== null &&
            merged.liveTimers!.activeSleepStartMs === null));

      const shouldApplyRemoteTimers =
        Boolean(merged.liveTimers) &&
        (timerClearedByMerge ||
          !liveTimersMeta ||
          merged.liveTimers!.updatedAtIso > liveTimersMeta.updatedAtIso ||
          (merged.liveTimers!.updatedByDevice !== familySync.deviceId &&
            merged.liveTimers!.updatedAtIso !== liveTimersMeta.updatedAtIso));

      if (merged.liveTimers && shouldApplyRemoteTimers) {
        const nextMeta: LiveTimersMeta = {
          updatedAtIso: merged.liveTimers.updatedAtIso,
          updatedByDevice: merged.liveTimers.updatedByDevice,
          updatedByNameMx: merged.liveTimers.updatedByNameMx,
        };
        setActiveFeedTimer(merged.liveTimers.activeFeedTimer);
        setActiveSleepStartMs(merged.liveTimers.activeSleepStartMs);
        setLiveTimersMeta(nextMeta);
        void savePersistedActiveFeedTimer(merged.liveTimers.activeFeedTimer);
        void savePersistedActiveSleepStartMs(
          merged.liveTimers.activeSleepStartMs,
        );
        void savePersistedLiveTimersMeta(nextMeta);
        if (notificationsEnabled) {
          void syncLiveTimerNotification({
            activeFeedTimer: merged.liveTimers.activeFeedTimer,
            activeSleepStartMs: merged.liveTimers.activeSleepStartMs,
            babyName: activeProfile?.nicknameMx ?? null,
            startedByNameMx: nextMeta.updatedByNameMx,
          });
        }
      }
      void refreshSnapshot();
    },
    [
      activeFeedTimer,
      activeSleepStartMs,
      childProfile?.id,
      familySync.deviceId,
      liveTimersMeta,
      notificationsEnabled,
      refreshSnapshot,
    ],
  );

  const setCaregiverName = useCallback((nameMx: string) => {
    const trimmed = nameMx.trim() || 'Mamá';
    setFamilySync((prev) => {
      const next: FamilySyncSession = { ...prev, caregiverNameMx: trimmed };
      void savePersistedFamilySync(next);
      return next;
    });
  }, []);

  const syncInFlightRef = useRef(false);

  const refreshFcmRegistration = useCallback(async () => {
    if (!supabaseSyncConfig.enabled || !familySync.householdCode) {
      return;
    }
    const requestSeq = ++fcmRegistrationSeqRef.current;
    let lastError = 'No disponible';
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const res = await registerFcmDeviceTokenIfAvailable({
        code: familySync.householdCode,
        deviceId: familySync.deviceId,
        caregiverNameMx: familySync.caregiverNameMx,
      });
      if (requestSeq !== fcmRegistrationSeqRef.current) return;
      if (res.ok) {
        setFcmPushStatusMx('Activo');
        return;
      }
      lastError = res.errorMx ?? lastError;
      if (attempt < 2) {
        await new Promise<void>((resolve) => {
          setTimeout(resolve, 2500 * (attempt + 1));
        });
        if (requestSeq !== fcmRegistrationSeqRef.current) return;
      }
    }
    setFcmPushStatusMx(`Error: ${lastError}`);
  }, [
    familySync.caregiverNameMx,
    familySync.deviceId,
    familySync.householdCode,
  ]);

  const syncFamilyNow = useCallback(async (): Promise<{
    readonly ok: boolean;
    readonly messageMx: string;
  }> => {
    if (!familySync.householdCode) {
      return { ok: false, messageMx: 'Primero crea o únete a un hogar familiar.' };
    }
    if (!supabaseSyncConfig.enabled) {
      setFamilySyncStatus('local_only');
      return {
        ok: false,
        messageMx:
          'Sincronización en la nube no configurada en esta compilación. Tus datos siguen seguros en local.',
      };
    }
    if (syncInFlightRef.current) {
      return { ok: true, messageMx: 'Sincronización en curso…' };
    }
    syncInFlightRef.current = true;
    setFamilySyncStatus('syncing');
    setFamilySyncErrorMx(null);
    try {
      const localPayload = buildCurrentPayload();
      const remote = await supabaseSyncAdapter.joinHousehold({
        code: familySync.householdCode,
        deviceId: familySync.deviceId,
        caregiverNameMx: familySync.caregiverNameMx,
      });
      const merged = remote.payload
        ? mergeFamilyPayloads(localPayload, remote.payload)
        : localPayload;
      const pushed = await supabaseSyncAdapter.pushHousehold({
        code: familySync.householdCode,
        deviceId: familySync.deviceId,
        caregiverNameMx: familySync.caregiverNameMx,
        payload: merged,
      });
      applyMergedPayload(merged);
      const nowIso = pushed.updatedAtIso || new Date().toISOString();
      setFamilySync((prev) => {
        const next: FamilySyncSession = {
          ...prev,
          pingChannelId: pushed.pingChannelId || prev.pingChannelId,
          members: pushed.members,
          lastSyncedAtIso: nowIso,
          deletedIds: merged.deletedIds ? [...merged.deletedIds] : prev.deletedIds,
          checklistUpdates: merged.checklistUpdates ?? prev.checklistUpdates,
        };
        void savePersistedFamilySync(next);
        return next;
      });
      setSyncQueue([]);
      void savePersistedSyncQueue([]);
      setFamilySyncStatus('synced');
      void refreshFcmRegistration();
      if (
        merged.liveTimers &&
        merged.liveTimers.updatedByDevice === familySync.deviceId
      ) {
        void supabaseSyncAdapter.notifyHouseholdTimers({
          code: familySync.householdCode,
          deviceId: familySync.deviceId,
          caregiverNameMx: familySync.caregiverNameMx,
          liveTimers: merged.liveTimers,
          babyName: childProfile?.nicknameMx ?? null,
        });
      }
      return { ok: true, messageMx: '✓ Familia sincronizada en la nube.' };
    } catch (err) {
      const msg =
        err instanceof SupabaseSyncError
          ? err.message
          : 'No se pudo sincronizar ahora. Se reintentará al recuperar conexión.';
      setFamilySyncStatus(
        err instanceof SupabaseSyncError && err.code === 'network'
          ? 'offline'
          : 'error',
      );
      setFamilySyncErrorMx(msg);
      return { ok: false, messageMx: msg };
    } finally {
      syncInFlightRef.current = false;
    }
  }, [
    applyMergedPayload,
    buildCurrentPayload,
    childProfile?.nicknameMx,
    familySync.caregiverNameMx,
    familySync.deviceId,
    familySync.householdCode,
    refreshFcmRegistration,
  ]);

  const createFamilyHousehold = useCallback(async (): Promise<{
    readonly ok: boolean;
    readonly code?: string;
    readonly messageMx: string;
  }> => {
    const code = generateHouseholdCode();
    if (!supabaseSyncConfig.enabled) {
      const next: FamilySyncSession = {
        ...familySync,
        householdCode: code,
        pingChannelId: null,
      };
      setFamilySync(next);
      void savePersistedFamilySync(next);
      setFamilySyncStatus('local_only');
      return {
        ok: true,
        code,
        messageMx: `Código ${code} creado en modo local. Agrega las llaves de Supabase para sincronizar en la nube.`,
      };
    }
    setFamilySyncStatus('syncing');
    setFamilySyncErrorMx(null);
    try {
      const res = await supabaseSyncAdapter.createHousehold({
        code,
        deviceId: familySync.deviceId,
        caregiverNameMx: familySync.caregiverNameMx,
        payload: buildCurrentPayload(),
      });
      const next: FamilySyncSession = {
        ...familySync,
        householdCode: res.code,
        pingChannelId: res.pingChannelId,
        members: res.members,
        lastSyncedAtIso: res.updatedAtIso,
      };
      setFamilySync(next);
      await savePersistedFamilySync(next);
      setSyncQueue([]);
      await savePersistedSyncQueue([]);
      setFamilySyncStatus('synced');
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
      setFamilySyncStatus('error');
      setFamilySyncErrorMx(msg);
      return { ok: false, messageMx: msg };
    }
  }, [buildCurrentPayload, familySync]);

  const joinFamilyHousehold = useCallback(
    async (
      rawCode: string,
    ): Promise<{ readonly ok: boolean; readonly messageMx: string }> => {
      const code = normalizeHouseholdCode(rawCode);
      if (!isValidHouseholdCode(code)) {
        return {
          ok: false,
          messageMx: 'Escribe un código válido de 8 caracteres (ej. ABCD-2345).',
        };
      }
      if (!supabaseSyncConfig.enabled) {
        const next: FamilySyncSession = {
          ...familySync,
          householdCode: code,
          pingChannelId: null,
        };
        setFamilySync(next);
        await savePersistedFamilySync(next);
        setFamilySyncStatus('local_only');
        return {
          ok: true,
          messageMx: `Código ${code} guardado en modo local. Se sincronizará cuando la nube esté configurada.`,
        };
      }
      setFamilySyncStatus('syncing');
      setFamilySyncErrorMx(null);
      try {
        const remote = await supabaseSyncAdapter.joinHousehold({
          code,
          deviceId: familySync.deviceId,
          caregiverNameMx: familySync.caregiverNameMx,
        });
        const localPayload = buildCurrentPayload();
        const merged = remote.payload
          ? mergeFamilyPayloads(localPayload, remote.payload)
          : localPayload;
        const pushed = await supabaseSyncAdapter.pushHousehold({
          code: remote.code,
          deviceId: familySync.deviceId,
          caregiverNameMx: familySync.caregiverNameMx,
          payload: merged,
        });
        applyMergedPayload(merged);
        const next: FamilySyncSession = {
          ...familySync,
          householdCode: pushed.code,
          pingChannelId: pushed.pingChannelId,
          members: pushed.members,
          lastSyncedAtIso: pushed.updatedAtIso,
          deletedIds: merged.deletedIds
            ? [...merged.deletedIds]
            : familySync.deletedIds,
        };
        setFamilySync(next);
        await savePersistedFamilySync(next);
        setSyncQueue([]);
        await savePersistedSyncQueue([]);
        setFamilySyncStatus('synced');
        return {
          ok: true,
          messageMx: `✓ Conectado al hogar ${pushed.code}. Datos fusionados en tiempo real.`,
        };
      } catch (err) {
        const msg =
          err instanceof SupabaseSyncError
            ? err.message
            : 'No se pudo unir al hogar familiar.';
        setFamilySyncStatus('error');
        setFamilySyncErrorMx(msg);
        return { ok: false, messageMx: msg };
      }
    },
    [applyMergedPayload, buildCurrentPayload, familySync],
  );

  const leaveFamilyHousehold = useCallback(async () => {
    const next: FamilySyncSession = {
      ...familySync,
      householdCode: null,
      pingChannelId: null,
      members: [],
      lastSyncedAtIso: null,
    };
    setFamilySync(next);
    await savePersistedFamilySync(next);
    setFamilySyncStatus(supabaseSyncConfig.enabled ? 'idle' : 'local_only');
    setFamilySyncErrorMx(null);
    setFcmPushStatusMx(null);
  }, [familySync]);

  // Debounced auto-push when local mutations happen while linked to a household
  useEffect(() => {
    if (
      !hydrated ||
      !supabaseSyncConfig.enabled ||
      !familySync.householdCode ||
      syncQueue.length === 0
    ) {
      return;
    }
    const hasLiveTimer = syncQueue.some((q) => q.entityType === 'live_timer');
    const timer = setTimeout(() => {
      void syncFamilyNow();
    }, hasLiveTimer ? 50 : 400);
    return () => clearTimeout(timer);
  }, [
    hydrated,
    familySync.householdCode,
    syncQueue,
    syncFamilyNow,
  ]);

  // Register FCM push token when linked to a household
  useEffect(() => {
    if (!hydrated || !supabaseSyncConfig.enabled || !familySync.householdCode) {
      return;
    }
    void refreshFcmRegistration();
  }, [
    hydrated,
    notificationsEnabled,
    familySync.householdCode,
    refreshFcmRegistration,
  ]);

  const pullFamilyFromRemote = useCallback(async () => {
    if (!supabaseSyncConfig.enabled || !familySync.householdCode) {
      return;
    }
    if (syncQueue.length > 0) {
      await syncFamilyNow();
      return;
    }
    if (syncInFlightRef.current) {
      pullPendingRef.current = true;
      return;
    }
    syncInFlightRef.current = true;
    try {
      const localPayload = buildCurrentPayload();
      const remote = await supabaseSyncAdapter.joinHousehold({
        code: familySync.householdCode,
        deviceId: familySync.deviceId,
        caregiverNameMx: familySync.caregiverNameMx,
      });
      if (remote.payload) {
        const merged = mergeFamilyPayloads(localPayload, remote.payload);
        applyMergedPayload(merged);
        setFamilySync((prev) => {
          const next: FamilySyncSession = {
            ...prev,
            pingChannelId: remote.pingChannelId || prev.pingChannelId,
            members: remote.members,
            lastSyncedAtIso: remote.updatedAtIso || new Date().toISOString(),
            deletedIds: merged.deletedIds
              ? [...merged.deletedIds]
              : prev.deletedIds,
            checklistUpdates: merged.checklistUpdates ?? prev.checklistUpdates,
          };
          void savePersistedFamilySync(next);
          return next;
        });
      }
    } catch {
      // Ignore transient pull errors cleanly.
    } finally {
      syncInFlightRef.current = false;
      if (pullPendingRef.current) {
        pullPendingRef.current = false;
        setTimeout(() => {
          void pullFamilyRef.current();
        }, 100);
      }
    }
  }, [
    applyMergedPayload,
    buildCurrentPayload,
    familySync.caregiverNameMx,
    familySync.deviceId,
    familySync.householdCode,
    syncFamilyNow,
    syncQueue.length,
  ]);

  const pullFamilyRef = useRef(pullFamilyFromRemote);
  const refreshFcmRef = useRef(refreshFcmRegistration);
  const lastSyncedAtIsoRef = useRef<string | null>(familySync.lastSyncedAtIso);

  useEffect(() => {
    pullFamilyRef.current = pullFamilyFromRemote;
    refreshFcmRef.current = refreshFcmRegistration;
    lastSyncedAtIsoRef.current = familySync.lastSyncedAtIso;
  }, [
    pullFamilyFromRemote,
    refreshFcmRegistration,
    familySync.lastSyncedAtIso,
  ]);

  const checkRemotePing = useCallback(async () => {
    if (
      !supabaseSyncConfig.enabled ||
      !familySync.householdCode ||
      !familySync.pingChannelId
    ) {
      return;
    }
    try {
      const ping = await supabaseSyncAdapter.getHouseholdPing(
        familySync.pingChannelId,
      );
      if (!ping || ping.updatedByDevice === familySync.deviceId) return;
      const pingMs = Date.parse(ping.updatedAtIso);
      if (!Number.isFinite(pingMs)) return;
      const lastSynced = lastSyncedAtIsoRef.current;
      const lastSyncedMs = lastSynced ? Date.parse(lastSynced) : Number.NaN;
      if (!lastSynced || !Number.isFinite(lastSyncedMs) || pingMs > lastSyncedMs) {
        await pullFamilyRef.current();
      }
    } catch {
      // The WebSocket path remains primary; transient ping errors are retried.
    }
  }, [
    familySync.deviceId,
    familySync.householdCode,
    familySync.pingChannelId,
  ]);

  const checkRemotePingRef = useRef(checkRemotePing);
  useEffect(() => {
    checkRemotePingRef.current = checkRemotePing;
  }, [checkRemotePing]);

  // Realtime WebSocket subscription (stable deps so socket stays open) + foreground pull
  useEffect(() => {
    if (
      !hydrated ||
      !supabaseSyncConfig.enabled ||
      !familySync.pingChannelId ||
      !familySync.householdCode
    ) {
      return;
    }

    const unsubWs = supabaseSyncAdapter.subscribeToHouseholdPings({
      pingChannelId: familySync.pingChannelId,
      ownDeviceId: familySync.deviceId,
      onRemoteUpdate: () => {
        void pullFamilyRef.current();
      },
    });
    const appSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void checkRemotePingRef.current();
        void refreshFcmRef.current();
      }
    });
    void checkRemotePingRef.current();
    const pingFallback = setInterval(() => {
      if (AppState.currentState === 'active') {
        void checkRemotePingRef.current();
      }
    }, 2500);
    const foregroundFallback = setInterval(() => {
      if (AppState.currentState === 'active') {
        void pullFamilyRef.current();
      }
    }, 20_000);
    return () => {
      unsubWs();
      appSub.remove();
      clearInterval(pingFallback);
      clearInterval(foregroundFallback);
    };
  }, [
    hydrated,
    familySync.pingChannelId,
    familySync.householdCode,
    familySync.deviceId,
  ]);

  const exportFamilyBackup = useCallback(
    () =>
      exportFamilyBackupJson({
        exportedAtIso: new Date().toISOString(),
        childProfiles,
        activeChildId: childProfile?.id ?? null,
        dailyLogs,
        healthState,
      }),
    [childProfile?.id, childProfiles, dailyLogs, healthState],
  );

  const importFamilyBackup = useCallback(
    (rawJson: string) => {
      const parsed = parseFamilyBackupJson(rawJson);
      if (!parsed) {
        return {
          ok: false,
          messageMx: 'Respaldo no válido (revisa el formato JSON).',
        };
      }
      const mergedProfiles = mergeChildProfiles(
        childProfiles,
        parsed.childProfiles,
      );
      const mergedLogs = mergeDailyLogEntries(dailyLogs, parsed.dailyLogs);
      const mergedHealth = mergeHealthLogState(healthState, parsed.healthState);
      const activeProfile =
        childProfile ??
        (parsed.activeChildId
          ? mergedProfiles.find((p) => p.id === parsed.activeChildId)
          : undefined) ??
        mergedProfiles[0] ??
        null;

      setChildProfiles(mergedProfiles);
      setChildProfile(activeProfile);
      if (activeProfile) {
        setSelectedStageState(activeProfile.stageId);
      }
      setDailyLogs(mergedLogs);
      setHealthState(mergedHealth);
      void savePersistedChildProfiles(mergedProfiles, activeProfile);
      void savePersistedDailyLogs(mergedLogs);
      void savePersistedHealthState(mergedHealth);
      void refreshSnapshot();
      return {
        ok: true,
        messageMx: `✓ Respaldo fusionado: ${mergedProfiles.length} perfil(es) y ${mergedLogs.length} registros.`,
      };
    },
    [childProfile, childProfiles, dailyLogs, healthState, refreshSnapshot],
  );

  const palette = useMemo(() => getThemePalette(mode), [mode]);

  const isPro = IS_LAUNCH_FREE_ALL || entitlement.plan === 'pro';

  const canAccess = useCallback(
    (surface: AppSurface) =>
      canAccessSurface(isPro ? 'pro' : entitlement.plan, surface),
    [isPro, entitlement.plan],
  );

  const activateProPreview = useCallback((cycle: BillingCycle) => {
    const next: EntitlementState = {
      plan: 'pro',
      billingCycle: cycle,
      source: 'beta_preview',
      updatedAtIso: new Date().toISOString(),
    };
    setEntitlement(next);
    setAdPreview((prev) => ({ ...prev, plan: 'pro' }));
    setPaywallVisible(false);
    setPaywallContextMx(null);
    void savePersistedEntitlement(next);
    setStatusAnnouncement('Plan Pro activado en modo de prueba.');
  }, []);

  const redeemAdminProCode = useCallback(
    (rawCode: string): { readonly ok: boolean; readonly messageMx: string } => {
      const extraCode = process.env.EXPO_PUBLIC_ADMIN_PRO_CODE ?? null;
      if (!verifyAdminProCode(rawCode, extraCode)) {
        return {
          ok: false,
          messageMx: 'Código no válido. Verifica e intenta de nuevo.',
        };
      }
      const next: EntitlementState = {
        plan: 'pro',
        billingCycle: 'annual',
        source: 'admin_code',
        updatedAtIso: new Date().toISOString(),
      };
      setEntitlement(next);
      setAdPreview((prev) => ({ ...prev, plan: 'pro' }));
      setPaywallVisible(false);
      setPaywallContextMx(null);
      void savePersistedEntitlement(next);
      setStatusAnnouncement('Plan Pro activado con código de invitado.');
      return {
        ok: true,
        messageMx: '✓ Plan Pro activado con código de invitado.',
      };
    },
    [],
  );

  const revertToFreePlan = useCallback(() => {
    const next = createDefaultEntitlement(new Date().toISOString());
    setEntitlement(next);
    setAdPreview((prev) => ({ ...prev, plan: 'free' }));
    void savePersistedEntitlement(next);
    setStatusAnnouncement('Plan cambiado a Gratuito.');
  }, []);

  const openPaywall = useCallback((contextMx?: string) => {
    if (!SHOW_MONETIZATION_UI) {
      return;
    }
    setPaywallContextMx(contextMx ?? null);
    setPaywallVisible(true);
  }, []);

  const closePaywall = useCallback(() => {
    setPaywallVisible(false);
    setPaywallContextMx(null);
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({
      mode,
      palette,
      themeSchedule,
      setThemeSchedule,
      toggleMode,
      setMode,
      selectedStage,
      setSelectedStage,
      saveChildProfile,
      addChildProfile,
      selectChildProfile,
      onboardingAccepted,
      acceptOnboardingDisclaimer,
      deleteAccountAndData,
      seedDemoData,
      snapshotSummary,
      childProfile,
      childProfiles,
      lastDeletionResult,
      clearLastDeletionResult,
      dailyLogs,
      activeFeedTimer,
      activeSleepStartMs,
      addDailyLogEntry,
      deleteDailyLogEntry,
      startFeedTimer,
      togglePauseFeedTimer,
      saveActiveFeedTimer,
      cancelActiveFeedTimer,
      startSleepTimer,
      saveActiveSleepTimer,
      cancelSleepTimer,
      healthState,
      addTemperatureLog,
      deleteTemperatureLog,
      addMedicationLog,
      deleteMedicationLog,
      addGrowthLog,
      deleteGrowthLog,
      toggleVaccineCompleted,
      toggleMilestoneCompleted,
      pendingSyncCount: syncQueue.length,
      familySync,
      familySyncStatus,
      familySyncErrorMx,
      cloudSyncConfigured: supabaseSyncConfig.enabled,
      fcmPushStatusMx,
      liveTimersUpdatedByNameMx: liveTimersMeta?.updatedByNameMx ?? null,
      setCaregiverName,
      createFamilyHousehold,
      joinFamilyHousehold,
      syncFamilyNow,
      leaveFamilyHousehold,
      exportFamilyBackup,
      importFamilyBackup,
      statusAnnouncement,
      hydrated,
      iconsLoaded,
      adPreview,
      setAdPreview,
      entitlement,
      isPro,
      canAccess,
      activateProPreview,
      redeemAdminProCode,
      revertToFreePlan,
      paywallVisible,
      paywallContextMx,
      openPaywall,
      closePaywall,
      activeSurface,
      setActiveSurface,
      notificationsEnabled,
      enableNotifications,
      disableNotifications,
    }),
    [
      mode,
      palette,
      themeSchedule,
      setThemeSchedule,
      toggleMode,
      setMode,
      selectedStage,
      setSelectedStage,
      saveChildProfile,
      addChildProfile,
      selectChildProfile,
      onboardingAccepted,
      acceptOnboardingDisclaimer,
      deleteAccountAndData,
      seedDemoData,
      snapshotSummary,
      childProfile,
      childProfiles,
      lastDeletionResult,
      clearLastDeletionResult,
      dailyLogs,
      activeFeedTimer,
      activeSleepStartMs,
      addDailyLogEntry,
      deleteDailyLogEntry,
      startFeedTimer,
      togglePauseFeedTimer,
      saveActiveFeedTimer,
      cancelActiveFeedTimer,
      startSleepTimer,
      saveActiveSleepTimer,
      cancelSleepTimer,
      healthState,
      addTemperatureLog,
      deleteTemperatureLog,
      addMedicationLog,
      deleteMedicationLog,
      addGrowthLog,
      deleteGrowthLog,
      toggleVaccineCompleted,
      toggleMilestoneCompleted,
      syncQueue.length,
      familySync,
      familySyncStatus,
      familySyncErrorMx,
      fcmPushStatusMx,
      liveTimersMeta?.updatedByNameMx,
      setCaregiverName,
      createFamilyHousehold,
      joinFamilyHousehold,
      syncFamilyNow,
      leaveFamilyHousehold,
      exportFamilyBackup,
      importFamilyBackup,
      statusAnnouncement,
      hydrated,
      iconsLoaded,
      adPreview,
      entitlement,
      isPro,
      canAccess,
      activateProPreview,
      redeemAdminProCode,
      revertToFreePlan,
      paywallVisible,
      paywallContextMx,
      openPaywall,
      closePaywall,
      activeSurface,
      notificationsEnabled,
      enableNotifications,
      disableNotifications,
    ],
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useThemeContext(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (ctx === null) {
    throw new Error(
      'useThemeContext debe utilizarse dentro de un ThemeProvider.',
    );
  }
  return ctx;
}
