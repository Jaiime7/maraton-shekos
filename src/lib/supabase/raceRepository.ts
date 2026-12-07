import type {
  Checkpoint,
  CheckpointType,
  Coordinates,
  RaceEventLog,
  RaceEventLogType,
  RaceState,
  RaceStatus,
  TrackPoint,
  UserRole,
} from "@/types/marathon";
import { getSupabaseBrowserClient } from "./client";
import { INITIAL_MOCK_RACE_STATE, MOCK_CHECKPOINTS } from "./mocks";

export const RACE_STATE_ROW_ID = "main";

export interface CheckpointRow {
  id: string;
  kilometer: number;
  title: string;
  clue: string;
  lat: number;
  lng: number;
  radius_meters: number;
  type: CheckpointType;
  friend_name: string | null;
  friend_avatar_url: string | null;
  reward_or_game_title: string;
  reward_or_game_description: string;
  media_url: string | null;
}

export function mapRowToCheckpoint(row: CheckpointRow): Checkpoint {
  return {
    id: row.id,
    kilometer: row.kilometer,
    title: row.title,
    clue: row.clue,
    coordinates: { lat: row.lat, lng: row.lng },
    radiusMeters: row.radius_meters ?? 30,
    type: row.type,
    friendName:
      row.friend_name === "Guía" || row.friend_name === "Guia"
        ? "Jaime"
        : (row.friend_name ?? undefined),
    friendAvatarUrl: row.friend_avatar_url ?? undefined,
    rewardOrGameTitle: row.reward_or_game_title,
    rewardOrGameDescription: row.reward_or_game_description,
    mediaUrl: row.media_url ?? undefined,
  };
}

export async function fetchCheckpoints(): Promise<{
  checkpoints: Checkpoint[];
  source: "supabase" | "mock";
}> {
  const client = getSupabaseBrowserClient();
  if (!client) {
    return { checkpoints: MOCK_CHECKPOINTS, source: "mock" };
  }

  const { data, error } = await client
    .from("checkpoints")
    .select("*")
    .order("kilometer", { ascending: true })
    .returns<CheckpointRow[]>();

  if (error || !data || data.length === 0) {
    return { checkpoints: MOCK_CHECKPOINTS, source: "mock" };
  }

  return {
    checkpoints: data.map(mapRowToCheckpoint),
    source: "supabase",
  };
}

export interface RaceStateRow {
  id: string;
  status: RaceStatus;
  current_kilometer: number;
  completed_checkpoint_ids: string[] | null;
  current_lat: number | null;
  current_lng: number | null;
  distance_to_next_meters: number | null;
  started_at: string | null;
  finished_at: string | null;
  forced_checkpoint_id: string | null;
  forced_checkpoint_triggered_at: string | null;
  claimed_friends?: string[] | null;
  track_points?: TrackPoint[] | null;
  event_logs?: RaceEventLog[] | null;
  updated_at: string;
}

export function mapRowToRaceState(row: RaceStateRow): RaceState {
  const hasLocation =
    typeof row.current_lat === "number" && typeof row.current_lng === "number";

  return {
    status: row.status,
    progress: {
      currentKilometer: row.current_kilometer ?? 0,
      completedCheckpointIds: row.completed_checkpoint_ids ?? [],
      currentLocation: hasLocation
        ? { lat: row.current_lat as number, lng: row.current_lng as number }
        : null,
      distanceToNextMeters: row.distance_to_next_meters ?? null,
      startedAt: row.started_at ?? null,
      finishedAt: row.finished_at ?? null,
      updatedAt: row.updated_at,
    },
    forcedCheckpointEvent:
      row.forced_checkpoint_id && row.forced_checkpoint_triggered_at
        ? {
            checkpointId: row.forced_checkpoint_id,
            triggeredAt: row.forced_checkpoint_triggered_at,
          }
        : null,
  };
}

export function mapRaceStateToRowPatch(
  state: RaceState,
): Omit<RaceStateRow, "id"> {
  return {
    status: state.status,
    current_kilometer: state.progress.currentKilometer,
    completed_checkpoint_ids: state.progress.completedCheckpointIds,
    current_lat: state.progress.currentLocation?.lat ?? null,
    current_lng: state.progress.currentLocation?.lng ?? null,
    distance_to_next_meters: state.progress.distanceToNextMeters,
    started_at: state.progress.startedAt,
    finished_at: state.progress.finishedAt,
    forced_checkpoint_id: state.forcedCheckpointEvent?.checkpointId ?? null,
    forced_checkpoint_triggered_at:
      state.forcedCheckpointEvent?.triggeredAt ?? null,
    updated_at: state.progress.updatedAt,
  };
}

/**
 * GPS & race progress write rule: both the Km 0 Guide and the Couple (Fernando & Karla)
 * emit live updates as redundancy while running together. Friends stay strictly read-only.
 */
export function canEmitGuideUpdates(role: UserRole | null | undefined): boolean {
  return role === "guide" || role === "couple";
}

/**
 * Pure state transition helper used by both mock mode and Supabase writes.
 */
export function applyCheckpointUnlock(
  prev: RaceState,
  checkpoint: Checkpoint,
  allCheckpoints: Checkpoint[],
  nowIso: string = new Date().toISOString(),
): RaceState {
  if (prev.progress.completedCheckpointIds.includes(checkpoint.id)) {
    return prev;
  }

  const completedCheckpointIds = [
    ...prev.progress.completedCheckpointIds,
    checkpoint.id,
  ];
  const upcoming =
    allCheckpoints.find((cp) => !completedCheckpointIds.includes(cp.id)) ?? null;
  const isFinished = upcoming === null || checkpoint.type === "finish";

  return {
    ...prev,
    status: isFinished ? "finished" : "running",
    progress: {
      ...prev.progress,
      startedAt: prev.progress.startedAt ?? nowIso,
      finishedAt: isFinished ? nowIso : prev.progress.finishedAt,
      currentKilometer: Math.max(
        prev.progress.currentKilometer,
        checkpoint.kilometer,
      ),
      completedCheckpointIds,
      currentLocation: checkpoint.coordinates,
      distanceToNextMeters: upcoming
        ? Math.max(
            50,
            Math.round((upcoming.kilometer - checkpoint.kilometer) * 1000),
          )
        : 0,
      updatedAt: nowIso,
    },
  };
}

export async function fetchRaceState(): Promise<{
  state: RaceState;
  source: "supabase" | "mock";
}> {
  const client = getSupabaseBrowserClient();
  if (!client) {
    return { state: INITIAL_MOCK_RACE_STATE, source: "mock" };
  }

  const { data, error } = await client
    .from("race_state")
    .select("*")
    .eq("id", RACE_STATE_ROW_ID)
    .maybeSingle<RaceStateRow>();

  if (error || !data) {
    return { state: INITIAL_MOCK_RACE_STATE, source: "mock" };
  }

  return { state: mapRowToRaceState(data), source: "supabase" };
}

export interface RaceSubscriptionHandlers {
  onStateChange: (state: RaceState) => void;
  onStatusChange?: (connected: boolean) => void;
}

/**
 * Subscribes to live race_state updates over Supabase Realtime and re-fetches
 * automatically when the tab returns to foreground (visibilitychange).
 */
export function subscribeToRaceState({
  onStateChange,
  onStatusChange,
}: RaceSubscriptionHandlers): () => void {
  const client = getSupabaseBrowserClient();
  if (!client) {
    onStatusChange?.(false);
    return () => {};
  }

  const channelName = `marathon-race-state-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const channel = client
    .channel(channelName)
    .on(
      "postgres_changes",
      {
        event: "UPDATE",
        schema: "public",
        table: "race_state",
        filter: `id=eq.${RACE_STATE_ROW_ID}`,
      },
      (payload) => {
        const row = payload.new as RaceStateRow | undefined;
        if (row) {
          onStateChange(mapRowToRaceState(row));
        }
      },
    )
    .subscribe((status) => {
      onStatusChange?.(status === "SUBSCRIBED");
    });

  const handleVisibilityChange = () => {
    if (document.visibilityState === "visible") {
      void fetchRaceState().then(({ state, source }) => {
        if (source === "supabase") {
          onStateChange(state);
        }
      });
    }
  };

  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", handleVisibilityChange);
  }

  return () => {
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    }
    void client.removeChannel(channel);
  };
}

export interface WriteResult {
  ok: boolean;
  reason?: "forbidden_role" | "mock_mode" | "db_error";
}

export async function publishGuideLocation(
  role: UserRole | null | undefined,
  coords: Coordinates,
  distanceToNextMeters: number | null,
  currentKilometer?: number,
): Promise<WriteResult> {
  if (!canEmitGuideUpdates(role)) {
    return { ok: false, reason: "forbidden_role" };
  }

  const client = getSupabaseBrowserClient();
  if (!client) {
    return { ok: true, reason: "mock_mode" };
  }

  const patch: Partial<RaceStateRow> = {
    current_lat: coords.lat,
    current_lng: coords.lng,
    distance_to_next_meters: distanceToNextMeters,
    updated_at: new Date().toISOString(),
  };

  if (typeof currentKilometer === "number") {
    patch.current_kilometer = currentKilometer;
  }

  const { error } = await client
    .from("race_state")
    .update(patch)
    .eq("id", RACE_STATE_ROW_ID);

  return error ? { ok: false, reason: "db_error" } : { ok: true };
}

export async function publishRaceState(
  role: UserRole | null | undefined,
  nextState: RaceState,
): Promise<WriteResult> {
  if (!canEmitGuideUpdates(role)) {
    return { ok: false, reason: "forbidden_role" };
  }

  const client = getSupabaseBrowserClient();
  if (!client) {
    return { ok: true, reason: "mock_mode" };
  }

  const { error } = await client
    .from("race_state")
    .update(mapRaceStateToRowPatch(nextState))
    .eq("id", RACE_STATE_ROW_ID);

  return error ? { ok: false, reason: "db_error" } : { ok: true };
}

export async function fetchClaimedFriends(): Promise<string[]> {
  const client = getSupabaseBrowserClient();
  if (!client) return [];

  const { data, error } = await client
    .from("race_state")
    .select("claimed_friends")
    .eq("id", RACE_STATE_ROW_ID)
    .maybeSingle<{ claimed_friends?: string[] | null }>();

  if (error || !data || !Array.isArray(data.claimed_friends)) {
    return [];
  }

  return data.claimed_friends;
}

export function subscribeToClaimedFriends(
  onChange: (claimedFriends: string[]) => void,
): () => void {
  const client = getSupabaseBrowserClient();
  if (!client) return () => {};

  const channelName = `marathon-claimed-friends-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const channel = client
    .channel(channelName)
    .on(
      "postgres_changes",
      {
        event: "UPDATE",
        schema: "public",
        table: "race_state",
        filter: `id=eq.${RACE_STATE_ROW_ID}`,
      },
      (payload) => {
        const row = payload.new as { claimed_friends?: string[] | null } | undefined;
        if (row && Array.isArray(row.claimed_friends)) {
          onChange(row.claimed_friends);
        }
      },
    )
    .subscribe();

  return () => {
    void client.removeChannel(channel);
  };
}

const MAX_STORED_TRACK_POINTS = 2000;
const MAX_STORED_LOGS = 500;

/**
 * Appends a live GPS TrackPoint to race_state.track_points (best-effort,
 * never blocks the UI if the column hasn't been migrated yet).
 */
export async function appendTrackPoint(
  role: UserRole | null | undefined,
  point: TrackPoint,
): Promise<void> {
  if (!canEmitGuideUpdates(role)) return;
  const client = getSupabaseBrowserClient();
  if (!client) return;

  const { data } = await client
    .from("race_state")
    .select("track_points")
    .eq("id", RACE_STATE_ROW_ID)
    .maybeSingle<{ track_points?: TrackPoint[] | null }>();

  const existing = Array.isArray(data?.track_points) ? data.track_points : [];
  const next = [...existing, point].slice(-MAX_STORED_TRACK_POINTS);

  await client
    .from("race_state")
    .update({ track_points: next })
    .eq("id", RACE_STATE_ROW_ID);
}

/**
 * Appends a structured RaceEventLog to race_state.event_logs for post-race replay & audit.
 */
export async function appendRaceEventLog(
  role: UserRole | null | undefined,
  type: RaceEventLogType,
  message: string,
  extra?: {
    checkpointId?: string;
    meta?: Record<string, string | number | null>;
  },
): Promise<void> {
  if (!canEmitGuideUpdates(role) && role !== "staff") return;
  const client = getSupabaseBrowserClient();
  if (!client) return;

  const { data } = await client
    .from("race_state")
    .select("event_logs")
    .eq("id", RACE_STATE_ROW_ID)
    .maybeSingle<{ event_logs?: RaceEventLog[] | null }>();

  const existing = Array.isArray(data?.event_logs) ? data.event_logs : [];
  const entry: RaceEventLog = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    type,
    actorRole: role ?? undefined,
    checkpointId: extra?.checkpointId,
    message,
    meta: extra?.meta,
  };
  const next = [...existing, entry].slice(-MAX_STORED_LOGS);

  await client
    .from("race_state")
    .update({ event_logs: next })
    .eq("id", RACE_STATE_ROW_ID);
}
