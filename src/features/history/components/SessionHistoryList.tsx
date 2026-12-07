"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { SavedRaceSessionSummary } from "@/types/marathon";

const STAFF_PIN_STORAGE_KEY = "maraton_staff_pin";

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
  const [deleteTarget, setDeleteTarget] =
    useState<SavedRaceSessionSummary | null>(null);
  const [staffPin, setStaffPin] = useState("");
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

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

  const handleOpenDelete = (session: SavedRaceSessionSummary) => {
    const cachedPin =
      typeof window !== "undefined"
        ? (window.sessionStorage.getItem(STAFF_PIN_STORAGE_KEY) ?? "")
        : "";
    setStaffPin(cachedPin);
    setDeleteError(null);
    setDeleteTarget(session);
  };

  const handleConfirmDelete = async (
    event: React.FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();
    if (!deleteTarget || !staffPin.trim()) return;

    setIsDeleting(true);
    setDeleteError(null);

    try {
      const response = await fetch(
        `/api/sessions/${encodeURIComponent(deleteTarget.id)}`,
        {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ pin: staffPin.trim() }),
        },
      );

      if (!response.ok) {
        setDeleteError(
          response.status === 401
            ? "PIN de Staff incorrecto."
            : "No se pudo eliminar la sesión.",
        );
        if (response.status === 401) {
          setStaffPin("");
        }
        return;
      }

      setSessions((prev) =>
        prev.filter((item) => item.id !== deleteTarget.id),
      );
      setDeleteTarget(null);
    } catch {
      setDeleteError("Error de red al eliminar la sesión.");
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <main className="min-h-dvh bg-[#f6f4ee] px-5 py-8 text-zinc-900">
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
        <header className="flex items-center justify-between gap-3 border-b-2 border-[#2ca6a4]/40 pb-4">
          <div>
            <Link
              href="/"
              className="text-xs font-extrabold uppercase tracking-wider text-[#2ca6a4] hover:underline"
            >
              ← SHEKOS RACE
            </Link>
            <h1 className="mt-1 text-3xl font-black italic tracking-tight text-[#2ca6a4]">
              SHEKOS RACE · HISTORIAL
            </h1>
            <p className="font-serif text-xs font-bold tracking-[0.18em] text-zinc-700 uppercase">
              FER Y KARLA · 20 FEBRERO 2027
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
              <li
                key={session.id}
                className="flex flex-col gap-3 rounded-2xl border border-neutral-200 bg-white p-4 shadow-xs transition hover:border-rose-300 hover:shadow-sm"
              >
                <Link
                  href={`/history/${session.id}`}
                  className="flex flex-col gap-2"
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

                <div className="flex items-center justify-between gap-2 border-t border-neutral-100 pt-2.5">
                  <Link
                    href={`/history/${session.id}`}
                    className="text-xs font-extrabold text-rose-600 hover:underline"
                  >
                    Ver recuerdo completo →
                  </Link>
                  <button
                    type="button"
                    onClick={() => handleOpenDelete(session)}
                    className="cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-bold text-neutral-500 transition hover:bg-rose-50 hover:text-rose-700"
                  >
                    Eliminar 🔒
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* PIN-protected delete confirmation modal */}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-session-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/75 p-5 backdrop-blur-xs"
        >
          <form
            onSubmit={handleConfirmDelete}
            className="flex w-full max-w-sm flex-col gap-4 rounded-3xl bg-white p-6 text-neutral-950 shadow-2xl"
          >
            <div className="flex flex-col gap-1">
              <h2
                id="delete-session-title"
                className="text-lg font-extrabold text-neutral-950"
              >
                ¿Eliminar esta sesión?
              </h2>
              <p className="text-xs font-medium text-neutral-600">
                Se borrará permanentemente{" "}
                <strong className="text-neutral-900">
                  {deleteTarget.name}
                </strong>{" "}
                junto con sus fotos y logs archivados.
              </p>
            </div>

            <div className="flex flex-col gap-1">
              <label
                htmlFor="delete-staff-pin"
                className="text-xs font-bold text-neutral-700"
              >
                PIN de Staff para confirmar
              </label>
              <input
                id="delete-staff-pin"
                type="password"
                inputMode="numeric"
                pattern="[0-9]*"
                placeholder="••••"
                value={staffPin}
                onChange={(e) => setStaffPin(e.target.value)}
                disabled={isDeleting}
                className="min-h-12 w-full rounded-xl border border-neutral-300 bg-neutral-50 px-4 text-center font-mono text-xl tracking-[0.35em] text-neutral-950 focus:border-rose-600 focus:outline-none"
              />
            </div>

            {deleteError && (
              <p
                role="alert"
                className="rounded-xl bg-rose-50 px-3 py-2 text-center text-xs font-bold text-rose-700 ring-1 ring-rose-200"
              >
                {deleteError}
              </p>
            )}

            <div className="flex gap-2.5">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setDeleteTarget(null)}
                className="flex min-h-12 flex-1 cursor-pointer items-center justify-center rounded-xl border border-neutral-300 bg-neutral-100 px-4 text-xs font-bold text-neutral-800 hover:bg-neutral-200"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isDeleting || staffPin.trim().length === 0}
                className="flex min-h-12 flex-1 cursor-pointer items-center justify-center rounded-xl bg-rose-600 px-4 text-xs font-extrabold text-white hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isDeleting ? "Eliminando…" : "Sí, eliminar"}
              </button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}
