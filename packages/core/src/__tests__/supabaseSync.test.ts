import { describe, expect, it } from 'vitest';
import { loadSupabaseSyncConfig } from '../adapters/env';
import {
  SupabaseCloudSyncAdapter,
  SupabaseSyncError,
} from '../adapters/supabaseSync';
import { EMPTY_HEALTH_LOG_STATE } from '../domain/healthLog';
import {
  generateHouseholdCode,
  isValidHouseholdCode,
  mergeFamilyPayloads,
  normalizeHouseholdCode,
  type FamilyBackupPayloadV1,
} from '../domain/syncQueue';

describe('family sync domain & SupabaseCloudSyncAdapter', () => {
  it('generates and normalizes 8-character household codes', () => {
    const code = generateHouseholdCode();
    expect(isValidHouseholdCode(code)).toBe(true);
    expect(normalizeHouseholdCode('ab34 cd56')).toBe('AB34-CD56');
    expect(isValidHouseholdCode('ab34cd56')).toBe(true);
    expect(isValidHouseholdCode('123')).toBe(false);
  });

  it('merges family payloads while respecting deletedIds tombstones', () => {
    const local: FamilyBackupPayloadV1 = {
      schemaVersion: 1,
      exportedAtIso: '2026-11-28T10:00:00.000Z',
      childProfiles: [],
      activeChildId: null,
      dailyLogs: [
        {
          id: 'log-1',
          kind: 'feed',
          timestampIso: '2026-11-28T09:00:00.000Z',
          feedType: 'breast_left',
          durationSec: 900,
        },
        {
          id: 'log-2',
          kind: 'diaper',
          timestampIso: '2026-11-28T09:30:00.000Z',
          diaperKind: 'wet',
        },
      ],
      healthState: EMPTY_HEALTH_LOG_STATE,
      deletedIds: ['log-1'],
    };

    const incoming: FamilyBackupPayloadV1 = {
      schemaVersion: 1,
      exportedAtIso: '2026-11-28T10:05:00.000Z',
      childProfiles: [],
      activeChildId: null,
      dailyLogs: [
        {
          id: 'log-1',
          kind: 'feed',
          timestampIso: '2026-11-28T09:00:00.000Z',
          feedType: 'breast_left',
          durationSec: 900,
        },
        {
          id: 'log-3',
          kind: 'sleep',
          timestampIso: '2026-11-28T10:00:00.000Z',
          durationSec: 2400,
        },
      ],
      healthState: EMPTY_HEALTH_LOG_STATE,
    };

    const merged = mergeFamilyPayloads(local, incoming);
    expect(merged.dailyLogs.map((l) => l.id)).toEqual(['log-3', 'log-2']);
    expect(merged.deletedIds).toContain('log-1');
  });

  it('loads SupabaseSyncConfig cleanly for offline, empty, and configured envs', () => {
    expect(loadSupabaseSyncConfig({}).enabled).toBe(false);
    expect(
      loadSupabaseSyncConfig({
        NEXT_PUBLIC_APP_MODE: 'offline',
        EXPO_PUBLIC_SUPABASE_URL: 'https://example.invalid',
        EXPO_PUBLIC_SUPABASE_ANON_KEY: 'anon-key',
      }).enabled,
    ).toBe(false);

    const enabledCfg = loadSupabaseSyncConfig({
      EXPO_PUBLIC_SUPABASE_URL: 'https://example.invalid/',
      EXPO_PUBLIC_SUPABASE_ANON_KEY: 'anon-key',
    });
    expect(enabledCfg).toEqual({
      enabled: true,
      url: 'https://example.invalid',
      anonKey: 'anon-key',
    });
  });

  it('calls Supabase RPCs for create, join, push, and delete', async () => {
    const calls: string[] = [];
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      calls.push(url);
      if (url.endsWith('bbmx_delete_household')) {
        return new Response('true', { status: 200 });
      }
      if (url.endsWith('bbmx_join_household')) {
        return new Response(JSON.stringify({ message: 'HOUSEHOLD_NOT_FOUND' }), {
          status: 404,
        });
      }
      return new Response(
        JSON.stringify({
          code: 'ABCD-2345',
          ping_channel_id: 'ping-123',
          payload: {
            schemaVersion: 1,
            exportedAtIso: '2026-11-28T10:00:00.000Z',
            childProfiles: [],
            activeChildId: null,
            dailyLogs: [],
            healthState: EMPTY_HEALTH_LOG_STATE,
          },
          members: [
            {
              deviceId: 'dev-1',
              caregiverNameMx: 'Mamá',
              lastSeenAtIso: '2026-11-28T10:00:00.000Z',
            },
          ],
          updated_at: '2026-11-28T10:00:00.000Z',
          updated_by_device: 'dev-1',
        }),
        { status: 200 },
      );
    };

    const adapter = new SupabaseCloudSyncAdapter(
      {
        enabled: true,
        url: 'https://example.invalid',
        anonKey: 'anon-key',
      },
      mockFetch,
    );

    const created = await adapter.createHousehold({
      code: 'ABCD-2345',
      deviceId: 'dev-1',
      caregiverNameMx: 'Mamá',
      payload: {
        schemaVersion: 1,
        exportedAtIso: '2026-11-28T10:00:00.000Z',
        childProfiles: [],
        activeChildId: null,
        dailyLogs: [],
        healthState: EMPTY_HEALTH_LOG_STATE,
      },
    });
    expect(created.code).toBe('ABCD-2345');
    expect(created.pingChannelId).toBe('ping-123');
    expect(created.members).toHaveLength(1);

    await expect(
      adapter.joinHousehold({
        code: 'ZZZZ-9999',
        deviceId: 'dev-2',
        caregiverNameMx: 'Papá',
      }),
    ).rejects.toBeInstanceOf(SupabaseSyncError);

    const del = await adapter.deleteHousehold({
      code: 'ABCD-2345',
      deviceId: 'dev-1',
    });
    expect(del.deleted).toBe(true);
    expect(calls).toHaveLength(3);
  });

  it('merges liveTimers using latest updatedAtIso and calls registerPushToken / notifyHouseholdTimers', async () => {
    const local: FamilyBackupPayloadV1 = {
      schemaVersion: 1,
      exportedAtIso: '2026-11-28T10:00:00.000Z',
      childProfiles: [],
      activeChildId: null,
      dailyLogs: [],
      healthState: EMPTY_HEALTH_LOG_STATE,
      liveTimers: {
        updatedAtIso: '2026-11-28T10:00:00.000Z',
        updatedByDevice: 'dev-1',
        updatedByNameMx: 'Mamá',
        activeFeedTimer: {
          side: 'breast_left',
          startedAtMs: 1_700_000_000_000,
          accumulatedSec: 0,
          paused: false,
        },
        activeSleepStartMs: null,
      },
    };
    const incomingCleared: FamilyBackupPayloadV1 = {
      schemaVersion: 1,
      exportedAtIso: '2026-11-28T10:05:00.000Z',
      childProfiles: [],
      activeChildId: null,
      dailyLogs: [],
      healthState: EMPTY_HEALTH_LOG_STATE,
      liveTimers: {
        updatedAtIso: '2026-11-28T10:05:00.000Z',
        updatedByDevice: 'dev-2',
        updatedByNameMx: 'Papá',
        activeFeedTimer: null,
        activeSleepStartMs: 1_700_000_100_000,
      },
    };
    const merged = mergeFamilyPayloads(local, incomingCleared);
    expect(merged.liveTimers?.updatedByNameMx).toBe('Papá');
    expect(merged.liveTimers?.activeFeedTimer).toBeNull();
    expect(merged.liveTimers?.activeSleepStartMs).toBe(1_700_000_100_000);

    const calledUrls: string[] = [];
    const mockFetch: typeof fetch = async (input) => {
      calledUrls.push(String(input));
      return new Response('true', { status: 200 });
    };
    const adapter = new SupabaseCloudSyncAdapter(
      { enabled: true, url: 'https://example.invalid', anonKey: 'sb_publishable_test' },
      mockFetch,
    );
    const reg = await adapter.registerPushToken({
      code: 'ABCD-2345',
      deviceId: 'dev-1',
      caregiverNameMx: 'Mamá',
      fcmToken: 'fcm-token-123',
    });
    expect(reg.registered).toBe(true);
    await adapter.notifyHouseholdTimers({
      code: 'ABCD-2345',
      deviceId: 'dev-1',
      caregiverNameMx: 'Mamá',
      liveTimers: local.liveTimers!,
      babyName: 'Daniela',
    });
    expect(calledUrls).toEqual([
      'https://example.invalid/rest/v1/rpc/bbmx_register_push_token',
      'https://example.invalid/functions/v1/notify-family-timer',
    ]);
  });

  it('clears activeFeedTimer when deterministic feed-<startedAtMs> entry already exists even with clock skew', () => {
    const startedAtMs = 1_700_000_000_000;
    const papaAheadClock: FamilyBackupPayloadV1 = {
      schemaVersion: 1,
      exportedAtIso: '2026-11-28T10:05:00.000Z',
      childProfiles: [],
      activeChildId: null,
      dailyLogs: [],
      healthState: EMPTY_HEALTH_LOG_STATE,
      liveTimers: {
        updatedAtIso: '2026-11-28T10:05:00.000Z',
        updatedByDevice: 'dev-papa',
        updatedByNameMx: 'Papá',
        activeFeedTimer: {
          side: 'breast_left',
          startedAtMs,
          accumulatedSec: 0,
          paused: false,
        },
        activeSleepStartMs: null,
      },
    };
    const mamaSavedWithEarlierClock: FamilyBackupPayloadV1 = {
      schemaVersion: 1,
      exportedAtIso: '2026-11-28T10:02:00.000Z',
      childProfiles: [],
      activeChildId: null,
      dailyLogs: [
        {
          id: `feed-${startedAtMs}`,
          kind: 'feed',
          timestampIso: '2026-11-28T10:02:00.000Z',
          feedType: 'breast_left',
          durationSec: 120,
        },
      ],
      healthState: EMPTY_HEALTH_LOG_STATE,
      liveTimers: {
        updatedAtIso: '2026-11-28T10:02:00.000Z',
        updatedByDevice: 'dev-mama',
        updatedByNameMx: 'Mamá',
        activeFeedTimer: null,
        activeSleepStartMs: null,
      },
    };
    const merged = mergeFamilyPayloads(
      papaAheadClock,
      mamaSavedWithEarlierClock,
    );
    expect(merged.dailyLogs).toHaveLength(1);
    expect(merged.liveTimers?.activeFeedTimer).toBeNull();
  });


  it('reads a lightweight household ping without updating membership', async () => {
    let requestedUrl = '';
    const mockFetch: typeof fetch = async (input) => {
      requestedUrl = String(input);
      return new Response(
        JSON.stringify([
          {
            ping_updated_at: '2026-11-30T20:10:00.000Z',
            ping_updated_by_device: 'dev-papa',
          },
        ]),
        { status: 200 },
      );
    };
    const adapter = new SupabaseCloudSyncAdapter(
      { enabled: true, url: 'https://example.invalid', anonKey: 'sb_publishable_test' },
      mockFetch,
    );
    const ping = await adapter.getHouseholdPing('08c0316b-b7e8-4a5d-802f-979ca3377638');
    expect(ping?.updatedByDevice).toBe('dev-papa');
    expect(ping?.updatedAtIso).toBe('2026-11-30T20:10:00.000Z');
    expect(requestedUrl).toContain('/rest/v1/rpc/bbmx_get_household_ping');
  });

});
