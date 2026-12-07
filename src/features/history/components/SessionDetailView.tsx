"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { CheckpointSelfie, SavedRaceSession } from "@/types/marathon";
import { exportSessionPosterPng } from "../posterExporter";
import { exportSessionReplayVideo } from "../videoExporter";
import { SessionReplayMap } from "./SessionReplayMap";

function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (v: number) => String(v).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`;
}

function formatPace(seconds: number, km: number): string {
  if (seconds <= 0 || km <= 0) return "—";
  const secPerKm = Math.round(seconds / km);
  const min = Math.floor(secPerKm / 60);
  const sec = secPerKm % 60;
  return `${min}:${String(sec).padStart(2, "0")} /km`;
}

function formatClock(iso: string | null | undefined): string {
  if (!iso) return "—";
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return "—";
  return new Date(ms).toLocaleTimeString("es-ES", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function SessionDetailView({ sessionId }: { sessionId: string }) {
  const [session, setSession] = useState<SavedRaceSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<{
    selfie: CheckpointSelfie;
    label: string;
  } | null>(null);
  const [exportingPercent, setExportingPercent] = useState<number | null>(null);
  const [isExportingPoster, setIsExportingPoster] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch(`/api/sessions/${encodeURIComponent(sessionId)}`, {
      cache: "no-store",
    })
      .then((res) => res.json())
      .then((data: { ok?: boolean; session?: SavedRaceSession; error?: string }) => {
        if (!active) return;
        if (data.ok && data.session) {
          setSession(data.session);
        } else {
          setError(data.error ?? "Sesión no encontrada.");
        }
      })
      .catch(() => {
        if (active) setError("Error cargando la sesión.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [sessionId]);

  const handleExportVideo = async () => {
    if (!session) return;
    setExportError(null);
    setExportingPercent(0);
    const result = await exportSessionReplayVideo(session, (pct) =>
      setExportingPercent(pct),
    );
    setExportingPercent(null);
    if (!result.ok && result.error) {
      setExportError(result.error);
    }
  };

  const handleExportPoster = async () => {
    if (!session) return;
    setExportError(null);
    setIsExportingPoster(true);
    const result = await exportSessionPosterPng(session);
    setIsExportingPoster(false);
    if (!result.ok && result.error) {
      setExportError(result.error);
    }
  };

  if (loading) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-neutral-50 p-6 text-sm font-bold text-neutral-600">
        Cargando recuerdo completo…
      </main>
    );
  }

  if (error || !session) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-neutral-50 p-6 text-center">
        <p className="text-base font-extrabold text-neutral-900">
          {error ?? "Sesión no encontrada"}
        </p>
        <Link
          href="/history"
          className="flex min-h-12 items-center rounded-xl bg-rose-600 px-5 text-sm font-extrabold text-white"
        >
          ← Volver al historial
        </Link>
      </main>
    );
  }

  return (
    <main className="min-h-dvh bg-[#f6f4ee] px-4 py-6 text-zinc-900">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#2ca6a4]/40 pb-4">
          <div>
            <Link
              href="/history"
              className="text-xs font-extrabold uppercase tracking-wider text-[#2ca6a4] hover:underline"
            >
              ← Historial SHEKOS RACE
            </Link>
            <h1 className="mt-1 text-2xl font-black italic tracking-tight text-[#2ca6a4]">
              SHEKOS RACE — {session.name}
            </h1>
            <p className="font-serif text-xs font-bold tracking-[0.16em] text-zinc-700 uppercase">
              FER Y KARLA · Inicio {formatClock(session.startedAt)} · Fin{" "}
              {formatClock(session.finishedAt)}
            </p>
          </div>
        </header>

        {/* Summary metrics */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-2xl border border-neutral-200 bg-white p-3.5 text-center">
            <p className="text-[11px] font-bold uppercase text-neutral-500">
              Tiempo total
            </p>
            <p className="mt-1 font-mono text-xl font-extrabold tabular-nums">
              {formatDuration(session.totalDurationSeconds)}
            </p>
          </div>
          <div className="rounded-2xl border border-neutral-200 bg-white p-3.5 text-center">
            <p className="text-[11px] font-bold uppercase text-neutral-500">
              Distancia
            </p>
            <p className="mt-1 font-mono text-xl font-extrabold text-rose-600 tabular-nums">
              {session.totalDistanceKm.toFixed(2).replace(".", ",")} km
            </p>
          </div>
          <div className="rounded-2xl border border-neutral-200 bg-white p-3.5 text-center">
            <p className="text-[11px] font-bold uppercase text-neutral-500">
              Ritmo medio
            </p>
            <p className="mt-1 font-mono text-xl font-extrabold tabular-nums">
              {formatPace(session.totalDurationSeconds, session.totalDistanceKm)}
            </p>
          </div>
          <div className="rounded-2xl border border-neutral-200 bg-white p-3.5 text-center">
            <p className="text-[11px] font-bold uppercase text-neutral-500">
              Selfies / GPS
            </p>
            <p className="mt-1 font-mono text-xl font-extrabold text-emerald-700 tabular-nums">
              {session.selfieCount} / {session.trackPointCount}
            </p>
          </div>
        </div>

        {exportError && (
          <p className="rounded-xl bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-700 ring-1 ring-rose-200">
            {exportError}
          </p>
        )}

        {/* Map with photo pins + Replay + Video & Poster download */}
        <SessionReplayMap
          session={session}
          onSelectSelfie={(selfie, label) => setLightbox({ selfie, label })}
          onExportVideo={handleExportVideo}
          exportingPercent={exportingPercent}
          onExportPoster={handleExportPoster}
          isExportingPoster={isExportingPoster}
        />

        {/* Splits / Checkpoint Timings */}
        <section className="rounded-3xl border border-neutral-200 bg-white p-5 shadow-xs">
          <h2 className="text-sm font-extrabold uppercase tracking-wider text-neutral-900">
            Tiempos por punto (Parciales)
          </h2>
          <div className="mt-3 divide-y divide-neutral-100">
            {session.checkpoints.map((cp, index) => {
              const unlockLog = session.eventLogs.find(
                (log) =>
                  log.checkpointId === cp.id &&
                  (log.type === "checkpoint_unlocked" ||
                    log.type === "checkpoint_forced" ||
                    log.type === "race_finished"),
              );
              const selfie = session.selfies.find(
                (s) => s.checkpointId === cp.id,
              );
              const hitTime = unlockLog?.timestamp ?? selfie?.takenAt ?? null;

              return (
                <div
                  key={cp.id}
                  className="flex items-center justify-between gap-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-extrabold text-neutral-950">
                      {index + 1}. {cp.friendName ?? cp.title}
                    </p>
                    <p className="truncate text-xs text-neutral-500">
                      {cp.title} · Km {cp.kilometer.toFixed(1).replace(".", ",")}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {selfie && (
                      <button
                        type="button"
                        onClick={() =>
                          setLightbox({
                            selfie,
                            label: cp.friendName ?? cp.title,
                          })
                        }
                        className="cursor-pointer rounded-lg bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-100"
                      >
                        📸 Foto
                      </button>
                    )}
                    <span className="font-mono text-xs font-extrabold text-neutral-800 tabular-nums">
                      {formatClock(hitTime)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Full Selfie Album */}
        {session.selfies.length > 0 && (
          <section className="rounded-3xl border border-neutral-200 bg-white p-5 shadow-xs">
            <h2 className="text-sm font-extrabold uppercase tracking-wider text-neutral-900">
              Álbum completo ({session.selfies.length} fotos)
            </h2>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {session.selfies.map((selfie) => {
                const cp = session.checkpoints.find(
                  (c) => c.id === selfie.checkpointId,
                );
                const label = selfie.friendName ?? cp?.friendName ?? "Selfie";
                return (
                  <figure
                    key={selfie.checkpointId}
                    className="overflow-hidden rounded-2xl border border-neutral-200 bg-neutral-50"
                  >
                    <button
                      type="button"
                      onClick={() => setLightbox({ selfie, label })}
                      className="block w-full cursor-pointer"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={selfie.photoData}
                        alt={`Selfie con ${label}`}
                        className="aspect-square w-full object-cover"
                      />
                    </button>
                    <figcaption className="flex items-center justify-between px-2.5 py-1.5">
                      <span className="truncate text-xs font-extrabold">
                        {label}
                      </span>
                      <a
                        href={selfie.photoData}
                        download={`selfie-${label.toLowerCase().replace(/\s+/g, "-")}.jpg`}
                        className="text-[11px] font-bold text-rose-600 underline"
                      >
                        Guardar
                      </a>
                    </figcaption>
                  </figure>
                );
              })}
            </div>
          </section>
        )}

        {/* Complete chronological logs */}
        <section className="rounded-3xl border border-neutral-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold uppercase tracking-wider text-neutral-900">
              Logs completos ({session.eventLogs.length} eventos)
            </h2>
            <span className="font-mono text-xs text-neutral-500">
              {session.trackPointCount} puntos GPS
            </span>
          </div>

          {session.eventLogs.length > 0 ? (
            <ul className="mt-3 max-h-80 space-y-1.5 overflow-y-auto font-mono text-xs">
              {session.eventLogs.map((log) => (
                <li
                  key={log.id}
                  className="flex items-start gap-2.5 rounded-xl bg-neutral-50 px-3 py-2 text-neutral-800"
                >
                  <span className="shrink-0 font-bold text-rose-600 tabular-nums">
                    {formatClock(log.timestamp)}
                  </span>
                  <span className="shrink-0 rounded bg-neutral-200 px-1.5 py-0.5 text-[10px] font-bold uppercase text-neutral-700">
                    {log.actorRole ?? "sys"}
                  </span>
                  <span className="font-sans font-medium">{log.message}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-xs text-neutral-500">
              No se registraron eventos en esta sesión.
            </p>
          )}
        </section>
      </div>

      {/* Photo lightbox */}
      {lightbox && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setLightbox(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/85 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex w-full max-w-md flex-col gap-3 rounded-3xl bg-white p-4 shadow-2xl"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={lightbox.selfie.photoData}
              alt={lightbox.label}
              className="max-h-[70dvh] w-full rounded-2xl object-cover"
            />
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-base font-extrabold text-neutral-950">
                  {lightbox.label}
                </p>
                <p className="font-mono text-xs text-neutral-500">
                  {formatClock(lightbox.selfie.takenAt)}
                </p>
              </div>
              <div className="flex gap-2">
                <a
                  href={lightbox.selfie.photoData}
                  download={`selfie-${lightbox.label.toLowerCase().replace(/\s+/g, "-")}.jpg`}
                  className="flex min-h-10 items-center rounded-xl bg-rose-600 px-3.5 text-xs font-extrabold text-white"
                >
                  Descargar
                </a>
                <button
                  type="button"
                  onClick={() => setLightbox(null)}
                  className="flex min-h-10 cursor-pointer items-center rounded-xl bg-neutral-200 px-3.5 text-xs font-extrabold text-neutral-800"
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
