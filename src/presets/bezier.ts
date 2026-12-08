import type { Point2D } from '@/domain/types';

type P = readonly [number, number];

/** Samples a cubic Bézier curve (including both endpoints). */
export function cubic(p0: P, p1: P, p2: P, p3: P, steps = 24): Point2D[] {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    const u = 1 - t;
    const a = u * u * u;
    const b = 3 * u * u * t;
    const c = 3 * u * t * t;
    const d = t * t * t;
    return { x: a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], y: a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1] };
  });
}

/** Concatenates sampled pieces, dropping the duplicated joint points. */
export function chain(...pieces: Point2D[][]): Point2D[] {
  return pieces.flatMap((piece, i) => (i === 0 ? piece : piece.slice(1)));
}

export function line(a: P, b: P, steps = 8): Point2D[] {
  return Array.from({ length: steps + 1 }, (_, i) => ({
    x: a[0] + ((b[0] - a[0]) * i) / steps,
    y: a[1] + ((b[1] - a[1]) * i) / steps,
  }));
}
