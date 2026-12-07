export interface CanvasPoint {
  x: number;
  y: number;
}

/**
 * Generates a balanced, symmetrical parametric heart curve starting at the
 * bottom tip (t = PI), moving up the left lobe, dipping at the top center (t = 0),
 * curving down the right lobe, and closing cleanly back at the bottom tip.
 */
export function generateParametricHeart(
  cx: number,
  cy: number,
  scale: number,
  steps: number = 220,
): CanvasPoint[] {
  const points: CanvasPoint[] = [];

  for (let i = 0; i <= steps; i++) {
    // t goes from PI -> 0 (left lobe up to center dip) -> -PI (right lobe down to bottom tip)
    const t = Math.PI - (i / steps) * (Math.PI * 2);
    const sinT = Math.sin(t);
    const cosT = Math.cos(t);

    // Classic heart equation: x in [-16, 16], y in [-17, 13]
    const rawX = -16 * sinT * sinT * sinT;
    const rawY =
      13 * cosT -
      5 * Math.cos(2 * t) -
      2 * Math.cos(3 * t) -
      Math.cos(4 * t);

    points.push({
      x: cx + rawX * scale,
      // Invert Y for canvas coordinates and center vertically
      y: cy - (rawY + 1.8) * scale,
    });
  }

  return points;
}

/**
 * Computes evenly spaced checkpoint positions along the parametric heart curve
 * plus outward unit normal vectors for clean non-overlapping labels.
 */
export function sampleHeartPointAtRatio(
  points: CanvasPoint[],
  ratio: number,
  cx: number,
  cy: number,
): { point: CanvasPoint; nx: number; ny: number } {
  const clamped = Math.max(0, Math.min(1, ratio));
  const idx = Math.round(clamped * (points.length - 1));
  const point = points[idx];

  const dx = point.x - cx;
  const dy = point.y - cy;
  const len = Math.hypot(dx, dy) || 1;

  return {
    point,
    nx: dx / len,
    ny: dy / len,
  };
}

/**
 * Deterministic decorative bokeh sparkles for poster & video backgrounds.
 */
export function drawRomanticSparkles(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  phase: number = 0,
) {
  const count = 28;
  ctx.save();
  for (let i = 0; i < count; i++) {
    const seed = (i + 1) * 97.31;
    const x = ((Math.sin(seed) * 0.5 + 0.5) * 0.92 + 0.04) * width;
    const y = ((Math.cos(seed * 1.7) * 0.5 + 0.5) * 0.88 + 0.06) * height;
    const baseRadius = 1.5 + (i % 4) * 1.1;
    const twinkle = 0.25 + 0.45 * (0.5 + 0.5 * Math.sin(phase * 2.5 + seed));

    ctx.beginPath();
    ctx.arc(x, y, baseRadius, 0, Math.PI * 2);
    ctx.fillStyle =
      i % 3 === 0
        ? `rgba(253, 164, 175, ${twinkle})`
        : i % 3 === 1
          ? `rgba(251, 191, 36, ${twinkle * 0.85})`
          : `rgba(255, 255, 255, ${twinkle * 0.7})`;
    ctx.fill();
  }
  ctx.restore();
}
