import { distance } from './geometry';
import type { JoinedPath, Point2D, SampledPath } from './types';

/**
 * Resamples a closed loop to exactly `count` points evenly spaced by arc length, starting at points[0].
 * Each sample inherits the ink flag of the segment it lies on. Returns null for a zero-length loop.
 */
export function resampleLoop(path: JoinedPath, count: number): SampledPath | null {
  const { points, segmentInk } = path;
  const n = points.length;
  if (n < 2 || count < 1) return null;

  const cumulative = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) {
    cumulative[i + 1] = cumulative[i] + distance(points[i], points[(i + 1) % n]);
  }
  const total = cumulative[n];
  if (!(total > 1e-12)) return null;

  const out: Point2D[] = new Array(count);
  const penDown = new Uint8Array(count);
  let segment = 0;
  for (let j = 0; j < count; j++) {
    const s = (j * total) / count;
    while (segment < n - 1 && cumulative[segment + 1] <= s) segment++;
    const length = cumulative[segment + 1] - cumulative[segment];
    const u = length > 0 ? (s - cumulative[segment]) / length : 0;
    const a = points[segment];
    const b = points[(segment + 1) % n];
    out[j] = { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u };
    penDown[j] = segmentInk[segment] ? 1 : 0;
  }
  return { points: out, penDown };
}

/** Centers points on their mean and scales uniformly so that max(|x|, |y|) = 1. */
export function normalizePoints(points: readonly Point2D[]): Point2D[] | null {
  if (points.length === 0) return null;
  let cx = 0;
  let cy = 0;
  for (const p of points) {
    cx += p.x;
    cy += p.y;
  }
  cx /= points.length;
  cy /= points.length;
  let extent = 0;
  for (const p of points) extent = Math.max(extent, Math.abs(p.x - cx), Math.abs(p.y - cy));
  if (!(extent > 1e-12)) return null;
  const scale = 1 / extent;
  return points.map((p) => ({ x: (p.x - cx) * scale, y: (p.y - cy) * scale }));
}
