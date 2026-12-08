import type { Epicycle, Point2D } from '@/domain/types';
import type { ScreenTransform } from './camera';
import { theme } from './theme';

const MIN_CIRCLE_PX = 0.5;
const STRONG_COUNT = 4;
const MEDIUM_COUNT = 24;

/**
 * Draws one epicycle chain: circles (grouped by rank for cheap batching), radius vectors and the tip.
 * `joints` comes from chainJoints() and is relative to `origin`.
 */
export function drawChain(
  ctx: CanvasRenderingContext2D,
  tf: ScreenTransform,
  origin: Point2D,
  terms: readonly Epicycle[],
  joints: Float64Array,
  showCircles: boolean,
): void {
  const ox = (origin.x) * tf.scale + tf.offsetX;
  const oy = (origin.y) * tf.scale + tf.offsetY;
  const count = terms.length;

  if (showCircles) {
    ctx.lineWidth = 1;
    strokeCircles(ctx, tf, ox, oy, terms, joints, 0, Math.min(count, STRONG_COUNT), theme.circleStrong);
    strokeCircles(ctx, tf, ox, oy, terms, joints, STRONG_COUNT, Math.min(count, MEDIUM_COUNT), theme.circleMedium);
    strokeCircles(ctx, tf, ox, oy, terms, joints, MEDIUM_COUNT, count, theme.circleFaint);
  }

  ctx.beginPath();
  ctx.moveTo(ox, oy);
  for (let i = 1; i <= count; i++) {
    ctx.lineTo(ox + joints[2 * i] * tf.scale, oy + joints[2 * i + 1] * tf.scale);
  }
  ctx.strokeStyle = theme.radius;
  ctx.lineWidth = 1.25;
  ctx.lineJoin = 'round';
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(ox, oy, 2.5, 0, Math.PI * 2);
  ctx.fillStyle = theme.radius;
  ctx.fill();
}

function strokeCircles(
  ctx: CanvasRenderingContext2D,
  tf: ScreenTransform,
  ox: number,
  oy: number,
  terms: readonly Epicycle[],
  joints: Float64Array,
  from: number,
  to: number,
  color: string,
): void {
  if (from >= to) return;
  ctx.beginPath();
  for (let i = from; i < to; i++) {
    const r = terms[i].amp * tf.scale;
    if (r < MIN_CIRCLE_PX) continue;
    const cx = ox + joints[2 * i] * tf.scale;
    const cy = oy + joints[2 * i + 1] * tf.scale;
    ctx.moveTo(cx + r, cy);
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
  }
  ctx.strokeStyle = color;
  ctx.stroke();
}

/** Dashed projection line between two world points (Dual X/Y mode). */
export function drawProjection(ctx: CanvasRenderingContext2D, tf: ScreenTransform, from: Point2D, to: Point2D): void {
  ctx.save();
  ctx.setLineDash([5, 5]);
  ctx.beginPath();
  ctx.moveTo(from.x * tf.scale + tf.offsetX, from.y * tf.scale + tf.offsetY);
  ctx.lineTo(to.x * tf.scale + tf.offsetX, to.y * tf.scale + tf.offsetY);
  ctx.strokeStyle = theme.projection;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}

/** The pen: where the trail is being drawn. */
export function drawPen(ctx: CanvasRenderingContext2D, tf: ScreenTransform, pen: Point2D): void {
  const x = pen.x * tf.scale + tf.offsetX;
  const y = pen.y * tf.scale + tf.offsetY;
  ctx.beginPath();
  ctx.arc(x, y, 6, 0, Math.PI * 2);
  ctx.fillStyle = theme.trailGlow;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x, y, 3, 0, Math.PI * 2);
  ctx.fillStyle = theme.pen;
  ctx.fill();
}
