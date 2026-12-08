import { distance, polylineLength } from '@/domain/geometry';
import type { Point2D, RawPath } from '@/domain/types';

/** Minimum distance between consecutive captured points, in screen pixels. */
export const MIN_POINT_SPACING_PX = 2;

/** Whether a new pointer sample is far enough from the previous one to be kept. */
export function shouldAppendPoint(previous: Point2D | undefined, next: Point2D, minSpacing: number): boolean {
  return !previous || distance(previous, next) >= minSpacing;
}

/**
 * Converts a captured stroke to a RawPath. A click or tiny stroke (a dot over an "i") becomes a small
 * closed circle so it survives arc-length resampling as visible ink.
 */
export function strokeToRawPath(points: readonly Point2D[], dotRadius: number): RawPath {
  if (points.length >= 2 && polylineLength(points, false) >= dotRadius * 2) {
    return { points: [...points], closed: false };
  }
  const center = points[0];
  const segments = 12;
  return {
    closed: true,
    points: Array.from({ length: segments }, (_, i) => {
      const a = (i / segments) * Math.PI * 2;
      return { x: center.x + dotRadius * Math.cos(a), y: center.y + dotRadius * Math.sin(a) };
    }),
  };
}
