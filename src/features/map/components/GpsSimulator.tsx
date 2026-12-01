"use client";

import { useState } from "react";
import type { Checkpoint, Coordinates } from "@/types/marathon";
import { formatDistanceMeters } from "../geo";

export interface GpsSimulatorProps {
  enabled: boolean;
  progressRatio: number;
  simulatedCoords: Coordinates | null;
  distanceToNextMeters: number | null;
  nextCheckpoint: Checkpoint | null;
  onToggleEnabled: (enabled: boolean) => void;
  onProgressChange: (ratio: number) => void;
  onJumpToNextCheckpoint: () => void;
}

/**
 * Floating dev-only GPS simulator panel (enabled when NEXT_PUBLIC_DEV_MODE=true).
 * Lets developers move the live snowball position via slider or by clicking the map.
 */
export function GpsSimulator({
  enabled,
  progressRatio,
  simulatedCoords,
  distanceToNextMeters,
  nextCheckpoint,
  onToggleEnabled,
  onProgressChange,
  onJumpToNextCheckpoint,
}: GpsSimulatorProps) {
  const [expanded, setExpanded] = useState(false);

  const percent = Math.round(progressRatio * 100);

  return (
    <div className="absolute right-3 bottom-3 z-20 flex flex-col items-end gap-2">
      {expanded && (
        <section
          aria-label="Simulador GPS de desarrollo"
          className="w-72 max-w-[calc(100vw-1.5rem)] rounded-2xl bg-slate-950/95 p-4 text-white shadow-xl ring-1 ring-white/15 backdrop-blur"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-wider text-rose-400">
                Simulador GPS (DEV)
              </p>
              <p className="text-[11px] text-slate-300">
                {enabled
                  ? "Toca el mapa o mueve el slider"
                  : "Actívalo para simular recorrido"}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onToggleEnabled(!enabled)}
              className={`min-h-12 cursor-pointer rounded-xl px-3.5 text-xs font-extrabold transition ${
                enabled
                  ? "bg-rose-600 text-white hover:bg-rose-500"
                  : "bg-slate-800 text-slate-200 hover:bg-slate-700"
              }`}
            >
              {enabled ? "ACTIVO" : "OFF"}
            </button>
          </div>

          <div className="mt-3 space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-200">
              <label htmlFor="gps-sim-progress">Progreso corazón</label>
              <span className="font-mono text-rose-300">{percent}%</span>
            </div>
            <input
              id="gps-sim-progress"
              type="range"
              min={0}
              max={1000}
              step={1}
              value={Math.round(progressRatio * 1000)}
              onChange={(e) => {
                if (!enabled) onToggleEnabled(true);
                onProgressChange(Number(e.target.value) / 1000);
              }}
              className="h-3 w-full cursor-pointer accent-rose-500"
            />
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-slate-900 p-2.5 text-[11px]">
            <div>
              <span className="block text-slate-400">Dist. sig. CP</span>
              <span className="font-mono text-sm font-bold text-white">
                {formatDistanceMeters(distanceToNextMeters)}
              </span>
            </div>
            <div>
              <span className="block text-slate-400">Coordenadas</span>
              <span className="font-mono text-[11px] text-slate-200">
                {simulatedCoords
                  ? `${simulatedCoords.lat.toFixed(4)}, ${simulatedCoords.lng.toFixed(4)}`
                  : "--"}
              </span>
            </div>
          </div>

          {nextCheckpoint && (
            <button
              type="button"
              onClick={() => {
                if (!enabled) onToggleEnabled(true);
                onJumpToNextCheckpoint();
              }}
              className="mt-3 flex min-h-12 w-full cursor-pointer items-center justify-center rounded-xl bg-white px-3 text-xs font-extrabold text-slate-950 transition hover:bg-slate-100"
            >
              Saltar a {nextCheckpoint.title.split("—")[0].trim()}
            </button>
          )}
        </section>
      )}

      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        className={`flex min-h-12 cursor-pointer items-center gap-2 rounded-xl px-4 text-xs font-extrabold shadow-lg ring-1 transition ${
          enabled
            ? "bg-rose-600 text-white ring-rose-400 hover:bg-rose-700"
            : "bg-slate-900/90 text-white ring-white/15 hover:bg-slate-900"
        }`}
      >
        <span
          className={`h-2.5 w-2.5 rounded-full ${
            enabled ? "animate-pulse bg-white" : "bg-slate-400"
          }`}
        />
        {expanded ? "Ocultar Simulador" : enabled ? `GPS Sim ${percent}%` : "Simulador GPS"}
      </button>
    </div>
  );
}
