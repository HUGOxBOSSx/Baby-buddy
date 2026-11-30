import type {
  FamilyBackupPayloadV1,
  FamilyMemberSummary,
  SyncedLiveTimers,
} from '../domain/syncQueue';
import {
  normalizeHouseholdCode,
  parseFamilyBackupJson,
} from '../domain/syncQueue';
import type { SupabaseSyncConfig } from './env';

export interface SupabaseHouseholdResponse {
  readonly code: string;
  readonly pingChannelId: string;
  readonly payload: FamilyBackupPayloadV1 | null;
  readonly members: readonly FamilyMemberSummary[];
  readonly updatedAtIso: string;
  readonly updatedByDevice: string | null;
}

export interface HouseholdPingState {
  readonly updatedAtIso: string;
  readonly updatedByDevice: string | null;
}

export class SupabaseSyncError extends Error {
  readonly code:
    | 'not_configured'
    | 'not_found'
    | 'conflict'
    | 'network'
    | 'server';

  constructor(
    code: 'not_configured' | 'not_found' | 'conflict' | 'network' | 'server',
    messageMx: string,
  ) {
    super(messageMx);
    this.name = 'SupabaseSyncError';
    this.code = code;
  }
}

function parseMembers(raw: unknown): readonly FamilyMemberSummary[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (m): m is FamilyMemberSummary =>
      typeof m === 'object' &&
      m !== null &&
      typeof (m as Record<string, unknown>).deviceId === 'string' &&
      typeof (m as Record<string, unknown>).caregiverNameMx === 'string' &&
      typeof (m as Record<string, unknown>).lastSeenAtIso === 'string',
  );
}

function parseHouseholdRpcRow(raw: unknown): SupabaseHouseholdResponse {
  const row = (Array.isArray(raw) ? raw[0] : raw) as
    | Record<string, unknown>
    | null
    | undefined;
  if (!row || typeof row !== 'object') {
    throw new SupabaseSyncError(
      'server',
      'Respuesta inesperada del servidor de sincronización.',
    );
  }
  const code =
    typeof row.code === 'string' ? normalizeHouseholdCode(row.code) : '';
  const pingChannelId =
    typeof row.ping_channel_id === 'string' ? row.ping_channel_id : '';
  const updatedAtIso =
    typeof row.updated_at === 'string'
      ? row.updated_at
      : new Date().toISOString();
  const updatedByDevice =
    typeof row.updated_by_device === 'string' ? row.updated_by_device : null;

  let payload: FamilyBackupPayloadV1 | null = null;
  if (row.payload !== null && row.payload !== undefined) {
    payload = parseFamilyBackupJson(
      typeof row.payload === 'string'
        ? row.payload
        : JSON.stringify(row.payload),
    );
  }

  return {
    code,
    pingChannelId,
    payload,
    members: parseMembers(row.members),
    updatedAtIso,
    updatedByDevice,
  };
}

export class SupabaseCloudSyncAdapter {
  private readonly config: SupabaseSyncConfig;
  private readonly fetchImpl: typeof fetch;

  constructor(
    config: SupabaseSyncConfig,
    fetchImpl: typeof fetch = (...args) => fetch(...args),
  ) {
    this.config = config;
    this.fetchImpl = fetchImpl;
  }

  isEnabled(): boolean {
    return (
      this.config.enabled &&
      Boolean(this.config.url) &&
      Boolean(this.config.anonKey)
    );
  }

  private async callRpc<T>(
    fnName: string,
    body: Record<string, unknown>,
  ): Promise<T> {
    if (!this.isEnabled() || !this.config.url || !this.config.anonKey) {
      throw new SupabaseSyncError(
        'not_configured',
        'La sincronización en la nube aún no está configurada en esta compilación.',
      );
    }

    const headers: Record<string, string> = {
      apikey: this.config.anonKey,
      'Content-Type': 'application/json',
    };
    if (this.config.anonKey.startsWith('eyJ')) {
      headers.Authorization = `Bearer ${this.config.anonKey}`;
    }

    let response: Response;
    try {
      response = await this.fetchImpl(
        `${this.config.url}/rest/v1/rpc/${fnName}`,
        {
          method: 'POST',
          headers,
          body: JSON.stringify(body),
        },
      );
    } catch {
      throw new SupabaseSyncError(
        'network',
        'Sin conexión a internet. Tus datos siguen guardados en este dispositivo.',
      );
    }

    if (!response.ok) {
      let errText = '';
      try {
        errText = await response.text();
      } catch {
        errText = '';
      }
      if (
        response.status === 404 ||
        /HOUSEHOLD_NOT_FOUND/i.test(errText)
      ) {
        throw new SupabaseSyncError(
          'not_found',
          'No encontramos ese código familiar. Verifica las 8 letras y números.',
        );
      }
      if (/HOUSEHOLD_EXISTS/i.test(errText)) {
        throw new SupabaseSyncError(
          'conflict',
          'Ese código ya existe. Intenta generar otro código.',
        );
      }
      throw new SupabaseSyncError(
        'server',
        'No se pudo completar la sincronización con la nube. Intenta de nuevo.',
      );
    }

    return (await response.json()) as T;
  }

  async createHousehold(params: {
    readonly code: string;
    readonly deviceId: string;
    readonly caregiverNameMx: string;
    readonly payload: FamilyBackupPayloadV1;
  }): Promise<SupabaseHouseholdResponse> {
    const raw = await this.callRpc<unknown>('bbmx_create_household', {
      p_code: normalizeHouseholdCode(params.code),
      p_device_id: params.deviceId,
      p_caregiver_name: params.caregiverNameMx,
      p_payload: params.payload,
    });
    return parseHouseholdRpcRow(raw);
  }

  async joinHousehold(params: {
    readonly code: string;
    readonly deviceId: string;
    readonly caregiverNameMx: string;
  }): Promise<SupabaseHouseholdResponse> {
    const raw = await this.callRpc<unknown>('bbmx_join_household', {
      p_code: normalizeHouseholdCode(params.code),
      p_device_id: params.deviceId,
      p_caregiver_name: params.caregiverNameMx,
    });
    return parseHouseholdRpcRow(raw);
  }

  async pushHousehold(params: {
    readonly code: string;
    readonly deviceId: string;
    readonly caregiverNameMx: string;
    readonly payload: FamilyBackupPayloadV1;
  }): Promise<SupabaseHouseholdResponse> {
    const raw = await this.callRpc<unknown>('bbmx_push_household', {
      p_code: normalizeHouseholdCode(params.code),
      p_device_id: params.deviceId,
      p_caregiver_name: params.caregiverNameMx,
      p_payload: params.payload,
    });
    return parseHouseholdRpcRow(raw);
  }

  async deleteHousehold(params: {
    readonly code: string;
    readonly deviceId: string;
  }): Promise<{ readonly deleted: boolean }> {
    const raw = await this.callRpc<unknown>('bbmx_delete_household', {
      p_code: normalizeHouseholdCode(params.code),
      p_device_id: params.deviceId,
    });
    return { deleted: Boolean(raw) };
  }

  async getHouseholdPing(
    pingChannelId: string,
  ): Promise<HouseholdPingState | null> {
    if (
      !this.isEnabled() ||
      !this.config.url ||
      !this.config.anonKey ||
      !pingChannelId
    ) {
      return null;
    }
    const raw = await this.callRpc<unknown>('bbmx_get_household_ping', {
      p_channel_id: pingChannelId,
    });
    const row = (Array.isArray(raw) ? raw[0] : raw) as
      | Record<string, unknown>
      | null
      | undefined;
    if (!row || typeof row.ping_updated_at !== 'string') return null;
    return {
      updatedAtIso: row.ping_updated_at,
      updatedByDevice:
        typeof row.ping_updated_by_device === 'string'
          ? row.ping_updated_by_device
          : null,
    };
  }

  async registerPushToken(params: {
    readonly code: string;
    readonly deviceId: string;
    readonly caregiverNameMx: string;
    readonly fcmToken: string;
  }): Promise<{ readonly registered: boolean }> {
    const raw = await this.callRpc<unknown>('bbmx_register_push_token', {
      p_code: normalizeHouseholdCode(params.code),
      p_device_id: params.deviceId,
      p_caregiver_name: params.caregiverNameMx,
      p_fcm_token: params.fcmToken,
    });
    return { registered: Boolean(raw) };
  }

  async notifyHouseholdTimers(params: {
    readonly code: string;
    readonly deviceId: string;
    readonly caregiverNameMx: string;
    readonly liveTimers: SyncedLiveTimers;
    readonly babyName?: string | null;
  }): Promise<void> {
    if (!this.isEnabled() || !this.config.url || !this.config.anonKey) {
      return;
    }
    const headers: Record<string, string> = {
      apikey: this.config.anonKey,
      'Content-Type': 'application/json',
    };
    if (this.config.anonKey.startsWith('eyJ')) {
      headers.Authorization = `Bearer ${this.config.anonKey}`;
    }
    try {
      await this.fetchImpl(
        `${this.config.url}/functions/v1/notify-family-timer`,
        {
          method: 'POST',
          headers,
          body: JSON.stringify({
            code: normalizeHouseholdCode(params.code),
            deviceId: params.deviceId,
            caregiverNameMx: params.caregiverNameMx,
            liveTimers: params.liveTimers,
            babyName: params.babyName ?? null,
          }),
        },
      );
    } catch {
      // Edge function is optional; ignore network or undeployed function errors cleanly.
    }
  }

  subscribeToHouseholdPings(params: {
    readonly pingChannelId: string;
    readonly ownDeviceId: string;
    readonly onRemoteUpdate: () => void;
  }): () => void {
    if (
      !this.isEnabled() ||
      !this.config.url ||
      !this.config.anonKey ||
      typeof WebSocket === 'undefined'
    ) {
      return () => {};
    }

    const wsBase = this.config.url.replace(/^http/i, 'ws');
    const wsUrl = `${wsBase}/realtime/v1/websocket?apikey=${encodeURIComponent(
      this.config.anonKey,
    )}&vsn=1.0.0`;

    let closed = false;
    let socket: WebSocket | null = null;
    let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let refCounter = 1;
    let openCount = 0;

    const clearTimers = () => {
      if (heartbeatTimer !== null) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = null;
      }
      if (reconnectTimer !== null) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
    };

    const connect = () => {
      if (closed) return;
      try {
        socket = new WebSocket(wsUrl);
      } catch {
        reconnectTimer = setTimeout(connect, 5000);
        return;
      }

      socket.onopen = () => {
        if (!socket || closed) return;
        const isReconnect = openCount > 0;
        openCount += 1;
        const joinRef = String(refCounter++);
        socket.send(
          JSON.stringify({
            topic: 'realtime:public:family_sync_pings',
            event: 'phx_join',
            payload: {
              config: {
                broadcast: { self: false },
                presence: { key: '' },
                postgres_changes: [
                  {
                    event: '*',
                    schema: 'public',
                    table: 'family_sync_pings',
                    filter: `channel_id=eq.${params.pingChannelId}`,
                  },
                ],
              },
            },
            ref: joinRef,
          }),
        );

        heartbeatTimer = setInterval(() => {
          if (socket && socket.readyState === WebSocket.OPEN) {
            socket.send(
              JSON.stringify({
                topic: 'phoenix',
                event: 'heartbeat',
                payload: {},
                ref: String(refCounter++),
              }),
            );
          }
        }, 25000);

        if (isReconnect) {
          params.onRemoteUpdate();
        }
      };

      socket.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as {
            readonly event?: string;
            readonly payload?: {
              readonly status?: string;
              readonly data?: {
                readonly record?: {
                  readonly updated_by_device?: string;
                };
              };
            };
          };
          if (msg.event === 'phx_reply' && msg.payload?.status !== 'ok') {
            socket?.close();
            return;
          }
          if (msg.event === 'postgres_changes') {
            const byDevice = msg.payload?.data?.record?.updated_by_device;
            if (!byDevice || byDevice !== params.ownDeviceId) {
              params.onRemoteUpdate();
            }
          }
        } catch {
          // Ignore malformed realtime frames.
        }
      };

      socket.onclose = () => {
        if (heartbeatTimer !== null) {
          clearInterval(heartbeatTimer);
          heartbeatTimer = null;
        }
        if (!closed) {
          reconnectTimer = setTimeout(connect, 5000);
        }
      };

      socket.onerror = () => {
        // onclose handles reconnect cleanly.
      };
    };

    connect();

    return () => {
      closed = true;
      clearTimers();
      if (socket) {
        try {
          socket.close();
        } catch {
          // ignore
        }
        socket = null;
      }
    };
  }
}
