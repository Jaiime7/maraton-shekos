import { timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import type {
  Checkpoint,
  CheckpointSelfie,
  RaceEventLog,
  SavedRaceSession,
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

function isValidPin(providedPin: string, expectedPin: string): boolean {
  const a = Buffer.from(providedPin);
  const b = Buffer.from(expectedPin);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const serverClient = getSupabaseServerClient();
  if (!serverClient) {
    return NextResponse.json(
      { ok: false, error: "Supabase is not configured." },
      { status: 500 },
    );
  }

  const { data, error } = await serverClient
    .from("race_sessions")
    .select("*")
    .eq("id", id)
    .maybeSingle<RaceSessionRow>();

  if (error || !data) {
    return NextResponse.json(
      { ok: false, error: "Session not found." },
      { status: 404 },
    );
  }

  const checkpoints = Array.isArray(data.checkpoints) ? data.checkpoints : [];
  const trackPoints = Array.isArray(data.track_points) ? data.track_points : [];
  const eventLogs = Array.isArray(data.event_logs) ? data.event_logs : [];
  const selfies = Array.isArray(data.selfies) ? data.selfies : [];

  const session: SavedRaceSession = {
    id: data.id,
    name: data.name,
    startedAt: data.started_at,
    finishedAt: data.finished_at,
    totalDurationSeconds: data.total_duration_seconds ?? 0,
    totalDistanceKm: data.total_distance_km ?? 0,
    checkpointCount: checkpoints.length,
    selfieCount: selfies.length,
    trackPointCount: trackPoints.length,
    logCount: eventLogs.length,
    createdAt: data.created_at,
    checkpoints,
    trackPoints,
    eventLogs,
    selfies,
  };

  return NextResponse.json({ ok: true, session });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const expectedPin = process.env.STAFF_PIN;

  let body: { pin?: unknown };
  try {
    body = (await request.json()) as { pin?: unknown };
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON body." },
      { status: 400 },
    );
  }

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

  const serverClient = getSupabaseServerClient();
  if (!serverClient) {
    return NextResponse.json(
      { ok: false, error: "Supabase is not configured." },
      { status: 500 },
    );
  }

  const { error } = await serverClient
    .from("race_sessions")
    .delete()
    .eq("id", id);

  if (error) {
    return NextResponse.json(
      { ok: false, error: "Could not delete session." },
      { status: 500 },
    );
  }

  return NextResponse.json({ ok: true });
}
