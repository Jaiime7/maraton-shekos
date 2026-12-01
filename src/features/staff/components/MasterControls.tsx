"use client";

import { useState } from "react";
import type { Checkpoint, RaceStatus } from "@/types/marathon";

export interface MasterControlsProps {
  status: RaceStatus;
  pendingCheckpoints: Checkpoint[];
  onStartRace: () => void;
  onPauseRace: () => void;
  onResumeRace: () => void;
  onForceCheckpoint: (checkpoint: Checkpoint) => void;
  onResetRace: () => void;
}

/**
 * Race Director Master Controls with outdoor-sized (>=48px) touch targets
 * and two-step confirmation for destructive reset.
 */
export function MasterControls({
  status,
  pendingCheckpoints,
  onStartRace,
  onPauseRace,
  onResumeRace,
  onForceCheckpoint,
  onResetRace,
}: MasterControlsProps) {
  const [selectedCheckpointId, setSelectedCheckpointId] = useState<string>("");
  const [confirmingReset, setConfirmingReset] = useState(false);

  const effectiveSelectedId =
    pendingCheckpoints.find((cp) => cp.id === selectedCheckpointId)?.id ??
    pendingCheckpoints[0]?.id ??
    "";

  const selectedCheckpoint =
    pendingCheckpoints.find((cp) => cp.id === effectiveSelectedId) ?? null;

  return (
    <section
      aria-label="Control Maestro de carrera"
      className="space-y-4 rounded-2xl bg-slate-900 p-4 text-white ring-1 ring-white/10"
    >
      <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-300">
        Control Maestro
      </h2>

      {/* Race lifecycle controls */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {status === "not_started" && (
          <button
            type="button"
            onClick={onStartRace}
            className="flex min-h-12 cursor-pointer items-center justify-center rounded-xl bg-emerald-600 px-4 text-sm font-extrabold text-white shadow-md transition hover:bg-emerald-500 sm:col-span-2"
          >
            ▶ Iniciar carrera ahora
          </button>
        )}

        {status === "running" && (
          <button
            type="button"
            onClick={onPauseRace}
            className="flex min-h-12 cursor-pointer items-center justify-center rounded-xl bg-amber-500 px-4 text-sm font-extrabold text-slate-950 shadow-md transition hover:bg-amber-400 sm:col-span-2"
          >
            ⏸ Pausar carrera
          </button>
        )}

        {status === "paused" && (
          <button
            type="button"
            onClick={onResumeRace}
            className="flex min-h-12 cursor-pointer items-center justify-center rounded-xl bg-emerald-600 px-4 text-sm font-extrabold text-white shadow-md transition hover:bg-emerald-500 sm:col-span-2"
          >
            ▶ Reanudar carrera
          </button>
        )}

        {status === "finished" && (
          <div className="flex min-h-12 items-center justify-center rounded-xl bg-rose-950/80 px-4 text-sm font-extrabold text-rose-200 ring-1 ring-rose-500/40 sm:col-span-2">
            🏁 Carrera completada (Corazón 6 km iluminado)
          </div>
        )}
      </div>

      {/* Remote force-unlock checkpoint */}
      <div className="space-y-2 rounded-xl bg-slate-950 p-3.5 ring-1 ring-white/5">
        <label
          htmlFor="staff-force-cp-select"
          className="block text-xs font-extrabold uppercase tracking-wider text-slate-300"
        >
          Desbloqueo remoto de checkpoint
        </label>

        {pendingCheckpoints.length > 0 ? (
          <div className="flex flex-col gap-2 sm:flex-row">
            <select
              id="staff-force-cp-select"
              value={effectiveSelectedId}
              onChange={(e) => setSelectedCheckpointId(e.target.value)}
              className="min-h-12 flex-1 rounded-xl bg-slate-900 px-3 text-sm font-bold text-white ring-1 ring-slate-700 focus:ring-2 focus:ring-rose-500 focus:outline-none"
            >
              {pendingCheckpoints.map((cp) => (
                <option key={cp.id} value={cp.id}>
                  Km {cp.kilometer.toFixed(1).replace(".", ",")} — {cp.title}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={!selectedCheckpoint}
              onClick={() => {
                if (selectedCheckpoint) onForceCheckpoint(selectedCheckpoint);
              }}
              className="flex min-h-12 cursor-pointer items-center justify-center rounded-xl bg-rose-600 px-5 text-sm font-extrabold text-white shadow-md transition hover:bg-rose-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Forzar desbloqueo
            </button>
          </div>
        ) : (
          <p className="text-xs font-semibold text-slate-400">
            No quedan checkpoints pendientes por desbloquear.
          </p>
        )}
      </div>

      {/* Reset race with two-step safety guard */}
      <div className="pt-1">
        {!confirmingReset ? (
          <button
            type="button"
            onClick={() => setConfirmingReset(true)}
            className="flex min-h-12 w-full cursor-pointer items-center justify-center rounded-xl bg-slate-800 px-4 text-xs font-extrabold uppercase tracking-wider text-slate-200 ring-1 ring-slate-700 transition hover:bg-slate-700"
          >
            Reiniciar estado de carrera
          </button>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setConfirmingReset(false)}
              className="flex min-h-12 cursor-pointer items-center justify-center rounded-xl bg-slate-800 px-4 text-xs font-extrabold text-slate-200 transition hover:bg-slate-700"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirmingReset(false);
                onResetRace();
              }}
              className="flex min-h-12 cursor-pointer items-center justify-center rounded-xl bg-red-600 px-4 text-xs font-extrabold text-white shadow-md transition hover:bg-red-500"
            >
              Confirmar reinicio
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
