"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  appendRaceEventLog,
  appendTrackPoint,
  applyCheckpointUnlock,
  canEmitGuideUpdates,
  fetchRaceState,
  INITIAL_MOCK_RACE_STATE,
  isSupabaseConfigured,
  publishGuideLocation,
  publishRaceState,
  subscribeToRaceState,
} from "@/lib/supabase";
import type {
  Checkpoint,
  Coordinates,
  RaceState,
  UserRole,
} from "@/types/marathon";

export interface UseRaceStateOptions {
  role: UserRole | null | undefined;
  checkpoints: Checkpoint[];
  onForcedCheckpoint?: (checkpoint: Checkpoint) => void;
}

export function useRaceState({
  role,
  checkpoints,
  onForcedCheckpoint,
}: UseRaceStateOptions) {
  const [raceState, setRaceState] = useState<RaceState>(INITIAL_MOCK_RACE_STATE);
  const [isRealtimeConnected, setIsRealtimeConnected] = useState(false);
  const lastForcedTriggerRef = useRef<string | null>(null);
  const lastLocationPublishMsRef = useRef<number>(0);
  const onForcedRef = useRef(onForcedCheckpoint);
  const checkpointsRef = useRef(checkpoints);

  useEffect(() => {
    onForcedRef.current = onForcedCheckpoint;
  }, [onForcedCheckpoint]);

  useEffect(() => {
    checkpointsRef.current = checkpoints;
  }, [checkpoints]);

  const isMockMode = !isSupabaseConfigured();
  const canWrite = canEmitGuideUpdates(role);

  const handleIncomingState = useCallback((incoming: RaceState) => {
    setRaceState(incoming);

    const forced = incoming.forcedCheckpointEvent;
    if (forced && forced.triggeredAt !== lastForcedTriggerRef.current) {
      lastForcedTriggerRef.current = forced.triggeredAt;
      const matched = checkpointsRef.current.find(
        (cp) => cp.id === forced.checkpointId,
      );
      if (matched) {
        onForcedRef.current?.(matched);
      }
    }
  }, []);

  useEffect(() => {
    let active = true;

    void fetchRaceState().then(({ state, source }) => {
      if (!active || source !== "supabase") return;
      lastForcedTriggerRef.current =
        state.forcedCheckpointEvent?.triggeredAt ?? null;
      setRaceState(state);
    });

    const unsubscribe = subscribeToRaceState({
      onStateChange: (next) => {
        if (active) {
          handleIncomingState(next);
        }
      },
      onStatusChange: (connected) => {
        if (active) {
          setIsRealtimeConnected(connected);
        }
      },
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [handleIncomingState]);

  const startRace = useCallback(() => {
    if (!canWrite) return;

    const nowIso = new Date().toISOString();
    setRaceState((prev) => {
      const next: RaceState = {
        ...prev,
        status: "running",
        progress: {
          ...prev.progress,
          startedAt: prev.progress.startedAt ?? nowIso,
          updatedAt: nowIso,
        },
      };
      void publishRaceState(role, next);
      void appendRaceEventLog(role, "race_started", "Carrera iniciada en vivo");
      return next;
    });
  }, [canWrite, role]);

  const unlockCheckpoint = useCallback(
    (checkpoint: Checkpoint) => {
      if (!canWrite) return;

      const nowIso = new Date().toISOString();
      setRaceState((prev) => {
        const next = applyCheckpointUnlock(prev, checkpoint, checkpoints, nowIso);
        if (next !== prev) {
          void publishRaceState(role, next);
          void appendRaceEventLog(
            role,
            checkpoint.type === "finish"
              ? "race_finished"
              : "checkpoint_unlocked",
            checkpoint.type === "finish"
              ? `Meta alcanzada: ${checkpoint.title} (${checkpoint.friendName ?? "Meta"})`
              : `Checkpoint desbloqueado: ${checkpoint.title} (${checkpoint.friendName ?? ""})`,
            {
              checkpointId: checkpoint.id,
              meta: { kilometer: checkpoint.kilometer },
            },
          );
        }
        return next;
      });
    },
    [canWrite, checkpoints, role],
  );

  const emitLocation = useCallback(
    (
      coords: Coordinates,
      distanceToNextMeters: number | null,
      currentKilometer?: number,
    ) => {
      if (!canWrite) return;

      const nowMs = Date.now();
      if (nowMs - lastLocationPublishMsRef.current < 2500) {
        return;
      }
      lastLocationPublishMsRef.current = nowMs;

      const nowIso = new Date().toISOString();
      let resolvedKm = currentKilometer ?? 0;
      setRaceState((prev) => {
        resolvedKm =
          typeof currentKilometer === "number"
            ? currentKilometer
            : prev.progress.currentKilometer;
        return {
          ...prev,
          progress: {
            ...prev.progress,
            currentLocation: coords,
            distanceToNextMeters,
            currentKilometer: resolvedKm,
            updatedAt: nowIso,
          },
        };
      });

      void publishGuideLocation(
        role,
        coords,
        distanceToNextMeters,
        currentKilometer,
      );
      void appendTrackPoint(role, {
        lat: coords.lat,
        lng: coords.lng,
        timestamp: nowIso,
        kilometer: resolvedKm,
      });
    },
    [canWrite, role],
  );

  return {
    raceState,
    isRealtimeConnected,
    isMockMode,
    canWrite,
    startRace,
    unlockCheckpoint,
    emitLocation,
  };
}
