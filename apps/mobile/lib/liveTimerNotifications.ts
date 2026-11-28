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
  loadPersistedActiveFeedTimer,
  loadPersistedActiveSleepStartMs,
  loadPersistedChildProfile,
  pauseOrResumePersistedFeedTimer,
  savePersistedFeedTimerEntry,
  savePersistedSleepTimerEntry,
} from './localAdapter';

export const LIVE_TIMER_NOTIFICATION_ID = 'bbmx-live-timer';
const LIVE_TIMER_CHANNEL_ID = 'baby-buddy-live-timer';

export const ACTION_PAUSE_FEED = 'bbmx_pause_feed';
export const ACTION_RESUME_FEED = 'bbmx_resume_feed';
export const ACTION_SAVE_FEED = 'bbmx_save_feed';
export const ACTION_CANCEL_FEED = 'bbmx_cancel_feed';
export const ACTION_SAVE_SLEEP = 'bbmx_save_sleep';
export const ACTION_CANCEL_SLEEP = 'bbmx_cancel_sleep';

function isNativeNotifeeSupported(): boolean {
  return Platform.OS === 'android' && !isRunningInExpoGo();
}

async function getNotifeeModule(): Promise<typeof NotifeeType | null> {
  if (!isNativeNotifeeSupported()) return null;
  try {
    const raw = (await import('@notifee/react-native')) as unknown as
      | (typeof NotifeeType & { readonly default?: typeof NotifeeType })
      | undefined;
    const mod = raw && 'default' in raw && raw.default ? raw.default : raw;
    return mod ?? null;
  } catch {
    return null;
  }
}

async function ensureLiveTimerChannel(mod: typeof NotifeeType): Promise<void> {
  try {
    await mod.default.createChannel({
      id: LIVE_TIMER_CHANNEL_ID,
      name: 'Cronómetros en vivo (toma y siesta)',
      importance: mod.AndroidImportance.LOW,
    });
  } catch {
    // Ignore channel errors on unsupported Android versions.
  }
}

export async function syncLiveTimerNotification(opts: {
  readonly activeFeedTimer: ActiveFeedTimer | null;
  readonly activeSleepStartMs: number | null;
  readonly babyName?: string | null;
}): Promise<void> {
  if (!isNativeNotifeeSupported()) return;
  try {
    const mod = await getNotifeeModule();
    if (!mod) return;
    const notifee = mod.default;

    const { activeFeedTimer, activeSleepStartMs, babyName } = opts;
    if (!activeFeedTimer && activeSleepStartMs === null) {
      await notifee.cancelNotification(LIVE_TIMER_NOTIFICATION_ID);
      return;
    }

    await ensureLiveTimerChannel(mod);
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
          title: `⏸ Toma en pausa${nameSuffix}`,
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
          title: `🍼 Toma en curso${nameSuffix}`,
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
        title: `😴 Siesta en curso${nameSuffix}`,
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
  } catch {
    // Ignore native errors cleanly.
  }
}

export async function handleLiveTimerAction(
  actionId: string,
): Promise<boolean> {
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

  const [nextFeed, nextSleep, profile] = await Promise.all([
    loadPersistedActiveFeedTimer(),
    loadPersistedActiveSleepStartMs(),
    loadPersistedChildProfile(),
  ]);
  await syncLiveTimerNotification({
    activeFeedTimer: nextFeed,
    activeSleepStartMs: nextSleep,
    babyName: profile?.nicknameMx ?? null,
  });
  return true;
}

let bgRegistered = false;

export function registerNotifeeBackgroundHandler(): void {
  if (!isNativeNotifeeSupported() || bgRegistered) return;
  bgRegistered = true;
  void getNotifeeModule()
    .then((mod) => {
      if (!mod) return;
      mod.default.onBackgroundEvent(async ({ type, detail }) => {
        if (type === mod.EventType.ACTION_PRESS && detail.pressAction?.id) {
          await handleLiveTimerAction(detail.pressAction.id);
        }
      });
    })
    .catch(() => {});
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
    .then((mod) => {
      if (!mod || cancelled) return;
      unsubscribe = mod.default.onForegroundEvent(({ type, detail }) => {
        if (type === mod.EventType.ACTION_PRESS && detail.pressAction?.id) {
          void handleLiveTimerAction(detail.pressAction.id).then((handled) => {
            if (handled) {
              onActionHandled();
            }
          });
        }
      });
    })
    .catch(() => {});
  return () => {
    cancelled = true;
    unsubscribe?.();
  };
}
