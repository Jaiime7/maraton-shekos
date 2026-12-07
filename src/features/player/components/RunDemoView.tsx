"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckpointModal,
  fetchCheckpointSelfies,
  FinisherCard,
  GROUP_FINAL_PHOTO_ID,
} from "@/features/checkpoints";
import { buildSmoothHeartRoute, HeartMap } from "@/features/map";
import { MOCK_ROUTE } from "@/lib/supabase";
import type {
  Checkpoint,
  CheckpointSelfie,
  Coordinates,
  RouteGeometry,
} from "@/types/marathon";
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
  const router = useRouter();
  const { session } = usePlayerSession();
  const { checkpoints } = useCheckpoints();
  const liveRoute = useMemo<RouteGeometry>(() => {
    if (checkpoints.length >= 2) {
      return buildSmoothHeartRoute(checkpoints);
    }
    return MOCK_ROUTE;
  }, [checkpoints]);
  const [activeCheckpoint, setActiveCheckpoint] = useState<Checkpoint | null>(
    null,
  );
  const [selfies, setSelfies] = useState<CheckpointSelfie[]>([]);
  const [showFinisher, setShowFinisher] = useState(false);
  const [showExitConfirm, setShowExitConfirm] = useState(false);

  useEffect(() => {
    let active = true;
    void fetchCheckpointSelfies().then((loaded) => {
      if (active) setSelfies(loaded);
    });
    return () => {
      active = false;
    };
  }, []);

  const openCheckpointExperience = useCallback((checkpoint: Checkpoint) => {
    setActiveCheckpoint(checkpoint);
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

  const { isActive: wakeLockActive } = useWakeLock(
    Boolean(canWrite && raceState.status === "running"),
  );

  const nextCheckpoint =
    checkpoints.find(
      (cp) => !raceState.progress.completedCheckpointIds.includes(cp.id),
    ) ?? null;

  const personalCheckpointId = useMemo(() => {
    if (session?.role !== "friend") return null;
    const match = checkpoints.find(
      (cp) =>
        cp.friendName &&
        cp.friendName.toLowerCase() ===
          session.displayName.trim().toLowerCase(),
    );
    return match?.id ?? null;
  }, [checkpoints, session]);

  const handleOpenCheckpoint = useCallback(
    (checkpoint: Checkpoint) => {
      if (!canWrite) return;
      setActiveCheckpoint(checkpoint);
    },
    [canWrite],
  );

  const handleSelfieSaved = useCallback((saved: CheckpointSelfie) => {
    setSelfies((prev) => {
      const withoutPrev = prev.filter(
        (item) => item.checkpointId !== saved.checkpointId,
      );
      return [...withoutPrev, saved];
    });
  }, []);

  const handleContinueCheckpoint = useCallback(() => {
    if (!activeCheckpoint) return;
    const completed = activeCheckpoint;
    setActiveCheckpoint(null);

    if (canWrite) {
      unlockCheckpoint(completed);
    }

    if (completed.type === "finish") {
      setShowFinisher(true);
      if (canWrite) {
        void fetch("/api/sessions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ autoSaveOnFinish: true }),
        }).catch(() => {});
      }
    }
  }, [activeCheckpoint, canWrite, unlockCheckpoint]);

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
          Necesitas seleccionar tu perfil en el inicio para entrar a la carrera.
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
          route={liveRoute}
          highlightedCheckpointId={personalCheckpointId}
          onLocationUpdate={canWrite ? handleLocationUpdate : undefined}
          onCheckpointReached={canWrite ? handleOpenCheckpoint : undefined}
        />

        {/* Floating top-left controls (leaves top-right clear for HeartMap telemetry) */}
        <div className="absolute top-3 left-3 z-20 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowExitConfirm(true)}
            aria-label="Opciones de salida de carrera"
            className="flex min-h-10 cursor-pointer items-center rounded-xl bg-white/90 px-3 text-xs font-bold text-neutral-700 shadow-md backdrop-blur transition hover:bg-white hover:text-neutral-950"
          >
            Salir
          </button>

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
          onManualUnlock={canWrite ? handleOpenCheckpoint : undefined}
          wakeLockActive={wakeLockActive}
        />
      </div>

      {/* Checkpoint Unlocked Modal with mandatory selfie (Dev B) */}
      <CheckpointModal
        key={activeCheckpoint?.id ?? "closed"}
        checkpoint={activeCheckpoint}
        requireSelfie={canWrite}
        existingSelfie={
          activeCheckpoint
            ? (selfies.find(
                (item) => item.checkpointId === activeCheckpoint.id,
              ) ?? null)
            : null
        }
        existingGroupPhoto={
          selfies.find((item) => item.checkpointId === GROUP_FINAL_PHOTO_ID) ??
          null
        }
        onSelfieSaved={handleSelfieSaved}
        onContinue={handleContinueCheckpoint}
      />

      {/* Finish Card with complete Selfie Album (Dev B) */}
      {showFinisher && (
        <FinisherCard
          progress={raceState.progress}
          checkpoints={checkpoints}
          selfies={selfies}
          onViewMap={() => setShowFinisher(false)}
        />
      )}

      {/* Anti-accidental exit confirmation modal */}
      {showExitConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="exit-confirm-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/70 p-5 backdrop-blur-xs"
        >
          <div className="flex w-full max-w-sm flex-col gap-4 rounded-3xl bg-white p-6 text-neutral-950 shadow-2xl">
            <div className="flex flex-col gap-1.5">
              <h2
                id="exit-confirm-title"
                className="text-lg font-extrabold text-neutral-950"
              >
                ¿Salir de la pantalla de carrera?
              </h2>
              <p className="text-sm font-medium text-neutral-600">
                El recorrido y los checkpoints siguen guardados en vivo,{" "}
                {canWrite
                  ? "pero este móvil dejará de emitir GPS mientras estés fuera."
                  : "pero dejarás de ver el mapa hasta que vuelvas a entrar."}
              </p>
            </div>

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => setShowExitConfirm(false)}
                className="flex min-h-12 w-full cursor-pointer items-center justify-center rounded-xl bg-rose-600 px-4 text-sm font-extrabold text-white hover:bg-rose-700"
              >
                Seguir en la carrera
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowExitConfirm(false);
                  router.push("/");
                }}
                className="flex min-h-11 w-full cursor-pointer items-center justify-center rounded-xl border border-neutral-300 bg-neutral-100 px-4 text-xs font-bold text-neutral-700 hover:bg-neutral-200"
              >
                Sí, volver al inicio
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
