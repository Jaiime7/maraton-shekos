import { buildSmoothHeartRoute, getRouteBounds } from "@/features/map";
import type { Coordinates, SavedRaceSession } from "@/types/marathon";
import { generateParametricHeart, sampleHeartPointAtRatio } from "./heartArt";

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

function drawCheckeredStrip(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  cols: number,
  rows: number,
  cell: number,
) {
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? "#18181b" : "#f6f4ee";
      ctx.fillRect(x + c * cell, y + r * cell, cell, cell);
    }
  }
}

const RETIRO_PARK_POLYGON: Coordinates[] = [
  { lat: 40.4199, lng: -3.6888 },
  { lat: 40.4215, lng: -3.6801 },
  { lat: 40.4171, lng: -3.6786 },
  { lat: 40.4109, lng: -3.6766 },
  { lat: 40.4086, lng: -3.6776 },
  { lat: 40.4092, lng: -3.6882 },
];

const ESTANQUE_GRANDE_POLYGON: Coordinates[] = [
  { lat: 40.4184, lng: -3.6848 },
  { lat: 40.4186, lng: -3.6833 },
  { lat: 40.4160, lng: -3.6828 },
  { lat: 40.4158, lng: -3.6843 },
];

const CRISTAL_POND_CENTER: Coordinates = { lat: 40.4136, lng: -3.6815 };

/**
 * Generates a 1080x1920 (9:16) SHEKOS RACE poster matching the physical race bib:
 * cream paper, double charcoal + teal frame, subtle Parque del Retiro map + real route
 * underlay, bold symmetrical heart silhouette with friend names, Strava metrics,
 * Polaroid selfie collage, and checkered FER Y KARLA · 20 FEBRERO 2027 footer.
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

  // 1. Warm cream paper background (matching physical bib)
  ctx.fillStyle = "#f6f4ee";
  ctx.fillRect(0, 0, width, height);

  // Outer charcoal bib border + inner teal bib border
  ctx.strokeStyle = "#18181b";
  ctx.lineWidth = 8;
  ctx.strokeRect(28, 28, width - 56, height - 56);

  ctx.strokeStyle = "#2ca6a4";
  ctx.lineWidth = 6;
  ctx.strokeRect(48, 48, width - 96, height - 96);

  // 2. Top bib header: 07 DIC + SHEKOS RACE
  ctx.fillStyle = "#18181b";
  ctx.font = "800 32px Georgia, serif";
  ctx.textAlign = "left";
  ctx.fillText("07", 86, 122);
  ctx.fillText("DIC", 82, 158);

  ctx.textAlign = "center";
  ctx.fillStyle = "#2ca6a4";
  ctx.font = "italic 900 84px system-ui, sans-serif";
  ctx.fillText("SHEKOS RACE", width / 2 + 24, 154);

  // Teal divider line under header
  ctx.strokeStyle = "#2ca6a4";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(74, 186);
  ctx.lineTo(width - 74, 186);
  ctx.stroke();

  // 3. Center Map + Heart Card
  const cardX = 76;
  const cardY = 216;
  const cardW = width - 152;
  const cardH = 740;

  ctx.save();
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 28);
  ctx.fillStyle = "#efece3";
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#2ca6a4";
  ctx.stroke();
  ctx.clip();

  // Subtle Parque del Retiro editorial map backdrop
  const smoothRoute = buildSmoothHeartRoute(session.checkpoints).path;
  const realRoutePoints: Coordinates[] =
    session.trackPoints.length >= 8
      ? session.trackPoints.map((pt) => ({ lat: pt.lat, lng: pt.lng }))
      : smoothRoute;

  const allGeo = [...RETIRO_PARK_POLYGON, ...realRoutePoints];
  const bounds = getRouteBounds(allGeo);
  const cosLat = Math.cos(((bounds.north + bounds.south) / 2) * (Math.PI / 180));
  const geoW = Math.max(0.001, (bounds.east - bounds.west) * cosLat);
  const geoH = Math.max(0.001, bounds.north - bounds.south);

  const mapPad = 56;
  const scale = Math.min(
    (cardW - mapPad * 2) / geoW,
    (cardH - mapPad * 2) / geoH,
  );
  const originX = cardX + (cardW - geoW * scale) / 2;
  const originY = cardY + (cardH - geoH * scale) / 2;

  const project = (pt: Coordinates) => ({
    x: originX + (pt.lng - bounds.west) * cosLat * scale,
    y: originY + (bounds.north - pt.lat) * scale,
  });

  // Subtle street grid
  ctx.strokeStyle = "rgba(24, 24, 27, 0.06)";
  ctx.lineWidth = 1.5;
  for (let gx = cardX + 50; gx < cardX + cardW; gx += 65) {
    ctx.beginPath();
    ctx.moveTo(gx, cardY);
    ctx.lineTo(gx, cardY + cardH);
    ctx.stroke();
  }
  for (let gy = cardY + 50; gy < cardY + cardH; gy += 65) {
    ctx.beginPath();
    ctx.moveTo(cardX, gy);
    ctx.lineTo(cardX + cardW, gy);
    ctx.stroke();
  }

  // Retiro Park soft sage silhouette
  ctx.beginPath();
  RETIRO_PARK_POLYGON.forEach((pt, idx) => {
    const p = project(pt);
    if (idx === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  ctx.closePath();
  ctx.fillStyle = "rgba(44, 166, 164, 0.14)";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(44, 166, 164, 0.35)";
  ctx.stroke();

  // Estanque Grande & Palacio de Cristal pond
  ctx.beginPath();
  ESTANQUE_GRANDE_POLYGON.forEach((pt, idx) => {
    const p = project(pt);
    if (idx === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  ctx.closePath();
  ctx.fillStyle = "rgba(56, 189, 248, 0.28)";
  ctx.fill();

  const cristalP = project(CRISTAL_POND_CENTER);
  ctx.beginPath();
  ctx.ellipse(cristalP.x, cristalP.y, 16, 11, -0.3, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(56, 189, 248, 0.28)";
  ctx.fill();

  // Subtle street names
  ctx.fillStyle = "rgba(24, 24, 27, 0.38)";
  ctx.font = "700 16px system-ui, sans-serif";
  ctx.textAlign = "center";
  const northLabel = project({ lat: 40.4216, lng: -3.6845 });
  ctx.fillText("C. DE ALCALÁ", northLabel.x, northLabel.y - 12);

  // Subtle dashed underlay of the real GPS route over El Retiro
  if (realRoutePoints.length >= 2) {
    ctx.save();
    ctx.beginPath();
    ctx.setLineDash([8, 8]);
    realRoutePoints.forEach((pt, idx) => {
      const p = project(pt);
      if (idx === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.strokeStyle = "rgba(44, 166, 164, 0.55)";
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.restore();
  }

  // Hero symmetrical HEART silhouette prominently drawn over the Retiro map!
  const heartCx = width / 2;
  const heartCy = cardY + cardH / 2 + 12;
  const heartPoints = generateParametricHeart(heartCx, heartCy, 19.5, 240);

  ctx.save();
  ctx.beginPath();
  heartPoints.forEach((p, idx) => {
    if (idx === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  ctx.closePath();
  ctx.fillStyle = "rgba(225, 29, 72, 0.08)";
  ctx.fill();

  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = "rgba(225, 29, 72, 0.26)";
  ctx.lineWidth = 26;
  ctx.stroke();

  ctx.strokeStyle = "#e11d48";
  ctx.lineWidth = 10;
  ctx.stroke();
  ctx.restore();

  // Friend pins & names around the heart
  const totalCheckpoints = session.checkpoints.length;
  session.checkpoints.forEach((cp, idx) => {
    const ratio = totalCheckpoints > 1 ? idx / (totalCheckpoints - 1) : 0;
    const { point, nx, ny } = sampleHeartPointAtRatio(
      heartPoints,
      ratio,
      heartCx,
      heartCy,
    );
    const isStartOrFinish = idx === 0 || idx === totalCheckpoints - 1;

    ctx.beginPath();
    ctx.arc(point.x, point.y, isStartOrFinish ? 13 : 10, 0, Math.PI * 2);
    ctx.fillStyle = isStartOrFinish ? "#18181b" : "#2ca6a4";
    ctx.fill();
    ctx.lineWidth = 4;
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

    const offset = idx === 0 ? 36 : 34;
    ctx.save();
    ctx.font = "800 20px system-ui, sans-serif";
    ctx.fillStyle = "#18181b";
    ctx.textAlign =
      Math.abs(nx) < 0.25 ? "center" : nx > 0 ? "left" : "right";
    ctx.fillText(label, point.x + nx * offset, point.y + ny * offset + 7);
    ctx.restore();
  });

  // Corner map tag
  ctx.fillStyle = "#18181b";
  drawRoundedRect(ctx, cardX + 22, cardY + 22, 232, 40, 20);
  ctx.fill();
  ctx.fillStyle = "#f6f4ee";
  ctx.font = "800 16px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("EL RETIRO · MADRID", cardX + 138, cardY + 48);

  ctx.restore();

  // 4. Metrics bar (Bib charcoal + teal style)
  const metricsY = 988;
  drawRoundedRect(ctx, 76, metricsY, width - 152, 158, 22);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#18181b";
  ctx.stroke();

  const metrics = [
    {
      label: "TIEMPO",
      value: formatDuration(session.totalDurationSeconds),
      color: "#18181b",
    },
    {
      label: "DISTANCIA",
      value: `${session.totalDistanceKm.toFixed(2).replace(".", ",")} km`,
      color: "#2ca6a4",
    },
    {
      label: "RITMO",
      value: formatPace(session.totalDurationSeconds, session.totalDistanceKm),
      color: "#18181b",
    },
  ];

  const colW = (width - 152) / 3;
  metrics.forEach((metric, idx) => {
    const cx = 76 + colW * idx + colW / 2;
    ctx.textAlign = "center";
    ctx.fillStyle = "#52525b";
    ctx.font = "800 20px system-ui, sans-serif";
    ctx.fillText(metric.label, cx, metricsY + 52);

    ctx.fillStyle = metric.color;
    ctx.font = "900 44px ui-monospace, monospace";
    ctx.fillText(metric.value, cx, metricsY + 114);
  });

  // 5. Selfie Polaroid Collage (4x2 grid)
  const selfiesToShow = session.selfies.slice(0, 8);
  const gridTop = 1196;

  if (selfiesToShow.length > 0) {
    ctx.textAlign = "center";
    ctx.fillStyle = "#2ca6a4";
    ctx.font = "800 22px system-ui, sans-serif";
    ctx.fillText("RECUERDOS DEL RECORRIDO", width / 2, gridTop);

    const cols = 4;
    const gap = 20;
    const padX = 76;
    const photoCardW = (width - padX * 2 - gap * (cols - 1)) / cols;
    const photoCardH = photoCardW + 44;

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
      const x = padX + col * (photoCardW + gap);
      const y = gridTop + 28 + row * (photoCardH + gap);

      ctx.save();
      const tilt = (idx % 2 === 0 ? -1 : 1) * 0.018;
      ctx.translate(x + photoCardW / 2, y + photoCardH / 2);
      ctx.rotate(tilt);

      ctx.shadowColor = "rgba(24, 24, 27, 0.18)";
      ctx.shadowBlur = 12;
      drawRoundedRect(
        ctx,
        -photoCardW / 2,
        -photoCardH / 2,
        photoCardW,
        photoCardH,
        14,
      );
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#18181b";
      ctx.stroke();

      if (item.img) {
        ctx.save();
        drawRoundedRect(
          ctx,
          -photoCardW / 2 + 8,
          -photoCardH / 2 + 8,
          photoCardW - 16,
          photoCardW - 16,
          8,
        );
        ctx.clip();

        const side = Math.min(item.img.width, item.img.height);
        ctx.drawImage(
          item.img,
          (item.img.width - side) / 2,
          (item.img.height - side) / 2,
          side,
          side,
          -photoCardW / 2 + 8,
          -photoCardH / 2 + 8,
          photoCardW - 16,
          photoCardW - 16,
        );
        ctx.restore();
      }

      ctx.fillStyle = "#18181b";
      ctx.font = "800 20px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(item.label, 0, photoCardH / 2 - 13);
      ctx.restore();
    });
  }

  // 6. Official Physical Bib Footer: Checkered strips + FER Y KARLA · 20 FEBRERO 2027
  const footerLineY = height - 186;
  ctx.strokeStyle = "#2ca6a4";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(48, footerLineY);
  ctx.lineTo(width - 48, footerLineY);
  ctx.stroke();

  drawCheckeredStrip(ctx, 84, footerLineY + 46, 12, 3, 12);
  drawCheckeredStrip(ctx, width - 84 - 144, footerLineY + 46, 12, 3, 12);

  ctx.textAlign = "center";
  ctx.fillStyle = "#18181b";
  ctx.font = "700 36px Georgia, serif";
  ctx.fillText("FER Y KARLA", width / 2, footerLineY + 58);

  ctx.fillStyle = "#27272a";
  ctx.font = "600 26px Georgia, serif";
  ctx.fillText("20 FEBRERO 2027", width / 2, footerLineY + 102);

  const dataUrl = canvas.toDataURL("image/png");
  const anchor = document.createElement("a");
  anchor.href = dataUrl;
  anchor.download = `shekos-race-poster-${session.id.slice(0, 8)}.png`;
  anchor.click();

  return { ok: true };
}
