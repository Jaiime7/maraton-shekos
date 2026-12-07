import type { Checkpoint, RaceState, RouteGeometry } from "@/types/marathon";

/**
 * Verified heart-shaped route strictly INSIDE Parque del Retiro (Madrid),
 * staying >= 70 m inside all park fences and 100% on dry paths around the Estanque Grande.
 * 1 complete lap = 3.53 km (2 laps = 7.06 km). Start and finish share the exact same point.
 */
export const MOCK_ROUTE: RouteGeometry = {
  path: [
    { lat: 40.4100, lng: -3.6826 }, // Km 0.00 — P1 Salida / P8 Meta (Sur del Ángel Caído)
    { lat: 40.4110, lng: -3.6852 }, // Km 0.25
    { lat: 40.4122, lng: -3.6870 }, // Km 0.45 — P2 Adela (Bosque del Recuerdo)
    { lat: 40.4140, lng: -3.6875 }, // Km 0.65
    { lat: 40.4158, lng: -3.6876 }, // Km 0.85 — P3 Valentina (El Parterre)
    { lat: 40.4177, lng: -3.6878 }, // Km 1.06
    { lat: 40.4192, lng: -3.6875 }, // Km 1.23 — Interior Puerta de la Independencia
    { lat: 40.4197, lng: -3.6861 }, // Km 1.37 — P4 Ashlley (Glorieta de Nicaragua)
    { lat: 40.4190, lng: -3.6850 }, // Km 1.49 — Fuente de los Galápagos
    { lat: 40.4188, lng: -3.6841 }, // Km 1.57 — Embarcadero (orilla norte del Estanque)
    { lat: 40.4184, lng: -3.6833 }, // Km 1.65 — Esquina NE del Estanque (paseo seco)
    { lat: 40.4173, lng: -3.6830 }, // Km 1.77 — P5 Maggie (Monumento a Alfonso XII)
    { lat: 40.4188, lng: -3.6823 }, // Km 1.95 — Paseo de Venezuela
    { lat: 40.4202, lng: -3.6815 }, // Km 2.12 — Interior Puerta de Madrid
    { lat: 40.4205, lng: -3.6806 }, // Km 2.20 — P6 Ivan (Zona Puerta de O'Donnell interior)
    { lat: 40.4193, lng: -3.6801 }, // Km 2.34 — Paseo de Coches norte
    { lat: 40.4174, lng: -3.6795 }, // Km 2.56 — Paseo de Fernán Núñez este
    { lat: 40.4153, lng: -3.6789 }, // Km 2.80 — P7 Karol (Paseo de Coches / Sainz de Baranda)
    { lat: 40.4129, lng: -3.6789 }, // Km 3.07 — Jardines de Cecilio Rodríguez
    { lat: 40.4111, lng: -3.6803 }, // Km 3.30 — La Rosaleda
    { lat: 40.4100, lng: -3.6826 }, // Km 3.53 — P8 Anthony (Meta = mismo punto que salida)
  ],
};

/**
 * 8 real checkpoints strictly inside Parque del Retiro (1 person per point):
 * Point 1 = Guía (Km 0 start), Points 2-7 = snowball friends, Point 8 = Anthony (finish at start).
 */
export const MOCK_CHECKPOINTS: Checkpoint[] = [
  {
    id: "cp-1",
    kilometer: 0.0,
    title: "Punto 1 — Salida (Paseo de Fernán Núñez Sur)",
    clue: "Punto de salida en el sur del Retiro, junto al Observatorio. Aquí arranca la carrera con Jaime7.",
    coordinates: { lat: 40.4100, lng: -3.6826 },
    radiusMeters: 30,
    type: "friend",
    friendName: "Jaime7",
    rewardOrGameTitle: "Salida oficial de la maratón",
    rewardOrGameDescription:
      "Entrega de dorsales a Fernando y Karla. ¡Arrancamos el recorrido por el Retiro con Jaime7!",
  },
  {
    id: "cp-2",
    kilometer: 0.5,
    title: "Punto 2 — Bosque del Recuerdo",
    clue: "Subid hacia el suroeste del Retiro bordeando el Bosque del Recuerdo.",
    coordinates: { lat: 40.4122, lng: -3.6870 },
    radiusMeters: 30,
    type: "friend",
    friendName: "Adela",
    rewardOrGameTitle: "Primer fichaje de la bola de nieve",
    rewardOrGameDescription:
      "Foto de equipo y nuevo integrante que se suma a correr con los novios.",
  },
  {
    id: "cp-3",
    kilometer: 0.9,
    title: "Punto 3 — El Parterre (Puerta de Felipe IV)",
    clue: "Seguid hacia el norte junto a la verja de Alfonso XII hasta El Parterre.",
    coordinates: { lat: 40.4158, lng: -3.6876 },
    radiusMeters: 30,
    type: "friend",
    friendName: "Valentina",
    rewardOrGameTitle: "Reto exprés del Parterre",
    rewardOrGameDescription:
      "Entrega de detalle sorpresa antes de unirse al pelotón.",
  },
  {
    id: "cp-4",
    kilometer: 1.4,
    title: "Punto 4 — Puerta de la Independencia",
    clue: "Subid hacia la esquina noroeste del parque junto a la Puerta de la Independencia.",
    coordinates: { lat: 40.4197, lng: -3.6861 },
    radiusMeters: 30,
    type: "friend",
    friendName: "Ashlley",
    rewardOrGameTitle: "Pregunta relámpago",
    rewardOrGameDescription:
      "Tres preguntas rápidas sobre Fernando y Karla antes de bajar hacia el Palacio de Cristal.",
  },
  {
    id: "cp-5",
    kilometer: 1.8,
    title: "Punto 5 — Palacio de Cristal",
    clue: "Bajad por el interior del Retiro bordeando el Estanque Grande hasta el Palacio de Cristal.",
    coordinates: { lat: 40.4136, lng: -3.6820 },
    radiusMeters: 30,
    type: "friend",
    friendName: "Maggie",
    rewardOrGameTitle: "Ecuador del recorrido",
    rewardOrGameDescription:
      "Agua, ánimos y sorpresa de mitad de recorrido frente al Palacio de Cristal.",
  },
  {
    id: "cp-6",
    kilometer: 2.2,
    title: "Punto 6 — Puerta de O'Donnell",
    clue: "Subid desde el Palacio de Cristal hacia la esquina noreste junto a la Puerta de O'Donnell.",
    coordinates: { lat: 40.4205, lng: -3.6806 },
    radiusMeters: 30,
    type: "friend",
    friendName: "Ivan",
    rewardOrGameTitle: "Mini juego de equipo",
    rewardOrGameDescription:
      "Reto rápido antes de empezar la bajada por el lateral de Menéndez Pelayo.",
  },
  {
    id: "cp-7",
    kilometer: 2.8,
    title: "Punto 7 — Jardines de Cecilio Rodríguez",
    clue: "Bajad por el borde interior de Menéndez Pelayo hasta los Jardines de Cecilio Rodríguez.",
    coordinates: { lat: 40.4153, lng: -3.6789 },
    radiusMeters: 30,
    type: "friend",
    friendName: "Karol",
    rewardOrGameTitle: "Último empujón antes de meta",
    rewardOrGameDescription:
      "Último refuerzo para bajar por La Rosaleda todos juntos hacia la meta.",
  },
  {
    id: "cp-8",
    kilometer: 3.5,
    title: "Punto 8 — Meta (Paseo de Fernán Núñez Sur)",
    clue: "Pasad junto a La Rosaleda y volved al punto de salida para completar el recorrido.",
    coordinates: { lat: 40.4100, lng: -3.6826 },
    radiusMeters: 35,
    type: "finish",
    friendName: "Anthony",
    rewardOrGameTitle: "Corazón completado",
    rewardOrGameDescription:
      "¡Llegada final grabada en meta! Foto final de todos juntos con Fernando y Karla.",
  },
];

export const INITIAL_MOCK_RACE_STATE: RaceState = {
  status: "not_started",
  progress: {
    currentKilometer: 0,
    completedCheckpointIds: [],
    currentLocation: MOCK_ROUTE.path[0],
    distanceToNextMeters: 0,
    startedAt: null,
    finishedAt: null,
    updatedAt: "2026-01-01T00:00:00.000Z",
  },
  forcedCheckpointEvent: null,
};
