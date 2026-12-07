import type { SavedRaceSession } from "@/types/marathon";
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

/**
 * Generates a downloadable vertical 4:5 (.webm) SHEKOS RACE keepsake video
 * styled after the physical cream/teal/charcoal bib with the symmetrical heart
 * drawing itself step-by-step, live timer, and Polaroid selfie popups.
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

  const selfieMap = new Map<
    string,
    { img: HTMLImageElement; label: string }
  >();
  for (const selfie of session.selfies) {
    const img = await loadImage(selfie.photoData);
    if (img) {
      const cp = session.checkpoints.find((c) => c.id === selfie.checkpointId);
      const rawLabel = selfie.friendName ?? cp?.friendName ?? "Equipo";
      selfieMap.set(selfie.checkpointId, {
        img,
        label: rawLabel === "Guía" || rawLabel === "Guia" ? "Jaime" : rawLabel,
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
  const heartPoints = generateParametricHeart(heartCx, heartCy, 14.8, 240);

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

  const totalFrames = 300;
  const animFrames = 240;

  for (let frame = 0; frame <= totalFrames; frame++) {
    const progress = Math.min(1, frame / animFrames);
    onProgress?.(Math.round((frame / totalFrames) * 100));

    // Cream paper bib background
    ctx.fillStyle = "#f6f4ee";
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = "#18181b";
    ctx.lineWidth = 6;
    ctx.strokeRect(18, 18, width - 36, height - 36);

    ctx.strokeStyle = "#2ca6a4";
    ctx.lineWidth = 4;
    ctx.strokeRect(32, 32, width - 64, height - 64);

    // Header
    ctx.fillStyle = "#18181b";
    ctx.font = "800 22px Georgia, serif";
    ctx.textAlign = "left";
    ctx.fillText("07 DIC", 54, 88);

    ctx.textAlign = "center";
    ctx.fillStyle = "#2ca6a4";
    ctx.font = "italic 900 52px system-ui, sans-serif";
    ctx.fillText("SHEKOS RACE", width / 2 + 28, 96);

    ctx.strokeStyle = "#2ca6a4";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(50, 120);
    ctx.lineTo(width - 50, 120);
    ctx.stroke();

    // Subtle dashed guide heart
    ctx.save();
    ctx.beginPath();
    ctx.setLineDash([7, 9]);
    ctx.strokeStyle = "rgba(44, 166, 164, 0.35)";
    ctx.lineWidth = 3.5;
    heartPoints.forEach((p, idx) => {
      if (idx === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.stroke();
    ctx.restore();

    if (progress >= 0.99) {
      ctx.save();
      ctx.beginPath();
      heartPoints.forEach((p, idx) => {
        if (idx === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.closePath();
      ctx.fillStyle = "rgba(225, 29, 72, 0.1)";
      ctx.fill();
      ctx.restore();
    }

    // Animated crimson heart stroke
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
    ctx.strokeStyle = "rgba(225, 29, 72, 0.28)";
    ctx.lineWidth = 20;
    ctx.stroke();

    ctx.strokeStyle = "#e11d48";
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.restore();

    // Checkpoints & friend names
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
      ctx.fillStyle = reached ? "#2ca6a4" : "#a1a1aa";
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#ffffff";
      ctx.stroke();

      const rawName =
        cp.friendName === "Guía" || cp.friendName === "Guia"
          ? "Jaime"
          : cp.friendName;

      if (reached && (idx === 0 || idx < totalCp - 1) && rawName) {
        const lastCp = session.checkpoints[totalCp - 1];
        const lastRawName =
          lastCp?.friendName === "Guía" || lastCp?.friendName === "Guia"
            ? "Jaime"
            : lastCp?.friendName;
        const finishReached = totalCp > 1 && progress >= 1;
        const label =
          idx === 0 && finishReached && lastRawName
            ? `${rawName} · ${lastRawName}`
            : rawName;

        ctx.save();
        ctx.font = "800 13px system-ui, sans-serif";
        ctx.fillStyle = "#18181b";
        ctx.textAlign =
          Math.abs(nx) < 0.25 ? "center" : nx > 0 ? "left" : "right";
        ctx.fillText(label, point.x + nx * 24, point.y + ny * 24 + 4);
        ctx.restore();
      }

      if (reached && selfieMap.has(cp.id)) {
        latestSelfie = selfieMap.get(cp.id) ?? null;
      }
    });

    // Moving runner pin
    const currentPt = heartPoints[activeCount];
    ctx.beginPath();
    ctx.arc(currentPt.x, currentPt.y, 12, 0, Math.PI * 2);
    ctx.fillStyle = "#18181b";
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#ffffff";
    ctx.stroke();

    // Tilted Polaroid selfie popup
    if (latestSelfie) {
      const cardW = 176;
      const cardH = 212;
      const cardX = width - cardW - 44;
      const cardY = height - cardH - 146;

      ctx.save();
      ctx.translate(cardX + cardW / 2, cardY + cardH / 2);
      ctx.rotate(0.03);
      ctx.shadowColor = "rgba(24,24,27,0.22)";
      ctx.shadowBlur = 14;
      drawRoundedRect(ctx, -cardW / 2, -cardH / 2, cardW, cardH, 12);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#18181b";
      ctx.stroke();

      const s = latestSelfie as { img: HTMLImageElement; label: string };
      ctx.save();
      drawRoundedRect(
        ctx,
        -cardW / 2 + 8,
        -cardH / 2 + 8,
        cardW - 16,
        cardW - 16,
        6,
      );
      ctx.clip();
      const side = Math.min(s.img.width, s.img.height);
      ctx.drawImage(
        s.img,
        (s.img.width - side) / 2,
        (s.img.height - side) / 2,
        side,
        side,
        -cardW / 2 + 8,
        -cardH / 2 + 8,
        cardW - 16,
        cardW - 16,
      );
      ctx.restore();

      ctx.fillStyle = "#18181b";
      ctx.font = "800 14px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(s.label, 0, cardH / 2 - 12);
      ctx.restore();
    }

    // Bottom bib footer bar with live timer + checkered flags + FER Y KARLA
    const footerY = height - 130;
    ctx.strokeStyle = "#2ca6a4";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(32, footerY);
    ctx.lineTo(width - 32, footerY);
    ctx.stroke();

    const elapsedSec = Math.round(progress * session.totalDurationSeconds);
    const currentKm = (progress * session.totalDistanceKm)
      .toFixed(2)
      .replace(".", ",");

    ctx.fillStyle = "#18181b";
    ctx.font = "900 24px ui-monospace, monospace";
    ctx.textAlign = "left";
    ctx.fillText(formatSeconds(elapsedSec), 54, footerY + 38);

    ctx.textAlign = "right";
    ctx.fillStyle = "#2ca6a4";
    ctx.fillText(`${currentKm} km`, width - 54, footerY + 38);

    drawCheckeredStrip(ctx, 54, footerY + 58, 10, 2, 9);
    drawCheckeredStrip(ctx, width - 54 - 90, footerY + 58, 10, 2, 9);

    ctx.textAlign = "center";
    ctx.fillStyle = "#18181b";
    ctx.font = "700 20px Georgia, serif";
    ctx.fillText("FER Y KARLA · 20 FEBRERO 2027", width / 2, footerY + 73);

    await new Promise((resolve) => setTimeout(resolve, 33));
  }

  recorder.stop();
  const blob = await recordingDone;

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `shekos-race-replay-${session.id.slice(0, 8)}.webm`;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);

  return { ok: true };
}
