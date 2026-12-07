"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { SavedRaceSessionSummary } from "@/types/marathon";

function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (v: number) => String(v).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`;
}

export function SessionHistoryList() {
  const [sessions, setSessions] = useState<SavedRaceSessionSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch("/api/sessions", { cache: "no-store" })
      .then((res) => res.json())
      .then((data: { ok?: boolean; sessions?: SavedRaceSessionSummary[] }) => {
        if (active && Array.isArray(data.sessions)) {
          setSessions(data.sessions);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="min-h-dvh bg-neutral-50 px-5 py-8 text-neutral-950">
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
        <header className="flex items-center justify-between gap-3">
          <div>
            <Link
              href="/"
              className="text-xs font-extrabold text-rose-600 hover:underline"
            >
              ← Inicio
            </Link>
            <h1 className="mt-1 text-3xl font-extrabold tracking-tight">
              Historial y Recuerdos
            </h1>
            <p className="text-sm font-medium text-neutral-600">
              Recupera cualquier sesión guardada con replay en vídeo, fotos en
              el mapa, tiempos y logs.
            </p>
          </div>
        </header>

        {loading ? (
          <p className="rounded-2xl border border-neutral-200 bg-white p-6 text-center text-sm font-semibold text-neutral-500">
            Cargando sesiones guardadas…
          </p>
        ) : sessions.length === 0 ? (
          <div className="rounded-2xl border border-neutral-200 bg-white p-6 text-center">
            <p className="text-base font-extrabold text-neutral-900">
              Aún no hay sesiones guardadas
            </p>
            <p className="mt-1 text-sm text-neutral-600">
              Al finalizar una carrera o desde el botón{" "}
              <strong>Guardar sesión</strong> en <code>/staff</code> aparecerá
              aquí automáticamente.
            </p>
          </div>
        ) : (
          <ul className="flex flex-col gap-3">
            {sessions.map((session) => (
              <li key={session.id}>
                <Link
                  href={`/history/${session.id}`}
                  className="flex flex-col gap-2 rounded-2xl border border-neutral-200 bg-white p-4 shadow-xs transition hover:border-rose-400 hover:shadow-md"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="text-base font-extrabold text-neutral-950">
                      {session.name}
                    </h2>
                    <span className="shrink-0 rounded-full bg-rose-50 px-2.5 py-0.5 font-mono text-xs font-extrabold text-rose-700">
                      {formatDuration(session.totalDurationSeconds)}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-neutral-600">
                    <span>
                      {session.totalDistanceKm.toFixed(2).replace(".", ",")} km
                    </span>
                    <span>·</span>
                    <span>📸 {session.selfieCount} selfies</span>
                    <span>·</span>
                    <span>📍 {session.trackPointCount} puntos GPS</span>
                    <span>·</span>
                    <span>📋 {session.logCount} logs</span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}
