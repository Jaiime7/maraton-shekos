// [Dev B] Supabase client, Realtime subscriptions, and race state queries.
export { getSupabaseBrowserClient, isSupabaseConfigured } from "./client";
export {
  INITIAL_MOCK_RACE_STATE,
  MOCK_CHECKPOINTS,
  MOCK_ROUTE,
} from "./mocks";
export {
  applyCheckpointUnlock,
  canEmitGuideUpdates,
  fetchCheckpoints,
  fetchRaceState,
  mapRaceStateToRowPatch,
  mapRowToCheckpoint,
  mapRowToRaceState,
  publishGuideLocation,
  publishRaceState,
  RACE_STATE_ROW_ID,
  subscribeToRaceState,
  type CheckpointRow,
  type RaceStateRow,
  type RaceSubscriptionHandlers,
  type WriteResult,
} from "./raceRepository";
