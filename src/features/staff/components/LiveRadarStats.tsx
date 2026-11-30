"use client";

import { useEffect, useState } from "react";
import { formatDistanceMeters } from "@/features/map";
import type { Checkpoint, RaceState, RaceStatus } from "@/types/marathon";

interface LiveRadarStatsProps {
  raceState: RaceState;
  checkpoints: Checkpoint[];
  nextCheckpoint: Checkpoint | null;
  distanceToNextMeters: number | null;
}

const STATUS_META: Record<
  RaceStatus,
  { label: string; badgeClass: string; dotClass: string }
> = {
  not_started: {
    label: "Sin iniciar",
    badgeClass: "bg-slate-800 text-slate-200 ring-slate-700",
    dotClass: "bg-slate-400",
  },
  running: {
    label: "En curso",
    badgeClass: "bg-emerald-950 text-emerald-300 ring-emerald-700/60",
    dotClass: "animate-pulse bg-emerald-400",
  },
  paused: {
    label: "Pausada",
    badgeClass: "bg-amber-950 text-amber-300 ring-amber-700/60",
    dotClass: "bg-amber-400",
  },
  finished: {
    label: "Finalizada · 6 km",
    badgeClass: "bg-rose-950 text-rose-200 ring-rose-500/60",
    dotClass: "bg-rose-400",
  },
};

function formatElapsed(startedAt: string | null, finishedAt: string | null, nowMs: number): string {
  if (!startedAt) return "00:00:00";
  const startMs = Date.parse(startedAt);
  if (Number.isNaN(startMs)) return "00:00:00";
  const endMs = finishedAt ? Date.parse(finishedAt) : nowMs;
  const diffSeconds = Math.max(0, Math.floor((endMs - startMs) / 1000));

  const hours = Math.floor(diffSeconds / 3600);
  const minutes = Math.floor((diffSeconds % 3600) / 60);
  const seconds = diffSeconds % 60;

  return [hours, minutes, seconds]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}

/**
 * Live telemetry summary for the Race Director radar.
 */
export function LiveRadarStats({
  raceState,
  checkpoints,
  nextCheckpoint,
  distanceToNextMeters,
}: LiveRadarStatsProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (raceState.status !== "running") return;
    const interval = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [raceState.status]);

  const statusInfo = STATUS_META[raceState.status];
  const completedCount = raceState.progress.completedCheckpointIds.length;
  const totalCount = checkpoints.length;
  const kmFormatted = raceState.progress.currentKilometer
    .toFixed(1)
    .replace(".", ",");

  const friendCheckpoints = checkpoints.filter((cp) => cp.type === "friend");
  const joinedFriendsCount = friendCheckpoints.filter((cp) =>
    raceState.progress.completedCheckpointIds.includes(cp.id),
  ).length;

  return (
    <section
      aria-label="Telemetría en vivo de la bola de nieve"
      className="space-y-3 rounded-2xl bg-slate-900 p-4 text-white ring-1 ring-white/10"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-300">
          Radar en vivo · Bola de nieve
        </h2>
        <span
          className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-extrabold ring-1 ${statusInfo.badgeClass}`}
        >
          <span className={`h-2 w-2 rounded-full ${statusInfo.dotClass}`} />
          {statusInfo.label}
        </span>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="rounded-xl bg-slate-950 p-3 ring-1 ring-white/5">
          <span className="block text-[11px] font-bold uppercase text-slate-400">
            Distancia
          </span>
          <span className="mt-0.5 block font-mono text-xl font-extrabold text-white">
            {kmFormatted} <span className="text-xs text-slate-400">/ 6,0 km</span>
          </span>
        </div>

        <div className="rounded-xl bg-slate-950 p-3 ring-1 ring-white/5">
          <span className="block text-[11px] font-bold uppercase text-slate-400">
            Al sig. CP
          </span>
          <span className="mt-0.5 block font-mono text-xl font-extrabold text-rose-400">
            {nextCheckpoint ? formatDistanceMeters(distanceToNextMeters) : "META"}
          </span>
        </div>

        <div className="rounded-xl bg-slate-950 p-3 ring-1 ring-white/5">
          <span className="block text-[11px] font-bold uppercase text-slate-400">
            Cronómetro
          </span>
          <span className="mt-0.5 block font-mono text-xl font-extrabold text-white">
            {formatElapsed(
              raceState.progress.startedAt,
              raceState.progress.finishedAt,
              nowMs,
            )}
          </span>
        </div>

        <div className="rounded-xl bg-slate-950 p-3 ring-1 ring-white/5">
          <span className="block text-[11px] font-bold uppercase text-slate-400">
            Pelotón / CPs
          </span>
          <span className="mt-0.5 block font-mono text-xl font-extrabold text-white">
            {joinedFriendsCount}/{friendCheckpoints.length}{" "}
            <span className="text-xs text-slate-400">
              ({completedCount}/{totalCount})
            </span>
          </span>
        </div>
      </div>

      {/* Next checkpoint focus card */}
      <div className="rounded-xl bg-slate-950/80 p-3 ring-1 ring-white/5">
        {nextCheckpoint ? (
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-rose-400">
                Siguiente objetivo · Radio {nextCheckpoint.radiusMeters} m
              </span>
              <p className="text-sm font-extrabold text-white">
                {nextCheckpoint.title}
              </p>
              {nextCheckpoint.friendName && (
                <p className="text-xs text-slate-300">
                  Esperando: <strong className="text-white">{nextCheckpoint.friendName}</strong>
                </p>
              )}
            </div>
            <span className="self-start rounded-lg bg-slate-800 px-2.5 py-1 font-mono text-xs font-bold text-slate-200 sm:self-center">
              Km {nextCheckpoint.kilometer.toFixed(1).replace(".", ",")}
            </span>
          </div>
        ) : (
          <p className="text-sm font-extrabold text-rose-300">
            ❤️ Todos los checkpoints completados. ¡Corazón de 6 km cerrado!
          </p>
        )}
      </div>

      {/* Last forced event audit */}
      {raceState.forcedCheckpointEvent && (
        <p className="text-xs font-semibold text-amber-300">
          Último desbloqueo remoto:{" "}
          <code className="font-mono">{raceState.forcedCheckpointEvent.checkpointId}</code>{" "}
          a las{" "}
          {new Date(raceState.forcedCheckpointEvent.triggeredAt).toLocaleTimeString(
            "es-ES",
            { hour: "2-digit", minute: "2-digit", second: "2-digit" },
          )}
        </p>
      )}
    </section>
  );
}
