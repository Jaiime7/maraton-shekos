import { timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";
import {
  applyCheckpointUnlock,
  INITIAL_MOCK_RACE_STATE,
  mapRaceStateToRowPatch,
  mapRowToCheckpoint,
  mapRowToRaceState,
  MOCK_CHECKPOINTS,
  RACE_STATE_ROW_ID,
  type CheckpointRow,
  type RaceStateRow,
} from "@/lib/supabase";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import type { Checkpoint, RaceState } from "@/types/marathon";

type StaffActionType =
  | "verify_pin"
  | "start"
  | "pause"
  | "resume"
  | "reset"
  | "force_checkpoint";

interface StaffActionPayload {
  pin?: unknown;
  action?: unknown;
  checkpointId?: unknown;
}

function isValidPin(providedPin: string, expectedPin: string): boolean {
  const a = Buffer.from(providedPin);
  const b = Buffer.from(expectedPin);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

const VALID_ACTIONS: ReadonlySet<StaffActionType> = new Set([
  "verify_pin",
  "start",
  "pause",
  "resume",
  "reset",
  "force_checkpoint",
]);

export async function POST(request: Request) {
  const expectedPin = process.env.STAFF_PIN;
  if (!expectedPin) {
    return NextResponse.json(
      { ok: false, error: "STAFF_PIN is not configured on the server." },
      { status: 500 },
    );
  }

  let body: StaffActionPayload;
  try {
    body = (await request.json()) as StaffActionPayload;
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON body." },
      { status: 400 },
    );
  }

  if (typeof body.pin !== "string" || !isValidPin(body.pin, expectedPin)) {
    return NextResponse.json(
      { ok: false, error: "Invalid PIN." },
      { status: 401 },
    );
  }

  if (
    typeof body.action !== "string" ||
    !VALID_ACTIONS.has(body.action as StaffActionType)
  ) {
    return NextResponse.json(
      { ok: false, error: "Unsupported staff action." },
      { status: 400 },
    );
  }

  const action = body.action as StaffActionType;

  if (action === "verify_pin") {
    return NextResponse.json({ ok: true });
  }

  const serverClient = getSupabaseServerClient();
  const nowIso = new Date().toISOString();

  let currentState: RaceState = INITIAL_MOCK_RACE_STATE;
  if (serverClient) {
    const { data } = await serverClient
      .from("race_state")
      .select("*")
      .eq("id", RACE_STATE_ROW_ID)
      .maybeSingle<RaceStateRow>();
    if (data) {
      currentState = mapRowToRaceState(data);
    }
  }

  let nextState: RaceState = currentState;

  if (action === "start") {
    nextState = {
      ...currentState,
      status: "running",
      progress: {
        ...currentState.progress,
        startedAt: currentState.progress.startedAt ?? nowIso,
        updatedAt: nowIso,
      },
    };
  } else if (action === "pause") {
    nextState = {
      ...currentState,
      status: "paused",
      progress: {
        ...currentState.progress,
        updatedAt: nowIso,
      },
    };
  } else if (action === "resume") {
    nextState = {
      ...currentState,
      status: "running",
      progress: {
        ...currentState.progress,
        startedAt: currentState.progress.startedAt ?? nowIso,
        updatedAt: nowIso,
      },
    };
  } else if (action === "reset") {
    nextState = {
      ...INITIAL_MOCK_RACE_STATE,
      progress: {
        ...INITIAL_MOCK_RACE_STATE.progress,
        updatedAt: nowIso,
      },
      forcedCheckpointEvent: null,
    };
  } else if (action === "force_checkpoint") {
    if (typeof body.checkpointId !== "string") {
      return NextResponse.json(
        { ok: false, error: "checkpointId is required." },
        { status: 400 },
      );
    }

    let activeCheckpoints: Checkpoint[] = MOCK_CHECKPOINTS;
    if (serverClient) {
      const { data: dbCheckpoints } = await serverClient
        .from("checkpoints")
        .select("*")
        .order("kilometer", { ascending: true })
        .returns<CheckpointRow[]>();
      if (dbCheckpoints && dbCheckpoints.length > 0) {
        activeCheckpoints = dbCheckpoints.map(mapRowToCheckpoint);
      }
    }

    const checkpoint = activeCheckpoints.find(
      (cp) => cp.id === body.checkpointId,
    );
    if (!checkpoint) {
      return NextResponse.json(
        { ok: false, error: "Unknown checkpointId." },
        { status: 404 },
      );
    }

    const unlocked = applyCheckpointUnlock(
      currentState,
      checkpoint,
      activeCheckpoints,
      nowIso,
    );

    nextState = {
      ...unlocked,
      forcedCheckpointEvent: {
        checkpointId: checkpoint.id,
        triggeredAt: nowIso,
      },
    };
  }

  if (serverClient) {
    const { error } = await serverClient
      .from("race_state")
      .update(mapRaceStateToRowPatch(nextState))
      .eq("id", RACE_STATE_ROW_ID);

    if (error) {
      return NextResponse.json(
        { ok: false, error: "Failed to persist race state in Supabase." },
        { status: 500 },
      );
    }

    return NextResponse.json({ ok: true, mode: "supabase", state: nextState });
  }

  return NextResponse.json({ ok: true, mode: "mock", state: nextState });
}
