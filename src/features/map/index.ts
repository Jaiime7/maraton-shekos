// [Dev A] Map, heart route rendering, GPS watchPosition, Haversine, geofencing, and GPS Simulator.
export { HeartMap } from "./components/HeartMap";
export type { HeartMapProps } from "./components/HeartMap";
export { GpsSimulator } from "./components/GpsSimulator";
export type { GpsSimulatorProps } from "./components/GpsSimulator";
export { useGeolocation } from "./hooks/useGeolocation";
export type {
  UseGeolocationOptions,
  UseGeolocationResult,
} from "./hooks/useGeolocation";
export {
  buildGoogleMapsPointUrl,
  buildGoogleMapsWalkingRouteUrl,
  buildSmoothHeartRoute,
  calculateHaversineMeters,
  formatDistanceMeters,
  getCumulativeSegmentMeters,
  getPathTotalMeters,
  getRouteBounds,
  interpolateAlongPath,
  isWithinCheckpointRadius,
  projectPointOntoPath,
  splitRouteByProgress,
} from "./geo";
export { HEART_COLORS, LIGHT_MINIMAL_MAP_STYLES } from "./mapStyles";
