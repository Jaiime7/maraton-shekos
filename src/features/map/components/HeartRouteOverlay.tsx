"use client";

import { useEffect, useRef } from "react";
import { useMap, useMapsLibrary } from "@vis.gl/react-google-maps";
import type { Checkpoint, Coordinates, RaceStatus } from "@/types/marathon";
import { HEART_COLORS } from "../mapStyles";

interface HeartRouteOverlayProps {
  routePath: Coordinates[];
  completedPath: Coordinates[];
  pendingPath: Coordinates[];
  checkpoints: Checkpoint[];
  completedCheckpointIds: string[];
  nextCheckpointId: string | null;
  currentLocation: Coordinates | null;
  raceStatus: RaceStatus;
  recenterTrigger: number;
  simulatorClickEnabled: boolean;
  onMapClick?: (coords: Coordinates) => void;
}

/**
 * Imperative Google Maps overlay rendered inside <Map>.
 * Draws completed/pending polylines, checkpoint markers, pulsing target ring,
 * and the live snowball pin without ever unmounting <Map>.
 */
export function HeartRouteOverlay({
  routePath,
  completedPath,
  pendingPath,
  checkpoints,
  completedCheckpointIds,
  nextCheckpointId,
  currentLocation,
  raceStatus,
  recenterTrigger,
  simulatorClickEnabled,
  onMapClick,
}: HeartRouteOverlayProps) {
  const map = useMap();
  const mapsLib = useMapsLibrary("maps");
  const markerLib = useMapsLibrary("marker");

  const pendingPolyRef = useRef<google.maps.Polyline | null>(null);
  const completedGlowRef = useRef<google.maps.Polyline | null>(null);
  const completedPolyRef = useRef<google.maps.Polyline | null>(null);
  const snowballMarkerRef = useRef<google.maps.Marker | null>(null);
  const checkpointMarkersRef = useRef<google.maps.Marker[]>([]);
  const nextPulseCircleRef = useRef<google.maps.Circle | null>(null);
  const hasFittedInitialRef = useRef(false);

  const onMapClickRef = useRef(onMapClick);
  useEffect(() => {
    onMapClickRef.current = onMapClick;
  }, [onMapClick]);

  // 1. Fit initial heart bounds once when map is ready
  useEffect(() => {
    if (!map || routePath.length === 0 || hasFittedInitialRef.current) return;
    const bounds = new google.maps.LatLngBounds();
    for (const pt of routePath) {
      bounds.extend(pt);
    }
    map.fitBounds(bounds, { top: 48, right: 32, bottom: 48, left: 32 });
    hasFittedInitialRef.current = true;
  }, [map, routePath]);

  // 2. Auto zoom-out & glowing heartbeat animation on Km 6 finish
  useEffect(() => {
    if (!map || raceStatus !== "finished" || routePath.length === 0) return;
    const bounds = new google.maps.LatLngBounds();
    for (const pt of routePath) {
      bounds.extend(pt);
    }
    map.fitBounds(bounds, { top: 64, right: 44, bottom: 64, left: 44 });

    let frame = 0;
    const glowTimer = setInterval(() => {
      if (!completedGlowRef.current) return;
      frame = (frame + 1) % 24;
      const wave = Math.sin((frame / 24) * Math.PI);
      completedGlowRef.current.setOptions({
        strokeWeight: 12 + wave * 10,
        strokeOpacity: 0.35 + wave * 0.45,
      });
    }, 85);

    return () => {
      clearInterval(glowTimer);
      completedGlowRef.current?.setOptions({
        strokeWeight: 12,
        strokeOpacity: 0.45,
      });
    };
  }, [map, raceStatus, routePath]);

  // 3. Explicit recenter trigger from UI button
  useEffect(() => {
    if (!map || recenterTrigger === 0) return;
    if (raceStatus === "finished" && routePath.length > 0) {
      const bounds = new google.maps.LatLngBounds();
      for (const pt of routePath) bounds.extend(pt);
      map.fitBounds(bounds, { top: 56, right: 40, bottom: 56, left: 40 });
      return;
    }
    if (currentLocation) {
      map.panTo(currentLocation);
    }
  }, [map, recenterTrigger, currentLocation, raceStatus, routePath]);

  // 4. Click-on-map listener for Dev GPS Simulator
  useEffect(() => {
    if (!map || !simulatorClickEnabled) return;
    const listener = map.addListener(
      "click",
      (event: google.maps.MapMouseEvent) => {
        if (!event.latLng) return;
        onMapClickRef.current?.({
          lat: event.latLng.lat(),
          lng: event.latLng.lng(),
        });
      },
    );
    return () => {
      listener.remove();
    };
  }, [map, simulatorClickEnabled]);

  // 5. Render pending (dashed gray) and completed (rose/red) polylines
  useEffect(() => {
    if (!map || !mapsLib) return;

    if (!pendingPolyRef.current) {
      const dashSymbol: google.maps.Symbol = {
        path: "M 0,-1 0,1",
        strokeOpacity: 0.9,
        strokeWeight: 4,
        scale: 3,
      };
      pendingPolyRef.current = new mapsLib.Polyline({
        map,
        strokeColor: HEART_COLORS.pendingStroke,
        strokeOpacity: 0,
        icons: [
          {
            icon: dashSymbol,
            offset: "0",
            repeat: "14px",
          },
        ],
        zIndex: 1,
      });
    }

    if (!completedGlowRef.current) {
      completedGlowRef.current = new mapsLib.Polyline({
        map,
        strokeColor: HEART_COLORS.completedGlow,
        strokeOpacity: 0.45,
        strokeWeight: 12,
        zIndex: 2,
      });
    }

    if (!completedPolyRef.current) {
      completedPolyRef.current = new mapsLib.Polyline({
        map,
        strokeColor: HEART_COLORS.completedStroke,
        strokeOpacity: 1,
        strokeWeight: 6,
        zIndex: 3,
      });
    }

    pendingPolyRef.current.setPath(pendingPath);
    completedGlowRef.current.setPath(completedPath);
    completedPolyRef.current.setPath(completedPath);
  }, [map, mapsLib, completedPath, pendingPath]);

  // Cleanup polylines on unmount
  useEffect(() => {
    return () => {
      pendingPolyRef.current?.setMap(null);
      completedGlowRef.current?.setMap(null);
      completedPolyRef.current?.setMap(null);
      pendingPolyRef.current = null;
      completedGlowRef.current = null;
      completedPolyRef.current = null;
    };
  }, []);

  // 6. Render checkpoint markers + pulsing geofence circle on next checkpoint
  useEffect(() => {
    if (!map || !mapsLib || !markerLib) return;

    // Clear previous markers
    for (const marker of checkpointMarkersRef.current) {
      marker.setMap(null);
    }
    checkpointMarkersRef.current = [];

    for (const cp of checkpoints) {
      const isCompleted = completedCheckpointIds.includes(cp.id);
      const isNext = cp.id === nextCheckpointId;
      const isFinish = cp.type === "finish";

      const fillColor = isCompleted
        ? HEART_COLORS.checkpointCompleted
        : isNext
          ? HEART_COLORS.checkpointNext
          : isFinish
            ? HEART_COLORS.finishPin
            : HEART_COLORS.checkpointPending;

      const marker = new google.maps.Marker({
        map,
        position: cp.coordinates,
        title: cp.title,
        zIndex: isNext ? 20 : isFinish ? 15 : 10,
        icon: {
          path: google.maps.SymbolPath.CIRCLE,
          scale: isNext ? 10 : isFinish ? 9 : 7,
          fillColor,
          fillOpacity: 1,
          strokeColor: "#ffffff",
          strokeWeight: isNext ? 3 : 2,
        },
        label: isNext
          ? {
              text: `${cp.kilometer}`,
              color: "#ffffff",
              fontSize: "10px",
              fontWeight: "700",
            }
          : undefined,
      });

      checkpointMarkersRef.current.push(marker);
    }

    // Pulsing geofence ring around the next checkpoint
    const nextCp = checkpoints.find((cp) => cp.id === nextCheckpointId) ?? null;
    if (nextPulseCircleRef.current) {
      nextPulseCircleRef.current.setMap(null);
      nextPulseCircleRef.current = null;
    }

    let pulseInterval: ReturnType<typeof setInterval> | null = null;
    if (nextCp) {
      const baseRadius = nextCp.radiusMeters > 0 ? nextCp.radiusMeters : 30;
      const circle = new mapsLib.Circle({
        map,
        center: nextCp.coordinates,
        radius: baseRadius,
        fillColor: HEART_COLORS.checkpointNext,
        fillOpacity: 0.22,
        strokeColor: HEART_COLORS.checkpointNext,
        strokeOpacity: 0.85,
        strokeWeight: 2,
        clickable: false,
        zIndex: 5,
      });
      nextPulseCircleRef.current = circle;

      let step = 0;
      pulseInterval = setInterval(() => {
        step = (step + 1) % 20;
        const wave = Math.sin((step / 20) * Math.PI);
        circle.setRadius(baseRadius + wave * 18);
        circle.setOptions({
          fillOpacity: 0.24 - wave * 0.14,
          strokeOpacity: 0.9 - wave * 0.5,
        });
      }, 90);
    }

    return () => {
      if (pulseInterval) clearInterval(pulseInterval);
      for (const marker of checkpointMarkersRef.current) {
        marker.setMap(null);
      }
      checkpointMarkersRef.current = [];
      nextPulseCircleRef.current?.setMap(null);
      nextPulseCircleRef.current = null;
    };
  }, [map, mapsLib, markerLib, checkpoints, completedCheckpointIds, nextCheckpointId]);

  // 7. Render live snowball pin
  useEffect(() => {
    if (!map || !markerLib) return;

    if (!currentLocation) {
      snowballMarkerRef.current?.setMap(null);
      snowballMarkerRef.current = null;
      return;
    }

    if (!snowballMarkerRef.current) {
      snowballMarkerRef.current = new google.maps.Marker({
        map,
        position: currentLocation,
        title: "Bola de nieve (en vivo)",
        zIndex: 30,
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
      snowballMarkerRef.current.setPosition(currentLocation);
    }
  }, [map, markerLib, currentLocation]);

  useEffect(() => {
    return () => {
      snowballMarkerRef.current?.setMap(null);
      snowballMarkerRef.current = null;
    };
  }, []);

  return null;
}
