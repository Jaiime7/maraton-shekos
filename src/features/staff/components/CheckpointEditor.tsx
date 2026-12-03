"use client";

import { buildGoogleMapsWalkingRouteUrl } from "@/features/map";
import type { Checkpoint } from "@/types/marathon";

export interface CheckpointEditorProps {
  checkpoints: Checkpoint[];
  selectedCheckpointId: string | null;
  isSaving: boolean;
  onSelectCheckpoint: (checkpointId: string | null) => void;
  onAssignFriend: (checkpointId: string, friendName: string) => void;
  onSaveToSupabase: () => void;
}

/**
 * Staff map-picking & friend-order control:
 * - Select any checkpoint and tap Google Maps to place it on the exact path.
 * - Assign/swap which friend goes at each checkpoint (points 2..8).
 * - Persist everything to Supabase in one click.
 */
export function CheckpointEditor({
  checkpoints,
  selectedCheckpointId,
  isSaving,
  onSelectCheckpoint,
  onAssignFriend,
  onSaveToSupabase,
}: CheckpointEditorProps) {
  const isEditing = selectedCheckpointId !== null;
  const selectedCheckpoint =
    checkpoints.find((cp) => cp.id === selectedCheckpointId) ?? null;
  const totalKm =
    checkpoints.length > 0
      ? Math.max(...checkpoints.map((cp) => cp.kilometer), 0)
      : 0;
  const mapsWalkingUrl = buildGoogleMapsWalkingRouteUrl(checkpoints);

  const availableFriends = checkpoints
    .slice(1)
    .map((cp) => cp.friendName)
    .filter((name): name is string => Boolean(name));

  return (
    <section className="rounded-2xl bg-slate-900 p-4 ring-1 ring-white/10">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-extrabold uppercase tracking-wider text-white">
            Editor de Puntos y Orden
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Toca una tarjeta para mover su pin en el mapa o cambia el orden de
            las personas. Total:{" "}
            <strong className="font-mono text-rose-400">
              {totalKm.toFixed(2).replace(".", ",")} km
            </strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {mapsWalkingUrl && (
            <a
              href={mapsWalkingUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-11 items-center justify-center rounded-xl bg-slate-800 px-3.5 text-xs font-extrabold text-slate-100 ring-1 ring-white/15 transition hover:bg-slate-700"
            >
              Ver en Google Maps ↗
            </a>
          )}
          <button
            type="button"
            onClick={onSaveToSupabase}
            disabled={isSaving}
            className="flex min-h-11 cursor-pointer items-center justify-center rounded-xl bg-emerald-600 px-4 text-xs font-extrabold text-white shadow-sm transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSaving ? "Guardando..." : "Guardar puntos en vivo"}
          </button>
        </div>
      </div>

      {isEditing && selectedCheckpoint && (
        <div
          role="status"
          className="mt-3 flex items-center justify-between gap-2 rounded-xl bg-rose-950/70 px-3.5 py-2.5 text-xs font-bold text-rose-200 ring-1 ring-rose-500/50"
        >
          <span>
            Toca en el mapa para colocar a{" "}
            <strong className="text-white">
              {selectedCheckpoint.friendName ?? selectedCheckpoint.title}
            </strong>{" "}
            (si mueves el 1º o el último, ambos se mantienen en el mismo punto).
          </span>
          <button
            type="button"
            onClick={() => onSelectCheckpoint(null)}
            className="shrink-0 cursor-pointer rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-extrabold text-white hover:bg-white/20"
          >
            Listo
          </button>
        </div>
      )}

      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {checkpoints.map((cp, index) => {
          const isSelected = cp.id === selectedCheckpointId;
          const label = cp.friendName ?? `Punto ${index + 1}`;
          const isGuideStart = index === 0;
          const isFinish = index === checkpoints.length - 1;

          return (
            <div
              key={cp.id}
              className={`flex flex-col gap-1.5 rounded-xl p-2.5 transition ${
                isSelected
                  ? "bg-rose-600 text-white ring-2 ring-rose-300"
                  : "bg-slate-800 text-slate-100 ring-1 ring-white/10"
              }`}
            >
              <button
                type="button"
                onClick={() => onSelectCheckpoint(isSelected ? null : cp.id)}
                className="flex w-full cursor-pointer flex-col items-start text-left"
              >
                <span className="text-xs font-extrabold leading-tight">
                  {index + 1}. {label}
                </span>
                <span
                  className={`mt-0.5 font-mono text-[11px] ${
                    isSelected ? "text-rose-100" : "text-slate-400"
                  }`}
                >
                  {cp.kilometer.toFixed(1).replace(".", ",")} km
                  {isGuideStart ? " · Salida" : isFinish ? " · Meta" : ""}
                </span>
              </button>

              {!isGuideStart && availableFriends.length > 0 && (
                <select
                  aria-label={`Persona asignada al punto ${index + 1}`}
                  value={cp.friendName ?? ""}
                  onChange={(event) =>
                    onAssignFriend(cp.id, event.target.value)
                  }
                  className="min-h-9 w-full cursor-pointer rounded-lg bg-slate-950/70 px-2 text-xs font-bold text-white ring-1 ring-white/15 focus:ring-2 focus:ring-rose-300 focus:outline-none"
                >
                  {availableFriends.map((friend) => (
                    <option
                      key={friend}
                      value={friend}
                      className="bg-slate-900 text-white"
                    >
                      {friend}
                    </option>
                  ))}
                </select>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
