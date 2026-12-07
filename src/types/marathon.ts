export type UserRole = 'couple' | 'guide' | 'friend' | 'staff';
export type CheckpointType = 'friend' | 'digital' | 'finish';

export interface Coordinates {
  lat: number;
  lng: number;
}

export interface Checkpoint {
  id: string;
  kilometer: number; // 1 to 6 (supports decimals, e.g. 1.5)
  title: string;
  clue: string;
  coordinates: Coordinates;
  radiusMeters: number; // Default: 30
  type: CheckpointType;
  friendName?: string;
  friendAvatarUrl?: string;
  rewardOrGameTitle: string;
  rewardOrGameDescription: string;
  mediaUrl?: string; // Photo, audio, or surprise video
}

export type RaceStatus = 'not_started' | 'running' | 'paused' | 'finished';

export interface RouteGeometry {
  path: Coordinates[]; // Ordered polyline of the complete 6 km heart
}

export interface PlayerSession {
  role: UserRole;
  dorsalNumber: string;
  displayName: string;
}

export interface RaceProgress {
  currentKilometer: number; // 0 to 6
  completedCheckpointIds: string[];
  currentLocation: Coordinates | null;
  distanceToNextMeters: number | null;
  startedAt: string | null; // ISO timestamp
  finishedAt: string | null; // ISO timestamp
  updatedAt: string; // ISO timestamp
}

export interface ForcedCheckpointEvent {
  checkpointId: string;
  triggeredAt: string; // ISO timestamp
}

export interface RaceState {
  status: RaceStatus;
  progress: RaceProgress;
  forcedCheckpointEvent?: ForcedCheckpointEvent | null;
}

export interface CheckpointSelfie {
  checkpointId: string;
  friendName?: string;
  photoData: string; // Compressed JPEG data URL or public image URL
  takenAt: string; // ISO timestamp
}

export interface TrackPoint {
  lat: number;
  lng: number;
  timestamp: string; // ISO timestamp
  kilometer: number;
}

export type RaceEventLogType =
  | "race_started"
  | "race_paused"
  | "race_resumed"
  | "race_finished"
  | "checkpoint_unlocked"
  | "checkpoint_forced"
  | "selfie_saved"
  | "location_update";

export interface RaceEventLog {
  id: string;
  timestamp: string; // ISO timestamp
  type: RaceEventLogType;
  actorRole?: UserRole;
  checkpointId?: string;
  message: string;
  meta?: Record<string, string | number | null>;
}

export interface SavedRaceSessionSummary {
  id: string;
  name: string;
  startedAt: string | null;
  finishedAt: string | null;
  totalDurationSeconds: number;
  totalDistanceKm: number;
  checkpointCount: number;
  selfieCount: number;
  trackPointCount: number;
  logCount: number;
  createdAt: string;
}

export interface SavedRaceSession extends SavedRaceSessionSummary {
  checkpoints: Checkpoint[];
  trackPoints: TrackPoint[];
  eventLogs: RaceEventLog[];
  selfies: CheckpointSelfie[];
}
