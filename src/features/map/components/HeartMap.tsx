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
  role: UserRole; // Solo 'guide' y 'couple' emiten GPS; 'friend' es solo lectura
  raceState: RaceState;
  checkpoints: Checkpoint[];
  route: RouteGeometry;
  onLocationUpdate?: (coords: Coordinates, distanceToNextMeters: number) => void;
  onCheckpointReached?: (checkpoint: Checkpoint) => void;
  /** Optional Staff map-picking mode: enables clicking on the map to return coordinates. */
  mapClickEnabled?: boolean;
  onMapClick?: (coords: Coordinates) => void;
  /** Optional checkpoint ID to highlight as the current user's personal waiting spot. */
  highlightedCheckpointId?: string | null;
}

const TOTAL_HEART_KM = 6;

export function HeartMap({
  role,
  raceState,
  checkpoints,
  route,
  onLocationUpdate,
  onCheckpointReached,
  mapClickEnabled = false,
  onMapClick,
  highlightedCheckpointId = null,
}: HeartMapProps) {
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY?.trim() ?? "";
  const mapId = process.env.NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID?.trim() || undefined;
  const isDevMode = process.env.NEXT_PUBLIC_DEV_MODE === "true";

  const isEmitter = role === "guide" || role === "couple";
  const isCouple = role === "couple";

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

  // Real GPS tracking — active for 'guide' and 'couple' (fail-safe redundancy) when simulator is off
  const {
    coords: liveGpsCoords,
    accuracyMeters,
    error: gpsError,
    isWatching,
  } = useGeolocation({
    enabled: isEmitter && !simulatorEnabled,
  });

  // Resolve the active snowball pin position
  const activeLocation: Coordinates | null = useMemo(() => {
    if (isEmitter && simulatorEnabled) {
      return simulatedCoords;
    }
    if (isEmitter && liveGpsCoords) {
      return liveGpsCoords;
    }
    return raceState.progress.currentLocation ?? route.path[0] ?? null;
  }, [
    isEmitter,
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

  const totalRouteKm = useMemo(
    () =>
      checkpoints.length > 0
        ? Math.max(...checkpoints.map((cp) => cp.kilometer), 1)
        : TOTAL_HEART_KM,
    [checkpoints],
  );

  // Compute normalized heart progress (0..1) to split completed vs pending route
  const progressRatio = useMemo(() => {
    if (raceState.status === "finished") return 1;
    if (isEmitter && simulatorEnabled) return simulatorRatio;
    if (raceState.status === "not_started") return 0;

    const kmHint = Math.max(
      0,
      Math.min(1, raceState.progress.currentKilometer / totalRouteKm),
    );
    if (!activeLocation || route.path.length < 2) return kmHint;

    const projection = projectPointOntoPath(activeLocation, route.path, kmHint);
    return Math.max(kmHint, projection.progressRatio);
  }, [
    raceState.status,
    raceState.progress.currentKilometer,
    totalRouteKm,
    isEmitter,
    simulatorEnabled,
    simulatorRatio,
    activeLocation,
    route.path,
  ]);

  const { completedPath, pendingPath } = useMemo(
    () => splitRouteByProgress(route.path, progressRatio),
    [route.path, progressRatio],
  );

  // Surprise mode for Fernando & Karla: hide the pending heart outline and future
  // checkpoints until they finish, revealing the heart stroke bit by bit as they run.
  const hideFutureRoute = isCouple && raceState.status !== "finished";

  const visiblePendingPath = useMemo(
    () => (hideFutureRoute ? [] : pendingPath),
    [hideFutureRoute, pendingPath],
  );

  const visibleCheckpoints = useMemo(() => {
    if (!hideFutureRoute) return checkpoints;
    // Total mystery for Fernando & Karla: ONLY show already-completed checkpoints (never upcoming dots)
    const completedSet = new Set(raceState.progress.completedCheckpointIds);
    return checkpoints.filter((cp) => completedSet.has(cp.id));
  }, [hideFutureRoute, checkpoints, raceState.progress.completedCheckpointIds]);

  const initialCenter = useMemo(() => {
    if (hideFutureRoute && activeLocation) {
      return activeLocation;
    }
    return getRouteBounds(route.path).center;
  }, [hideFutureRoute, activeLocation, route.path]);

  // Emit location updates & check geofencing when 'guide' or 'couple' moves (real GPS or simulator)
  const lastEmittedKeyRef = useRef<string | null>(null);
  useEffect(() => {
    if (!isEmitter || !activeLocation) return;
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
    isEmitter,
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
      nextCheckpoint.kilometer / totalRouteKm,
    );
    setSimulatorRatio(projection.progressRatio);
  }, [nextCheckpoint, route.path, totalRouteKm]);

  const simulatorClickEnabled = isDevMode && isEmitter && simulatorEnabled;
  const effectiveMapClickEnabled = mapClickEnabled || simulatorClickEnabled;
  const handleEffectiveMapClick = useCallback(
    (coords: Coordinates) => {
      if (mapClickEnabled && onMapClick) {
        onMapClick(coords);
        return;
      }
      handleSimulatorMapClick(coords);
    },
    [mapClickEnabled, onMapClick, handleSimulatorMapClick],
  );

  return (
    <div className="relative h-full w-full min-h-[45dvh] overflow-hidden bg-slate-100">
      {/* Live status pill (top-right) */}
      <div className="pointer-events-none absolute top-3 right-3 z-10 flex flex-col items-end gap-1.5">
        <div className="flex items-center gap-2 rounded-full bg-white/95 px-3 py-1.5 text-xs font-extrabold text-slate-900 shadow-md ring-1 ring-slate-200 backdrop-blur">
          <span
            className={`h-2.5 w-2.5 rounded-full ${
              isEmitter
                ? simulatorEnabled
                  ? "animate-pulse bg-amber-500"
                  : isWatching
                    ? "animate-pulse bg-emerald-500"
                    : "bg-slate-400"
                : "animate-pulse bg-rose-500"
            }`}
          />
          {isEmitter
            ? simulatorEnabled
              ? "GPS Simulado"
              : accuracyMeters !== null
                ? `GPS ±${accuracyMeters}m`
                : isCouple
                  ? "GPS Novios"
                  : "GPS Jaime"
            : "En vivo · Solo lectura"}
        </div>

        {!hideFutureRoute && nextCheckpoint && raceState.status !== "finished" && (
          <div className="rounded-full bg-rose-600 px-3 py-1 text-xs font-extrabold text-white shadow-md">
            Sig. CP: {formatDistanceMeters(distanceToNextMeters)}
          </div>
        )}

        {raceState.status === "finished" && (
          <div className="animate-bounce rounded-full bg-rose-600 px-3.5 py-1.5 text-xs font-extrabold text-white shadow-lg ring-2 ring-white">
            ❤️ ¡Corazón completado!
          </div>
        )}
      </div>

      {/* GPS error banner (guide/couple only, non-blocking) */}
      {isEmitter && !simulatorEnabled && gpsError && (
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
                pendingPath={visiblePendingPath}
                checkpoints={visibleCheckpoints}
                completedCheckpointIds={raceState.progress.completedCheckpointIds}
                nextCheckpointId={hideFutureRoute ? null : (nextCheckpoint?.id ?? null)}
                highlightedCheckpointId={highlightedCheckpointId}
                currentLocation={activeLocation}
                raceStatus={raceState.status}
                recenterTrigger={recenterTrigger}
                simulatorClickEnabled={effectiveMapClickEnabled}
                onMapClick={handleEffectiveMapClick}
                fitFullRouteOnInit={!hideFutureRoute}
              />
            </Map>
          </APIProvider>
        ) : (
          <FallbackHeartMap
            routePath={route.path}
            completedPath={completedPath}
            pendingPath={visiblePendingPath}
            checkpoints={visibleCheckpoints}
            completedCheckpointIds={raceState.progress.completedCheckpointIds}
            nextCheckpointId={nextCheckpoint?.id ?? null}
            currentLocation={activeLocation}
            isFinished={raceState.status === "finished"}
            simulatorClickEnabled={effectiveMapClickEnabled}
            onMapClick={handleEffectiveMapClick}
          />
        )}
      </div>

      {/* Dev-only GPS Simulator */}
      {isDevMode && isEmitter && (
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
