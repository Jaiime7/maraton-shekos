"use client";

import type { MouseEvent } from "react";
import type { Checkpoint, Coordinates } from "@/types/marathon";
import { getRouteBounds } from "../geo";
import { HEART_COLORS } from "../mapStyles";

interface FallbackHeartMapProps {
  routePath: Coordinates[];
  completedPath: Coordinates[];
  pendingPath: Coordinates[];
  checkpoints: Checkpoint[];
  completedCheckpointIds: string[];
  nextCheckpointId: string | null;
  currentLocation: Coordinates | null;
  isFinished?: boolean;
  simulatorClickEnabled: boolean;
  onMapClick?: (coords: Coordinates) => void;
}

const VIEWBOX_SIZE = 400;
const PADDING = 44;

/**
 * High-contrast interactive SVG fallback rendered when NEXT_PUBLIC_GOOGLE_MAPS_API_KEY
 * is not configured yet. Preserves the full heart route, live snowball pin, pulsing
 * next checkpoint, and click-to-move GPS simulation.
 */
export function FallbackHeartMap({
  routePath,
  completedPath,
  pendingPath,
  checkpoints,
  completedCheckpointIds,
  nextCheckpointId,
  currentLocation,
  isFinished = false,
  simulatorClickEnabled,
  onMapClick,
}: FallbackHeartMapProps) {
  const bounds = getRouteBounds(routePath);
  const latSpan = Math.max(bounds.north - bounds.south, 0.002);
  const lngSpan = Math.max(bounds.east - bounds.west, 0.002);
  const span = Math.max(latSpan, lngSpan);

  const usable = VIEWBOX_SIZE - PADDING * 2;
  const centerLat = (bounds.north + bounds.south) / 2;
  const centerLng = (bounds.east + bounds.west) / 2;

  const project = (pt: Coordinates) => ({
    x: VIEWBOX_SIZE / 2 + ((pt.lng - centerLng) / span) * usable,
    y: VIEWBOX_SIZE / 2 - ((pt.lat - centerLat) / span) * usable,
  });

  const toPolylinePoints = (pts: Coordinates[]) =>
    pts
      .map((pt) => {
        const { x, y } = project(pt);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");

  const handleSvgClick = (event: MouseEvent<SVGSVGElement>) => {
    if (!simulatorClickEnabled || !onMapClick) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const svgX = ((event.clientX - rect.left) / rect.width) * VIEWBOX_SIZE;
    const svgY = ((event.clientY - rect.top) / rect.height) * VIEWBOX_SIZE;

    const lng = centerLng + ((svgX - VIEWBOX_SIZE / 2) / usable) * span;
    const lat = centerLat - ((svgY - VIEWBOX_SIZE / 2) / usable) * span;
    onMapClick({ lat, lng });
  };

  const livePin = currentLocation ? project(currentLocation) : null;

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-slate-50">
      <svg
        viewBox={`0 0 ${VIEWBOX_SIZE} ${VIEWBOX_SIZE}`}
        onClick={handleSvgClick}
        role="img"
        aria-label="Mapa de ruta en forma de corazón (vista previa)"
        className={`h-full w-full max-h-full select-none transition-transform duration-700 ${
          isFinished ? "scale-90" : "scale-100"
        } ${simulatorClickEnabled ? "cursor-crosshair" : "cursor-default"}`}
      >
        <defs>
          <pattern
            id="heart-map-grid"
            width="28"
            height="28"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M 28 0 L 0 0 0 28"
              fill="none"
              stroke="#e2e8f0"
              strokeWidth="1"
            />
          </pattern>
        </defs>

        <rect width={VIEWBOX_SIZE} height={VIEWBOX_SIZE} fill="url(#heart-map-grid)" />

        {/* Pending route (dashed gray) */}
        {pendingPath.length > 1 && (
          <polyline
            points={toPolylinePoints(pendingPath)}
            fill="none"
            stroke={HEART_COLORS.pendingStroke}
            strokeWidth="5"
            strokeDasharray="10 8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {/* Completed route glow + solid rose stroke */}
        {completedPath.length > 1 && (
          <>
            <polyline
              points={toPolylinePoints(completedPath)}
              fill="none"
              stroke={HEART_COLORS.completedGlow}
              strokeWidth="13"
              strokeOpacity="0.55"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <polyline
              points={toPolylinePoints(completedPath)}
              fill="none"
              stroke={HEART_COLORS.completedStroke}
              strokeWidth="6.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        )}

        {/* Checkpoints */}
        {checkpoints.map((cp) => {
          const { x, y } = project(cp.coordinates);
          const isCompleted = completedCheckpointIds.includes(cp.id);
          const isNext = cp.id === nextCheckpointId;
          const isFinish = cp.type === "finish";

          const fill = isCompleted
            ? HEART_COLORS.checkpointCompleted
            : isNext
              ? HEART_COLORS.checkpointNext
              : isFinish
                ? HEART_COLORS.finishPin
                : HEART_COLORS.checkpointPending;

          return (
            <g key={cp.id}>
              {isNext && (
                <circle
                  cx={x}
                  cy={y}
                  r="18"
                  fill={HEART_COLORS.checkpointNext}
                  fillOpacity="0.22"
                  className="animate-ping origin-center"
                  style={{ transformBox: "fill-box" }}
                />
              )}
              <circle
                cx={x}
                cy={y}
                r={isNext ? 9 : isFinish ? 8 : 6.5}
                fill={fill}
                stroke="#ffffff"
                strokeWidth="2.5"
              />
            </g>
          );
        })}

        {/* Live snowball pin */}
        {livePin && (
          <g>
            <circle
              cx={livePin.x}
              cy={livePin.y}
              r="14"
              fill={HEART_COLORS.snowballPin}
              fillOpacity="0.2"
            />
            <circle
              cx={livePin.x}
              cy={livePin.y}
              r="8.5"
              fill={HEART_COLORS.snowballPin}
              stroke="#ffffff"
              strokeWidth="3.5"
            />
          </g>
        )}
      </svg>

      <div className="pointer-events-none absolute bottom-3 left-3 rounded-lg bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-slate-700 shadow-sm ring-1 ring-slate-200">
        Vista previa SVG · Añade <code className="font-mono">NEXT_PUBLIC_GOOGLE_MAPS_API_KEY</code> para Google Maps
      </div>
    </div>
  );
}
