import { timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";
import {
  mapRowToCheckpoint,
  MOCK_CHECKPOINTS,
  RACE_STATE_ROW_ID,
  type CheckpointRow,
  type RaceStateRow,
} from "@/lib/supabase";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import type {
  Checkpoint,
  CheckpointSelfie,
  RaceEventLog,
  SavedRaceSessionSummary,
  TrackPoint,
} from "@/types/marathon";

interface RaceSessionRow {
  id: string;
  name: string;
  started_at: string | null;
  finished_at: string | null;
  total_duration_seconds: number;
  total_distance_km: number;
  checkpoints: Checkpoint[] | null;
  track_points: TrackPoint[] | null;
  event_logs: RaceEventLog[] | null;
  selfies: CheckpointSelfie[] | null;
  created_at: string;
}

interface CheckpointSelfieRow {
  checkpoint_id: string;
  friend_name: string | null;
  photo_data: string;
  taken_at: string;
}

function isValidPin(providedPin: string, expectedPin: string): boolean {
  const a = Buffer.from(providedPin);
  const b = Buffer.from(expectedPin);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function toSummary(row: RaceSessionRow): SavedRaceSessionSummary {
  return {
    id: row.id,
    name: row.name,
    startedAt: row.started_at,
    finishedAt: row.finished_at,
    totalDurationSeconds: row.total_duration_seconds ?? 0,
    totalDistanceKm: row.total_distance_km ?? 0,
    checkpointCount: Array.isArray(row.checkpoints)
      ? row.checkpoints.length
      : 0,
    selfieCount: Array.isArray(row.selfies) ? row.selfies.length : 0,
    trackPointCount: Array.isArray(row.track_points)
      ? row.track_points.length
      : 0,
    logCount: Array.isArray(row.event_logs) ? row.event_logs.length : 0,
    createdAt: row.created_at,
  };
}

export async function GET() {
  const serverClient = getSupabaseServerClient();
  if (!serverClient) {
    return NextResponse.json({ ok: true, mode: "mock", sessions: [] });
  }

  const { data, error } = await serverClient
    .from("race_sessions")
    .select(
      "id, name, started_at, finished_at, total_duration_seconds, total_distance_km, checkpoints, track_points, event_logs, selfies, created_at",
    )
    .order("created_at", { ascending: false })
    .returns<RaceSessionRow[]>();

  if (error || !data) {
    return NextResponse.json({ ok: true, mode: "fallback", sessions: [] });
  }

  return NextResponse.json({
    ok: true,
    mode: "supabase",
    sessions: data.map(toSummary),
  });
}

export async function POST(request: Request) {
  let body: {
    pin?: unknown;
    name?: unknown;
    autoSaveOnFinish?: unknown;
  };

  try {
    body = (await request.json()) as {
      pin?: unknown;
      name?: unknown;
      autoSaveOnFinish?: unknown;
    };
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON body." },
      { status: 400 },
    );
  }

  const isAutoSave = body.autoSaveOnFinish === true;
  if (!isAutoSave) {
    const expectedPin = process.env.STAFF_PIN;
    if (
      !expectedPin ||
      typeof body.pin !== "string" ||
      !isValidPin(body.pin, expectedPin)
    ) {
      return NextResponse.json(
        { ok: false, error: "Invalid Staff PIN." },
        { status: 401 },
      );
    }
  }

  const serverClient = getSupabaseServerClient();
  if (!serverClient) {
    return NextResponse.json(
      { ok: false, error: "Supabase is not configured." },
      { status: 500 },
    );
  }

  // 1. Read active race_state (with track_points & event_logs)
  const { data: stateRow, error: stateError } = await serverClient
    .from("race_state")
    .select("*")
    .eq("id", RACE_STATE_ROW_ID)
    .maybeSingle<
      RaceStateRow & {
        track_points?: TrackPoint[] | null;
        event_logs?: RaceEventLog[] | null;
      }
    >();

  if (stateError || !stateRow) {
    return NextResponse.json(
      { ok: false, error: "Could not read active race state." },
      { status: 500 },
    );
  }

  // 2. Read checkpoints (fallback to MOCK_CHECKPOINTS)
  let checkpoints: Checkpoint[] = MOCK_CHECKPOINTS;
  const { data: cpRows } = await serverClient
    .from("checkpoints")
    .select("*")
    .order("kilometer", { ascending: true })
    .returns<CheckpointRow[]>();
  if (cpRows && cpRows.length > 0) {
    checkpoints = cpRows.map(mapRowToCheckpoint);
  }

  // 3. Read selfies
  const { data: selfieRows } = await serverClient
    .from("checkpoint_selfies")
    .select("*")
    .order("taken_at", { ascending: true })
    .returns<CheckpointSelfieRow[]>();

  const selfies: CheckpointSelfie[] = (selfieRows ?? []).map((row) => ({
    checkpointId: row.checkpoint_id,
    friendName: row.friend_name ?? undefined,
    photoData: row.photo_data,
    takenAt: row.taken_at,
  }));

  const nowIso = new Date().toISOString();
  const startedAt = stateRow.started_at ?? nowIso;
  const finishedAt = stateRow.finished_at ?? nowIso;
  const totalDurationSeconds = Math.max(
    0,
    Math.floor((Date.parse(finishedAt) - Date.parse(startedAt)) / 1000),
  );
  const totalDistanceKm =
    stateRow.current_kilometer > 0
      ? stateRow.current_kilometer
      : Math.max(...checkpoints.map((cp) => cp.kilometer), 0);

  const trackPoints: TrackPoint[] = Array.isArray(stateRow.track_points)
    ? stateRow.track_points
    : [];
  const eventLogs: RaceEventLog[] = Array.isArray(stateRow.event_logs)
    ? stateRow.event_logs
    : [];

  const formattedDate = new Date(nowIso).toLocaleDateString("es-ES", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  const sessionName =
    typeof body.name === "string" && body.name.trim().length > 0
      ? body.name.trim()
      : `Maratón Fernando & Karla (${formattedDate})`;

  const { data: inserted, error: insertError } = await serverClient
    .from("race_sessions")
    .insert({
      name: sessionName,
      started_at: startedAt,
      finished_at: finishedAt,
      total_duration_seconds: totalDurationSeconds,
      total_distance_km: totalDistanceKm,
      checkpoints,
      track_points: trackPoints,
      event_logs: eventLogs,
      selfies,
    })
    .select("*")
    .single<RaceSessionRow>();

  if (insertError || !inserted) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "No se pudo guardar la sesión. Verifica haber ejecutado el SQL de public.race_sessions.",
      },
      { status: 500 },
    );
  }

  return NextResponse.json({
    ok: true,
    session: toSummary(inserted),
  });
}
