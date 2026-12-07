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

function formatSeconds(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (v: number) => String(v).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`;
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
 * Generates a downloadable vertical 4:5 (.webm) keepsake video with a lush,
 * symmetrical neon heart drawing itself step-by-step, twinkling bokeh,
 * live timer, moving snowball, and tilted Polaroid selfie popups.
 */
export async function exportSessionReplayVideo(
  session: SavedRaceSession,
  onProgress?: (percent: number) => void,
): Promise<{ ok: boolean; error?: string }> {
  if (
    typeof window === "undefined" ||
    typeof MediaRecorder === "undefined"
  ) {
    return {
      ok: false,
      error: "Tu navegador no soporta grabación de vídeo (MediaRecorder).",
    };
  }

  // Preload selfie images
  const selfieMap = new Map<
    string,
    { img: HTMLImageElement; label: string }
  >();
  for (const selfie of session.selfies) {
    const img = await loadImage(selfie.photoData);
    if (img) {
      const cp = session.checkpoints.find((c) => c.id === selfie.checkpointId);
      selfieMap.set(selfie.checkpointId, {
        img,
        label: selfie.friendName ?? cp?.friendName ?? cp?.title ?? "Selfie",
      });
    }
  }

  const width = 720;
  const height = 900;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return { ok: false, error: "No se pudo inicializar el lienzo de vídeo." };
  }

  const heartCx = width / 2;
  const heartCy = 445;
  const heartPoints = generateParametricHeart(heartCx, heartCy, 15.2, 240);

  const mimeCandidates = [
    "video/webm;codecs=vp9",
    "video/webm;codecs=vp8",
    "video/webm",
    "video/mp4",
  ];
  const mimeType =
    mimeCandidates.find((type) => MediaRecorder.isTypeSupported(type)) ?? "";

  const stream = canvas.captureStream(30);
  const recorder = mimeType
    ? new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 3_500_000 })
    : new MediaRecorder(stream);

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (event) => {
    if (event.data.size > 0) chunks.push(event.data);
  };

  const recordingDone = new Promise<Blob>((resolve) => {
    recorder.onstop = () => {
      resolve(new Blob(chunks, { type: mimeType || "video/webm" }));
    };
  });

  recorder.start();

  const totalFrames = 300; // 10s @ 30fps (8s animation + 2s finale hold)
  const animFrames = 240;

  for (let frame = 0; frame <= totalFrames; frame++) {
    const progress = Math.min(1, frame / animFrames);
    const phase = frame / 30;
    onProgress?.(Math.round((frame / totalFrames) * 100));

    // Romantic velvet background
    const bg = ctx.createLinearGradient(0, 0, width, height);
    bg.addColorStop(0, "#0b0714");
    bg.addColorStop(0.5, "#1f0d24");
    bg.addColorStop(1, "#0d1224");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    drawRomanticSparkles(ctx, width, height, phase);

    // Pulsing ambient rose glow behind heart
    const pulse = 1 + 0.06 * Math.sin(phase * 4);
    const glow = ctx.createRadialGradient(
      heartCx,
      heartCy,
      20,
      heartCx,
      heartCy,
      320 * pulse,
    );
    glow.addColorStop(0, `rgba(244, 63, 94, ${0.18 + progress * 0.22})`);
    glow.addColorStop(1, "rgba(244, 63, 94, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 120, width, 640);

    // Header
    ctx.textAlign = "center";
    ctx.fillStyle = "#fda4af";
    ctx.font = "700 17px system-ui, sans-serif";
    ctx.fillText("MARATÓN SORPRESA · PARQUE DEL RETIRO", width / 2, 54);

    ctx.fillStyle = "#ffffff";
    ctx.font = "800 38px system-ui, sans-serif";
    ctx.fillText("Fernando & Karla", width / 2, 102);

    ctx.fillStyle = "#cbd5e1";
    ctx.font = "600 16px system-ui, sans-serif";
    ctx.fillText(session.name, width / 2, 134);

    // Subtle dashed guide heart
    ctx.save();
    ctx.beginPath();
    ctx.setLineDash([7, 9]);
    ctx.strokeStyle = "rgba(253, 164, 175, 0.2)";
    ctx.lineWidth = 3.5;
    heartPoints.forEach((p, idx) => {
      if (idx === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.stroke();
    ctx.restore();

    // Soft rose fill when heart closes
    if (progress >= 0.99) {
      ctx.save();
      ctx.beginPath();
      heartPoints.forEach((p, idx) => {
        if (idx === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.closePath();
      ctx.fillStyle = "rgba(244, 63, 94, 0.14)";
      ctx.fill();
      ctx.restore();
    }

    // Animated glowing heart stroke
    const activeCount = Math.max(
      1,
      Math.floor(progress * (heartPoints.length - 1)),
    );
    ctx.save();
    ctx.beginPath();
    for (let i = 0; i <= activeCount; i++) {
      const p = heartPoints[i];
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    ctx.strokeStyle = "rgba(244, 63, 94, 0.36)";
    ctx.lineWidth = 22;
    ctx.stroke();

    const strokeGrad = ctx.createLinearGradient(
      heartCx - 240,
      heartCy - 200,
      heartCx + 240,
      heartCy + 200,
    );
    strokeGrad.addColorStop(0, "#fda4af");
    strokeGrad.addColorStop(0.5, "#f43f5e");
    strokeGrad.addColorStop(1, "#fb7185");
    ctx.strokeStyle = strokeGrad;
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.restore();

    // Checkpoint dots, friend names, & active selfie popup
    let latestSelfie: { img: HTMLImageElement; label: string } | null = null;
    const totalCp = session.checkpoints.length;
    session.checkpoints.forEach((cp, idx) => {
      const ratio = totalCp > 1 ? idx / (totalCp - 1) : 0;
      const reached = progress >= ratio;
      const { point, nx, ny } = sampleHeartPointAtRatio(
        heartPoints,
        ratio,
        heartCx,
        heartCy,
      );

      ctx.beginPath();
      ctx.arc(point.x, point.y, reached ? 8.5 : 5.5, 0, Math.PI * 2);
      ctx.fillStyle = reached ? "#10b981" : "#475569";
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#ffffff";
      ctx.stroke();

      if (reached && idx < totalCp - 1 && cp.friendName) {
        ctx.save();
        ctx.font = "700 13px system-ui, sans-serif";
        ctx.fillStyle = "rgba(255,255,255,0.9)";
        ctx.textAlign =
          Math.abs(nx) < 0.25 ? "center" : nx > 0 ? "left" : "right";
        ctx.fillText(cp.friendName, point.x + nx * 24, point.y + ny * 24 + 4);
        ctx.restore();
      }

      if (reached && selfieMap.has(cp.id)) {
        latestSelfie = selfieMap.get(cp.id) ?? null;
      }
    });

    // Moving snowball pin
    const currentPt = heartPoints[activeCount];
    ctx.beginPath();
    ctx.arc(currentPt.x, currentPt.y, 13, 0, Math.PI * 2);
    ctx.fillStyle = "#e11d48";
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#ffffff";
    ctx.stroke();

    // Tilted Polaroid card for latest reached selfie
    if (latestSelfie) {
      const cardW = 186;
      const cardH = 222;
      const cardX = width - cardW - 28;
      const cardY = height - cardH - 128;

      ctx.save();
      ctx.translate(cardX + cardW / 2, cardY + cardH / 2);
      ctx.rotate(0.035);
      ctx.shadowColor = "rgba(0,0,0,0.5)";
      ctx.shadowBlur = 20;
      drawRoundedRect(ctx, -cardW / 2, -cardH / 2, cardW, cardH, 14);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.shadowBlur = 0;

      const s = latestSelfie as { img: HTMLImageElement; label: string };
      ctx.save();
      drawRoundedRect(
        ctx,
        -cardW / 2 + 9,
        -cardH / 2 + 9,
        cardW - 18,
        cardW - 18,
        8,
      );
      ctx.clip();
      const side = Math.min(s.img.width, s.img.height);
      ctx.drawImage(
        s.img,
        (s.img.width - side) / 2,
        (s.img.height - side) / 2,
        side,
        side,
        -cardW / 2 + 9,
        -cardH / 2 + 9,
        cardW - 18,
        cardW - 18,
      );
      ctx.restore();

      ctx.fillStyle = "#0f172a";
      ctx.font = "800 15px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(s.label, 0, cardH / 2 - 14);
      ctx.restore();
    }

    // Bottom glass metrics bar
    drawRoundedRect(ctx, 36, height - 108, width - 72, 74, 22);
    ctx.fillStyle = "rgba(255,255,255,0.08)";
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "rgba(253,164,175,0.28)";
    ctx.stroke();

    const elapsedSec = Math.round(progress * session.totalDurationSeconds);
    const currentKm = (progress * session.totalDistanceKm)
      .toFixed(2)
      .replace(".", ",");

    ctx.fillStyle = "#ffffff";
    ctx.font = "800 28px ui-monospace, monospace";
    ctx.textAlign = "left";
    ctx.fillText(formatSeconds(elapsedSec), 64, height - 62);

    ctx.textAlign = "right";
    ctx.fillStyle = "#fda4af";
    ctx.fillText(`${currentKm} km`, width - 64, height - 62);

    await new Promise((resolve) => setTimeout(resolve, 33));
  }

  recorder.stop();
  const blob = await recordingDone;

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `maraton-fernando-karla-${session.id.slice(0, 8)}.webm`;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);

  return { ok: true };
}
