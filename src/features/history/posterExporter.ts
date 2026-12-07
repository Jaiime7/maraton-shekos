import type { SavedRaceSession } from "@/types/marathon";
import {
  drawRomanticSparkles,
  generateParametricHeart,
  sampleHeartPointAtRatio,
} from "./heartArt";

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
 * Generates a high-resolution 1080x1920 (9:16 Stories) romantic Strava-style
 * PNG poster with a balanced neon heart silhouette, friend names around the
 * curve, race metrics, and a Polaroid collage of all checkpoint selfies.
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

  // 1. Velvet midnight-to-plum romantic gradient background
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, "#0b0714");
  bg.addColorStop(0.48, "#1f0d24");
  bg.addColorStop(1, "#0d1224");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  drawRomanticSparkles(ctx, width, height, 0.8);

  // Ambient rose-gold radial glow behind heart
  const heartCx = width / 2;
  const heartCy = 635;
  const glow = ctx.createRadialGradient(
    heartCx,
    heartCy,
    30,
    heartCx,
    heartCy,
    460,
  );
  glow.addColorStop(0, "rgba(244, 63, 94, 0.34)");
  glow.addColorStop(0.55, "rgba(251, 113, 133, 0.12)");
  glow.addColorStop(1, "rgba(244, 63, 94, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 160, width, 960);

  // 2. Header
  ctx.textAlign = "center";
  ctx.fillStyle = "#fda4af";
  ctx.font = "700 24px system-ui, sans-serif";
  ctx.fillText("MARATÓN SORPRESA · PARQUE DEL RETIRO", width / 2, 110);

  ctx.fillStyle = "#ffffff";
  ctx.font = "800 72px system-ui, sans-serif";
  ctx.fillText("Fernando & Karla", width / 2, 194);

  ctx.fillStyle = "#cbd5e1";
  ctx.font = "600 25px system-ui, sans-serif";
  ctx.fillText(session.name, width / 2, 244);

  // 3. Balanced, lush romantic heart curve
  const heartPoints = generateParametricHeart(heartCx, heartCy, 21.5, 240);

  ctx.save();
  ctx.beginPath();
  heartPoints.forEach((p, idx) => {
    if (idx === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  ctx.closePath();

  // Soft glowing rose fill inside the heart
  const fillGrad = ctx.createRadialGradient(
    heartCx,
    heartCy - 30,
    20,
    heartCx,
    heartCy,
    360,
  );
  fillGrad.addColorStop(0, "rgba(251, 113, 133, 0.22)");
  fillGrad.addColorStop(1, "rgba(225, 29, 72, 0.06)");
  ctx.fillStyle = fillGrad;
  ctx.fill();

  // Outer neon bloom
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = "rgba(244, 63, 94, 0.38)";
  ctx.lineWidth = 34;
  ctx.stroke();

  // Mid rose-gold glow
  ctx.strokeStyle = "rgba(251, 113, 133, 0.65)";
  ctx.lineWidth = 18;
  ctx.stroke();

  // Crisp bright heart stroke
  const strokeGrad = ctx.createLinearGradient(
    heartCx - 320,
    heartCy - 260,
    heartCx + 320,
    heartCy + 260,
  );
  strokeGrad.addColorStop(0, "#fda4af");
  strokeGrad.addColorStop(0.45, "#f43f5e");
  strokeGrad.addColorStop(1, "#fb7185");
  ctx.strokeStyle = strokeGrad;
  ctx.lineWidth = 10;
  ctx.stroke();
  ctx.restore();

  // Subtle centerpiece monogram inside the heart
  ctx.save();
  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(255, 255, 255, 0.14)";
  ctx.font = "800 92px Georgia, serif";
  ctx.fillText("F & K", heartCx, heartCy + 26);
  ctx.restore();

  // Checkpoint nodes & friend names neatly arranged around the heart
  const totalCheckpoints = session.checkpoints.length;
  session.checkpoints.forEach((cp, idx) => {
    const ratio =
      totalCheckpoints > 1 ? idx / (totalCheckpoints - 1) : 0;
    const { point, nx, ny } = sampleHeartPointAtRatio(
      heartPoints,
      ratio,
      heartCx,
      heartCy,
    );

    const isStartOrFinish = idx === 0 || idx === totalCheckpoints - 1;

    ctx.beginPath();
    ctx.arc(point.x, point.y, isStartOrFinish ? 14 : 11, 0, Math.PI * 2);
    ctx.fillStyle = isStartOrFinish ? "#e11d48" : "#10b981";
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#ffffff";
    ctx.stroke();

    // Avoid overlapping label for idx=0 and idx=last (same bottom tip)
    if (idx === totalCheckpoints - 1 && totalCheckpoints > 1) return;

    const label =
      idx === 0 && totalCheckpoints > 1
        ? `${cp.friendName ?? "Salida"} · ${session.checkpoints[totalCheckpoints - 1].friendName ?? "Meta"}`
        : (cp.friendName ?? `P${idx + 1}`);

    const offset = idx === 0 ? 44 : 42;
    const lx = point.x + nx * offset;
    const ly = point.y + ny * offset;

    ctx.save();
    ctx.font = "700 22px system-ui, sans-serif";
    ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
    ctx.textAlign =
      Math.abs(nx) < 0.25 ? "center" : nx > 0 ? "left" : "right";
    ctx.fillText(label, lx, ly + 7);
    ctx.restore();
  });

  // 4. Metrics bar (Strava style)
  const metricsY = 1045;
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
  const gridTop = 1265;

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
