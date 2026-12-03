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
  | "verify_couple_pin"
  | "start"
  | "pause"
  | "resume"
  | "reset"
  | "force_checkpoint"
  | "update_checkpoints";

interface CheckpointUpdateInput {
  id: string;
  lat: number;
  lng: number;
  kilometer: number;
  title?: string;
  clue?: string;
  radiusMeters?: number;
  type?: Checkpoint["type"];
  friendName?: string;
  rewardOrGameTitle?: string;
  rewardOrGameDescription?: string;
}

interface StaffActionPayload {
  pin?: unknown;
  action?: unknown;
  checkpointId?: unknown;
  checkpoints?: unknown;
  claimFriendName?: unknown;
}

function isValidPin(providedPin: string, expectedPin: string): boolean {
  const a = Buffer.from(providedPin);
  const b = Buffer.from(expectedPin);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

const VALID_ACTIONS: ReadonlySet<StaffActionType> = new Set([
  "verify_pin",
  "verify_couple_pin",
  "start",
  "pause",
  "resume",
  "reset",
  "force_checkpoint",
  "update_checkpoints",
]);

export async function POST(request: Request) {
  let body: StaffActionPayload;
  try {
    body = (await request.json()) as StaffActionPayload;
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON body." },
      { status: 400 },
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

  if (action === "verify_couple_pin") {
    const expectedCouplePin = process.env.COUPLE_PIN || "200227";
    if (
      typeof body.pin !== "string" ||
      !isValidPin(body.pin, expectedCouplePin)
    ) {
      return NextResponse.json(
        { ok: false, error: "Invalid couple PIN." },
        { status: 401 },
      );
    }
    return NextResponse.json({ ok: true });
  }

  const expectedPin = process.env.STAFF_PIN;
  if (!expectedPin) {
    return NextResponse.json(
      { ok: false, error: "STAFF_PIN is not configured on the server." },
      { status: 500 },
    );
  }

  if (typeof body.pin !== "string" || !isValidPin(body.pin, expectedPin)) {
    return NextResponse.json(
      { ok: false, error: "Invalid PIN." },
      { status: 401 },
    );
  }

  const serverClient = getSupabaseServerClient();
  const nowIso = new Date().toISOString();

  if (action === "verify_pin") {
    const claimName =
      typeof body.claimFriendName === "string"
        ? body.claimFriendName.trim()
        : "";

    if (claimName && serverClient) {
      const { data: currentRow, error: selectError } = await serverClient
        .from("race_state")
        .select("claimed_friends")
        .eq("id", RACE_STATE_ROW_ID)
        .maybeSingle<{ claimed_friends?: string[] | null }>();

      if (!selectError && currentRow) {
        const existing = Array.isArray(currentRow.claimed_friends)
          ? currentRow.claimed_friends
          : [];

        const alreadyClaimed = existing.some(
          (name) => name.toLowerCase() === claimName.toLowerCase(),
        );
        if (alreadyClaimed) {
          return NextResponse.json(
            {
              ok: false,
              error: `${claimName} ya se ha unido al pelotón.`,
              claimedFriends: existing,
            },
            { status: 409 },
          );
        }

        const nextClaimed = [...existing, claimName];
        await serverClient
          .from("race_state")
          .update({
            claimed_friends: nextClaimed,
            updated_at: nowIso,
          })
          .eq("id", RACE_STATE_ROW_ID);

        return NextResponse.json({ ok: true, claimedFriends: nextClaimed });
      }
    }

    return NextResponse.json({ ok: true });
  }

  if (action === "update_checkpoints") {
    if (!Array.isArray(body.checkpoints) || body.checkpoints.length === 0) {
      return NextResponse.json(
        { ok: false, error: "checkpoints array is required." },
        { status: 400 },
      );
    }

    const validUpdates = (body.checkpoints as CheckpointUpdateInput[]).filter(
      (cp) =>
        cp &&
        typeof cp.id === "string" &&
        typeof cp.lat === "number" &&
        Number.isFinite(cp.lat) &&
        typeof cp.lng === "number" &&
        Number.isFinite(cp.lng) &&
        typeof cp.kilometer === "number" &&
        Number.isFinite(cp.kilometer),
    );

    if (validUpdates.length === 0) {
      return NextResponse.json(
        { ok: false, error: "No valid checkpoints provided." },
        { status: 400 },
      );
    }

    if (serverClient) {
      const rows = validUpdates.map((cp) => ({
        id: cp.id,
        kilometer: cp.kilometer,
        title: cp.title ?? cp.id,
        clue: cp.clue ?? "",
        lat: cp.lat,
        lng: cp.lng,
        radius_meters: cp.radiusMeters ?? 30,
        type: cp.type ?? "friend",
        friend_name: cp.friendName ?? null,
        reward_or_game_title: cp.rewardOrGameTitle ?? "",
        reward_or_game_description: cp.rewardOrGameDescription ?? "",
      }));

      const { error } = await serverClient
        .from("checkpoints")
        .upsert(rows, { onConflict: "id" });

      if (error) {
        return NextResponse.json(
          { ok: false, error: "Failed to save checkpoints in Supabase." },
          { status: 500 },
        );
      }

      // If race hasn't started yet, keep the initial pin aligned with point 1
      const first = validUpdates[0];
      await serverClient
        .from("race_state")
        .update({
          current_lat: first.lat,
          current_lng: first.lng,
          updated_at: nowIso,
        })
        .eq("id", RACE_STATE_ROW_ID)
        .eq("status", "not_started");

      return NextResponse.json({ ok: true, mode: "supabase" });
    }

    return NextResponse.json({ ok: true, mode: "mock" });
  }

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
    const rowPatch =
      action === "reset"
        ? { ...mapRaceStateToRowPatch(nextState), claimed_friends: [] }
        : mapRaceStateToRowPatch(nextState);

    const { error } = await serverClient
      .from("race_state")
      .update(rowPatch)
      .eq("id", RACE_STATE_ROW_ID);

    if (error) {
      return NextResponse.json(
        { ok: false, error: "Failed to persist race state in Supabase." },
        { status: 500 },
      );
    }

    if (action === "reset") {
      await serverClient
        .from("checkpoint_selfies")
        .delete()
        .neq("checkpoint_id", "");
    }

    return NextResponse.json({ ok: true, mode: "supabase", state: nextState });
  }

  return NextResponse.json({ ok: true, mode: "mock", state: nextState });
}
