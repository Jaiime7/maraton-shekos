"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import type {
  Checkpoint,
  CheckpointSelfie,
  RaceProgress,
} from "@/types/marathon";
import {
  triggerCheckpointVibration,
  triggerFinishConfetti,
} from "../feedback";
import { fetchCheckpointSelfies } from "../selfie";

export interface FinisherCardProps {
  progress: RaceProgress;
  checkpoints: Checkpoint[];
  selfies?: CheckpointSelfie[];
  onViewMap?: () => void;
}

function formatTotalDuration(
  startedAt: string | null,
  finishedAt: string | null,
): string {
  if (!startedAt || !finishedAt) return "—";
  const startMs = Date.parse(startedAt);
  const endMs = Date.parse(finishedAt);
  if (Number.isNaN(startMs) || Number.isNaN(endMs)) return "—";

  const totalSeconds = Math.max(0, Math.floor((endMs - startMs) / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (value: number) => String(value).padStart(2, "0");

  return hours > 0
    ? `${hours}:${pad(minutes)}:${pad(seconds)}`
    : `${pad(minutes)}:${pad(seconds)}`;
}

export function FinisherCard({
  progress,
  checkpoints,
  selfies: initialSelfies = [],
  onViewMap,
}: FinisherCardProps) {
  const [selfies, setSelfies] = useState<CheckpointSelfie[]>(initialSelfies);

  useEffect(() => {
    triggerCheckpointVibration([250, 100, 250, 100, 400]);
    const stopConfetti = triggerFinishConfetti();

    let active = true;
    void fetchCheckpointSelfies().then((loaded) => {
      if (active && loaded.length > 0) {
        setSelfies(loaded);
      }
    });

    return () => {
      active = false;
      stopConfetti();
    };
  }, []);

  const peopleCheckpoints = checkpoints.filter(
    (cp) => Boolean(cp.friendName) || cp.type === "friend",
  );
  const completedSet = new Set(progress.completedCheckpointIds);
  const unlockedFriends = peopleCheckpoints.filter((cp) =>
    completedSet.has(cp.id),
  ).length;
  const pelotonPercent =
    peopleCheckpoints.length > 0
      ? Math.round((unlockedFriends / peopleCheckpoints.length) * 100)
      : 100;
  const totalDistanceKm =
    checkpoints.length > 0
      ? Math.max(...checkpoints.map((cp) => cp.kilometer), 1)
      : 6;

  const mergedSelfies =
    selfies.length >= initialSelfies.length ? selfies : initialSelfies;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="finisher-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-neutral-950/75 p-4 backdrop-blur-sm sm:items-center"
    >
      <motion.section
        initial={{ opacity: 0, y: 32, scale: 0.95 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: "spring", stiffness: 280, damping: 24 }}
        className="flex max-h-[92dvh] w-full max-w-lg flex-col gap-5 overflow-y-auto rounded-2xl border-2 border-zinc-900 bg-[#fbfaf6] p-6 text-center text-zinc-900 shadow-2xl ring-4 ring-[#2ca6a4]/40"
      >
        <div className="flex flex-col items-center gap-1.5 border-b border-[#2ca6a4]/40 pb-4">
          <div className="flex w-full items-center justify-between text-[11px] font-extrabold uppercase tracking-widest text-zinc-700">
            <span>07 DIC</span>
            <span className="h-2 w-12 shekos-checkered opacity-80" />
            <span className="text-[#2ca6a4]">FINISHER</span>
          </div>
          <p className="mt-1 text-3xl font-black italic tracking-tight text-[#2ca6a4]">
            SHEKOS RACE
          </p>
          <h2
            id="finisher-title"
            className="font-serif text-2xl font-bold tracking-[0.14em] text-zinc-900 uppercase"
          >
            FER Y KARLA
          </h2>
          <p className="font-serif text-xs font-semibold tracking-[0.2em] text-zinc-600 uppercase">
            20 FEBRERO 2027
          </p>
          <p className="mt-1 text-sm font-medium text-zinc-600">
            Habéis completado el recorrido de{" "}
            {totalDistanceKm.toFixed(1).replace(".", ",")} km rodeados de todo
            el pelotón.
          </p>
        </div>

        {/* Finisher metrics */}
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-2xl border border-neutral-200 bg-neutral-50 px-2.5 py-3">
            <p className="text-[11px] font-bold uppercase tracking-wide text-neutral-500">
              Tiempo
            </p>
            <p className="mt-1 font-mono text-lg font-extrabold text-neutral-950 tabular-nums">
              {formatTotalDuration(progress.startedAt, progress.finishedAt)}
            </p>
          </div>
          <div className="rounded-2xl border border-neutral-200 bg-neutral-50 px-2.5 py-3">
            <p className="text-[11px] font-bold uppercase tracking-wide text-neutral-500">
              Distancia
            </p>
            <p className="mt-1 font-mono text-lg font-extrabold text-rose-700 tabular-nums">
              {totalDistanceKm.toFixed(1).replace(".", ",")} km
            </p>
          </div>
          <div className="rounded-2xl border border-neutral-200 bg-neutral-50 px-2.5 py-3">
            <p className="text-[11px] font-bold uppercase tracking-wide text-neutral-500">
              Pelotón
            </p>
            <p className="mt-1 font-mono text-lg font-extrabold text-emerald-700 tabular-nums">
              {pelotonPercent}%
            </p>
          </div>
        </div>

        {/* Selfie Album of the entire snowball run */}
        <div className="flex flex-col gap-3 rounded-2xl border border-rose-200 bg-rose-50/60 p-4 text-left">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-extrabold uppercase tracking-wider text-rose-800">
              Álbum de la Bola de Nieve
            </p>
            <span className="font-mono text-xs font-bold text-rose-700">
              {mergedSelfies.length} fotos
            </span>
          </div>

          {mergedSelfies.length > 0 ? (
            <div className="grid grid-cols-2 gap-2.5">
              {mergedSelfies.map((selfie) => {
                const cp = checkpoints.find(
                  (item) => item.id === selfie.checkpointId,
                );
                const label =
                  selfie.friendName ?? cp?.friendName ?? cp?.title ?? "Selfie";

                return (
                  <figure
                    key={selfie.checkpointId}
                    className="overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-xs"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={selfie.photoData}
                      alt={`Selfie con ${label}`}
                      className="aspect-square w-full object-cover"
                    />
                    <figcaption className="flex items-center justify-between gap-1 px-2.5 py-1.5">
                      <span className="truncate text-xs font-extrabold text-neutral-900">
                        {label}
                      </span>
                      <a
                        href={selfie.photoData}
                        download={`selfie-${label.toLowerCase().replace(/\s+/g, "-")}.jpg`}
                        className="shrink-0 text-[11px] font-bold text-rose-600 underline underline-offset-2"
                      >
                        Guardar
                      </a>
                    </figcaption>
                  </figure>
                );
              })}
            </div>
          ) : (
            <p className="text-xs font-medium text-neutral-600">
              Aquí aparecerán todos los selfies guardados en cada punto del
              recorrido.
            </p>
          )}
        </div>

        {/* Final group photo callout */}
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-left">
          <p className="text-xs font-extrabold uppercase tracking-wider text-amber-800">
            Última misión en meta
          </p>
          <p className="mt-1 text-sm font-semibold leading-snug text-amber-950">
            Reuníos todos juntos en el punto de llegada para la foto final del
            equipo completo.
          </p>
        </div>

        <div className="flex flex-col gap-2.5">
          <Link
            href="/history"
            className="flex min-h-14 w-full items-center justify-center rounded-2xl bg-neutral-950 px-5 text-sm font-extrabold text-white shadow-sm transition hover:bg-neutral-800"
          >
            🎬 Ver replay en vídeo, fotos en mapa y logs
          </Link>
          {onViewMap && (
            <button
              type="button"
              onClick={onViewMap}
              className="flex min-h-14 w-full cursor-pointer items-center justify-center rounded-2xl bg-rose-600 px-5 text-base font-extrabold text-white shadow-sm transition active:scale-[0.99] hover:bg-rose-700"
            >
              Ver corazón completo en el mapa
            </button>
          )}
          <Link
            href="/"
            className="flex min-h-12 w-full items-center justify-center rounded-2xl border border-neutral-300 bg-neutral-100 px-5 text-sm font-bold text-neutral-800 hover:bg-neutral-200"
          >
            Volver al inicio
          </Link>
        </div>
      </motion.section>
    </div>
  );
}
