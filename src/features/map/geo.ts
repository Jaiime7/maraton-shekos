import type { Checkpoint, Coordinates, RouteGeometry } from "@/types/marathon";

const EARTH_RADIUS_METERS = 6_371_000;
const DEG_TO_RAD = Math.PI / 180;

/**
 * Great-circle distance in meters between two WGS84 coordinates (Haversine formula).
 */
export function calculateHaversineMeters(
  a: Coordinates,
  b: Coordinates,
): number {
  const dLat = (b.lat - a.lat) * DEG_TO_RAD;
  const dLng = (b.lng - a.lng) * DEG_TO_RAD;
  const lat1 = a.lat * DEG_TO_RAD;
  const lat2 = b.lat * DEG_TO_RAD;

  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);

  const h =
    sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;

  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Geofencing check: returns true if `position` is inside the checkpoint's trigger radius.
 */
export function isWithinCheckpointRadius(
  position: Coordinates,
  checkpoint: Checkpoint,
): boolean {
  const radius = checkpoint.radiusMeters > 0 ? checkpoint.radiusMeters : 30;
  return calculateHaversineMeters(position, checkpoint.coordinates) <= radius;
}

/**
 * Computes cumulative Haversine distances (in meters) for each vertex along a polyline.
 */
export function getCumulativeSegmentMeters(path: Coordinates[]): number[] {
  if (path.length === 0) return [];
  const cumulative = [0];
  for (let i = 1; i < path.length; i++) {
    const segLen = calculateHaversineMeters(path[i - 1], path[i]);
    cumulative.push(cumulative[i - 1] + segLen);
  }
  return cumulative;
}

/**
 * Total length of a polyline in meters.
 */
export function getPathTotalMeters(path: Coordinates[]): number {
  const cumulative = getCumulativeSegmentMeters(path);
  return cumulative.length > 0 ? cumulative[cumulative.length - 1] : 0;
}

/**
 * Returns the coordinate at normalized progress `ratio` (0..1) along the polyline.
 */
export function interpolateAlongPath(
  path: Coordinates[],
  ratio: number,
): Coordinates {
  if (path.length === 0) {
    return { lat: 0, lng: 0 };
  }
  if (path.length === 1 || ratio <= 0) {
    return path[0];
  }
  if (ratio >= 1) {
    return path[path.length - 1];
  }

  const cumulative = getCumulativeSegmentMeters(path);
  const totalMeters = cumulative[cumulative.length - 1];
  if (totalMeters <= 0) {
    return path[0];
  }

  const targetMeters = ratio * totalMeters;

  for (let i = 1; i < path.length; i++) {
    const segStart = cumulative[i - 1];
    const segEnd = cumulative[i];
    if (targetMeters <= segEnd) {
      const segLen = segEnd - segStart;
      const t = segLen > 0 ? (targetMeters - segStart) / segLen : 0;
      return {
        lat: path[i - 1].lat + (path[i].lat - path[i - 1].lat) * t,
        lng: path[i - 1].lng + (path[i].lng - path[i - 1].lng) * t,
      };
    }
  }

  return path[path.length - 1];
}

export interface SplitRouteResult {
  completedPath: Coordinates[];
  pendingPath: Coordinates[];
}

/**
 * Splits a heart route polyline into completed and pending segments at `progressRatio` (0..1).
 */
export function splitRouteByProgress(
  path: Coordinates[],
  progressRatio: number,
): SplitRouteResult {
  if (path.length === 0) {
    return { completedPath: [], pendingPath: [] };
  }

  const clamped = Math.max(0, Math.min(1, progressRatio));
  if (clamped <= 0) {
    return { completedPath: [], pendingPath: [...path] };
  }
  if (clamped >= 1) {
    return { completedPath: [...path], pendingPath: [] };
  }

  const cumulative = getCumulativeSegmentMeters(path);
  const totalMeters = cumulative[cumulative.length - 1];
  if (totalMeters <= 0) {
    return { completedPath: [], pendingPath: [...path] };
  }

  const targetMeters = clamped * totalMeters;
  const completedPath: Coordinates[] = [path[0]];
  const pendingPath: Coordinates[] = [];

  for (let i = 1; i < path.length; i++) {
    const segStart = cumulative[i - 1];
    const segEnd = cumulative[i];

    if (targetMeters > segEnd) {
      completedPath.push(path[i]);
    } else if (pendingPath.length === 0) {
      const segLen = segEnd - segStart;
      const t = segLen > 0 ? (targetMeters - segStart) / segLen : 0;
      const splitPoint: Coordinates = {
        lat: path[i - 1].lat + (path[i].lat - path[i - 1].lat) * t,
        lng: path[i - 1].lng + (path[i].lng - path[i - 1].lng) * t,
      };
      completedPath.push(splitPoint);
      pendingPath.push(splitPoint, path[i]);
    } else {
      pendingPath.push(path[i]);
    }
  }

  return { completedPath, pendingPath };
}

export interface RouteProjection {
  progressRatio: number;
  snappedPoint: Coordinates;
  distanceFromRouteMeters: number;
}

/**
 * Projects a GPS position onto the closest segment of the route.
 * Accepts an optional `hintRatio` (0..1) to disambiguate closed loops (Km 0 vs Km 6).
 */
export function projectPointOntoPath(
  position: Coordinates,
  path: Coordinates[],
  hintRatio?: number,
): RouteProjection {
  if (path.length === 0) {
    return {
      progressRatio: 0,
      snappedPoint: position,
      distanceFromRouteMeters: 0,
    };
  }
  if (path.length === 1) {
    return {
      progressRatio: 0,
      snappedPoint: path[0],
      distanceFromRouteMeters: calculateHaversineMeters(position, path[0]),
    };
  }

  const cumulative = getCumulativeSegmentMeters(path);
  const totalMeters = cumulative[cumulative.length - 1];
  if (totalMeters <= 0) {
    return {
      progressRatio: 0,
      snappedPoint: path[0],
      distanceFromRouteMeters: calculateHaversineMeters(position, path[0]),
    };
  }

  let bestScore = Number.POSITIVE_INFINITY;
  let bestProjection: RouteProjection = {
    progressRatio: 0,
    snappedPoint: path[0],
    distanceFromRouteMeters: calculateHaversineMeters(position, path[0]),
  };

  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    const cosLat = Math.cos(((a.lat + b.lat) / 2) * DEG_TO_RAD);

    const ax = a.lng * cosLat;
    const ay = a.lat;
    const bx = b.lng * cosLat;
    const by = b.lat;
    const px = position.lng * cosLat;
    const py = position.lat;

    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy;
    const t =
      lenSq > 0
        ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq))
        : 0;

    const snappedPoint: Coordinates = {
      lat: a.lat + (b.lat - a.lat) * t,
      lng: a.lng + (b.lng - a.lng) * t,
    };

    const distMeters = calculateHaversineMeters(position, snappedPoint);
    const segLen = cumulative[i] - cumulative[i - 1];
    const ratio = (cumulative[i - 1] + segLen * t) / totalMeters;

    // Small penalty for jumping far from the expected progress on a closed loop
    const loopPenalty =
      hintRatio !== undefined ? Math.abs(ratio - hintRatio) * 180 : 0;
    const score = distMeters + loopPenalty;

    if (score < bestScore) {
      bestScore = score;
      bestProjection = {
        progressRatio: ratio,
        snappedPoint,
        distanceFromRouteMeters: distMeters,
      };
    }
  }

  return bestProjection;
}

export interface RouteBounds {
  north: number;
  south: number;
  east: number;
  west: number;
  center: Coordinates;
}

/**
 * Computes geographic bounding box and center of a route polyline.
 */
export function getRouteBounds(path: Coordinates[]): RouteBounds {
  if (path.length === 0) {
    return {
      north: 40.425,
      south: 40.414,
      east: -3.678,
      west: -3.69,
      center: { lat: 40.4195, lng: -3.6844 },
    };
  }

  let north = -90;
  let south = 90;
  let east = -180;
  let west = 180;

  for (const pt of path) {
    if (pt.lat > north) north = pt.lat;
    if (pt.lat < south) south = pt.lat;
    if (pt.lng > east) east = pt.lng;
    if (pt.lng < west) west = pt.lng;
  }

  return {
    north,
    south,
    east,
    west,
    center: {
      lat: (north + south) / 2,
      lng: (east + west) / 2,
    },
  };
}

/**
 * Formats a distance in meters for high-contrast outdoor readability.
 */
export function formatDistanceMeters(meters: number | null): string {
  if (meters === null || Number.isNaN(meters)) return "--";
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(2).replace(".", ",")} km`;
}

/**
 * Interpolates a smooth Catmull-Rom spline segment between p1 and p2
 * so every checkpoint stays strictly on the rendered heart curve.
 */
function sampleCatmullRomSegment(
  p0: Coordinates,
  p1: Coordinates,
  p2: Coordinates,
  p3: Coordinates,
  subdivisions: number,
): Coordinates[] {
  const result: Coordinates[] = [];
  for (let step = 0; step < subdivisions; step++) {
    const t = step / subdivisions;
    const t2 = t * t;
    const t3 = t2 * t;

    const lat =
      0.5 *
      (2 * p1.lat +
        (-p0.lat + p2.lat) * t +
        (2 * p0.lat - 5 * p1.lat + 4 * p2.lat - p3.lat) * t2 +
        (-p0.lat + 3 * p1.lat - 3 * p2.lat + p3.lat) * t3);

    const lng =
      0.5 *
      (2 * p1.lng +
        (-p0.lng + p2.lng) * t +
        (2 * p0.lng - 5 * p1.lng + 4 * p2.lng - p3.lng) * t2 +
        (-p0.lng + 3 * p1.lng - 3 * p2.lng + p3.lng) * t3);

    result.push({ lat, lng });
  }
  return result;
}

function smoothOpenChain(
  points: Coordinates[],
  subdivisionsPerSegment: number = 8,
): Coordinates[] {
  if (points.length <= 2) return points;

  const out: Coordinates[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];
    out.push(...sampleCatmullRomSegment(p0, p1, p2, p3, subdivisionsPerSegment));
  }
  out.push(points[points.length - 1]);
  return out;
}

/**
 * Builds a smooth heart-shaped RouteGeometry from ordered checkpoints:
 * splits at the center-top dip (middle checkpoint) into left and right halves
 * so the bottom tip and top-center V stay crisp while both lobes curve smoothly.
 */
export function buildSmoothHeartRoute(checkpoints: Checkpoint[]): RouteGeometry {
  if (checkpoints.length < 4) {
    return { path: checkpoints.map((cp) => cp.coordinates) };
  }

  const coords = checkpoints.map((cp) => cp.coordinates);
  const centerDipIndex = Math.floor(coords.length / 2);

  const leftHalf = smoothOpenChain(coords.slice(0, centerDipIndex + 1), 8);
  const rightHalf = smoothOpenChain(coords.slice(centerDipIndex), 8);

  return {
    path: [...leftHalf, ...rightHalf.slice(1)],
  };
}

/**
 * Builds an official Google Maps Directions URL in walking mode covering
 * every checkpoint in order (origin -> intermediate waypoints -> destination).
 */
export function buildGoogleMapsWalkingRouteUrl(
  checkpoints: Checkpoint[],
): string | null {
  if (checkpoints.length < 2) return null;

  const formatCoord = (c: Coordinates) =>
    `${c.lat.toFixed(6)},${c.lng.toFixed(6)}`;

  const origin = formatCoord(checkpoints[0].coordinates);
  const destination = formatCoord(
    checkpoints[checkpoints.length - 1].coordinates,
  );
  const middle = checkpoints.slice(1, -1).map((cp) => formatCoord(cp.coordinates));

  const params = new URLSearchParams({
    api: "1",
    origin,
    destination,
    travelmode: "walking",
  });

  if (middle.length > 0) {
    params.set("waypoints", middle.join("|"));
  }

  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

/**
 * Builds a Google Maps walking directions URL to a single checkpoint so each
 * peloton friend can navigate directly to their exact waiting spot.
 */
export function buildGoogleMapsPointUrl(coords: Coordinates): string {
  const params = new URLSearchParams({
    api: "1",
    destination: `${coords.lat.toFixed(6)},${coords.lng.toFixed(6)}`,
    travelmode: "walking",
  });
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}
