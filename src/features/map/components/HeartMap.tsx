"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { APIProvider, Map } from "@vis.gl/react-google-maps";
import type {
  Checkpoint,
  Coordinates,
  RaceState,
  RouteGeometry,
  UserRole,
} from "@/types/marathon";
import {
  calculateHaversineMeters,
  formatDistanceMeters,
  getRouteBounds,
  interpolateAlongPath,
  isWithinCheckpointRadius,
  projectPointOntoPath,
  splitRouteByProgress,
} from "../geo";
import { useGeolocation } from "../hooks/useGeolocation";
import { LIGHT_MINIMAL_MAP_STYLES } from "../mapStyles";
import { FallbackHeartMap } from "./FallbackHeartMap";
import { GpsSimulator } from "./GpsSimulator";
import { HeartRouteOverlay } from "./HeartRouteOverlay";

/**
 * Public integration contract defined in docs/SYNC.md.
 */
export interface HeartMapProps {
  role: UserRole; // Solo 'guide' emite GPS; 'friend' es solo lectura
  raceState: RaceState;
  checkpoints: Checkpoint[];
  route: RouteGeometry;
  onLocationUpdate?: (coords: Coordinates, distanceToNextMeters: number) => void;
  onCheckpointReached?: (checkpoint: Checkpoint) => void;
}

const TOTAL_HEART_KM = 6;

export function HeartMap({
  role,
  raceState,
  checkpoints,
  route,
  onLocationUpdate,
  onCheckpointReached,
}: HeartMapProps) {
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY?.trim() ?? "";
  const mapId = process.env.NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID?.trim() || undefined;
  const isDevMode = process.env.NEXT_PUBLIC_DEV_MODE === "true";

  const isGuide = role === "guide";

  const [simulatorEnabled, setSimulatorEnabled] = useState(false);
  const [simulatorRatio, setSimulatorRatio] = useState(0);
  const [simulatedCoords, setSimulatedCoords] = useState<Coordinates | null>(
    () => raceState.progress.currentLocation ?? route.path[0] ?? null,
  );
  const [recenterTrigger, setRecenterTrigger] = useState(0);

  // Track checkpoints already triggered via geofencing so we only fire once per CP
  const triggeredCheckpointIdsRef = useRef<Set<string>>(new Set());

  const onLocationUpdateRef = useRef(onLocationUpdate);
  const onCheckpointReachedRef = useRef(onCheckpointReached);
  useEffect(() => {
    onLocationUpdateRef.current = onLocationUpdate;
    onCheckpointReachedRef.current = onCheckpointReached;
  }, [onLocationUpdate, onCheckpointReached]);

  const nextCheckpoint = useMemo(
    () =>
      checkpoints.find(
        (cp) => !raceState.progress.completedCheckpointIds.includes(cp.id),
      ) ?? null,
    [checkpoints, raceState.progress.completedCheckpointIds],
  );

  // Real GPS tracking — strictly active ONLY for 'guide' when simulator is off
  const {
    coords: liveGpsCoords,
    accuracyMeters,
    error: gpsError,
    isWatching,
  } = useGeolocation({
    enabled: isGuide && !simulatorEnabled,
  });

  // Resolve the active snowball pin position
  const activeLocation: Coordinates | null = useMemo(() => {
    if (isGuide && simulatorEnabled) {
      return simulatedCoords;
    }
    if (isGuide && liveGpsCoords) {
      return liveGpsCoords;
    }
    return raceState.progress.currentLocation ?? route.path[0] ?? null;
  }, [
    isGuide,
    simulatorEnabled,
    simulatedCoords,
    liveGpsCoords,
    raceState.progress.currentLocation,
    route.path,
  ]);

  // Exact Haversine distance to next uncompleted checkpoint
  const distanceToNextMeters = useMemo(() => {
    if (!activeLocation || !nextCheckpoint) return 0;
    return Math.round(
      calculateHaversineMeters(activeLocation, nextCheckpoint.coordinates),
    );
  }, [activeLocation, nextCheckpoint]);

  // Compute normalized heart progress (0..1) to split completed vs pending route
  const progressRatio = useMemo(() => {
    if (raceState.status === "finished") return 1;
    if (isGuide && simulatorEnabled) return simulatorRatio;

    const kmHint = Math.max(
      0,
      Math.min(1, raceState.progress.currentKilometer / TOTAL_HEART_KM),
    );
    if (!activeLocation || route.path.length < 2) return kmHint;

    const projection = projectPointOntoPath(activeLocation, route.path, kmHint);
    return Math.max(kmHint, projection.progressRatio);
  }, [
    raceState.status,
    raceState.progress.currentKilometer,
    isGuide,
    simulatorEnabled,
    simulatorRatio,
    activeLocation,
    route.path,
  ]);

  const { completedPath, pendingPath } = useMemo(
    () => splitRouteByProgress(route.path, progressRatio),
    [route.path, progressRatio],
  );

  const initialCenter = useMemo(
    () => getRouteBounds(route.path).center,
    [route.path],
  );

  // Emit location updates & check geofencing when 'guide' moves (real GPS or simulator)
  const lastEmittedKeyRef = useRef<string | null>(null);
  useEffect(() => {
    if (!isGuide || !activeLocation) return;
    if (!simulatorEnabled && !liveGpsCoords) return;

    const locationKey = `${activeLocation.lat.toFixed(6)},${activeLocation.lng.toFixed(6)},${distanceToNextMeters}`;
    if (lastEmittedKeyRef.current !== locationKey) {
      lastEmittedKeyRef.current = locationKey;
      onLocationUpdateRef.current?.(activeLocation, distanceToNextMeters);
    }

    if (
      raceState.status === "running" &&
      nextCheckpoint &&
      !triggeredCheckpointIdsRef.current.has(nextCheckpoint.id) &&
      isWithinCheckpointRadius(activeLocation, nextCheckpoint)
    ) {
      triggeredCheckpointIdsRef.current.add(nextCheckpoint.id);
      onCheckpointReachedRef.current?.(nextCheckpoint);
    }
  }, [
    isGuide,
    simulatorEnabled,
    liveGpsCoords,
    activeLocation,
    distanceToNextMeters,
    raceState.status,
    nextCheckpoint,
  ]);

  const handleSimulatorProgressChange = useCallback(
    (ratio: number) => {
      const clamped = Math.max(0, Math.min(1, ratio));
      setSimulatorRatio(clamped);
      setSimulatedCoords(interpolateAlongPath(route.path, clamped));
    },
    [route.path],
  );

  const handleSimulatorMapClick = useCallback(
    (coords: Coordinates) => {
      setSimulatedCoords(coords);
      const projection = projectPointOntoPath(
        coords,
        route.path,
        simulatorRatio,
      );
      setSimulatorRatio(projection.progressRatio);
    },
    [route.path, simulatorRatio],
  );

  const handleJumpToNextCheckpoint = useCallback(() => {
    if (!nextCheckpoint) return;
    setSimulatedCoords(nextCheckpoint.coordinates);
    const projection = projectPointOntoPath(
      nextCheckpoint.coordinates,
      route.path,
      nextCheckpoint.kilometer / TOTAL_HEART_KM,
    );
    setSimulatorRatio(projection.progressRatio);
  }, [nextCheckpoint, route.path]);

  const simulatorClickEnabled = isDevMode && isGuide && simulatorEnabled;

  return (
    <div className="relative h-full w-full min-h-[45dvh] overflow-hidden bg-slate-100">
      {/* Live status pill (top-right) */}
      <div className="pointer-events-none absolute top-3 right-3 z-10 flex flex-col items-end gap-1.5">
        <div className="flex items-center gap-2 rounded-full bg-white/95 px-3 py-1.5 text-xs font-extrabold text-slate-900 shadow-md ring-1 ring-slate-200 backdrop-blur">
          <span
            className={`h-2.5 w-2.5 rounded-full ${
              isGuide
                ? simulatorEnabled
                  ? "animate-pulse bg-amber-500"
                  : isWatching
                    ? "animate-pulse bg-emerald-500"
                    : "bg-slate-400"
                : "animate-pulse bg-rose-500"
            }`}
          />
          {isGuide
            ? simulatorEnabled
              ? "GPS Simulado"
              : accuracyMeters !== null
                ? `GPS ±${accuracyMeters}m`
                : "GPS Guía"
            : "En vivo · Solo lectura"}
        </div>

        {nextCheckpoint && raceState.status !== "finished" && (
          <div className="rounded-full bg-rose-600 px-3 py-1 text-xs font-extrabold text-white shadow-md">
            Sig. CP: {formatDistanceMeters(distanceToNextMeters)}
          </div>
        )}

        {raceState.status === "finished" && (
          <div className="animate-bounce rounded-full bg-rose-600 px-3.5 py-1.5 text-xs font-extrabold text-white shadow-lg ring-2 ring-white">
            ❤️ ¡Corazón de 6 km completado!
          </div>
        )}
      </div>

      {/* GPS error banner (guide only, non-blocking) */}
      {isGuide && !simulatorEnabled && gpsError && (
        <div
          role="status"
          className="absolute top-16 left-3 right-3 z-10 rounded-xl bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-950 shadow-md ring-1 ring-amber-300"
        >
          {gpsError}
        </div>
      )}

      {/* Recenter button (outdoor 48px touch target) */}
      <button
        type="button"
        onClick={() => setRecenterTrigger((prev) => prev + 1)}
        aria-label="Centrar mapa en la carrera"
        className="absolute bottom-16 right-3 z-10 flex min-h-12 min-w-12 cursor-pointer items-center justify-center rounded-xl bg-white/95 px-3 text-xs font-extrabold text-slate-900 shadow-lg ring-1 ring-slate-200 transition hover:bg-white"
      >
        Centrar
      </button>

      {/* Map canvas: real Google Maps when API key exists, SVG preview otherwise */}
      <div className="absolute inset-0 h-full w-full">
        {apiKey ? (
          <APIProvider apiKey={apiKey}>
            <Map
              defaultCenter={initialCenter}
              defaultZoom={15}
              mapId={mapId}
              styles={mapId ? undefined : LIGHT_MINIMAL_MAP_STYLES}
              disableDefaultUI
              gestureHandling="greedy"
              clickableIcons={false}
              style={{ width: "100%", height: "100%" }}
              className="h-full w-full"
            >
              <HeartRouteOverlay
                routePath={route.path}
                completedPath={completedPath}
                pendingPath={pendingPath}
                checkpoints={checkpoints}
                completedCheckpointIds={raceState.progress.completedCheckpointIds}
                nextCheckpointId={nextCheckpoint?.id ?? null}
                currentLocation={activeLocation}
                raceStatus={raceState.status}
                recenterTrigger={recenterTrigger}
                simulatorClickEnabled={simulatorClickEnabled}
                onMapClick={handleSimulatorMapClick}
              />
            </Map>
          </APIProvider>
        ) : (
          <FallbackHeartMap
            routePath={route.path}
            completedPath={completedPath}
            pendingPath={pendingPath}
            checkpoints={checkpoints}
            completedCheckpointIds={raceState.progress.completedCheckpointIds}
            nextCheckpointId={nextCheckpoint?.id ?? null}
            currentLocation={activeLocation}
            isFinished={raceState.status === "finished"}
            simulatorClickEnabled={simulatorClickEnabled}
            onMapClick={handleSimulatorMapClick}
          />
        )}
      </div>

      {/* Dev-only GPS Simulator */}
      {isDevMode && isGuide && (
        <GpsSimulator
          enabled={simulatorEnabled}
          progressRatio={simulatorRatio}
          simulatedCoords={simulatedCoords}
          distanceToNextMeters={distanceToNextMeters}
          nextCheckpoint={nextCheckpoint}
          onToggleEnabled={setSimulatorEnabled}
          onProgressChange={handleSimulatorProgressChange}
          onJumpToNextCheckpoint={handleJumpToNextCheckpoint}
        />
      )}
    </div>
  );
}
