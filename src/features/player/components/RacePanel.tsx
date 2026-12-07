"use client";

import { useEffect, useRef, useState } from "react";
import { triggerCheckpointVibration } from "@/features/checkpoints";
import {
  buildGoogleMapsPointUrl,
  buildGoogleMapsWalkingRouteUrl,
  calculateHaversineMeters,
} from "@/features/map";
import type {
  Checkpoint,
  PlayerSession,
  RaceProgress,
} from "@/types/marathon";
import { PelotonBar } from "./PelotonBar";

export interface RacePanelProps {
  session: PlayerSession;
  progress: RaceProgress;
  nextCheckpoint: Checkpoint | null;
  checkpoints: Checkpoint[];
  onManualUnlock?: (checkpoint: Checkpoint) => void;
  wakeLockActive?: boolean;
}

const TOTAL_DISTANCE_KM = 6;

function formatElapsedTime(
  startedAt: string | null,
  finishedAt: string | null,
  nowMs: number,
): string {
  if (!startedAt) return "00:00";

  const startMs = Date.parse(startedAt);
  if (Number.isNaN(startMs)) return "00:00";

  const endMs = finishedAt ? Date.parse(finishedAt) : nowMs;
  const totalSeconds = Math.max(0, Math.floor((endMs - startMs) / 1000));

  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const pad = (value: number) => String(value).padStart(2, "0");

  if (hours > 0) {
    return `${hours}:${pad(minutes)}:${pad(seconds)}`;
  }

  return `${pad(minutes)}:${pad(seconds)}`;
}

function formatDistanceMeters(meters: number | null): string {
  if (meters === null) return "—";
  if (meters >= 1000) {
    return `${(meters / 1000).toFixed(2).replace(".", ",")} km`;
  }
  return `${Math.round(meters)} m`;
}

export function RacePanel({
  session,
  progress,
  nextCheckpoint,
  checkpoints,
  onManualUnlock,
  wakeLockActive = false,
}: RacePanelProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [confirmFarUnlock, setConfirmFarUnlock] = useState(false);

  const isTimerRunning = Boolean(progress.startedAt && !progress.finishedAt);

  useEffect(() => {
    if (!isTimerRunning) return;

    const intervalId = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);

    return () => window.clearInterval(intervalId);
  }, [isTimerRunning]);

  const isGuide = session.role === "guide";
  const isCouple = session.role === "couple";
  const isFriend = session.role === "friend";
  const isEmitter = isGuide || isCouple;
  const canReadClue = isEmitter;
  const guideMapsUrl = isGuide
    ? buildGoogleMapsWalkingRouteUrl(checkpoints)
    : null;

  const myCheckpointIndex = isFriend
    ? checkpoints.findIndex(
        (cp) =>
          cp.friendName &&
          cp.friendName.toLowerCase() ===
            session.displayName.trim().toLowerCase(),
      )
    : -1;
  const myCheckpoint =
    myCheckpointIndex !== -1 ? checkpoints[myCheckpointIndex] : null;
  const myCheckpointCompleted = myCheckpoint
    ? progress.completedCheckpointIds.includes(myCheckpoint.id)
    : false;
  const distanceToMyPointMeters =
    myCheckpoint && progress.currentLocation
      ? Math.round(
          calculateHaversineMeters(
            progress.currentLocation,
            myCheckpoint.coordinates,
          ),
        )
      : null;
  const myPointMapsUrl = myCheckpoint
    ? buildGoogleMapsPointUrl(myCheckpoint.coordinates)
    : null;

  const isNearNextCheckpoint = Boolean(
    nextCheckpoint &&
      ((progress.distanceToNextMeters !== null &&
        progress.distanceToNextMeters <= 60) ||
        nextCheckpoint.kilometer === 0),
  );

  const isApproachingMyPoint = Boolean(
    isFriend &&
      myCheckpoint &&
      !myCheckpointCompleted &&
      distanceToMyPointMeters !== null &&
      distanceToMyPointMeters <= 150,
  );

  const hasAlertedApproachRef = useRef(false);
  useEffect(() => {
    if (isApproachingMyPoint && !hasAlertedApproachRef.current) {
      hasAlertedApproachRef.current = true;
      triggerCheckpointVibration([250, 120, 250, 120, 250]);
    } else if (!isApproachingMyPoint) {
      hasAlertedApproachRef.current = false;
    }
  }, [isApproachingMyPoint]);
  const completedCount = progress.completedCheckpointIds.length;
  const totalCheckpoints = checkpoints.length;
  const totalDistanceKm =
    checkpoints.length > 0
      ? Math.max(...checkpoints.map((cp) => cp.kilometer), 1)
      : TOTAL_DISTANCE_KM;
  const clampedKm = Math.min(
    totalDistanceKm,
    Math.max(0, progress.currentKilometer),
  );
  const progressPercent = Math.round((clampedKm / totalDistanceKm) * 100);

  return (
    <section
      aria-label="Panel de carrera"
      className="flex flex-col gap-3.5 rounded-t-3xl border-t-4 border-[#2ca6a4] bg-[#fbfaf6] px-4 pt-4 pb-5 text-zinc-900 shadow-[0_-8px_24px_rgba(0,0,0,0.1)]"
    >
      {/* Bib brand strip */}
      <div className="flex items-center justify-between border-b border-[#2ca6a4]/30 pb-2 text-[11px] font-extrabold uppercase tracking-widest">
        <span className="italic text-[#2ca6a4]">SHEKOS RACE</span>
        <span className="font-serif tracking-[0.16em] text-zinc-700">
          FER Y KARLA · 07 DIC
        </span>
      </div>
      {/* Header: Dorsal + Role + Wake Lock indicator */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="shrink-0 rounded-xl bg-neutral-950 px-2.5 py-1 font-mono text-sm font-extrabold text-white">
            {session.dorsalNumber}
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-extrabold leading-tight text-neutral-950">
              {session.displayName}
            </p>
            <p className="text-xs font-semibold text-neutral-600">
              {isGuide
                ? "Jaime · GPS activo"
                : isCouple
                  ? "Novios · GPS activo"
                  : "Pelotón · En vivo"}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {isEmitter && wakeLockActive && (
            <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-800">
              Pantalla fija
            </span>
          )}
          <span className="rounded-full bg-rose-100 px-2.5 py-1 font-mono text-xs font-bold text-rose-800 tabular-nums">
            {isCouple
              ? `Paradas: ${completedCount}`
              : `CP ${completedCount}/${totalCheckpoints}`}
          </span>
        </div>
      </div>

      {/* Key metrics row */}
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-2xl border border-neutral-200 bg-neutral-50 px-3 py-2 text-center">
          <p className="text-[11px] font-bold uppercase tracking-wide text-neutral-500">
            Tiempo
          </p>
          <p className="mt-0.5 font-mono text-lg font-extrabold text-neutral-950 tabular-nums">
            {formatElapsedTime(progress.startedAt, progress.finishedAt, nowMs)}
          </p>
        </div>

        <div className="rounded-2xl border border-neutral-200 bg-neutral-50 px-3 py-2 text-center">
          <p className="text-[11px] font-bold uppercase tracking-wide text-neutral-500">
            Distancia
          </p>
          <p className="mt-0.5 font-mono text-lg font-extrabold text-rose-700 tabular-nums">
            {clampedKm.toFixed(1).replace(".", ",")}
            <span className="text-xs font-bold text-neutral-500">
              {isCouple
                ? " km"
                : ` / ${totalDistanceKm.toFixed(1).replace(".", ",")} km`}
            </span>
          </p>
        </div>

        <div className="rounded-2xl border border-neutral-200 bg-neutral-50 px-3 py-2 text-center">
          <p className="text-[11px] font-bold uppercase tracking-wide text-neutral-500">
            {isCouple ? "Destino" : "Siguiente"}
          </p>
          <p className="mt-0.5 font-mono text-lg font-extrabold text-neutral-950 tabular-nums">
            {isCouple
              ? "???"
              : formatDistanceMeters(progress.distanceToNextMeters)}
          </p>
        </div>
      </div>

      {/* Progress bar (hidden for couple so total route length stays a surprise) */}
      {!isCouple && (
        <div
          role="progressbar"
          aria-label="Progreso del corazón"
          aria-valuenow={progressPercent}
          aria-valuemin={0}
          aria-valuemax={100}
          className="h-2.5 w-full overflow-hidden rounded-full bg-neutral-200"
        >
          <div
            className="h-full rounded-full bg-rose-600 transition-all duration-500"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      )}

      {/* Next checkpoint clue / mystery card for Couple / live status for Friends */}
      {nextCheckpoint ? (
        isCouple ? (
          <div className="flex flex-col gap-2.5 rounded-2xl border border-rose-200 bg-rose-50/70 p-3.5">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-rose-700">
                {isNearNextCheckpoint
                  ? "¡Estáis muy cerca!"
                  : "Recorrido sorpresa en curso"}
              </p>
              <p className="text-sm font-extrabold text-neutral-950">
                {isNearNextCheckpoint
                  ? "¡Habéis llegado a una parada sorpresa!"
                  : "Seguid a Jaime — la siguiente sorpresa es secreta"}
              </p>
              <p className="mt-0.5 text-xs font-medium leading-snug text-neutral-700">
                {isNearNextCheckpoint
                  ? "Pulsa el botón para descubrir quién os espera y hacer el selfie."
                  : "Cada parada se revelará al llegar y el dibujo del mapa irá apareciendo poco a poco."}
              </p>
            </div>

            {onManualUnlock &&
              (isNearNextCheckpoint ? (
                <button
                  type="button"
                  onClick={() => {
                    setConfirmFarUnlock(false);
                    onManualUnlock(nextCheckpoint);
                  }}
                  className="flex min-h-14 w-full cursor-pointer items-center justify-center rounded-xl bg-rose-600 px-4 text-sm font-extrabold text-white shadow-sm transition active:scale-[0.99] hover:bg-rose-700"
                >
                  ✨ Siguiente punto (¡Ya llegamos!)
                </button>
              ) : !confirmFarUnlock ? (
                <button
                  type="button"
                  onClick={() => setConfirmFarUnlock(true)}
                  className="flex min-h-11 w-full cursor-pointer items-center justify-center rounded-xl border border-neutral-300 bg-white px-4 text-xs font-bold text-neutral-700 transition hover:bg-neutral-100"
                >
                  Siguiente punto
                </button>
              ) : (
                <div className="flex flex-col gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3">
                  <p className="text-xs font-extrabold text-amber-950">
                    ¿Estás cerca del punto?
                  </p>
                  <p className="text-[11px] font-medium text-amber-900">
                    Aún parece que estáis lejos por GPS. Ábrelo solo si ya
                    estáis en la parada con Jaime.
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmFarUnlock(false)}
                      className="flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-lg bg-white px-3 text-xs font-bold text-neutral-800 ring-1 ring-neutral-300 hover:bg-neutral-100"
                    >
                      Todavía no
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmFarUnlock(false);
                        onManualUnlock(nextCheckpoint);
                      }}
                      className="flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-lg bg-rose-600 px-3 text-xs font-extrabold text-white hover:bg-rose-700"
                    >
                      Sí, ya estamos aquí
                    </button>
                  </div>
                </div>
              ))}
          </div>
        ) : (
          <div className="flex flex-col gap-2.5 rounded-2xl border border-rose-200 bg-rose-50/70 p-3.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-wider text-rose-700">
                  Siguiente punto · Km{" "}
                  {nextCheckpoint.kilometer.toFixed(1).replace(".", ",")}
                </p>
                <p className="text-sm font-extrabold text-neutral-950">
                  {nextCheckpoint.title}
                </p>
              </div>
            </div>

            <p className="text-sm font-medium leading-snug text-neutral-800">
              {canReadClue
                ? nextCheckpoint.clue
                : "La bola de nieve avanza hacia este punto. Sigue su posición en directo en el mapa."}
            </p>

            {isGuide && onManualUnlock && (
              <button
                type="button"
                onClick={() => onManualUnlock(nextCheckpoint)}
                className="flex min-h-12 w-full cursor-pointer items-center justify-center rounded-xl border-2 border-neutral-900 bg-white px-4 text-sm font-extrabold text-neutral-950 transition active:scale-[0.99] hover:bg-neutral-100"
              >
                Ya estoy aquí (desbloquear manual)
              </button>
            )}
          </div>
        )
      ) : (
        <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-3.5 text-center">
          <p className="text-sm font-extrabold text-emerald-900">
            ¡Corazón completado! Todos los checkpoints superados.
          </p>
        </div>
      )}

      {/* Personal waiting spot card for each Pelotón friend */}
      {isFriend && myCheckpoint && (
        <div
          className={`flex flex-col gap-2.5 rounded-2xl border-2 p-3.5 transition ${
            isApproachingMyPoint
              ? "border-rose-600 bg-rose-50 shadow-md shadow-rose-500/20"
              : "border-neutral-900 bg-neutral-50"
          }`}
        >
          {isApproachingMyPoint && distanceToMyPointMeters !== null && (
            <div
              role="alert"
              className="flex items-center justify-between gap-2 rounded-xl bg-rose-600 px-3.5 py-2.5 text-white shadow-sm"
            >
              <span className="text-xs font-extrabold uppercase tracking-wide">
                🚨 ¡Vienen a {Math.round(distanceToMyPointMeters)} m! Prepárate
                para salir
              </span>
              <span className="h-2.5 w-2.5 shrink-0 animate-ping rounded-full bg-white" />
            </div>
          )}

          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-rose-700">
                Tu punto de espera · Punto {myCheckpointIndex + 1} (Km{" "}
                {myCheckpoint.kilometer.toFixed(1).replace(".", ",")})
              </p>
              <p className="text-sm font-extrabold text-neutral-950">
                {myCheckpoint.title}
              </p>
            </div>
            {myCheckpointCompleted ? (
              <span className="shrink-0 rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-extrabold text-emerald-800">
                ¡Ya unido!
              </span>
            ) : (
              distanceToMyPointMeters !== null && (
                <span className="shrink-0 rounded-full bg-rose-100 px-2.5 py-1 font-mono text-xs font-extrabold text-rose-800 tabular-nums">
                  A {formatDistanceMeters(distanceToMyPointMeters)}
                </span>
              )
            )}
          </div>

          {myPointMapsUrl && (
            <a
              href={myPointMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-neutral-950 px-4 text-xs font-extrabold text-white transition hover:bg-neutral-800"
            >
              Ir a mi punto exacto en Google Maps ↗
            </a>
          )}
        </div>
      )}

      {/* Guide-only full walking route link in Google Maps */}
      {guideMapsUrl && (
        <a
          href={guideMapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-neutral-300 bg-neutral-950 px-4 text-xs font-extrabold text-white transition hover:bg-neutral-800"
        >
          Abrir ruta completa en Google Maps (a pie) ↗
        </a>
      )}

      {/* Snowball peloton bar (locked friends hidden as "?" for Fernando & Karla) */}
      <PelotonBar
        checkpoints={checkpoints}
        completedCheckpointIds={progress.completedCheckpointIds}
        hideLockedNames={isCouple}
      />
    </section>
  );
}
