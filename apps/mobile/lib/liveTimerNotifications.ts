import {
  computeTimerElapsedSec,
  formatTimerClock,
  type ActiveFeedTimer,
} from '@baby-buddy/core';
import type * as NotifeeType from '@notifee/react-native';
import { isRunningInExpoGo } from 'expo';
import { Platform } from 'react-native';
import {
  cancelPersistedFeedTimer,
  cancelPersistedSleepTimer,
  enqueuePersistedLiveTimerActionSync,
  loadPersistedActiveFeedTimer,
  loadPersistedActiveSleepStartMs,
  loadPersistedChildProfile,
  loadPersistedFamilySync,
  loadPersistedLiveTimersMeta,
  pauseOrResumePersistedFeedTimer,
  pushPersistedHouseholdStateFromBackground,
  savePersistedFeedTimerEntry,
  savePersistedLiveTimersMeta,
  savePersistedSleepTimerEntry,
} from './localAdapter';

export const LIVE_TIMER_NOTIFICATION_ID = 'bbmx-live-timer';
const LIVE_TIMER_CHANNEL_ID = 'baby-buddy-live-timer-v2';

export const ACTION_PAUSE_FEED = 'bbmx_pause_feed';
export const ACTION_RESUME_FEED = 'bbmx_resume_feed';
export const ACTION_SAVE_FEED = 'bbmx_save_feed';
export const ACTION_CANCEL_FEED = 'bbmx_cancel_feed';
export const ACTION_SAVE_SLEEP = 'bbmx_save_sleep';
export const ACTION_CANCEL_SLEEP = 'bbmx_cancel_sleep';

interface ResolvedNotifee {
  readonly notifee: typeof NotifeeType.default;
  readonly importanceDefault: number;
  readonly actionPressType: number;
}

function isNativeNotifeeSupported(): boolean {
  return Platform.OS === 'android' && !isRunningInExpoGo();
}

async function getNotifeeModule(): Promise<ResolvedNotifee | null> {
  if (!isNativeNotifeeSupported()) return null;
  try {
    const raw = (await import('@notifee/react-native')) as unknown as {
      readonly default?: typeof NotifeeType.default & {
        readonly default?: typeof NotifeeType.default;
      };
      readonly AndroidImportance?: { readonly DEFAULT?: number };
      readonly EventType?: { readonly ACTION_PRESS?: number };
    };
    const candidate =
      raw?.default?.default ??
      raw?.default ??
      (raw as unknown as typeof NotifeeType.default);
    if (!candidate || typeof candidate.displayNotification !== 'function') {
      console.warn('[liveTimerNotifications] Notifee module missing displayNotification');
      return null;
    }
    return {
      notifee: candidate,
      importanceDefault: raw?.AndroidImportance?.DEFAULT ?? 3,
      actionPressType: raw?.EventType?.ACTION_PRESS ?? 2,
    };
  } catch (err) {
    console.warn('[liveTimerNotifications] Failed to load @notifee/react-native', err);
    return null;
  }
}

async function ensureLiveTimerChannel(resolved: ResolvedNotifee): Promise<void> {
  try {
    await resolved.notifee.createChannel({
      id: LIVE_TIMER_CHANNEL_ID,
      name: 'Cronómetros en vivo (toma y siesta)',
      importance: resolved.importanceDefault,
      vibration: false,
    });
  } catch (err) {
    console.warn('[liveTimerNotifications] createChannel failed', err);
  }
}

export async function syncLiveTimerNotification(opts: {
  readonly activeFeedTimer: ActiveFeedTimer | null;
  readonly activeSleepStartMs: number | null;
  readonly babyName?: string | null;
  readonly startedByNameMx?: string | null;
}): Promise<void> {
  if (!isNativeNotifeeSupported()) return;
  try {
    const resolved = await getNotifeeModule();
    if (!resolved) return;
    const { notifee } = resolved;

    const { activeFeedTimer, activeSleepStartMs, babyName, startedByNameMx } = opts;
    if (!activeFeedTimer && activeSleepStartMs === null) {
      await notifee.cancelNotification(LIVE_TIMER_NOTIFICATION_ID);
      return;
    }

    await ensureLiveTimerChannel(resolved);
    const bySuffix = startedByNameMx ? ` (${startedByNameMx})` : '';
    const nameSuffix = babyName ? ` · ${babyName}` : '';
    const now = Date.now();

    if (activeFeedTimer) {
      const sideLabel =
        activeFeedTimer.side === 'breast_left'
          ? 'Pecho izquierdo'
          : 'Pecho derecho';
      const elapsedSec = computeTimerElapsedSec(activeFeedTimer, now);

      if (activeFeedTimer.paused) {
        await notifee.displayNotification({
          id: LIVE_TIMER_NOTIFICATION_ID,
          title: `⏸ Toma en pausa${bySuffix}${nameSuffix}`,
          body: `${sideLabel} · ${formatTimerClock(elapsedSec)}`,
          android: {
            channelId: LIVE_TIMER_CHANNEL_ID,
            ongoing: true,
            onlyAlertOnce: true,
            showChronometer: false,
            pressAction: { id: 'default' },
            actions: [
              { title: '▶ Reanudar', pressAction: { id: ACTION_RESUME_FEED } },
              { title: '✓ Guardar', pressAction: { id: ACTION_SAVE_FEED } },
              { title: '✕ Descartar', pressAction: { id: ACTION_CANCEL_FEED } },
            ],
          },
        });
      } else {
        await notifee.displayNotification({
          id: LIVE_TIMER_NOTIFICATION_ID,
          title: `🍼 Toma en curso${bySuffix}${nameSuffix}`,
          body: `${sideLabel} · cronómetro activo`,
          android: {
            channelId: LIVE_TIMER_CHANNEL_ID,
            ongoing: true,
            onlyAlertOnce: true,
            showChronometer: true,
            chronometerDirection: 'up',
            timestamp: now - elapsedSec * 1000,
            pressAction: { id: 'default' },
            actions: [
              { title: '⏸ Pausar', pressAction: { id: ACTION_PAUSE_FEED } },
              { title: '✓ Guardar', pressAction: { id: ACTION_SAVE_FEED } },
              { title: '✕ Descartar', pressAction: { id: ACTION_CANCEL_FEED } },
            ],
          },
        });
      }
      return;
    }

    if (activeSleepStartMs !== null) {
      await notifee.displayNotification({
        id: LIVE_TIMER_NOTIFICATION_ID,
        title: `😴 Siesta en curso${bySuffix}${nameSuffix}`,
        body: 'Cronómetro de descanso activo',
        android: {
          channelId: LIVE_TIMER_CHANNEL_ID,
          ongoing: true,
          onlyAlertOnce: true,
          showChronometer: true,
          chronometerDirection: 'up',
          timestamp: activeSleepStartMs,
          pressAction: { id: 'default' },
          actions: [
            { title: '✓ Guardar siesta', pressAction: { id: ACTION_SAVE_SLEEP } },
            { title: '✕ Descartar', pressAction: { id: ACTION_CANCEL_SLEEP } },
          ],
        },
      });
    }
  } catch (err) {
    console.warn('[liveTimerNotifications] sync failed', err);
  }
}

let actionInFlight = false;

export async function handleLiveTimerAction(
  actionId: string,
): Promise<boolean> {
  if (actionInFlight) return false;
  actionInFlight = true;
  try {
    switch (actionId) {
      case ACTION_PAUSE_FEED:
      case ACTION_RESUME_FEED:
        await pauseOrResumePersistedFeedTimer();
        break;
      case ACTION_SAVE_FEED:
        await savePersistedFeedTimerEntry();
        break;
      case ACTION_CANCEL_FEED:
        await cancelPersistedFeedTimer();
        break;
      case ACTION_SAVE_SLEEP:
        await savePersistedSleepTimerEntry();
        break;
      case ACTION_CANCEL_SLEEP:
        await cancelPersistedSleepTimer();
        break;
      default:
        return false;
    }

    const [nextFeed, nextSleep, profile, session] = await Promise.all([
      loadPersistedActiveFeedTimer(),
      loadPersistedActiveSleepStartMs(),
      loadPersistedChildProfile(),
      loadPersistedFamilySync(),
    ]);
    await savePersistedLiveTimersMeta({
      updatedAtIso: new Date().toISOString(),
      updatedByDevice: session.deviceId,
      updatedByNameMx: session.caregiverNameMx,
    });
    const meta = await loadPersistedLiveTimersMeta();
    await syncLiveTimerNotification({
      activeFeedTimer: nextFeed,
      activeSleepStartMs: nextSleep,
      babyName: profile?.nicknameMx ?? null,
      startedByNameMx: meta?.updatedByNameMx ?? null,
    });
    await enqueuePersistedLiveTimerActionSync();
    await pushPersistedHouseholdStateFromBackground({ notifyTimers: true });
    return true;
  } finally {
    actionInFlight = false;
  }
}

let bgRegistered = false;

export function registerNotifeeBackgroundHandler(): void {
  if (!isNativeNotifeeSupported() || bgRegistered) return;
  bgRegistered = true;
  void getNotifeeModule()
    .then((resolved) => {
      if (!resolved) return;
      resolved.notifee.onBackgroundEvent(async ({ type, detail }) => {
        if (type === resolved.actionPressType && detail.pressAction?.id) {
          await handleLiveTimerAction(detail.pressAction.id);
        }
      });
    })
    .catch((err) => {
      console.warn('[liveTimerNotifications] onBackgroundEvent failed', err);
    });
}

export function subscribeNotifeeForegroundActions(
  onActionHandled: () => void,
): () => void {
  if (!isNativeNotifeeSupported()) {
    return () => {};
  }
  let cancelled = false;
  let unsubscribe: (() => void) | null = null;
  void getNotifeeModule()
    .then((resolved) => {
      if (!resolved || cancelled) return;
      unsubscribe = resolved.notifee.onForegroundEvent(({ type, detail }) => {
        if (type === resolved.actionPressType && detail.pressAction?.id) {
          void handleLiveTimerAction(detail.pressAction.id).then((handled) => {
            if (handled) {
              onActionHandled();
            }
          });
        }
      });
    })
    .catch((err) => {
      console.warn('[liveTimerNotifications] onForegroundEvent failed', err);
    });
  return () => {
    cancelled = true;
    unsubscribe?.();
  };
}
