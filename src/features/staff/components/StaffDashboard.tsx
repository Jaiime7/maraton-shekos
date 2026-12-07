"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  buildSmoothHeartRoute,
  calculateHaversineMeters,
  HeartMap,
} from "@/features/map";
import {
  fetchCheckpoints,
  fetchRaceState,
  INITIAL_MOCK_RACE_STATE,
  isSupabaseConfigured,
  MOCK_CHECKPOINTS,
  MOCK_ROUTE,
  subscribeToRaceState,
} from "@/lib/supabase";
import type {
  Checkpoint,
  Coordinates,
  RaceState,
  RouteGeometry,
} from "@/types/marathon";
import { CheckpointEditor } from "./CheckpointEditor";
import { LiveRadarStats } from "./LiveRadarStats";
import { MasterControls } from "./MasterControls";
import { StaffPinGate } from "./StaffPinGate";

const STAFF_AUTH_STORAGE_KEY = "maraton_staff_unlocked";
const STAFF_PIN_STORAGE_KEY = "maraton_staff_pin";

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
  checkpoints: initialCheckpoints = MOCK_CHECKPOINTS,
  route = MOCK_ROUTE,
  onStateChange,
}: StaffDashboardProps) {
  const [checkpoints, setCheckpoints] =
    useState<Checkpoint[]>(initialCheckpoints);
  const [isUnlocked, setIsUnlocked] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return window.sessionStorage.getItem(STAFF_AUTH_STORAGE_KEY) === "1";
  });
  const [staffPin, setStaffPin] = useState<string>(() => {
    if (typeof window === "undefined") return "";
    return window.sessionStorage.getItem(STAFF_PIN_STORAGE_KEY) ?? "";
  });

  const [raceState, setRaceState] = useState<RaceState>(initialRaceState);
  const [isRealtimeConnected, setIsRealtimeConnected] = useState(false);
  const [lastActionMessage, setLastActionMessage] = useState<string | null>(
    null,
  );
  const [editingCheckpointId, setEditingCheckpointId] = useState<string | null>(
    null,
  );
  const [isSavingCheckpoints, setIsSavingCheckpoints] = useState(false);
  const [sessionNameInput, setSessionNameInput] = useState("");
  const [isSavingSession, setIsSavingSession] = useState(false);
  const [lastSavedSessionId, setLastSavedSessionId] = useState<string | null>(
    null,
  );

  const liveRoute = useMemo<RouteGeometry>(() => {
    if (checkpoints.length >= 2) {
      return buildSmoothHeartRoute(checkpoints);
    }
    return route;
  }, [checkpoints, route]);

  useEffect(() => {
    if (!isUnlocked) return;
    let active = true;

    void fetchCheckpoints().then(({ checkpoints: loaded, source }) => {
      if (active && source === "supabase") {
        setCheckpoints(loaded);
      }
    });

    void fetchRaceState().then(({ state, source }) => {
      if (active && source === "supabase") {
        setRaceState(state);
      }
    });

    const unsubscribe = subscribeToRaceState({
      onStateChange: (next) => {
        if (active) {
          setRaceState(next);
        }
      },
      onStatusChange: (connected) => {
        if (active) {
          setIsRealtimeConnected(connected);
        }
      },
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [isUnlocked]);

  const sendStaffAction = useCallback(
    async (
      action: "start" | "pause" | "resume" | "reset" | "force_checkpoint",
      checkpointId?: string,
    ) => {
      if (!isSupabaseConfigured() || !staffPin) return;
      try {
        const response = await fetch("/api/staff/action", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ pin: staffPin, action, checkpointId }),
        });
        if (!response.ok) return;
        const data = (await response.json()) as {
          ok?: boolean;
          state?: RaceState;
        };
        if (data.ok && data.state) {
          setRaceState(data.state);
        }
      } catch {
        // Optimistic local state remains active if network briefly drops.
      }
    },
    [staffPin],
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

  const handleAuthenticated = useCallback((verifiedPin: string) => {
    if (typeof window !== "undefined") {
      window.sessionStorage.setItem(STAFF_AUTH_STORAGE_KEY, "1");
      window.sessionStorage.setItem(STAFF_PIN_STORAGE_KEY, verifiedPin);
    }
    setStaffPin(verifiedPin);
    setIsUnlocked(true);
  }, []);

  const handleLock = useCallback(() => {
    if (typeof window !== "undefined") {
      window.sessionStorage.removeItem(STAFF_AUTH_STORAGE_KEY);
      window.sessionStorage.removeItem(STAFF_PIN_STORAGE_KEY);
    }
    setStaffPin("");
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
    void sendStaffAction("start");
  }, [commitState, sendStaffAction]);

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
    void sendStaffAction("pause");
  }, [commitState, sendStaffAction]);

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
    void sendStaffAction("resume");
  }, [commitState, sendStaffAction]);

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
      void sendStaffAction("force_checkpoint", checkpoint.id);
    },
    [checkpoints, commitState, sendStaffAction],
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
    void sendStaffAction("reset");
  }, [checkpoints, commitState, route.path, sendStaffAction]);

  const handlePickCheckpointCoords = useCallback(
    (coords: Coordinates) => {
      if (!editingCheckpointId) return;

      setCheckpoints((prev) => {
        const targetIndex = prev.findIndex(
          (cp) => cp.id === editingCheckpointId,
        );
        if (targetIndex === -1) return prev;

        const isStartOrFinish =
          targetIndex === 0 || targetIndex === prev.length - 1;

        const updatedCoords = prev.map((cp, idx) => {
          if (idx === targetIndex) {
            return { ...cp, coordinates: coords };
          }
          if (isStartOrFinish && (idx === 0 || idx === prev.length - 1)) {
            return { ...cp, coordinates: coords };
          }
          return cp;
        });

        let cumulativeMeters = 0;
        return updatedCoords.map((cp, idx) => {
          if (idx === 0) {
            return { ...cp, kilometer: 0 };
          }
          cumulativeMeters += calculateHaversineMeters(
            updatedCoords[idx - 1].coordinates,
            cp.coordinates,
          );
          return {
            ...cp,
            kilometer: Math.round((cumulativeMeters / 1000) * 10) / 10,
          };
        });
      });

      const target = checkpoints.find((cp) => cp.id === editingCheckpointId);
      setLastActionMessage(
        `Punto movido: ${target?.friendName ?? editingCheckpointId} (${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}). Pulsa "Guardar puntos en vivo" para aplicarlo a todos.`,
      );
    },
    [checkpoints, editingCheckpointId],
  );

  const handleAssignFriend = useCallback(
    (checkpointId: string, nextFriendName: string) => {
      setCheckpoints((prev) => {
        const targetIndex = prev.findIndex((cp) => cp.id === checkpointId);
        if (targetIndex <= 0) return prev;

        const currentFriend = prev[targetIndex].friendName;
        if (currentFriend === nextFriendName) return prev;

        const otherIndex = prev.findIndex(
          (cp, idx) => idx > 0 && cp.friendName === nextFriendName,
        );

        return prev.map((cp, idx) => {
          if (idx === targetIndex) {
            return { ...cp, friendName: nextFriendName };
          }
          if (otherIndex !== -1 && idx === otherIndex) {
            return { ...cp, friendName: currentFriend };
          }
          return cp;
        });
      });

      setLastActionMessage(
        `Orden actualizado (${nextFriendName}). Pulsa "Guardar puntos en vivo" para aplicarlo a todos.`,
      );
    },
    [],
  );

  const handleSaveCheckpoints = useCallback(async () => {
    setIsSavingCheckpoints(true);
    try {
      const payloadCheckpoints = checkpoints.map((cp) => ({
        id: cp.id,
        lat: cp.coordinates.lat,
        lng: cp.coordinates.lng,
        kilometer: cp.kilometer,
        title: cp.title,
        clue: cp.clue,
        radiusMeters: cp.radiusMeters,
        type: cp.type,
        friendName: cp.friendName,
        rewardOrGameTitle: cp.rewardOrGameTitle,
        rewardOrGameDescription: cp.rewardOrGameDescription,
      }));

      const response = await fetch("/api/staff/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pin: staffPin,
          action: "update_checkpoints",
          checkpoints: payloadCheckpoints,
        }),
      });

      if (!response.ok) {
        setLastActionMessage(
          "No se pudo guardar en Supabase. Verifica tu PIN o conexión.",
        );
        return;
      }

      setEditingCheckpointId(null);
      setLastActionMessage(
        "Puntos guardados en Supabase. Todos los móviles verán el nuevo corazón al recargar.",
      );
    } catch {
      setLastActionMessage("Error de red al guardar los puntos.");
    } finally {
      setIsSavingCheckpoints(false);
    }
  }, [checkpoints, staffPin]);

  const handleSaveSession = useCallback(async () => {
    setIsSavingSession(true);
    try {
      const response = await fetch("/api/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pin: staffPin,
          name: sessionNameInput.trim() || undefined,
        }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        session?: { id: string; name: string };
        error?: string;
      };
      if (!response.ok || !data.ok || !data.session) {
        setLastActionMessage(
          data.error ?? "No se pudo guardar la sesión en el historial.",
        );
        return;
      }
      setLastSavedSessionId(data.session.id);
      setSessionNameInput("");
      setLastActionMessage(
        `Sesión "${data.session.name}" guardada en el historial con mapa, fotos, tiempos y logs.`,
      );
    } catch {
      setLastActionMessage("Error de red al guardar la sesión.");
    } finally {
      setIsSavingSession(false);
    }
  }, [sessionNameInput, staffPin]);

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
              Fernando &amp; Karla ·{" "}
              {isRealtimeConnected ? "En vivo (Supabase)" : "Modo local"}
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
          route={liveRoute}
          mapClickEnabled={Boolean(editingCheckpointId)}
          onMapClick={handlePickCheckpointCoords}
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

        <CheckpointEditor
          checkpoints={checkpoints}
          selectedCheckpointId={editingCheckpointId}
          isSaving={isSavingCheckpoints}
          onSelectCheckpoint={setEditingCheckpointId}
          onAssignFriend={handleAssignFriend}
          onSaveToSupabase={handleSaveCheckpoints}
        />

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

        {/* Save Session & History Archive */}
        <section className="rounded-2xl bg-slate-900 p-4 ring-1 ring-white/10">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold uppercase tracking-wider text-white">
                Guardar Sesión y Recuerdos
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Archiva la carrera actual (mapa, vídeo, fotos, tiempos y logs)
                antes de reiniciar.
              </p>
            </div>
            <Link
              href="/history"
              className="flex min-h-10 items-center rounded-xl bg-slate-800 px-3.5 text-xs font-extrabold text-slate-100 ring-1 ring-white/15 hover:bg-slate-700"
            >
              Ver historial ↗
            </Link>
          </div>

          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={sessionNameInput}
              onChange={(event) => setSessionNameInput(event.target.value)}
              placeholder="Nombre opcional (ej. Maratón Real o Ensayo 1)"
              className="min-h-11 flex-1 rounded-xl bg-slate-950 px-3.5 text-xs font-semibold text-white ring-1 ring-slate-700 placeholder:text-slate-500 focus:ring-2 focus:ring-rose-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={handleSaveSession}
              disabled={isSavingSession}
              className="flex min-h-11 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-rose-600 px-4 text-xs font-extrabold text-white shadow-sm transition hover:bg-rose-500 disabled:opacity-50"
            >
              {isSavingSession ? "Guardando..." : "Guardar sesión"}
            </button>
          </div>

          {lastSavedSessionId && (
            <Link
              href={`/history/${lastSavedSessionId}`}
              className="mt-3 inline-flex items-center text-xs font-extrabold text-emerald-300 underline underline-offset-4 hover:text-emerald-200"
            >
              Abrir sesión recién guardada (vídeo, fotos y logs) →
            </Link>
          )}
        </section>
      </div>
    </main>
  );
}
