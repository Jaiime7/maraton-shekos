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

function formatSeconds(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (v: number) => String(v).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`;
}

/**
 * Generates a downloadable vertical 4:5 (.webm) keepsake video of the heart
 * drawing itself step-by-step with live timer, moving snowball, and checkpoint
 * selfies popping up along the route. 100% browser-native (Canvas + MediaRecorder).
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

  const smoothRoute = buildSmoothHeartRoute(session.checkpoints).path;
  const routePoints: Coordinates[] =
    session.trackPoints.length >= 8
      ? session.trackPoints.map((pt) => ({ lat: pt.lat, lng: pt.lng }))
      : smoothRoute;

  if (routePoints.length < 2) {
    return { ok: false, error: "No hay suficientes puntos para generar vídeo." };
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

  const bounds = getRouteBounds(routePoints);
  const latSpan = Math.max(0.0008, bounds.north - bounds.south);
  const lngSpan = Math.max(0.0008, bounds.east - bounds.west);

  const mapBox = { x: 64, y: 170, w: width - 128, h: 520 };
  const project = (pt: Coordinates) => {
    const nx = (pt.lng - bounds.west) / lngSpan;
    const ny = 1 - (pt.lat - bounds.south) / latSpan;
    return {
      x: mapBox.x + nx * mapBox.w,
      y: mapBox.y + ny * mapBox.h,
    };
  };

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
    ? new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 3_000_000 })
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
    onProgress?.(Math.round((frame / totalFrames) * 100));

    // Background
    const bg = ctx.createLinearGradient(0, 0, 0, height);
    bg.addColorStop(0, "#0f172a");
    bg.addColorStop(1, "#1e1b2e");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    // Header
    ctx.fillStyle = "#fda4af";
    ctx.font = "700 18px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("MARATÓN SORPRESA · EL RETIRO", width / 2, 56);

    ctx.fillStyle = "#ffffff";
    ctx.font = "800 34px system-ui, sans-serif";
    ctx.fillText("Fernando & Karla", width / 2, 102);

    ctx.fillStyle = "#cbd5e1";
    ctx.font = "600 16px system-ui, sans-serif";
    ctx.fillText(session.name, width / 2, 134);

    // Subtle faint guide heart
    ctx.save();
    ctx.beginPath();
    ctx.setLineDash([8, 10]);
    ctx.strokeStyle = "rgba(148, 163, 184, 0.25)";
    ctx.lineWidth = 4;
    routePoints.forEach((pt, idx) => {
      const p = project(pt);
      if (idx === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.stroke();
    ctx.restore();

    // Animated completed rose stroke
    const activeCount = Math.max(
      1,
      Math.floor(progress * (routePoints.length - 1)),
    );
    ctx.save();
    ctx.beginPath();
    ctx.strokeStyle = "rgba(244, 63, 94, 0.35)";
    ctx.lineWidth = 16;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (let i = 0; i <= activeCount; i++) {
      const p = project(routePoints[i]);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();

    ctx.strokeStyle = "#f43f5e";
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.restore();

    // Checkpoint dots & active selfie popup
    let latestSelfie: { img: HTMLImageElement; label: string } | null = null;
    session.checkpoints.forEach((cp, idx) => {
      const ratio =
        session.checkpoints.length > 1
          ? idx / (session.checkpoints.length - 1)
          : 0;
      const reached = progress >= ratio;
      const p = project(cp.coordinates);

      ctx.beginPath();
      ctx.arc(p.x, p.y, reached ? 9 : 6, 0, Math.PI * 2);
      ctx.fillStyle = reached ? "#10b981" : "#475569";
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#ffffff";
      ctx.stroke();

      if (reached && selfieMap.has(cp.id)) {
        latestSelfie = selfieMap.get(cp.id) ?? null;
      }
    });

    // Moving snowball pin
    const currentPt = project(routePoints[activeCount]);
    ctx.beginPath();
    ctx.arc(currentPt.x, currentPt.y, 13, 0, Math.PI * 2);
    ctx.fillStyle = "#e11d48";
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#ffffff";
    ctx.stroke();

    // Polaroid card for latest reached selfie
    if (latestSelfie) {
      const cardW = 190;
      const cardH = 220;
      const cardX = width - cardW - 32;
      const cardY = height - cardH - 135;

      ctx.save();
      ctx.fillStyle = "#ffffff";
      ctx.shadowColor = "rgba(0,0,0,0.45)";
      ctx.shadowBlur = 18;
      ctx.fillRect(cardX, cardY, cardW, cardH);
      ctx.shadowBlur = 0;

      const s = latestSelfie as { img: HTMLImageElement; label: string };
      ctx.drawImage(s.img, cardX + 10, cardY + 10, cardW - 20, cardW - 20);

      ctx.fillStyle = "#0f172a";
      ctx.font = "800 15px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(s.label, cardX + cardW / 2, cardY + cardH - 14);
      ctx.restore();
    }

    // Bottom metrics bar
    ctx.fillStyle = "rgba(255,255,255,0.08)";
    ctx.fillRect(36, height - 110, width - 72, 76);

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
