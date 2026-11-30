/**
 * Minimalist high-contrast light map style for outdoor readability under sunlight.
 * Mutes POIs, transit clutter, and vivid base colors so the rose/red heart route pops.
 */
export const LIGHT_MINIMAL_MAP_STYLES: google.maps.MapTypeStyle[] = [
  {
    elementType: "geometry",
    stylers: [{ color: "#f8fafc" }],
  },
  {
    elementType: "labels.icon",
    stylers: [{ visibility: "off" }],
  },
  {
    elementType: "labels.text.fill",
    stylers: [{ color: "#475569" }],
  },
  {
    elementType: "labels.text.stroke",
    stylers: [{ color: "#ffffff" }],
  },
  {
    featureType: "poi",
    stylers: [{ visibility: "off" }],
  },
  {
    featureType: "poi.park",
    elementType: "geometry",
    stylers: [{ visibility: "on" }, { color: "#e8f3ea" }],
  },
  {
    featureType: "road",
    elementType: "geometry",
    stylers: [{ color: "#ffffff" }],
  },
  {
    featureType: "road",
    elementType: "geometry.stroke",
    stylers: [{ color: "#e2e8f0" }],
  },
  {
    featureType: "road.highway",
    elementType: "geometry",
    stylers: [{ color: "#f1f5f9" }],
  },
  {
    featureType: "transit",
    stylers: [{ visibility: "off" }],
  },
  {
    featureType: "water",
    elementType: "geometry",
    stylers: [{ color: "#dbeafe" }],
  },
];

export const HEART_COLORS = {
  completedStroke: "#e11d48", // rose-600: intense high-contrast heart stroke
  completedGlow: "#fda4af", // rose-300: subtle halo under completed stroke
  pendingStroke: "#64748b", // slate-500: crisp dashed pending route
  snowballPin: "#e11d48",
  checkpointCompleted: "#16a34a", // green-600
  checkpointNext: "#f43f5e", // rose-500 pulsing target
  checkpointPending: "#94a3b8", // slate-400
  finishPin: "#0f172a", // slate-900
} as const;
