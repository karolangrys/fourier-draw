import type { Point2D } from './types';

/**
 * Gaussian smoothing along a polyline (σ in point-index units, ≈ pixels for traced contours).
 * Closed polylines wrap around; open polylines keep their endpoints fixed.
 */
export function gaussianSmooth(points: readonly Point2D[], closed: boolean, sigma: number): Point2D[] {
  const n = points.length;
  if (sigma <= 0 || n < 3) return points.slice();

  const radius = Math.ceil(sigma * 3);
  const kernel = new Float64Array(radius * 2 + 1);
  for (let k = -radius; k <= radius; k++) kernel[k + radius] = Math.exp(-(k * k) / (2 * sigma * sigma));

  const out: Point2D[] = new Array(n);
  for (let i = 0; i < n; i++) {
    let x = 0;
    let y = 0;
    let weight = 0;
    for (let k = -radius; k <= radius; k++) {
      let j = i + k;
      if (closed) j = ((j % n) + n) % n;
      else if (j < 0 || j >= n) continue;
      const w = kernel[k + radius];
      x += points[j].x * w;
      y += points[j].y * w;
      weight += w;
    }
    out[i] = { x: x / weight, y: y / weight };
  }
  if (!closed) {
    out[0] = points[0];
    out[n - 1] = points[n - 1];
  }
  return out;
}
