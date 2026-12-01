"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { CheckpointModal, FinisherCard } from "@/features/checkpoints";
import { HeartMap } from "@/features/map";
import { MOCK_ROUTE } from "@/lib/supabase";
import type { Checkpoint, Coordinates } from "@/types/marathon";
import { useCheckpoints } from "../hooks/useCheckpoints";
import { usePlayerSession } from "../hooks/usePlayerSession";
import { useRaceState } from "../hooks/useRaceState";
import { useWakeLock } from "../hooks/useWakeLock";
import { RacePanel } from "./RacePanel";

/**
 * Full /run experience integrating Dev A (<HeartMap />) and Dev B
 * (<RacePanel />, <CheckpointModal />, <FinisherCard />, Realtime & Wake Lock).
 */
export function RunDemoView() {
  const { session } = usePlayerSession();
  const { checkpoints } = useCheckpoints();
  const [activeCheckpoint, setActiveCheckpoint] = useState<Checkpoint | null>(
    null,
  );
  const [showFinisher, setShowFinisher] = useState(false);

  const openCheckpointExperience = useCallback((checkpoint: Checkpoint) => {
    if (checkpoint.type === "finish") {
      setShowFinisher(true);
    } else {
      setActiveCheckpoint(checkpoint);
    }
  }, []);

  const {
    raceState,
    isRealtimeConnected,
    isMockMode,
    canWrite,
    startRace,
    unlockCheckpoint,
    emitLocation,
  } = useRaceState({
    role: session?.role,
    checkpoints,
    onForcedCheckpoint: openCheckpointExperience,
  });

  const isGuide = session?.role === "guide";
  const { isActive: wakeLockActive } = useWakeLock(
    Boolean(isGuide && raceState.status === "running"),
  );

  const nextCheckpoint =
    checkpoints.find(
      (cp) => !raceState.progress.completedCheckpointIds.includes(cp.id),
    ) ?? null;

  const handleUnlock = useCallback(
    (checkpoint: Checkpoint) => {
      if (!canWrite) return;
      unlockCheckpoint(checkpoint);
      openCheckpointExperience(checkpoint);
    },
    [canWrite, unlockCheckpoint, openCheckpointExperience],
  );

  const handleLocationUpdate = useCallback(
    (coords: Coordinates, distanceToNextMeters: number) => {
      if (!canWrite) return;
      emitLocation(coords, distanceToNextMeters);
    },
    [canWrite, emitLocation],
  );

  if (!session) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-neutral-50 p-6 text-center text-neutral-950">
        <h1 className="text-2xl font-extrabold">Elige tu rol primero</h1>
        <p className="max-w-xs text-sm font-medium text-neutral-600">
          Necesitas seleccionar si eres el Guía del Km 0 o parte del Pelotón para
          entrar a la carrera.
        </p>
        <Link
          href="/"
          className="flex min-h-12 items-center justify-center rounded-xl bg-rose-600 px-6 text-base font-bold text-white"
        >
          Volver al inicio
        </Link>
      </main>
    );
  }

  return (
    <main className="flex min-h-dvh flex-col bg-neutral-100">
      {/* Top 65% — Live 6 km Heart Map (Dev A) */}
      <div className="relative h-[58dvh] min-h-[320px] w-full flex-1">
        <HeartMap
          role={session.role}
          raceState={raceState}
          checkpoints={checkpoints}
          route={MOCK_ROUTE}
          onLocationUpdate={canWrite ? handleLocationUpdate : undefined}
          onCheckpointReached={canWrite ? handleUnlock : undefined}
        />

        {/* Floating top-left controls (leaves top-right clear for HeartMap telemetry) */}
        <div className="absolute top-3 left-3 z-20 flex items-center gap-2">
          <Link
            href="/"
            className="flex min-h-10 items-center rounded-xl bg-white/95 px-3.5 text-xs font-extrabold text-neutral-900 shadow-md backdrop-blur"
          >
            ← Inicio
          </Link>

          <span
            className={`rounded-full px-3 py-1.5 text-xs font-extrabold shadow-md ${
              isRealtimeConnected
                ? "bg-emerald-100 text-emerald-900"
                : isMockMode
                  ? "bg-amber-100 text-amber-900"
                  : "bg-white/95 text-neutral-700"
            }`}
          >
            {isRealtimeConnected
              ? "En vivo · Supabase"
              : isMockMode
                ? "Modo mock"
                : "Conectando…"}
          </span>
        </div>

        {canWrite && raceState.status === "not_started" && (
          <div className="pointer-events-none absolute inset-x-0 bottom-4 z-20 flex justify-center px-4">
            <button
              type="button"
              onClick={startRace}
              className="pointer-events-auto flex min-h-12 cursor-pointer items-center justify-center rounded-2xl bg-rose-600 px-6 text-sm font-extrabold text-white shadow-lg transition active:scale-[0.99] hover:bg-rose-700"
            >
              Iniciar carrera (Km 0)
            </button>
          </div>
        )}

        {raceState.status === "finished" && !showFinisher && (
          <div className="pointer-events-none absolute inset-x-0 bottom-4 z-20 flex justify-center px-4">
            <button
              type="button"
              onClick={() => setShowFinisher(true)}
              className="pointer-events-auto flex min-h-12 cursor-pointer items-center justify-center rounded-2xl bg-neutral-950 px-6 text-sm font-extrabold text-white shadow-lg transition hover:bg-neutral-800"
            >
              Ver tarjeta Finisher
            </button>
          </div>
        )}
      </div>

      {/* Bottom 35% — Race Panel (Dev B) */}
      <div className="mx-auto w-full max-w-lg">
        <RacePanel
          session={session}
          progress={raceState.progress}
          nextCheckpoint={nextCheckpoint}
          checkpoints={checkpoints}
          onManualUnlock={canWrite ? handleUnlock : undefined}
          wakeLockActive={wakeLockActive}
        />
      </div>

      {/* Checkpoint Unlocked Modal (Dev B) */}
      <CheckpointModal
        checkpoint={activeCheckpoint}
        onContinue={() => setActiveCheckpoint(null)}
      />

      {/* Km 6 Finisher Card (Dev B) */}
      {showFinisher && (
        <FinisherCard
          progress={raceState.progress}
          checkpoints={checkpoints}
          onViewMap={() => setShowFinisher(false)}
        />
      )}
    </main>
  );
}
