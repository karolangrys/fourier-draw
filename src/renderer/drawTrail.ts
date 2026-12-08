import { COMET_FRACTION, TAU } from '@/domain/constants';
import { trailCurve } from '@/domain/reconstruct';
import type { EpicycleSelection, Point2D, SampledPath } from '@/domain/types';
import type { ScreenTransform } from './camera';
import { theme } from './theme';

/** The reconstructed loop for the current N, with the pen mask upsampled to the curve resolution. */
export interface TrailCurve {
  xs: Float64Array;
  ys: Float64Array;
  /** ink[r] = 1 if the segment from curve point r to r + 1 is visible. */
  ink: Uint8Array;
  resolution: number;
}

export function buildTrail(
  selection: EpicycleSelection,
  dc: Point2D,
  penDown: Uint8Array,
  resolution: number,
): TrailCurve {
  const { xs, ys } = trailCurve(selection, dc, resolution);
  const m = penDown.length;
  const ink = new Uint8Array(resolution);
  for (let r = 0; r < resolution; r++) ink[r] = penDown[Math.floor((r * m) / resolution)];
  return { xs, ys, ink, resolution };
}

/**
 * Draws the trail for the curve parameter t ∈ [0, 2π). Before the first loop completes only [0, t] is
 * drawn; afterwards the whole loop stays and a bright comet follows the pen.
 */
export function drawTrail(
  ctx: CanvasRenderingContext2D,
  tf: ScreenTransform,
  trail: TrailCurve,
  t: number,
  completedLoop: boolean,
  pen: Point2D,
): void {
  drawTrailBase(ctx, tf, trail, t, completedLoop, pen);
  drawComet(ctx, tf, trail, t, completedLoop, pen);
}

/** The glowing trail: [0, t] during the first loop, the whole loop afterwards (static → cacheable). */
export function drawTrailBase(
  ctx: CanvasRenderingContext2D,
  tf: ScreenTransform,
  trail: TrailCurve,
  t: number,
  completedLoop: boolean,
  pen: Point2D,
): void {
  const R = trail.resolution;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (completedLoop) traceRange(ctx, tf, trail, 0, R, null);
  else traceRange(ctx, tf, trail, 0, Math.floor((t / TAU) * R), pen);
  ctx.strokeStyle = theme.trailGlow;
  ctx.lineWidth = 7;
  ctx.stroke();
  ctx.strokeStyle = theme.trail;
  ctx.lineWidth = 2;
  ctx.stroke();
}

/** The bright comet behind the pen, fading towards its tail. */
export function drawComet(
  ctx: CanvasRenderingContext2D,
  tf: ScreenTransform,
  trail: TrailCurve,
  t: number,
  completedLoop: boolean,
  pen: Point2D,
): void {
  const R = trail.resolution;
  const current = Math.floor((t / TAU) * R);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const cometLength = Math.max(8, Math.round(R * COMET_FRACTION));
  const start = completedLoop ? current - cometLength : Math.max(0, current - cometLength);
  const chunks = 6;
  const chunkSize = (current - start) / chunks;
  if (chunkSize <= 0) return;
  ctx.strokeStyle = theme.comet;
  ctx.lineWidth = 2.75;
  for (let c = 0; c < chunks; c++) {
    const from = Math.floor(start + c * chunkSize);
    const to = c === chunks - 1 ? current : Math.floor(start + (c + 1) * chunkSize);
    ctx.globalAlpha = ((c + 1) / chunks) ** 1.5;
    ctx.beginPath();
    traceRange(ctx, tf, trail, from, to, c === chunks - 1 ? pen : null);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

/**
 * Adds curve segments r ∈ [from, to) to the current path (indices may be negative or exceed R; they wrap),
 * breaking at hidden travel segments. If `tip` is given, the last ink point connects to it.
 */
function traceRange(
  ctx: CanvasRenderingContext2D,
  tf: ScreenTransform,
  trail: TrailCurve,
  from: number,
  to: number,
  tip: Point2D | null,
): void {
  const R = trail.resolution;
  const { xs, ys, ink } = trail;
  let drawing = false;
  for (let r = from; r < to; r++) {
    const i = ((r % R) + R) % R;
    if (!ink[i]) {
      drawing = false;
      continue;
    }
    if (!drawing) {
      ctx.moveTo(xs[i] * tf.scale + tf.offsetX, ys[i] * tf.scale + tf.offsetY);
      drawing = true;
    }
    const j = (i + 1) % R;
    ctx.lineTo(xs[j] * tf.scale + tf.offsetX, ys[j] * tf.scale + tf.offsetY);
  }
  const last = ((to % R) + R) % R;
  if (tip && ink[last]) {
    if (!drawing) ctx.moveTo(xs[last] * tf.scale + tf.offsetX, ys[last] * tf.scale + tf.offsetY);
    ctx.lineTo(tip.x * tf.scale + tf.offsetX, tip.y * tf.scale + tf.offsetY);
  }
}

/** The input shape, drawn faintly under the animation (ink spans only). */
export function drawGhost(ctx: CanvasRenderingContext2D, tf: ScreenTransform, path: SampledPath): void {
  const { points, penDown } = path;
  const m = points.length;
  ctx.beginPath();
  let drawing = false;
  for (let i = 0; i < m; i++) {
    if (!penDown[i]) {
      drawing = false;
      continue;
    }
    const a = points[i];
    const b = points[(i + 1) % m];
    if (!drawing) {
      ctx.moveTo(a.x * tf.scale + tf.offsetX, a.y * tf.scale + tf.offsetY);
      drawing = true;
    }
    ctx.lineTo(b.x * tf.scale + tf.offsetX, b.y * tf.scale + tf.offsetY);
  }
  ctx.strokeStyle = theme.ghost;
  ctx.lineWidth = 1.5;
  ctx.lineJoin = 'round';
  ctx.stroke();
}

/** Freehand strokes being drawn (world coordinates). */
export function drawDraft(
  ctx: CanvasRenderingContext2D,
  tf: ScreenTransform,
  strokes: readonly (readonly Point2D[])[],
): void {
  ctx.beginPath();
  for (const stroke of strokes) {
    if (stroke.length === 0) continue;
    const first = stroke[0];
    ctx.moveTo(first.x * tf.scale + tf.offsetX, first.y * tf.scale + tf.offsetY);
    if (stroke.length === 1) ctx.lineTo(first.x * tf.scale + tf.offsetX + 0.1, first.y * tf.scale + tf.offsetY);
    for (let i = 1; i < stroke.length; i++) {
      ctx.lineTo(stroke[i].x * tf.scale + tf.offsetX, stroke[i].y * tf.scale + tf.offsetY);
    }
  }
  ctx.strokeStyle = theme.draft;
  ctx.lineWidth = 2.5;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();
}
