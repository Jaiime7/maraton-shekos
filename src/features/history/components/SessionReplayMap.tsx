"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { APIProvider, Map as GoogleMap, useMap, useMapsLibrary } from "@vis.gl/react-google-maps";
import {
  buildSmoothHeartRoute,
  getRouteBounds,
  HEART_COLORS,
  LIGHT_MINIMAL_MAP_STYLES,
  splitRouteByProgress,
} from "@/features/map";
import type {
  Checkpoint,
  CheckpointSelfie,
  Coordinates,
  SavedRaceSession,
} from "@/types/marathon";

interface ReplayOverlayProps {
  routePath: Coordinates[];
  progress: number;
  checkpoints: Checkpoint[];
  selfies: CheckpointSelfie[];
  onSelectSelfie: (selfie: CheckpointSelfie, label: string) => void;
}

function ReplayMapOverlay({
  routePath,
  progress,
  checkpoints,
  selfies,
  onSelectSelfie,
}: ReplayOverlayProps) {
  const map = useMap();
  const mapsLib = useMapsLibrary("maps");
  const markerLib = useMapsLibrary("marker");

  const pendingRef = useRef<google.maps.Polyline | null>(null);
  const completedRef = useRef<google.maps.Polyline | null>(null);
  const runnerRef = useRef<google.maps.Marker | null>(null);
  const markersRef = useRef<google.maps.Marker[]>([]);
  const fittedRef = useRef(false);
  const onSelectRef = useRef(onSelectSelfie);

  useEffect(() => {
    onSelectRef.current = onSelectSelfie;
  }, [onSelectSelfie]);

  const { completedPath, pendingPath } = useMemo(
    () => splitRouteByProgress(routePath, progress),
    [routePath, progress],
  );

  // Fit bounds once
  useEffect(() => {
    if (!map || routePath.length === 0 || fittedRef.current) return;
    const bounds = new google.maps.LatLngBounds();
    for (const pt of routePath) bounds.extend(pt);
    map.fitBounds(bounds, { top: 44, right: 32, bottom: 44, left: 32 });
    fittedRef.current = true;
  }, [map, routePath]);

  // Draw pending & completed polylines
  useEffect(() => {
    if (!map || !mapsLib) return;

    if (!pendingRef.current) {
      pendingRef.current = new mapsLib.Polyline({
        map,
        strokeColor: HEART_COLORS.pendingStroke,
        strokeOpacity: 0.45,
        strokeWeight: 4,
        zIndex: 1,
      });
    }
    if (!completedRef.current) {
      completedRef.current = new mapsLib.Polyline({
        map,
        strokeColor: HEART_COLORS.completedStroke,
        strokeOpacity: 1,
        strokeWeight: 6,
        zIndex: 3,
      });
    }

    pendingRef.current.setPath(pendingPath);
    completedRef.current.setPath(completedPath);
  }, [map, mapsLib, pendingPath, completedPath]);

  useEffect(() => {
    return () => {
      pendingRef.current?.setMap(null);
      completedRef.current?.setMap(null);
      runnerRef.current?.setMap(null);
    };
  }, []);

  // Draw checkpoint markers (with selfie thumbnails directly on the map!)
  useEffect(() => {
    if (!map || !markerLib) return;

    for (const marker of markersRef.current) marker.setMap(null);
    markersRef.current = [];

    const selfieByCp = new Map(selfies.map((s) => [s.checkpointId, s]));

    for (const cp of checkpoints) {
      const selfie = selfieByCp.get(cp.id);
      const label = cp.friendName ?? cp.title;

      const marker = new google.maps.Marker({
        map,
        position: cp.coordinates,
        title: `${label} — ${cp.title}`,
        zIndex: selfie ? 22 : 12,
        icon: selfie
          ? {
              url: selfie.photoData,
              scaledSize: new google.maps.Size(44, 44),
              anchor: new google.maps.Point(22, 22),
            }
          : {
              path: google.maps.SymbolPath.CIRCLE,
              scale: 8,
              fillColor: HEART_COLORS.checkpointCompleted,
              fillOpacity: 1,
              strokeColor: "#ffffff",
              strokeWeight: 2.5,
            },
      });

      if (selfie) {
        marker.addListener("click", () => {
          onSelectRef.current(selfie, label);
        });
      }

      markersRef.current.push(marker);
    }

    return () => {
      for (const marker of markersRef.current) marker.setMap(null);
      markersRef.current = [];
    };
  }, [map, markerLib, checkpoints, selfies]);

  // Moving runner marker
  useEffect(() => {
    if (!map || !markerLib || completedPath.length === 0) return;
    const head = completedPath[completedPath.length - 1];

    if (!runnerRef.current) {
      runnerRef.current = new google.maps.Marker({
        map,
        position: head,
        title: "Bola de nieve (Replay)",
        zIndex: 35,
        icon: {
          path: google.maps.SymbolPath.CIRCLE,
          scale: 11,
          fillColor: HEART_COLORS.snowballPin,
          fillOpacity: 1,
          strokeColor: "#ffffff",
          strokeWeight: 4,
        },
      });
    } else {
      runnerRef.current.setPosition(head);
    }
  }, [map, markerLib, completedPath]);

  return null;
}

export interface SessionReplayMapProps {
  session: SavedRaceSession;
  onSelectSelfie: (selfie: CheckpointSelfie, label: string) => void;
  onExportVideo: () => void;
  exportingPercent: number | null;
  onExportPoster: () => void;
  isExportingPoster: boolean;
}

export function SessionReplayMap({
  session,
  onSelectSelfie,
  onExportVideo,
  exportingPercent,
  onExportPoster,
  isExportingPoster,
}: SessionReplayMapProps) {
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY?.trim() ?? "";
  const [progress, setProgress] = useState(1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState<1 | 3 | 8>(3);

  const routePath = useMemo(() => {
    if (session.trackPoints.length >= 8) {
      return session.trackPoints.map((pt) => ({ lat: pt.lat, lng: pt.lng }));
    }
    return buildSmoothHeartRoute(session.checkpoints).path;
  }, [session.trackPoints, session.checkpoints]);

  const center = useMemo(() => getRouteBounds(routePath).center, [routePath]);

  useEffect(() => {
    if (!isPlaying) return;
    const interval = window.setInterval(() => {
      setProgress((prev) => {
        const next = prev + 0.004 * speed;
        if (next >= 1) {
          setIsPlaying(false);
          return 1;
        }
        return next;
      });
    }, 50);

    return () => window.clearInterval(interval);
  }, [isPlaying, speed]);

  const handleTogglePlay = () => {
    if (progress >= 1) {
      setProgress(0);
    }
    setIsPlaying((prev) => !prev);
  };

  return (
    <section className="overflow-hidden rounded-3xl border border-neutral-200 bg-white shadow-sm">
      <div className="relative h-[48dvh] min-h-[320px] w-full bg-slate-100">
        {apiKey ? (
          <div className="absolute inset-0 h-full w-full">
            <APIProvider apiKey={apiKey}>
              <GoogleMap
                defaultCenter={center}
                defaultZoom={15}
                styles={LIGHT_MINIMAL_MAP_STYLES}
                disableDefaultUI
                gestureHandling="greedy"
                clickableIcons={false}
                style={{ width: "100%", height: "100%" }}
                className="h-full w-full"
              >
                <ReplayMapOverlay
                  routePath={routePath}
                  progress={progress}
                  checkpoints={session.checkpoints}
                  selfies={session.selfies}
                  onSelectSelfie={onSelectSelfie}
                />
              </GoogleMap>
            </APIProvider>
          </div>
        ) : (
          <div className="flex h-full items-center justify-center p-6 text-center text-sm font-semibold text-neutral-500">
            Configura NEXT_PUBLIC_GOOGLE_MAPS_API_KEY para ver el mapa en
            replay.
          </div>
        )}

        <div className="pointer-events-none absolute top-3 left-3 z-10 rounded-full bg-white/95 px-3 py-1 text-xs font-extrabold text-neutral-800 shadow-sm">
          Toca cualquier foto en el mapa para ampliarla
        </div>
      </div>

      {/* Replay playback & video export bar */}
      <div className="flex flex-col gap-3 border-t border-neutral-200 bg-neutral-50 p-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleTogglePlay}
            className="flex min-h-11 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-rose-600 px-4 text-xs font-extrabold text-white shadow-xs transition hover:bg-rose-700"
          >
            {isPlaying ? "⏸ Pausar" : "▶ Reproducir"}
          </button>

          <input
            type="range"
            min={0}
            max={1000}
            value={Math.round(progress * 1000)}
            onChange={(event) => {
              setIsPlaying(false);
              setProgress(Number(event.target.value) / 1000);
            }}
            aria-label="Progreso del replay"
            className="h-2 w-full cursor-pointer accent-rose-600"
          />

          <button
            type="button"
            onClick={() =>
              setSpeed((prev) => (prev === 1 ? 3 : prev === 3 ? 8 : 1))
            }
            className="flex min-h-11 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-neutral-300 bg-white px-3 font-mono text-xs font-extrabold text-neutral-800 hover:bg-neutral-100"
          >
            {speed}x
          </button>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <button
            type="button"
            disabled={isExportingPoster}
            onClick={onExportPoster}
            className="flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 text-xs font-extrabold text-white shadow-xs transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isExportingPoster
              ? "Generando póster…"
              : "📸 Descargar póster Stories (9:16 PNG)"}
          </button>

          <button
            type="button"
            disabled={exportingPercent !== null}
            onClick={onExportVideo}
            className="flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-neutral-950 px-4 text-xs font-extrabold text-white shadow-xs transition hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {exportingPercent !== null
              ? `Generando vídeo… ${exportingPercent}%`
              : "🎬 Descargar vídeo animado (.webm)"}
          </button>
        </div>
      </div>
    </section>
  );
}
