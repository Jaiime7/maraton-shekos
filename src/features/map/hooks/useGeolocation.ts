"use client";

import { useEffect, useRef, useState } from "react";
import type { Coordinates } from "@/types/marathon";

export interface UseGeolocationOptions {
  /** Only enable live GPS emission for the 'guide' role (and when simulator is off). */
  enabled: boolean;
  /** Called on every fresh GPS fix. */
  onPosition?: (coords: Coordinates, accuracyMeters: number) => void;
}

export interface UseGeolocationResult {
  coords: Coordinates | null;
  accuracyMeters: number | null;
  error: string | null;
  isWatching: boolean;
}

const GEO_OPTIONS: PositionOptions = {
  enableHighAccuracy: true,
  maximumAge: 3000,
  timeout: 12000,
};

function mapGeoError(err: GeolocationPositionError): string {
  switch (err.code) {
    case err.PERMISSION_DENIED:
      return "Permiso de ubicación denegado. Activa el GPS para guiar la carrera.";
    case err.POSITION_UNAVAILABLE:
      return "Señal GPS no disponible temporalmente.";
    case err.TIMEOUT:
      return "Buscando señal GPS...";
    default:
      return "Error al obtener la ubicación GPS.";
  }
}

/**
 * Watches device GPS via `navigator.geolocation.watchPosition` and automatically
 * reconnects when returning to the foreground (`visibilitychange`), which is
 * essential on iOS Safari after locking the screen or opening the camera.
 */
export function useGeolocation({
  enabled,
  onPosition,
}: UseGeolocationOptions): UseGeolocationResult {
  const [coords, setCoords] = useState<Coordinates | null>(null);
  const [accuracyMeters, setAccuracyMeters] = useState<number | null>(null);
  const [geoError, setGeoError] = useState<string | null>(null);

  const isSupported =
    typeof window !== "undefined" && "geolocation" in navigator;

  const onPositionRef = useRef(onPosition);
  useEffect(() => {
    onPositionRef.current = onPosition;
  }, [onPosition]);

  useEffect(() => {
    if (!enabled || !isSupported) {
      return;
    }

    let watchId: number | null = null;
    let isCancelled = false;

    const handleSuccess = (pos: GeolocationPosition) => {
      if (isCancelled) return;
      const nextCoords: Coordinates = {
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
      };
      const accuracy = Math.round(pos.coords.accuracy);
      setCoords(nextCoords);
      setAccuracyMeters(accuracy);
      setGeoError(null);
      onPositionRef.current?.(nextCoords, accuracy);
    };

    const handleError = (err: GeolocationPositionError) => {
      if (isCancelled) return;
      setGeoError(mapGeoError(err));
    };

    const stopWatch = () => {
      if (watchId !== null) {
        navigator.geolocation.clearWatch(watchId);
        watchId = null;
      }
    };

    const startWatch = () => {
      stopWatch();
      watchId = navigator.geolocation.watchPosition(
        handleSuccess,
        handleError,
        GEO_OPTIONS,
      );
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        // Re-sync immediate fix and restart watchPosition on iOS Safari resume
        navigator.geolocation.getCurrentPosition(
          handleSuccess,
          handleError,
          GEO_OPTIONS,
        );
        startWatch();
      }
    };

    startWatch();
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      isCancelled = true;
      stopWatch();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [enabled, isSupported]);

  const error = !enabled
    ? null
    : !isSupported
      ? "Este navegador no soporta geolocalización."
      : geoError;

  return {
    coords: enabled ? coords : null,
    accuracyMeters: enabled ? accuracyMeters : null,
    error,
    isWatching: enabled && isSupported,
  };
}
