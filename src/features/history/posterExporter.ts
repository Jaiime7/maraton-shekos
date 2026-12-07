import { buildSmoothHeartRoute, getRouteBounds } from "@/features/map";
import type { Coordinates, SavedRaceSession } from "@/types/marathon";
import { drawRomanticSparkles } from "./heartArt";

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (v: number) => String(v).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`;
}

function formatPace(seconds: number, km: number): string {
  if (seconds <= 0 || km <= 0) return "—";
  const secPerKm = Math.round(seconds / km);
  const min = Math.floor(secPerKm / 60);
  const sec = secPerKm % 60;
  return `${min}:${String(sec).padStart(2, "0")} /km`;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

// Simplified dark-mode vector landmarks of Parque del Retiro (Madrid)
const RETIRO_PARK_POLYGON: Coordinates[] = [
  { lat: 40.4199, lng: -3.6888 }, // Puerta de la Independencia (NW)
  { lat: 40.4215, lng: -3.6801 }, // Puerta de O'Donnell (NE)
  { lat: 40.4171, lng: -3.6786 }, // Puerta de Sainz de Baranda (E)
  { lat: 40.4109, lng: -3.6766 }, // Puerta de Mariano de Cavia (SE)
  { lat: 40.4086, lng: -3.6776 }, // South-East corner
  { lat: 40.4092, lng: -3.6882 }, // Cuesta de Moyano (SW)
];

const ESTANQUE_GRANDE_POLYGON: Coordinates[] = [
  { lat: 40.4184, lng: -3.6848 },
  { lat: 40.4186, lng: -3.6833 },
  { lat: 40.4160, lng: -3.6828 },
  { lat: 40.4158, lng: -3.6843 },
];

const CRISTAL_POND_CENTER: Coordinates = { lat: 40.4136, lng: -3.6815 };

/**
 * Generates a high-resolution 1080x1920 (9:16 Stories) Strava-style PNG poster
 * showing a dark stylized map of Parque del Retiro with the real recorded heart
 * route glowing on top, friend names, metrics, and a Polaroid selfie collage.
 */
export async function exportSessionPosterPng(
  session: SavedRaceSession,
): Promise<{ ok: boolean; error?: string }> {
  if (typeof window === "undefined") {
    return { ok: false, error: "Solo disponible en el navegador." };
  }

  const width = 1080;
  const height = 1920;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return { ok: false, error: "No se pudo inicializar el lienzo del póster." };
  }

  // 1. Deep velvet midnight-to-plum background
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, "#0b0714");
  bg.addColorStop(0.48, "#1c0e24");
  bg.addColorStop(1, "#0d1224");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  drawRomanticSparkles(ctx, width, height, 0.8);

  // 2. Header
  ctx.textAlign = "center";
  ctx.fillStyle = "#fda4af";
  ctx.font = "700 24px system-ui, sans-serif";
  ctx.fillText("MARATÓN SORPRESA · PARQUE DEL RETIRO", width / 2, 102);

  ctx.fillStyle = "#ffffff";
  ctx.font = "800 72px system-ui, sans-serif";
  ctx.fillText("Fernando & Karla", width / 2, 184);

  ctx.fillStyle = "#cbd5e1";
  ctx.font = "600 24px system-ui, sans-serif";
  ctx.fillText(session.name, width / 2, 232);

  // 3. Stylized Dark Map Card of Parque del Retiro + Real Glowing Heart Route
  const cardX = 72;
  const cardY = 274;
  const cardW = width - 144;
  const cardH = 730;

  ctx.save();
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 38);
  ctx.fillStyle = "#111827";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(253, 164, 175, 0.28)";
  ctx.stroke();
  ctx.clip();

  // Subtle ambient rose glow inside map card
  const mapGlow = ctx.createRadialGradient(
    width / 2,
    cardY + cardH / 2,
    30,
    width / 2,
    cardY + cardH / 2,
    420,
  );
  mapGlow.addColorStop(0, "rgba(244, 63, 94, 0.22)");
  mapGlow.addColorStop(1, "rgba(17, 24, 39, 0)");
  ctx.fillStyle = mapGlow;
  ctx.fillRect(cardX, cardY, cardW, cardH);

  const smoothRoute = buildSmoothHeartRoute(session.checkpoints).path;
  const routePoints: Coordinates[] =
    session.trackPoints.length >= 8
      ? session.trackPoints.map((pt) => ({ lat: pt.lat, lng: pt.lng }))
      : smoothRoute;

  // Preserve true geographic aspect ratio (cos(lat) for Madrid)
  const allGeo = [...RETIRO_PARK_POLYGON, ...routePoints];
  const bounds = getRouteBounds(allGeo);
  const cosLat = Math.cos(((bounds.north + bounds.south) / 2) * (Math.PI / 180));
  const geoW = Math.max(0.001, (bounds.east - bounds.west) * cosLat);
  const geoH = Math.max(0.001, bounds.north - bounds.south);

  const pad = 74;
  const availW = cardW - pad * 2;
  const availH = cardH - pad * 2;
  const scale = Math.min(availW / geoW, availH / geoH);

  const renderedW = geoW * scale;
  const renderedH = geoH * scale;
  const originX = cardX + (cardW - renderedW) / 2;
  const originY = cardY + (cardH - renderedH) / 2;

  const project = (pt: Coordinates) => ({
    x: originX + (pt.lng - bounds.west) * cosLat * scale,
    y: originY + (bounds.north - pt.lat) * scale,
  });

  // Subtle dark street grid lines
  ctx.strokeStyle = "rgba(148, 163, 184, 0.08)";
  ctx.lineWidth = 1.5;
  for (let gx = cardX + 60; gx < cardX + cardW; gx += 75) {
    ctx.beginPath();
    ctx.moveTo(gx, cardY);
    ctx.lineTo(gx, cardY + cardH);
    ctx.stroke();
  }
  for (let gy = cardY + 60; gy < cardY + cardH; gy += 75) {
    ctx.beginPath();
    ctx.moveTo(cardX, gy);
    ctx.lineTo(cardX + cardW, gy);
    ctx.stroke();
  }

  // Retiro Park green silhouette
  ctx.beginPath();
  RETIRO_PARK_POLYGON.forEach((pt, idx) => {
    const p = project(pt);
    if (idx === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  ctx.closePath();
  ctx.fillStyle = "rgba(16, 185, 129, 0.12)";
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = "rgba(52, 211, 153, 0.28)";
  ctx.stroke();

  // Estanque Grande (blue lake)
  ctx.beginPath();
  ESTANQUE_GRANDE_POLYGON.forEach((pt, idx) => {
    const p = project(pt);
    if (idx === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  ctx.closePath();
  ctx.fillStyle = "rgba(56, 189, 248, 0.24)";
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "rgba(125, 211, 252, 0.35)";
  ctx.stroke();

  // Palacio de Cristal little pond
  const cristalP = project(CRISTAL_POND_CENTER);
  ctx.beginPath();
  ctx.ellipse(cristalP.x, cristalP.y, 18, 12, -0.3, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(56, 189, 248, 0.24)";
  ctx.fill();

  // Subtle street labels around Retiro
  ctx.fillStyle = "rgba(148, 163, 184, 0.55)";
  ctx.font = "700 18px system-ui, sans-serif";
  ctx.textAlign = "center";
  const northLabel = project({ lat: 40.4216, lng: -3.6845 });
  ctx.fillText("C. DE ALCALÁ", northLabel.x, northLabel.y - 16);

  ctx.save();
  const westLabel = project({ lat: 40.4148, lng: -3.6898 });
  ctx.translate(westLabel.x - 18, westLabel.y);
  ctx.rotate(-Math.PI / 2);
  ctx.fillText("C. DE ALFONSO XII", 0, 0);
  ctx.restore();

  ctx.save();
  const eastLabel = project({ lat: 40.4155, lng: -3.6772 });
  ctx.translate(eastLabel.x + 22, eastLabel.y);
  ctx.rotate(Math.PI / 2 - 0.2);
  ctx.fillText("AV. MENÉNDEZ PELAYO", 0, 0);
  ctx.restore();

  // Draw the REAL glowing heart route over the Retiro map!
  if (routePoints.length >= 2) {
    ctx.save();
    ctx.beginPath();
    routePoints.forEach((pt, idx) => {
      const p = project(pt);
      if (idx === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    // Soft rose fill inside the traced heart
    ctx.fillStyle = "rgba(244, 63, 94, 0.14)";
    ctx.fill();

    // Outer neon bloom
    ctx.strokeStyle = "rgba(244, 63, 94, 0.42)";
    ctx.lineWidth = 28;
    ctx.stroke();

    // Crisp neon rose-pink stroke
    const strokeGrad = ctx.createLinearGradient(
      cardX,
      cardY,
      cardX + cardW,
      cardY + cardH,
    );
    strokeGrad.addColorStop(0, "#fda4af");
    strokeGrad.addColorStop(0.5, "#f43f5e");
    strokeGrad.addColorStop(1, "#fb7185");
    ctx.strokeStyle = strokeGrad;
    ctx.lineWidth = 10;
    ctx.stroke();
    ctx.restore();
  }

  // Checkpoint pins + friend names around the real Retiro route
  const centerProj = project({ lat: 40.415, lng: -3.6835 });
  const totalCheckpoints = session.checkpoints.length;

  session.checkpoints.forEach((cp, idx) => {
    const p = project(cp.coordinates);
    const isStartOrFinish = idx === 0 || idx === totalCheckpoints - 1;

    ctx.beginPath();
    ctx.arc(p.x, p.y, isStartOrFinish ? 13 : 10, 0, Math.PI * 2);
    ctx.fillStyle = isStartOrFinish ? "#e11d48" : "#10b981";
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = "#ffffff";
    ctx.stroke();

    if (idx === totalCheckpoints - 1 && totalCheckpoints > 1) return;

    const rawName =
      cp.friendName === "Guía" || cp.friendName === "Guia"
        ? "Jaime"
        : (cp.friendName ?? `P${idx + 1}`);
    const lastFriend =
      session.checkpoints[totalCheckpoints - 1]?.friendName ?? "Meta";

    const label =
      idx === 0 && totalCheckpoints > 1
        ? `${rawName} · ${lastFriend}`
        : rawName;

    const dx = p.x - centerProj.x;
    const dy = p.y - centerProj.y;
    const len = Math.hypot(dx, dy) || 1;
    const offset = idx === 0 ? 34 : 28;

    ctx.save();
    ctx.font = "800 20px system-ui, sans-serif";
    ctx.fillStyle = "#ffffff";
    ctx.shadowColor = "rgba(0, 0, 0, 0.85)";
    ctx.shadowBlur = 8;
    ctx.textAlign =
      Math.abs(dx / len) < 0.25 ? "center" : dx > 0 ? "left" : "right";
    ctx.fillText(label, p.x + (dx / len) * offset, p.y + (dy / len) * offset + 6);
    ctx.restore();
  });

  // Subtle corner badge inside the map card
  ctx.fillStyle = "rgba(15, 23, 42, 0.8)";
  drawRoundedRect(ctx, cardX + 24, cardY + 24, 240, 42, 21);
  ctx.fill();
  ctx.fillStyle = "#fda4af";
  ctx.font = "800 17px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("MADRID · EL RETIRO", cardX + 144, cardY + 51);

  ctx.restore();

  // 4. Metrics bar (Strava style)
  const metricsY = 1042;
  drawRoundedRect(ctx, 72, metricsY, width - 144, 168, 32);
  ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(253, 164, 175, 0.28)";
  ctx.stroke();

  const metrics = [
    {
      label: "TIEMPO",
      value: formatDuration(session.totalDurationSeconds),
      color: "#ffffff",
    },
    {
      label: "DISTANCIA",
      value: `${session.totalDistanceKm.toFixed(2).replace(".", ",")} km`,
      color: "#fda4af",
    },
    {
      label: "RITMO",
      value: formatPace(session.totalDurationSeconds, session.totalDistanceKm),
      color: "#ffffff",
    },
  ];

  const colW = (width - 144) / 3;
  metrics.forEach((metric, idx) => {
    const cx = 72 + colW * idx + colW / 2;
    ctx.textAlign = "center";
    ctx.fillStyle = "#cbd5e1";
    ctx.font = "700 21px system-ui, sans-serif";
    ctx.fillText(metric.label, cx, metricsY + 56);

    ctx.fillStyle = metric.color;
    ctx.font = "800 44px ui-monospace, monospace";
    ctx.fillText(metric.value, cx, metricsY + 120);
  });

  // 5. Selfie Polaroid Collage (4x2 grid)
  const selfiesToShow = session.selfies.slice(0, 8);
  const gridTop = 1264;

  if (selfiesToShow.length > 0) {
    ctx.textAlign = "center";
    ctx.fillStyle = "#fda4af";
    ctx.font = "700 24px system-ui, sans-serif";
    ctx.fillText(
      "LA BOLA DE NIEVE · RECUERDOS DEL RECORRIDO",
      width / 2,
      gridTop,
    );

    const cols = 4;
    const gap = 22;
    const padX = 72;
    const cardW = (width - padX * 2 - gap * (cols - 1)) / cols;
    const cardH = cardW + 46;

    const loaded = await Promise.all(
      selfiesToShow.map(async (s) => {
        const img = await loadImage(s.photoData);
        const cp = session.checkpoints.find((c) => c.id === s.checkpointId);
        const rawLabel = s.friendName ?? cp?.friendName ?? "Equipo";
        return {
          img,
          label:
            rawLabel === "Guía" || rawLabel === "Guia" ? "Jaime" : rawLabel,
        };
      }),
    );

    loaded.forEach((item, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = padX + col * (cardW + gap);
      const y = gridTop + 34 + row * (cardH + gap);

      ctx.save();
      const tilt = (idx % 2 === 0 ? -1 : 1) * 0.022;
      ctx.translate(x + cardW / 2, y + cardH / 2);
      ctx.rotate(tilt);

      ctx.shadowColor = "rgba(0, 0, 0, 0.45)";
      ctx.shadowBlur = 16;
      drawRoundedRect(ctx, -cardW / 2, -cardH / 2, cardW, cardH, 16);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.shadowBlur = 0;

      if (item.img) {
        ctx.save();
        drawRoundedRect(
          ctx,
          -cardW / 2 + 8,
          -cardH / 2 + 8,
          cardW - 16,
          cardW - 16,
          10,
        );
        ctx.clip();

        const side = Math.min(item.img.width, item.img.height);
        const sx = (item.img.width - side) / 2;
        const sy = (item.img.height - side) / 2;
        ctx.drawImage(
          item.img,
          sx,
          sy,
          side,
          side,
          -cardW / 2 + 8,
          -cardH / 2 + 8,
          cardW - 16,
          cardW - 16,
        );
        ctx.restore();
      }

      ctx.fillStyle = "#0f172a";
      ctx.font = "800 22px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(item.label, 0, cardH / 2 - 14);
      ctx.restore();
    });
  }

  // Footer signature
  ctx.fillStyle = "rgba(255, 255, 255, 0.5)";
  ctx.font = "600 22px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(
    "Hecho con cariño para Fernando & Karla ❤️",
    width / 2,
    height - 46,
  );

  const dataUrl = canvas.toDataURL("image/png");
  const anchor = document.createElement("a");
  anchor.href = dataUrl;
  anchor.download = `poster-fernando-karla-${session.id.slice(0, 8)}.png`;
  anchor.click();

  return { ok: true };
}
