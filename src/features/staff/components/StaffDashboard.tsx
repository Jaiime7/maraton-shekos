"use client";

import { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { calculateHaversineMeters, HeartMap } from "@/features/map";
import {
  INITIAL_MOCK_RACE_STATE,
  MOCK_CHECKPOINTS,
  MOCK_ROUTE,
} from "@/lib/supabase";
import type { Checkpoint, RaceState, RouteGeometry } from "@/types/marathon";
import { LiveRadarStats } from "./LiveRadarStats";
import { MasterControls } from "./MasterControls";
import { StaffPinGate } from "./StaffPinGate";

const STAFF_AUTH_STORAGE_KEY = "maraton_staff_unlocked";

export interface StaffDashboardProps {
  /** Optional external state (e.g. from Supabase Realtime when wired by Dev B). */
  initialRaceState?: RaceState;
  checkpoints?: Checkpoint[];
  route?: RouteGeometry;
  /** Optional callback to persist Master Control updates to Supabase. */
  onStateChange?: (nextState: RaceState) => void;
}

/**
 * Full Race Director / Staff Control Center (/staff).
 * Protected by server-validated PIN, renders the live 6 km heart radar
 * and Master Controls (start/pause/resume, remote checkpoint unlock, reset).
 */
export function StaffDashboard({
  initialRaceState = INITIAL_MOCK_RACE_STATE,
  checkpoints = MOCK_CHECKPOINTS,
  route = MOCK_ROUTE,
  onStateChange,
}: StaffDashboardProps) {
  const [isUnlocked, setIsUnlocked] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return window.sessionStorage.getItem(STAFF_AUTH_STORAGE_KEY) === "1";
  });

  const [raceState, setRaceState] = useState<RaceState>(initialRaceState);
  const [lastActionMessage, setLastActionMessage] = useState<string | null>(
    null,
  );

  const commitState = useCallback(
    (updater: (prev: RaceState) => RaceState, message: string) => {
      setRaceState((prev) => {
        const next = updater(prev);
        onStateChange?.(next);
        return next;
      });
      setLastActionMessage(message);
    },
    [onStateChange],
  );

  const pendingCheckpoints = useMemo(
    () =>
      checkpoints.filter(
        (cp) => !raceState.progress.completedCheckpointIds.includes(cp.id),
      ),
    [checkpoints, raceState.progress.completedCheckpointIds],
  );

  const nextCheckpoint = pendingCheckpoints[0] ?? null;

  const distanceToNextMeters = useMemo(() => {
    if (!nextCheckpoint) return 0;
    const loc = raceState.progress.currentLocation ?? route.path[0] ?? null;
    if (!loc) return raceState.progress.distanceToNextMeters;
    return Math.round(calculateHaversineMeters(loc, nextCheckpoint.coordinates));
  }, [
    nextCheckpoint,
    raceState.progress.currentLocation,
    raceState.progress.distanceToNextMeters,
    route.path,
  ]);

  const handleAuthenticated = useCallback(() => {
    if (typeof window !== "undefined") {
      window.sessionStorage.setItem(STAFF_AUTH_STORAGE_KEY, "1");
    }
    setIsUnlocked(true);
  }, []);

  const handleLock = useCallback(() => {
    if (typeof window !== "undefined") {
      window.sessionStorage.removeItem(STAFF_AUTH_STORAGE_KEY);
    }
    setIsUnlocked(false);
  }, []);

  const handleStartRace = useCallback(() => {
    const nowIso = new Date().toISOString();
    commitState(
      (prev) => ({
        ...prev,
        status: "running",
        progress: {
          ...prev.progress,
          startedAt: prev.progress.startedAt ?? nowIso,
          updatedAt: nowIso,
        },
      }),
      "Carrera iniciada en vivo.",
    );
  }, [commitState]);

  const handlePauseRace = useCallback(() => {
    const nowIso = new Date().toISOString();
    commitState(
      (prev) => ({
        ...prev,
        status: "paused",
        progress: {
          ...prev.progress,
          updatedAt: nowIso,
        },
      }),
      "Carrera pausada por Staff.",
    );
  }, [commitState]);

  const handleResumeRace = useCallback(() => {
    const nowIso = new Date().toISOString();
    commitState(
      (prev) => ({
        ...prev,
        status: "running",
        progress: {
          ...prev.progress,
          updatedAt: nowIso,
        },
      }),
      "Carrera reanudada por Staff.",
    );
  }, [commitState]);

  const handleForceCheckpoint = useCallback(
    (checkpoint: Checkpoint) => {
      const nowIso = new Date().toISOString();
      commitState(
        (prev) => {
          const alreadyCompleted =
            prev.progress.completedCheckpointIds.includes(checkpoint.id);
          const completedCheckpointIds = alreadyCompleted
            ? prev.progress.completedCheckpointIds
            : [...prev.progress.completedCheckpointIds, checkpoint.id];

          const upcoming =
            checkpoints.find(
              (cp) => !completedCheckpointIds.includes(cp.id),
            ) ?? null;
          const isFinished =
            checkpoint.type === "finish" || upcoming === null;

          return {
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
                ? Math.round(
                    calculateHaversineMeters(
                      checkpoint.coordinates,
                      upcoming.coordinates,
                    ),
                  )
                : 0,
              updatedAt: nowIso,
            },
            forcedCheckpointEvent: {
              checkpointId: checkpoint.id,
              triggeredAt: nowIso,
            },
          };
        },
        `Checkpoint "${checkpoint.title}" desbloqueado remotamente.`,
      );
    },
    [checkpoints, commitState],
  );

  const handleResetRace = useCallback(() => {
    const nowIso = new Date().toISOString();
    commitState(
      () => ({
        status: "not_started",
        progress: {
          currentKilometer: 0,
          completedCheckpointIds: [],
          currentLocation: route.path[0] ?? null,
          distanceToNextMeters: checkpoints[0]
            ? Math.round(
                calculateHaversineMeters(
                  route.path[0] ?? checkpoints[0].coordinates,
                  checkpoints[0].coordinates,
                ),
              )
            : null,
          startedAt: null,
          finishedAt: null,
          updatedAt: nowIso,
        },
        forcedCheckpointEvent: null,
      }),
      "Estado de carrera reiniciado a Km 0.",
    );
  }, [checkpoints, commitState, route.path]);

  if (!isUnlocked) {
    return <StaffPinGate onAuthenticated={handleAuthenticated} />;
  }

  return (
    <main className="flex min-h-dvh flex-col bg-slate-950 text-white">
      {/* Top header bar */}
      <header className="flex items-center justify-between gap-3 border-b border-white/10 bg-slate-900/90 px-4 py-3 backdrop-blur">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="flex min-h-12 items-center rounded-xl bg-slate-800 px-3.5 text-xs font-extrabold text-slate-200 transition hover:bg-slate-700"
          >
            ← Inicio
          </Link>
          <div>
            <h1 className="text-base font-extrabold leading-tight text-white">
              Panel de Staff
            </h1>
            <p className="text-xs text-slate-400">
              Fernando &amp; Carla · Corazón 6 km
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleLock}
          className="flex min-h-12 cursor-pointer items-center rounded-xl bg-slate-800 px-3.5 text-xs font-extrabold text-slate-200 transition hover:bg-slate-700"
        >
          Bloquear
        </button>
      </header>

      {/* Live Map Radar */}
      <div className="h-[46dvh] min-h-[300px] w-full border-b border-white/10">
        <HeartMap
          role="staff"
          raceState={raceState}
          checkpoints={checkpoints}
          route={route}
        />
      </div>

      {/* Telemetry & Master Controls */}
      <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4 p-4">
        {lastActionMessage && (
          <div
            role="status"
            className="rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-emerald-300 ring-1 ring-emerald-500/40"
          >
            ✓ {lastActionMessage}
          </div>
        )}

        <LiveRadarStats
          raceState={raceState}
          checkpoints={checkpoints}
          nextCheckpoint={nextCheckpoint}
          distanceToNextMeters={distanceToNextMeters}
        />

        <MasterControls
          status={raceState.status}
          pendingCheckpoints={pendingCheckpoints}
          onStartRace={handleStartRace}
          onPauseRace={handlePauseRace}
          onResumeRace={handleResumeRace}
          onForceCheckpoint={handleForceCheckpoint}
          onResetRace={handleResetRace}
        />
      </div>
    </main>
  );
}
