import { buildSmoothHeartRoute, getRouteBounds } from "@/features/map";
import type { Coordinates, SavedRaceSession } from "@/types/marathon";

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

/**
 * Generates a high-resolution 1080x1920 (9:16 Stories) Strava-style PNG poster
 * with the glowing heart route, race metrics, and a collage of all checkpoint selfies.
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

  // 1. Background gradient
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, "#090d16");
  bg.addColorStop(0.5, "#191124");
  bg.addColorStop(1, "#0f172a");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Ambient rose glow behind heart
  const glow = ctx.createRadialGradient(
    width / 2,
    680,
    40,
    width / 2,
    680,
    480,
  );
  glow.addColorStop(0, "rgba(225, 29, 72, 0.28)");
  glow.addColorStop(1, "rgba(225, 29, 72, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 200, width, 960);

  // 2. Header
  ctx.textAlign = "center";
  ctx.fillStyle = "#fda4af";
  ctx.font = "700 28px system-ui, sans-serif";
  ctx.fillText("MARATÓN SORPRESA · PARQUE DEL RETIRO", width / 2, 115);

  ctx.fillStyle = "#ffffff";
  ctx.font = "800 68px system-ui, sans-serif";
  ctx.fillText("Fernando & Karla", width / 2, 198);

  ctx.fillStyle = "#94a3b8";
  ctx.font = "600 26px system-ui, sans-serif";
  ctx.fillText(session.name, width / 2, 248);

  // 3. Glowing Heart Route
  const smoothRoute = buildSmoothHeartRoute(session.checkpoints).path;
  const routePoints: Coordinates[] =
    session.trackPoints.length >= 8
      ? session.trackPoints.map((pt) => ({ lat: pt.lat, lng: pt.lng }))
      : smoothRoute;

  if (routePoints.length >= 2) {
    const bounds = getRouteBounds(routePoints);
    const latSpan = Math.max(0.0008, bounds.north - bounds.south);
    const lngSpan = Math.max(0.0008, bounds.east - bounds.west);

    const mapBox = { x: 140, y: 310, w: width - 280, h: 660 };
    const project = (pt: Coordinates) => {
      const nx = (pt.lng - bounds.west) / lngSpan;
      const ny = 1 - (pt.lat - bounds.south) / latSpan;
      return {
        x: mapBox.x + nx * mapBox.w,
        y: mapBox.y + ny * mapBox.h,
      };
    };

    ctx.save();
    ctx.beginPath();
    routePoints.forEach((pt, idx) => {
      const p = project(pt);
      if (idx === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    // Outer neon glow
    ctx.strokeStyle = "rgba(244, 63, 94, 0.35)";
    ctx.lineWidth = 28;
    ctx.stroke();

    // Crisp heart core
    ctx.strokeStyle = "#f43f5e";
    ctx.lineWidth = 12;
    ctx.stroke();
    ctx.restore();

    // Checkpoint markers
    for (const cp of session.checkpoints) {
      const p = project(cp.coordinates);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 12, 0, Math.PI * 2);
      ctx.fillStyle = cp.type === "finish" ? "#e11d48" : "#10b981";
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = "#ffffff";
      ctx.stroke();
    }
  }

  // 4. Metrics bar (Strava style)
  const metricsY = 1035;
  drawRoundedRect(ctx, 72, metricsY, width - 144, 170, 32);
  ctx.fillStyle = "rgba(255, 255, 255, 0.07)";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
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
    ctx.fillStyle = "#94a3b8";
    ctx.font = "700 22px system-ui, sans-serif";
    ctx.fillText(metric.label, cx, metricsY + 58);

    ctx.fillStyle = metric.color;
    ctx.font = "800 44px ui-monospace, monospace";
    ctx.fillText(metric.value, cx, metricsY + 122);
  });

  // 5. Selfie Collage (4x2 grid)
  const selfiesToShow = session.selfies.slice(0, 8);
  const gridTop = 1255;

  if (selfiesToShow.length > 0) {
    ctx.fillStyle = "#fda4af";
    ctx.font = "700 24px system-ui, sans-serif";
    ctx.fillText("LA BOLA DE NIEVE · RECUERDOS DEL RECORRIDO", width / 2, gridTop);

    const cols = 4;
    const gap = 22;
    const padX = 72;
    const cardW = (width - padX * 2 - gap * (cols - 1)) / cols;
    const cardH = cardW + 44;

    const loaded = await Promise.all(
      selfiesToShow.map(async (s) => {
        const img = await loadImage(s.photoData);
        const cp = session.checkpoints.find((c) => c.id === s.checkpointId);
        return {
          img,
          label: s.friendName ?? cp?.friendName ?? "Equipo",
        };
      }),
    );

    loaded.forEach((item, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = padX + col * (cardW + gap);
      const y = gridTop + 34 + row * (cardH + gap);

      // Polaroid card background
      drawRoundedRect(ctx, x, y, cardW, cardH, 18);
      ctx.fillStyle = "#ffffff";
      ctx.fill();

      if (item.img) {
        ctx.save();
        drawRoundedRect(ctx, x + 8, y + 8, cardW - 16, cardW - 16, 12);
        ctx.clip();

        // Center-crop square
        const side = Math.min(item.img.width, item.img.height);
        const sx = (item.img.width - side) / 2;
        const sy = (item.img.height - side) / 2;
        ctx.drawImage(
          item.img,
          sx,
          sy,
          side,
          side,
          x + 8,
          y + 8,
          cardW - 16,
          cardW - 16,
        );
        ctx.restore();
      }

      ctx.fillStyle = "#0f172a";
      ctx.font = "800 22px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(item.label, x + cardW / 2, y + cardH - 13);
    });
  }

  // Footer signature
  ctx.fillStyle = "rgba(255, 255, 255, 0.45)";
  ctx.font = "600 22px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("Hecho con cariño para Fernando & Karla ❤️", width / 2, height - 48);

  const dataUrl = canvas.toDataURL("image/png");
  const anchor = document.createElement("a");
  anchor.href = dataUrl;
  anchor.download = `poster-fernando-karla-${session.id.slice(0, 8)}.png`;
  anchor.click();

  return { ok: true };
}
