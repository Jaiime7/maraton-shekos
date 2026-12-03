# SYNC — Acuerdos Técnicos y Puntos de Integración

> Leer este archivo al iniciar cada sesión. Aquí solo van **decisiones técnicas compartidas**, **contratos entre módulos** y **avisos entre Dev A (Anthony) y Dev B (Jaime)**.

---

## 1. Flujo de Git
- **Ramas:** `main` (estable) → `dev` (integración) → `feat/an-<tarea>` (Anthony) / `feat/js-<tarea>` (Jaime).
- **Commits:** Conventional Commits (`feat:`, `fix:`, `chore:`, `docs:`).
- **Carpetas:**
  - Anthony: `src/features/map/`, `src/features/staff/`, `src/app/staff/`
  - Jaime: `src/lib/supabase/`, `src/features/player/`, `src/features/checkpoints/`, `src/app/page.tsx`
  - **Punto de encuentro compartido:** `src/app/run/page.tsx` (mantenerlo fino: solo conecta componentes de ambos).

---

## 2. Decisiones Técnicas Cerradas
- **Dinámica de carrera:** Ruta única de **6 km en forma de corazón**. Fernando y Karla corren juntos acompañados por **7 amigos en estilo bola de nieve**.
- **Quién lleva la app:** El **Guía del Km 0** (`role: 'guide'`) es el único que emite ubicación GPS y desbloquea checkpoints. Los amigos (`role: 'friend'`) abren la app en **solo lectura** para seguir en vivo por dónde viene la bola de nieve.
- **Motor de mapa:** Google Maps JavaScript API vía `@vis.gl/react-google-maps`. No desmontar `<Map>` al actualizar coordenadas GPS (evita consumir cargas extra de cuota).
- **Compatibilidad iOS Safari:**
  - `navigator.vibrate()` no existe en iOS → acompañarlo siempre de feedback visual/animación.
  - Al volver a la pestaña tras bloquear o usar la cámara (`visibilitychange`), re-solicitar `Wake Lock` y re-sincronizar estado.
- **Seguridad `/staff`:** Validar `STAFF_PIN` en servidor (Route Handler / Server Action), nunca solo en cliente.

---

## 3. Contrato de Integración en `/run` (Propuesta Base)

Ambos módulos consumen tipos de `src/types/marathon.ts`:

```typescript
// Componente de Dev A (src/features/map/)
export interface HeartMapProps {
  role: UserRole; // Solo 'guide' emite GPS; 'friend' es solo lectura
  raceState: RaceState;
  checkpoints: Checkpoint[];
  route: RouteGeometry;
  onLocationUpdate?: (coords: Coordinates, distanceToNextMeters: number) => void;
  onCheckpointReached?: (checkpoint: Checkpoint) => void;
}

// Componente de Dev B (src/features/player/)
export interface RacePanelProps {
  session: PlayerSession;
  progress: RaceProgress;
  nextCheckpoint: Checkpoint | null;
  checkpoints: Checkpoint[];
  onManualUnlock?: (checkpoint: Checkpoint) => void; // Solo visible/activo para 'guide'
}
```

*(Si alguno necesita añadir o ajustar una prop, actualizar este bloque y avisar en la sección 5.)*

---

## 4. Esquema de Supabase y Endpoint de Staff (Dev B)
- **Script SQL:** `supabase/schema.sql` (ejecutar una vez en Supabase SQL Editor).
  - Tabla `public.race_state` (fila única `id = 'main'`, publicada en `supabase_realtime`): `status`, `current_kilometer`, `completed_checkpoint_ids`, `current_lat`, `current_lng`, `distance_to_next_meters`, `started_at`, `finished_at`, `forced_checkpoint_id`, `forced_checkpoint_triggered_at`, `updated_at`.
  - Tabla `public.checkpoints` (opcional para guardar los datos reales sin spoilers en Git).
- **Hook cliente:** `useRaceState({ role, checkpoints, onForcedCheckpoint })` en `src/features/player/` (usa Supabase Realtime automáticamente cuando `.env.local` tiene `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY`, o degrada a modo mock local sin romper).
- **Regla de escritura GPS:** `publishGuideLocation()` y `publishRaceState()` bloquean cualquier escritura si `role !== 'guide'`.
- **Control Maestro server-side (`/api/staff/action`):**
  - `POST /api/staff/action` con `{ pin, action, checkpointId? }` (`action`: `'verify_pin' | 'start' | 'pause' | 'resume' | 'reset' | 'force_checkpoint'`).
  - Valida `STAFF_PIN` en servidor con `timingSafeEqual` y persiste en Supabase usando `SUPABASE_SERVICE_ROLE_KEY`.

---

## 5. Avisos y Notas de Cruce
- **Día 1 (Jaime):** Cambiamos la dinámica a **ruta única de 6 km en corazón** (todos juntos, 7 amigos en bola de nieve, Guía Km 0 emitiendo GPS y amigos en vivo en solo lectura). Contratos en `src/types/marathon.ts` actualizados y sincronizados en `main` y `dev`.
- **Semana 2 (Jaime):** Listo `supabase/schema.sql`, cliente + suscripción Realtime en `src/lib/supabase/`, `useRaceState` en `src/features/player/` y `POST /api/staff/action` para persistir Control Maestro desde `/staff`. Cuando integres tus ramas (`feat/an-heart-map` y `feat/an-staff-panel`) en `dev`, ya podemos conectar `<HeartMap />` en `src/app/run/page.tsx` y enlazar `/staff` a `subscribeToRaceState` + `/api/staff/action`.
