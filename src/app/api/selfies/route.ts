import { NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import type { CheckpointSelfie } from "@/types/marathon";

interface CheckpointSelfieRow {
  checkpoint_id: string;
  friend_name: string | null;
  photo_data: string;
  taken_at: string;
}

const MAX_PHOTO_DATA_LENGTH = 1_500_000; // ~1.1 MB binary after base64

function mapRowToSelfie(row: CheckpointSelfieRow): CheckpointSelfie {
  return {
    checkpointId: row.checkpoint_id,
    friendName: row.friend_name ?? undefined,
    photoData: row.photo_data,
    takenAt: row.taken_at,
  };
}

export async function GET() {
  const serverClient = getSupabaseServerClient();
  if (!serverClient) {
    return NextResponse.json({ ok: true, mode: "mock", selfies: [] });
  }

  const { data, error } = await serverClient
    .from("checkpoint_selfies")
    .select("*")
    .order("taken_at", { ascending: true })
    .returns<CheckpointSelfieRow[]>();

  if (error || !data) {
    return NextResponse.json({ ok: true, mode: "fallback", selfies: [] });
  }

  return NextResponse.json({
    ok: true,
    mode: "supabase",
    selfies: data.map(mapRowToSelfie),
  });
}

export async function POST(request: Request) {
  let body: {
    checkpointId?: unknown;
    friendName?: unknown;
    photoData?: unknown;
  };

  try {
    body = (await request.json()) as {
      checkpointId?: unknown;
      friendName?: unknown;
      photoData?: unknown;
    };
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON body." },
      { status: 400 },
    );
  }

  if (
    typeof body.checkpointId !== "string" ||
    body.checkpointId.trim().length === 0
  ) {
    return NextResponse.json(
      { ok: false, error: "checkpointId is required." },
      { status: 400 },
    );
  }

  if (
    typeof body.photoData !== "string" ||
    !body.photoData.startsWith("data:image/") ||
    body.photoData.length > MAX_PHOTO_DATA_LENGTH
  ) {
    return NextResponse.json(
      { ok: false, error: "Invalid or oversized selfie image." },
      { status: 400 },
    );
  }

  const nowIso = new Date().toISOString();
  const selfie: CheckpointSelfie = {
    checkpointId: body.checkpointId.trim(),
    friendName:
      typeof body.friendName === "string" && body.friendName.trim().length > 0
        ? body.friendName.trim()
        : undefined,
    photoData: body.photoData,
    takenAt: nowIso,
  };

  const serverClient = getSupabaseServerClient();
  if (!serverClient) {
    return NextResponse.json({ ok: true, mode: "mock", selfie });
  }

  const { error } = await serverClient.from("checkpoint_selfies").upsert(
    {
      checkpoint_id: selfie.checkpointId,
      friend_name: selfie.friendName ?? null,
      photo_data: selfie.photoData,
      taken_at: selfie.takenAt,
    },
    { onConflict: "checkpoint_id" },
  );

  if (error) {
    return NextResponse.json(
      { ok: false, error: "Failed to persist selfie in Supabase." },
      { status: 500 },
    );
  }

  return NextResponse.json({ ok: true, mode: "supabase", selfie });
}
