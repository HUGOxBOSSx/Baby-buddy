import {
  parseActiveFeedTimer,
  type SyncedLiveTimers,
} from '@baby-buddy/core';
import { isRunningInExpoGo } from 'expo';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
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
  return Platform.OS === 'android' && !isRunningInExpoGo();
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

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function tryParseJsonRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value !== 'string') return null;
  try {
    return asRecord(JSON.parse(value));
  } catch {
    return null;
  }
}

function extractPushData(data: unknown): Record<string, unknown> | null {
  const payload = asRecord(data);
  if (!payload) return null;

  const directData = asRecord(payload.data);
  if (directData && directData.type === 'live_timer_sync') {
    return directData;
  }

  const parsedDataString = tryParseJsonRecord(payload.dataString);
  if (parsedDataString && parsedDataString.type === 'live_timer_sync') {
    return parsedDataString;
  }

  const notification = asRecord(payload.notification);
  const notifData = asRecord(notification?.data);
  if (notifData && notifData.type === 'live_timer_sync') {
    return notifData;
  }

  const notifRequest = asRecord(notification?.request);
  const notifContent = asRecord(notifRequest?.content);
  const contentData = asRecord(notifContent?.data);
  if (contentData && contentData.type === 'live_timer_sync') {
    return contentData;
  }

  const notifTrigger = asRecord(notifRequest?.trigger);
  const remoteMsg = asRecord(notifTrigger?.remoteMessage);
  const remoteMsgData = asRecord(remoteMsg?.data);
  if (remoteMsgData && remoteMsgData.type === 'live_timer_sync') {
    return remoteMsgData;
  }

  if (payload.type === 'live_timer_sync') {
    return payload;
  }

  return (
    directData ??
    parsedDataString ??
    notifData ??
    contentData ??
    remoteMsgData
  );
}

export async function handleIncomingTimerPushData(
  data: unknown,
): Promise<boolean> {
  try {
    const rawData = extractPushData(data);
    if (!rawData || rawData.type !== 'live_timer_sync') return false;

    const timers = parseSyncedLiveTimersPayload(rawData.liveTimers);
    if (!timers) return false;

    const [session, currentMeta, profile] = await Promise.all([
      loadPersistedFamilySync(),
      loadPersistedLiveTimersMeta(),
      loadPersistedChildProfile(),
    ]);
    if (timers.updatedByDevice === session.deviceId) return false;
    const isClearing =
      timers.activeFeedTimer === null && timers.activeSleepStartMs === null;
    if (
      currentMeta &&
      currentMeta.updatedAtIso >= timers.updatedAtIso &&
      !(isClearing && currentMeta.updatedByDevice !== timers.updatedByDevice)
    ) {
      return false;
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
    return true;
  } catch (err) {
    console.warn('[backgroundTimerPush] handleIncomingTimerPushData failed', err);
    return false;
  }
}

let taskRegistered = false;

export function registerBackgroundTimerPushTask(): void {
  if (!isNativeFcmSupported() || taskRegistered) return;
  taskRegistered = true;

  try {
    if (!TaskManager.isTaskDefined(BACKGROUND_TIMER_PUSH_TASK)) {
      TaskManager.defineTask(BACKGROUND_TIMER_PUSH_TASK, async ({ data }) => {
        await handleIncomingTimerPushData(data);
      });
    }
    void Notifications.registerTaskAsync(BACKGROUND_TIMER_PUSH_TASK).catch(
      () => {},
    );
  } catch (err) {
    console.warn('[backgroundTimerPush] register task failed', err);
  }
}

export function subscribeForegroundTimerPush(
  onTimersApplied: () => void,
): () => void {
  if (!isNativeFcmSupported()) {
    return () => {};
  }
  const sub = Notifications.addNotificationReceivedListener((notification) => {
    void handleIncomingTimerPushData({ notification }).then((applied) => {
      if (applied) {
        onTimersApplied();
      }
    });
  });
  return () => {
    sub.remove();
  };
}

export interface FcmRegistrationResult {
  readonly ok: boolean;
  readonly errorMx?: string;
}

export async function registerFcmDeviceTokenIfAvailable(params: {
  readonly code: string;
  readonly deviceId: string;
  readonly caregiverNameMx: string;
}): Promise<FcmRegistrationResult> {
  if (!isNativeFcmSupported()) {
    return { ok: false, errorMx: 'Solo disponible en Android compilado.' };
  }
  if (!supabaseSyncConfig.enabled) {
    return { ok: false, errorMx: 'Sincronización en la nube no configurada.' };
  }
  try {
    await Notifications.registerTaskAsync(BACKGROUND_TIMER_PUSH_TASK).catch(
      () => {},
    );
    const tokenRes = await Notifications.getDevicePushTokenAsync();
    const fcmToken =
      typeof tokenRes?.data === 'string' ? tokenRes.data.trim() : '';
    if (!fcmToken) {
      return { ok: false, errorMx: 'Firebase no devolvió token de dispositivo.' };
    }
    const res = await supabaseSyncAdapter.registerPushToken({
      code: params.code,
      deviceId: params.deviceId,
      caregiverNameMx: params.caregiverNameMx,
      fcmToken,
    });
    if (!res.registered) {
      return {
        ok: false,
        errorMx: 'El hogar no aceptó el registro del dispositivo.',
      };
    }
    return { ok: true };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Error al obtener token FCM.';
    console.warn('[backgroundTimerPush] registerFcmDeviceToken failed', message);
    return { ok: false, errorMx: message };
  }
}
