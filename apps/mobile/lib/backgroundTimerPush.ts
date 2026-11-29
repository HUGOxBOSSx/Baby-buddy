import {
  parseActiveFeedTimer,
  type SyncedLiveTimers,
} from '@baby-buddy/core';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Platform } from 'react-native';
import { syncLiveTimerNotification } from './liveTimerNotifications';
import {
  loadPersistedChildProfile,
  loadPersistedFamilySync,
  loadPersistedLiveTimersMeta,
  savePersistedActiveFeedTimer,
  savePersistedActiveSleepStartMs,
  savePersistedLiveTimersMeta,
  supabaseSyncAdapter,
  supabaseSyncConfig,
} from './localAdapter';

export const BACKGROUND_TIMER_PUSH_TASK = 'BBMX_BACKGROUND_TIMER_PUSH';

function isNativeFcmSupported(): boolean {
  return (
    Platform.OS === 'android' &&
    Constants.executionEnvironment !== ExecutionEnvironment.StoreClient
  );
}

function parseSyncedLiveTimersPayload(raw: unknown): SyncedLiveTimers | null {
  try {
    const obj =
      typeof raw === 'string'
        ? (JSON.parse(raw) as Record<string, unknown>)
        : (raw as Record<string, unknown> | null);
    if (!obj || typeof obj !== 'object') return null;
    if (
      typeof obj.updatedAtIso !== 'string' ||
      typeof obj.updatedByDevice !== 'string' ||
      typeof obj.updatedByNameMx !== 'string'
    ) {
      return null;
    }
    const activeFeedTimer =
      obj.activeFeedTimer && typeof obj.activeFeedTimer === 'object'
        ? parseActiveFeedTimer(JSON.stringify(obj.activeFeedTimer))
        : null;
    const activeSleepStartMs =
      typeof obj.activeSleepStartMs === 'number' &&
      Number.isFinite(obj.activeSleepStartMs)
        ? obj.activeSleepStartMs
        : null;
    return {
      updatedAtIso: obj.updatedAtIso,
      updatedByDevice: obj.updatedByDevice,
      updatedByNameMx: obj.updatedByNameMx,
      activeFeedTimer,
      activeSleepStartMs,
    };
  } catch {
    return null;
  }
}

let taskRegistered = false;

export function registerBackgroundTimerPushTask(): void {
  if (!isNativeFcmSupported() || taskRegistered) return;
  taskRegistered = true;

  void Promise.all([
    import('expo-task-manager'),
    import('expo-notifications'),
  ])
    .then(([TaskManager, Notifications]) => {
      if (!TaskManager.isTaskDefined(BACKGROUND_TIMER_PUSH_TASK)) {
        TaskManager.defineTask(BACKGROUND_TIMER_PUSH_TASK, async ({ data }) => {
          try {
            const payload = data as
              | { readonly data?: Record<string, unknown> }
              | undefined;
            const rawData = payload?.data;
            if (!rawData || rawData.type !== 'live_timer_sync') return;

            const timers = parseSyncedLiveTimersPayload(rawData.liveTimers);
            if (!timers) return;

            const [session, currentMeta, profile] = await Promise.all([
              loadPersistedFamilySync(),
              loadPersistedLiveTimersMeta(),
              loadPersistedChildProfile(),
            ]);
            if (timers.updatedByDevice === session.deviceId) return;
            if (
              currentMeta &&
              currentMeta.updatedAtIso >= timers.updatedAtIso
            ) {
              return;
            }

            await Promise.all([
              savePersistedActiveFeedTimer(timers.activeFeedTimer),
              savePersistedActiveSleepStartMs(timers.activeSleepStartMs),
              savePersistedLiveTimersMeta({
                updatedAtIso: timers.updatedAtIso,
                updatedByDevice: timers.updatedByDevice,
                updatedByNameMx: timers.updatedByNameMx,
              }),
            ]);

            const babyName =
              typeof rawData.babyName === 'string' && rawData.babyName.trim()
                ? rawData.babyName.trim()
                : (profile?.nicknameMx ?? null);

            await syncLiveTimerNotification({
              activeFeedTimer: timers.activeFeedTimer,
              activeSleepStartMs: timers.activeSleepStartMs,
              babyName,
              startedByNameMx: timers.updatedByNameMx,
            });
          } catch (err) {
            console.warn('[backgroundTimerPush] task failed', err);
          }
        });
      }
      void Notifications.registerTaskAsync(BACKGROUND_TIMER_PUSH_TASK).catch(
        () => {},
      );
    })
    .catch(() => {});
}

export async function registerFcmDeviceTokenIfAvailable(params: {
  readonly code: string;
  readonly deviceId: string;
  readonly caregiverNameMx: string;
}): Promise<void> {
  if (!isNativeFcmSupported() || !supabaseSyncConfig.enabled) return;
  try {
    const Notifications = await import('expo-notifications');
    const tokenRes = await Notifications.getDevicePushTokenAsync();
    const fcmToken =
      typeof tokenRes?.data === 'string' ? tokenRes.data.trim() : '';
    if (!fcmToken) return;
    await supabaseSyncAdapter.registerPushToken({
      code: params.code,
      deviceId: params.deviceId,
      caregiverNameMx: params.caregiverNameMx,
      fcmToken,
    });
  } catch {
    // Firebase google-services.json not configured yet or device offline; ignore cleanly.
  }
}
