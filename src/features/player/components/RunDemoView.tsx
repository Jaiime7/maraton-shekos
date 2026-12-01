"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { CheckpointModal, FinisherCard } from "@/features/checkpoints";
import { MOCK_CHECKPOINTS } from "@/lib/supabase";
import type { Checkpoint } from "@/types/marathon";
import { usePlayerSession } from "../hooks/usePlayerSession";
import { useRaceState } from "../hooks/useRaceState";
import { useWakeLock } from "../hooks/useWakeLock";
import { RacePanel } from "./RacePanel";

/**
 * Standalone /run view wired to Supabase Realtime (with automatic mock fallback).
 * Keeps src/app/run/page.tsx minimal so integrating <HeartMap /> is conflict-free.
 */
export function RunDemoView() {
  const { session } = usePlayerSession();
  const [activeCheckpoint, setActiveCheckpoint] = useState<Checkpoint | null>(
    null,
  );
  const [showFinisher, setShowFinisher] = useState(false);

  const handleForcedCheckpoint = useCallback((checkpoint: Checkpoint) => {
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
  } = useRaceState({
    role: session?.role,
    checkpoints: MOCK_CHECKPOINTS,
    onForcedCheckpoint: handleForcedCheckpoint,
  });

  const isGuide = session?.role === "guide";
  const { isActive: wakeLockActive } = useWakeLock(
    Boolean(isGuide && raceState.status === "running"),
  );

  const nextCheckpoint =
    MOCK_CHECKPOINTS.find(
      (cp) => !raceState.progress.completedCheckpointIds.includes(cp.id),
    ) ?? null;

  const handleManualUnlock = (checkpoint: Checkpoint) => {
    if (!canWrite) return;
    unlockCheckpoint(checkpoint);

    if (checkpoint.type === "finish") {
      setShowFinisher(true);
    } else {
      setActiveCheckpoint(checkpoint);
    }
  };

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
      {/* Top 65% slot reserved for <HeartMap /> (Dev A) */}
      <div className="relative flex min-h-[45dvh] flex-1 flex-col items-center justify-center gap-3 bg-gradient-to-b from-rose-50 to-neutral-200 p-6 text-center">
        <Link
          href="/"
          className="absolute top-4 left-4 flex min-h-10 items-center rounded-xl bg-white/90 px-3.5 text-xs font-bold text-neutral-900 shadow-sm backdrop-blur"
        >
          ← Inicio
        </Link>

        <span
          className={`absolute top-4 right-4 rounded-full px-3 py-1 text-xs font-bold shadow-sm ${
            isRealtimeConnected
              ? "bg-emerald-100 text-emerald-800"
              : isMockMode
                ? "bg-amber-100 text-amber-900"
                : "bg-neutral-200 text-neutral-700"
          }`}
        >
          {isRealtimeConnected
            ? "En vivo · Supabase"
            : isMockMode
              ? "Modo mock local"
              : "Conectando…"}
        </span>

        <span className="rounded-full bg-white/90 px-3 py-1 text-xs font-bold uppercase tracking-wider text-neutral-700 shadow-sm">
          Zona de Mapa (Dev A — &lt;HeartMap /&gt;)
        </span>
        <p className="max-w-xs text-sm font-medium text-neutral-700">
          Estado actual:{" "}
          <strong className="font-extrabold text-neutral-950">
            {raceState.status}
          </strong>
        </p>

        {canWrite && raceState.status === "not_started" && (
          <button
            type="button"
            onClick={startRace}
            className="flex min-h-12 cursor-pointer items-center justify-center rounded-xl bg-rose-600 px-5 text-sm font-extrabold text-white shadow-sm hover:bg-rose-700"
          >
            Iniciar carrera
          </button>
        )}

        {raceState.status === "finished" && !showFinisher && (
          <button
            type="button"
            onClick={() => setShowFinisher(true)}
            className="flex min-h-12 cursor-pointer items-center justify-center rounded-xl bg-neutral-950 px-5 text-sm font-extrabold text-white shadow-sm hover:bg-neutral-800"
          >
            Ver tarjeta Finisher
          </button>
        )}
      </div>

      {/* Bottom RacePanel (Dev B) */}
      <div className="mx-auto w-full max-w-lg">
        <RacePanel
          session={session}
          progress={raceState.progress}
          nextCheckpoint={nextCheckpoint}
          checkpoints={MOCK_CHECKPOINTS}
          onManualUnlock={canWrite ? handleManualUnlock : undefined}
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
          checkpoints={MOCK_CHECKPOINTS}
          onViewMap={() => setShowFinisher(false)}
        />
      )}
    </main>
  );
}
